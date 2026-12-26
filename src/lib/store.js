/* Almacén de snt-app: perfil, catálogo y documentos emitidos, guardados en el navegador (localStorage).
 *
 * Reglas que garantiza:
 *  - Un documento emitido guarda TODO por valor (ítems, precios, totales, tasa BCV): si luego se edita el catálogo o cambia la
 *    tasa, las facturas ya emitidas no cambian.
 *  - Todos los montos se guardan en Bs. La numeración arranca en 00000001 (número) y 00-00000001 (control, una serie por emisor).
 *  - Es una demostración: no hay firma ni conexión con el core; el catálogo móvil no controla stock (lo sincroniza el core).
 */
import * as F from './fiscal.js';
import * as CI from './catalogo-import.js';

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
  perfil: { ...PERFIL_DEMO }, catalogo: [], secciones: [], combos: [], docs: [], contadores: { FACTURA: 0, NOTA_CREDITO: 0, NOTA_DEBITO: 0, PROFORMA: 0, control: 0 }, sembrado: false,
});

export function crearAlmacen(storage = globalThis.localStorage, ahora = () => new Date()) {
  let e;
  const oyentes = new Set();
  const leer = () => { try { const j = storage?.getItem(CLAVE); return j ? { ...vacio(), ...JSON.parse(j) } : null; } catch { return null; } };
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify(e)); } catch { /* sin almacenamiento */ } oyentes.forEach(f => f()); };

  const api = {
    get perfil() { return e.perfil; },
    get catalogo() { return e.catalogo; },
    get secciones() { return e.secciones ?? []; },
    get combos() { return e.combos ?? []; },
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
      const item = { id: it.id || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nombre: String(it.nombre).trim(), precio: String(it.precio).trim(), alicuota: it.alicuota || 'G', categoria: it.categoria ?? '', seccion: String(it.seccion ?? '').trim(), codigo: String(it.codigo ?? '').trim(), moneda: ['USD', 'EUR'].includes(it.moneda) ? it.moneda : 'BS' };
      if (item.seccion) api.crearSeccion(item.seccion, false);
      e.catalogo = e.catalogo.some(x => x.id === item.id) ? e.catalogo.map(x => (x.id === item.id ? item : x)) : [...e.catalogo, item];
      guardar(); return item;
    },
    /** Crea una sección (sin distinguir mayúsculas ni tildes). Devuelve el nombre con el que quedó. */
    crearSeccion(nombre, persistir = true) {
      const n = String(nombre).trim().slice(0, 60); if (n.length < 1) return '';
      const ya = (e.secciones ??= []).find(x => CI.norm(x) === CI.norm(n)); if (ya) return ya;
      e.secciones.push(n); if (persistir) guardar(); return n;
    },
    /** Importación del catálogo (CSV/Excel): filas ya validadas. duplicados: 'ACTUALIZAR' | 'AGREGAR'. */
    importarCatalogo(validas, duplicados) {
      const r = CI.aplicar(e.catalogo, e.secciones ?? [], validas, duplicados, () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
      e.catalogo = r.catalogo; e.secciones = r.secciones; guardar(); return r;
    },
    /** Combos que usan un producto (para avisar antes de borrarlo). */
    combosCon(productoId) { return (e.combos ?? []).filter(c => c.componentes.some(x => x.productoId === productoId)); },
    guardarCombo(c) {
      const combo = { id: c.id || 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nombre: String(c.nombre).trim(), seccion: String(c.seccion ?? '').trim(), codigo: String(c.codigo ?? '').trim(), componentes: c.componentes.map(x => ({ productoId: x.productoId, cantidad: String(x.cantidad).trim() })) };
      if (combo.seccion) api.crearSeccion(combo.seccion, false);
      e.combos = (e.combos ?? []).some(x => x.id === combo.id) ? e.combos.map(x => (x.id === combo.id ? combo : x)) : [...(e.combos ?? []), combo];
      guardar(); return combo;
    },
    borrarCombo(id) { e.combos = (e.combos ?? []).filter(x => x.id !== id); guardar(); },
    borrarItem(id) { e.catalogo = e.catalogo.filter(x => x.id !== id); guardar(); },

    /* Emisión: asigna número y control, y guarda el documento por valor. */
    _asignar(doc, fecha) {
      const c = e.contadores, tipo = doc.tipo;
      c[tipo] = (c[tipo] ?? 0) + 1;
      const numero = tipo === 'PROFORMA' ? `P-${String(c.PROFORMA).padStart(4, '0')}` : F.formatearNumero(c[tipo]);
      const out = { ...doc, id: `${{ FACTURA: 'fac', NOTA_CREDITO: 'nc', NOTA_DEBITO: 'nd', PROFORMA: 'prf' }[tipo]}-${c[tipo]}`, numero, fechaEmision: fecha ?? caracasIso(ahora()), registradoEl: new Date().toISOString() };
      if (tipo !== 'PROFORMA') { c.control += 1; out.numeroControl = F.formatearControl(c.control); }
      e.docs = [...e.docs, out];
      return out;
    },
    emitirFactura(draft, { fecha, tipo, extra } = {}) {
      const ctx = { tipo: tipo ?? e.perfil.tipo }, c = F.calcular(draft, ctx);
      if (c.errores.length) throw new Error(c.errores[0]);
      const doc = api._asignar({ ...F.construirDocumento(draft, ctx, e.perfil, fecha ?? caracasIso(ahora())), tipo: 'FACTURA', ...(extra ?? {}) }, fecha);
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
    /** conDatos: false (vacío) | true o 'demo' | 'extremo' (peores casos realistas) | 'uno' (un solo documento) | 'mil' (1.000 facturas). */
    reiniciar({ conDatos = false } = {}) {
      const perfil = e?.perfil; e = vacio(); if (perfil) e.perfil = perfil;
      const modo = conDatos === true ? 'demo' : conDatos || null;
      if (e.perfil?.extremo && modo !== 'extremo') e.perfil = { ...e.perfil, nombre: PERFIL_DEMO.nombre, domicilio: PERFIL_DEMO.domicilio, extremo: undefined };
      e.catalogo = modo ? CATALOGO_DEMO.map(x => ({ ...x })) : []; e.sembrado = !!modo;
      e.combos = modo && modo !== 'extremo' ? [{ id: 'k1', nombre: 'Combo de oficina', seccion: '', codigo: 'COMBO-01', componentes: [{ productoId: 'c1', cantidad: '2' }, { productoId: 'c2', cantidad: '1' }] }] : [];
      if (modo === 'extremo') { api._sembrarExtremo(); } else if (modo === 'uno') { api._sembrarUno(); } else if (modo === 'mil') { api._sembrarMuchos(1000); } else if (modo) api._sembrar();
      guardar();
    },
    _sembrarUno() {
      const D = F.draftVacio();
      api._asignar({ ...F.construirDocumento({ ...D, receptor: { rif: 'V-12345678-9', nombre: 'María Pérez', contribuyente: false }, items: [{ key: 1, descripcion: 'Servicio de diseño', cantidad: '1', precio: '300,00', alicuota: 'G', regalo: false }] }, { tipo: e.perfil.tipo }, e.perfil, caracasIso(ahora())), tipo: 'FACTURA' });
    },
    /** Peores casos realistas (razón social larga del Registro Mercantil, nombres de una sola letra, ñ y tildes, montos de 9 dígitos, descripciones largas, decimales). */
    _sembrarExtremo() {
      e.perfil = { ...e.perfil, extremo: true, nombre: 'Inversiones y Representaciones Internacionales del Centro-Occidente de Venezuela, Sociedad de Responsabilidad Limitada', domicilio: 'Avenida Intercomunal Barquisimeto–Cabudare, Centro Empresarial Torre Norte, piso 14, oficina 14-B, urbanización Los Cardones, Cabudare, municipio Palavecino, estado Lara, Venezuela' };
      const it = (key, descripcion, cantidad, precio, alicuota, regalo = false) => ({ key, descripcion, cantidad, precio, alicuota, regalo });
      const cli = (rif, nombre, contribuyente) => ({ rif, nombre, contribuyente });
      const D = (receptor, items) => ({ ...F.draftVacio(), receptor, items });
      const fe = d => caracasIso(new Date(Date.UTC(ahora().getUTCFullYear(), ahora().getUTCMonth(), d, 14)));
      const largo = 'Corporación Internacional de Distribución y Comercialización de Materiales de Oficina, Papelería y Suministros Industriales del Centro-Occidente, C.A.';
      const f1 = api.emitirFactura(D(cli('J-40123456-7', largo, true), [it(1, 'Resma de papel carta 75 g/m² blanca, caja de 10 paquetes de 500 hojas con certificación FSC y embalaje industrial reforzado', '1250', '1.234.567,89', 'G'), it(2, 'Ñ', '0,125', '9,99', 'E'), it(3, 'Reloj de lujo', '12', '98.765.432,10', 'A')]), { fecha: fe(2), tipo: 'ORDINARIO' });
      api.emitirFactura(D(cli('V-1234567-8', 'Jo', false), [it(1, 'Servicio', '1', '0,01', 'R')]), { fecha: fe(3), tipo: 'ORDINARIO' });
      api.emitirFactura(D(cli('E-84567123-0', 'Ñandú Pérez-Niño de la Concepción y Villalobos Hernández', false), [it(1, 'Arroz 1 kg', '3', '3,50', 'E'), it(2, 'Lapicero promocional', '1', '5,00', 'G', true)]), { fecha: fe(4), tipo: 'ORDINARIO' });
      api.emitirNotaCredito({ facturaId: f1.id, caso: 'DEVOLUCION', motivo: 'Ajuste por devolución parcial de la mercancía despachada en el lote 7 por embalaje dañado durante el transporte terrestre', sel: { 1: { sel: true, cant: '250' } } }, { fecha: fe(5) });
    },
    _sembrarMuchos(n) {
      const nombres = ['Distribuidora Ávila, C.A.', 'María Pérez', 'Joyería Caracas, C.A.', 'Papelería Central, C.A.', 'Consumidor final'];
      const base = Date.UTC(ahora().getUTCFullYear(), ahora().getUTCMonth(), 1, 14);
      for (let i = 0; i < n; i++) {
        const d = { ...F.draftVacio(), receptor: { rif: i % 2 ? 'J-40123456-7' : 'V-12345678-9', nombre: nombres[i % nombres.length], contribuyente: !!(i % 2) }, items: [{ key: 1, descripcion: 'Resma de papel carta', cantidad: String(1 + (i % 9)), precio: '25,00', alicuota: i % 5 ? 'G' : 'E', regalo: false }] };
        api._asignar({ ...F.construirDocumento(d, { tipo: e.perfil.tipo }, e.perfil, caracasIso(new Date(base + (i % 28) * 864e5))), tipo: 'FACTURA' }, caracasIso(new Date(base + (i % 28) * 864e5 + i * 1000)));
      }
    },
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
      api._retencionDeEjemplo();
      api.igtfDeEjemplo();
    },
    /** Demostración: el cliente Joyería Caracas te envía el comprobante de retención (75 % del IVA) de su factura. */
    _retencionDeEjemplo() {
      const f = e.docs.find(d => d.tipo === 'FACTURA' && d.estado !== 'ANULADO' && d.receptor.rif === 'J-30987654-3');
      if (!f || e.docs.some(d => d.retencionRecibida)) return false;
      const fecha = String(f.fechaEmision).slice(0, 10);
      const monto = F.r2(f.totales.porAlicuota.reduce((s, x) => s + x.iva + (x.adicional || 0), 0) * 0.75);
      e.docs = e.docs.map(d => (d.id === f.id ? { ...d, retencionRecibida: { numero: `${fecha.slice(0, 4)}${fecha.slice(5, 7)}00000087`, fecha, monto } } : d));
      return true;
    },
    /** Demostración: si eres contribuyente Especial, la venta que María Pérez pagó en parte en divisas lleva su IGTF (3 %),
     *  para que el libro de ventas tenga qué declarar. Solo en datos de ejemplo y si ninguna factura tiene IGTF todavía. */
    igtfDeEjemplo() {
      if (!e.sembrado || e.perfil.tipo !== 'ESPECIAL' || e.docs.some(d => d.totales.igtf > 0)) return false;
      const f = e.docs.find(d => d.tipo === 'FACTURA' && d.estado !== 'ANULADO' && d.receptor.rif === 'V-12345678-9' && d.pago?.divisaBs > 0);
      if (!f) return false;
      const igtf = F.r2(Math.min(f.pago.divisaBs, f.totales.totalNeto) * 0.03);
      e.docs = e.docs.map(d => (d.id === f.id ? { ...d, emisor: { ...d.emisor, tipo: 'ESPECIAL' }, totales: { ...d.totales, igtf, totalPagar: F.r2(d.totales.totalNeto + igtf) } } : d));
      guardar();
      return true;
    },
  };

  e = leer();
  if (!e) { e = vacio(); api.reiniciar({ conDatos: true }); }
  else if (e.sembrado) { if (api._retencionDeEjemplo()) guardar(); api.igtfDeEjemplo(); }   // datos de demostración anteriores a estos ejemplos
  return api;
}
