/* Perfil: misma estructura que la app oficial. Cabecera de identidad · Mi cuenta · Seguridad · Comunicación · Soporte · Cerrar sesión.
 * Las herramientas de prueba (tipo de contribuyente, reiniciar datos) quedan al final, plegadas: no son parte del producto. */
import { esc, ico, iniciales, plural } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { carruselVideos } from './videos.js';
import { cambiarEmpresa } from './empresas.js';
import * as P from '../lib/permisos.js';

const fila = (h, i, t, s, { off = false, accion = '' } = {}) => `<button type="button" class="menu-fila ${off ? 'off' : ''}" ${off ? 'disabled' : accion || `data-ir="${h}"`}><span class="ic">${ico(i)}</span><span><b>${t}</b><span class="sub">${s}</span></span>${off ? '' : ico('der', 'class="chev" width="18" height="18"')}</button>`;
/* Fila de una sola línea (Soporte): icono, título y flecha; sin subtítulo. */
const filaUna = (h, i, t) => `<button type="button" class="menu-fila una" data-ir="${h}"><span class="ic">${ico(i)}</span><span><b>${t}</b></span>${ico('der', 'class="chev" width="18" height="18"')}</button>`;
/* Mis empresas en el Perfil: una tarjeta por empresa activa, el acceso a solicitudes e invitaciones y el enlace para vincular otra. */
const iniEmp = n => String(n).split(/[\s,.]+/).filter(w => w.length > 2).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'E';
function seccionEmpresas(app) {
  const c = app.cuenta.obtener(), activas = c.empresas.filter(e => e.estado === 'Activa');
  return `<p class="sub emp-cuenta">${plural(activas.length, 'empresa vinculada', 'empresas vinculadas')}</p>${activas.map(e => `<div class="emp-card"><div class="emp-card-id"><span class="emp-ini" aria-hidden="true">${esc(iniEmp(e.nombre))}</span><span class="emp-t"><b>${esc(e.nombre)}</b><span class="sub">RIF <span class="num">${esc(e.rif)}</span>, ${esc(e.rol.toLowerCase())}</span></span></div>
      <button type="button" class="btn linea emp-cambiar" data-act="cambiar-emp" data-id="${esc(e.id)}">${ico('cambio', 'width="18" height="18"')} Cambiar a esta empresa</button></div>`).join('')}
    <button type="button" class="btn linea emp-sol" data-act="solicitudes">${ico('sobre', 'width="20" height="20"')} Solicitudes e invitaciones${c.invitaciones.length ? `<span class="cuenta">${c.invitaciones.length}</span>` : ''}</button>
    <button type="button" class="btn-texto centrado" data-act="vincular">${ico('mas2', 'width="18" height="18"')} Vincular otra empresa</button>`;
}
const esEmpresa = p => /^[JG]/i.test(p.rif ?? '');
const REGLAS_CLAVE = [[/.{8,}/, '8 caracteres o más'], [/[A-Z]/, 'una mayúscula'], [/\d/, 'un número']];

