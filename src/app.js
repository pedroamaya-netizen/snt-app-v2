/* Shell móvil de SeniatApp: marco de teléfono, cabecera, barra de pestañas, navegación por hash, hojas inferiores y avisos.
 * Cada vista exporta { tab, titulo(app,p), atras?(app,p), html(app,p), act?, entrada?, montar? } y se registra en RUTAS. */
import { crearAlmacen } from './lib/store.js';
import * as F from './lib/fiscal.js';
import { esc, ico } from './ui.js';
import inicio from './views/inicio.js';
import facturar from './views/facturar.js';
import { emitidas, detalle } from './views/emitidas.js';
import { notaCredito, notaDebito } from './views/notas.js';
import libros from './views/libros.js';
import catalogo from './views/catalogo.js';
import perfil from './views/perfil.js';
import rif from './views/rif.js';
import mas from './views/mas.js';

const RUTAS = [
  [/^#\/inicio$/, inicio], [/^#\/facturar$/, facturar], [/^#\/emitidas$/, emitidas], [/^#\/doc\/([^/]+)$/, detalle],
  [/^#\/nc\/([^/]+)$/, notaCredito], [/^#\/nd\/([^/]+)$/, notaDebito], [/^#\/libros$/, libros], [/^#\/catalogo$/, catalogo],
  [/^#\/perfil$/, perfil], [/^#\/rif$/, rif], [/^#\/mas$/, mas],
];
const TABS = [
  ['inicio', 'Inicio', 'inicio', '#/inicio'], ['facturar', 'Facturar', 'nueva', '#/facturar'], ['emitidas', 'Emitidas', 'lista', '#/emitidas'],
  ['libros', 'Libros', 'libro', '#/libros'], ['mas', 'Más', 'mas', '#/mas'],
];

const $ = id => document.getElementById(id);
const store = crearAlmacen();
let hojaActual = null, toastT = null;

export const app = {
  store, F,
  s: {},                                   // estado en memoria de las vistas (borradores, filtros…)
  hoy: () => new Date(),
  ir(h) { if (location.hash === h) render(); else location.hash = h; },
  render: () => render(),
  toast(msg, mal = false) {
    const t = $('toast'); t.textContent = msg; t.className = 'toast' + (mal ? ' mal' : ''); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600);
  },
  /** Hoja inferior: { titulo, html: () => string, act?, entrada?, alCerrar? } */
  hoja(h) { hojaActual = h; pintarHoja(); $('velo').hidden = false; $('hoja').hidden = false; },
  refrescarHoja() { if (hojaActual) pintarHoja(true); },
  cerrarHoja() { const h = hojaActual; hojaActual = null; $('hoja').hidden = true; $('velo').hidden = true; h?.alCerrar?.(); },
};

/* ---------- Render ---------- */
function ruta() {
  const h = location.hash || '#/inicio';
  for (const [re, vista] of RUTAS) { const m = re.exec(h); if (m) return { vista, p: m.slice(1).map(decodeURIComponent) }; }
  return { vista: inicio, p: [] };
}
function conservarFoco(fn, cont) {
  const a = document.activeElement, id = a?.dataset?.f, ini = a?.selectionStart, fin = a?.selectionEnd, top = cont.scrollTop;
  fn();
  cont.scrollTop = top;
  if (id) { const n = cont.querySelector(`[data-f="${CSS.escape(id)}"]`); if (n) { n.focus({ preventScroll: true }); try { if (ini != null) n.setSelectionRange(ini, fin); } catch { /* tipo sin selección */ } } }
}
function render() {
  const { vista, p } = ruta();
  const atras = vista.atras?.(app, p) ?? null, tipo = store.perfil.tipo;
  $('cab').innerHTML = (atras
    ? `<button type="button" class="atras" data-ir="${esc(atras)}" aria-label="Volver">${ico('atras')}</button>`
    : '<span class="logo" aria-hidden="true">s<b>s</b>eniat</span>')
    + `<button type="button" class="chip-perfil" data-ir="#/perfil" aria-label="Tipo de contribuyente: ${esc(F.TIPOS[tipo].nombre)}">${ico('perfil', 'width="16" height="16"')}${esc(F.TIPOS[tipo].nombre)}</button>`;
  conservarFoco(() => { $('vista').innerHTML = (vista.sinTitulo ? '' : `<h1 class="pag">${esc(vista.titulo(app, p))}</h1>`) + vista.html(app, p); }, $('vista'));
  $('tabbar').innerHTML = TABS.map(([k, t, i, h]) => `<button type="button" class="tab" data-ir="${h}" ${vista.tab === k ? 'aria-current="page"' : ''}>${ico(i)}<span>${t}</span></button>`).join('');
  vista.montar?.(app, p);
}
function pintarHoja(conservar = false) {
  const h = hojaActual, cont = $('hoja');
  const pintar = () => {
    cont.innerHTML = `<div class="asa"></div><div class="cabh"><h3>${esc(h.titulo)}</h3><button type="button" data-act="__cerrar" aria-label="Cerrar">${ico('cerrar', 'width="16" height="16"')}</button></div><div class="cuerpo" id="hoja-cuerpo">${h.html()}</div>`;
  };
  if (conservar) { const c = $('hoja-cuerpo'); conservarFoco(pintar, c ?? cont); } else pintar();
}

/* ---------- Eventos (delegación) ---------- */
const tel = $('telefono');
tel.addEventListener('click', ev => {
  const ir = ev.target.closest('[data-ir]');
  if (ir) { if (hojaActual) app.cerrarHoja(); location.hash = ir.dataset.ir; if (location.hash === ir.dataset.ir) render(); return; }
  if (ev.target.id === 'velo') return app.cerrarHoja();
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  if (el.dataset.act === '__cerrar') return app.cerrarHoja();
  const enHoja = $('hoja').contains(el), { vista, p } = ruta();
  const f = (enHoja ? hojaActual?.act : vista.act)?.[el.dataset.act];
  f?.(app, el, ev, p);
});
const entrada = ev => {
  const el = ev.target.closest?.('[data-in]');
  if (!el) return;
  const enHoja = $('hoja').contains(el), { vista, p } = ruta();
  (enHoja ? hojaActual?.entrada : vista.entrada)?.[el.dataset.in]?.(app, el, ev, p);
};
tel.addEventListener('input', entrada);
tel.addEventListener('change', entrada);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && hojaActual) app.cerrarHoja(); });
window.addEventListener('hashchange', () => { if (hojaActual) app.cerrarHoja(); render(); $('vista').scrollTop = 0; });
store.subscribe(() => { /* las vistas se repintan en cada acción */ });

if (!location.hash) location.replace('#/inicio');
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
