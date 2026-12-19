/* Cartelera fiscal del contribuyente (misma idea que «Mi Cartelera» de SeniatApp): lo que hay que pagar y lo que ya se pagó.
 *  · «Por pagar»: hasta 10 obligaciones sin pagar, próximas (vencen en 30 días) y vencidas (vencieron en los últimos 30). Vencidas primero.
 *  · «Pagadas»: hasta 10 pagos y declaraciones de los últimos 30 días, la más reciente primero.
 * Las fechas salen del calendario REFERENCIAL de fiscal.js; los pagos y declaraciones son datos de demostración guardados en este navegador. */
import * as F from './fiscal.js';

const CLAVE = 'snt-app.cartelera.v1';
export const VENTANA = 30;

/** Monto de demostración de una obligación (el mismo en la cartelera y en el estado de cuenta): IVA 1.842,60 · ISLR 3.420 + 10 por posición. */
export const montoDemo = (x, n) => (x.tipo === 'iva' ? 1842.6 : 3420 + n * 10);
/** Días que tarda un pago en conciliarse con lo declarado (simulado). */
export const DIAS_CONCILIACION = 2;

export const prioridadDe = dias => (dias < 0 ? null : dias <= 7 ? 'ALTA' : dias <= 15 ? 'MEDIA' : 'BAJA');

/** Obligaciones de los años vecinos al de `hoy`, con id estable («iva-2026-12-15»). */
export function obligaciones(hoy, terminal) {
  const y = Number(hoy.slice(0, 4));
  return [y - 1, y, y + 1].flatMap(a => F.calendario(a, terminal)).map(e => ({ ...e, id: `${e.tipo}-${e.fecha}` }));
}

/** Arma la cartelera. `pagos`: { id: { fecha, monto|null, origen } } · `declaradas`: { id: { monto } }. */
export function armarCartelera(hoy, terminal, { pagos = {}, declaradas = {} } = {}) {
  const todas = obligaciones(hoy, terminal);
  const porPagar = todas.map(e => ({ ...e, dias: F.diasHasta(hoy, e.fecha) }))
    .filter(e => !pagos[e.id] && e.dias >= -VENTANA && e.dias <= VENTANA)
    .map(e => ({ ...e, estado: e.dias < 0 ? 'VENCIDA' : 'PROXIMA', prioridad: prioridadDe(e.dias), montoEstimado: declaradas[e.id]?.monto ?? montoDemo(e, todas.findIndex(t => t.id === e.id)), declarada: declaradas[e.id]?.monto != null }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 10);
  const pagadas = Object.entries(pagos).map(([id, p]) => ({ ...(todas.find(e => e.id === id) ?? { titulo: id, detalle: '', tipo: 'iva' }), id, ...p, vencimiento: todas.find(e => e.id === id)?.fecha ?? p.fecha, obligacion: id }))   // la fecha que manda es la del pago, no la del vencimiento (se puede pagar antes)
    .filter(p => { const d = F.diasHasta(hoy, p.fecha); return d <= 0 && d >= -VENTANA; })
    .sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 10);
  const ult = todas.at(-1)?.fecha ?? null;
  return { porPagar, pagadas, cubiertoHasta: ult };
}

/** Estado de una obligación para el calendario. */
export function estadoDe(e, hoy, pagos = {}) {
  if (pagos[e.id]) return 'PAGADA';
  const d = F.diasHasta(hoy, e.fecha);
  return d < -VENTANA ? 'CERRADA' : d < 0 ? 'VENCIDA' : d <= VENTANA ? 'PROXIMA' : 'FUTURA';
}