/* ---------- Pantalla principal ---------- */
export default {
  tab: 'perfil',
  titulo: () => 'Perfil',
  html(app) {
    const p = app.store.perfil, c = app.cuenta.obtener(), t = p.tipo, emp = esEmpresa(p);
    return `<div class="perfil-card">
        <span class="avatar-g" aria-hidden="true">${esc(iniciales(p.nombre))}</span>
        <div class="perfil-id"><b>${esc(p.nombre)}</b><span class="sub">${esc(F.formatearRif(p.rif))}</span><span class="chip-ok">${ico('check', 'width="12" height="12"')} Identidad verificada</span></div>
        <button type="button" class="btn-ic" data-ir="#/perfil/actualizar" aria-label="Actualizar información">${ico('lapiz', 'width="20" height="20"')}</button>
      </div>
      <div class="sec sec-cuenta"><span>Aprende en un minuto</span><button type="button" class="sec-enlace" data-ir="#/videos">Ver todos ${ico('der', 'width="14" height="14"')}</button></div>
      ${carruselVideos()}
      ${emp ? '' : `<div class="sec">Mis empresas</div>
      ${seccionEmpresas(app)}`}
      <div class="sec">Administración del perfil</div>
      <div class="grupo">
        ${fila('#/perfil/actualizar', 'lapiz', 'Actualizar información', 'Correo, teléfonos y domicilios')}
        ${emp ? fila('#/empresa', 'edificio', 'Mi empresa', 'Expediente, sucursales, accionistas y actividad') : ''}
        ${emp ? fila('#/perfil/autorizadas', 'perfil', 'Personas autorizadas', `${c.autorizadas.length} con acceso a la empresa`) : ''}
        ${fila('', 'imagen', 'Personalización de documentos', app.personalizacion.logo() ? 'Con tu logo en los PDF' : 'Agrega tu logo a facturas y notas', { accion: 'data-act="logo"' })}
        ${fila('', 'candado', 'Cambio de clave', 'Actualiza tu clave de acceso', { accion: 'data-act="clave"' })}
      </div>
      <div class="sec">Mi cuenta</div>
      <div class="grupo">${fila('#/rif', 'rif', 'Datos personales y RIF', `${esc(F.formatearRif(p.rif))} · Contribuyente ${esc(F.TIPOS[t].nombre)}`)}</div>
      <div class="sec">Seguridad en el teléfono</div>
      <div class="grupo">
        ${fila('#/perfil/sesiones', 'dispositivo', 'Dispositivos y sesiones', c.sesiones.some(s => s.aviso) ? '¿Fuiste tú? Hay un aviso por revisar' : 'Dónde está abierta tu cuenta')}
        ${fila('#/perfil/biometria', 'huella', 'Autenticación biométrica', c.biometria ? 'Activada' : 'Entras con tu clave')}
      </div>
      <div class="sec">Comunicación</div>
      <div class="grupo">${fila('#/perfil/notificaciones', 'campana', 'Preferencias de notificaciones', 'Cuáles te avisan en el teléfono')}</div>
      <div class="sec">Soporte</div>
      <div class="grupo">
        ${filaUna('#/ayuda', 'ayuda', 'Centro de ayuda')}
        ${filaUna('#/ayuda/soporte', 'auricular', 'Ayuda y soporte')}
        ${filaUna('#/privacidad', 'libro', 'Términos y privacidad')}
        ${filaUna('#/reportar', 'alertac', 'Reportar un problema')}
      </div>
      <button type="button" class="btn peligro" data-act="salir" style="margin-top:18px">${ico('salir')} Cerrar sesión</button>
      <details class="demo-tools">
        <summary>Herramientas de demostración</summary>
        <p class="sub" style="margin:10px 0 8px">Solo para probar. En la app real el tipo de contribuyente lo asigna el SENIAT según el RIF y no se elige.</p>
        <div class="sub" style="margin:0 0 6px">Simular tipo de cuenta</div>
        <div class="chips" style="margin-bottom:12px">${[['natural', 'Persona natural'], ['empresa', 'Empresa']].map(([k, n]) => `<button type="button" class="chip" data-act="cuenta-tipo" data-v="${k}" aria-pressed="${(k === 'empresa') === emp}">${n}</button>`).join('')}</div>
        ${emp ? `<div class="sub" style="margin:0 0 6px">Simular mi rol de facturación en la empresa</div>
        <div class="chips" style="margin-bottom:12px">${P.ROLES.map(r => `<button type="button" class="chip" data-act="mi-rol" data-v="${r.id}" aria-pressed="${app.acceso.rol() === r.id}">${esc(r.label)}</button>`).join('')}</div>` : ''}
        <div class="sub" style="margin:0 0 6px">Simular tipo de contribuyente</div>
        <div class="chips">${Object.entries(F.TIPOS).map(([k, v]) => `<button type="button" class="chip" data-act="tipo" data-v="${k}" aria-pressed="${t === k}">${esc(v.nombre)}</button>`).join('')}</div>
        <div class="sub" style="margin:12px 0 6px">Reloj de demostración · hoy es ${esc(new Date(app.hoy().getTime() - 4 * 3600e3).toISOString().slice(0, 10).split('-').reverse().join('/'))}</div>
        <div class="chips"><button type="button" class="chip" data-act="reloj-mes">Avanzar al mes siguiente</button><button type="button" class="chip" data-act="reloj-hoy">Volver a hoy</button></div>
        <p class="sub" style="margin:6px 0 0">Sirve para ver cómo se cierra un mes terminado en Libros.</p>
        <div class="acciones" style="margin-top:12px"><button type="button" class="btn linea" data-act="reiniciar-datos">${ico('reiniciar')} Datos de ejemplo</button>
          <button type="button" class="btn peligro" data-act="reiniciar-vacio">Reiniciar vacío</button></div>
        <p class="sub" style="margin:10px 0 0">Los datos viven solo en este navegador. Reiniciar borra los documentos y la numeración vuelve a 00000001.</p>
      </details>`;
  },
  act: {
    salir: app => app.cerrarSesion?.(),
    logo: app => hojaLogo(app),
    'reloj-mes': app => { const base = Number(localStorage.getItem('snt-app.reloj')) || 0, hoyUtc = new Date(Date.now() + base), sig = new Date(Date.UTC(hoyUtc.getUTCFullYear(), hoyUtc.getUTCMonth() + 1, 5, 14)); localStorage.setItem('snt-app.reloj', String(sig.getTime() - Date.now())); app.render(); app.toast('El reloj avanzó al mes siguiente'); },
    'reloj-hoy': app => { localStorage.removeItem('snt-app.reloj'); app.render(); app.toast('El reloj volvió a hoy'); },
    'mi-rol': (app, el) => { app.acceso.simular(el.dataset.v, app.acceso.marcados().length ? app.acceso.marcados() : ['VER_FACTURAS', 'CREAR_FACTURAS']); app.render(); app.toast(`Tu rol: ${P.etiquetaRol(el.dataset.v)}`); },
    'cuenta-tipo': (app, el) => { app.store.setPerfil(el.dataset.v === 'natural' ? { rif: 'V-12345678-3', nombre: 'Mariana Salas' } : { rif: 'J-50123456-7', nombre: 'Comercial Demo, C.A.' }); app.render(); app.toast(el.dataset.v === 'natural' ? 'Simulando una persona natural' : 'Simulando una empresa'); },
    tipo: (app, el) => { app.store.setTipo(el.dataset.v); app.store.igtfDeEjemplo(); app.render(); app.toast(`Simulando contribuyente ${F.TIPOS[el.dataset.v].nombre}`); },
    'reiniciar-datos': app => { app.reiniciarTodo({ conDatos: true }); app.toast('Datos de ejemplo restaurados'); app.render(); },
    'reiniciar-vacio': app => { app.reiniciarTodo({ conDatos: false }); app.toast('Demostración reiniciada: la numeración empieza en 00000001'); app.render(); },
    clave: app => hojaClave(app),
    'cambiar-emp': (app, el) => { const e = app.cuenta.obtener().empresas.find(x => x.id === el.dataset.id); if (e) cambiarEmpresa(app, e); },
    solicitudes: app => { (app.s.emp ??= {}).seg = 'solicitudes'; app.ir('#/perfil/empresas'); },
    vincular: app => { app.s.vinc = null; app.ir('#/vincular-empresa'); },
  },
};

