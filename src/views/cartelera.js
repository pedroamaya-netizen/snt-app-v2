/* Cartelera fiscal: lo que debes pagar (vencidas primero) y lo que ya pagaste en los últimos 30 días. */
import { esc, ico, fechaCorta, bsNeg, plural } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { pagarConPlanilla } from './pago-planilla.js';
import { MESES } from '../ui.js';

const EST = { PAGADA: ['Pagada', 'prio-ok'], VENCIDA: ['Vencida', 'prio-vencida'], PROXIMA: ['Próxima', 'prio-media'], FUTURA: ['', ''], CERRADA: ['', ''] };
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const hoyDe = app => new Date(app.hoy().getTime() - 4 * 3600e3).toISOString().slice(0, 10);
const SEGS = [['pagar', 'Por pagar'], ['calendario', 'Calendario'], ['pagadas', 'Pagadas']];
const PRIO = { ALTA: ['Alta', 'prio-alta'], MEDIA: ['Media', 'prio-media'], BAJA: ['Baja', 'prio-baja'] };
const cuando = e => (e.dias === 0 ? 'vence hoy' : e.dias === 1 ? 'vence mañana' : e.dias > 1 ? `vence en ${e.dias} días` : e.dias === -1 ? 'venció ayer' : `venció hace ${-e.dias} días`);
const etiqueta = e => (e.estado === 'VENCIDA' ? ['Vencida', 'prio-vencida'] : PRIO[e.prioridad]);

const filaDebe = e => { const [t, c] = etiqueta(e); return `<button type="button" class="cart-fila" data-act="ver" data-id="${esc(e.id)}">
  <span class="cart-ic ${c}">${ico(e.tipo === 'iva' ? 'factura' : 'reporte', 'width="22" height="22"')}</span>
  <span class="cart-t"><b>${esc(e.titulo)}</b><span class="sub">${esc(e.detalle)} · ${esc(fechaCorta(e.fecha))}</span><span class="sub ${e.estado === 'VENCIDA' ? 'neg' : ''}">${esc(cuando(e))}${e.montoEstimado != null ? ` · Bs. ${F.fmt(e.montoEstimado)}` : ' · Sin declarar'}</span></span>
  <span class="cart-badge ${c}">${t}</span></button>`; };
const filaPagada = p => `<button type="button" class="cart-fila" data-act="ver-pago" data-id="${esc(p.id)}">
  <span class="cart-ic prio-ok">${ico('check', 'width="22" height="22"')}</span>
  <span class="cart-t"><b>${esc(p.titulo)}</b><span class="sub">${p.origen === 'PAGO' ? 'Pago' : 'Declaración'} · ${esc(fechaCorta(p.fecha))}</span></span>
  <span class="cart-monto num">${p.monto != null ? bsNeg(p.monto) : ''}</span></button>`;

function vistaPagar(app, c) {
  const vencidas = c.porPagar.filter(x => x.estado === 'VENCIDA').length;
  return `${vencidas ? `<div class="aviso mal" role="alert"><b>${plural(vencidas, 'obligación vencida', 'obligaciones vencidas')}.</b> Ponte al día cuanto antes para evitar sanciones.</div>` : ''}
    ${c.porPagar.length ? `<div class="grupo">${c.porPagar.map(filaDebe).join('')}</div>`
      : '<div class="card vacio"><b>Estás al día.</b><br>No tienes obligaciones por pagar en los próximos 30 días.</div>'}`;
}
function vistaPagadas(c) {
  return c.pagadas.length ? `<p class="sub" style="margin:0 0 10px">Pagos y declaraciones de los últimos 30 días.</p><div class="grupo">${c.pagadas.map(filaPagada).join('')}</div>`
    : '<div class="card vacio">Aún no hay pagos ni declaraciones en los últimos 30 días.</div>';
}
function vistaCalendario(app) {
  const hoy = hoyDe(app), s = (app.s.cal ??= { anio: Number(hoy.slice(0, 4)) }), ev = app.cartelera.calendario(s.anio);
  const term = app.cartelera.terminal(), porMes = Array.from({ length: 12 }, (_, m) => ev.filter(e => Number(e.fecha.slice(5, 7)) === m + 1));
  const sig = ev.find(e => e.fecha >= hoy);
  return `<div class="aviso"><b>Calendario referencial.</b> IVA el día 15 de cada mes (o el siguiente día hábil) e ISLR según el ejercicio. ${term ? `Terminal de tu RIF: <b>${esc(term)}</b>. ` : ''}El calendario oficial por terminal lo publica el SENIAT: verifícalo antes de declarar.</div>
    <div class="mes-nav" role="group" aria-label="Año"><button type="button" data-act="anio" data-d="-1" aria-label="Año anterior">${ico('atras', 'width="20" height="20"')}</button><b class="num">${s.anio}</b><button type="button" data-act="anio" data-d="1" aria-label="Año siguiente">${ico('der', 'width="20" height="20"')}</button></div>
    ${porMes.map((evs, m) => (evs.length ? `<div class="sec">${MESES[m][0].toUpperCase() + MESES[m].slice(1)}</div><div class="grupo">${evs.map(e => {
      const [t, k] = EST[e.estado], d = new Date(e.fecha + 'T12:00:00'), prox = sig && sig.id === e.id;
      return `<div class="cal-fila ${prox ? 'prox' : ''}" data-id="${esc(e.id)}"><span class="cal-dia"><b class="num">${e.fecha.slice(8)}</b><small>${DIAS[d.getDay()]}</small></span>
        <span class="cart-t"><b>${esc(e.titulo)}</b><span class="sub">${esc(e.detalle)}${prox ? ' · la próxima' : ''}</span></span>${t ? `<span class="cart-badge ${k}">${t}</span>` : ''}</div>`;
    }).join('')}</div>` : '')).join('')}`;
}

