/* Libros de Compra y Venta (Reglamento General de la Ley del IVA, arts. 71-75).
 * Móvil: cada renglón es una fila tocable (fecha, nombre, tipo con nombre completo, total) que abre una hoja con TODAS las columnas
 * legales; la tabla ancha completa sigue disponible con «Ver tabla completa». Exporta CSV e imprime.
 * Estado: app.s.libro = { libro: 'ventas'|'compras', tab: 'X'|'C'|'N'|'L', periodo, lim, tabla, imprimiendo }.
 * Las NC restan (−) y las ND suman (+); los anulados se ven tachados y no suman. Datos: src/lib/libros.js. */
import { esc, ico, nombrePeriodo, periodoDe, sumaMes, bsNeg } from '../ui.js';
import * as F from '../lib/fiscal.js';
import * as L from '../lib/libros.js';
import { bloqueReporteX } from './inicio.js';

const POR_PAGINA = 40;
const est = app => {
  const s = (app.s.libro ??= {});
  s.libro = s.libro === 'compras' ? 'compras' : 'ventas';
  s.periodo ??= periodoDe(new Date(app.hoy().getTime() - 4 * 3600e3).toISOString());
  s.tab = ['X', 'C', 'N', 'L'].includes(s.tab) ? s.tab : 'X';
  if (s.libro === 'compras' && (s.tab === 'C' || s.tab === 'N')) s.tab = 'L';
  if (s.libro === 'ventas' && s.tab === 'L') s.tab = 'X';
  s.lim ??= POR_PAGINA; s.tabla ??= false;
  return s;
};
const n = v => (v < 0 ? `<span class="neg">−${F.fmt(Math.abs(v))}</span>` : F.fmt(v));
const datos = (app, s) => {
  const ventas = s.libro === 'ventas';
  return { ventas, libro: ventas ? 'VENTAS' : 'COMPRAS', rs: ventas ? L.renglonesVentas(app.store.docs, s.periodo) : app.compras.libro(s.periodo).renglones };
};
const vacio = s => `<div class="card vacio">No hay documentos en ${esc(nombrePeriodo(s.periodo))}.</div>`;

/* ---------- Resumen ---------- */
function cuadroResumen(titulo, intro, lineas, etqIva) {
  return `<div class="card"><h2>${titulo}</h2><p class="sub" style="margin:0 0 8px">${intro}</p>
    ${lineas.map(l => `<div class="rl ${l.fuerte ? 'fuerte' : ''} ${l.sub ? 'sub-l' : ''} ${l.nota ? 'nota' : ''}"><span class="rl-t">${esc(l.label)}</span>
      <span class="rl-c">${l.base != null ? `<span><small>Base imponible</small><b class="num">${n(l.base)}</b></span>` : '<span></span>'}${l.iva != null ? `<span><small>${etqIva}</small><b class="num">${n(l.iva)}</b></span>` : '<span></span>'}</span></div>`).join('')}</div>`;
}
function vistaResumen(app, s, d) {
  const vivos = d.rs.filter(r => !r.anulado), anul = d.rs.length - vivos.length;
  const cab = `<p class="sub" style="margin:0 0 6px"><b>${L.cuenta(vivos.length, 'documento', 'documentos')}</b>${anul ? ` · ${L.cuenta(anul, 'anulado', 'anulados')} (no suman)` : ''}</p>`;
  if (d.ventas) {
    const pc = L.porComprador(d.rs);
    return `${cab}${bloqueReporteX(F.reporteX(app.store.docs, s.periodo))}
      ${cuadroResumen('Resumen del período · art. 73', 'Totales del Libro de Ventas por alícuota: son los montos que se trasladan a la declaración (Forma 30).', L.resumenVentas(d.rs), 'Débito fiscal')}
      <div class="card"><h2>Por tipo de comprador</h2>
        ${[['Contribuyentes', pc.c], ['No contribuyentes', pc.n]].map(([t, v]) => `<div class="rl"><span class="rl-t">${t}</span><span class="rl-c3"><span><small>No gravadas</small><b class="num">${n(v.noGravadas)}</b></span><span><small>Base</small><b class="num">${n(v.base)}</b></span><span><small>Débito</small><b class="num">${n(v.iva)}</b></span></span></div>`).join('')}</div>
      <p class="sub">Las notas de crédito restan y las de débito suman: los ajustes ya están incluidos en los totales. El IVA 16 % y el 15 % adicional van separados.</p>`;
  }
  return `${cab}${cuadroResumen('Resumen del período · art. 75', 'Totales del Libro de Compras por alícuota: son los créditos fiscales que se trasladan a la declaración (Forma 30).', L.resumenCompras(d.rs), 'Crédito fiscal')}
    <p class="sub">Las notas de crédito restan y las de débito suman. Las importaciones se registran con su planilla.</p>`;
}

