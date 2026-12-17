/* Empresas de la cuenta: lista y solicitudes (#/perfil/empresas) y el asistente «Vincular otra empresa» en 4 pasos (#/vincular-empresa). */
import { esc, ico, iniciales, fechaCorta, plural } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { consultarRif } from '../lib/directorio.js';

const ROLES = [['Representante legal', 'Firmas y actúas en nombre de la empresa.'], ['Autorizado', 'Actúas con el permiso que te dio la empresa.'], ['Accionista', 'Eres socio de la empresa.']];
const estadoEmp = app => (app.s.emp ??= { seg: 'mias' });
const chipEstado = e => (e === 'Activa' ? '<span class="chip-ok">Activo</span>' : '<span class="chip-pend">Pendiente</span>');
const msgSolo = () => document.querySelector('[data-act="sig"]');

/* ---------- Lista y solicitudes ---------- */
const filaEmpresa = e => `<button type="button" class="emp-fila" data-act="detalle" data-id="${esc(e.id)}"><span class="emp-ic">${ico('edificio', 'width="22" height="22"')}</span>
  <span class="emp-t"><b>${esc(e.nombre)}</b><span class="sub num">${esc(e.rif)}</span><span class="sub">Rol: ${esc(e.rol)}</span></span>${chipEstado(e.estado)}</button>`;
const tarjetaInvitacion = i => `<div class="emp-inv"><div class="emp-inv-cab"><span class="emp-ic">${ico('sobre', 'width="22" height="22"')}</span>
  <span class="emp-t"><b>${esc(i.nombre)}</b><span class="sub"><span class="num">${esc(i.rif)}</span>, ${esc(i.rol)}</span><span class="sub">Invitación: <span class="num">${esc(fechaCorta(i.fecha))}</span></span></span><span class="chip-pend">Pendiente</span></div>
  <button type="button" class="btn-texto" data-act="inv-detalle" data-id="${esc(i.id)}">Ver detalle</button>
  <div class="acciones dos"><button type="button" class="btn" data-act="aceptar" data-id="${esc(i.id)}">Aceptar</button><button type="button" class="btn linea" data-act="rechazar" data-id="${esc(i.id)}">Rechazar</button></div></div>`;

const esEmpresa = app => /^[JG]/i.test(app.store.perfil.rif ?? '');
const soloPersonas = `<div class="card vacio"><b>Solo las personas se vinculan a empresas.</b><br>Una cuenta de empresa no se vincula a otras. Para dar acceso a alguien, invítalo en «Personas autorizadas».</div>
  <button type="button" class="btn linea" data-ir="#/perfil/autorizadas" style="margin-top:14px">Ir a Personas autorizadas</button>`;

