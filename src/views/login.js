/* Entrada de la app, como la oficial: bienvenida animada (S + «seniat» + lema) → «Ingresar» con rostro → «Preparando tu inicio» → Inicio.
 * Demostración: acepta cualquier rostro, usuario y clave; no usa la cámara ni envía nada a un servidor. */
import { esc, ico } from '../ui.js';
import { logoS, logoPalabra, logoPuerta } from '../lib/logo.js';
import { confirmarConRostro } from './rostro.js';
import { crearCaptcha, captchaOk, codigoPorCorreo, faltasClaveCuenta, REGLAS_CLAVE_CUENTA, correoValido, identificacionValida, enmascararCorreo } from '../lib/login-cuenta.js';

const USUARIO = 'snt-app.sesion.u';
const reducido = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const usuarioGuardado = () => { try { return localStorage.getItem(USUARIO) || 'demo'; } catch { return 'demo'; } };
const enmascarar = u => { const s = String(u).replace(/\s+/g, ''); return s.length < 4 ? `${s.slice(0, 1)}*****` : `${s.slice(0, 2)}*****${s.slice(-1)}`; };
const primerNombre = n => String(n).split(',')[0].trim();
const logo = clase => `<div class="ent-logo ${clase}">${logoS('ent-s', 'l')}${logoPalabra('ent-pal')}<p class="ent-lema">La llave de tu formalización</p></div>`;

/* La animación de bienvenida corre una sola vez por carga de la página; al cerrar sesión se entra directo. */
let introHecha = false;
export const saltarIntro = () => { introHecha = true; };

/** Splash «La puerta» (como la app oficial): 0,6 s de azul liso → entran las S, «seniat» letra por letra y 8 estrellas → a 1,34 s la
 * cubierta azul se encoge y se agranda hasta 34 veces, dejando una ventana con la forma de las tres S por la que se ve la app (ya lista
 * detrás, asentándose de 1,08 a 1). Con «reducir movimiento» no hay puerta. Dura 2,6 s. La animación visual está en styles.css (.pu-*). */
