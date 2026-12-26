/* Centro de notificaciones. */
import { esc, ico } from '../ui.js';

export default {
  tab: 'ninguna',
  titulo: () => 'Notificaciones',
  atras: () => '#/inicio',
  atrasPrevia: true,
  html(app) {
    const l = app.notificaciones.lista(), nuevas = l.filter(n => !n.leida).length;
    const push = `<label class="interruptor pref-fila" style="margin:0 0 10px"><span class="ic">${ico('campana')}</span><span class="pref-t"><b>Avisos emergentes (push)</b><span class="sub">Un aviso arriba de la pantalla cuando pasa algo. Demostración: los genera esta app.</span></span><input type="checkbox" data-f="pushon" data-in="pushon" ${app.push.activa() ? 'checked' : ''} role="switch"><i aria-hidden="true"></i></label>
      <button type="button" class="btn chico linea" data-act="simular-push" style="margin:0 0 14px">${ico('campana')} Simular una notificación push</button>`;
    return `${push}${nuevas ? `<button type="button" class="btn chico linea" data-act="todas" style="margin:-4px 0 14px">${ico('check')} Marcar todas como leídas</button>` : ''}
      ${l.length ? `<div class="grupo">${l.map(n => `<button type="button" class="cart-fila ${n.leida ? 'leida' : ''}" data-act="abrir" data-id="${esc(n.id)}" data-ir-a="${esc(n.ir)}">
        <span class="cart-ic ${n.tono === 'mal' ? 'prio-vencida' : n.tono === 'aviso' ? 'prio-alta' : 'prio-media'}">${ico(n.icono, 'width="22" height="22"')}</span>
        <span class="cart-t"><b>${esc(n.titulo)}</b><span class="sub">${esc(n.texto)}</span>${n.pantalla ? `<span class="notif-ir">Ir a la pantalla · ${n.pantalla} ${ico('der', 'width="14" height="14"')}</span>` : ''}</span>${n.leida ? '' : '<span class="acceso-punto-fijo" aria-label="Sin leer"></span>'}</button>`).join('')}</div>`
        : '<div class="card vacio"><b>No tienes notificaciones.</b><br>Aquí te avisamos de pagos, despachos y documentos pendientes.</div>'}`;
  },
  entrada: { pushon: (app, el) => { app.push.setActiva(el.checked); } },
  act: {
    'simular-push': app => {
      const i = (app.s.pushN = (app.s.pushN ?? -1) + 1) % 3, c = app.cartelera.obtener().porPagar[0], dp = app.despachos.resumen().pendientes;
      const m = [
        c ? { categoria: 'vencimientos', titulo: `${c.titulo} vence ${c.dias === 0 ? 'hoy' : c.dias === 1 ? 'mañana' : `en ${c.dias} días`}`, texto: 'Fecha referencial. Toca para ver la cartelera.', ir: '#/cartelera', icono: 'calendario', tono: 'aviso' } : { categoria: 'vencimientos', titulo: 'Estás al día', texto: 'No tienes obligaciones por pagar en los próximos 30 días.', ir: '#/cartelera', icono: 'check' },
        { categoria: 'despachos', titulo: dp ? `${dp} ${dp === 1 ? 'despacho por facturar' : 'despachos por facturar'}` : 'Despachos al día', texto: 'La factura debe indicar el número y la fecha del documento.', ir: '#/despachos', icono: 'camion' },
        { categoria: 'seguridad', titulo: 'Nuevo inicio de sesión en tu cuenta', texto: '¿Fuiste tú? Revisa tus dispositivos y sesiones.', ir: '#/perfil/sesiones', icono: 'escudo', tono: 'aviso' },
      ][i];
      if (!app.push.enviar(m)) app.toast('No se envió: el push está apagado o esa categoría está desactivada en tus preferencias.', true);
      app.render();
    },
    todas: app => { app.notificaciones.marcarTodas(); app.render(); },
    abrir: (app, el) => { app.notificaciones.marcar(el.dataset.id); app.ir(el.dataset.irA); },
  },
};
