/* Nuevo despacho: orden de entrega o guía de despacho en 5 pasos con barra de progreso.
 *   1 Documento y motivo (tipo, factura opcional, motivo)   2 Destinatario (emisor y receptor)   3 Vehículo y conductor
 *   4 Ítems a trasladar (peso, precios según el motivo)       5 Revisión y firma (PIN de demostración o firma desde la app)
 * La validación y el armado del cuerpo viven en lib/despachos-form.js (mismos mensajes del core). Aquí solo hay pantalla:
 * al escribir se actualizan los avisos y la barra inferior SIN repintar el formulario (no se pierde el teclado); lo estructural
 * (cambiar de paso, elegir factura, agregar una línea…) sí repinta. */
import { esc, ico, fechaCorta, hora } from '../ui.js';
import { confirmarConRostro } from './rostro.js';
import { escanearCampo } from './escaner.js';
import { partirRif } from '../lib/directorio.js';
import { DPC_TIPOS_VEHICULO, DPC_AYUDA_OTRO, dpcPesoRequerido, dpcCaracasIso, dpcLicencia } from '../lib/despacho-core.js';
import * as FM from '../lib/despachos-form.js';
import { TIPOS, MOTIVOS, qty, monto, pesoTxt, documentoHtml, norm, ligarBarra } from './despachos-comun.js';
import { bloqueoCertificado } from './certificado.js';

const LISTA = new Intl.ListFormat('es', { style: 'long', type: 'conjunction' });
const slotErr = k => `<div class="err" data-err="${k}" aria-live="polite" hidden></div>`;
const opts = (arr, sel) => arr.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const UNIDADES = Object.entries(FM.UNIDAD_ETQ).map(([k, t]) => [k, `${k} · ${t}`]);

/* ---------- estado ---------- */
function elegirFactura(app, st, id) {
  const f = app.despachos.factura(id);
  if (!f || f.estado === 'ANULADO') return false;
  st.facturaId = id; st.busq = ''; st.entregas = {}; st.tocado = {}; st.intento = {};
  if (!st.direccion.trim()) st.direccion = (app.despachos.consultar(f.receptor.rif)?.domicilio ?? '').slice(0, 250);
  return true;
}
function estado(app) {
  if (!app.s.dpn) {
    const ini = app.s.dpnInicio; app.s.dpnInicio = null;
    app.s.dpn = FM.estadoInicial({ domicilio: app.store.perfil.domicilio ?? '' });
    if (ini?.facturaId) elegirFactura(app, app.s.dpn, ini.facturaId);
  }
  return app.s.dpn;
}
function calc(app, st) {
  const fac = st.facturaId ? app.despachos.factura(st.facturaId) : null;
  const factura = fac && fac.estado !== 'ANULADO' ? fac : null;
  const info = factura ? app.despachos.pendientes(factura.id) : null;
  const pend = info ? new Map(info.lineas.map(l => [l.linea, { facturado: l.facturado, entregado: l.entregado, pendiente: l.pendiente }])) : null;
  const p = app.store.perfil;
  const v = FM.validar(st, { factura, pend, emisor: { rif: p.rif, nombre: p.nombre, domicilio: p.domicilio }, ahoraIso: dpcCaracasIso(app.hoy()) });
  return { factura, pend, v, p };
}
const filaDe = (st, key) => (key[0] === 'l' ? st.entregas[key.slice(1)] : st.libres[Number(key.slice(1))]) ?? FM.filaVacia();

/* ---------- piezas de formulario ---------- */
function campo({ et, f, ent, v, ek, modo, max, ph, tipo = 'text', opc, ayuda, extra = '', auto = 'off' }) {
  return `<label class="campo"><span>${et}${opc ? ' <em class="dp-opc">opcional</em>' : ''}</span><input type="${tipo}" data-f="${f}" data-in="${ent}" ${ek ? `data-ek="${ek}"` : ''} value="${esc(v)}"
    ${modo ? `inputmode="${modo}"` : ''} ${max ? `maxlength="${max}"` : ''} ${ph ? `placeholder="${esc(ph)}"` : ''} autocomplete="${auto}" ${extra}></label>${ek ? slotErr(ek) : ''}${ayuda ? `<div class="ayuda">${ayuda}</div>` : ''}`;
}
const dato = (k, v) => `<div class="dp-dato"><span>${k}</span><b>${esc(v || '—')}</b></div>`;
const grupo = (titulo, sub, cuerpo) => `<section class="dp-grupo"><h2 class="dp-h">${titulo}</h2>${sub ? `<p class="sub dp-sub">${sub}</p>` : ''}${cuerpo}</section>`;

