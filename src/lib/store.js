/* Almacén de snt-app: perfil, catálogo y documentos emitidos, guardados en el navegador (localStorage).
 *
 * Reglas que garantiza:
 *  - Un documento emitido guarda TODO por valor (ítems, precios, totales, tasa BCV): si luego se edita el catálogo o cambia la
 *    tasa, las facturas ya emitidas no cambian.
 *  - Todos los montos se guardan en Bs. La numeración arranca en 00000001 (número) y 00-00000001 (control, una serie por emisor).
 *  - Es una demostración: no hay firma ni conexión con el core; el catálogo móvil no controla stock (lo sincroniza el core).
 */
import * as F from './fiscal.js';

const CLAVE = 'snt-app.v1';

export const PERFIL_DEMO = {
  rif: 'J-50123456-7', nombre: 'Comercial Demo, C.A.', domicilio: 'Av. Francisco de Miranda, Torre Demo, piso 3, Caracas', tipo: 'ORDINARIO',
};
const CATALOGO_DEMO = [
  { id: 'c1', nombre: 'Resma de papel carta', precio: '25,00', alicuota: 'G', categoria: '' },
  { id: 'c2', nombre: 'Libro técnico impreso', precio: '40,00', alicuota: 'E', categoria: 'Libros y publicaciones' },
  { id: 'c3', nombre: 'Servicio de diseño', precio: '300,00', alicuota: 'G', categoria: '' },
  { id: 'c4', nombre: 'Servicio de transporte', precio: '300,00', alicuota: 'R', categoria: '' },
  { id: 'c5', nombre: 'Reloj de lujo', precio: '5.000,00', alicuota: 'A', categoria: 'Relojes' },
  { id: 'c6', nombre: 'Arroz 1 kg', precio: '3,50', alicuota: 'E', categoria: 'Alimentos de primera necesidad' },
];

/** Hora de Caracas (UTC−4) con su desfase: 2026-12-16T10:00:00-04:00 */
export const caracasIso = (d = new Date()) => new Date(d.getTime() - 4 * 3600e3).toISOString().slice(0, 19) + '-04:00';

const vacio = () => ({
  perfil: { ...PERFIL_DEMO }, catalogo: [], docs: [], contadores: { FACTURA: 0, NOTA_CREDITO: 0, NOTA_DEBITO: 0, PROFORMA: 0, control: 0 }, sembrado: false,
});

