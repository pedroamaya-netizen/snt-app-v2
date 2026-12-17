/* Nueva factura / proforma: cliente, ítems (con alícuota sugerida por UT), promociones y regalos, pago mixto Bs + divisas, resumen y emisión. */
import { esc, ico, bs, alic } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { CURRENCY_OPTIONS, rateBadge } from '../lib/bcv.js';

const DIVISAS = CURRENCY_OPTIONS.filter(o => o.code !== 'BS');
const estado = app => (app.s.fact ??= { draft: F.draftVacio(), tipoDoc: 'FACTURA', sig: 1, intento: false, abiertos: {} });
const nuevoItem = st => ({ ...F.itemVacio(st.sig++) });
const item = (st, k) => st.draft.items.find(i => i.key === Number(k));
const money = c => `Bs. ${F.fmtC(c)}`;

function sugerenciaHtml(it) {
  const s = F.sugerirAlicuota(it.descripcion, it.precio);
  if (!s) return '';
  const igual = s.alicuota === it.alicuota;
  return `<div class="aviso ${igual ? 'ok' : 'warn'}"><b>Alícuota sugerida: ${esc(alic(s.alicuota))}.</b> ${esc(s.motivo)}${igual ? ' Ya la tienes seleccionada.' : ''}
    ${igual ? '' : `<div style="margin-top:8px"><button type="button" class="btn chico" data-act="usar-sug" data-k="${it.key}" data-a="${s.alicuota}">Usar ${esc(alic(s.alicuota))}</button></div>`}</div>`;
}
function categoriasHtml(it) {
  const cs = F.buscarCategorias(it.descripcion, 4);
  if (!cs.length || F.sugerirAlicuota(it.descripcion, it.precio)) return '';
  return `<div class="sugerencias">${cs.map(c => `<button type="button" data-act="usar-cat" data-k="${it.key}" data-c="${esc(c.regla.categoria)}"><span>${esc(c.regla.categoria)}</span><small>${esc(alic(c.regla.alicuota))}</small></button>`).join('')}</div>`;
}
function itemHtml(it, i, c, formal) {
  const l = c.lines[i];
  const monto = l ? money(l.amountBs) : '';
  return `<div class="linea-item ${it.regalo ? 'regalo' : ''}">
    <div class="nro-linea">Ítem ${i + 1}</div>
    <button type="button" class="quitar" data-act="quitar" data-k="${it.key}" aria-label="Quitar ítem ${i + 1}">${ico('basura', 'width="18" height="18"')}</button>
    <label class="campo"><span>Descripción</span><input type="text" data-f="d${it.key}" data-in="desc" data-k="${it.key}" value="${esc(it.descripcion)}" placeholder="Ej.: Reloj, Resma de papel…" autocomplete="off"></label>
    ${categoriasHtml(it)}
    <div class="dos">
      <label class="campo"><span>Cantidad</span><input type="text" inputmode="decimal" data-f="q${it.key}" data-in="cant" data-k="${it.key}" value="${esc(it.cantidad)}"></label>
      <label class="campo"><span>Precio unitario sin IVA (Bs.)</span><input type="text" inputmode="decimal" data-f="p${it.key}" data-in="precio" data-k="${it.key}" value="${esc(it.precio)}" placeholder="0,00"></label>
    </div>
    ${sugerenciaHtml(it)}
    <div class="sub" style="margin-top:6px">Alícuota${formal ? ' (un contribuyente formal no aplica IVA)' : ''}</div>
    <div class="alic" role="group" aria-label="Alícuota del ítem ${i + 1}">${F.ALICUOTAS.map(a => `<button type="button" data-act="alic" data-k="${it.key}" data-a="${a}" aria-pressed="${it.alicuota === a}">${esc(F.ETIQUETA_CORTA[a])}</button>`).join('')}</div>
    <label class="interruptor"><span>${ico('regalo', 'width="16" height="16" style="vertical-align:-3px"')} Promoción / Regalo (se entrega sin costo)</span><input type="checkbox" data-in="regalo" data-k="${it.key}" ${it.regalo ? 'checked' : ''}></label>
    ${monto ? `<div class="fila"><span class="k">Monto de la línea</span><span class="v num">${monto}</span></div>` : ''}
    ${it.regalo ? `<div class="promo-linea"><span>Promoción / Regalo: ${esc(it.descripcion || 'bien')}</span><span class="num">− ${money(F.promoTope(it, c.tipo))}</span></div>` : ''}
  </div>`;
}

