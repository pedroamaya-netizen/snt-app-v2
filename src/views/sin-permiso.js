/* Pantalla que se muestra cuando el rol de facturación de quien entra no incluye el permiso que pide la pantalla (simulado, como la web). */
import { esc, ico } from '../ui.js';
import { mensajeSin } from '../lib/permisos.js';

export const sinPermiso = permiso => ({
  tab: 'servicios',
  titulo: () => 'Sin permiso',
  sinTitulo: true,
  atras: () => '#/inicio',
  html: () => `<div class="card vacio sin-permiso" role="alert"><span class="ic-grande">${ico('alertac', 'width="36" height="36"')}</span>
    <h1 class="pag" style="margin:8px 0 6px">No tienes permiso para esta pantalla</h1><p class="sub">${esc(mensajeSin(permiso))}</p>
    <button type="button" class="btn linea" data-ir="#/inicio" style="margin-top:14px">Volver al inicio</button></div>`,
});
