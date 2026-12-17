/* Centro de notificaciones. */
import { esc, ico } from '../ui.js';

export default {
  tab: 'ninguna',
  titulo: () => 'Notificaciones',
  atras: () => '#/inicio',
  atrasPrevia: true,
  html(app) {
    const l = app.notificaciones.lista(), nuevas = l.filter(n => !n.leida).length;
    return `${nuevas ? `<button type="button" class="btn chico linea" data-act="todas" style="margin:-4px 0 14px">${ico('check')} Marcar todas como leídas</button>` : ''}
      ${l.length ? `<div class="grupo">${l.map(n => `<button type="button" class="cart-fila ${n.leida ? 'leida' : ''}" data-act="abrir" data-id="${esc(n.id)}" data-ir-a="${esc(n.ir)}">
        <span class="cart-ic ${n.tono === 'mal' ? 'prio-vencida' : n.tono === 'aviso' ? 'prio-alta' : 'prio-media'}">${ico(n.icono, 'width="22" height="22"')}</span>
        <span class="cart-t"><b>${esc(n.titulo)}</b><span class="sub">${esc(n.texto)}</span></span>${n.leida ? '' : '<span class="acceso-punto-fijo" aria-label="Sin leer"></span>'}</button>`).join('')}</div>`
        : '<div class="card vacio"><b>No tienes notificaciones.</b><br>Aquí te avisamos de pagos, despachos y documentos pendientes.</div>'}`;
  },
  act: {
    todas: app => { app.notificaciones.marcarTodas(); app.render(); },
    abrir: (app, el) => { app.notificaciones.marcar(el.dataset.id); app.ir(el.dataset.irA); },
  },
};
