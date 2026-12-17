/* Libro de Ventas móvil: Resumen (Reporte X) · Contribuyentes · No contribuyentes.
 * NC resta (−), ND suma (+); IVA 16 % y 15 % adicional en columnas separadas; los anulados se muestran tachados y no suman. */
import { esc, nombrePeriodo, periodoDe, sumaMes, fechaCorta } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { bloqueReporteX } from './inicio.js';

const est = app => (app.s.libro ??= { tab: 'X', periodo: periodoDe(new Date(app.hoy().getTime() - 4 * 3600e3).toISOString()) });
const n = v => (v < 0 ? `<span class="neg">−${F.fmt(Math.abs(v))}</span>` : F.fmt(v));
const COLS = [['exenta', 'Exento'], ['base16', 'Base 16 %'], ['baseAdic', 'Base 16 % + 15 %'], ['base8', 'Base 8 %'], ['iva16', 'IVA 16 %'], ['ivaAdicional', 'IVA 15 % adic.'], ['iva8', 'IVA 8 %'], ['total', 'Total']];

function tabla(rs, tot) {
  if (!rs.length) return '<div class="card vacio">No hay documentos en este período.</div>';
  return `<div class="scroll-x"><table class="libro"><thead><tr><th>Fecha / Doc.</th><th>Cliente</th>${COLS.map(([, t]) => `<th>${t}</th>`).join('')}</tr></thead><tbody>
    ${rs.map(r => `<tr class="${r.anulado ? 'anulado' : ''}"><td>${fechaCorta(r.fecha)} <b>${r.tipo}</b> <span class="nro">${esc(r.numero)}</span>${r.afecta ? `<br><span class="sub">afecta ${esc(r.afecta)}</span>` : ''}</td><td style="text-align:left">${esc(r.nombre)}<br><span class="sub rif">${esc(r.rif)}</span></td>${COLS.map(([k]) => `<td class="num">${n(r[k])}</td>`).join('')}</tr>`).join('')}
  </tbody><tfoot><tr><td>Totales</td><td></td>${COLS.map(([k]) => `<td class="num">${n(tot[k])}</td>`).join('')}</tr></tfoot></table></div>
  <p class="sub">Las notas de crédito restan (−) y las de débito suman (+). Las facturas anuladas se muestran tachadas y no suman.</p>`;
}

export default {
  tab: 'libros',
  titulo: () => 'Libro de ventas',
  html(app) {
    const s = est(app), L = F.libroVentas(app.store.docs, s.periodo), X = F.reporteX(app.store.docs, s.periodo);
    return `<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <button type="button" class="btn chico linea" data-act="mes" data-d="-1" aria-label="Mes anterior">‹</button>
        <b style="color:var(--azul-900)">${esc(nombrePeriodo(s.periodo))}</b>
        <button type="button" class="btn chico linea" data-act="mes" data-d="1" aria-label="Mes siguiente">›</button></div>
      <div class="segmento" role="group" aria-label="Vista del libro" style="margin-bottom:12px">
        <button type="button" data-act="tab" data-v="X" aria-pressed="${s.tab === 'X'}">Resumen</button>
        <button type="button" data-act="tab" data-v="C" aria-pressed="${s.tab === 'C'}">Contribuyentes</button>
        <button type="button" data-act="tab" data-v="N" aria-pressed="${s.tab === 'N'}">No contrib.</button></div>
      ${s.tab === 'X' ? bloqueReporteX(X) + `<div class="card"><h2>Por tipo de cliente</h2>
          <div class="fila"><span class="k">Contribuyentes · IVA 16 % + 15 % adic.</span><span class="v num">${n(F.r2(L.totales.contribuyentes.iva16 + L.totales.contribuyentes.ivaAdicional))}</span></div>
          <div class="fila"><span class="k">No contribuyentes · IVA 16 % + 15 % adic.</span><span class="v num">${n(F.r2(L.totales.noContribuyentes.iva16 + L.totales.noContribuyentes.ivaAdicional))}</span></div></div>`
        : s.tab === 'C' ? tabla(L.contribuyentes, L.totales.contribuyentes) : tabla(L.noContribuyentes, L.totales.noContribuyentes)}`;
  },
  act: {
    tab: (app, el) => { est(app).tab = el.dataset.v; app.render(); },
    mes: (app, el) => { const s = est(app); s.periodo = sumaMes(s.periodo, Number(el.dataset.d)); app.render(); },
  },
};
