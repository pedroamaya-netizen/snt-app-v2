/* Perfil del contribuyente: el tipo (Ordinario / Especial / Formal) gobierna en tiempo real el IGTF y la leyenda legal de los formales. */
import { esc, ico } from '../ui.js';
import * as F from '../lib/fiscal.js';

export default {
  tab: 'perfil',
  titulo: () => 'Perfil',
  html(app) {
    const p = app.store.perfil, t = p.tipo;
    return `<div class="card"><h2>Datos del emisor</h2>
        <label class="campo"><span>Razón social</span><input type="text" data-f="pn" data-in="nombre" value="${esc(p.nombre)}"></label>
        <label class="campo"><span>RIF</span><input type="text" data-f="pr" data-in="rif" value="${esc(p.rif)}"></label>
        ${F.rifValido(p.rif) ? '' : '<div class="err">RIF no válido (ej.: J-12345678-9).</div>'}
        <label class="campo"><span>Domicilio fiscal</span><input type="text" data-f="pd" data-in="domicilio" value="${esc(p.domicilio)}"></label></div>
      <div class="card"><h2>Tipo de contribuyente</h2>
        ${Object.entries(F.TIPOS).map(([k, v]) => `<button type="button" class="radio-card" data-act="tipo" data-v="${k}" aria-pressed="${t === k}"><b>${esc(v.nombre)}</b><span class="sub">${esc(v.detalle)}</span></button>`).join('')}
        <div class="aviso ${t === 'ESPECIAL' ? 'warn' : ''}">${t === 'ESPECIAL' ? '<b>IGTF activo:</b> las facturas con pago en divisas sumarán el 3 % sobre lo pagado en divisas.'
          : t === 'FORMAL' ? `<b>Sin IVA:</b> las facturas no aplican IVA y mostrarán «${esc(F.leyendaFormal())}».` : '<b>Sin IGTF:</b> no se suma el 3 % aunque cobres en divisas.'}
        El cambio aplica a las facturas que emitas desde ahora; las ya emitidas no cambian.</div></div>
      <div class="card"><h2>Parámetros fiscales</h2>
        <div class="fila"><span class="k">Unidad Tributaria (referencial)</span><span class="v num">Bs. ${F.fmt(F.CONFIG.UT_BS)}</span></div>
        <div class="fila"><span class="k">Tasa BCV USD (${esc(F.BCV_RATES_DATE.split('-').reverse().join('/'))})</span><span class="v num">${esc(F.formatRate(F.rateOf('USD')))}</span></div></div>
      <div class="card"><h2>Demostración</h2>
        <p class="sub" style="margin:0 0 10px">Los datos viven solo en este navegador. Reiniciar borra los documentos y la numeración vuelve a 00000001.</p>
        <div class="acciones"><button type="button" class="btn linea" data-act="reiniciar-datos">${ico('reiniciar')} Datos de ejemplo</button>
          <button type="button" class="btn peligro" data-act="reiniciar-vacio">Reiniciar vacío</button></div></div>
      <button type="button" class="btn linea" data-act="salir" style="margin-top:6px">Cerrar sesión</button>`;
  },
  entrada: {
    nombre: (app, el) => app.store.setPerfil({ nombre: el.value }),
    rif: (app, el) => app.store.setPerfil({ rif: el.value.toUpperCase() }),
    domicilio: (app, el) => app.store.setPerfil({ domicilio: el.value }),
  },
  act: {
    salir: app => app.cerrarSesion?.(),
    tipo: (app, el) => { app.store.setTipo(el.dataset.v); app.render(); app.toast(`Contribuyente ${F.TIPOS[el.dataset.v].nombre}`); },
    'reiniciar-datos': app => { app.reiniciarTodo({ conDatos: true }); app.toast('Datos de ejemplo restaurados'); app.render(); },
    'reiniciar-vacio': app => { app.reiniciarTodo({ conDatos: false }); app.toast('Demostración reiniciada: la numeración empieza en 00000001'); app.render(); },
  },
};