/* ---------- paso 1: documento y motivo ---------- */
const AYUDA_MOTIVO = {
  VENTA: 'Una venta se factura después: desde el documento emitido tendrás el botón «Facturar». El precio es obligatorio.',
  TRASLADO_ALMACENES: 'Un traslado entre almacenes no lleva precios ni hace falta destinatario.',
  OTRO: DPC_AYUDA_OTRO,
};
function resultadosFactura(app, st) {
  const q = norm(st.busq), todas = app.despachos.facturasDisponibles();
  if (!todas.length) return '<p class="ayuda">Aún no has emitido facturas.</p>';
  const lista = q ? todas.filter(f => norm([f.numero, f.numeroControl ?? '', f.receptor.nombre, fechaCorta(f.fechaEmision), String(f.fechaEmision).slice(0, 10)].join(' ')).includes(q)).slice(0, 6) : todas.slice(0, 3);
  if (!lista.length) return '<p class="ayuda">Ninguna factura coincide.</p>';
  return `${q ? '' : '<p class="dp-mini-et">Facturas recientes</p>'}<div class="dp-lista" role="listbox" aria-label="Facturas encontradas">${lista.map(f => {
    const info = app.despachos.pendientes(f.id), pend = info ? info.lineas.reduce((s, l) => s + l.pendiente, 0) : 0;
    return `<button type="button" class="dp-res" role="option" data-act="elegir-fac" data-id="${esc(f.id)}"><span class="dp-res-t"><b>Nº <span class="nro">${esc(f.numero)}</span> · ${esc(f.receptor.nombre)}</b>
      <span class="sub">Control ${esc(f.numeroControl ?? '—')} · ${fechaCorta(f.fechaEmision)} · ${pend > 0 ? `Pendiente por despachar: ${qty(pend)}` : 'Todo despachado'}</span></span>${ico('der', 'width="18" height="18"')}</button>`;
  }).join('')}</div>`;
}
function paso0(app, st, c) {
  const { factura, v } = c;
  const tipo = `<div class="segmento dp-seg" role="group" aria-label="Tipo de documento">${['GUIA_DESPACHO', 'ORDEN_ENTREGA'].map(k => `<button type="button" data-act="tipo-doc" data-v="${k}" aria-pressed="${st.tipo === k}">${TIPOS[k].label}</button>`).join('')}</div>
    <p class="sub dp-sub">Los dos piden los mismos datos: el tipo solo cambia el nombre y la numeración.</p>`;
  let fac;
  if (factura) {
    fac = `<div class="dp-fac-sel"><div class="dp-fac-i"><b>Factura Nº <span class="nro">${esc(factura.numero)}</span></b><span class="sub">${esc(factura.receptor.nombre)}</span><span class="sub">Control ${esc(factura.numeroControl ?? '—')} · ${fechaCorta(factura.fechaEmision)}</span></div>
        <button type="button" class="btn linea dp-mini" data-act="quitar-fac">Quitar</button></div>
      <p class="sub dp-sub">El destinatario es el cliente de la factura. Los precios se copian de la factura, sin IVA. El motivo es siempre «Venta».</p>
      ${v.sinPendiente ? '<div class="aviso mal">Ya se despachó todo lo facturado: no queda nada pendiente en esta factura.</div>' : ''}`;
  } else if (st.facturaId) {
    fac = `<div class="aviso mal">La factura elegida ya no está vigente (fue anulada con una nota de crédito).</div><button type="button" class="btn linea dp-mini" data-act="quitar-fac">Quitar factura</button>`;
  } else {
    fac = `<label class="campo"><span>Buscar factura</span><input type="search" data-f="busq" data-in="busq" value="${esc(st.busq)}" placeholder="Número, control, cliente o fecha" autocomplete="off"></label>
      <div data-slot="resultados">${resultadosFactura(app, st)}</div>`;
  }
  const motivo = factura ? '' : grupo('Motivo del traslado', '', `<div class="chips dp-chips" role="group" aria-label="Motivo del traslado">${Object.entries(MOTIVOS).map(([k, t]) => `<button type="button" class="chip" data-act="motivo" data-v="${k}" aria-pressed="${st.motivo === k}">${esc(t)}</button>`).join('')}</div>
    <p class="sub dp-sub">${esc(AYUDA_MOTIVO[st.motivo] ?? 'Un traslado sin venta no se factura. Los precios son opcionales.')}</p>
    ${st.motivo === 'OTRO' ? `<label class="campo"><span>Describe el motivo</span><textarea data-f="mdet" data-in="motivoDetalle" data-ek="motivo" maxlength="250" rows="3">${esc(st.motivoDetalle)}</textarea></label>${slotErr('motivo')}` : ''}`);
  return `${grupo('Tipo de documento', '', tipo)}
    ${grupo('Factura <em class="dp-opc">opcional</em>', 'Si la mercancía ya tiene factura, búscala: la app controla lo pendiente de cada línea. Sin factura, sáltate este paso.', fac + slotErr('factura'))}
    ${motivo}`;
}

