/* Catálogo móvil: bienes y servicios con su alícuota. No controla existencias: el stock físico lo sincroniza el core. */
import { priceFromForeign, rateOf } from '../lib/bcv.js';
import { MONEDAS_CAT, monedaDe, precioEtq } from '../lib/catalogo-moneda.js';
import { esc, ico, alic } from '../ui.js';
import * as F from '../lib/fiscal.js';

export default {
  tab: 'servicios',
  titulo: () => 'Catálogo',
  atras: () => '#/servicios',
  html(app) {
    const cs = app.store.catalogo;
    return `<div class="aviso"><b>Sin control de existencias.</b> El catálogo móvil no controla el inventario físico: el stock se administra y sincroniza desde el core. Aquí solo defines nombre, precio y alícuota.</div>
      <div class="aviso warn">Cambiar un precio o una alícuota aquí <b>no modifica</b> las facturas ya emitidas.</div>
      <button type="button" class="btn" data-act="nuevo" style="margin:8px 0 12px">${ico('plus')} Agregar al catálogo</button>
      ${cs.length ? cs.map(x => `<button type="button" class="item-doc" data-act="editar" data-id="${x.id}"><span class="t">${esc(x.nombre)}</span><span class="m num">${esc(precioEtq(x))}</span><span class="s">${esc(x.categoria || 'Sin categoría')}</span><span class="b"><span class="badge fac">${esc(alic(x.alicuota))}</span></span></button>`).join('')
        : '<div class="card vacio">Tu catálogo está vacío.</div>'}`;
  },
  act: {
    nuevo: app => formulario(app, { nombre: '', precio: '', alicuota: 'G', categoria: '' }),
    editar: (app, el) => formulario(app, { ...app.store.catalogo.find(x => x.id === el.dataset.id) }),
  },
};

function formulario(app, x) {
  const f = { ...x, moneda: x.moneda ?? 'BS', error: '' };
  const enBs = () => (f.moneda === 'BS' ? f.precio : priceFromForeign(f.precio, f.moneda, rateOf(f.moneda)).precio);   // la sugerencia de alícuota se evalúa en bolívares
  const html = () => {
    const sug = F.sugerirAlicuota(f.nombre, enBs());
    return `<label class="campo"><span>Nombre</span><input type="text" data-f="cn" data-in="nombre" value="${esc(f.nombre)}"></label>
      <div class="sub">Moneda del precio</div>
      <div class="chips" role="group" aria-label="Moneda del precio" style="margin:6px 0 12px">${MONEDAS_CAT.map(m => `<button type="button" class="chip" data-act="moneda" data-m="${m.code}" aria-pressed="${f.moneda === m.code}">${esc(m.nombre)}</button>`).join('')}</div>
      <label class="campo"><span>Precio sin IVA (${esc(monedaDe(f).simbolo)})</span><input type="text" inputmode="decimal" data-f="cp" data-in="precio" value="${esc(f.precio)}" placeholder="0,00"></label>
      ${sug ? `<div class="aviso ${sug.alicuota === f.alicuota ? 'ok' : 'warn'}"><b>Alícuota sugerida: ${esc(alic(sug.alicuota))}.</b> ${esc(sug.motivo)}${sug.alicuota === f.alicuota ? '' : `<div style="margin-top:8px"><button type="button" class="btn chico" data-act="usar" data-a="${sug.alicuota}">Usar ${esc(alic(sug.alicuota))}</button></div>`}</div>` : ''}
      <div class="sub">Alícuota</div>
      <div class="alic" role="group" aria-label="Alícuota">${F.ALICUOTAS.map(a => `<button type="button" data-act="alic" data-a="${a}" aria-pressed="${f.alicuota === a}">${esc(F.ETIQUETA_CORTA[a])}</button>`).join('')}</div>
      ${f.error ? `<div class="err">${esc(f.error)}</div>` : ''}
      <div class="acciones" style="margin-top:14px"><button type="button" class="btn" data-act="guardar">Guardar</button>
        ${f.id ? '<button type="button" class="btn peligro" data-act="borrar">Eliminar del catálogo</button>' : ''}</div>`;
  };
  app.hoja({
    titulo: f.id ? 'Editar ítem' : 'Nuevo ítem', html,
    entrada: { nombre: (a, el) => { f.nombre = el.value; a.refrescarHoja(); }, precio: (a, el) => { f.precio = el.value; a.refrescarHoja(); } },
    act: {
      moneda: (a, el) => { f.moneda = el.dataset.m; a.refrescarHoja(); },
      alic: (a, el) => { f.alicuota = el.dataset.a; a.refrescarHoja(); },
      usar: (a, el) => { f.alicuota = el.dataset.a; a.refrescarHoja(); },
      guardar: a => {
        if (!f.nombre.trim()) { f.error = 'Escribe el nombre.'; return a.refrescarHoja(); }
        if (!(F.parseAmount(f.precio) > 0n)) { f.error = 'Indica un precio mayor que 0.'; return a.refrescarHoja(); }
        const cat = F.sugerirAlicuota(f.nombre, enBs())?.categoria ?? f.categoria ?? '';
        a.store.guardarItem({ ...f, categoria: cat }); a.cerrarHoja(); a.render(); a.toast('Catálogo actualizado');
      },
      borrar: a => { a.store.borrarItem(f.id); a.cerrarHoja(); a.render(); a.toast('Ítem eliminado'); },
    },
  });
}
