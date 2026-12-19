/* Despachos: órdenes de entrega y guías de despacho en el teléfono.
 *
 * Las reglas son las del portal (despacho-core.js, copia sin cambios de dispatch-core.mjs); aquí solo se arma lo que el core pide en `ctx`
 * y se guarda todo en localStorage (clave `snt-app.despachos.v1`), igual que hace el respaldo local de Dispatch.proto.js.
 *
 *  - Las facturas salen del almacén de la app (`app.store`) y se adaptan a la forma que pide el core.
 *  - El número de control continúa la serie única del emisor (la misma de facturas y notas).
 *  - Firma: PIN de demostración (5 fallos bloquean 15 min) o «firma desde la app» (firmaDispositivo).
 *  - Anular deja una ventana de 15 s para «Deshacer»: mientras corre, el documento sigue vigente.
 */
import * as F from './fiscal.js';
import {
  dpcOperar, dpcVista, dpcEmitir, dpcAnular, dpcEntregar, dpcCitar, dpcAlFacturar, dpcCaracasIso, dpcNoSeAnula, dpcPuedeFacturar, dpcPeriodoCerrado,
} from './despacho-core.js';

const CLAVE = 'snt-app.despachos.v1';
const CLAVE_PESOS = 'snt-app.despachos.pesos.v1';
const CLAVE_FIRMA = 'snt-app.despachos.firma.v1';
export const PIN_DEMO = 'Fact#2026x';
export const GRACIA_MS = 15000;