/* ---------- Editar perfil: contacto con código de verificación y ventana de 48 h ---------- */
const TEL_OK = v => /^0\d{3}-?\d{7}$/.test(v.replace(/\s/g, ''));
const CAMPOS = {
  correo: { nombre: 'Correo electrónico', nuevo: 'Correo nuevo', ejemplo: 'nombre@correo.com', ok: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), err: 'Escribe un correo válido.', modo: 'email', donde: 'al correo nuevo' },
  tel: { nombre: 'Teléfono principal', nuevo: 'Teléfono nuevo', ejemplo: '0412-0000000', ok: TEL_OK, err: 'Usa el formato 0412-0000000.', modo: 'tel', donde: 'al teléfono nuevo' },
  tel2: { nombre: 'Teléfono secundario', nuevo: 'Teléfono nuevo', ejemplo: '0414-0000000', ok: TEL_OK, err: 'Usa el formato 0414-0000000.', modo: 'tel', donde: 'al teléfono nuevo' },
};

export const perfilEditar = {
  tab: 'perfil',
  titulo: () => 'Actualizar información',
  atras: () => '#/perfil',
  html(app) {
    const c = app.cuenta.obtener();
    return `<div class="sec" style="margin-top:6px">Datos de contacto</div>
      <p class="sub" style="margin:0 0 10px">Cada dato se puede cambiar una vez cada 48 horas, con un código que enviamos al dato nuevo.</p>
      <div class="grupo">${Object.entries(CAMPOS).map(([k, f]) => {
        const h = app.cuenta.esperaH(k);
        return `<button type="button" class="menu-fila" data-act="campo" data-k="${k}"><span class="ic">${ico(k === 'correo' ? 'nota' : 'dispositivo')}</span>
          <span><b>${f.nombre}</b><span class="sub">${esc(c[k] || 'Sin registrar')}${h ? ` · podrás cambiarlo en ${h} h` : ''}</span></span>${ico('der', 'class="chev" width="18" height="18"')}</button>`;
      }).join('')}</div>
      <div class="sec">Domicilios</div>
      <div class="grupo">${fila('#/perfil/domicilio', 'ubicacion', 'Domicilio fiscal y otras direcciones', esc(app.store.perfil.domicilio))}</div>
      <div class="aviso">Nombre y RIF salen del registro del SENIAT y no se editan aquí.</div>`;
  },
  act: { campo: (app, el) => hojaContacto(app, el.dataset.k) },
};

function hojaContacto(app, k) {
  const f = CAMPOS[k], h = app.cuenta.esperaH(k);
  if (h) return app.toast(`Podrás cambiar tu ${f.nombre.toLowerCase()} en ${h} h.`, true);
  let paso = 1, valor = '', codigo = '', err = '';
  app.hoja({
    titulo: f.nombre,
    html: () => paso === 1
      ? `<label class="campo"><span>${f.nuevo}</span><input type="${f.modo === 'email' ? 'email' : 'tel'}" inputmode="${f.modo === 'email' ? 'email' : 'tel'}" data-f="cv" data-in="valor" value="${esc(valor)}" placeholder="${f.ejemplo}" autocomplete="off" ${err ? 'class="malo"' : ''}></label>
          ${err ? `<div class="err">${err}</div>` : ''}
          <div class="aviso">Después de cambiarlo no podrás modificarlo otra vez durante 48 horas.</div>
          <button type="button" class="btn" data-act="enviar">Enviar código</button>`
      : `<p class="sub">Enviamos un código de 6 dígitos ${f.donde}: <b>${esc(valor)}</b>.</p>
          <label class="campo"><span>Código</span><input type="text" inputmode="numeric" maxlength="6" data-f="cc" data-in="codigo" value="${esc(codigo)}" placeholder="000000" autocomplete="one-time-code" ${err ? 'class="malo"' : ''}></label>
          ${err ? `<div class="err">${err}</div>` : ''}
          <div class="ayuda">Demostración: no se envía nada; escribe cualquier código de 6 dígitos.</div>
          <button type="button" class="btn" data-act="confirmar">Confirmar y guardar</button>`,
    entrada: { valor: (a, el) => { valor = el.value.trim(); }, codigo: (a, el) => { codigo = el.value.replace(/\D/g, ''); } },
    act: {
      enviar: a => { if (!f.ok(valor)) { err = f.err; return a.refrescarHoja(); } err = ''; paso = 2; a.refrescarHoja(); },
      confirmar: a => {
        if (!/^\d{6}$/.test(codigo)) { err = 'El código tiene 6 dígitos.'; return a.refrescarHoja(); }
        a.cuenta.cambiarContacto(k, valor); a.cerrarHoja(); a.render(); a.toast(`${f.nombre} actualizado`);
      },
    },
  });
}

