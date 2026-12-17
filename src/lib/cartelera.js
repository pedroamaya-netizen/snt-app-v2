/* Cartelera fiscal del contribuyente (misma idea que «Mi Cartelera» de SeniatApp): lo que hay que pagar y lo que ya se pagó.
 *  · «Por pagar»: hasta 10 obligaciones sin pagar, próximas (vencen en 30 días) y vencidas (vencieron en los últimos 30). Vencidas primero.
 *  · «Pagadas»: hasta 10 pagos y declaraciones de los últimos 30 días, la más reciente primero.
 * Las fechas salen del calendario REFERENCIAL de fiscal.js; los pagos y declaraciones son datos de demostración guardados en este navegador. */
import * as F from './fiscal.js';

const CLAVE = 'snt-app.cartelera.v1';
export const VENTANA = 30;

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
    .map(e => ({ ...e, estado: e.dias < 0 ? 'VENCIDA' : 'PROXIMA', prioridad: prioridadDe(e.dias), montoEstimado: declaradas[e.id]?.monto ?? null }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 10);
  const pagadas = Object.entries(pagos).map(([id, p]) => ({ id, ...p, ...(todas.find(e => e.id === id) ?? { titulo: id, detalle: '', tipo: 'iva' }), obligacion: id }))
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
const diaAntes = iso => new Date(Date.parse(iso + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);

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
      const demo = (x, n) => (x.tipo === 'iva' ? 1842.6 : 3420 + n * 10);
      const transacciones = todas.map((x, n) => ({ x, n })).filter(({ x }) => x.dias <= 0 && x.dias >= -365)
        .map(({ x, n }) => { const p = e.pagos[x.id]; return p || x.dias < -VENTANA ? { id: x.id, tipo: x.tipo, titulo: titulo(x), detalle: x.detalle, fecha: p?.fecha ?? x.fecha, monto: p?.monto ?? demo(x, n), origen: p?.origen ?? 'PAGO' } : null; })
        .filter(Boolean).sort((a, b) => b.fecha.localeCompare(a.fecha));
      const compromisos = todas.map((x, n) => ({ x, n })).filter(({ x }) => !e.pagos[x.id] && x.dias >= -VENTANA && x.dias <= 90)
        .map(({ x, n }) => ({ id: x.id, tipo: x.tipo, titulo: titulo(x), detalle: x.detalle, fecha: x.fecha, dias: x.dias, vencido: x.dias < 0, monto: e.declaradas[x.id]?.monto ?? demo(x, n), estimado: e.declaradas[x.id]?.monto == null }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      return { transacciones, compromisos, anio: y };
    },
    resumen() { const c = api.obtener(); return { porPagar: c.porPagar.length, vencidas: c.porPagar.filter(x => x.estado === 'VENCIDA').length, proxima: c.porPagar[0] ?? null }; },
    reiniciar({ conDatos } = {}) { if (conDatos) sembrar(); else e = { pagos: {}, declaradas: {}, sembrado: true }; guardar(); },
  };
  return api;
}