/* ---------- paso 2: destinatario ---------- */
function filaRif({ tipos, tipo, num, ent, entTipo, ek, f, et, max, qr }) {
  return `<div class="dp-rif ${qr ? 'con-qr' : ''}"><label class="campo"><span>Tipo</span><select data-f="${f}t" data-in="${entTipo}" aria-label="Tipo de documento de ${esc(et)}">${opts(tipos.map(t => [t, t]), tipo)}</select></label>
    <label class="campo"><span>${esc(et)}</span><input type="text" inputmode="numeric" data-f="${f}n" data-in="${ent}" data-ek="${ek}" value="${esc(num)}" maxlength="${max}" autocomplete="off" placeholder="Solo números"></label>${qr ? `<button type="button" class="btn-qr" data-act="${qr}" aria-label="Escanear el código QR: ${esc(et)}">${ico('escanear', 'width="22" height="22"')}</button>` : ''}</div>${slotErr(ek)}`;
}
const consultaHtml = (r, lbl) => (r?.cargando ? '<div class="dp-consulta buscando" role="status"><span class="spin" aria-hidden="true"></span>Consultando…</div>' : r ? `<div class="dp-consulta ${r.ok ? 'ok' : 'no'}" role="status">${esc(r.msg)}</div>` : '');
function paso1(app, st, c) {
  const { factura, p } = c, conFac = !!factura;
  const emisor = grupo('Emisor', 'Quien despacha la mercancía.', `${dato('Nombre o razón social', conFac ? factura.emisor.nombre : p.nombre)}${dato('RIF', conFac ? factura.emisor.rif : p.rif)}
    ${conFac ? dato('Domicilio fiscal', factura.emisor.domicilio) : campo({ et: 'Domicilio fiscal', f: 'dom', ent: 'domicilio', v: st.domicilio, ek: 'domicilio', max: 250, ayuda: 'Sale de tu perfil; puedes corregirlo para este documento.' })}`);
  const receptor = grupo('Receptor', 'A quién y adónde va la mercancía.', `${conFac ? `${dato('Nombre o razón social', factura.receptor.nombre)}${dato('RIF', factura.receptor.rif)}`
    : `${filaRif({ tipos: FM.TIPOS_DOC, tipo: st.destTipo, num: st.destNum, ent: 'destNum', entTipo: 'destTipo', ek: 'rif', f: 'dest', et: 'RIF o cédula del destinatario', max: 10, qr: 'qr-dest' })}
      <button type="button" class="btn linea dp-consultar" data-act="consultar-dest" disabled>Consultar</button><div data-slot="consulta-dest">${consultaHtml(st.consulta.dest)}</div>
      ${campo({ et: 'Nombre o razón social', f: 'dnom', ent: 'destNombre', v: st.destNombre, ek: 'nombre', max: 150, opc: st.motivo === 'TRASLADO_ALMACENES', ayuda: st.motivo === 'TRASLADO_ALMACENES' ? 'Si lo dejas vacío, eres tú mismo (traslado entre tus almacenes).' : '' })}`}
    <label class="campo"><span>Dirección de destino</span><textarea data-f="ddir" data-in="direccion" data-ek="direccion" maxlength="250" rows="3" autocomplete="off">${esc(st.direccion)}</textarea></label>${slotErr('direccion')}<div class="ayuda" data-slot="cdir"></div>`);
  return `${emisor}${receptor}`;
}

/* ---------- paso 3: vehículo y conductor ---------- */
function paso2(app, st) {
  const v = st.veh, cd = st.cond;
  const veh = grupo('Vehículo', 'El vehículo que traslada la mercancía.', `<label class="campo"><span>Tipo de vehículo</span><select data-f="vt" data-in="vTipo" data-ek="tipoVehiculo">
      <option value="">Elige el tipo…</option>${opts(DPC_TIPOS_VEHICULO.map(t => [t.valor, t.etiqueta]), v.tipoVehiculo)}</select></label>${slotErr('tipoVehiculo')}
    <div class="dp-licencia" data-slot="licencia"></div>
    ${campo({ et: 'Marca', f: 'vma', ent: 'vMarca', v: v.marca, max: 60, opc: true })}${campo({ et: 'Modelo', f: 'vmo', ent: 'vModelo', v: v.modelo, max: 60, opc: true })}
    ${campo({ et: 'Placa', f: 'vpl', ent: 'vPlaca', v: v.placa, ek: 'placa', max: 15, ph: 'Ej.: A12BC3D', extra: 'autocapitalize="characters" spellcheck="false"' })}
    ${campo({ et: 'Número de transporte', f: 'vnt', ent: 'vTransp', v: v.numeroTransporte, max: 30, opc: true })}`);
  const cond = grupo('Conductor', 'Quien conduce el vehículo.', `${filaRif({ tipos: FM.TIPOS_CED, tipo: cd.tipo, num: cd.num, ent: 'cNum', entTipo: 'cTipo', ek: 'conductorCedula', f: 'cond', et: 'Cédula del conductor', max: 9, qr: 'qr-cond' })}
    <button type="button" class="btn linea dp-consultar" data-act="consultar-cond" disabled>Consultar</button><div data-slot="consulta-cond">${consultaHtml(st.consulta.cond)}</div>
    ${campo({ et: 'Nombre del conductor', f: 'cnom', ent: 'cNombre', v: cd.nombre, ek: 'conductorNombre', max: 150 })}
    ${campo({ et: 'Nro. de contacto', f: 'cco', ent: 'cContacto', v: cd.contacto, ek: 'contacto', modo: 'numeric', max: 15, opc: true, tipo: 'tel' })}`);
  return `${veh}${cond}`;
}