function resumenHtml(c, st, tipo) {
  const filas = c.groups.map(g => `<div class="fila"><span class="k">Base ${esc(alic(g.aliquot))}</span><span class="v num">${money(g.base)}</span></div>`
    + (g.vat > 0n ? `<div class="fila"><span class="k">IVA ${g.aliquot === 'A' ? '16 %' : esc(alic(g.aliquot))}</span><span class="v num">${money(g.vat)}</span></div>` : '')
    + (g.additional > 0n ? `<div class="fila"><span class="k">IVA 15 % adicional</span><span class="v num">${money(g.additional)}</span></div>` : '')).join('');
  const promos = c.promos.map(p => `<div class="fila"><span class="k">${esc(p.descripcion)}</span><span class="v num neg">− ${money(p.montoC)}</span></div>`).join('');
  const ref = c.referencia;
  const div = c.divisaC > 0n ? `<div class="fila"><span class="k">Pagas en Bs.</span><span class="v num">${money(c.bsPagar)}</span></div>
      <div class="fila"><span class="k">Pagas en ${esc(c.divisa)} (${F.fmtC(c.divisaC)} ${esc(c.divisa)})</span><span class="v num">${money(c.divisaBs)}</span></div>` : '';
  return `<div class="card"><h2>Resumen</h2>
    ${c.lines.length ? filas : '<div class="vacio">Agrega ítems para ver los totales.</div>'}
    ${c.lines.length ? `<div class="fila"><span class="k">IVA total</span><span class="v num">${money(c.iva)}</span></div>` : ''}
    ${promos}
    ${promos ? `<div class="fila"><span class="k">Total neto</span><span class="v num">${money(c.neto)}</span></div>` : ''}
    ${div}
    ${c.igtf > 0n ? `<div class="fila"><span class="k">IGTF 3 % (sobre divisas)</span><span class="v num">${money(c.igtf)}</span></div>` : ''}
    <div class="fila total"><span class="k">Total a pagar</span><span class="v num">${money(c.totalPagar)}</span></div>
    ${c.lines.length ? `<div class="aviso">Equivalente informativo en ${esc(ref.codigo)}: <b class="num">${F.fmtC(ref.totalDivisa)} ${esc(ref.codigo)}</b>. ${esc(rateBadge(ref.codigo, F.rateOf(ref.codigo)))} (${esc(F.BCV_RATES_DATE.split('-').reverse().join('/'))}). El documento y sus montos quedan en bolívares y no cambian con la tasa.</div>` : ''}
    ${tipo === 'FORMAL' ? `<div class="leyenda formal">${esc(F.leyendaFormal())}</div>` : ''}
    <div class="leyenda">${esc(F.leyendaNorma())}</div>
  </div>`;
}

function pagoHtml(st, c, tipo) {
  const p = st.draft.pago;
  return `<div class="card"><h2>Forma de pago</h2>
    <p class="sub" style="margin:0 0 8px">Pago mixto: lo que pagues en divisas se convierte a bolívares a la tasa BCV y el resto se paga en Bs.</p>
    <div class="tres"><label class="campo"><span>Divisa</span><select data-f="div" data-in="divisa">${DIVISAS.map(o => `<option value="${o.code}" ${p.divisa === o.code ? 'selected' : ''}>${o.code}</option>`).join('')}</select></label>
      <label class="campo"><span>Monto pagado en divisas</span><input type="text" inputmode="decimal" data-f="pagodiv" data-in="pagomonto" value="${esc(p.monto)}" placeholder="0,00"></label></div>
    <div class="ayuda">${esc(rateBadge(p.divisa, F.rateOf(p.divisa)))}</div>
    ${tipo === 'ESPECIAL'
      ? '<div class="aviso warn"><b>Contribuyente Especial:</b> se suma el IGTF (3 %) solo sobre la parte pagada en divisas.</div>'
      : `<div class="aviso">Como contribuyente ${esc(F.TIPOS[tipo].nombre.toLowerCase())} no percibes el IGTF: lo pagado en divisas se registra sin sumar el 3 %.</div>`}
  </div>`;
}