export default {
  tab: 'cartelera',
  titulo: () => 'Cartelera fiscal',
  html(app, [seg = 'pagar']) {
    const c = app.cartelera.obtener();
    return `<div class="segmento seg-docs" role="group" aria-label="Cartelera">${SEGS.map(([k, t]) => `<button type="button" data-ir="#/cartelera/${k}" aria-pressed="${seg === k}">${t}${k === 'pagar' && c.porPagar.length ? ` <span class="cuenta-mini">${c.porPagar.length}</span>` : ''}</button>`).join('')}</div>
      ${seg === 'calendario' ? vistaCalendario(app) : seg === 'pagadas' ? vistaPagadas(c) : vistaPagar(app, c)}`;
  },
  /* En el calendario: si se llega desde el detalle de un vencimiento, se centra esa fecha y se resalta unos segundos; si no, se centra la próxima. */
  montar(app, [seg]) {
    if (seg !== 'calendario') return;
    const id = app.s.calFoco; app.s.calFoco = null;
    const fila = id && document.querySelector(`#vista .cal-fila[data-id="${CSS.escape(id)}"]`);
    if (fila) { app.s.cal.visto = true; fila.scrollIntoView({ block: 'center' }); fila.classList.add('foco'); setTimeout(() => fila.isConnected && fila.classList.remove('foco'), 2600); return; }
    const p = document.querySelector('#vista .cal-fila.prox'); if (p && !app.s.cal.visto) { app.s.cal.visto = true; p.scrollIntoView({ block: 'center' }); }
  },
  act: {
    anio: (app, el) => { app.s.cal.anio += Number(el.dataset.d); app.render(); },
    ver: (app, el) => {
      const e = app.cartelera.obtener().porPagar.find(x => x.id === el.dataset.id); if (!e) return;
      const [t] = etiqueta(e);
      app.hoja({ titulo: e.titulo, html: () => `<div class="fila"><span class="k">Vencimiento</span><span class="v">${esc(fechaCorta(e.fecha))}</span></div>
        <div class="fila"><span class="k">Situación</span><span class="v">${esc(cuando(e))}</span></div>
        <div class="fila"><span class="k">Prioridad</span><span class="v">${t}</span></div>
        <div class="fila"><span class="k">Monto estimado</span><span class="v num">${e.montoEstimado != null ? `Bs. ${F.fmt(e.montoEstimado)}` : 'Sin declarar'}</span></div>
        ${e.declarada === false ? '<div class="sub" style="margin-top:-6px">Estimado: todavía no has declarado este período.</div>' : ''}
        <div class="aviso" style="margin-top:12px">Esta app te avisa cuándo pagar; el pago se hace por los canales del SENIAT. La fecha es referencial: confírmala en el calendario oficial de tu terminal.</div>
        <div class="acciones" style="margin-top:12px"><button type="button" class="btn" data-act="pagar-pl">Pagar con planilla</button><button type="button" class="btn sec2" data-act="ver-cal" data-id="${esc(e.id)}">Ver en el calendario</button></div>`,
        act: { 'pagar-pl': a => { a.cerrarHoja(); setTimeout(() => pagarConPlanilla(a, e.id), 0); }, 'ver-cal': a => { a.s.cal ??= {}; a.s.cal.anio = Number(e.fecha.slice(0, 4)); a.s.calFoco = e.id; a.cerrarHoja(); if (location.hash === '#/cartelera/calendario') a.render(); else a.ir('#/cartelera/calendario'); } } });
    },
    'ver-pago': (app, el) => {
      const p = app.cartelera.obtener().pagadas.find(x => x.id === el.dataset.id); if (!p) return;
      app.hoja({ titulo: p.titulo, html: () => `<div class="fila"><span class="k">${p.origen === 'PAGO' ? 'Pagado el' : 'Declarado el'}</span><span class="v">${esc(fechaCorta(p.fecha))}</span></div>
        ${p.monto != null ? `<div class="fila"><span class="k">Monto</span><span class="v num">Bs. ${F.fmt(p.monto)}</span></div>` : ''}
        <div class="fila"><span class="k">Período</span><span class="v">${esc(p.detalle || '—')}</span></div>
        ${p.planilla ? `<div class="fila"><span class="k">Planilla</span><span class="v num">${esc(p.planilla)}</span></div><div class="fila"><span class="k">Banco</span><span class="v">${esc(p.banco)}</span></div>` : ''}
        <div class="aviso ok" style="margin-top:12px">Datos de demostración.</div>` });
    },
  },
};