/* ---------- paso 4: ítems ---------- */
const hintPeso = f => (dpcPesoRequerido(f.unidad) ? `Peso obligatorio: ${f.unidad} no es de medida. ` : 'Peso opcional. ') + (f.pesoManual ? 'Total medido: no se recalcula.' : 'Total = cantidad × peso unitario.');
function camposMedida(f, k, { precio, precioCopiado, ekCant, ekPrecio, ekPeso, attr }) {
  return `<div class="dos">
      <label class="campo"><span>Cantidad</span><input type="text" inputmode="decimal" data-f="${k}c" data-in="lCant" data-campo="cant" ${attr} ${ekCant ? `data-ek="${ekCant}"` : ''} value="${esc(f.cant)}" autocomplete="off"></label>
      <label class="campo"><span>Unidad</span><select data-f="${k}u" data-in="lUnidad" ${attr}>${opts(UNIDADES, f.unidad)}</select></label></div>
    ${precioCopiado != null ? `<label class="campo"><span>Precio unitario (Bs.)</span><input type="text" value="${esc(monto(precioCopiado))}" disabled aria-label="Precio unitario copiado de la factura"></label><div class="ayuda">Copiado de la factura, sin IVA.</div>`
      : precio ? `<label class="campo"><span>Precio unitario (Bs.)</span><input type="text" inputmode="decimal" data-f="${k}p" data-in="lPrecio" data-campo="precio" ${attr} data-ek="${ekPrecio}" value="${esc(f.precio)}" placeholder="0,00" autocomplete="off"></label>${slotErr(ekPrecio)}<div class="ayuda">Referencial, sin IVA.</div>` : ''}
    <div class="dos">
      <label class="campo"><span>Peso unitario (kg)</span><input type="text" inputmode="decimal" data-f="${k}w" data-in="lPesoU" data-campo="pesoU" ${attr} data-ek="${ekPeso}" value="${esc(f.pesoU)}" autocomplete="off"></label>
      <label class="campo"><span>Peso total (kg)</span><input type="text" inputmode="decimal" data-f="${k}x" data-in="lPesoT" data-campo="pesoT" ${attr} data-ek="${ekPeso}" value="${esc(f.pesoT)}" autocomplete="off"></label></div>
    ${slotErr(ekPeso)}<div class="ayuda" data-hint="${k}">${esc(hintPeso(f))}</div>${precio || precioCopiado != null ? `<div class="dp-sub-l" data-sub="${k}"></div>` : ''}`;
}
function lineaLibre(st, c, ix) {
  const f = st.libres[ix], k = `i${ix}`;
  return `<div class="linea-item dp-linea" data-fk="${k}"><div class="nro-linea">Ítem ${ix + 1}</div>
    <button type="button" class="quitar" data-act="quitar-linea" data-i="${ix}" aria-label="Quitar el ítem ${ix + 1}" ${st.libres.length === 1 ? 'disabled' : ''}>${ico('basura', 'width="18" height="18"')}</button>
    <label class="campo"><span>Descripción detallada</span><input type="text" data-f="${k}d" data-in="lDesc" data-i="${ix}" data-ek="f${ix}" maxlength="250" value="${esc(f.descripcion)}" placeholder="Ej.: Resma de papel carta" autocomplete="off"></label>
    ${camposMedida(f, k, { precio: c.v.conPrecios, ekCant: `f${ix}`, ekPrecio: `p${ix}`, ekPeso: `wf${ix}`, attr: `data-i="${ix}"` })}${slotErr(`f${ix}`)}</div>`;
}
function lineaFactura(st, c, it) {
  const pp = c.pend.get(it.linea), k = `l${it.linea}`, e = st.entregas[it.linea] ?? FM.filaVacia(), agotado = pp.pendiente <= 0, activa = String(e.cant).trim() !== '';
  const attr = `data-l="${it.linea}"`;
  return `<div class="linea-item dp-linea ${agotado ? 'dp-agotada' : ''}" data-fk="${k}"><div class="nro-linea">Línea ${it.linea}</div><b class="dp-lt">${esc(it.descripcion)}</b>
    <div class="dp-pend"><span>Facturado <b class="num">${qty(pp.facturado)}</b></span><span>Despachado <b class="num">${qty(pp.entregado)}</b></span><span>Pendiente <b class="num">${qty(pp.pendiente)}</b></span></div>
    ${agotado ? '<div class="sub">Ya se despachó todo lo facturado en esta línea.</div>' : activa ? `${camposMedida(e, k, { precioCopiado: FM.precioFactura(c.factura, it), ekCant: `l${it.linea}`, ekPeso: `wl${it.linea}`, attr })}${slotErr(`l${it.linea}`)}`
      : `<label class="campo"><span>Cantidad a despachar ahora (máx. ${qty(pp.pendiente)})</span><input type="text" inputmode="decimal" data-f="${k}c" data-in="lCant" data-campo="cant" ${attr} data-ek="l${it.linea}" value="" placeholder="Déjala vacía si no sale ahora" autocomplete="off"></label>${slotErr(`l${it.linea}`)}`}</div>`;
}
const totalesHtml = v => `<div class="fila"><span class="k">Total de unidades</span><span class="v num">${qty(v.totales.unidades)}</span></div>
  ${v.totales.pesoKg > 0 ? `<div class="fila"><span class="k">Peso total</span><span class="v num">${pesoTxt(v.totales.pesoKg)} kg</span></div>` : ''}
  ${v.conPrecios && v.totales.total ? `<div class="fila total"><span class="k">Total referencial</span><span class="v num">Bs. ${monto(v.totales.total)}</span></div>` : ''}`;