/* ---------- Domicilios ---------- */
const TIPOS_DIR = ['Residencia', 'Oficina', 'Almacén', 'Otra'];
export const perfilDomicilio = {
  tab: 'perfil',
  titulo: () => 'Domicilios',
  atras: () => '#/perfil/actualizar',
  html(app) {
    const p = app.store.perfil, dirs = app.cuenta.obtener().direcciones;
    return `<div class="sec" style="margin-top:6px">Domicilio fiscal</div>
      <div class="card"><div style="font-weight:600">${esc(p.domicilio)}</div>
        <div class="ayuda">El domicilio fiscal es el que consta en tu RIF. Se cambia actualizando el RIF, no desde aquí.</div>
        <button type="button" class="btn chico linea" data-ir="#/rif/actualizar" style="margin-top:10px">${ico('lapiz')} Actualizar RIF</button></div>
      <div class="sec">Otras direcciones</div>
      ${dirs.length ? `<div class="grupo">${dirs.map(d => `<div class="menu-fila dir"><span class="ic">${ico('ubicacion')}</span><span><b>${esc(d.tipo)}</b><span class="sub">${esc(d.texto)}</span></span>
        <button type="button" class="btn-ic chico" data-act="editar" data-id="${esc(d.id)}" aria-label="Editar ${esc(d.tipo)}">${ico('lapiz', 'width="18" height="18"')}</button>
        <button type="button" class="btn-ic chico" data-act="borrar" data-id="${esc(d.id)}" aria-label="Eliminar ${esc(d.tipo)}">${ico('basura', 'width="18" height="18"')}</button></div>`).join('')}</div>`
        : '<div class="card vacio">No tienes otras direcciones registradas.</div>'}
      <button type="button" class="btn linea" data-act="agregar" style="margin-top:12px">${ico('plus')} Agregar dirección</button>`;
  },
  act: {
    agregar: app => hojaDireccion(app, null),
    editar: (app, el) => hojaDireccion(app, app.cuenta.obtener().direcciones.find(d => d.id === el.dataset.id)),
    borrar: (app, el) => {
      const d = app.cuenta.obtener().direcciones.find(x => x.id === el.dataset.id);
      if (!d) return;
      app.hoja({
        titulo: 'Eliminar dirección',
        html: () => `<p class="sub">Se eliminará <b>${esc(d.tipo)}</b>: ${esc(d.texto)}. Esta acción no se puede deshacer.</p>
          <div class="acciones dos"><button type="button" class="btn linea" data-act="__cerrar">Cancelar</button><button type="button" class="btn peligro" data-act="si">Eliminar</button></div>`,
        act: { si: a => { a.cuenta.borrarDireccion(d.id); a.cerrarHoja(); a.render(); a.toast('Dirección eliminada'); } },
      });
    },
  },
};

function hojaDireccion(app, d) {
  let tipo = d?.tipo ?? TIPOS_DIR[0], texto = d?.texto ?? '', err = false;
  app.hoja({
    titulo: d ? 'Editar dirección' : 'Nueva dirección',
    html: () => `<div class="sub" style="margin-bottom:6px">Tipo de dirección</div>
      <div class="chips">${TIPOS_DIR.map(t => `<button type="button" class="chip" data-act="tipo" data-v="${t}" aria-pressed="${tipo === t}">${t}</button>`).join('')}</div>
      <label class="campo" style="margin-top:14px"><span>Ubicación</span><input type="text" data-f="dt" data-in="texto" value="${esc(texto)}" placeholder="Calle, edificio, ciudad" autocomplete="off" ${err ? 'class="malo"' : ''}></label>
      ${err ? '<div class="err">Escribe la dirección.</div>' : ''}
      <button type="button" class="btn" data-act="guardar" style="margin-top:12px">Guardar</button>`,
    entrada: { texto: (a, el) => { texto = el.value; } },
    act: {
      tipo: (a, el) => { tipo = el.dataset.v; a.refrescarHoja(); },
      guardar: a => { if (texto.trim().length < 5) { err = true; return a.refrescarHoja(); } a.cuenta.guardarDireccion({ id: d?.id, tipo, texto: texto.trim() }); a.cerrarHoja(); a.render(); a.toast('Dirección guardada'); },
    },
  });
}

