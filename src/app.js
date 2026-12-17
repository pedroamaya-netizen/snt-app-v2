/* Shell móvil de SeniatApp: marco de teléfono, cabecera, barra de pestañas, navegación por hash, hojas inferiores y avisos.
 * Cada vista exporta { tab, titulo(app,p), subtitulo?(app,p), atras?(app,p), html(app,p), act?, entrada?, montar? } y se registra en RUTAS. */
import { crearAlmacen } from './lib/store.js';
import * as F from './lib/fiscal.js';
import { esc, ico, iniciales } from './ui.js';
import inicio from './views/inicio.js';
import facturar, { facturarDesdeDespacho } from './views/facturar.js';
import { emitidas, detalle } from './views/emitidas.js';
import { notaCredito, notaDebito } from './views/notas.js';
import libros from './views/libros.js';
import catalogo from './views/catalogo.js';
import perfil, { perfilEditar, perfilDomicilio, perfilSesiones, perfilBiometria, perfilNotificaciones, perfilEmpresas, perfilAutorizadas } from './views/perfil.js';
import { ayuda, soporte, oficinas, privacidad } from './views/ayuda.js';
import { crearCuenta } from './lib/cuenta.js';
import rif, { rifActualizar } from './views/rif.js';
import cartelera from './views/cartelera.js';
import servicios from './views/servicios.js';
import notificaciones from './views/notificaciones.js';
import { abrirEscaner } from './views/escaner.js';
import { montarBarra } from './scrollbar.js';
import { crearNotificaciones } from './lib/notificaciones.js';
import { crearCartelera } from './lib/cartelera.js';
import login from './views/login.js';
import { despachos, despachoNuevo, despachoDetalle } from './views/despachos.js';
import { retenciones, retencionNueva, retencionDetalle } from './views/retenciones.js';
import { recibidos, recibidoDetalle } from './views/recibidos.js';
import { crearDespachos } from './lib/despachos.js';
import { crearRetenciones } from './lib/retenciones.js';
import { crearCompras } from './lib/compras.js';