function paso3(app, st, c) {
  const { v } = c;
  let h;
  if (v.conFac) {
    h = `<p class="sub dp-sub">Escribe cuánto sale en este despacho de cada línea; deja vacía la que no sale ahora. Descripción y precio vienen de la factura y no se cambian aquí.</p>
      ${v.sinPendiente ? '' : '<button type="button" class="btn sec2" data-act="todo-pendiente" style="margin-bottom:12px">Despachar todo lo pendiente</button>'}${c.factura.items.map(it => lineaFactura(st, c, it)).join('')}`;
  } else {
    const aviso = v.modo === 'oculto' ? '<div class="aviso">Un traslado entre almacenes no lleva precios.</div>'
      : v.modo === 'fijo' ? `<div class="dp-precios-fijo"><span>Precios incluidos<small class="sub">En una venta el precio va en todas las líneas: referencial, en bolívares y sin IVA.</small></span><span class="chip-ok">${ico('candado', 'width="12" height="12"')} Obligatorio</span></div>`
      : `<label class="interruptor dp-precios"><span>Incluir precios<small class="sub">Opcional. Apagado: solo descripción, unidad, cantidad y peso.</small></span>
        <input type="checkbox" data-in="precios" ${v.conPrecios ? 'checked' : ''}></label>`;
    h = `${aviso}${st.libres.map((_, i) => lineaLibre(st, c, i)).join('')}
      <button type="button" class="btn sec2" data-act="agregar-linea" ${st.libres.length >= FM.MAX_LINEAS ? 'disabled' : ''}>${ico('plus')} Agregar ítem</button>
      ${st.libres.length >= FM.MAX_LINEAS ? `<p class="sub">Un despacho admite hasta ${FM.MAX_LINEAS} líneas.</p>` : ''}`;
  }
  return `${h}${slotErr('items')}<section class="dp-grupo" data-slot="totales">${totalesHtml(v)}</section>`;
}

/* ---------- paso 5: revisión ---------- */
const paso4 = (app, st, c) => `<div class="aviso warn"><b>Revisa antes de emitir.</b> Una vez emitido, el documento no se modifica (solo se puede facturar o anular). Imprímelo o llévalo en formato digital: debe acompañar la mercancía durante el traslado.</div>
  ${documentoHtml(c.v.preview)}
  <label class="casilla dp-confirmo"><input type="checkbox" data-in="confirmo" ${st.confirmado ? 'checked' : ''}><span>Confirmo los ítems, el destino y el transporte</span></label>`;

/* ---------- barra inferior ---------- */
function ctaHtml(st, c) {
  const ultimo = st.paso === FM.PASOS.length - 1, falt = ultimo ? [] : FM.faltan(c.v.errs, st.paso);
  const msg = ultimo ? (st.confirmado ? '' : 'Confirma los datos para poder firmar.') : falt.length ? `Falta ${LISTA.format(falt)}.` : 'Todo listo para continuar.';
  return `${msg ? `<div class="dp-falta ${!ultimo && !falt.length ? 'ok' : ''}" role="status">${esc(msg)}</div>` : ''}
    <div class="dp-cta-fila">
    <button type="button" class="btn" data-act="${ultimo ? 'firmar' : 'siguiente'}" ${ultimo && !st.confirmado ? 'disabled' : ''}>${ultimo ? 'Firmar y emitir' : 'Continuar'}</button></div>`;
}
const cabecera = st => `<h1 class="paso-h">${esc(FM.PASOS[st.paso].titulo)}</h1>`;

