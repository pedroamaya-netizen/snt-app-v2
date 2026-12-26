/* Libros de Compra y Venta (Reglamento General de la Ley del IVA, arts. 71-75), como en la versión móvil de snt-app:
 * pestañas «Libro de ventas (n)» / «Libro de compras (n)», buscador sin acentos, filtros por tipo, páginas de 20/50/100 y un resumen
 * del 100 % del período (fijo y plegable, y completo debajo de la lista). Filtrar o paginar solo cambia lo que se ve.
 * Cada renglón abre una hoja con TODAS las columnas legales; la tabla ancha sigue con «Ver tabla completa».
 * Si el libro del período está vacío se muestran datos de ejemplo (demostración, src/lib/libros-ejemplo.js).
 * Estado: app.s.libro = { libro, periodo, q, tipo, pag, porPag, tabla, ejemplo, abierto, imprimiendo }. */
import { esc, ico, nombrePeriodo, periodoDe, sumaMes, bsNeg } from '../ui.js';
import * as F from '../lib/fiscal.js';
import * as L from '../lib/libros.js';
import { librosEjemplo } from '../lib/libros-ejemplo.js';
import { bloqueReporteX } from './inicio.js';
import * as X from '../lib/libros-export.js';
import { tarjetaIva, tarjeta35, tarjetaIgtf, accionesLibros } from './declaraciones.js';
import { descargar } from '../lib/descarga.js';

const hoyIso = app => new Date(app.hoy().getTime() - 4 * 3600e3).toISOString();
const est = app => {
  const s = (app.s.libro ??= {});
  s.libro = s.libro === 'compras' ? 'compras' : 'ventas';
  s.periodo ??= periodoDe(hoyIso(app));
  s.q ??= ''; s.tipo ??= 'todos'; s.pag ??= 1; s.porPag ??= L.FILAS[0];
  s.tabla ??= false; s.ejemplo ??= false; s.abierto ??= false;
  return s;
};
const n = v => (v < 0 ? `<span class="neg">−${F.fmt(Math.abs(v))}</span>` : F.fmt(v));
/** Los renglones de un libro en el período; si no hay ninguno (o se pide), los de ejemplo. Los meses futuros quedan vacíos. */
function libroDe(app, s, cual) {
  const ventas = cual === 'ventas';
  const reales = ventas ? L.renglonesVentas(app.store.docs, s.periodo) : app.compras.libro(s.periodo).renglones;
  const hoy = hoyIso(app).slice(0, 10), mes = hoy.slice(0, 7);
  const ejemplo = s.periodo <= mes && (s.ejemplo || !reales.length);
  const rs = ejemplo ? librosEjemplo(ventas ? 'VENTAS' : 'COMPRAS', s.periodo, s.periodo === mes ? Number(hoy.slice(8)) : 28) : reales;
  return { ventas, libro: ventas ? 'VENTAS' : 'COMPRAS', rs, ejemplo, hayReales: reales.length > 0 };
}
const datos = (app, s) => libroDe(app, s, s.libro);
const hayFiltro = s => !!s.q.trim() || s.tipo !== 'todos';
const marcaDe = d => (d.ejemplo ? 'DATOS DE EJEMPLO' : '');