const RUTAS = [
  [/^#\/inicio$/, inicio], [/^#\/facturar$/, emitidas], [/^#\/factura\/nueva$/, facturar], [/^#\/doc\/([^/]+)$/, detalle],
  [/^#\/nc\/([^/]+)$/, notaCredito], [/^#\/nd\/([^/]+)$/, notaDebito], [/^#\/libros$/, libros], [/^#\/catalogo$/, catalogo],
  [/^#\/rif\/actualizar$/, rifActualizar], [/^#\/perfil$/, perfil], [/^#\/perfil\/actualizar$/, perfilEditar], [/^#\/perfil\/empresas$/, perfilEmpresas], [/^#\/perfil\/autorizadas$/, perfilAutorizadas], [/^#\/perfil\/domicilio$/, perfilDomicilio], [/^#\/perfil\/sesiones$/, perfilSesiones], [/^#\/perfil\/biometria$/, perfilBiometria], [/^#\/perfil\/notificaciones$/, perfilNotificaciones], [/^#\/ayuda$/, ayuda], [/^#\/ayuda\/soporte$/, soporte], [/^#\/ayuda\/oficinas$/, oficinas], [/^#\/privacidad$/, privacidad], [/^#\/rif$/, rif], [/^#\/servicios$/, servicios], [/^#\/cartelera(?:\/(pagar|calendario|pagadas))?$/, cartelera], [/^#\/notificaciones$/, notificaciones],
  [/^#\/despachos$/, despachos], [/^#\/despacho\/nuevo$/, despachoNuevo], [/^#\/despacho\/([^/]+)$/, despachoDetalle],
  [/^#\/retenciones$/, retenciones], [/^#\/retencion\/nueva$/, retencionNueva], [/^#\/retencion\/([^/]+)$/, retencionDetalle],
  [/^#\/recibidos$/, recibidos], [/^#\/recibido\/([^/]+)$/, recibidoDetalle],
];
const TABS = [
  ['inicio', 'Inicio', 'inicio', '#/inicio'], ['cartelera', 'Cartelera', 'cartelera', '#/cartelera'], ['facturar', 'Facturar', 'nueva', '#/facturar'],
  ['servicios', 'Servicios', 'servicios', '#/servicios'], ['perfil', 'Perfil', 'perfil', '#/perfil'],
];
/** Cada vista declara su pestaña; las que no (despachos, retenciones, libros…) cuelgan de «Servicios». */
const TAB_DE = { ninguna: null, inicio: 'inicio', cartelera: 'cartelera', facturar: 'facturar', perfil: 'perfil' };

const $ = id => document.getElementById(id);
// Funciones que cada módulo pone en `app` (ver docs/MODULOS.md).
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
const SESION = 'snt-app.sesion';
const conSesion = () => { try { return localStorage.getItem(SESION) === '1'; } catch { return true; } };
function ruta() {
  if (!conSesion()) return { vista: login, p: [] };
  const h = location.hash || '#/inicio';
  for (const [re, vista] of RUTAS) { const m = re.exec(h); if (m) return { vista, p: m.slice(1).map(x => (x == null ? x : decodeURIComponent(x))) }; }
  return { vista: inicio, p: [] };
}
function conservarFoco(fn, cont) {
  const a = document.activeElement, id = a?.dataset?.f, ini = a?.selectionStart, fin = a?.selectionEnd, top = cont.scrollTop;
  fn();
  cont.scrollTop = top;
  if (id) { const n = cont.querySelector(`[data-f="${CSS.escape(id)}"]`); if (n) { n.focus({ preventScroll: true }); try { if (ini != null) n.setSelectionRange(ini, fin); } catch { /* tipo sin selección */ } } }
}
/** Pantalla anterior dentro de la app. Los detalles (factura, despacho, retención…) vuelven a donde se vino; los asistentes y la propia pantalla no cuentan. */
let anterior = null, actual = location.hash;
const ES_FLUJO = /^#\/(rif\/actualizar|factura\/nueva|despacho\/nuevo|retencion\/nueva|nc\/|nd\/|login)/;
function atrasDe(vista, p) {
  const fijo = vista.atras?.(app, p) ?? null;
  return vista.atrasPrevia && anterior && anterior !== location.hash && !ES_FLUJO.test(anterior) ? anterior : fijo;
}
function render() {
  const { vista, p } = ruta();
  const atras = atrasDe(vista, p), tipo = store.perfil.tipo;
  $('telefono').classList.toggle('completa', !!vista.completa);
  const nn = app.notificaciones.noLeidas();
  $('cab').innerHTML = (atras
    ? `<button type="button" class="atras" data-ir="${esc(atras)}" aria-label="Volver">${ico('atras')}</button>`
    : '<img class="logo" src="./src/assets/seniat-sintesis-positivo.svg" alt="SENIAT" width="106" height="30">')
    + `<div class="cab-acc"><button type="button" class="cab-btn" data-act-global="escanear" aria-label="Escanear código QR">${ico('escanear', 'width="22" height="22"')}</button>
      <button type="button" class="cab-btn" data-ir="#/notificaciones" aria-label="Notificaciones${nn ? `: ${nn} sin leer` : ''}">${ico('campana', 'width="22" height="22"')}${nn ? `<span class="cab-punto">${nn > 9 ? '9+' : nn}</span>` : ''}</button>
      <button type="button" class="cab-btn avatar" data-ir="#/perfil" aria-label="Perfil de ${esc(store.perfil.nombre)}">${esc(iniciales(store.perfil.nombre))}</button></div>`;
  conservarFoco(() => { $('vista').innerHTML = (vista.sinTitulo ? '' : `<h1 class="pag">${esc(vista.titulo(app, p))}</h1>${vista.subtitulo?.(app, p) ? `<p class="pag-nro">${esc(vista.subtitulo(app, p))}</p>` : ''}`) + vista.html(app, p); }, $('vista'));
  $('tabbar').innerHTML = TABS.map(([k, t, i, h]) => `<button type="button" class="tab" data-ir="${h}" ${(vista.tab in TAB_DE ? TAB_DE[vista.tab] : 'servicios') === k ? 'aria-current="page"' : ''}>${ico(i)}<span>${t}</span></button>`).join('');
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
  if (ev.target.closest('[data-act-global="escanear"]')) return abrirEscaner(app);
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
montarBarra($('vista'), $('telefono'));
const marcarScroll = () => $('cab').classList.toggle('elevada', $('vista').scrollTop > 0);
$('vista').addEventListener('scroll', marcarScroll, { passive: true });
window.addEventListener('hashchange', () => { if (actual !== location.hash) { anterior = actual; actual = location.hash; } if (hojaActual) app.cerrarHoja(); render(); $('vista').scrollTop = 0; marcarScroll(); });
// Módulos con su propio almacén local. Cada uno expone resumen() y reiniciar({conDatos}); «Reiniciar» de Perfil los recorre.
app.iniciarSesion = usuario => { try { localStorage.setItem(SESION, '1'); localStorage.setItem(SESION + '.u', usuario); } catch { /* sin almacenamiento */ } app.s = {}; if (!location.hash || location.hash === '#/') location.hash = '#/inicio'; render(); };
app.cerrarSesion = () => { try { localStorage.removeItem(SESION); } catch { /* sin almacenamiento */ } app.s = {}; render(); };
app.facturarDesdeDespacho = d => facturarDesdeDespacho(app, d);
app.despachos = crearDespachos(app);
app.retenciones = crearRetenciones(app);
app.compras = crearCompras(app);
app.cartelera = crearCartelera(app);
app.cuenta = crearCuenta(app);
app.notificaciones = crearNotificaciones(app);
app.modulos = () => [app.despachos, app.retenciones, app.compras, app.cartelera, app.notificaciones, app.cuenta];
app.reiniciarTodo = ({ conDatos }) => { app.store.reiniciar({ conDatos }); app.modulos().forEach(m => m.reiniciar?.({ conDatos, modo: conDatos === true ? 'demo' : (conDatos || 'vacio') })); app.s = {}; };
store.subscribe(() => { /* las vistas se repintan en cada acción */ });

if (!location.hash) location.replace('#/inicio');
if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || new URLSearchParams(location.search).has('dev')) import('./dev-datos.js').then(m => m.montarSelectorDatos(app));
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
