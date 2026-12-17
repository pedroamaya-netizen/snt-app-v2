/* Entrada de la app, como la oficial: bienvenida animada (S + «seniat» + lema) → «Ingresar» con rostro → «Preparando tu inicio» → Inicio.
 * Demostración: acepta cualquier rostro, usuario y clave; no usa la cámara ni envía nada a un servidor. */
import { esc, ico } from '../ui.js';
import { logoS, logoPalabra } from '../lib/logo.js';
import { confirmarConRostro } from './rostro.js';

const USUARIO = 'snt-app.sesion.u';
const reducido = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const usuarioGuardado = () => { try { return localStorage.getItem(USUARIO) || 'demo'; } catch { return 'demo'; } };
const enmascarar = u => { const s = String(u).replace(/\s+/g, ''); return s.length < 4 ? `${s.slice(0, 1)}*****` : `${s.slice(0, 2)}*****${s.slice(-1)}`; };
const primerNombre = n => String(n).split(',')[0].trim();
const logo = clase => `<div class="ent-logo ${clase}">${logoS('ent-s', 'l')}${logoPalabra('ent-pal')}<p class="ent-lema">La llave de tu formalización</p></div>`;

/* La animación de bienvenida corre una sola vez por carga de la página; al cerrar sesión se entra directo. */
let introHecha = false;
export const saltarIntro = () => { introHecha = true; };

/** Pantalla de arranque con sesión abierta: solo el logo animado, que se desvanece sobre el Inicio. */
export function mostrarSplash(raiz) {
  const velo = document.createElement('div');
  velo.className = 'ent-splash'; velo.innerHTML = logo('intro'); velo.setAttribute('aria-hidden', 'true');
  raiz.append(velo); introHecha = true;
  setTimeout(() => { velo.classList.add('sale'); setTimeout(() => velo.remove(), reducido() ? 0 : 320); }, reducido() ? 400 : 2500);
}

const bienvenida = (s, intro) => `<section class="ent ent-bienvenida ${intro ? 'intro' : 'lista rapida'}">
  ${logo(intro ? 'intro' : '')}
  <div class="ent-hoja">
    <button type="button" class="btn ent-ingresar" data-act="ingreso">${ico('rostro', 'width="22" height="22"')} Ingresar</button>
    <p class="ent-sec">Accesos rápidos</p>
    <div class="ent-acc">
      <button type="button" data-act="acceso" data-d="#/rif">${ico('rif', 'width="22" height="22"')}<b>Mi RIF</b>${ico('der', 'width="16" height="16"')}</button>
      <button type="button" data-act="acceso" data-d="#/facturar">${ico('factura', 'width="22" height="22"')}<b>Facturación</b>${ico('der', 'width="16" height="16"')}</button>
    </div>
    <p class="ent-ver">Versión 1.0.0</p>
  </div></section>`;

const ingreso = () => `<section class="ent ent-ingreso">
  ${logo('fija')}
  <div class="ent-card">
    <p class="ent-p">Ingresar como</p>
    <b class="ent-user">${esc(enmascarar(usuarioGuardado()))}</b>
    <p class="ent-p">Toca para ingresar con tu rostro</p>
    <button type="button" class="ent-rostro" data-act="rostro" aria-label="Ingresar con tu rostro">${ico('rostro', 'width="44" height="44"')}</button>
    <button type="button" class="btn-texto centrado" data-act="clave">Ingresa con tu contraseña</button>
    <p class="ent-demo">Demostración: no usa la cámara.</p>
  </div>
  <button type="button" class="ent-desv" data-act="desvincular">${ico('movil', 'width="20" height="20"')} Desvincular este teléfono</button></section>`;

const preparando = app => `<section class="ent ent-prep" role="status"><div class="prep-marca">${logoS('prep-s', 'p')}</div><p>Preparando tu inicio, ${esc(primerNombre(app.store.perfil.nombre))}</p></section>`;

const clave = s => `<section class="ent-clave login">
  <button type="button" class="btn-texto" data-act="volver" style="margin:0 0 8px">${ico('atras', 'width="18" height="18"')} Volver</button>
  <div class="login-marca"><img src="./src/assets/seniat-sintesis-positivo.svg" alt="SENIAT" width="156" height="44"></div>
  <h1 class="pag">Ingresa a tu cuenta</h1>
  <p class="sub" style="margin:-10px 0 22px">Factura, despacha y declara desde tu teléfono.</p>
  <label class="campo"><span>Usuario o correo</span><input type="text" data-f="u" data-in="usuario" value="${esc(s.usuario)}" autocomplete="username" inputmode="email" ${s.error && !s.usuario.trim() ? 'class="malo"' : ''}></label>
  <label class="campo"><span>Clave</span><input type="password" data-f="c" data-in="clave" value="${esc(s.clave)}" autocomplete="current-password" ${s.error && !s.clave ? 'class="malo"' : ''}></label>
  ${s.error ? `<div class="err" role="alert">${esc(s.error)}</div>` : ''}
  <button type="button" class="btn" data-act="ingresar" style="margin-top:8px">Ingresar</button>
  <div class="aviso" style="margin-top:18px"><b>Demostración.</b> Con cualquier usuario y clave se abre una sesión simulada de «Comercial Demo, C.A.». Nada llega a un servidor ni tiene validez fiscal.</div></section>`;

const estado = app => (app.s.login ??= { paso: 'bienvenida', usuario: '', clave: '', error: '', destino: '' });
const entrar = (app, usuario) => { const d = estado(app).destino; if (d) location.hash = d; app.iniciarSesion(usuario); };

export default {
  tab: null, completa: true, esEntrada: true, sinTitulo: true,
  titulo: () => 'Ingresar',
  html(app) {
    const s = estado(app);
    return s.paso === 'ingreso' ? ingreso() : s.paso === 'preparando' ? preparando(app) : s.paso === 'clave' ? clave(s) : bienvenida(s, !introHecha);
  },
  montar(app) {
    const s = estado(app), raiz = document.querySelector('#vista .ent-bienvenida');
    if (s.paso !== 'bienvenida' || !raiz || !raiz.classList.contains('intro')) return;
    clearTimeout(app.s.timerIntro);
    app.s.timerIntro = setTimeout(() => { introHecha = true; raiz.classList.add('lista'); }, reducido() ? 300 : 2600);
  },
  entrada: { usuario: (app, el) => { estado(app).usuario = el.value; }, clave: (app, el) => { estado(app).clave = el.value; } },
  act: {
    ingreso: app => { estado(app).paso = 'ingreso'; introHecha = true; app.render(); },
    acceso: (app, el) => { const s = estado(app); s.destino = el.dataset.d; s.paso = 'ingreso'; introHecha = true; app.render(); },
    rostro: app => {
      const s = estado(app); if (s.ocupado) return; s.ocupado = true;
      confirmarConRostro(document.getElementById('telefono'), { final: null }, () => {
        s.paso = 'preparando'; app.render();
        setTimeout(() => entrar(app, usuarioGuardado()), reducido() ? 500 : 2300);
      });
    },
    clave: app => { estado(app).paso = 'clave'; app.render(); },
    volver: app => { estado(app).paso = 'ingreso'; app.render(); },
    desvincular: app => { estado(app).paso = 'clave'; app.render(); app.toast('Simulación: el teléfono quedó desvinculado'); },
    ingresar: app => {
      const s = estado(app);
      if (!s.usuario.trim() || !s.clave) { s.error = 'Escribe tu usuario y tu clave.'; return app.render(); }
      entrar(app, s.usuario.trim());
    },
  },
};