export function crearAlmacen(storage = globalThis.localStorage, ahora = () => new Date()) {
  let e;
  const oyentes = new Set();
  const leer = () => { try { const j = storage?.getItem(CLAVE); return j ? { ...vacio(), ...JSON.parse(j) } : null; } catch { return null; } };
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify(e)); } catch { /* sin almacenamiento */ } oyentes.forEach(f => f()); };

  const api = {
    get perfil() { return e.perfil; },
    get catalogo() { return e.catalogo; },
    get docs() { return e.docs; },
    get contadores() { return e.contadores; },
    subscribe(f) { oyentes.add(f); return () => oyentes.delete(f); },
    doc: id => e.docs.find(d => d.id === id) ?? null,

    /* Perfil: el tipo de contribuyente gobierna el IGTF y la leyenda de los formales en la siguiente factura. */
    setPerfil(patch) { e.perfil = { ...e.perfil, ...patch }; guardar(); },
    setTipo(tipo) { if (F.TIPOS[tipo]) api.setPerfil({ tipo }); },
    ctx() { return { tipo: e.perfil.tipo }; },

    /* Catálogo */
    guardarItem(it) {
      const item = { id: it.id || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nombre: String(it.nombre).trim(), precio: String(it.precio).trim(), alicuota: it.alicuota || 'G', categoria: it.categoria ?? '' };
      e.catalogo = e.catalogo.some(x => x.id === item.id) ? e.catalogo.map(x => (x.id === item.id ? item : x)) : [...e.catalogo, item];
      guardar(); return item;
    },
    borrarItem(id) { e.catalogo = e.catalogo.filter(x => x.id !== id); guardar(); },

    /* Emisión: asigna número y control, y guarda el documento por valor. */
    _asignar(doc, fecha) {
      const c = e.contadores, tipo = doc.tipo;
      c[tipo] = (c[tipo] ?? 0) + 1;
      const numero = tipo === 'PROFORMA' ? `P-${String(c.PROFORMA).padStart(4, '0')}` : F.formatearNumero(c[tipo]);
      const out = { ...doc, id: `${{ FACTURA: 'fac', NOTA_CREDITO: 'nc', NOTA_DEBITO: 'nd', PROFORMA: 'prf' }[tipo]}-${c[tipo]}`, numero, fechaEmision: fecha ?? caracasIso(ahora()) };
      if (tipo !== 'PROFORMA') { c.control += 1; out.numeroControl = F.formatearControl(c.control); }
      e.docs = [...e.docs, out];
      return out;
    },
    emitirFactura(draft, { fecha, tipo } = {}) {
      const ctx = { tipo: tipo ?? e.perfil.tipo }, c = F.calcular(draft, ctx);
      if (c.errores.length) throw new Error(c.errores[0]);
      const doc = api._asignar({ ...F.construirDocumento(draft, ctx, e.perfil, fecha ?? caracasIso(ahora())), tipo: 'FACTURA' }, fecha);
      guardar(); return doc;
    },
    guardarProforma(draft) {
      const ctx = { tipo: e.perfil.tipo }, c = F.calcular(draft, ctx);
      if (c.errores.length) throw new Error(c.errores[0]);
      const doc = api._asignar({ ...F.construirDocumento(draft, ctx, e.perfil), tipo: 'PROFORMA', borrador: JSON.parse(JSON.stringify(draft)) });
      guardar(); return doc;
    },
    /** Convierte una proforma en factura: se recalcula con el perfil vigente; la proforma queda marcada como convertida. */
    convertirProforma(id) {
      const p = api.doc(id);
      if (!p || p.tipo !== 'PROFORMA' || p.estado === 'CONVERTIDA') throw new Error('La proforma no se puede convertir.');
      const f = api.emitirFactura(p.borrador);
      e.docs = e.docs.map(d => (d.id === id ? { ...d, estado: 'CONVERTIDA', facturaId: f.id } : d));
      guardar(); return f;
    },
    emitirNotaCredito(args, { fecha } = {}) {
      const factura = api.doc(args.facturaId);
      if (!factura || factura.tipo !== 'FACTURA') throw new Error('Factura no encontrada.');
      const r = F.armarNotaCredito({ factura, docs: e.docs, caso: args.caso, motivo: args.motivo, sel: args.sel });
      if (r.error) throw new Error(r.error);
      const nc = api._asignar(r.doc, fecha);
      // La anulación (o agotar el saldo) deja la factura anulada con nota de crédito.
      if (r.doc.anulaFactura) e.docs = e.docs.map(d => (d.id === factura.id ? { ...d, estado: 'ANULADO', anuladaPor: nc.id } : d));
      guardar(); return { nota: nc, saldoRestante: r.saldoRestante, igtfProporcional: r.igtfProporcional };
    },
    emitirNotaDebito(args, { fecha } = {}) {
      const factura = api.doc(args.facturaId);
      if (!factura || factura.tipo !== 'FACTURA') throw new Error('Factura no encontrada.');
      const r = F.armarNotaDebito({ factura, motivo: args.motivo, sel: args.sel, confirmo: args.confirmo });
      if (r.error) throw new Error(r.error);
      const nd = api._asignar(r.doc, fecha);
      guardar(); return nd;
    },

    /* Demostración */
    reiniciar({ conDatos = false } = {}) { const perfil = e?.perfil; e = vacio(); if (perfil) e.perfil = perfil; e.catalogo = conDatos ? CATALOGO_DEMO.map(x => ({ ...x })) : []; e.sembrado = conDatos; if (conDatos) api._sembrar(); guardar(); },
    _sembrar() {
      const hoy = ahora(), dia = d => caracasIso(new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), Math.min(d, hoy.getUTCDate() || 1), 14, 0, 0)));
      const it = (key, descripcion, cantidad, precio, alicuota, regalo = false) => ({ key, descripcion, cantidad, precio, alicuota, regalo });
      const cli = (rif, nombre, contribuyente) => ({ rif, nombre, contribuyente });
      const D = (receptor, items, extra = {}) => ({ ...F.draftVacio(), receptor, items, ...extra });
      const f1 = api.emitirFactura(D(cli('J-40123456-7', 'Distribuidora Ávila, C.A.', true), [it(1, 'Resma de papel carta', '10', '25,00', 'G'), it(2, 'Libro técnico impreso', '5', '40,00', 'E')]), { fecha: dia(2), tipo: 'ORDINARIO' });
      api.emitirFactura(D(cli('V-12345678-9', 'María Pérez', false), [it(1, 'Servicio de diseño', '1', '300,00', 'G')], { pago: { divisa: 'USD', monto: '0,10' } }), { fecha: dia(3), tipo: 'ORDINARIO' });
      api.emitirFactura(D(cli('J-30987654-3', 'Joyería Caracas, C.A.', true), [it(1, 'Reloj de lujo', '1', '5.000,00', 'A')]), { fecha: dia(5), tipo: 'ORDINARIO' });
      const f4 = api.emitirFactura(D(cli('V-15555666-0', 'Consumidor final', false), [it(1, 'Servicio de transporte', '1', '300,00', 'R')]), { fecha: dia(6), tipo: 'ORDINARIO' });
      api.emitirFactura(D(cli('J-29876543-2', 'Papelería Central, C.A.', true), [it(1, 'Resma de papel carta', '2', '25,00', 'G'), it(2, 'Lapicero promocional', '1', '5,00', 'G', true)]), { fecha: dia(8), tipo: 'ORDINARIO' });
      api.emitirNotaCredito({ facturaId: f1.id, caso: 'DEVOLUCION', motivo: 'Ajuste', sel: { 1: { sel: true, cant: '2' } } }, { fecha: dia(9) });
      api.emitirNotaDebito({ facturaId: f4.id, motivo: 'INTERESES_CARGOS', sel: { 1: { sel: true, valor: '50,00' } }, confirmo: true }, { fecha: dia(10) });
    },
  };

  e = leer();
  if (!e) { e = vacio(); api.reiniciar({ conDatos: true }); }
  return api;
}