const hoyDe = app => new Date(app.hoy().getTime() - 4 * 3600e3).toISOString().slice(0, 10);
const diaDespues = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const diaAntes = iso => new Date(Date.parse(iso + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);

/** «PL-20261218-0001»: fecha del pago y consecutivo. */
export const numeroPlanilla = (hoyIso, n) => `PL-${hoyIso.replace(/-/g, '')}-${String(n).padStart(4, '0')}`;

export function crearCartelera(app, storage = globalThis.localStorage) {
  const leer = () => { try { return JSON.parse(storage?.getItem(CLAVE)) ?? { pagos: {}, declaradas: {}, sembrado: false }; } catch { return { pagos: {}, declaradas: {}, sembrado: false }; } };
  let e = leer();
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify(e)); } catch { /* sin almacenamiento */ } };
  const terminal = () => F.terminalRif(app.store.perfil.rif);
  const sembrar = () => {
    const hoy = hoyDe(app), vencidas = obligaciones(hoy, terminal()).filter(x => x.fecha <= hoy && F.diasHasta(hoy, x.fecha) >= -VENTANA);
    e = { pagos: {}, declaradas: {}, sembrado: true };
    vencidas.forEach((x, n) => { e.pagos[x.id] = { fecha: diaAntes(x.fecha), monto: x.tipo === 'iva' ? 1842.6 : 3420 + n * 10, origen: 'PAGO' }; });   // demostración: lo ya vencido está pagado
  };
  if (!e.sembrado && storage?.getItem(CLAVE) == null) { try { sembrar(); guardar(); } catch { /* sin fecha */ } }
  const api = {
    obtener: () => armarCartelera(hoyDe(app), terminal(), e),
    calendario(anio) { const hoy = hoyDe(app); return F.calendario(anio, terminal()).map(x => ({ ...x, id: `${x.tipo}-${x.fecha}` })).map(x => ({ ...x, estado: estadoDe(x, hoy, e.pagos), dias: F.diasHasta(hoy, x.fecha) })); },
    terminal,
    /** Estado de cuenta: transacciones de los últimos 12 meses (pagos y declaraciones) y compromisos (por pagar, hasta 90 días y vencidos de los últimos 30). Los montos son de demostración. */
    estadoCuenta() {
      const hoy = hoyDe(app), term = terminal(), y = Number(hoy.slice(0, 4));
      const todas = obligaciones(hoy, term).map(x => ({ ...x, dias: F.diasHasta(hoy, x.fecha) }));
      const periodo = x => { const a = Number(x.fecha.slice(0, 4)), m = Number(x.fecha.slice(5, 7)); return x.tipo === 'iva' ? `${m === 1 ? a - 1 : a}` : x.detalle.startsWith('Ejercicio') ? `${a - 1}` : `${a}`; };
      const titulo = x => (x.tipo === 'iva' ? `${x.titulo} ${periodo(x)}` : x.titulo === 'ISLR definitiva' ? `ISLR definitiva, ejercicio ${periodo(x)}` : `${x.titulo} ${periodo(x)}, ${x.detalle.toLowerCase()}`);
      const demo = montoDemo;
      const transacciones = todas.map((x, n) => ({ x, n })).filter(({ x }) => { const p = e.pagos[x.id], d = p ? F.diasHasta(hoy, p.fecha) : x.dias; return d <= 0 && d >= -365; })   // un pago adelantado cuenta por la fecha en que se pagó
        .map(({ x, n }) => { const p = e.pagos[x.id]; return p || x.dias < -VENTANA ? { id: x.id, tipo: x.tipo, titulo: titulo(x), detalle: x.detalle, fecha: p?.fecha ?? x.fecha, monto: p?.monto ?? demo(x, n), origen: p?.origen ?? 'PAGO', conciliado: !p?.conciliaEl || p.conciliaEl <= hoy, banco: p?.banco ?? null, planilla: p?.planilla ?? null, referencia: p?.referencia ?? null, conciliaEl: p?.conciliaEl ?? null } : null; })
        .filter(Boolean).sort((a, b) => b.fecha.localeCompare(a.fecha));
      const compromisos = todas.map((x, n) => ({ x, n })).filter(({ x }) => !e.pagos[x.id] && x.dias >= -VENTANA && x.dias <= 90)
        .map(({ x, n }) => ({ id: x.id, tipo: x.tipo, titulo: titulo(x), detalle: x.detalle, fecha: x.fecha, dias: x.dias, vencido: x.dias < 0, monto: e.declaradas[x.id]?.monto ?? demo(x, n), estimado: e.declaradas[x.id]?.monto == null }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      return { transacciones, compromisos, anio: y };
    },
    /** Planilla de pago de una obligación pendiente: lo que se muestra antes de pagar. El número se asigna al pagar (se previsualiza el siguiente). */
    planillaPara(id) {
      const hoy = hoyDe(app), todas = obligaciones(hoy, terminal()), i = todas.findIndex(x => x.id === id), x = todas[i]; if (!x) return null;
      const d = e.declaradas[id]?.monto; if (e.pagos[id]) return null;
      return { id, tipo: x.tipo, titulo: x.titulo, detalle: x.detalle, vencimiento: x.fecha, dias: F.diasHasta(hoy, x.fecha), monto: d ?? montoDemo(x, i), estimado: d == null, numero: numeroPlanilla(hoy, (e.planillas ?? 0) + 1) };
    },
    /** Paga con planilla (simulado): registra el pago, lo saca de «Por pagar» y de «Compromisos» y deja una transacción «no conciliada» por unos días. */
    pagar(id, { banco }) {
      const p = api.planillaPara(id); if (!p) throw new Error('Esa obligación ya está pagada o no existe.');
      if (!F.BANCOS.includes(banco)) throw new Error('Elige el banco con el que pagas.');
      const hoy = hoyDe(app); e.planillas = (e.planillas ?? 0) + 1;
      const referencia = String(10000000 + ((e.planillas * 7919 + Number(hoy.replace(/-/g, '')) % 99991) * 31) % 89999999);
      e.pagos[id] = { fecha: hoy, monto: p.monto, origen: 'PAGO', banco, planilla: p.numero, referencia, conciliaEl: diaDespues(hoy, DIAS_CONCILIACION) };
      guardar(); return { ...p, banco, referencia, fecha: hoy, conciliaEl: e.pagos[id].conciliaEl };
    },
    /** Datos del pago hecho con planilla (para el comprobante), o null. */
    pagoDe(id) { const p = e.pagos[id]; if (!p?.planilla) return null; const x = obligaciones(hoyDe(app), terminal()).find(o => o.id === id); return { id, titulo: x?.titulo ?? id, detalle: x?.detalle ?? '', tipo: x?.tipo ?? 'iva', ...p }; },
    resumen() { const c = api.obtener(); return { porPagar: c.porPagar.length, vencidas: c.porPagar.filter(x => x.estado === 'VENCIDA').length, proxima: c.porPagar[0] ?? null }; },
    reiniciar({ conDatos } = {}) { e = { pagos: {}, declaradas: {}, sembrado: true, planillas: 0 }; if (conDatos) sembrar(); else e = { pagos: {}, declaradas: {}, sembrado: true }; guardar(); },
  };
  return api;
}
