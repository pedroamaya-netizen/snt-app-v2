/* Ingreso de demostración: como la «sesión simulada» de snt-web, acepta cualquier usuario y clave. No se envía nada a ningún servidor. */
import { esc } from '../ui.js';

export default {
  tab: null, completa: true, sinTitulo: true,
  titulo: () => 'Ingresar',
  html(app) {
    const s = (app.s.login ??= { usuario: '', clave: '', error: '' });
    return `<section class="login">
      <div class="login-marca"><img src="./src/assets/seniat-sintesis-positivo.svg" alt="SENIAT" width="156" height="44"></div>
      <h1 class="pag">Ingresa a tu cuenta</h1>
      <p class="sub" style="margin:-10px 0 22px">Factura, despacha y declara desde tu teléfono.</p>
      <label class="campo"><span>Usuario o correo</span><input type="text" data-f="u" data-in="usuario" value="${esc(s.usuario)}" autocomplete="username" inputmode="email" ${s.error && !s.usuario.trim() ? 'class="malo"' : ''}></label>
      <label class="campo"><span>Clave</span><input type="password" data-f="c" data-in="clave" value="${esc(s.clave)}" autocomplete="current-password" ${s.error && !s.clave ? 'class="malo"' : ''}></label>
      ${s.error ? `<div class="err" role="alert">${esc(s.error)}</div>` : ''}
      <button type="button" class="btn" data-act="ingresar" style="margin-top:8px">Ingresar</button>
      <div class="aviso" style="margin-top:18px"><b>Demostración.</b> Con cualquier usuario y clave se abre una sesión simulada de «Comercial Demo, C.A.». Nada llega a un servidor ni tiene validez fiscal.</div>
    </section>`;
  },
  entrada: { usuario: (app, el) => { app.s.login.usuario = el.value; }, clave: (app, el) => { app.s.login.clave = el.value; } },
  act: {
    ingresar: app => {
      const s = app.s.login;
      if (!s.usuario.trim() || !s.clave) { s.error = 'Escribe tu usuario y tu clave.'; return app.render(); }
      app.iniciarSesion(s.usuario.trim());
    },
  },
};