/* ---------- Lista de renglones ---------- */
const filaHtml = (r, ventas) => `<button type="button" class="item-doc lb-fila ${r.anulado ? 'anulado' : ''}" data-act="fila" data-id="${esc(r.id)}" aria-label="Ver los datos legales de ${esc(L.TIPO_NOMBRE[r.tipo])} ${esc(r.numero)}">
  <span class="t">${esc(r.nombre || '—')}</span><span class="m num">${bsNeg(r.montos.total)}</span>
  <span class="s">${L.dmy(r.fecha)} · ${esc(L.TIPO_NOMBRE[r.tipo] ?? r.tipo)} <span class="nro">${esc(r.numero)}</span></span>
  <span class="b">${r.anulado ? '<span class="badge anulado">Anulada</span>' : !ventas && r.ret ? '<span class="badge ok">IVA retenido</span>' : ''}</span></button>`;
function totalesCard(titulo, t, ventas) {
  const f = (k, v, cls = '') => `<div class="fila ${cls}"><span class="k">${k}</span><span class="v num">${bsNeg(v)}</span></div>`;
  const base = F.r2(t.base16 + t.base8 + t.baseAd + t.baseImp), iva = F.r2(t.iva16 + t.iva8 + t.iva16Ad + t.iva15Ad + t.ivaImp);
  return `<div class="card"><h2>${titulo}</h2>${f('Base imponible', base)}${f(ventas ? 'Débito fiscal (IVA)' : 'Crédito fiscal (IVA)', iva)}${f(ventas ? 'Ventas no gravadas' : 'Sin derecho a crédito', t.noGravadas)}
    ${ventas ? f('Exportación', t.exportacion) : ''}${f('IVA retenido', t.retenido)}${f('Total con IVA', t.total, 'total')}</div>`;
}
function tablaAncha(libro, rs, limite) {
  const txt = L.TEXTO[libro], din = L.COL_MONTO[libro], vista = limite ? rs.slice(0, limite) : rs, t = L.sumar(rs);
  return `<div class="scroll-x"><table class="libro lb-tabla"><thead>
    <tr class="gr"><th colspan="${txt.length}"></th>${L.grupos(din).map(g => `<th colspan="${g.span}" class="gr">${esc(g.t)}</th>`).join('')}</tr>
    <tr>${txt.map(c => `<th class="t">${esc(c.c)}</th>`).join('')}${din.map(c => `<th>${esc(c.t)}</th>`).join('')}</tr></thead><tbody>
    ${vista.map(r => `<tr class="${r.anulado ? 'anulado' : ''}">${txt.map(c => `<td class="t ${c.k === 'nombre' ? 'nom' : ''}">${esc(L.valorTexto(r, c.k)) || '—'}</td>`).join('')}${din.map(c => `<td class="num">${n(r.montos[c.k])}</td>`).join('')}</tr>`).join('')}
    </tbody><tfoot><tr><td colspan="${txt.length}" class="t">Totales · ${L.cuenta(rs.length, 'documento', 'documentos')}</td>${din.map(c => `<td class="num">${n(t[c.k])}</td>`).join('')}</tr></tfoot></table></div>`;
}
function vistaLista(app, s, d, lista) {
  if (!lista.length) return vacio(s);
  const vista = lista.slice(0, s.lim), resto = lista.length - vista.length, anul = lista.filter(r => r.anulado).length;
  const titulo = d.ventas ? (s.tab === 'C' ? 'Totales · contribuyentes' : 'Totales · no contribuyentes') : 'Totales del período';
  return `<p class="sub" style="margin:0 0 4px"><b>${L.cuenta(lista.length, 'documento', 'documentos')}</b>${anul ? ` · ${L.cuenta(anul, 'anulado', 'anulados')}` : ''}${d.ventas && s.tab === 'N' ? ' · consumidores finales' : ''}</p>
    <div class="acciones" style="margin:6px 0 10px"><button type="button" class="btn chico linea" data-act="tabla" aria-pressed="${s.tabla}">${s.tabla ? 'Ver como lista' : 'Ver tabla completa'}</button></div>
    ${s.tabla ? tablaAncha(d.libro, lista, s.lim) : vista.map(r => filaHtml(r, d.ventas)).join('')}
    ${resto > 0 ? `<div style="margin-top:14px"><button type="button" class="btn linea" data-act="mas">Ver más (${resto} ${L.plural(resto, 'restante', 'restantes')})</button></div>` : ''}
    ${totalesCard(titulo, L.sumar(lista), d.ventas)}`;
}