export const perfilEmpresas = {
  tab: 'perfil',
  titulo: () => 'Empresas',
  atras: () => '#/perfil',
  atrasPrevia: true,
  html(app) {
    if (esEmpresa(app)) return soloPersonas;
    const c = app.cuenta.obtener(), seg = estadoEmp(app).seg, pend = c.empresas.filter(e => e.estado === 'Pendiente');
    const cuenta = c.invitaciones.length;
    const nAct = c.empresas.filter(e => e.estado === 'Activa').length;
    return `<p class="sub" style="margin:0 0 14px">${plural(nAct, 'empresa vinculada', 'empresas vinculadas')}. Consulta tus empresas y gestiona tus autorizaciones.</p>
      <div class="segmento" role="radiogroup" aria-label="Vista">
        <button type="button" role="radio" aria-checked="${seg === 'mias'}" aria-pressed="${seg === 'mias'}" data-act="seg" data-v="mias">Mis empresas</button>
        <button type="button" role="radio" aria-checked="${seg === 'solicitudes'}" aria-pressed="${seg === 'solicitudes'}" data-act="seg" data-v="solicitudes">Solicitudes${cuenta ? ` <span class="cuenta-mini">${cuenta}</span>` : ''}</button></div>
      ${seg === 'mias'
        ? `${c.empresas.filter(e => e.estado === 'Activa').length ? `<div class="grupo emp-grupo">${c.empresas.filter(e => e.estado === 'Activa').map(filaEmpresa).join('')}</div>` : '<div class="card vacio">Aún no estás vinculado a ninguna empresa.</div>'}
          <button type="button" class="btn linea" data-act="vincular" style="margin-top:14px">${ico('plus')} Vincular otra empresa</button>`
        : `<div class="sec">Solicitudes enviadas</div>${pend.length ? `<div class="grupo emp-grupo">${pend.map(filaEmpresa).join('')}</div>` : '<div class="card vacio">Aún no has enviado solicitudes.</div>'}
          <div class="sec">Invitaciones recibidas</div>${c.invitaciones.length ? c.invitaciones.map(tarjetaInvitacion).join('') : '<div class="card vacio">No tienes invitaciones por responder.</div>'}`}`;
  },
  act: {
    seg: (app, el) => { estadoEmp(app).seg = el.dataset.v; app.render(); },
    vincular: app => { app.s.vinc = null; app.ir('#/vincular-empresa'); },
    detalle: (app, el) => {
      const e = app.cuenta.obtener().empresas.find(x => x.id === el.dataset.id); if (!e) return;
      app.hoja({
        titulo: e.nombre,
        html: () => `<div class="fila"><span class="k">RIF</span><span class="v num">${esc(e.rif)}</span></div><div class="fila"><span class="k">Tu rol</span><span class="v">${esc(e.rol)}</span></div><div class="fila"><span class="k">Estado</span><span class="v">${e.estado === 'Activa' ? 'Activo' : 'Pendiente de aprobación'}</span></div>
          <div class="acciones" style="margin-top:14px">${e.estado === 'Activa' ? `<button type="button" class="btn linea" data-act="cambiar">${ico('cambio')} Cambiar a esta empresa</button>` : ''}
          <button type="button" class="btn peligro" data-act="salir">${e.estado === 'Activa' ? 'Salir de esta empresa' : 'Cancelar la solicitud'}</button></div>`,
        act: { cambiar: a => cambiarEmpresa(a, e), salir: a => confirmarSalida(a, e) },
      });
    },
    'inv-detalle': (app, el) => {
      const i = app.cuenta.obtener().invitaciones.find(x => x.id === el.dataset.id); if (!i) return;
      app.hoja({ titulo: 'Invitación', html: () => `<p class="sub" style="margin:0 0 8px"><b>${esc(i.nombre)}</b> te invitó a actuar en su nombre.</p>
        <div class="fila"><span class="k">RIF</span><span class="v num">${esc(i.rif)}</span></div><div class="fila"><span class="k">Rol propuesto</span><span class="v">${esc(i.rol)}</span></div><div class="fila"><span class="k">Fecha</span><span class="v num">${esc(fechaCorta(i.fecha))}</span></div>
        <div class="aviso" style="margin-top:12px">Al aceptar podrás entrar a la empresa con los permisos de ese rol. Puedes salir de ella cuando quieras.</div>` });
    },
    aceptar: (app, el) => { const i = app.cuenta.obtener().invitaciones.find(x => x.id === el.dataset.id); app.cuenta.responderInvitacion(el.dataset.id, true); app.render(); app.toast(`Aceptaste la invitación de ${i?.nombre ?? 'la empresa'}`); },
    rechazar: (app, el) => {
      const i = app.cuenta.obtener().invitaciones.find(x => x.id === el.dataset.id); if (!i) return;
      app.hoja({ titulo: 'Rechazar invitación', html: () => `<p class="sub">No tendrás acceso a <b>${esc(i.nombre)}</b>. Si cambias de idea, la empresa tendrá que invitarte otra vez.</p>
        <div class="acciones dos"><button type="button" class="btn linea" data-act="__cerrar">Cancelar</button><button type="button" class="btn peligro" data-act="si">Rechazar</button></div>`,
        act: { si: a => { a.cuenta.responderInvitacion(i.id, false); a.cerrarHoja(); a.render(); a.toast('Invitación rechazada'); } } });
    },
  },
};

