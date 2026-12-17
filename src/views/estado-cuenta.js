/* Estado de cuenta (como «Estado de cuenta» de la app oficial): lo que ya pagaste o declaraste (Transacciones) y lo que debes (Compromisos).
 * Se filtra por impuesto y por texto; cada fila abre su detalle. Los montos y fechas salen de la cartelera y son de demostración. */
import { esc, ico, fechaCorta, plural, MESES } from '../ui.js';
import * as F from '../lib/fiscal.js';

const IMPUESTOS = [['iva', 'IVA'], ['islr', 'ISLR']];
const estado = app => (app.s.ec ??= { vista: 'transacciones', imp: null, q: '' });
const sinTildes = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const mesDe = iso => `${MESES[Number(iso.slice(5, 7)) - 1][0].toUpperCase()}${MESES[Number(iso.slice(5, 7)) - 1].slice(1)} ${iso.slice(0, 4)}`;
const bs = n => `<small>Bs.</small> <b class="num">${F.fmt(n)}</b>`;
const cuando = d => (d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : d > 1 ? `Vence en ${d} días` : d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`);
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

const filtrar = (lista, st) => {
  const q = sinTildes(st.q.trim());
  return lista.filter(x => (!st.imp || x.tipo === st.imp) && (!q || sinTildes(`${x.titulo} ${x.detalle} ${fechaCorta(x.fecha)}`).includes(q)));
};

const filaTransaccion = t => `<button type="button" class="ec-fila" data-act="ver" data-k="t" data-id="${esc(t.id)}">
  <span class="ec-ic">${ico(t.tipo === 'iva' ? 'factura' : 'reporte', 'width="20" height="20"')}</span>
  <span class="ec-t"><b>${esc(t.titulo)}</b><span class="sub">${t.origen === 'PAGO' ? 'Pago' : 'Declaración'} · ${esc(fechaCorta(t.fecha))}</span></span>
  <span class="ec-monto">${bs(t.monto)}</span></button>`;

const filaCompromiso = c => { const d = new Date(`${c.fecha}T12:00:00`);
  return `<button type="button" class="ec-fila" data-act="ver" data-k="c" data-id="${esc(c.id)}">
  <span class="ec-fecha ${c.vencido ? 'venc' : ''}"><b class="num">${c.fecha.slice(8)}</b><small>${MESES[d.getMonth()].slice(0, 3).toUpperCase()}</small></span>
  <span class="ec-t"><b>${esc(c.titulo)}</b><span class="sub ${c.vencido ? 'neg' : ''}">${cuando(c.dias)}</span></span>
  <span class="ec-monto">${bs(c.monto)}</span></button>`; };

function vistaTransacciones(lista) {
  const total = lista.reduce((s, x) => s + x.monto, 0);
  const meses = [...new Set(lista.map(x => x.fecha.slice(0, 7)))];
  return `<div class="ec-resumen"><span class="sub">Últimos 12 meses</span><div class="ec-total"><small>Bs.</small> <b class="num">${F.fmt(total)}</b></div><span class="sub">${plural(lista.length, 'transacción', 'transacciones')}</span></div>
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
    const lista = filtrar(st.vista === 'transacciones' ? ec.transacciones : ec.compromisos, st);
    return `<p class="sub" style="margin:0 0 12px">${esc(p.nombre)}, RIF ${esc(F.formatearRif(p.rif))}</p>
      <div class="segmento seg-docs" role="group" aria-label="Vista">${[['transacciones', 'Transacciones'], ['compromisos', 'Compromisos']].map(([k, t]) => `<button type="button" data-act="vista" data-v="${k}" aria-pressed="${st.vista === k}">${t}</button>`).join('')}</div>
      <label class="campo vid-buscar"><span class="vid-lupa">${ico('buscar', 'width="18" height="18"')}</span><input type="search" data-f="qec" data-in="q" value="${esc(st.q)}" placeholder="Buscar" aria-label="Buscar en el estado de cuenta" autocomplete="off"></label>
      <div class="chips ec-chips" role="group" aria-label="Impuesto">${IMPUESTOS.map(([k, t]) => `<button type="button" class="chip" data-act="imp" data-v="${k}" aria-pressed="${st.imp === k}">${t}</button>`).join('')}</div>
      ${st.vista === 'transacciones' ? vistaTransacciones(lista) : vistaCompromisos(lista)}
      <div class="aviso" style="margin-top:14px">Montos y fechas de demostración. El estado de cuenta oficial lo emite el SENIAT.</div>`;
  },
  entrada: { q: (app, el) => { estado(app).q = el.value; app.render(); } },
  act: {
    vista: (app, el) => { estado(app).vista = el.dataset.v; app.render(); },
    imp: (app, el) => { const st = estado(app); st.imp = st.imp === el.dataset.v ? null : el.dataset.v; app.render(); },
    ver: (app, el) => {
      const ec = app.cartelera.estadoCuenta(), comp = el.dataset.k === 'c';
      const x = (comp ? ec.compromisos : ec.transacciones).find(i => i.id === el.dataset.id); if (!x) return;
      const d = new Date(`${x.fecha}T12:00:00`);
      app.hoja({
        titulo: x.titulo,
        html: () => `<div class="ec-estado ${comp ? (x.vencido ? 'venc' : 'prox') : 'ok'}">${comp ? (x.vencido ? 'Vencido' : 'Por pagar') : 'Pagado'}</div>
          <div class="fila"><span class="k">Contribuyente</span><span class="v">${esc(app.store.perfil.nombre)}</span></div>
          <div class="fila"><span class="k">RIF</span><span class="v">${esc(F.formatearRif(app.store.perfil.rif))}</span></div>
          <div class="fila"><span class="k">Impuesto</span><span class="v">${x.tipo === 'iva' ? 'IVA' : 'ISLR'}</span></div>
          <div class="fila"><span class="k">Concepto</span><span class="v">${esc(x.detalle)}</span></div>
          <div class="fila"><span class="k">${comp ? 'Vence' : x.origen === 'PAGO' ? 'Pagado el' : 'Declarado el'}</span><span class="v">${DIAS[d.getDay()]}, ${esc(fechaCorta(x.fecha))}</span></div>
          ${comp ? `<div class="fila"><span class="k">Situación</span><span class="v ${x.vencido ? 'neg' : ''}">${esc(cuando(x.dias))}</span></div>` : ''}
          <div class="fila total"><span class="k">${comp && x.estimado ? 'Monto estimado' : 'Monto'}</span><span class="v num">Bs. ${F.fmt(x.monto)}</span></div>
          ${comp ? `<div class="aviso" style="margin-top:12px">El pago se hace por los canales del SENIAT. Esta app te recuerda cuándo y cuánto.</div>
            <div class="acciones" style="margin-top:12px"><button type="button" class="btn" data-act="pagar">Pagar por internet</button></div>` : '<div class="aviso ok" style="margin-top:12px">Datos de demostración.</div>'}`,
        act: { pagar: a => { a.cerrarHoja(); a.toast('Simulación: el pago real se hace en el portal del SENIAT'); } },
      });
    },
  },
};