/* ---------- Bloque de impresión (solo existe mientras se imprime) ---------- */
function bloqueImpresion(app, s, d) {
  const p = app.store.perfil, txt = L.TEXTO[d.libro], din = L.COL_MONTO[d.libro], ncols = txt.length + din.length;
  const secs = L.secciones(d.libro, d.rs), fila = r => `<tr class="${r.anulado ? 'anulado' : ''}">${txt.map(c => `<td class="t">${esc(L.valorTexto(r, c.k)) || '—'}</td>`).join('')}${din.map(c => `<td class="num">${n(r.montos[c.k])}</td>`).join('')}</tr>`;
  const sumaFila = (t, v) => `<tr class="sub-t"><td colspan="${txt.length}" class="t"><b>${esc(t)}</b></td>${din.map(c => `<td class="num"><b>${n(v[c.k])}</b></td>`).join('')}</tr>`;
  return `<div class="lb-imprimir"><h2>Libro de ${d.ventas ? 'Ventas' : 'Compras'} · ${esc(nombrePeriodo(s.periodo))}</h2>
    <p>${esc(p.nombre)} · RIF ${esc(p.rif)} · ${L.cuenta(d.rs.length, 'documento', 'documentos')} · Reglamento General de la Ley del IVA, ${d.ventas ? 'arts. 72 y 73' : 'arts. 74 y 75'}</p>
    <table class="libro lb-tabla"><thead><tr class="gr"><th colspan="${txt.length}"></th>${L.grupos(din).map(g => `<th colspan="${g.span}" class="gr">${esc(g.t)}</th>`).join('')}</tr>
      <tr>${txt.map(c => `<th class="t">${esc(c.c)}</th>`).join('')}${din.map(c => `<th>${esc(c.t)}</th>`).join('')}</tr></thead><tbody>
      ${secs.map(sec => `${sec.titulo ? `<tr class="band"><td colspan="${ncols}" class="t"><b>${esc(sec.titulo)} · ${sec.rs.length}</b></td></tr>` : ''}${sec.rs.map(fila).join('')}${sec.titulo ? sumaFila(`Subtotal · ${sec.titulo}`, L.sumar(sec.rs)) : ''}`).join('')}
      ${sumaFila('Totales del período', L.sumar(d.rs))}</tbody></table>
    <h3>Resumen del período · ${d.ventas ? 'art. 73' : 'art. 75'}</h3>
    <table class="tabla"><thead><tr><th>Concepto</th><th class="d">Base imponible</th><th class="d">${d.ventas ? 'Débito fiscal' : 'Crédito fiscal'}</th></tr></thead><tbody>
      ${L.resumenDe(d.libro, d.rs).map(l => `<tr><td>${l.sub ? '&nbsp;&nbsp;&nbsp;' : ''}${l.fuerte ? '<b>' : ''}${esc(l.label)}${l.fuerte ? '</b>' : ''}</td><td class="d num">${l.base != null ? n(l.base) : ''}</td><td class="d num">${l.iva != null ? n(l.iva) : ''}</td></tr>`).join('')}</tbody></table>
    <p class="nota-leg">Libro llevado por medios electrónicos (arts. 71 al 75). Notas de débito suman y notas de crédito restan. Los anulados se listan pero no suman.</p></div>`;
}