/* ---------- Cambiar clave ---------- */
function hojaClave(app) {
  let actual = '', nueva = '', conf = '', err = '';
  app.hoja({
    titulo: 'Cambio de clave',
    html: () => `<label class="campo"><span>Clave actual</span><input type="password" data-f="ka" data-in="a" value="${esc(actual)}" autocomplete="current-password"></label>
      <label class="campo"><span>Clave nueva</span><input type="password" data-f="kn" data-in="n" value="${esc(nueva)}" autocomplete="new-password"></label>
      <ul class="reglas">${REGLAS_CLAVE.map(([re, t]) => `<li class="${re.test(nueva) ? 'ok' : ''}">${ico('check', 'width="14" height="14"')} ${t}</li>`).join('')}</ul>
      <label class="campo"><span>Confirmar clave nueva</span><input type="password" data-f="kc" data-in="c" value="${esc(conf)}" autocomplete="new-password"></label>
      ${err ? `<div class="err">${err}</div>` : ''}
      <div class="ayuda">Demostración: la clave no se guarda ni se envía a ningún sitio.</div>
      <button type="button" class="btn" data-act="ok" style="margin-top:10px">Cambiar clave</button>`,
    entrada: { a: (x, el) => { actual = el.value; }, n: (x, el) => { nueva = el.value; x.refrescarHoja(); }, c: (x, el) => { conf = el.value; } },
    act: {
      ok: a => {
        err = !actual ? 'Escribe tu clave actual.' : !REGLAS_CLAVE.every(([re]) => re.test(nueva)) ? 'La clave nueva no cumple las reglas.' : nueva !== conf ? 'Las claves nuevas no coinciden.' : '';
        if (err) return a.refrescarHoja();
        a.cerrarHoja(); a.toast('Clave actualizada');
      },
    },
  });
}

/* ---------- Dispositivos y sesiones ---------- */
export const perfilSesiones = {
  tab: 'perfil',
  titulo: () => 'Dispositivos y sesiones',
  atras: () => '#/perfil',
  html(app) {
    const ss = app.cuenta.obtener().sesiones, avisos = ss.filter(s => s.aviso);
    return `${avisos.map(s => `<div class="aviso warn" role="alert"><b>¿Fuiste tú?</b> Se abrió tu cuenta en ${esc(s.equipo)} (${esc(s.donde)}, ${esc(s.hace)}).
        <div class="acciones dos" style="margin-top:10px"><button type="button" class="btn linea" data-act="si" data-id="${esc(s.id)}">Sí, soy yo</button><button type="button" class="btn peligro" data-act="no" data-id="${esc(s.id)}">No soy yo</button></div></div>`).join('')}
      <div class="sec" style="margin-top:6px">Sesiones abiertas</div>
      <div class="grupo">${ss.map(s => `<div class="menu-fila dir"><span class="ic">${ico('dispositivo')}</span><span><b>${esc(s.equipo)}</b><span class="sub">${esc(s.donde)}${s.hace ? ` · ${esc(s.hace)}` : ''}</span></span>
        ${s.actual ? '<span class="badge ok">Actual</span>' : `<button type="button" class="btn chico linea" data-act="cerrar" data-id="${esc(s.id)}">Cerrar</button>`}</div>`).join('')}</div>`;
  },
  act: {
    si: (app, el) => { app.cuenta.confirmarAviso(el.dataset.id); app.render(); app.toast('Gracias por confirmar'); },
    no: (app, el) => { app.cuenta.cerrarSesion(el.dataset.id); app.render(); app.toast('Cerramos esa sesión. Te recomendamos cambiar tu clave.'); },
    cerrar: (app, el) => { app.cuenta.cerrarSesion(el.dataset.id); app.render(); app.toast('Sesión cerrada'); },
  },
};