/* ---------- avisos en vivo (sin repintar) ---------- */
function refrescar(app) {
  const st = app.s.dpn, root = document.getElementById('vista');
  if (!st || !root) return;
  const c = calc(app, st), errs = c.v.errs;
  const vis = k => !!(st.intento[FM.pasoDeError(k)] || st.tocado[k]);
  root.querySelectorAll('[data-err]').forEach(n => { const m = vis(n.dataset.err) ? (errs[n.dataset.err] ?? '') : ''; if (n.textContent !== m) n.textContent = m; n.hidden = !m; });
  root.querySelectorAll('[data-ek]').forEach(n => { const mal = vis(n.dataset.ek) && !!errs[n.dataset.ek]; n.classList.toggle('malo', mal); n.setAttribute('aria-invalid', String(mal)); });
  root.querySelectorAll('[data-hint]').forEach(n => { const t = hintPeso(filaDe(st, n.dataset.hint)); if (n.textContent !== t) n.textContent = t; });
  root.querySelectorAll('[data-sub]').forEach(n => {
    const f = filaDe(st, n.dataset.sub), q = FM.okNum(f.cant);
    const pu = n.dataset.sub[0] === 'l' ? FM.precioFactura(c.factura, c.factura?.items.find(i => i.linea === Number(n.dataset.sub.slice(1)))) : FM.okNum(f.precio);
    n.textContent = q && pu ? `Subtotal referencial: Bs. ${monto(Math.round(q * pu * 100) / 100)}` : '';
  });
  const tot = root.querySelector('[data-slot="totales"]'); if (tot) tot.innerHTML = totalesHtml(c.v);
  const lic = root.querySelector('[data-slot="licencia"]');
  if (lic) { const l = dpcLicencia(st.veh.tipoVehiculo); lic.innerHTML = l ? `Licencia requerida: <b>${esc(FM.licenciaTexto(st.veh.tipoVehiculo))}</b> · según el tipo de vehículo` : 'La licencia se determina según el tipo de vehículo.'; }
  const cdir = root.querySelector('[data-slot="cdir"]'); if (cdir) cdir.textContent = st.direccion.length >= 200 ? `${st.direccion.length}/250` : '';
  for (const [k, btn] of [['dest', 'consultar-dest'], ['cond', 'consultar-cond']]) {
    const b = root.querySelector(`[data-act="${btn}"]`);
    if (b) { const carga = !!st.consulta[k]?.cargando; b.disabled = carga || FM.soloDigitos(k === 'dest' ? st.destNum : st.cond.num).length < (k === 'dest' ? 7 : 6); b.setAttribute('aria-busy', String(carga)); const t = carga ? '<span class="spin" aria-hidden="true"></span>Consultando' : 'Consultar'; if (b.dataset.t !== t) { b.innerHTML = t; b.dataset.t = t; } }
    const s = root.querySelector(`[data-slot="consulta-${k}"]`); if (s) s.innerHTML = consultaHtml(st.consulta[k]);
  }
  const cta = root.querySelector('[data-slot="cta"]'); if (cta) cta.innerHTML = ctaHtml(st, c);
}
const arriba = () => document.getElementById('vista')?.scrollTo({ top: 0, behavior: 'instant' });
const alPrimerError = () => document.querySelector('#vista .malo, #vista [data-err]:not([hidden])')?.scrollIntoView({ block: 'center', behavior: 'smooth' });

/* ---------- manejadores de campos ---------- */
const limpiar = (el, v) => { if (el.value !== v) el.value = v; return v; };
const CAMPOS = {
  motivoDetalle: (st, el) => { st.motivoDetalle = el.value.slice(0, 250); },
  domicilio: (st, el) => { st.domicilio = el.value.slice(0, 250); },
  destTipo: (st, el) => { st.destTipo = el.value; st.consulta.dest = null; },
  destNum: (st, el) => { st.destNum = limpiar(el, FM.soloDigitos(el.value).slice(0, 10)); st.consulta.dest = null; },
  destNombre: (st, el) => { st.destNombre = el.value.slice(0, 150); },
  direccion: (st, el) => { st.direccion = el.value.slice(0, 250); },
  vTipo: (st, el) => { st.veh.tipoVehiculo = el.value; },
  vMarca: (st, el) => { st.veh.marca = el.value.slice(0, 60); },
  vModelo: (st, el) => { st.veh.modelo = el.value.slice(0, 60); },
  vPlaca: (st, el) => { st.veh.placa = limpiar(el, el.value.toUpperCase().slice(0, 15)); },
  vTransp: (st, el) => { st.veh.numeroTransporte = el.value.slice(0, 30); },
  cTipo: (st, el) => { st.cond.tipo = el.value; st.consulta.cond = null; },
  cNum: (st, el) => { st.cond.num = limpiar(el, FM.soloDigitos(el.value).slice(0, 9)); st.consulta.cond = null; },
  cNombre: (st, el) => { st.cond.nombre = el.value.slice(0, 150); },
  cContacto: (st, el) => { st.cond.contacto = limpiar(el, FM.soloDigitos(el.value).slice(0, 15)); },
};
const entradaCampos = Object.fromEntries(Object.entries(CAMPOS).map(([k, f]) => [k, (app, el, ev) => {
  const st = estado(app); f(st, el);
  if (ev.type === 'change' && el.dataset.ek) st.tocado[el.dataset.ek] = true;
  refrescar(app);
}]));