/* ---------- Hoja con todas las columnas legales ---------- */
const filaD = (k, v) => `<div class="fila"><span class="k">${k}</span><span class="v">${v}</span></div>`;
function detalleHtml(r, d) {
  const din = L.COL_MONTO[d.libro];
  return `${r.anulado ? '<div class="aviso mal"><b>Documento anulado.</b> Se muestra tachado y no suma en los totales del libro.</div>' : ''}
    <div class="hd-sec">Documento</div>
    ${filaD('N.º de operación', `<span class="num">${esc(r.n)}</span>`)}${filaD('Fecha del documento', `<span class="num">${esc(L.dmy(r.fecha))}</span>`)}
    ${filaD('Tipo de documento', `${esc(L.TIPO_NOMBRE[r.tipo] ?? r.tipo)} (${esc(r.tipo)})`)}${filaD(d.ventas ? 'N.º de documento' : 'N.º de factura o documento', `<span class="nro">${esc(r.numero) || '—'}</span>`)}
    ${filaD('N.º de control', `<span class="nro">${esc(r.control) || '—'}</span>`)}${filaD('N.º de documento afectado', `<span class="nro">${esc(r.afecta) || '—'}</span>`)}
    ${d.ventas ? '' : filaD('Tipo de transacción', `${esc(r.tt)} · ${esc(L.TT_NOMBRE[r.tt] ?? '')}`)}
    <div class="hd-sec">${d.ventas ? 'Cliente' : 'Proveedor'}</div>
    ${filaD('RIF', `<span class="rif">${esc(L.rifVisible(r.rif))}</span>`)}${filaD('Nombre o razón social', esc(r.nombre) || '—')}
    ${d.ventas ? filaD('Clasificación', r.contribuyente ? 'Contribuyente' : 'No contribuyente') : ''}
    <div class="hd-sec">Comprobante de retención</div>
    ${filaD('N.º de comprobante', `<span class="nro">${esc(r.ret?.numero) || '—'}</span>`)}${filaD('Fecha del comprobante', `<span class="num">${r.ret?.fecha ? esc(L.dmy(r.ret.fecha)) : '—'}</span>`)}
    <div class="hd-sec">Montos${r.tipo === 'NC' ? ' (la nota de crédito resta)' : r.tipo === 'ND' ? ' (la nota de débito suma)' : ''}</div>
    ${din.map(c => `<div class="fila ${r.montos[c.k] ? '' : 'cero'}"><span class="k">${esc(c.full)}</span><span class="v num">${bsNeg(r.montos[c.k])}</span></div>`).join('')}
    ${r.enlace && r.tipo !== 'RZ' ? `<div class="acciones" style="margin-top:16px"><button type="button" class="btn sec2" data-ir="${esc(r.enlace)}">${ico('factura')} ${d.ventas ? 'Ver el documento' : 'Ver el documento recibido'}</button></div>` : ''}`;
}