/* ---------- Autenticación biométrica ---------- */
export const perfilBiometria = {
  tab: 'perfil',
  titulo: () => 'Autenticación biométrica',
  atras: () => '#/perfil',
  html(app) {
    const on = app.cuenta.obtener().biometria;
    return `<div class="card" style="text-align:center"><span class="ic-grande">${ico('huella', 'width="36" height="36"')}</span>
        <h2 style="margin:10px 0 4px">${on ? 'Activada' : 'Entras con tu clave'}</h2>
        <p class="sub">${on ? 'Entras y firmas con tu huella o rostro. Para desactivarla, confirmas con tu huella o rostro.' : 'Activa tu huella o rostro para entrar y firmar más rápido. Te pediremos tu clave una vez.'}</p></div>
      <button type="button" class="btn ${on ? 'linea' : ''}" data-act="${on ? 'desactivar' : 'activar'}" style="margin-top:12px">${on ? 'Desactivar' : 'Activar'}</button>
      <div class="ayuda" style="margin-top:10px">Demostración: el navegador no tiene huella ni rostro; el paso se simula.</div>`;
  },
  act: {
    activar: app => {
      let paso = 1, clave = '', err = '';
      app.hoja({
        titulo: 'Activar biometría',
        html: () => paso === 1
          ? `<label class="campo"><span>Clave de tu cuenta</span><input type="password" data-f="bc" data-in="clave" value="${esc(clave)}" autocomplete="current-password" ${err ? 'class="malo"' : ''}></label>${err ? `<div class="err">${err}</div>` : ''}
              <button type="button" class="btn" data-act="sig">Continuar</button>`
          : `<div class="card" style="text-align:center"><span class="ic-grande">${ico('huella', 'width="36" height="36"')}</span><p class="sub" style="margin-top:8px">Confirma con tu huella o rostro.</p></div>
              <button type="button" class="btn" data-act="listo">Simular huella</button>`,
        entrada: { clave: (a, el) => { clave = el.value; } },
        act: { sig: a => { if (!clave) { err = 'Escribe tu clave.'; return a.refrescarHoja(); } paso = 2; a.refrescarHoja(); }, listo: a => { a.cuenta.set({ biometria: true }); a.cerrarHoja(); a.render(); a.toast('Biometría activada'); } },
      });
    },
    desactivar: app => app.hoja({
      titulo: 'Desactivar biometría',
      html: () => '<p class="sub">Confirma con tu huella o rostro para desactivarla. Volverás a entrar con tu clave.</p><button type="button" class="btn" data-act="si">Simular huella</button>',
      act: { si: a => { a.cuenta.set({ biometria: false }); a.cerrarHoja(); a.render(); a.toast('Biometría desactivada'); } },
    }),
  },
};

/* ---------- Preferencias de notificaciones ---------- */
/* [clave, icono, título, descripción]. Las cuatro primeras son los temas que ofrece la app oficial; las tres últimas son avisos de esta app. */
const PREFS_SENIAT = [
  ['vencimientos', 'reloj', 'Obligaciones y vencimientos', 'Fechas límite, recordatorios y alertas fiscales'],
  ['seguridad', 'escudo', 'Seguridad de la cuenta', 'Actividad inusual, nuevos accesos y cambios de clave'],
  ['oficiales', 'nota', 'Comunicaciones oficiales', 'Resoluciones, providencias y notificaciones del SENIAT'],
  ['campanas', 'libro', 'Campañas informativas y educativas', 'Guías, calendarios, incentivos y novedades fiscales'],
  ['facturacion', 'factura', 'Facturación y pagos', 'Facturas emitidas y pagos procesados'],
];
const PREFS_APP = [
  ['despachos', 'camion', 'Despachos por facturar', 'Mercancía despachada que aún no tiene factura'],
  ['documentos', 'nota', 'Proformas por convertir', 'Proformas que esperan pasar a factura'],
  ['retenciones', 'rif', 'Retenciones por emitir', 'Compras que aún no tienen comprobante de retención'],
];
const prefFila = (app, [k, i, t, s]) => `<label class="interruptor pref-fila"><span class="ic">${ico(i)}</span><span class="pref-t"><b>${t}</b><span class="sub">${s}</span></span><input type="checkbox" data-in="pref" data-k="${k}" ${app.cuenta.pref(k) ? 'checked' : ''}></label>`;
const contarPrefs = app => { const todas = [...PREFS_SENIAT, ...PREFS_APP]; return [todas.filter(([k]) => app.cuenta.pref(k)).length, todas.length]; };
export const perfilNotificaciones = {
  tab: 'perfil',
  titulo: () => 'Preferencias de notificaciones',
  atras: () => '#/perfil',
  html(app) {
    const [on, n] = contarPrefs(app);
    return `<div class="pref-nota"><span class="pref-nota-ic">${ico('campana', 'width="18" height="18"')}</span><p>Todas las notificaciones llegan a tu bandeja de <b>Notificaciones</b>. Aquí eliges cuáles te avisan también en el teléfono.</p></div>
      <div class="sec sec-cuenta"><span>Del SENIAT</span><small class="num" id="pref-cuenta">${on} de ${n} activas</small></div>
      <div class="grupo">${PREFS_SENIAT.map(p => prefFila(app, p)).join('')}</div>
      <div class="sec">Tu actividad en la app</div>
      <div class="grupo">${PREFS_APP.map(p => prefFila(app, p)).join('')}</div>
      <div class="acciones dos" style="margin-top:16px"><button type="button" class="btn linea" data-act="todas" data-v="1">Activar todas</button><button type="button" class="btn linea" data-act="todas" data-v="0">Silenciar todas</button></div>`;
  },
  entrada: { pref: (app, el) => { app.cuenta.setPref(el.dataset.k, el.checked); const [on, n] = contarPrefs(app); const c = document.getElementById('pref-cuenta'); if (c) c.textContent = `${on} de ${n} activas`; } },
  act: { todas: (app, el) => { for (const [k] of [...PREFS_SENIAT, ...PREFS_APP]) app.cuenta.setPref(k, el.dataset.v === '1'); app.render(); app.toast(el.dataset.v === '1' ? 'Activaste todas las notificaciones' : 'Silenciaste todas las notificaciones del teléfono'); } },
};