const clave = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const claveDesc = d => String(d ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- directorio de demostración para «Consultar» (no hay servicio) ---------- */
const PERSONAS = [
  { id: 'V-14567890', nombre: 'José Rodríguez' }, { id: 'V-18234567', nombre: 'Carlos Méndez' },
  { id: 'E-84123456', nombre: 'Ana Gómez' }, { id: 'V-9876543', nombre: 'Luis Hernández' },
];
const DOMICILIOS = {
  J401234567: 'Galpón 4, Zona Industrial Castillito, Valencia, Carabobo', J309876543: 'C. C. Sambil, nivel Feria, local 12, Chacao, Caracas',
  J298765432: 'Av. Urdaneta, edificio Central, piso 2, Caracas', V123456789: 'Urb. El Paraíso, calle 3, casa 15, Caracas',
};

/* ---------- factura de snt-app → factura que entiende el core ---------- */
export function facturaDe(d) {
  if (!d || d.tipo !== 'FACTURA') return null;
  return {
    id: d.id, tipo: 'FACTURA', estado: d.estado === 'ANULADO' ? 'ANULADO' : 'EMITIDO', numero: d.numero, numeroControl: d.numeroControl ?? null, fechaEmision: d.fechaEmision,
    emisor: { rif: d.emisor?.rif ?? '', nombre: d.emisor?.nombre ?? '', domicilio: d.emisor?.domicilio ?? null },
    receptor: { rif: d.receptor?.rif ?? '', nombre: d.receptor?.nombre ?? '', contribuyente: d.receptor?.contribuyente !== false },
    items: (d.items ?? []).map((i, ix) => ({ linea: Number(i.linea ?? ix + 1), descripcion: i.descripcion, cantidad: Number(i.cantidad), precio: Number(i.precio), alicuota: i.alicuota, descuento: 0 })),
    preciosIncluyenIva: false,
  };
}

export function crearDespachos(app, storage = globalThis.localStorage) {
  const leer = (k, def) => { try { const j = storage?.getItem(k); return j ? JSON.parse(j) : def; } catch { return def; } };
  const escribir = (k, v) => { try { storage?.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
  const certNuevo = () => ({ serie: 'CFE-2026-000123', titular: 'Usuario', pin: PIN_DEMO, intentosFallidos: 0, bloqueadoHasta: null });

  let lista = leer(CLAVE, null);
  let cert = leer(CLAVE_FIRMA, null) ?? certNuevo();
  const claves = new Map();                 // clave de idempotencia → id
  const oyentes = new Set();
  let pendE = null;                         // entrega en cuenta regresiva: { id, inicio, fin, ms, timer }
  let pend = null;                          // anulación en cuenta regresiva: { id, motivo, inicio, fin, ms, timer }

  const guardar = () => escribir(CLAVE, lista);
  const guardarFirma = () => escribir(CLAVE_FIRMA, cert);
  const avisar = ev => oyentes.forEach(f => { try { f(ev); } catch { /* un oyente no rompe a los demás */ } });
  const perfil = () => app.store.perfil;
  const docsDe = () => app.store?.docs ?? [];
  const hoy = () => (app.hoy ? app.hoy() : new Date());
  const ahora = () => dpcCaracasIso(hoy());
  const getFactura = id => facturaDe(id ? (app.store.doc?.(id) ?? docsDe().find(d => d.id === id)) : null);

  const ctx = fecha => ({
    getFactura,
    emisorDe: () => ({ rif: perfil().rif, nombre: perfil().nombre, domicilio: perfil().domicilio }),
    firmante: perfil().nombre || 'Usuario',
    certificado: Object.assign(cert, { titular: perfil().nombre || cert.titular, pin: app.certificado?.pinInterno?.() ?? PIN_DEMO }),
    ahora: fecha ?? ahora(),
    nuevoId: tipo => {
      const pre = tipo === 'GUIA_DESPACHO' ? 'gd' : 'oe';
      const n = lista.filter(d => d.id.startsWith(`${pre}-`)).reduce((mx, d) => Math.max(mx, Number(d.id.slice(3)) || 0), 0) + 1;
      return `${pre}-${n}`;
    },
    // El control continúa la serie única del emisor (la misma de facturas y notas).
    siguienteControl: () => {
      const c = app.store?.contadores;
      if (c && typeof c.control === 'number') { c.control += 1; try { app.store.setPerfil({}); } catch { /* sin guardar */ } return F.formatearControl(c.control); }
      return `00-${String(900000 + lista.filter(d => d.numeroControl).length + 1).padStart(8, '0')}`;
    },
    leyendas: [],
  });
  const op = (method, path, body, query) => dpcOperar(lista, method, path, body, ctx(), query);
  const sincronizar = () => { try { op('GET', '/dispatches'); } catch { /* nada que sincronizar */ } };

  /* ---------- peso recordado por descripción ---------- */
  const recordarPesos = d => {
    const m = leer(CLAVE_PESOS, {});
    for (const l of d.lineas ?? []) if (l.descripcion && Number(l.pesoUnitarioKg) > 0) m[claveDesc(l.descripcion)] = Number(l.pesoUnitarioKg);
    escribir(CLAVE_PESOS, m);
  };

  /* ---------- datos de ejemplo coherentes con las facturas demo (nunca más de lo facturado) ---------- */
  function sembrar() {
    const fac = n => app.store.doc?.(`fac-${n}`) ?? docsDe().find(d => d.id === `fac-${n}`);
    const tope = d => (d.getTime() > hoy().getTime() ? hoy() : d);
    const despues = (iso, h) => dpcCaracasIso(tope(new Date(new Date(iso).getTime() + h * 3600e3)));
    const hace = (dias, h) => dpcCaracasIso(tope(new Date(hoy().getTime() - dias * 864e5 + h * 3600e3)));
    const emitir = (body, fecha) => dpcEmitir(lista, { ...body, firmaDispositivo: 'app' }, ctx(fecha));
    const camioneta = { tipoVehiculo: 'CAMIONETA', marca: 'Ford', modelo: 'F-350', placa: 'A12BC3D', conductorCedula: 'V-14567890', conductorNombre: 'José Rodríguez', contacto: '04141234567' };
    const moto = { tipoVehiculo: 'MOTO', marca: 'Empire', modelo: 'Horse 150', placa: 'AC456EF', conductorCedula: 'V-18234567', conductorNombre: 'Carlos Méndez' };
    const emisor = { nombre: perfil().nombre, domicilio: perfil().domicilio };
    const f1 = fac(1), f3 = fac(3);
    if (f1) {
      emitir({ tipo: 'ORDEN_ENTREGA', facturaId: f1.id, direccionDestino: DOMICILIOS.J401234567, transporte: camioneta,
        lineas: [{ lineaFactura: 1, cantidad: 6, unidad: 'UND', pesoUnitarioKg: 2.5 }, { lineaFactura: 2, cantidad: 5, unidad: 'UND', pesoUnitarioKg: 0.6 }] }, despues(f1.fechaEmision, 5));
    }
    if (f3) {
      emitir({ tipo: 'GUIA_DESPACHO', facturaId: f3.id, direccionDestino: DOMICILIOS.J309876543, transporte: moto,
        lineas: [{ lineaFactura: 1, cantidad: 1, unidad: 'UND', pesoUnitarioKg: 0.3 }] }, despues(f3.fechaEmision, 4));
    }
    emitir({ tipo: 'ORDEN_ENTREGA', motivo: 'VENTA', emisor, conPrecios: true, destinatario: { rif: 'J-40123456-7', nombre: 'Distribuidora Ávila, C.A.' },
      direccionDestino: DOMICILIOS.J401234567, transporte: camioneta,
      lineas: [{ cantidad: 20, unidad: 'UND', descripcion: 'Resma de papel carta', precioUnitario: 25, pesoUnitarioKg: 2.5 }, { cantidad: 10, unidad: 'UND', descripcion: 'Libro técnico impreso', precioUnitario: 40, pesoUnitarioKg: 0.6 }] }, hace(1, 0));
    emitir({ tipo: 'GUIA_DESPACHO', motivo: 'TRASLADO_ALMACENES', emisor, direccionDestino: 'Galpón 2, Zona Industrial La Yaguara, Caracas', transporte: camioneta,
      lineas: [{ cantidad: 12, unidad: 'CAJA', descripcion: 'Resmas de papel carta', pesoUnitarioKg: 12.5 }, { cantidad: 100, unidad: 'KG', descripcion: 'Material de embalaje', pesoUnitarioKg: 1 }] }, hace(2, 0));
    const rep = emitir({ tipo: 'ORDEN_ENTREGA', motivo: 'REPARACION', emisor, destinatario: { rif: 'J-29876543-2', nombre: 'Papelería Central, C.A.' },
      direccionDestino: DOMICILIOS.J298765432, transporte: moto,
      lineas: [{ cantidad: 1, unidad: 'UND', descripcion: 'Impresora láser para reparación', pesoTotalKg: 18.4 }] }, hace(3, 0));
    dpcAnular(lista, rep.id, { motivo: 'El cliente canceló la reparación antes del traslado.' }, ctx(hace(3, 4)));
    lista.forEach(d => recordarPesos(d));
  }

  if (!Array.isArray(lista)) { lista = []; if (docsDe().length) { try { sembrar(); } catch { lista = []; } } guardar(); guardarFirma(); }

  const api = {
    /* ---- consultas ---- */
    listar({ tipo, estado, facturacion } = {}) {
      const q = new URLSearchParams(); if (tipo) q.set('tipo', tipo); if (estado) q.set('estado', estado); if (facturacion) q.set('facturacion', facturacion);
      return op('GET', '/dispatches', undefined, q);
    },
    obtener(id) { try { return op('GET', `/dispatches/${encodeURIComponent(id)}`); } catch { return null; } },
    /** Entregado y pendiente por línea de una factura, más los despachos que nacieron de ella o la citan. null si no existe. */
    pendientes(facturaId) { try { return op('GET', `/documents/${encodeURIComponent(facturaId)}/dispatches`); } catch { return null; } },
    resumen() {
      sincronizar();
      return { total: lista.length, pendientes: lista.filter(dpcPuedeFacturar).length, vigentes: lista.filter(d => d.vigencia !== 'ANULADA').length };
    },
    xml(id) { return op('GET', `/dispatches/${encodeURIComponent(id)}/xml`); },

    /* ---- facturas ---- */
    facturasDisponibles() { return docsDe().map(facturaDe).filter(f => f && f.estado !== 'ANULADO').reverse(); },
    factura: id => getFactura(id),
    /** ¿Por qué no se anula? (null = se puede). */
    noSeAnula(id) { sincronizar(); const d = lista.find(x => x.id === id); return d ? dpcNoSeAnula(d, ctx()) : 'NO_ENCONTRADO'; },
    periodoCerrado(d) { return dpcPeriodoCerrado(d, new Date(hoy()).toISOString()); },

    /* ---- emitir y anular ---- */
    /** Emite y firma. `body.pin` (PIN de demostración) o `body.firmaDispositivo` (firma desde la app). `body.clave` evita duplicados al tocar dos veces. */
    emitir(body) {
      const { clave: k, ...resto } = body ?? {};
      if (k && claves.has(k)) { const d = lista.find(x => x.id === claves.get(k)); if (d) return dpcVista(d); }
      if (typeof resto.pin === 'string' && app.certificado?.pinInterno?.()) resto.pin = app.certificado.pinDe(resto.pin);   // el certificado nuevo firma con su propia clave
      let r;
      try { r = op('POST', '/dispatches', resto); } finally { guardarFirma(); }
      if (k) claves.set(k, r.id);
      recordarPesos(r); guardar(); avisar({ tipo: 'emitido', id: r.id });
      return r;
    },
    anular(id, motivo) { const r = op('POST', `/dispatches/${encodeURIComponent(id)}/void`, { motivo }); guardar(); avisar({ tipo: 'anulado', id }); return r; },

    /* ---- anular con «Deshacer» (15 s): mientras corre, el documento sigue vigente ---- */
    programarAnulacion(id, motivo, ms = GRACIA_MS) {
      if (pend) throw new Error('Ya hay una anulación en curso: espera a que termine o deshazla.');
      sincronizar();
      if (!lista.some(x => x.id === id)) throw new Error('El despacho no existe.');
      dpcAnular(structuredClone(lista), id, { motivo }, ctx());          // ensayo: lanza el mismo error que anular, sin tocar nada
      const inicio = Date.now();
      pend = { id, motivo: String(motivo).trim(), inicio, fin: inicio + ms, ms, timer: setTimeout(() => api.confirmarAnulacion(), ms) };
      avisar({ tipo: 'programada', id });
      return api.anulacionPendiente();
    },
    anulacionPendiente() { return pend ? { id: pend.id, motivo: pend.motivo, inicio: pend.inicio, fin: pend.fin, ms: pend.ms } : null; },
    deshacerAnulacion() { if (!pend) return false; const id = pend.id; clearTimeout(pend.timer); pend = null; avisar({ tipo: 'deshecha', id }); return true; },
    confirmarAnulacion() {
      if (!pend) return null;
      const p = pend; clearTimeout(p.timer); pend = null;
      try { const r = api.anular(p.id, p.motivo); avisar({ tipo: 'confirmada', id: p.id }); return r; } catch (e) { avisar({ tipo: 'error', id: p.id, error: e }); return null; }
    },
    /* ---- «Marcar entregada» con «Deshacer» (15 s): mientras corre, el documento sigue sin entregar ---- */
    entregar(id) { const r = op('POST', `/dispatches/${encodeURIComponent(id)}/delivery`, {}); guardar(); avisar({ tipo: 'entregado', id }); return r; },
    programarEntrega(id, ms = GRACIA_MS) {
      if (pendE) throw new Error('Ya hay una entrega en curso: espera a que termine o deshazla.');
      sincronizar();
      if (!lista.some(x => x.id === id)) throw new Error('El despacho no existe.');
      dpcEntregar(structuredClone(lista), id, ctx());                    // ensayo: lanza el mismo error que entregar, sin tocar nada
      const inicio = Date.now();
      pendE = { id, inicio, fin: inicio + ms, ms, timer: setTimeout(() => api.confirmarEntrega(), ms) };
      avisar({ tipo: 'entrega-programada', id });
      return api.entregaPendiente();
    },
    entregaPendiente() { return pendE ? { id: pendE.id, inicio: pendE.inicio, fin: pendE.fin, ms: pendE.ms } : null; },
    deshacerEntrega() { if (!pendE) return false; const id = pendE.id; clearTimeout(pendE.timer); pendE = null; avisar({ tipo: 'entrega-deshecha', id }); return true; },
    confirmarEntrega() {
      if (!pendE) return null;
      const p = pendE; clearTimeout(p.timer); pendE = null;
      try { const r = api.entregar(p.id); avisar({ tipo: 'entrega-confirmada', id: p.id }); return r; } catch (e) { avisar({ tipo: 'entrega-error', id: p.id, error: e }); return null; }
    },
    suscribir(f) { oyentes.add(f); return () => oyentes.delete(f); },

    /* ---- con la factura ---- */
    /** La factura (o su proforma) cita un despacho: valida que coincida 1 a 1. Devuelve la referencia o null; lanza Error en español. */
    citar(body) { sincronizar(); return dpcCitar(lista, body); },
    /** Se llama al emitir la factura que cita un despacho: lo marca facturado. */
    alFacturar(despachoId, factura) {
      const f = facturaDe(factura) ?? factura;
      const d = dpcAlFacturar(lista, despachoId, f, ahora());
      if (d) { guardar(); avisar({ tipo: 'facturado', id: despachoId }); }
      return d ? dpcVista(d) : null;
    },

    /* ---- apoyo del formulario ---- */
    /** «Consultar»: nombre (y domicilio) de un RIF o cédula del directorio de demostración, o null si no existe. */
    consultar(id) {
      const k = clave(id);
      if (k.length < 7) return null;
      const dir = new Map(PERSONAS.map(p => [clave(p.id), { nombre: p.nombre, domicilio: null }]));
      for (const d of docsDe()) if (d.receptor?.rif) dir.set(clave(d.receptor.rif), { nombre: d.receptor.nombre, domicilio: DOMICILIOS[clave(d.receptor.rif)] ?? null });
      const hit = dir.get(k) ?? [...dir].find(([e]) => (e.length === k.length + 1 && e.startsWith(k)) || (k.length === e.length + 1 && k.startsWith(e)))?.[1];
      return hit ? { ...hit } : null;
    },
    pesoRecordado(descripcion) { const v = leer(CLAVE_PESOS, {})[claveDesc(descripcion)]; return v > 0 ? v : 0; },
    /** Estado de la firma: intentos fallidos y, si está bloqueada, hasta cuándo. */
    estadoFirma() { return { intentosFallidos: cert.intentosFallidos, bloqueadoHasta: cert.bloqueadoHasta }; },

    reiniciar({ conDatos = false } = {}) {
      if (pend) { clearTimeout(pend.timer); const id = pend.id; pend = null; avisar({ tipo: 'deshecha', id }); }
      if (pendE) { clearTimeout(pendE.timer); const id = pendE.id; pendE = null; avisar({ tipo: 'entrega-deshecha', id }); }
      lista = []; cert = certNuevo(); claves.clear(); escribir(CLAVE_PESOS, {});
      if (conDatos && docsDe().length) { try { sembrar(); } catch { lista = []; } }
      guardar(); guardarFirma();
    },
  };

  // Desde otras pantallas (detalle de factura): abre el formulario con la factura ya elegida.
  app.despachoDesdeFactura = id => { (app.s ??= {}).dpnInicio = { facturaId: id }; app.s.dpn = null; app.ir?.('#/despacho/nuevo'); };
  return api;
}