/* ---------- Exportación ---------- */
function descargar(nombre, texto, mime) {
  const url = URL.createObjectURL(new Blob([texto], { type: mime })), a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default {
  tab: 'servicios',
  titulo: app => (est(app).libro === 'compras' ? 'Libro de compras' : 'Libro de ventas'),
  atras: () => '#/servicios',
  html(app) {
    const s = est(app), d = datos(app, s);
    const subtabs = d.ventas ? [['X', 'Resumen'], ['C', 'Contribuyentes'], ['N', 'No contrib.']] : [['X', 'Resumen'], ['L', 'Compras']];
    const lista = d.ventas ? d.rs.filter(r => (s.tab === 'C') === r.contribuyente) : d.rs;
    return `<div class="lb-pantalla"><div class="segmento" role="group" aria-label="Libro" style="margin-bottom:12px">
        <button type="button" data-act="libro" data-v="ventas" aria-pressed="${d.ventas}">Ventas</button><button type="button" data-act="libro" data-v="compras" aria-pressed="${!d.ventas}">Compras</button></div>
      <div class="lb-per"><button type="button" class="btn chico linea" data-act="mes" data-d="-1" aria-label="Mes anterior">‹</button><b>${esc(nombrePeriodo(s.periodo))}</b><button type="button" class="btn chico linea" data-act="mes" data-d="1" aria-label="Mes siguiente">›</button></div>
      <div class="segmento" role="group" aria-label="Vista del libro" style="margin:12px 0">${subtabs.map(([k, t]) => `<button type="button" data-act="tab" data-v="${k}" aria-pressed="${s.tab === k}">${t}</button>`).join('')}</div>
      ${s.tab === 'X' ? vistaResumen(app, s, d) : vistaLista(app, s, d, lista)}
      <div class="acciones dos no-imprimir" style="margin-top:18px"><button type="button" class="btn linea" data-act="csv" ${d.rs.length ? '' : 'disabled'}>${ico('compartir')} Exportar CSV</button><button type="button" class="btn linea" data-act="imprimir" ${d.rs.length ? '' : 'disabled'}>${ico('imprimir')} Imprimir</button></div>
      <p class="sub" style="margin-top:12px">Libro llevado por medios electrónicos, en orden cronológico (arts. 71 al 75). Las notas de crédito restan (−) y las de débito suman (+). Las proformas no son documentos fiscales y no entran.</p></div>
      ${s.imprimiendo ? bloqueImpresion(app, s, d) : ''}`;
  },
  act: {
    libro: (app, el) => { const s = est(app); s.libro = el.dataset.v; s.tab = s.libro === 'compras' ? 'L' : 'X'; s.lim = POR_PAGINA; s.tabla = false; app.render(); },
    tab: (app, el) => { const s = est(app); s.tab = el.dataset.v; s.lim = POR_PAGINA; app.render(); },
    mes: (app, el) => { const s = est(app); s.periodo = sumaMes(s.periodo, Number(el.dataset.d)); s.lim = POR_PAGINA; app.render(); },
    mas: app => { est(app).lim += POR_PAGINA; app.render(); },
    tabla: app => { const s = est(app); s.tabla = !s.tabla; app.render(); },
    fila: (app, el) => {
      const s = est(app), d = datos(app, s), r = d.rs.find(x => x.id === el.dataset.id);
      if (r) app.hoja({ titulo: L.TIPO_NOMBRE[r.tipo] ?? 'Documento', html: () => detalleHtml(r, d) });
    },
    csv: app => {
      const s = est(app), d = datos(app, s), p = app.store.perfil;
      descargar(L.nombreArchivo(d.libro, p.rif, s.periodo), L.csvLibro({ libro: d.libro, renglones: d.rs, titular: p.nombre, rif: p.rif, periodo: s.periodo }), 'text/csv;charset=utf-8');
      app.toast('Archivo CSV generado');
    },
    imprimir: app => {
      const s = est(app);
      s.imprimiendo = true; app.render();
      try { window.print(); } finally { s.imprimiendo = false; app.render(); }
    },
  },
};