export function mostrarSplash(raiz) {
  introHecha = true;                       // la bienvenida de abajo ya queda armada: la puerta es su presentación
  if (reducido()) return;
  const w = raiz.clientWidth, h = raiz.clientHeight;
  const velo = document.createElement('div');
  velo.className = 'puerta'; velo.innerHTML = logoPuerta(w, h); velo.setAttribute('aria-hidden', 'true');
  raiz.append(velo);
  setTimeout(() => {
    velo.style.pointerEvents = 'none';
    velo.querySelector('.pu-fondo')?.setAttribute('mask', 'url(#pu-hueco)');   // hasta ahora la cubierta es azul liso; desde aquí tiene el hueco con forma de S
    for (const el of raiz.children) {      // la app real se asienta de 1,08 a 1 mientras se abre la ventana
      if (el === velo) continue;
      el.style.transformOrigin = `${w / 2 - el.offsetLeft}px ${h / 2 - el.offsetTop}px`;
      el.animate([{ transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 1260, easing: 'cubic-bezier(.23, 1, .32, 1)' }).finished.then(() => { el.style.transformOrigin = ''; }, () => {});
    }
  }, 1340);
  setTimeout(() => velo.remove(), 2700);
}

const bienvenida = (s, intro) => `<section class="ent ent-bienvenida ${intro ? 'intro' : 'lista rapida'}">
  ${logo(intro ? 'intro' : '')}
  <div class="ent-hoja">
    <button type="button" class="btn ent-ingresar" data-act="ingreso">${ico('rostro', 'width="22" height="22"')} Ingresar</button>
    <p class="ent-sec">Accesos rápidos</p>
    <div class="accesos ent-acc">
      <button type="button" class="acceso" data-act="acceso" data-d="#/rif"><span class="acceso-ic">${ico('rif', 'width="26" height="26"')}</span><span class="acceso-t"><b>Mi RIF</b></span></button>
      <button type="button" class="acceso" data-act="acceso" data-d="#/facturar"><span class="acceso-ic">${ico('factura', 'width="26" height="26"')}</span><span class="acceso-t"><b>Facturación</b></span></button>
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
  <div class="captcha"><div class="cap-img">${(s.cap ??= crearCaptcha()).svg}</div><button type="button" class="btn linea chico" data-act="cap-nuevo" aria-label="Cambiar la imagen de verificación">${ico('reiniciar', 'width="18" height="18"')}</button></div>
  <label class="campo"><span>Escribe los caracteres de la imagen</span><input type="text" data-f="cp" data-in="captcha" value="${esc(s.captcha ?? '')}" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
  ${s.error ? `<div class="err" role="alert">${esc(s.error)}</div>` : ''}
  <button type="button" class="btn" data-act="ingresar" style="margin-top:8px">Ingresar</button>
  <div class="ent-enlaces"><button type="button" class="btn-texto" data-act="flujo" data-t="clave">¿Olvidaste tu clave?</button><button type="button" class="btn-texto" data-act="flujo" data-t="usuario">¿Olvidaste tu usuario?</button><button type="button" class="btn-texto" data-act="flujo" data-t="activar">Activar mi cuenta</button></div>
  <div class="aviso" style="margin-top:18px"><b>Demostración.</b> Con cualquier usuario y clave se abre una sesión simulada de «Comercial Demo, C.A.». La imagen de verificación se genera aquí mismo. Nada llega a un servidor ni tiene validez fiscal.</div></section>`;

/* ---------- Recuperar clave, recuperar usuario y activar cuenta (simulados: no se envía ningún correo) ---------- */
const FLUJOS = {
  clave: { titulo: 'Recupera tu clave', sub: 'Te enviamos un código al correo que tienes registrado.', boton: 'Enviar código' },
  usuario: { titulo: 'Recupera tu usuario', sub: 'Confirma tus datos y te mostramos tu usuario.', boton: 'Buscar mi usuario' },
  activar: { titulo: 'Activa tu cuenta', sub: 'Con el correo que registraste en el SENIAT creas tu usuario y tu clave.', boton: 'Enviar código' },
};
const nuevoFlujo = tipo => ({ tipo, fase: 'datos', id: '', correo: '', codigo: '', esperado: '', intentos: 0, usuario: '', clave: '', clave2: '', error: '' });
const campoF = (rot, ent, val, extra = '') => `<label class="campo"><span>${rot}</span><input data-f="${ent}" data-in="${ent}" value="${esc(val)}" ${extra}></label>`;
const flujo = s => {
  const f = s.flujo, c = FLUJOS[f.tipo], dem = `<div class="aviso warn"><b>Demostración:</b> no se envía ningún correo. El código aparece aquí: <b class="num cod-demo">${esc(f.esperado)}</b></div>`;
  const err = f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : '';
  let cuerpo;
  if (f.fase === 'datos') cuerpo = `${campoF('Cédula o RIF', 'fid', f.id, 'autocomplete="off" autocapitalize="characters" placeholder="V-12345678 o J-40123456-7"')}${campoF('Correo registrado', 'fcorreo', f.correo, 'type="email" inputmode="email" autocomplete="email"')}${err}<button type="button" class="btn" data-act="f-enviar">${c.boton}</button>`;
  else if (f.fase === 'codigo') cuerpo = `<p class="sub" style="margin:0 0 12px">Escribe el código de 6 dígitos que enviamos a <b>${esc(enmascararCorreo(f.correo))}</b>.</p>${dem}${campoF('Código', 'fcodigo', f.codigo, 'inputmode="numeric" maxlength="6" autocomplete="one-time-code"')}${err}<button type="button" class="btn" data-act="f-verificar">Continuar</button><button type="button" class="btn-texto centrado" data-act="f-reenviar">Reenviar el código</button>`;
  else if (f.fase === 'nueva') cuerpo = `${f.tipo === 'activar' ? campoF('Usuario que quieres usar', 'fusuario', f.usuario, 'autocomplete="username" maxlength="40"') : ''}<label class="campo"><span>${f.tipo === 'activar' ? 'Clave' : 'Clave nueva'}</span><input type="password" data-f="fclave" data-in="fclave" value="${esc(f.clave)}" autocomplete="new-password"></label><label class="campo"><span>Repite la clave</span><input type="password" data-f="fclave2" data-in="fclave2" value="${esc(f.clave2)}" autocomplete="new-password"></label><p class="sub" style="margin:0 0 8px">Debe tener: ${REGLAS_CLAVE_CUENTA.map(r => r[1]).join(', ')}.</p>${err}<button type="button" class="btn" data-act="f-guardar">${f.tipo === 'activar' ? 'Activar cuenta' : 'Guardar clave nueva'}</button>`;
  else cuerpo = f.tipo === 'usuario'
    ? `<div class="aviso ok"><b>Tu usuario es</b><div class="num" style="font-size:20px;margin-top:4px">${esc(enmascarar(usuarioGuardado()))}</div><div class="sub" style="margin-top:6px">Por seguridad lo mostramos parcialmente. Demostración: usuario simulado.</div></div><button type="button" class="btn" data-act="f-fin">Volver a ingresar</button>`
    : `<div class="aviso ok"><b>${f.tipo === 'activar' ? 'Cuenta activada' : 'Clave actualizada'}.</b> Ya puedes ingresar${f.tipo === 'activar' ? ` con el usuario <b>${esc(enmascarar(f.usuario))}</b>` : ''}.</div><button type="button" class="btn" data-act="f-fin">Volver a ingresar</button>`;
  return `<section class="ent-clave login"><button type="button" class="btn-texto" data-act="f-volver" style="margin:0 0 8px">${ico('atras', 'width="18" height="18"')} Volver</button><div class="login-marca"><img src="./src/assets/seniat-sintesis-positivo.svg" alt="SENIAT" width="156" height="44"></div><h1 class="pag">${c.titulo}</h1>${f.fase === 'datos' ? `<p class="sub" style="margin:-10px 0 22px">${c.sub}</p>` : '<div style="height:14px"></div>'}${cuerpo}</section>`;
};

const estado = app => (app.s.login ??= { paso: 'bienvenida', usuario: '', clave: '', error: '', destino: '' });
const entrar = (app, usuario) => { const d = estado(app).destino; if (d) location.hash = d; app.iniciarSesion(usuario); };

export default {
  tab: null, completa: true, esEntrada: true, sinTitulo: true,
  titulo: () => 'Ingresar',
  html(app) {
    const s = estado(app);
    return s.paso === 'ingreso' ? ingreso() : s.paso === 'preparando' ? preparando(app) : s.paso === 'clave' ? clave(s) : s.paso === 'flujo' ? flujo(s) : bienvenida(s, !introHecha);
  },
  montar(app) {
    const s = estado(app), raiz = document.querySelector('#vista .ent-bienvenida');
    if (s.paso !== 'bienvenida' || !raiz || !raiz.classList.contains('intro')) return;
    clearTimeout(app.s.timerIntro);
    app.s.timerIntro = setTimeout(() => { introHecha = true; raiz.classList.add('lista'); }, reducido() ? 300 : 2600);
  },
  entrada: {
    usuario: (app, el) => { estado(app).usuario = el.value; }, clave: (app, el) => { estado(app).clave = el.value; }, captcha: (app, el) => { estado(app).captcha = el.value; },
    fid: (app, el) => { estado(app).flujo.id = el.value; }, fcorreo: (app, el) => { estado(app).flujo.correo = el.value; }, fcodigo: (app, el) => { estado(app).flujo.codigo = el.value; },
    fusuario: (app, el) => { estado(app).flujo.usuario = el.value; }, fclave: (app, el) => { estado(app).flujo.clave = el.value; }, fclave2: (app, el) => { estado(app).flujo.clave2 = el.value; },
  },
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
    'cap-nuevo': app => { const s = estado(app); s.cap = crearCaptcha(); s.captcha = ''; app.render(); },
    ingresar: app => {
      const s = estado(app);
      if (!s.usuario.trim() || !s.clave) { s.error = 'Escribe tu usuario y tu clave.'; return app.render(); }
      if (!captchaOk(s.cap, s.captcha)) { s.error = 'Los caracteres no coinciden con la imagen. Inténtalo de nuevo.'; s.cap = crearCaptcha(); s.captcha = ''; return app.render(); }
      s.error = ''; s.cap = null; s.captcha = ''; entrar(app, s.usuario.trim());
    },
    flujo: (app, el) => { const s = estado(app); s.flujo = nuevoFlujo(el.dataset.t); s.paso = 'flujo'; app.render(); },
    'f-volver': app => { const s = estado(app); s.paso = 'clave'; s.flujo = null; app.render(); },
    'f-fin': app => { const s = estado(app); if (s.flujo.tipo === 'activar') { try { localStorage.setItem(USUARIO, s.flujo.usuario.trim()); } catch { /* sin almacenamiento */ } s.usuario = s.flujo.usuario.trim(); } s.paso = 'clave'; s.flujo = null; s.error = ''; app.render(); app.toast('Ya puedes ingresar'); },
    'f-enviar': app => {
      const f = estado(app).flujo;
      if (!identificacionValida(f.id)) { f.error = 'Escribe tu cédula (V-12345678) o tu RIF (J-40123456-7).'; return app.render(); }
      if (!correoValido(f.correo)) { f.error = 'Escribe un correo válido.'; return app.render(); }
      f.error = '';
      if (f.tipo === 'usuario') f.fase = 'listo'; else { f.fase = 'codigo'; f.esperado = codigoPorCorreo(); f.intentos = 0; f.codigo = ''; }
      app.render();
    },
    'f-reenviar': app => { const f = estado(app).flujo; f.esperado = codigoPorCorreo(); f.codigo = ''; f.intentos = 0; f.error = ''; app.render(); app.toast('Te enviamos un código nuevo'); },
    'f-verificar': app => {
      const f = estado(app).flujo;
      if (f.codigo.trim() === f.esperado) { f.fase = 'nueva'; f.error = ''; return app.render(); }
      f.intentos += 1;
      if (f.intentos >= 5) { f.fase = 'datos'; f.error = 'Demasiados intentos. Vuelve a pedir el código.'; return app.render(); }
      f.error = `El código no es correcto. Te quedan ${5 - f.intentos} intentos.`; app.render();
    },
    'f-guardar': app => {
      const f = estado(app).flujo, faltan = faltasClaveCuenta(f.clave);
      if (f.tipo === 'activar' && !/^[\w.@-]{4,40}$/.test(f.usuario.trim())) { f.error = 'El usuario lleva de 4 a 40 caracteres: letras, números, punto, guion o arroba.'; return app.render(); }
      if (faltan.length) { f.error = `Tu clave necesita: ${faltan.join(', ')}.`; return app.render(); }
      if (f.clave !== f.clave2) { f.error = 'Las dos claves no son iguales.'; return app.render(); }
      f.error = ''; f.fase = 'listo'; app.render();
    },
  },
};