/* ---------- Personas autorizadas (persona jurídica) ---------- */
const VINCULOS = ['Representante legal', 'Autorizado', 'Contador'];
const rolFactDe = x => x.rolFact ?? 'SOLO_VISUALIZACION';
const permisosDe = x => P.permisosDeRol(rolFactDe(x), x.permisos ?? []);
/** Selector de rol de facturación + permisos uno por uno cuando es «Personalizado». `est` = { rolFact, permisos }. */
const rolesHtml = est => `<div class="sub" style="margin:4px 0 6px">Rol de facturación</div>
  <div class="roles" role="radiogroup" aria-label="Rol de facturación">${P.ROLES.map(r => `<button type="button" role="radio" aria-checked="${est.rolFact === r.id}" aria-pressed="${est.rolFact === r.id}" class="rol" data-act="rolf" data-v="${r.id}"><span class="rol-pto"></span><span><b>${r.label}</b><span class="sub">${r.descripcion}</span></span></button>`).join('')}</div>
  ${est.rolFact === 'PERSONALIZADO' ? `<div class="grupo permisos" style="margin-top:10px">${P.PERMISOS.map(q => `<label class="menu-fila perm"><span><b>${q.label}</b><span class="sub">${q.descripcion}</span></span><input type="checkbox" data-in="perm" data-id="${q.id}" ${est.permisos.includes(q.id) ? 'checked' : ''} ${q.id === 'VER_FACTURAS' ? '' : ''}></label>`).join('')}</div>` : ''}`;
export const perfilAutorizadas = {
  tab: 'perfil',
  titulo: () => 'Personas autorizadas',
  atras: () => '#/perfil',
  html(app) {
    const as = app.cuenta.obtener().autorizadas, miRol = app.acceso.rol();
    return `<div class="card"><h2>Tu acceso a la facturación</h2><div class="sub" style="margin:0 0 6px"><b>${esc(P.etiquetaRol(miRol))}</b> · ${plural(app.acceso.permisos().length, 'permiso', 'permisos')} de ${P.PERMISOS.length}</div>
        <div class="chips-lista">${P.PERMISOS.map(q => `<span class="chip-ro ${app.acceso.tiene(q.id) ? 'si' : 'no'}">${app.acceso.tiene(q.id) ? '✓' : '✕'} ${q.label}</span>`).join('')}</div></div>
      <p class="sub" style="margin:14px 0 12px">Personas que pueden actuar en nombre de la empresa. Toca una para cambiar lo que puede hacer en la facturación.</p>
      <div class="grupo">${as.map(x => `<div class="menu-fila dir"><button type="button" class="persona" data-act="permisos" data-id="${esc(x.id)}"><span class="ic">${ico('perfil')}</span><span><b>${esc(x.nombre)}</b><span class="sub">${esc(x.ci)} · ${esc(x.rol)}</span><span class="sub">Facturación: ${esc(P.etiquetaRol(rolFactDe(x)))}</span></span></button>
        ${x.estado === 'Pendiente' ? '<span class="badge nd">Pendiente</span>' : ''}
        <button type="button" class="btn-ic chico" data-act="revocar" data-id="${esc(x.id)}" aria-label="Quitar acceso a ${esc(x.nombre)}">${ico('basura', 'width="18" height="18"')}</button></div>`).join('')}</div>
      <button type="button" class="btn linea" data-act="invitar" style="margin-top:12px">${ico('plus')} Invitar usuario</button>
      <div class="aviso" style="margin-top:12px">Demostración: los permisos se aplican en esta app (pantallas y botones). La empresa los administra en «Personas y accesos» de la web.</div>`;
  },
  act: {
    invitar: app => {
      const est = { ci: '', vinculo: VINCULOS[1], rolFact: 'SOLO_VISUALIZACION', permisos: ['VER_FACTURAS'], err: '' };
      app.hoja({
        titulo: 'Invitar usuario',
        html: () => `<label class="campo"><span>Cédula</span><input type="text" inputmode="numeric" data-f="ac" data-in="ci" value="${esc(est.ci)}" placeholder="12345678" autocomplete="off" ${est.err ? 'class="malo"' : ''}></label>${est.err ? `<div class="err" role="alert">${esc(est.err)}</div>` : ''}
          <div class="sub" style="margin:4px 0 6px">Vínculo con la empresa</div><div class="chips">${VINCULOS.map(r => `<button type="button" class="chip" data-act="vinc" data-v="${r}" aria-pressed="${est.vinculo === r}">${r}</button>`).join('')}</div>
          ${rolesHtml(est)}
          <div class="aviso">La persona recibirá la invitación y tendrá acceso cuando la acepte.</div>
          <button type="button" class="btn" data-act="enviar">Enviar invitación</button>`,
        entrada: { ci: (a, el) => { est.ci = el.value.replace(/\D/g, ''); }, perm: (a, el) => { est.permisos = el.checked ? [...new Set([...est.permisos, el.dataset.id])] : est.permisos.filter(x => x !== el.dataset.id); } },
        act: {
          vinc: (a, el) => { est.vinculo = el.dataset.v; a.refrescarHoja(); },
          rolf: (a, el) => { est.rolFact = el.dataset.v; a.refrescarHoja(); },
          enviar: a => {
            if (est.ci.length < 6 || est.ci.length > 9) { est.err = 'Escribe una cédula válida (6 a 9 dígitos).'; return a.refrescarHoja(); }
            const pm = P.permisosDeRol(est.rolFact, est.permisos);
            if (!pm.length) { est.err = 'Marca al menos un permiso.'; return a.refrescarHoja(); }
            a.cuenta.invitar(`V-${est.ci}`, est.vinculo, est.rolFact, est.permisos); a.cerrarHoja(); a.render(); a.toast('Invitación enviada');
          },
        },
      });
    },
    permisos: (app, el) => {
      const x = app.cuenta.obtener().autorizadas.find(v => v.id === el.dataset.id); if (!x) return;
      const est = { rolFact: rolFactDe(x), permisos: x.permisos?.length ? [...x.permisos] : [...permisosDe(x)], err: '' };
      app.hoja({
        titulo: `Permisos de ${x.nombre}`,
        html: () => `<p class="sub" style="margin:0 0 8px">${esc(x.ci)} · ${esc(x.rol)}</p>${rolesHtml(est)}${est.err ? `<div class="err" role="alert">${esc(est.err)}</div>` : ''}<button type="button" class="btn" data-act="guardar" style="margin-top:14px">Guardar permisos</button>`,
        entrada: { perm: (a, el2) => { est.permisos = el2.checked ? [...new Set([...est.permisos, el2.dataset.id])] : est.permisos.filter(q => q !== el2.dataset.id); } },
        act: {
          rolf: (a, el2) => { est.rolFact = el2.dataset.v; a.refrescarHoja(); },
          guardar: a => {
            if (!P.permisosDeRol(est.rolFact, est.permisos).length) { est.err = 'Marca al menos un permiso.'; return a.refrescarHoja(); }
            a.cuenta.setPermisos(x.id, est.rolFact, est.permisos); a.cerrarHoja(); a.render(); a.toast('Permisos actualizados');
          },
        },
      });
    },
    revocar: (app, el) => {
      const x = app.cuenta.obtener().autorizadas.find(v => v.id === el.dataset.id);
      if (x) app.hoja({
        titulo: 'Quitar acceso',
        html: () => `<p class="sub"><b>${esc(x.nombre)}</b> (${esc(x.ci)}) dejará de poder actuar en nombre de la empresa.</p>
          <div class="acciones dos"><button type="button" class="btn linea" data-act="__cerrar">Cancelar</button><button type="button" class="btn peligro" data-act="si">Quitar acceso</button></div>`,
        act: { si: a => { a.cuenta.revocar(x.id); a.cerrarHoja(); a.render(); a.toast('Acceso eliminado'); } },
      });
    },
  },
};