const guardarFila = (st, el, f) => { if (el.dataset.l) st.entregas[el.dataset.l] = f; else st.libres[Number(el.dataset.i)] = f; };
const leerFila = (st, el) => (el.dataset.l ? (st.entregas[el.dataset.l] ?? FM.filaVacia()) : st.libres[Number(el.dataset.i)]);
function cambiaLinea(app, el, ev, campo, limpia) {
  const st = estado(app), antes = leerFila(st, el);
  const v = limpia ? limpiar(el, limpia(el.value)) : el.value;
  let f = FM.filaCambia(antes, campo, v);
  if (ev.type === 'change') {
    if (el.dataset.ek) st.tocado[el.dataset.ek] = true;
    if (['precio', 'pesoU', 'pesoT'].includes(campo)) {                // al salir del campo se completan los decimales
      const n = FM.okNum(v), nuevo = n ? FM.decStr(n, campo === 'precio' ? 2 : undefined) : v;
      if (n && nuevo !== v) { f = FM.filaCambia(f, campo, nuevo); el.value = nuevo; }
    }
    if (campo === 'descripcion' && !f.pesoManual && !FM.okNum(f.pesoU)) {  // recuerda el peso usado la última vez con esa descripción
      const m = app.despachos.pesoRecordado(f.descripcion);
      if (m > 0) f = FM.filaCambia(f, 'pesoU', FM.decStr(m));
    }
  }
  guardarFila(st, el, f);
  const empiezaOTermina = el.dataset.l && campo === 'cant' && (String(antes.cant).trim() === '') !== (String(f.cant).trim() === '');
  if (campo === 'unidad' || empiezaOTermina) return app.render();
  const card = el.closest('[data-fk]');
  for (const c of ['pesoU', 'pesoT', 'precio']) { const n = card?.querySelector(`[data-campo="${c}"]`); if (n && n !== document.activeElement) n.value = f[c]; }
  refrescar(app);
}
const entradaLineas = {
  lDesc: (app, el, ev) => cambiaLinea(app, el, ev, 'descripcion', v => v.slice(0, 250)),
  lCant: (app, el, ev) => cambiaLinea(app, el, ev, 'cant', FM.soloNumero),
  lUnidad: (app, el, ev) => { if (ev.type === 'change') cambiaLinea(app, el, ev, 'unidad'); },
  lPrecio: (app, el, ev) => cambiaLinea(app, el, ev, 'precio', FM.soloNumero),
  lPesoU: (app, el, ev) => cambiaLinea(app, el, ev, 'pesoU', FM.soloNumero),
  lPesoT: (app, el, ev) => cambiaLinea(app, el, ev, 'pesoT', FM.soloNumero),
};

/* ---------- firma ---------- */
function hojaFirma(app) {
  if (bloqueoCertificado(app)) return;
  const st = estado(app), c = calc(app, st), mal = Object.keys(c.v.errs)[0];
  if (mal) { st.paso = FM.pasoDeError(mal); st.intento[st.paso] = true; app.toast('Revisa los datos antes de firmar.', true); app.render(); return; }
  const f = { pin: '', error: '', busy: false };
  const bloqueo = () => { const b = app.despachos.estadoFirma().bloqueadoHasta; return b && new Date(b).getTime() > Date.now() ? b : null; };
  const emitirYa = (a, firma) => {
    if (f.busy) return; f.busy = true;
    st.clave ??= globalThis.crypto?.randomUUID?.() ?? `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const d = a.despachos.emitir({ ...calc(a, st).v.solicitud, ...firma, clave: st.clave });
      confirmarConRostro(document.getElementById('telefono'), { final: `${TIPOS[d.tipo].label} emitida` }, () => { a.s.dpn = null; a.cerrarHoja(); a.toast(`${TIPOS[d.tipo].label} Nº ${d.numero} emitida`); a.ir(`#/despacho/${d.id}`); });
    } catch (e) {
      f.busy = false; f.pin = ''; st.clave = null;
      const hasta = e.campos?.bloqueadoHasta;
      f.error = e.codigo === 'PIN_BLOQUEADO' && hasta ? `La firma quedó bloqueada por intentos fallidos. Podrás volver a intentarlo a las ${hora(hasta)} (hora de Caracas).` : e.message;
      a.refrescarHoja();
    }
  };
  app.hoja({
    titulo: 'Firmar y emitir',
    html: () => {
      const b = bloqueo();
      return `<p class="sub" style="margin:0 0 12px">Firmas con tu certificado de facturación. Escribe tu PIN o confirma la firma desde la app.</p>
        ${b ? `<div class="aviso mal"><b>Firma bloqueada</b> por intentos fallidos. Podrás volver a intentarlo a las ${esc(hora(b))} (hora de Caracas).</div>` : ''}
        <label class="campo dp-pin"><span>PIN de firma</span><input type="password" data-f="pin" data-in="pin" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="64" ${b ? 'disabled' : ''} value="${esc(f.pin)}"></label>
        <div class="ayuda">PIN de demostración: <b class="nro">Fact#2026x</b>. Cinco fallos seguidos bloquean la firma 15 minutos.</div>
        ${f.error && !b ? `<div class="aviso mal" role="alert">${esc(f.error)}</div>` : ''}
        <div class="acciones" style="margin-top:14px"><button type="button" class="btn" data-act="firmar-pin" ${f.pin && !b ? '' : 'disabled'}>Firmar y emitir</button>
          <button type="button" class="btn linea" data-act="firmar-app">${ico('escanear')} Firmar con rostro o huella</button></div>
        <p class="sub" style="margin:10px 0 0;text-align:center">Confirmarás con tu rostro o tu huella.</p>`;
    },
    entrada: { pin: (a, el) => { f.pin = el.value; f.error = ''; const bt = document.querySelector('#hoja [data-act="firmar-pin"]'); if (bt) bt.disabled = !f.pin; } },
    act: { 'firmar-pin': a => { if (f.pin) emitirYa(a, { pin: f.pin }); }, 'firmar-app': a => emitirYa(a, { firmaDispositivo: 'app' }) },
  });
}