/* ---------- Resumen ---------- */
function cuadroResumen(titulo, intro, lineas, etqIva) {
  return `<div class="card"><h2>${titulo}</h2><p class="sub" style="margin:0 0 8px">${intro}</p>
    ${lineas.map(l => `<div class="rl ${l.fuerte ? 'fuerte' : ''} ${l.sub ? 'sub-l' : ''} ${l.nota ? 'nota' : ''}"><span class="rl-t">${esc(l.label)}</span>
      <span class="rl-c">${l.base != null ? `<span><small>Base imponible</small><b class="num">${n(l.base)}</b></span>` : '<span></span>'}${l.iva != null ? `<span><small>${etqIva}</small><b class="num">${n(l.iva)}</b></span>` : '<span></span>'}</span></div>`).join('')}</div>`;
}
function resumenCompleto(app, s, d) {
  const vivos = d.rs.filter(r => !r.anulado), anul = d.rs.length - vivos.length;
  const cab = `<h2 class="lb-titulo">Resumen completo · 100 % del período</h2><p class="sub" style="margin:0 0 6px"><b>${L.cuenta(vivos.length, 'documento', 'documentos')}</b>${anul ? ` · ${L.cuenta(anul, 'anulado', 'anulados')} (en cero)` : ''}. No cambia al buscar, filtrar ni pasar de página.</p>`;
  if (d.ventas) {
    const pc = L.porComprador(d.rs);
    return `${cab}${totalesCard('Totales del período', L.sumar(d.rs), true)}
      ${cuadroResumen('Resumen del período · art. 73', 'Totales del Libro de Ventas por alícuota: son los montos que se trasladan a la declaración (Forma 30).', L.resumenVentas(d.rs), 'Débito fiscal')}
      <div class="card"><h2>Por tipo de comprador</h2>
        ${[['Contribuyentes', pc.c], ['No contribuyentes', pc.n]].map(([t, v]) => `<div class="rl"><span class="rl-t">${t}</span><span class="rl-c3"><span><small>No gravadas</small><b class="num">${n(v.noGravadas)}</b></span><span><small>Base</small><b class="num">${n(v.base)}</b></span><span><small>Débito</small><b class="num">${n(v.iva)}</b></span></span></div>`).join('')}</div>
      ${d.ejemplo ? '' : bloqueReporteX(F.reporteX(app.store.docs, s.periodo))}`;
  }
  return `${cab}${totalesCard('Totales del período', L.sumar(d.rs), false)}
    ${cuadroResumen('Resumen del período · art. 75', 'Totales del Libro de Compras por alícuota: son los créditos fiscales que se trasladan a la declaración (Forma 30).', L.resumenCompras(d.rs), 'Crédito fiscal')}`;
}

/** Barra fija al pie, plegable: siempre el 100 % del período. */
function barraResumen(s, d) {
  const t = L.sumar(d.rs), anul = d.rs.filter(r => r.anulado).length;
  const iva = F.r2(t.iva16 + t.iva8 + t.iva16Ad + t.iva15Ad + t.ivaImp), base = F.r2(t.base16 + t.base8 + t.baseAd + t.baseImp);
  const linea = (k, v) => `<div class="fila"><span class="k">${k}</span><span class="v num">${v}</span></div>`;
  return `<div class="lb-barra no-imprimir"><button type="button" class="lb-barra-cab" data-act="resumen" aria-expanded="${s.abierto}">
      <span>${s.abierto ? 'Resumen del período · 100 %' : `Resumen · ${d.rs.length} doc. · <span class="num">${bsNeg(t.total)}</span>`}</span><i class="lb-chev ${s.abierto ? 'on' : ''}" aria-hidden="true">${ico('atras', 'width="16" height="16"')}</i></button>
    ${s.abierto ? `<div class="lb-barra-cuerpo">${linea('Documentos', anul ? `${d.rs.length} (${L.cuenta(anul, 'anulado', 'anulados')})` : d.rs.length)}${linea('Base imponible', bsNeg(base))}${linea(d.ventas ? 'Débito fiscal' : 'Crédito fiscal', bsNeg(iva))}${linea('IVA retenido', bsNeg(t.retenido))}${linea('Total con IVA', bsNeg(t.total))}</div>` : ''}</div>`;
}

/* ---------- Lista de renglones ---------- */
const filaHtml = (r, ventas) => `<button type="button" class="item-doc lb-fila ${r.anulado ? 'anulado' : ''} ${r.tipo === 'NC' ? 'es-nc' : ''}" data-act="fila" data-id="${esc(r.id)}" aria-label="Ver los datos legales de ${esc(L.TIPO_NOMBRE[r.tipo])} ${esc(r.numero)}">
  <span class="t">${esc(r.nombre || '—')}</span><span class="m num">${bsNeg(r.montos.total)}</span>
  <span class="s">${r.n}. ${L.dmy(r.fecha)} · <span class="lb-tipo">${esc(L.TIPO_NOMBRE[r.tipo] ?? r.tipo)}</span> <span class="nro">${esc(r.numero)}</span>${r.afecta ? ` · afecta <span class="nro">${esc(r.afecta)}</span>` : ''} · <span class="rif">${esc(L.rifVisible(r.rif))}</span></span>
  <span class="b">${r.anulado ? '<span class="badge lb-anulada">Anulada</span>' : r.ret ? `<span class="badge ok">${ventas ? 'Con retención' : 'IVA retenido'}</span>` : ''}</span></button>`;