/* ---------- Personalización: logo de los documentos ---------- */
function hojaLogo(app) {
  let err = '', ocupado = false;
  app.hoja({
    titulo: 'Personalización de documentos',
    html: () => { const l = app.personalizacion.logo(); return `<p class="sub" style="margin:0 0 12px">Tu logo sale en los PDF de facturas, notas, proformas, despachos y retenciones, debajo del logo del SENIAT. Imagen PNG, JPEG o WebP de hasta 2 MB. Se guarda solo en este teléfono.</p>
      <div class="logo-prev">${l ? `<img src="${l.dataUrl}" alt="Tu logo">` : '<span class="sub">Todavía no hay logo</span>'}</div>
      ${l ? `<div class="sub" style="margin:8px 0 0">${esc(l.nombre)} · ${(l.bytes / 1024).toFixed(0)} KB</div>` : ''}
      ${err ? `<div class="err" role="alert">${esc(err)}</div>` : ''}
      <label class="btn linea file-btn" style="margin-top:14px">${ico('subir')} ${l ? 'Cambiar logo' : 'Elegir imagen'}<input type="file" accept="image/png,image/jpeg,image/webp" data-in="logo" hidden></label>
      ${l ? '<button type="button" class="btn peligro" data-act="quitar-logo" style="margin-top:10px">Quitar logo</button>' : ''}`; },
    entrada: { logo: async (a, el) => {
      const f = el.files?.[0]; if (!f || ocupado) return; ocupado = true; err = '';
      try { await a.personalizacion.guardarArchivo(f); a.toast('Logo guardado'); } catch (e) { err = e.message; }
      ocupado = false; el.value = ''; a.render(); a.refrescarHoja();
    } },
    act: { 'quitar-logo': a => { a.personalizacion.quitar(); a.render(); a.refrescarHoja(); a.toast('Logo quitado'); } },
  });
}