/** Cambiar de empresa: en esta demostración la sesión sigue siendo la misma; la app real abre el perfil de la empresa. */
export function cambiarEmpresa(app, e) {
  app.hoja({ titulo: 'Cambiar de empresa', html: () => `<p class="sub">Vas a trabajar como <b>${esc(e.nombre)}</b>: sus facturas, su cartelera y sus datos. Podrás volver a tu cuenta personal desde Perfil.</p>
    <div class="aviso">Demostración: en esta versión la sesión no cambia. En la app conectada se abre el perfil de la empresa.</div>
    <div class="acciones dos" style="margin-top:12px"><button type="button" class="btn linea" data-act="__cerrar">Cancelar</button><button type="button" class="btn" data-act="si">Cambiar</button></div>`,
    act: { si: a => { a.cerrarHoja(); a.toast(`Simulación: cambiaste a ${e.nombre}`); } } });
}
export function confirmarSalida(app, e) {
  app.hoja({ titulo: e.estado === 'Activa' ? 'Salir de esta empresa' : 'Cancelar la solicitud', html: () => `<p class="sub">${e.estado === 'Activa' ? `Dejarás de tener acceso a <b>${esc(e.nombre)}</b>. Para volver, tendrás que pedir el acceso otra vez.` : `Se cancelará tu solicitud de acceso a <b>${esc(e.nombre)}</b>.`}</p>
    <div class="acciones dos"><button type="button" class="btn linea" data-act="__cerrar">Volver</button><button type="button" class="btn peligro" data-act="si">${e.estado === 'Activa' ? 'Salir' : 'Cancelar solicitud'}</button></div>`,
    act: { si: a => { a.cuenta.salirEmpresa(e.id); a.cerrarHoja(); a.render(); a.toast(e.estado === 'Activa' ? 'Saliste de la empresa' : 'Solicitud cancelada'); } } });
}

/* ---------- Vincular otra empresa: 1 RIF → 2 Confirmar empresa → 3 Tu rol → 4 Revisar y enviar → resultado ---------- */
const sv = app => (app.s.vinc ??= { paso: 1, letra: 'J', num: '', empresa: null, rol: 'Autorizado', nota: '', err: '', ok: false, listo: false });
const numLimpio = s => String(s).replace(/\D/g, '').slice(0, 9);

