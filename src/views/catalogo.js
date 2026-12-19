/* Catálogo móvil: bienes y servicios con su alícuota. No controla existencias: el stock físico lo sincroniza el core. */
import { priceFromForeign, rateOf } from '../lib/bcv.js';
import { MONEDAS_CAT, monedaDe, precioEtq } from '../lib/catalogo-moneda.js';
import { esc, ico, alic } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { norm } from '../lib/catalogo-import.js';
import { importar } from './catalogo-importar.js';
import { MIN_COMBO, MAX_COMBO, validarCombo, precioCombo } from '../lib/combos.js';
import { MONEDAS_CAT as MC } from '../lib/catalogo-moneda.js';

export default {
  tab: 'servicios',
  titulo: () => 'Catálogo',
  atras: () => '#/servicios',
  html(app) {
    const cs = app.store.catalogo, sel = app.s.catSec ?? 'todas', vista = app.s.catVista ?? 'productos';
    const lista = cs.filter(x => sel === 'todas' || (sel === 'sin' ? !x.seccion : norm(x.seccion) === norm(sel)));
    const pestanas = `<div class="chips" role="group" aria-label="Vista del catálogo" style="margin:0 0 12px"><button type="button" class="chip" data-act="cat-vista" data-v="productos" aria-pressed="${vista === 'productos'}">Productos <span class="num">${cs.length}</span></button><button type="button" class="chip" data-act="cat-vista" data-v="combos" aria-pressed="${vista === 'combos'}">Combos <span class="num">${app.store.combos.length}</span></button></div>`;
    if (vista === 'combos') return pestanas + combosHtml(app);
    return pestanas + `<div class="aviso"><b>Sin control de existencias.</b> El catálogo móvil no controla el inventario físico: el stock se administra y sincroniza desde el core. Aquí solo defines nombre, precio y alícuota.</div>
      <div class="aviso warn">Cambiar un precio o una alícuota aquí <b>no modifica</b> las facturas ya emitidas.</div>
      <div class="acciones dos" style="margin:8px 0 12px"><button type="button" class="btn" data-act="nuevo">${ico('plus')} Agregar</button><button type="button" class="btn linea" data-act="importar">${ico('subir')} Importar Excel</button></div>
      ${seccionesHtml(app, cs)}
      ${lista.length ? lista.map(x => `<button type="button" class="item-doc" data-act="editar" data-id="${x.id}"><span class="t">${esc(x.nombre)}</span><span class="m num">${esc(precioEtq(x))}</span><span class="s">${esc([x.seccion || 'Sin sección', x.codigo].filter(Boolean).join(' · '))}</span><span class="b"><span class="badge fac">${esc(alic(x.alicuota))}</span></span></button>`).join('')
        : `<div class="card vacio">${cs.length ? 'No hay productos en esta sección.' : 'Tu catálogo está vacío.'}</div>`}`;
  },
  act: {
    'cat-vista': (app, el) => { app.s.catVista = el.dataset.v; app.render(); },
    'combo-nuevo': app => hojaCombo(app, { nombre: '', seccion: '', codigo: '', componentes: [] }),
    'combo-editar': (app, el) => hojaCombo(app, JSON.parse(JSON.stringify(app.store.combos.find(x => x.id === el.dataset.id)))),
    importar: app => importar(app),
    'cat-sec': (app, el) => { app.s.catSec = el.dataset.s; app.render(); },
    'nueva-seccion': app => hojaSeccion(app, '', s => { app.s.catSec = s; app.render(); }),
    nuevo: app => formulario(app, { nombre: '', precio: '', alicuota: 'G', categoria: '', seccion: ['todas', 'sin'].includes(app.s.catSec) ? '' : (app.s.catSec ?? ''), codigo: '' }),
    editar: (app, el) => formulario(app, { ...app.store.catalogo.find(x => x.id === el.dataset.id) }),
  },
};