export default {
  tab: 'facturar',
  titulo: app => (estado(app).tipoDoc === 'PROFORMA' ? 'Nueva proforma' : 'Nueva factura'),
  html(app) {
    const st = estado(app), tipo = app.store.perfil.tipo, d = st.draft, c = F.calcular(d, { tipo });
    return `
    <div class="segmento" role="group" aria-label="Tipo de documento" style="margin-bottom:12px">
      <button type="button" data-act="tipodoc" data-v="FACTURA" aria-pressed="${st.tipoDoc === 'FACTURA'}">Factura</button>
      <button type="button" data-act="tipodoc" data-v="PROFORMA" aria-pressed="${st.tipoDoc === 'PROFORMA'}">Proforma</button></div>
    ${st.tipoDoc === 'PROFORMA' ? '<div class="aviso">La proforma no tiene numeración fiscal ni número de control: no se declara. Puedes convertirla en factura cuando el cliente confirme.</div>' : ''}
    ${tipo === 'FORMAL' ? `<div class="aviso warn"><b>Contribuyente Formal:</b> esta factura no aplica IVA y lleva la leyenda «${esc(F.leyendaFormal())}».</div>` : ''}
    <div class="card"><h2>Cliente</h2>
      <label class="campo"><span>RIF o cédula</span><input type="text" data-f="rif" data-in="rif" value="${esc(d.receptor.rif)}" placeholder="J-12345678-9" autocomplete="off" ${st.intento && !F.rifValido(d.receptor.rif) ? 'class="malo"' : ''}></label>
      <label class="campo"><span>Nombre o razón social</span><input type="text" data-f="nom" data-in="nombre" value="${esc(d.receptor.nombre)}" autocomplete="off"></label>
      <div class="segmento" role="group" aria-label="Condición del cliente">
        <button type="button" data-act="contrib" data-v="1" aria-pressed="${d.receptor.contribuyente !== false}">Contribuyente</button>
        <button type="button" data-act="contrib" data-v="0" aria-pressed="${d.receptor.contribuyente === false}">No contribuyente</button></div>
      <div class="ayuda">Define en qué pestaña del Libro de Ventas aparece.</div>
    </div>
    <div class="sec">Ítems</div>
    ${d.items.map((it, i) => itemHtml(it, i, c, tipo === 'FORMAL')).join('') || '<div class="card vacio">Aún no hay ítems.</div>'}
    <div class="acciones dos" style="margin-bottom:12px">
      <button type="button" class="btn sec2" data-act="agregar">${ico('plus')} Ítem nuevo</button>
      <button type="button" class="btn sec2" data-act="catalogo">${ico('catalogo')} Del catálogo</button></div>
    <div class="card"><h2>Promociones <button type="button" class="btn chico sec2" data-act="promo">${ico('plus')} Agregar</button></h2>
      <p class="sub" style="margin:0">Un regalo se factura como un bien a su precio con su IVA normal; una línea negativa rebaja el total a pagar sin reducir el IVA.</p>
      ${d.promociones.map((p, i) => `<div class="promo-linea"><span>${esc(p.descripcion)}</span><span class="num">− Bs. ${esc(p.monto)} <button type="button" class="btn chico linea" data-act="quitar-promo" data-i="${i}" aria-label="Quitar promoción" style="min-height:28px;padding:0 8px">${ico('cerrar', 'width="12" height="12"')}</button></span></div>`).join('')}
    </div>
    ${pagoHtml(st, c, tipo)}
    ${resumenHtml(c, st, tipo)}
    ${st.intento && c.errores.length ? `<div class="aviso mal"><b>Revisa antes de continuar:</b><ul>${c.errores.slice(0, 5).map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
    <div class="cta"><button type="button" class="btn" data-act="emitir">${st.tipoDoc === 'PROFORMA' ? 'Guardar proforma' : 'Emitir factura'} · ${money(c.totalPagar)}</button></div>`;
  },
  entrada: {
    rif: (app, el) => { estado(app).draft.receptor.rif = el.value; },
    nombre: (app, el) => { estado(app).draft.receptor.nombre = el.value; },
    desc: (app, el) => { item(estado(app), el.dataset.k).descripcion = el.value; app.render(); },
    cant: (app, el) => { item(estado(app), el.dataset.k).cantidad = el.value; app.render(); },
    precio: (app, el) => { item(estado(app), el.dataset.k).precio = el.value; app.render(); },
    regalo: (app, el) => { item(estado(app), el.dataset.k).regalo = el.checked; app.render(); },
    divisa: (app, el) => { const st = estado(app); st.draft.pago.divisa = el.value; st.draft.referencia = el.value; app.render(); },
    pagomonto: (app, el) => { estado(app).draft.pago.monto = el.value; app.render(); },
  },
  act: {
    tipodoc: (app, el) => { estado(app).tipoDoc = el.dataset.v; app.render(); },
    contrib: (app, el) => { estado(app).draft.receptor.contribuyente = el.dataset.v === '1'; app.render(); },
    agregar: app => { const st = estado(app); st.draft.items.push(nuevoItem(st)); app.render(); },
    quitar: (app, el) => { const st = estado(app), k = Number(el.dataset.k); st.draft.items = st.draft.items.filter(i => i.key !== k); st.draft.promociones = st.draft.promociones.filter(p => p.itemKey !== k); app.render(); },
    alic: (app, el) => { item(estado(app), el.dataset.k).alicuota = el.dataset.a; app.render(); },
    'usar-sug': (app, el) => { item(estado(app), el.dataset.k).alicuota = el.dataset.a; app.render(); },
    'usar-cat': (app, el) => {
      const it = item(estado(app), el.dataset.k), r = F.REGLAS.find(x => x.categoria === el.dataset.c);
      it.alicuota = F.alicuotaDeCategoria(r, it.precio).alicuota;
      if (!it.descripcion.trim()) it.descripcion = r.categoria;
      app.render();
    },
    catalogo: app => {
      app.hoja({
        titulo: 'Elegir del catálogo',
        html: () => app.store.catalogo.length
          ? app.store.catalogo.map(x => `<button type="button" class="menu-fila" data-act="cat-add" data-id="${x.id}"><span class="ic">${ico('catalogo')}</span><span style="flex:1"><b>${esc(x.nombre)}</b><span class="sub">Bs. ${esc(x.precio)} · ${esc(alic(x.alicuota))}</span></span></button>`).join('')
          : '<div class="vacio">Tu catálogo está vacío. Agrégalo desde Más → Catálogo.</div>',
        act: {
          'cat-add': (a, el) => {
            const x = a.store.catalogo.find(c => c.id === el.dataset.id), st = estado(a);
            st.draft.items.push({ ...nuevoItem(st), descripcion: x.nombre, precio: x.precio, alicuota: x.alicuota });
            a.cerrarHoja(); a.render(); a.toast('Ítem agregado');
          },
        },
      });
    },
    promo: app => {
      const st = estado(app);
      if (!st.draft.items.length) return app.toast('Primero agrega el bien sobre el que va la promoción.', true);
      const f = { itemKey: st.draft.items[0].key, descripcion: '', monto: '', error: '' };
      const tipo = app.store.perfil.tipo;
      const html = () => {
        const it = st.draft.items.find(i => i.key === Number(f.itemKey)), tope = it ? F.promoTope(it, tipo) : 0n;
        return `<label class="campo"><span>Bien al que aplica</span><select data-f="pi" data-in="pitem">${st.draft.items.map((i, n) => `<option value="${i.key}" ${i.key === Number(f.itemKey) ? 'selected' : ''}>${n + 1}. ${esc(i.descripcion || 'Sin descripción')}</option>`).join('')}</select></label>
          <label class="campo"><span>Descripción de la promoción</span><input type="text" data-f="pd" data-in="pdesc" value="${esc(f.descripcion)}" placeholder="Ej.: Descuento de lanzamiento"></label>
          <label class="campo"><span>Monto que rebaja (Bs.)</span><input type="text" inputmode="decimal" data-f="pm" data-in="pmonto" value="${esc(f.monto)}" placeholder="0,00"></label>
          <div class="ayuda">Máximo: ${money(tope)} (el bien con su IVA). La promoción baja el total a pagar; el IVA del bien no se reduce.</div>
          ${f.error ? `<div class="err">${esc(f.error)}</div>` : ''}
          <div style="margin-top:12px"><button type="button" class="btn" data-act="promo-ok">Agregar promoción</button></div>`;
      };
      app.hoja({
        titulo: 'Agregar promoción', html,
        entrada: {
          pitem: (a, el) => { f.itemKey = el.value; f.error = ''; a.refrescarHoja(); },
          pdesc: (a, el) => { f.descripcion = el.value; },
          pmonto: (a, el) => { f.monto = el.value; },
        },
        act: {
          'promo-ok': a => {
            const e = F.promoError(f, st.draft.items, tipo);
            if (e) { f.error = e; return a.refrescarHoja(); }
            st.draft.promociones.push({ itemKey: Number(f.itemKey), descripcion: f.descripcion.trim(), monto: f.monto.trim() });
            a.cerrarHoja(); a.render();
          },
        },
      });
    },
    'quitar-promo': (app, el) => { estado(app).draft.promociones.splice(Number(el.dataset.i), 1); app.render(); },
    emitir: app => {
      const st = estado(app), tipo = app.store.perfil.tipo, c = F.calcular(st.draft, { tipo });
      st.intento = true;
      if (c.errores.length) { app.render(); return app.toast(c.errores[0], true); }
      try {
        const doc = st.tipoDoc === 'PROFORMA' ? app.store.guardarProforma(st.draft) : app.store.emitirFactura(st.draft);
        app.s.fact = null;
        app.toast(`${st.tipoDoc === 'PROFORMA' ? 'Proforma' : 'Factura'} ${doc.numero} registrada`);
        app.ir(`#/doc/${doc.id}`);
      } catch (e) { app.toast(e.message, true); }
    },
  },
  montar(app) {
    const st = estado(app);
    if (!st.draft.items.length) { st.draft.items.push(nuevoItem(st)); app.render(); }
  },
};