export const vincularEmpresa = {
  tab: 'perfil', sinTitulo: true,
  titulo: () => 'Vincular otra empresa',
  atras: () => '#/perfil/empresas',
  paso(app) { const s = sv(app); return s.listo ? { eyebrow: 'Listo', titulo: 'Solicitud enviada', n: 4, total: 4, atras: '#/perfil/empresas' } : { eyebrow: `Paso ${s.paso} de 4`, titulo: 'Vincular otra empresa', n: s.paso, total: 4, atras: s.paso === 1 ? '#/perfil' : 'atras-paso' }; },
  html(app) {
    if (esEmpresa(app)) return soloPersonas;
    const s = sv(app), c = app.cuenta.obtener();
    if (s.listo) return `<div class="emp-listo"><span class="emp-listo-ic">${ico('check', 'width="30" height="30" stroke-width="2.4"')}</span><h1 class="paso-h">Solicitud enviada</h1>
      <p class="paso-p">La empresa debe aprobar tu acceso. Mientras tanto aparece como «Pendiente» en Solicitudes.</p>
      <div class="acciones"><button type="button" class="btn" data-act="ver-sol">Ver mis solicitudes</button><button type="button" class="btn linea" data-ir="#/perfil">Volver al perfil</button></div></div>`;
    if (s.paso === 1) return `<h1 class="paso-h">RIF de la empresa</h1><p class="paso-p">Elige la letra y escribe los 9 dígitos.</p>
      <div class="campo"><span>RIF de la empresa</span><div class="rif-par"><select data-in="letra" aria-label="Letra del RIF">${['J', 'G'].map(l => `<option ${s.letra === l ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input type="text" inputmode="numeric" autocomplete="off" maxlength="9" data-f="vn" data-in="num" value="${esc(s.num)}" placeholder="123456789" aria-label="Nueve dígitos del RIF" ${s.err ? 'class="malo"' : ''}></div></div>
      ${s.err ? `<div class="err" role="alert">${esc(s.err)}</div>` : '<div class="ayuda">Los 9 dígitos, sin guiones.</div>'}
      <button type="button" class="btn-texto" data-act="ejemplo">Usar un RIF de ejemplo</button>
      <div class="acciones"><button type="button" class="btn" data-act="sig" ${s.num.length === 9 ? '' : 'disabled'}>Verificar empresa ${ico('der', 'width="18" height="18"')}</button></div>`;
    if (s.paso === 2) return `<h1 class="paso-h">¿Es esta empresa?</h1><p class="paso-p">Confirma que los datos corresponden a la empresa que buscas.</p>
      <div class="emp-confirma"><span class="emp-ic grande">${ico('edificio', 'width="28" height="28"')}</span><b>${esc(s.empresa.nombre)}</b><span class="sub num">${esc(s.empresa.rif)}</span><span class="sub">${esc(s.empresa.domicilio)}</span></div>
      <div class="acciones"><button type="button" class="btn" data-act="sig">Sí, es esta empresa</button><button type="button" class="btn linea" data-act="atras-paso">Corregir el RIF</button></div>`;
    if (s.paso === 3) return `<h1 class="paso-h">Tu rol en la empresa</h1><p class="paso-p">Elige cómo te relacionas con ella.</p>
      <div class="roles" role="radiogroup" aria-label="Tu rol">${ROLES.map(([r, d]) => `<button type="button" role="radio" aria-checked="${s.rol === r}" aria-pressed="${s.rol === r}" class="rol" data-act="rol" data-v="${esc(r)}"><span class="rol-pto"></span><span><b>${esc(r === 'Autorizado' ? 'Persona autorizada' : r)}</b><span class="sub">${esc(d)}</span></span></button>`).join('')}</div>
      <label class="campo" style="margin-top:14px"><span>Mensaje para la empresa (opcional)</span><textarea rows="3" maxlength="200" data-in="nota" placeholder="Ej.: Soy el contador y llevo sus declaraciones">${esc(s.nota)}</textarea></label>
      <div class="acciones"><button type="button" class="btn" data-act="sig">Continuar</button></div>`;
    return `<h1 class="paso-h">Revisa y envía</h1><p class="paso-p">Esto es lo que recibirá la empresa.</p>
      <div class="grupo emp-resumen"><div class="fila"><span class="k">Empresa</span><span class="v txt">${esc(s.empresa.nombre)}</span></div><div class="fila"><span class="k">RIF</span><span class="v num">${esc(s.empresa.rif)}</span></div>
        <div class="fila"><span class="k">Tu rol</span><span class="v">${esc(s.rol === 'Autorizado' ? 'Persona autorizada' : s.rol)}</span></div>${s.nota.trim() ? `<div class="fila"><span class="k">Mensaje</span><span class="v txt">${esc(s.nota.trim())}</span></div>` : ''}</div>
      <div class="aviso" style="margin:12px 0">La empresa debe aprobar tu solicitud. Mientras tanto aparecerá como «Pendiente».</div>
      <label class="casilla card"><input type="checkbox" data-in="ok" ${s.ok ? 'checked' : ''}><span>Confirmo que tengo relación con esta empresa y que los datos son correctos</span></label>
      <div class="acciones"><button type="button" class="btn" data-act="enviar" ${s.ok ? '' : 'disabled'}>Enviar solicitud</button></div>`;
  },
  entrada: {
    letra: (app, el) => { sv(app).letra = el.value; sv(app).err = ''; },
    num: (app, el) => { const s = sv(app); s.num = numLimpio(el.value); if (el.value !== s.num) el.value = s.num; s.err = ''; el.classList.remove('malo'); const b = msgSolo(); if (b) b.disabled = s.num.length !== 9; },
    nota: (app, el) => { sv(app).nota = el.value; },
    ok: (app, el) => { sv(app).ok = el.checked; const b = document.querySelector('[data-act="enviar"]'); if (b) b.disabled = !el.checked; },
  },
  act: {
    ejemplo: app => { const s = sv(app); s.letra = 'J'; s.num = '401234567'; s.err = ''; app.render(); },
    sig(app) {
      const s = sv(app);
      if (s.paso === 1) {
        const e = consultarRif(s.letra, s.num);
        if (!e) { s.err = 'No encontramos una empresa con ese RIF. Revisa los dígitos.'; return app.render(); }
        if (app.cuenta.obtener().empresas.some(x => x.rif.replace(/\D/g, '') === s.num)) { s.err = 'Ya estás vinculado a esta empresa o tienes una solicitud en curso.'; return app.render(); }
        s.empresa = { ...e, rif: F.formatearRif(`${s.letra}${s.num}`) };
      }
      s.paso = Math.min(4, s.paso + 1); app.render();
    },
    'atras-paso'(app) { const s = sv(app); s.paso = Math.max(1, s.paso - 1); app.render(); },
    rol(app, el) { sv(app).rol = el.dataset.v; app.render(); },
    enviar(app) { const s = sv(app); if (!s.ok) return; app.cuenta.vincularEmpresa(s.empresa.rif, s.rol, s.empresa.nombre); s.listo = true; app.render(); },
    'ver-sol'(app) { app.s.vinc = null; (app.s.emp ??= {}).seg = 'solicitudes'; app.ir('#/perfil/empresas'); },
  },
};