function totalesCard(titulo, t, ventas) {
  const f = (k, v, cls = '') => `<div class="fila ${cls}"><span class="k">${k}</span><span class="v num">${bsNeg(v)}</span></div>`;
  const base = F.r2(t.base16 + t.base8 + t.baseAd + t.baseImp), iva = F.r2(t.iva16 + t.iva8 + t.iva16Ad + t.iva15Ad + t.ivaImp);
  return `<div class="card"><h2>${titulo}</h2>${f('Base imponible', base)}${f(ventas ? 'Débito fiscal (IVA)' : 'Crédito fiscal (IVA)', iva)}${f(ventas ? 'Ventas no gravadas' : 'Sin derecho a crédito', t.noGravadas)}
    ${ventas ? f('Exportación', t.exportacion) : ''}${f('IVA retenido', t.retenido)}${f('Total con IVA', t.total, 'total')}</div>`;
}
function tablaAncha(libro, rs) {
  const txt = L.TEXTO[libro], din = L.COL_MONTO[libro];
  return `<div class="scroll-x"><table class="libro lb-tabla"><thead>
    <tr class="gr"><th colspan="${txt.length}"></th>${L.grupos(din).map(g => `<th colspan="${g.span}" class="gr">${esc(g.t)}</th>`).join('')}</tr>
    <tr>${txt.map(c => `<th class="t">${esc(c.c)}</th>`).join('')}${din.map(c => `<th>${esc(c.t)}</th>`).join('')}</tr></thead><tbody>
    ${rs.map(r => `<tr class="${r.anulado ? 'anulado' : ''}">${txt.map(c => `<td class="t ${c.k === 'nombre' ? 'nom' : ''}">${esc(L.valorTexto(r, c.k)) || '—'}</td>`).join('')}${din.map(c => `<td class="num">${n(r.montos[c.k])}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>`;
}
const pestanas = (app, s, d) => {
  const otro = libroDe(app, s, d.ventas ? 'compras' : 'ventas');
  const nv = (d.ventas ? d : otro).rs.length, nc = (d.ventas ? otro : d).rs.length;
  return `<div class="segmento lb-libros" role="group" aria-label="Libro">
    <button type="button" data-act="libro" data-v="ventas" aria-pressed="${d.ventas}">Libro de ventas (${nv})</button><button type="button" data-act="libro" data-v="compras" aria-pressed="${!d.ventas}">Libro de compras (${nc})</button></div>`;
};
function controles(s, d, encontrados) {
  return `<label class="sr-only" for="lb-q">Buscar en el libro</label>
    <input id="lb-q" type="search" class="lb-busca" data-in="q" data-f="lb-q" value="${esc(s.q)}" placeholder="Buscar documento, RIF o nombre" autocomplete="off">
    <div class="chips lb-chips" role="group" aria-label="Filtrar por tipo">${L.FILTROS.map(([k, t]) => `<button type="button" class="chip" data-act="tipo" data-v="${k}" aria-pressed="${s.tipo === k}">${t}</button>`).join('')}</div>
    ${hayFiltro(s) ? `<div class="aviso warn lb-filtrado" role="status">Los filtros solo afectan la vista en pantalla (${encontrados} de ${d.rs.length} documentos). El Libro Oficial (PDF) y el resumen del período incluyen siempre el 100 %.
      <button type="button" class="enlace" data-act="limpiar">Limpiar filtros</button></div>` : ''}`;
}
function listaHtml(s, d, encontrados) {
  if (!encontrados.length) return `<div class="card vacio">Ningún documento coincide. <button type="button" class="enlace" data-act="limpiar">Limpiar filtros</button></div>`;
  const p = L.paginar(encontrados.length, s.pag, s.porPag), vista = encontrados.slice(p.desde - 1, p.hasta);
  const grupos = L.secciones(d.libro, vista).filter(g => g.rs.length);
  return `<div class="lb-cab-lista" id="lb-lista"><span>Mostrando <b class="num">${p.desde}–${p.hasta}</b> de <b class="num">${encontrados.length}</b></span><button type="button" class="enlace" data-act="tabla" aria-pressed="${s.tabla}">${s.tabla ? 'Ver como lista' : 'Ver tabla completa'}</button></div>
    ${s.tabla ? tablaAncha(d.libro, vista) : grupos.map(g => `${g.titulo ? `<h3 class="lb-grupo">${g.k === 'c' ? 'Operaciones con contribuyentes' : 'Operaciones con no contribuyentes'} · ${g.rs.length}</h3>` : ''}${g.rs.map(r => filaHtml(r, d.ventas)).join('')}`).join('')}
    ${encontrados.length <= L.FILAS[0] ? '' : `<div class="lb-pager">
      <button type="button" class="btn chico linea" data-act="pag" data-d="-1" ${p.pag <= 1 ? 'disabled' : ''}>Anterior</button>
      <label><span class="sr-only">Página</span><select data-in="pag" data-f="lb-pag" aria-label="Ir a la página">${Array.from({ length: p.paginas }, (_, i) => `<option value="${i + 1}" ${i + 1 === p.pag ? 'selected' : ''}>Página ${i + 1} de ${p.paginas}</option>`).join('')}</select></label>
      <button type="button" class="btn chico linea" data-act="pag" data-d="1" ${p.pag >= p.paginas ? 'disabled' : ''}>Siguiente</button></div>
    <div class="lb-filas"><span>Filas</span><div class="segmento" role="group" aria-label="Filas por página">${L.FILAS.map(x => `<button type="button" data-act="filas" data-v="${x}" aria-pressed="${s.porPag === x}">${x}</button>`).join('')}</div></div>`}`;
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
  return `${r.anulado ? '<div class="aviso mal"><b>Documento anulado.</b> Se muestra en gris, con sus montos en cero.</div>' : ''}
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

/* ---------- Pantalla ---------- */
const arribaDeLaLista = () => globalThis.document?.getElementById('lb-lista')?.scrollIntoView({ block: 'start' });
const irA = (app, pag) => { est(app).pag = pag; app.render(); arribaDeLaLista(); };
function exportarXlsx(app, filtrada) {
  const s = est(app), d = datos(app, s), p = app.store.perfil;
  const nombre = L.nombreArchivo(d.libro, p.rif, s.periodo, 'xlsx').replace('.xlsx', `${d.ejemplo ? '-EJEMPLO' : ''}${filtrada ? '-VISTA-FILTRADA-NO-OFICIAL' : ''}.xlsx`);
  const marca = [marcaDe(d), filtrada ? 'VISTA FILTRADA — NO OFICIAL' : ''].filter(Boolean).join(' · ');
  descargar(nombre, X.xlsxLibro({ libro: d.libro, renglones: filtrada ? L.filtrar(d.rs, s) : d.rs, titular: p.nombre, rif: p.rif, periodo: s.periodo, marca }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  app.toast(filtrada ? 'Excel de la vista filtrada generado' : 'Excel del libro completo generado');
}

export default {
  tab: 'servicios',
  titulo: () => 'Libros',
  subtitulo: app => `Compra y venta · RIF ${app.store.perfil.rif}`,
  atras: () => '#/servicios',
  html(app) {
    const s = est(app), d = datos(app, s), encontrados = L.filtrar(d.rs, s);
    // El cierre es del período (ventas y compras juntas): su tarjeta solo se muestra si hay documentos reales en alguno de los dos.
    const estado = app.cierres.estado(s.periodo);
    const conReales = d.hayReales || libroDe(app, s, d.ventas ? 'compras' : 'ventas').hayReales;
    const cierre = conReales ? estado : null;
    const urge = cierre && (cierre.requiereSustitutiva || cierre.estado === 'TERMINADO');
    const sinDatos = !d.rs.length;
    return `<div class="lb-pantalla">
      <div class="lb-per"><button type="button" class="btn chico linea" data-act="mes" data-d="-1" aria-label="Mes anterior">‹</button><b>${esc(nombrePeriodo(s.periodo))}</b><button type="button" class="btn chico linea" data-act="mes" data-d="1" aria-label="Mes siguiente">›</button></div>
      ${estado.estado === 'CERRADO' ? '<div class="aviso lb-cerrado" role="status"><b>Período cerrado · solo lectura</b><div>No se puede editar ni eliminar lo registrado.</div></div>' : ''}
      ${urge ? cierreHtml(app, s) : ''}
      ${d.ejemplo ? `<div class="aviso warn lb-ejemplo" role="status"><b>Datos de ejemplo</b><div>${d.hayReales ? 'Estás viendo un libro de demostración.' : 'Tu libro de este período no tiene documentos.'} No son documentos reales ni se envían al SENIAT.</div>${s.ejemplo ? '<button type="button" class="enlace" data-act="ejemplo">Volver a mis documentos</button>' : ''}</div>` : ''}
      ${pestanas(app, s, d)}
      <p class="sub lb-desc">${d.ventas ? 'Lo que emitiste, por fecha de emisión, y las retenciones que te hicieron.' : 'Lo que recibiste, por fecha del documento, y las retenciones que hiciste.'}${!d.ejemplo && s.periodo <= periodoDe(hoyIso(app)) ? ' <button type="button" class="enlace" data-act="ejemplo">Ver un ejemplo con 300 documentos</button>' : ''}</p>
      ${sinDatos ? `<div class="card vacio">No hay documentos en ${esc(nombrePeriodo(s.periodo))}.</div>` : `${controles(s, d, encontrados.length)}${listaHtml(s, d, encontrados)}${resumenCompleto(app, s, d)}`}
      ${s.periodo <= periodoDe(hoyIso(app)) ? `${tarjetaIva(app, s, d.ejemplo)}${d.ventas ? tarjetaIgtf(app, s) : tarjeta35(app, s)}` : ''}
      ${cierre && !urge ? cierreHtml(app, s) : ''}
      ${d.ventas ? '' : txt35Html(app, s)}
      <div class="exportar no-imprimir"><h2 class="lb-titulo">Exportar el libro</h2>
        <div class="acciones lb-exp">
          <button type="button" class="btn" data-act="pdf" ${sinDatos ? 'disabled' : ''}>${ico('bajar')} Libro oficial (PDF)</button>
          <button type="button" class="btn linea" data-act="xlsx" ${sinDatos ? 'disabled' : ''}>${ico('bajar')} Excel (libro completo)</button>
          ${hayFiltro(s) && encontrados.length ? `<button type="button" class="btn linea" data-act="xlsx-vista">${ico('bajar')} Exportar vista filtrada — No oficial</button>` : ''}
        </div>
        <p class="sub" style="margin:8px 0">El PDF y el Excel del libro llevan el 100 % del período.</p>
        <div class="acciones dos exp-grid"><button type="button" class="btn chico linea" data-act="csv" ${sinDatos ? 'disabled' : ''}>CSV</button><button type="button" class="btn chico linea" data-act="imprimir" ${sinDatos ? 'disabled' : ''}>${ico('imprimir')} Imprimir</button></div></div>
      <p class="sub" style="margin-top:12px">Libro llevado por medios electrónicos, en orden cronológico (arts. 71 al 75). Las notas de crédito restan (−) y las de débito suman (+). Las proformas no son documentos fiscales y no entran.</p>
      ${sinDatos ? '' : barraResumen(s, d)}</div>
      ${s.imprimiendo ? bloqueImpresion(app, s, d) : ''}`;
  },
  entrada: {
    q: (app, el) => { const s = est(app); if (s.q === el.value) return; s.q = el.value; s.pag = 1; app.render(); },
    pag: (app, el) => { if (Number(el.value) !== est(app).pag) irA(app, Number(el.value)); },
  },
  act: {
    ...accionesLibros,
    libro: (app, el) => { const s = est(app); s.libro = el.dataset.v; s.pag = 1; s.tabla = false; app.render(); },
    mes: (app, el) => { const s = est(app); s.periodo = sumaMes(s.periodo, Number(el.dataset.d)); s.pag = 1; s.ejemplo = false; app.render(); },
    tipo: (app, el) => { const s = est(app); s.tipo = el.dataset.v; s.pag = 1; app.render(); },
    limpiar: app => { const s = est(app); s.q = ''; s.tipo = 'todos'; s.pag = 1; app.render(); },
    pag: (app, el) => irA(app, est(app).pag + Number(el.dataset.d)),
    filas: (app, el) => { est(app).porPag = Number(el.dataset.v); irA(app, 1); },
    resumen: app => { const s = est(app); s.abierto = !s.abierto; app.render(); },
    ejemplo: app => { const s = est(app); s.ejemplo = !s.ejemplo; s.pag = 1; app.render(); },
    tabla: app => { const s = est(app); s.tabla = !s.tabla; app.render(); },
    fila: (app, el) => {
      const s = est(app), d = datos(app, s), r = d.rs.find(x => x.id === el.dataset.id);
      if (r) app.hoja({ titulo: L.TIPO_NOMBRE[r.tipo] ?? 'Documento', html: () => detalleHtml(r, d) });
    },
    xlsx: app => exportarXlsx(app, false),
    'xlsx-vista': app => exportarXlsx(app, true),
    pdf: app => {
      const s = est(app), d = datos(app, s), p = app.store.perfil;
      descargar(L.nombreArchivo(d.libro, p.rif, s.periodo, 'pdf').replace('.pdf', d.ejemplo ? '-EJEMPLO.pdf' : '.pdf'), X.pdfLibro({ libro: d.libro, renglones: d.rs, titular: p.nombre, rif: p.rif, periodo: s.periodo, marca: marcaDe(d) }), 'application/pdf');
      app.toast('PDF del libro generado');
    },
    'cerrar-mes': app => cerrarPeriodo(app, est(app).periodo),
    'sim-contingencia': app => simularContingencia(app, est(app).periodo),
    'txt-q': (app, el) => { est(app).quincena = Number(el.dataset.q); app.render(); },
    'txt-35': app => {
      const s = est(app), r = X.txtForma35({ retenciones: app.retenciones.listar(), periodo: s.periodo, quincena: s.quincena ?? 0 });
      if (!r.lineas) { app.toast('No hay comprobantes de IVA en ese período.', true); return; }
      descargar(X.nombreTxt(s.periodo, s.quincena ?? 0), r.texto, 'text/plain;charset=utf-8'); app.toast(`TXT con ${r.lineas} ${r.lineas === 1 ? 'línea' : 'líneas'}`);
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

/* ---------- Cierre del período (IVA) ---------- */
const bs = x => `Bs. ${F.fmt(x)}`;
const fechaHora = iso => { const d = new Date(new Date(iso).getTime() - 4 * 3600e3); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };
function cierreHtml(app, s) {
  const e = app.cierres.estado(s.periodo), mes = nombrePeriodo(s.periodo);
  const tarjeta = (cls, titulo, cuerpo, extra = '') => `<div class="aviso ${cls} cierre no-imprimir" role="status"><b>${titulo}</b><div>${cuerpo}</div>${extra}</div>`;
  const demo = `<button type="button" class="btn chico linea" data-act="sim-contingencia" style="margin-top:10px">Simular contingencia (demostración)</button>`;
  if (e.estado === 'CERRADO') {
    if (e.requiereSustitutiva) {
      const n = e.posteriores;
      return tarjeta('warn', 'Ya no coincide con lo declarado', `${n === 1 ? 'Entró un documento' : `Entraron ${n} documentos`} después del cierre del ${fechaHora(e.cierre.cerradoEl)}. Declaraste <b>${bs(e.cierre.resumen.saldoAPagar)}</b> a pagar y ahora los libros dan <b>${bs(e.actual.saldoAPagar)}</b>. Presenta una declaración sustitutiva.`, demo);
    }
    return tarjeta('ok', `${mes} está cerrado`, `Lo cerraste el ${fechaHora(e.cierre.cerradoEl)}. Coincide con lo declarado: débito fiscal ${bs(e.cierre.resumen.debitoFiscal)}, crédito fiscal ${bs(e.cierre.resumen.creditoFiscal)}, a pagar ${bs(e.cierre.resumen.saldoAPagar)}.`, demo);
  }
  if (e.estado === 'TERMINADO') return tarjeta('warn', `${mes} terminó y sigue abierto`, 'Ciérralo cuando declares el IVA. Antes, revisa que estén las facturas de contingencia.', `<button type="button" class="btn chico" data-act="cerrar-mes" style="margin-top:10px">Cerrar el mes</button>`);
  return tarjeta('', 'Mes en curso', 'El libro se arma solo con cada factura, nota y retención. Al terminar el mes, lo revisas, declaras y cierras.');
}
function cerrarPeriodo(app, periodo) {
  const r = app.cierres.estado(periodo).actual;
  app.hoja({
    titulo: `Cerrar el período ${nombrePeriodo(periodo)}`,
    html: () => `<p class="sub" style="margin:0 0 10px">Queda guardado lo que dicen los libros hoy, que es lo que declaras:</p>
      <div class="fila"><span class="k">Débito fiscal</span><span class="v num">${bs(r.debitoFiscal)}</span></div><div class="fila"><span class="k">Crédito fiscal</span><span class="v num">${bs(r.creditoFiscal)}</span></div>
      <div class="fila"><span class="k">IVA retenido por tus clientes</span><span class="v num">${bs(r.retenido)}</span></div><div class="fila total"><span class="k">A pagar</span><span class="v num">${bs(r.saldoAPagar)}</span></div>
      <p class="sub" style="margin:10px 0 0">Si después se registra algo de ${esc(nombrePeriodo(periodo))} (una factura de contingencia), se marcará y habrá que presentar una declaración sustitutiva. Cerrar no presenta nada: la declaración se firma en la planilla 99030 (demostración).</p>
      <div class="acciones" style="margin-top:14px"><button type="button" class="btn" data-act="cerrar-ok">Cerrar el período</button><button type="button" class="btn sec2" data-act="cerrar-no">Cancelar</button></div>`,
    act: { 'cerrar-no': a => a.cerrarHoja(), 'cerrar-ok': a => { try { a.cierres.cerrar(periodo); a.cerrarHoja(); a.render(); a.toast('Período cerrado'); } catch (e) { a.toast(e.message, true); } } },
  });
}
/** Demostración: una factura de contingencia (se emitió con retraso) con fecha dentro del período, registrada ahora. */
function simularContingencia(app, periodo) {
  const D = F.draftVacio();
  const doc = app.store.emitirFactura({ ...D, receptor: { rif: 'V-12345678-9', nombre: 'María Pérez', contribuyente: false }, items: [{ key: 1, descripcion: 'Venta registrada con retraso (contingencia)', cantidad: '1', precio: '100,00', alicuota: 'G', regalo: false }] },
    { fecha: `${periodo}-14T10:00:00-04:00` });
  app.render(); app.toast(`Factura ${doc.numero} registrada en ${nombrePeriodo(periodo)}`);
}

/* ---------- TXT de retenciones de IVA (forma 35) ---------- */
function txt35Html(app, s) {
  const q = s.quincena ?? 0, r = X.txtForma35({ retenciones: app.retenciones.listar(), periodo: s.periodo, quincena: q });
  return `<div class="card no-imprimir"><h2>Retenciones de IVA para declarar · ${esc(nombrePeriodo(s.periodo))}</h2>
    <p class="sub" style="margin:0 0 10px">El archivo TXT con los comprobantes que emitiste, para cargarlo en la declaración de retenciones de IVA (forma 35).</p>
    <div class="chips" role="group" aria-label="Período del archivo">${X.quincenas.map(([k, t]) => `<button type="button" class="chip" data-act="txt-q" data-q="${k}" aria-pressed="${q === k}">${t}</button>`).join('')}</div>
    <div class="sub" style="margin:10px 0 0">${r.lineas ? `${r.comprobantes} ${L.plural(r.comprobantes, 'comprobante', 'comprobantes')} · ${r.lineas} ${L.plural(r.lineas, 'línea', 'líneas')} en el archivo.` : 'No hay comprobantes de IVA emitidos en ese período.'}</div>
    <div class="acciones" style="margin-top:12px"><button type="button" class="btn linea" data-act="txt-35" ${r.lineas ? '' : 'disabled'}>${ico('bajar')} Descargar TXT</button></div>
    <div class="aviso" style="margin-top:12px">Demostración: el archivo se genera en el teléfono con el formato de la forma 35 (campos separados por tabulador). Revisa el formato con el equipo antes de usarlo en una declaración real.</div></div>`;
}