/* ---------- vista ---------- */
export const despachoNuevo = {
  tab: 'despachos',
  sinTitulo: true,
  paso(app) { const st = estado(app), n = FM.PASOS.length; return { eyebrow: `Paso ${st.paso + 1} de ${n}`, titulo: 'Nuevo despacho', n: st.paso + 1, total: n, atras: st.paso > 0 ? 'atras' : '#/despachos' }; },
  titulo: () => 'Nuevo despacho',
  atras: () => '#/despachos',
  html(app) {
    const st = estado(app), c = calc(app, st);
    const cuerpo = [paso0, paso1, paso2, paso3, paso4][st.paso](app, st, c);
    return `${cabecera(st)}${cuerpo}<div class="cta dp-cta"><div data-slot="cta">${ctaHtml(st, c)}</div></div>`;
  },
  entrada: {
    ...entradaCampos, ...entradaLineas,
    busq: (app, el) => { const st = estado(app); st.busq = el.value; const s = document.querySelector('#vista [data-slot="resultados"]'); if (s) s.innerHTML = resultadosFactura(app, st); },
    precios: (app, el, ev) => { if (ev.type !== 'change') return; const st = estado(app); st.conPrecios = el.checked; app.render(); },
    confirmo: (app, el, ev) => { if (ev.type !== 'change') return; estado(app).confirmado = el.checked; refrescar(app); },
  },
  act: {
    'tipo-doc': (app, el) => { estado(app).tipo = el.dataset.v; app.render(); },
    'elegir-fac': (app, el) => { const st = estado(app); if (elegirFactura(app, st, el.dataset.id)) app.render(); },
    'quitar-fac': app => { const st = estado(app); Object.assign(st, { facturaId: null, entregas: {}, busq: '' }); st.tocado = {}; st.intento = {}; app.render(); },
    motivo: (app, el) => { const st = estado(app); st.motivo = el.dataset.v; st.conPrecios = false; app.render(); },
    'agregar-linea': app => { const st = estado(app); if (st.libres.length < FM.MAX_LINEAS) { st.libres.push(FM.filaVacia()); app.render(); } },
    'quitar-linea': (app, el) => { const st = estado(app); if (st.libres.length > 1) { st.libres.splice(Number(el.dataset.i), 1); app.render(); } },
    'todo-pendiente': app => {
      const st = estado(app), c = calc(app, st);
      st.entregas = Object.fromEntries(c.factura.items.filter(it => (c.pend.get(it.linea)?.pendiente ?? 0) > 0).map(it => [it.linea, FM.filaCambia(FM.filaVacia(), 'cant', FM.numStr(c.pend.get(it.linea).pendiente))]));
      app.render();
    },
    'qr-dest': app => escanearCampo(app, { tipo: 'rif', alLeer: rif => { const st = estado(app), [t, n] = partirRif(rif); st.destTipo = t; st.destNum = n; st.consulta.dest = null; app.render(); app.s.dpn && estado(app) && document.querySelector('#vista [data-act="consultar-dest"]')?.click(); } }),
    'qr-cond': app => escanearCampo(app, { tipo: 'cedula', alLeer: ci => { const st = estado(app), [t, n] = partirRif(ci); st.cond.tipo = t; st.cond.num = n; st.consulta.cond = null; app.render(); document.querySelector('#vista [data-act="consultar-cond"]')?.click(); } }),
    'consultar-dest': app => {
      const st = estado(app); if (st.consulta.dest?.cargando) return;
      st.consulta.dest = { cargando: true }; app.render();
      setTimeout(() => {   // demostración: tarda lo bastante para ver el indicador de carga
        const r = app.despachos.consultar(FM.armarRif(st.destTipo, st.destNum));
        if (r) { st.destNombre = r.nombre.slice(0, 150); if (r.domicilio && !st.direccion.trim()) st.direccion = r.domicilio.slice(0, 250); st.consulta.dest = { ok: true, msg: 'Datos completados.' }; }
        else st.consulta.dest = { ok: false, msg: 'No encontramos ese RIF o cédula: escribe el nombre.' };
        app.render();
      }, 900);
    },
    'consultar-cond': app => {
      const st = estado(app); if (st.consulta.cond?.cargando) return;
      st.consulta.cond = { cargando: true }; app.render();
      setTimeout(() => {
        const r = app.despachos.consultar(FM.armarCedula(st.cond.tipo, st.cond.num));
        if (r) { st.cond.nombre = r.nombre.slice(0, 150); st.consulta.cond = { ok: true, msg: 'Datos completados.' }; }
        else st.consulta.cond = { ok: false, msg: 'No encontramos esa cédula: escribe el nombre.' };
        app.render();
      }, 900);
    },
    siguiente: app => {
      const st = estado(app), c = calc(app, st);
      if (FM.erroresDelPaso(c.v.errs, st.paso).length) { st.intento[st.paso] = true; app.render(); alPrimerError(); return; }
      st.paso = Math.min(FM.PASOS.length - 1, st.paso + 1); app.render(); arriba();
    },
    atras: app => { const st = estado(app); st.paso = Math.max(0, st.paso - 1); st.confirmado = false; app.render(); arriba(); },
    firmar: app => { if (estado(app).confirmado) hojaFirma(app); },
  },
  montar: app => { ligarBarra(app); refrescar(app); },
};
