/* Estado de cuenta (como «Estado de cuenta» de la app oficial): lo que ya pagaste o declaraste (Transacciones) y lo que debes (Compromisos).
 * Se filtra por impuesto y por texto; cada fila abre su detalle. Los montos y fechas salen de la cartelera y son de demostración. */
import { esc, ico, fechaCorta, plural, MESES } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { pagarConPlanilla } from './pago-planilla.js';
import { bajarPdf } from './descargas.js';

const IMPUESTOS = [['iva', 'IVA'], ['islr', 'ISLR']];
const estado = app => (app.s.ec ??= { vista: 'transacciones', imp: null, q: '', per: 'todo', desde: '', hasta: '', conc: false });
const PERIODOS = [['todo', 'Todo'], ['mes', 'Este mes'], ['3m', '3 meses'], ['anio', 'Este año'], ['anterior', 'Año anterior'], ['rango', 'Elegir meses']];
const hoyIso = app => new Date(app.hoy().getTime() - 4 * 3600e3).toISOString().slice(0, 10);
/** Rango [desde, hasta] (AAAA-MM-DD, inclusive) del período elegido; null en cada extremo = sin límite. */
export function rangoPeriodo(st, hoy) {
  const y = Number(hoy.slice(0, 4)), m = hoy.slice(0, 7), ult = ym => { const [a, b] = ym.split('-').map(Number); return `${ym}-${String(new Date(a, b, 0).getDate()).padStart(2, '0')}`; };
  if (st.per === 'mes') return [`${m}-01`, ult(m)];
  if (st.per === '3m') { const d = new Date(Date.UTC(y, Number(hoy.slice(5, 7)) - 3, 1)); return [d.toISOString().slice(0, 10), ult(m)]; }
  if (st.per === 'anio') return [`${y}-01-01`, `${y}-12-31`];
  if (st.per === 'anterior') return [`${y - 1}-01-01`, `${y - 1}-12-31`];
  if (st.per === 'rango') return [st.desde ? `${st.desde}-01` : null, st.hasta ? ult(st.hasta) : null];
  return [null, null];
}
const sinTildes = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const mesDe = iso => `${MESES[Number(iso.slice(5, 7)) - 1][0].toUpperCase()}${MESES[Number(iso.slice(5, 7)) - 1].slice(1)} ${iso.slice(0, 4)}`;
const bs = n => `<small>Bs.</small> <b class="num">${F.fmt(n)}</b>`;
const cuando = d => (d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : d > 1 ? `Vence en ${d} días` : d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`);
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

const filtrar = (lista, st, hoy) => {
  const q = sinTildes(st.q.trim()), [d, h] = rangoPeriodo(st, hoy);
  return lista.filter(x => (!st.imp || x.tipo === st.imp) && (!d || x.fecha >= d) && (!h || x.fecha <= h) && (!st.conc || x.conciliado === false) && (!q || sinTildes(`${x.titulo} ${x.detalle} ${fechaCorta(x.fecha)}`).includes(q)));
};

const filaTransaccion = t => `<button type="button" class="ec-fila" data-act="ver" data-k="t" data-id="${esc(t.id)}">
  <span class="ec-ic">${ico(t.tipo === 'iva' ? 'factura' : 'reporte', 'width="20" height="20"')}</span>
  <span class="ec-t"><b>${esc(t.titulo)}</b><span class="sub">${t.origen === 'PAGO' ? 'Pago' : 'Declaración'} · ${esc(fechaCorta(t.fecha))}${t.conciliado === false ? ' · <b class="noconc">No conciliado</b>' : ''}</span></span>
  <span class="ec-monto">${bs(t.monto)}</span></button>`;

const filaCompromiso = c => { const d = new Date(`${c.fecha}T12:00:00`);
  return `<button type="button" class="ec-fila" data-act="ver" data-k="c" data-id="${esc(c.id)}">
  <span class="ec-fecha ${c.vencido ? 'venc' : ''}"><b class="num">${c.fecha.slice(8)}</b><small>${MESES[d.getMonth()].slice(0, 3).toUpperCase()}</small></span>
  <span class="ec-t"><b>${esc(c.titulo)}</b><span class="sub ${c.vencido ? 'neg' : ''}">${cuando(c.dias)}</span></span>
  <span class="ec-monto">${bs(c.monto)}</span></button>`; };

function vistaTransacciones(lista, st) {
  const total = lista.reduce((s, x) => s + x.monto, 0);
  const meses = [...new Set(lista.map(x => x.fecha.slice(0, 7)))];
  return `<div class="ec-resumen"><span class="sub">${esc(st.per === 'todo' ? 'Últimos 12 meses' : (PERIODOS.find(p => p[0] === st.per) ?? [])[1] ?? '')}${st.conc ? ' · no conciliados' : ''}</span><div class="ec-total"><small>Bs.</small> <b class="num">${F.fmt(total)}</b></div><span class="sub">${plural(lista.length, 'transacción', 'transacciones')}</span></div>
    ${lista.length ? meses.map(m => { const xs = lista.filter(x => x.fecha.startsWith(m));
      return `<div class="ec-mes"><h2>${esc(mesDe(`${m}-01`))}</h2><span class="num">Bs. ${F.fmt(xs.reduce((s, x) => s + x.monto, 0))}</span></div><div class="grupo">${xs.map(filaTransaccion).join('')}</div>`; }).join('')
      : '<div class="card vacio">No hay transacciones con ese filtro.</div>'}`;
}

function vistaCompromisos(lista) {
  const total = lista.reduce((s, x) => s + x.monto, 0), venc = lista.filter(x => x.vencido).length;
  return `<div class="ec-resumen"><span class="sub">Por pagar</span><div class="ec-total"><small>Bs.</small> <b class="num">${F.fmt(total)}</b></div>
    <span class="sub">${plural(lista.length, 'compromiso', 'compromisos')}${venc ? `, <span class="neg">${plural(venc, 'vencido', 'vencidos')}</span>` : ''}</span></div>
    ${lista.length ? `<div class="grupo">${lista.map(filaCompromiso).join('')}</div>` : '<div class="card vacio"><b>Estás al día.</b><br>No tienes compromisos con ese filtro.</div>'}`;
}

export default {
  tab: 'inicio',
  titulo: () => 'Estado de cuenta',
  atras: () => '#/inicio',
  atrasPrevia: true,
  html(app) {
    const st = estado(app), ec = app.cartelera.estadoCuenta(), p = app.store.perfil;
    const hoy = hoyIso(app), lista = filtrar(st.vista === 'transacciones' ? ec.transacciones : ec.compromisos, st, hoy), noConc = ec.transacciones.filter(t => t.conciliado === false).length;
    return `<p class="sub" style="margin:0 0 12px">${esc(p.nombre)}, RIF ${esc(F.formatearRif(p.rif))}</p>
      <div class="segmento seg-docs" role="group" aria-label="Vista">${[['transacciones', 'Transacciones'], ['compromisos', 'Compromisos']].map(([k, t]) => `<button type="button" data-act="vista" data-v="${k}" aria-pressed="${st.vista === k}">${t}</button>`).join('')}</div>
      <label class="campo vid-buscar"><span class="vid-lupa">${ico('buscar', 'width="18" height="18"')}</span><input type="search" data-f="qec" data-in="q" value="${esc(st.q)}" placeholder="Buscar" aria-label="Buscar en el estado de cuenta" autocomplete="off"></label>
      <div class="chips ec-chips" role="group" aria-label="Impuesto">${IMPUESTOS.map(([k, t]) => `<button type="button" class="chip" data-act="imp" data-v="${k}" aria-pressed="${st.imp === k}">${t}</button>`).join('')}</div>
      <div class="chips ec-chips" role="group" aria-label="Período">${PERIODOS.map(([k, t]) => `<button type="button" class="chip" data-act="per" data-v="${k}" aria-pressed="${st.per === k}">${t}</button>`).join('')}</div>
      ${st.per === 'rango' ? `<div class="ec-rango"><label class="campo"><span>Desde</span><input type="month" data-f="ecd" data-in="desde" value="${esc(st.desde)}"></label><label class="campo"><span>Hasta</span><input type="month" data-f="ech" data-in="hasta" value="${esc(st.hasta)}"></label></div>` : ''}
      ${st.vista === 'transacciones' ? `<div class="chips ec-chips" role="group" aria-label="Conciliación"><button type="button" class="chip" data-act="conc" aria-pressed="${st.conc}">No conciliados${noConc ? ` <span class="num">${noConc}</span>` : ''}</button></div>` : ''}
      ${st.vista === 'transacciones' ? vistaTransacciones(lista, st) : vistaCompromisos(lista)}
      <div class="aviso" style="margin-top:14px">Montos y fechas de demostración. El estado de cuenta oficial lo emite el SENIAT.</div>`;
  },
  entrada: { q: (app, el) => { estado(app).q = el.value; app.render(); }, desde: (app, el) => { estado(app).desde = el.value; app.render(); }, hasta: (app, el) => { estado(app).hasta = el.value; app.render(); } },
  act: {
    per: (app, el) => { estado(app).per = el.dataset.v; app.render(); },
    conc: app => { const st = estado(app); st.conc = !st.conc; app.render(); },
    vista: (app, el) => { estado(app).vista = el.dataset.v; app.render(); },
    imp: (app, el) => { const st = estado(app); st.imp = st.imp === el.dataset.v ? null : el.dataset.v; app.render(); },
    ver: (app, el) => {
      const ec = app.cartelera.estadoCuenta(), comp = el.dataset.k === 'c';
      const x = (comp ? ec.compromisos : ec.transacciones).find(i => i.id === el.dataset.id); if (!x) return;
      const d = new Date(`${x.fecha}T12:00:00`);
      app.hoja({
        titulo: x.titulo,
        html: () => `<div class="ec-estado ${comp ? (x.vencido ? 'venc' : 'prox') : x.conciliado === false ? 'prox' : 'ok'}">${comp ? (x.vencido ? 'Vencido' : 'Por pagar') : x.conciliado === false ? 'Pagado · no conciliado' : 'Pagado'}</div>
          <div class="fila"><span class="k">Contribuyente</span><span class="v">${esc(app.store.perfil.nombre)}</span></div>
          <div class="fila"><span class="k">RIF</span><span class="v">${esc(F.formatearRif(app.store.perfil.rif))}</span></div>
          <div class="fila"><span class="k">Impuesto</span><span class="v">${x.tipo === 'iva' ? 'IVA' : 'ISLR'}</span></div>
          <div class="fila"><span class="k">Concepto</span><span class="v">${esc(x.detalle)}</span></div>
          <div class="fila"><span class="k">${comp ? 'Vence' : x.origen === 'PAGO' ? 'Pagado el' : 'Declarado el'}</span><span class="v">${DIAS[d.getDay()]}, ${esc(fechaCorta(x.fecha))}</span></div>
          ${!comp && x.planilla ? `<div class="fila"><span class="k">Planilla</span><span class="v num">${esc(x.planilla)}</span></div><div class="fila"><span class="k">Banco</span><span class="v">${esc(x.banco)}</span></div><div class="fila"><span class="k">Referencia</span><span class="v num">${esc(x.referencia)}</span></div><div class="fila"><span class="k">Conciliación</span><span class="v">${x.conciliado === false ? `Pendiente · prevista el ${esc(fechaCorta(x.conciliaEl))}` : 'Conciliado'}</span></div>` : ''}
          ${comp ? `<div class="fila"><span class="k">Situación</span><span class="v ${x.vencido ? 'neg' : ''}">${esc(cuando(x.dias))}</span></div>` : ''}
          <div class="fila total"><span class="k">${comp && x.estimado ? 'Monto estimado' : 'Monto'}</span><span class="v num">Bs. ${F.fmt(x.monto)}</span></div>
          ${comp ? `<div class="aviso" style="margin-top:12px">Con la planilla registras el pago en esta demostración; el pago real se hace por los canales del SENIAT.</div>
            <div class="acciones" style="margin-top:12px"><button type="button" class="btn" data-act="pagar">Pagar con planilla</button></div>` : x.planilla ? `<div class="acciones" style="margin-top:12px"><button type="button" class="btn sec2" data-act="pdf-planilla">${ico('bajar')} Descargar planilla (PDF)</button></div>` : '<div class="aviso ok" style="margin-top:12px">Datos de demostración.</div>'}`,
        act: { pagar: a => { a.cerrarHoja(); setTimeout(() => pagarConPlanilla(a, x.id), 0); }, 'pdf-planilla': a => { const p = a.cartelera.pagoDe(x.id); if (p) bajarPdf(a, 'planilla', { ...p, numero: p.planilla, vencimiento: x.fecha }); } },
      });
    },
  },
};