function formulario(app, x) {
  const f = { ...x, moneda: x.moneda ?? 'BS', error: '' };
  const enBs = () => (f.moneda === 'BS' ? f.precio : priceFromForeign(f.precio, f.moneda, rateOf(f.moneda)).precio);   // la sugerencia de alícuota se evalúa en bolívares
  const html = () => {
    const sug = F.sugerirAlicuota(f.nombre, enBs());
    return `<label class="campo"><span>Nombre</span><input type="text" data-f="cn" data-in="nombre" value="${esc(f.nombre)}"></label>
      <label class="campo"><span>Sección <small>(opcional; si no existe se crea)</small></span><input type="text" data-f="cs" data-in="seccion" maxlength="60" value="${esc(f.seccion ?? '')}" placeholder="Sin sección" autocomplete="off"></label>
      ${app.store.secciones.length ? `<div class="chips" role="group" aria-label="Secciones existentes" style="margin:-6px 0 12px">${app.store.secciones.map(s => `<button type="button" class="chip" data-act="sec" data-s="${esc(s)}" aria-pressed="${norm(f.seccion) === norm(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <label class="campo"><span>Código propio <small>(opcional, hasta 40)</small></span><input type="text" data-f="cc" data-in="codigo" maxlength="40" value="${esc(f.codigo ?? '')}" autocomplete="off"></label>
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
    entrada: { seccion: (a, el) => { f.seccion = el.value; }, codigo: (a, el) => { f.codigo = el.value; }, nombre: (a, el) => { f.nombre = el.value; a.refrescarHoja(); }, precio: (a, el) => { f.precio = el.value; a.refrescarHoja(); } },
    act: {
      moneda: (a, el) => { f.moneda = el.dataset.m; a.refrescarHoja(); },
      sec: (a, el) => { f.seccion = norm(f.seccion) === norm(el.dataset.s) ? '' : el.dataset.s; a.refrescarHoja(); },
      alic: (a, el) => { f.alicuota = el.dataset.a; a.refrescarHoja(); },
      usar: (a, el) => { f.alicuota = el.dataset.a; a.refrescarHoja(); },
      guardar: a => {
        if (!f.nombre.trim()) { f.error = 'Escribe el nombre.'; return a.refrescarHoja(); }
        if (String(f.precio).trim() && !(F.parseAmount(f.precio) > 0n)) { f.error = 'El precio debe ser mayor que 0 (o déjalo vacío).'; return a.refrescarHoja(); }
        const cat = F.sugerirAlicuota(f.nombre, enBs())?.categoria ?? f.categoria ?? '';
        a.store.guardarItem({ ...f, categoria: cat }); a.cerrarHoja(); a.render(); a.toast('Catálogo actualizado');
      },
      borrar: a => {
        const en = a.store.combosCon(f.id);
        if (en.length) { f.error = `No se puede eliminar: está en ${en.length === 1 ? 'el combo' : 'los combos'} «${en.map(x => x.nombre).join('», «')}». Quítalo ahí primero.`; return a.refrescarHoja(); }
        a.store.borrarItem(f.id); a.cerrarHoja(); a.render(); a.toast('Ítem eliminado');
      },
    },
  });
}

/* Chips de secciones: Todas · Sin sección · cada sección (con su cantidad) · + Nueva sección. */
function seccionesHtml(app, cs) {
  const sel = app.s.catSec ?? 'todas', secs = app.store.secciones, sin = cs.filter(x => !x.seccion).length;
  if (!secs.length && !sin) return '';
  const chip = (v, t, n) => `<button type="button" class="chip" data-act="cat-sec" data-s="${esc(v)}" aria-pressed="${sel === v}">${esc(t)} <span class="num">${n}</span></button>`;
  return `<div class="chips sec-chips" role="group" aria-label="Secciones" style="margin:0 0 12px">${chip('todas', 'Todas', cs.length)}${sin ? chip('sin', 'Sin sección', sin) : ''}${secs.map(s => chip(s, s, cs.filter(x => norm(x.seccion) === norm(s)).length)).join('')}<button type="button" class="chip" data-act="nueva-seccion">${ico('plus', 'width="14" height="14"')} Nueva</button></div>`;
}

/** Hoja para crear una sección nueva. */
function hojaSeccion(app, _actual, alElegir) {
  const f = { nueva: '', error: '' };
  app.hoja({
    titulo: 'Nueva sección',
    html: () => `<label class="campo"><span>Nombre de la sección</span><input type="text" data-f="sn" data-in="nueva" maxlength="60" value="${esc(f.nueva)}" placeholder="Ej.: Calzado" autocomplete="off"></label>
      ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : ''}
      <div class="acciones" style="margin-top:12px"><button type="button" class="btn" data-act="sec-crear">Crear sección</button></div>`,
    entrada: { nueva: (a, el) => { f.nueva = el.value; } },
    act: { 'sec-crear': a => {
      if (f.nueva.trim().length < 1) { f.error = 'Escribe el nombre de la sección.'; return a.refrescarHoja(); }
      const n = a.store.crearSeccion(f.nueva); a.cerrarHoja(); alElegir(n); a.toast('Sección lista');
    } },
  });
}

/* ---------- Combos: de ${MIN_COMBO} a ${MAX_COMBO} productos con su cantidad ---------- */
function combosHtml(app) {
  const cs = app.store.catalogo, ks = app.store.combos;
  return `<div class="aviso">Un <b>combo</b> junta de ${MIN_COMBO} a ${MAX_COMBO} productos del catálogo. Al agregarlo a una factura se crea una línea por producto, cada una con su alícuota.</div>
    <div class="acciones" style="margin:8px 0 12px"><button type="button" class="btn ${cs.length < MIN_COMBO ? 'off' : ''}" ${cs.length < MIN_COMBO ? 'disabled' : ''} data-act="combo-nuevo">${ico('plus')} Crear combo</button></div>
    ${cs.length < MIN_COMBO ? `<div class="card vacio">Necesitas al menos ${MIN_COMBO} productos en el catálogo para armar un combo.</div>` : ks.length ? ks.map(k => { const p = precioCombo(k, cs), mon = MC.find(m => m.code === p?.moneda); return `<button type="button" class="item-doc" data-act="combo-editar" data-id="${k.id}"><span class="t">${esc(k.nombre)}</span><span class="m num">${p ? esc(`${mon?.simbolo ?? ''} ${p.texto}`) : 'Sin precio'}</span><span class="s">${esc([k.seccion || 'Sin sección', k.codigo, `${k.componentes.length} productos`].filter(Boolean).join(' · '))}</span></button>`; }).join('') : '<div class="card vacio">Todavía no tienes combos.</div>'}`;
}

function hojaCombo(app, k) {
  const f = { ...k, error: '', buscar: '' };
  const cs = () => app.store.catalogo;
  const q = id => f.componentes.find(x => x.productoId === id);
  app.hoja({
    titulo: f.id ? 'Editar combo' : 'Nuevo combo',
    html: () => {
      const lista = cs().filter(p => !f.buscar.trim() || norm(p.nombre).includes(norm(f.buscar)));
      return `<label class="campo"><span>Nombre del combo</span><input type="text" data-f="kn" data-in="knombre" maxlength="80" value="${esc(f.nombre)}" autocomplete="off"></label>
        <label class="campo"><span>Sección <small>(opcional)</small></span><input type="text" data-f="ks" data-in="ksec" maxlength="60" value="${esc(f.seccion ?? '')}" autocomplete="off"></label>
        <label class="campo"><span>Código propio <small>(opcional)</small></span><input type="text" data-f="kc" data-in="kcod" maxlength="40" value="${esc(f.codigo ?? '')}" autocomplete="off"></label>
        <div class="sub">Productos del combo · <b class="num">${f.componentes.length}</b> de ${MIN_COMBO} a ${MAX_COMBO}</div>
        <label class="campo" style="margin-top:6px"><span>Buscar producto</span><input type="search" data-f="kb" data-in="kbuscar" value="${esc(f.buscar)}" placeholder="Nombre" autocomplete="off"></label>
        <div class="combo-lista">${lista.map(p => { const x = q(p.id); return `<div class="combo-fila" ${x ? 'data-on' : ''}><button type="button" class="combo-check" data-act="kpick" data-id="${p.id}" aria-pressed="${!!x}" aria-label="${x ? 'Quitar' : 'Agregar'} ${esc(p.nombre)}">${x ? ico('check') : ''}</button><span class="combo-nom">${esc(p.nombre)}<span class="sub">${esc(precioEtq(p))}</span></span>${x ? `<input class="combo-cant" type="text" inputmode="decimal" aria-label="Cantidad de ${esc(p.nombre)}" data-f="kq-${p.id}" data-in="kcant" data-id="${p.id}" value="${esc(x.cantidad)}">` : ''}</div>`; }).join('') || '<div class="vacio">Ningún producto coincide.</div>'}</div>
        ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : ''}
        <div class="acciones" style="margin-top:14px"><button type="button" class="btn" data-act="kguardar">Guardar combo</button>${f.id ? '<button type="button" class="btn peligro" data-act="kborrar">Eliminar combo</button>' : ''}</div>`;
    },
    entrada: {
      knombre: (a, el) => { f.nombre = el.value; }, ksec: (a, el) => { f.seccion = el.value; }, kcod: (a, el) => { f.codigo = el.value; },
      kbuscar: (a, el) => { f.buscar = el.value; a.refrescarHoja(); },
      kcant: (a, el) => { const x = q(el.dataset.id); if (x) x.cantidad = el.value; },
    },
    act: {
      kpick: (a, el) => { const i = f.componentes.findIndex(x => x.productoId === el.dataset.id); if (i >= 0) f.componentes.splice(i, 1); else if (f.componentes.length >= MAX_COMBO) f.error = `Un combo admite hasta ${MAX_COMBO} productos.`; else { f.componentes.push({ productoId: el.dataset.id, cantidad: '1' }); f.error = ''; } a.refrescarHoja(); },
      kguardar: a => {
        const mal = validarCombo(f, cs(), a.store.combos); if (mal) { f.error = mal; return a.refrescarHoja(); }
        a.store.guardarCombo(f); a.cerrarHoja(); a.render(); a.toast('Combo guardado');
      },
      kborrar: a => { a.store.borrarCombo(f.id); a.cerrarHoja(); a.render(); a.toast('Combo eliminado'); },
    },
  });
}
