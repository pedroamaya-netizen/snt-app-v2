/* Nueva factura / proforma, en 3 pasos como en snt-web: 1 Cliente (RIF o cédula con tipo V/E/J/G/P y consulta automática) · 2 Ítems (moneda BCV,
 * alícuota sugerida, promociones y regalos, borrador local) · 3 Pago y resumen (pago mixto con varias divisas, IGTF solo especiales) y firma.
 * Desde un despacho (guía/orden) llega al paso 2 con cliente e ítems ya cargados y bloqueados. */
import { esc, ico, alic, fechaCorta } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { CURRENCY_OPTIONS, rateBadge, priceFromForeign, repriceItems, isForeign, rateOf, toForeign } from '../lib/bcv.js';
import { TIPOS_RIF, rifPartes, consultarRif, partirRif } from '../lib/directorio.js';
import { firma, PIN_DEMO } from '../lib/firma.js';
import { bloqueoCertificado } from './certificado.js';
import { confirmarConRostro } from './rostro.js';
import { escanearCampo } from './escaner.js';
import { precioEtq } from '../lib/catalogo-moneda.js';
import { expandir } from '../lib/combos.js';
import { DPC_ETQ } from '../lib/despacho-core.js';
const etiquetaDp = d => d.tipoEtiqueta ?? DPC_ETQ[d.tipo] ?? 'Despacho';

const DIVISAS = CURRENCY_OPTIONS.filter(o => o.code !== 'BS');
const nombreMoneda = c => (CURRENCY_OPTIONS.find(o => o.code === c)?.label ?? c).replace(/^Bs\. \(Por defecto\)$/, 'Bs. · Bolívar (por defecto)');

/** Hoja para elegir moneda: ya elegida se muestra solo el código; al abrir, cada opción dice a qué moneda pertenece. */
function hojaMoneda(app, { titulo, actual, opciones, alElegir }) {
  app.hoja({
    titulo,
    html: () => `<div class="grupo">${opciones.map(o => `<button type="button" class="menu-fila" data-act="mon-ok" data-c="${o.code}" ${o.code === actual ? 'aria-current="true"' : ''}><span class="ic cod">${o.code === 'BS' ? 'Bs.' : o.code}</span><span><b>${esc(nombreMoneda(o.code).replace(/^[A-Z]{3} · /, ''))}</b><span class="sub">${o.code === 'BS' ? 'Moneda de curso legal' : esc(rateBadge(o.code, rateOf(o.code)))}</span></span>${o.code === actual ? ico('check', 'class="chev ok" width="20" height="20"') : ''}</button>`).join('')}</div>`,
    act: { 'mon-ok': (a, el) => { a.cerrarHoja(); alElegir(el.dataset.c); } },
  });
}
const PASOS = ['Cliente', 'Ítems', 'Pago y resumen'];
const tipoNuevo = app => { const t = app.s.tipoInicial ?? 'FACTURA'; delete app.s.tipoInicial; return t; };
const estado = app => (app.s.fact ??= { draft: F.draftVacio(), tipoDoc: tipoNuevo(app), sig: 1, intento: false, paso: 1, tipoRif: 'V', numRif: '', cliente: { estado: 'idle' }, despacho: null, periodoOk: false, foco: false });
const nuevoItem = st => ({ ...F.itemVacio(st.sig++) });
const item = (st, k) => st.draft.items.find(i => i.key === Number(k));
const money = c => `Bs. ${F.fmtC(c)}`;
let timerRif = null;

/* ---------- borrador local (por RIF del emisor; no es un documento ni va al servidor) ---------- */
const claveBorrador = app => `snt-app.borrador.v1.${app.store.perfil.rif}`;
const leerBorrador = app => { try { return JSON.parse(localStorage.getItem(claveBorrador(app))); } catch { return null; } };
const borrarBorrador = app => { try { localStorage.removeItem(claveBorrador(app)); } catch { /* sin almacenamiento */ } };
const guardarBorrador = (app, st) => {
  try { localStorage.setItem(claveBorrador(app), JSON.stringify({ fecha: new Date().toISOString(), draft: st.draft, tipoDoc: st.tipoDoc, tipoRif: st.tipoRif, numRif: st.numRif, sig: st.sig, paso: Math.max(2, st.paso), cliente: st.cliente })); return true; } catch { return false; }
};

/* ---------- piezas ---------- */
const progreso = st => `<h1 class="paso-h">${PASOS[st.paso - 1]}</h1>`;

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
function itemHtml(st, it, i, c, formal) {
  const l = c.lines[i], ext = isForeign(st.draft.moneda), cod = st.draft.moneda;
  const malo = st.intento ? { d: !String(it.descripcion).trim(), q: !(F.parseQuantity(it.cantidad) > 0n), p: !(F.parseAmount(it.precio) > 0n) } : {};
  return `<div class="linea-item ${it.regalo ? 'regalo' : ''}">
    <div class="nro-linea">Ítem ${i + 1}${it.bloq ? ' · del despacho' : ''}</div>
    ${it.bloq ? '' : `<button type="button" class="quitar" data-act="quitar" data-k="${it.key}" aria-label="Quitar ítem ${i + 1}">${ico('basura', 'width="18" height="18"')}</button>`}
    <label class="campo"><span>Descripción</span><input type="text" data-f="d${it.key}" data-in="desc" data-k="${it.key}" value="${esc(it.descripcion)}" placeholder="Ej.: Reloj, Resma de papel…" autocomplete="off" ${it.bloq ? 'readonly' : ''} ${malo.d ? 'class="malo"' : ''}></label>
    ${it.bloq ? '' : categoriasHtml(it)}
    <div class="dos">
      <div class="campo"><span>Cantidad</span><div class="paso-cant">
        <button type="button" data-act="cant-menos" data-k="${it.key}" aria-label="Menos" ${it.bloq ? 'disabled' : ''}>−</button>
        <input type="text" inputmode="decimal" data-f="q${it.key}" data-in="cant" data-k="${it.key}" value="${esc(it.cantidad)}" ${it.bloq ? 'readonly' : ''} ${malo.q ? 'class="malo"' : ''} aria-label="Cantidad">
        <button type="button" data-act="cant-mas" data-k="${it.key}" aria-label="Más" ${it.bloq ? 'disabled' : ''}>+</button></div></div>
      <label class="campo"><span>Precio unitario (${ext ? esc(cod) : 'Bs.'})</span><input type="text" inputmode="decimal" data-f="p${it.key}" data-in="precio" data-k="${it.key}" value="${esc(ext ? (it.precioDivisa ?? '') : it.precio)}" placeholder="0,00" ${malo.p ? 'class="malo"' : ''}></label>
    </div>
    ${ext && it.precio ? `<div class="ayuda">≈ Bs. ${esc(it.precio)} por unidad a la tasa BCV</div>` : ''}
    ${sugerenciaHtml(it)}
    <div class="sub" style="margin-top:6px">Alícuota${formal ? ' (un contribuyente formal no aplica IVA)' : ''}</div>
    <div class="alic" role="group" aria-label="Alícuota del ítem ${i + 1}">${F.ALICUOTAS.map(a => `<button type="button" data-act="alic" data-k="${it.key}" data-a="${a}" aria-pressed="${it.alicuota === a}" aria-label="${esc(F.ETIQUETA_CORTA[a])}">${esc(a === 'A' ? '16 % + 15 %' : F.ETIQUETA_CORTA[a])}</button>`).join('')}</div>
    <label class="interruptor"><span>${ico('regalo', 'width="16" height="16" style="vertical-align:-3px"')} Promoción / Regalo (se entrega sin costo)</span><input type="checkbox" data-in="regalo" data-k="${it.key}" ${it.regalo ? 'checked' : ''}></label>
    ${l ? `<div class="fila"><span class="k">Monto de la línea</span><span class="v num">${money(l.amountBs)}</span></div>` : ''}
    ${it.regalo ? `<div class="promo-linea"><span>Promoción / Regalo: ${esc(it.descripcion || 'bien')}</span><span class="num">− ${money(F.promoTope(it, c.tipo))}</span></div>` : ''}
  </div>`;
}

function resumenHtml(c, st, tipo) {
  const ext = isForeign(st.draft.moneda);
  const alicLinea = l => (l.aliquot === 'E' ? '' : `<div class="fila"><span class="k">IVA ${l.aliquot === 'A' ? '16 %' : esc(alic(l.aliquot))}</span><span class="v num">${money(l.vat.vat)}</span></div>`)
    + (l.vat.additional > 0n ? `<div class="fila"><span class="k">IVA 15 % adicional</span><span class="v num">${money(l.vat.additional)}</span></div>` : '');
  const porItem = c.lines.map(l => `<div class="res-item"><div class="fila res-t"><span class="k">${esc(String(l.cantidad))} × ${esc(l.descripcion)}</span><span class="v num">${ext && l.amountForeign != null ? `${F.fmtC(l.amountForeign)} ${esc(st.draft.moneda)}` : money(l.amountBs)}</span></div>
      ${ext ? `<div class="fila"><span class="k">Equivalente</span><span class="v num">≈ ${money(l.amountBs)}</span></div>` : ''}
      <div class="fila"><span class="k">Base imponible</span><span class="v num">${money(l.amountBs)}</span></div>${alicLinea(l)}</div>`).join('');
  const filas = c.groups.map(g => `<div class="fila"><span class="k">Base ${esc(alic(g.aliquot))}</span><span class="v num">${money(g.base)}</span></div>`
    + (g.vat > 0n ? `<div class="fila"><span class="k">IVA ${g.aliquot === 'A' ? '16 %' : esc(alic(g.aliquot))}</span><span class="v num">${money(g.vat)}</span></div>` : '')
    + (g.additional > 0n ? `<div class="fila"><span class="k">IVA 15 % adicional</span><span class="v num">${money(g.additional)}</span></div>` : '')).join('');
  const promos = c.promos.map(p => `<div class="fila"><span class="k">${esc(p.descripcion)}</span><span class="v num neg">− ${money(p.montoC)}</span></div>`).join('');
  const ref = c.referencia;
  const div = c.divisaBs > 0n ? `<div class="fila"><span class="k">Pagas en Bs.</span><span class="v num">${money(c.bsPagar)}</span></div>
      ${c.pagos.map(p => `<div class="fila"><span class="k">Pagas en ${esc(p.divisa)} (${F.fmtC(p.montoC)} ${esc(p.divisa)})</span><span class="v num">${money(p.bs)}</span></div>`).join('')}` : '';
  return `<div class="card"><h2>Resumen de la factura</h2>
    ${c.lines.length ? porItem : '<div class="vacio">Agrega ítems para ver los totales.</div>'}
    ${c.lines.length ? `<div class="res-sep"></div>${filas}` : ''}
    ${c.lines.length ? `<div class="fila"><span class="k">IVA total</span><span class="v num">${money(c.iva)}</span></div>` : ''}
    ${promos}
    ${promos ? `<div class="fila"><span class="k">Total neto</span><span class="v num">${money(c.neto)}</span></div>` : ''}
    ${div}
    ${c.igtf > 0n ? `<div class="fila"><span class="k">IGTF 3 % (sobre divisas)</span><span class="v num">${money(c.igtf)}</span></div>` : ''}
    <div class="fila total"><span class="k">${c.igtf > 0n ? 'Total con IGTF' : 'Total a pagar'}</span><span class="v num">${money(c.totalPagar)}</span></div>
    ${c.lines.length ? `<div class="aviso">Equivalente informativo en ${esc(ref.codigo)}: <b class="num">${F.fmtC(ref.totalDivisa)} ${esc(ref.codigo)}</b>. ${esc(rateBadge(ref.codigo, F.rateOf(ref.codigo)))} (${esc(F.BCV_RATES_DATE.split('-').reverse().join('/'))}). El documento y sus montos quedan en bolívares y no cambian con la tasa.</div>` : ''}
    ${tipo === 'FORMAL' ? `<div class="leyenda formal">${esc(F.leyendaFormal())}</div>` : ''}
    <div class="leyenda">${esc(F.leyendaNorma())}</div>
  </div>`;
}
const FORMAS = [['BOLIVARES', 'Bolívares'], ['DIVISAS', 'Divisas'], ['MIXTO', 'Mixto']], CONDICIONES = [['CONTADO', 'Contado'], ['CREDITO', 'Crédito']];
const segmento = (act, opciones, valor, aria) => `<div class="segmento" role="group" aria-label="${aria}">${opciones.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${valor === v}">${t}</button>`).join('')}</div>`;
const selectorDivisa = (l, i) => `<div class="campo"><span>Divisa</span><button type="button" class="selector" data-act="elegir-pdivisa" data-i="${i}" aria-haspopup="dialog" aria-label="Divisa ${i + 1}: ${esc(nombreMoneda(l.divisa))}. Cambiar">${esc(l.divisa)}${ico('abajo', 'width="16" height="16"')}</button></div>`;

/* Medio de pago (chips) y banco (selector), como en la web: el banco aplica a transferencia, pago móvil y punto de venta. */
const medioHtml = c => `<div class="sub pago-et">Medio de pago</div>
  <div class="chips" role="group" aria-label="Medio de pago">${F.mediosDe(c.forma).map(m => `<button type="button" class="chip" data-act="medio" data-v="${esc(m)}" aria-pressed="${c.medio === m}">${esc(m)}</button>`).join('')}</div>
  ${F.medioLlevaBanco(c.medio) ? `<div class="campo" style="margin-top:12px"><span>Banco <small>(opcional)</small></span><button type="button" class="selector" data-act="elegir-banco" aria-haspopup="dialog" aria-label="Banco: ${esc(c.banco || 'sin elegir')}. Cambiar"><span class="${c.banco ? '' : 'ph'}">${esc(c.banco || 'Elegir banco')}</span>${ico('abajo', 'width="16" height="16"')}</button></div>` : ''}`;

/** Hoja para elegir el banco (lista de demostración). */
function hojaBanco(app, actual, alElegir) {
  app.hoja({
    titulo: 'Banco',
    html: () => `<div class="grupo">${F.BANCOS.map(b => `<button type="button" class="menu-fila" data-act="banco-ok" data-b="${esc(b)}" ${b === actual ? 'aria-current="true"' : ''}><span><b>${esc(b)}</b></span></button>`).join('')}</div>
      ${actual ? '<button type="button" class="btn sec2" data-act="banco-ok" data-b="" style="margin-top:12px">Quitar banco</button>' : ''}`,
    act: { 'banco-ok': (a, el) => { a.cerrarHoja(); alElegir(el.dataset.b); } },
  });
}

/* Pago, igual que «Cobrar y firmar» de la web: forma de pago (Bolívares · Divisas · Mixto) y condición (Contado · Crédito con días). */
function pagoHtml(st, c, tipo) {
  const p = st.draft.pago, ls = p.lineas, usadas = new Set(ls.map(l => l.divisa)), forma = c.forma;
  const libre = DIVISAS.find(o => !usadas.has(o.code)), especial = tipo === 'ESPECIAL';
  const dc = String(p.diasCredito ?? ''), malDias = c.condicion === 'CREDITO' && !(c.dias > 0), verDias = malDias && (dc !== '' || st.intento);
  const mixto = forma === 'MIXTO' ? `${ls.map((l, i) => `<div class="pago-fila">${selectorDivisa(l, i)}
      <label class="campo"><span>¿Cuánto paga en ${esc(l.divisa)}?</span><input type="text" inputmode="decimal" data-f="pm${i}" data-in="pmonto" data-i="${i}" value="${esc(l.monto)}" placeholder="0,00"></label>
      ${ls.length > 1 ? `<button type="button" class="quitar-pago" data-act="quitar-pago" data-i="${i}" aria-label="Quitar divisa ${esc(l.divisa)}">${ico('cerrar', 'width="16" height="16"')}</button>` : ''}</div>
      <div class="ayuda" style="margin:-8px 0 10px">${esc(rateBadge(l.divisa, F.rateOf(l.divisa)))}</div>`).join('')}
    ${libre ? `<button type="button" class="btn chico linea" data-act="otra-divisa">${ico('plus', 'width="16" height="16"')} Agregar otra divisa</button>` : ''}
    <div class="ayuda pago-eq" aria-live="polite">${c.pagos.length === 0 ? '<span class="err" role="alert">Escribe cuánto paga en divisas.</span>' : `Equivale a <b>${money(c.divisaBs)}</b>${c.igtf > 0n ? ` · IGTF 3 % sobre esa parte: <b>${money(c.igtf)}</b>` : ' · queda registrado en la factura, sin IGTF.'}`}</div>` : '';
  const soloDivisas = forma === 'DIVISAS' ? `<div class="pago-fila">${selectorDivisa(ls[0], 0)}
      <div class="campo"><span>Pagas en ${esc(c.divisa)}</span><div class="monto-fijo num" aria-live="polite">${c.pagos.length ? `${F.fmtC(toForeign(c.divisasPagarBs, c.tasa))} ${esc(c.divisa)}` : '—'}</div></div></div>
    <div class="ayuda" style="margin:-8px 0 10px">${esc(rateBadge(c.divisa, F.rateOf(c.divisa)))}${c.pagos.length ? ` · equivale a ${money(c.divisasPagarBs)}` : ''}</div>` : '';
  const credito = c.condicion === 'CREDITO' ? `<label class="campo"><span>Días de crédito</span><input type="text" inputmode="numeric" data-f="dc" data-in="dias" maxlength="3" value="${esc(dc)}" ${verDias ? 'class="malo"' : ''} placeholder="Ej.: 30" autocomplete="off"></label>
    <div class="chips" role="group" aria-label="Plazos frecuentes">${[15, 30, 45, 60].map(n => `<button type="button" class="chip" data-act="dias-q" data-v="${n}" aria-pressed="${String(c.dias) === String(n)}">${n} días</button>`).join('')}</div>
    ${verDias ? '<div class="err" role="alert">Indica cuántos días de crédito das.</div>' : ''}` : '';
  const igtf = especial ? (forma === 'DIVISAS' ? ' Al pagar en divisas se suma el IGTF del 3 %.' : forma === 'MIXTO' ? ' En el pago mixto el IGTF del 3 % se suma solo sobre la parte en divisas.' : '')
    : forma !== 'BOLIVARES' ? ' No se suma IGTF: solo lo perciben los contribuyentes especiales. Lo pagado en divisas queda registrado en la factura.' : '';
  return `<div class="card"><h2>Pago</h2>
    <div class="sub pago-et" id="pf-et">Forma de pago</div>${segmento('forma', FORMAS, forma, 'Forma de pago')}
    ${medioHtml(c)}
    ${mixto}${soloDivisas}
    <div class="sub pago-et">Condición de pago</div>${segmento('condicion', CONDICIONES, c.condicion, 'Condición de pago')}
    ${credito}
    <div class="ayuda" role="note" style="margin-top:12px">${esc(rateBadge(c.referencia.codigo, F.rateOf(c.referencia.codigo)))} (${esc(F.BCV_RATES_DATE.split('-').reverse().join('/'))}). Se muestra en la factura como equivalente en divisas.${igtf}</div>
  </div>`;
}

/* «Revisa antes de firmar»: lo que se va a emitir, según la forma de pago. */
function revisionHtml(st, c) {
  const r = st.draft.receptor, f = (k, v) => `<div class="fila"><span class="k">${k}</span><span class="v num txt">${v}</span></div>`;
  const detalle = c.forma === 'BOLIVARES' ? f('Pagas en bolívares', money(c.totalPagar))
    : c.forma === 'DIVISAS' ? f('Divisa', esc(nombreMoneda(c.divisa))) + f('Pagas en divisas', c.pagos.length ? `${F.fmtC(toForeign(c.divisasPagarBs, c.tasa))} ${esc(c.divisa)}` : '—') + f('Equivale a', money(c.divisasPagarBs))
    : f('En bolívares', money(c.bsPagar)) + (c.pagos.length ? c.pagos.map(p => f(`En ${esc(p.divisa)}`, `${F.fmtC(p.montoC)} ${esc(p.divisa)} (≈ ${money(p.bs)})`)).join('') : f('En divisas', '—'));
  return `<div class="card revision"><h2>${st.tipoDoc === 'PROFORMA' ? 'Revisa antes de guardar' : 'Revisa antes de firmar'}</h2>
    ${f('Cliente', `${esc(r.nombre || '—')}<br><small>${esc(r.rif || '')}</small>`)}
    ${f('Forma de pago', esc(FORMAS.find(x => x[0] === c.forma)[1]))}${f('Medio de pago', esc(c.medio))}${c.banco ? f('Banco', esc(c.banco)) : ''}${detalle}
    ${f('Condición', c.condicion === 'CREDITO' ? `Crédito · ${c.dias || '—'} días` : 'Contado')}
    <div class="fila total"><span class="k">${c.igtf > 0n ? 'Total con IGTF' : 'Total a pagar'}</span><span class="v num">${money(c.totalPagar)}</span></div>
  </div>
  ${st.tipoDoc === 'PROFORMA' ? '' : '<div class="aviso warn"><b>Una factura firmada ya no se puede cambiar.</b> Los errores se corrigen con una nota de crédito o de débito.</div>'}`;
}

/* ---------- qué falta (mismo patrón que Despachos: línea de ayuda sobre los botones) ---------- */
function faltaPaso(app, st, c) {
  if (st.paso === 1) {
    if (!rifPartes(st.tipoRif, st.numRif).ok) return 'Falta la cédula o el RIF completo del cliente.';
    if (st.cliente.estado === 'buscando' || st.cliente.estado === 'idle') return 'Se busca el contribuyente al terminar de escribir.';
    if (!st.draft.receptor.nombre.trim()) return 'Falta el nombre o la razón social del cliente.';
    return '';
  }
  if (st.paso === 2) return c.errores.find(e => /ítem|Agrega|promoci|bien/i.test(e)) ?? '';
  return c.errores[0] ?? '';
}
const ctaHtml = (app, st, c, { atras = true, boton }) => {
  const falta = faltaPaso(app, st, c);
  return `<div class="cta dp-cta"><div class="dp-falta ${falta ? '' : 'ok'}" role="status">${esc(falta || (st.paso < 3 ? 'Todo listo para continuar.' : 'Todo listo para firmar y emitir.'))}</div>
    <div class="dp-cta-fila">${boton}</div></div>`;
};

/* ---------- pasos ---------- */
function paso1(app, st, tipo) {
  const cl = st.cliente, p = rifPartes(st.tipoRif, st.numRif), t = TIPOS_RIF.find(x => x.v === st.tipoRif);
  const malRif = st.intento && !p.ok;
  return `${progreso(st)}
    <div class="segmento" role="group" aria-label="Tipo de documento" style="margin:4px 0 14px">
      <button type="button" data-act="tipodoc" data-v="FACTURA" aria-pressed="${st.tipoDoc === 'FACTURA'}">Factura</button>
      <button type="button" data-act="tipodoc" data-v="PROFORMA" aria-pressed="${st.tipoDoc === 'PROFORMA'}">Proforma</button></div>
    ${st.tipoDoc === 'PROFORMA' ? '<div class="aviso">La proforma no tiene numeración fiscal ni número de control: no se declara. Puedes convertirla en factura cuando el cliente confirme.</div>' : ''}
    ${tipo === 'FORMAL' ? `<div class="aviso warn"><b>Contribuyente Formal:</b> esta factura no aplica IVA y lleva la leyenda «${esc(F.leyendaFormal())}».</div>` : ''}
    ${leerBorrador(app) && !st.draft.items.length ? borradorHtml(leerBorrador(app)) : ''}
    <div class="card"><h2>¿A quién le facturas?</h2>
      <div class="chips chips-rif" role="group" aria-label="Tipo de documento del cliente">${TIPOS_RIF.map(x => `<button type="button" class="chip" data-act="tiporif" data-v="${x.v}" aria-pressed="${st.tipoRif === x.v}" aria-label="${x.v} - ${esc(x.nombre)}">${x.v}</button>`).join('')}</div>
      <div class="ayuda" style="margin:6px 0 12px"><b>${t.v}</b> · ${esc(t.nombre)}</div>
      <label class="campo"><span>${st.tipoRif === 'P' ? 'Número de pasaporte' : 'Cédula o RIF'}</span>
        <div class="campo-qr con-consulta"><input type="text" inputmode="numeric" data-f="nr" data-in="numrif" value="${esc(st.numRif)}" placeholder="${'JGP'.includes(st.tipoRif) ? '40123456-7' : '12345678'}" autocomplete="off" maxlength="12" ${malRif ? 'class="malo"' : ''} aria-describedby="rif-ayuda">${cl.estado === 'buscando' ? '<button type="button" class="btn btn-consultar" data-act="consultar-rif" aria-busy="true" disabled><span class="spin" aria-hidden="true"></span>Consultando</button>' : `<button type="button" class="btn btn-consultar" data-act="consultar-rif" ${p.ok ? '' : 'disabled'}>Consultar</button>`}<button type="button" class="btn-qr" data-act="qr-campo" aria-label="Escanear el código QR del cliente">${ico('escanear', 'width="22" height="22"')}</button></div></label>
      <div class="ayuda ${malRif ? 'err' : ''}" id="rif-ayuda">${esc(p.ok ? 'Toca «Consultar» o espera: se busca solo al terminar de escribir.' : p.ayuda)}</div>
      ${cl.estado === 'buscando' ? '<div class="buscando" role="status"><span class="spin" aria-hidden="true"></span>Buscando contribuyente…</div>' : ''}
      ${cl.estado === 'ok' ? `<div class="cliente-ok" role="status"><span class="cliente-ic">${ico('check', 'width="18" height="18" stroke-width="3"')}</span><span class="cliente-t"><b>${esc(st.draft.receptor.nombre)}</b><small class="rif">${esc(F.formatearRif(st.draft.receptor.rif))}${cl.domicilio ? ` · ${esc(cl.domicilio)}` : ''}</small></span></div>` : ''}
      ${cl.estado === 'no' ? '<div class="aviso warn">No encontramos ese contribuyente. Escribe su nombre o razón social para continuar.</div>' : ''}
      ${cl.estado === 'ok' ? `<div class="ayuda" style="margin-top:10px">Condición según el padrón: <b>${st.draft.receptor.contribuyente !== false ? 'Contribuyente' : 'No contribuyente'}</b>. Define en qué pestaña del Libro de Ventas aparece.</div>` : ''}
      ${cl.estado === 'no' ? `<label class="campo" style="margin-top:12px"><span>Nombre o razón social</span><input type="text" data-f="nom" data-in="nombre" value="${esc(st.draft.receptor.nombre)}" autocomplete="off" ${st.intento && !st.draft.receptor.nombre.trim() ? 'class="malo"' : ''}></label>
        <div class="segmento" role="group" aria-label="Condición del cliente">
          <button type="button" data-act="contrib" data-v="1" aria-pressed="${st.draft.receptor.contribuyente !== false}">Contribuyente</button>
          <button type="button" data-act="contrib" data-v="0" aria-pressed="${st.draft.receptor.contribuyente === false}">No contribuyente</button></div>
        <div class="ayuda">No está en el padrón: elige su condición. Por defecto es «No contribuyente» para cédulas (V, E, P) y «Contribuyente» para J y G.</div>` : ''}
    </div>
    ${ctaHtml(app, st, F.calcular(st.draft, { tipo }), { atras: false, boton: '<button type="button" class="btn" data-act="sig">Continuar</button>' })}`;
}

function borradorHtml(b) {
  const f = fechaCorta(String(b.fecha).slice(0, 10));
  return `<div class="banner banner-borrador"><span class="banner-ic">${ico('nota')}</span><span class="banner-t">Tienes un borrador del ${esc(f)}<small>${esc(b.draft?.receptor?.nombre || 'Sin cliente')} · ${b.draft?.items?.length ?? 0} ítem(s)</small>
    <span class="banner-acc"><button type="button" class="btn chico" data-act="recuperar">Recuperar</button><button type="button" class="btn chico linea" data-act="descartar">Descartar</button></span></span></div>`;
}

function paso2(app, st, tipo, c) {
  const d = st.draft, ext = isForeign(d.moneda), formal = tipo === 'FORMAL', dp = st.despacho;
  const errItems = c.errores.filter(e => /ítem|Agrega|promoci|bien/i.test(e));
  return `${progreso(st)}
    <div class="banner banner-cliente"><span class="banner-ic">${ico('perfil')}</span><span class="banner-t">Estás facturando a<small><b>${esc(d.receptor.nombre)}</b> · <span class="rif">${esc(F.formatearRif(d.receptor.rif))}</span></small></span>
      ${dp ? '' : '<button type="button" class="btn chico linea" data-act="cambiar-cliente">Cambiar</button>'}</div>
    ${dp ? `<div class="aviso"><b>Ref. ${esc(etiquetaDp(dp))} Nº ${esc(dp.numero)} de fecha ${esc(fechaCorta(String(dp.fechaEmision).slice(0, 10)))}.</b> Los ítems vienen del documento: descripción y cantidad quedan bloqueadas; el precio sí se edita.</div>
      ${periodoCerrado(app, dp) ? `<label class="casilla aviso warn" style="margin:8px 0"><input type="checkbox" data-in="periodo" ${st.periodoOk ? 'checked' : ''}><span><b>El documento es de un período ya cerrado.</b> Confirmo que quiero facturarlo ahora.</span></label>` : ''}` : ''}
    <div class="seccion-cab"><div class="sec" style="margin:18px 0 8px">Ítems</div>
      <div class="moneda"><span>Moneda</span><button type="button" class="moneda-btn" data-act="elegir-moneda" aria-haspopup="dialog" aria-label="Moneda de la factura: ${esc(nombreMoneda(d.moneda))}. Cambiar">${d.moneda === 'BS' ? 'Bs.' : esc(d.moneda)}${ico('abajo', 'width="16" height="16"')}</button></div></div>
    ${ext ? `<div class="aviso">${esc(rateBadge(d.moneda, rateOf(d.moneda)))}. Escribe los precios en ${esc(d.moneda)}: en la factura viajan en bolívares (precio × tasa, al céntimo).</div>` : ''}
    ${d.items.map((it, i) => itemHtml(st, it, i, c, formal)).join('') || '<div class="card vacio">Aún no hay ítems.</div>'}
    ${dp ? '' : `<div class="acciones dos" style="margin-bottom:12px">
      <button type="button" class="btn sec2" data-act="agregar">${ico('plus')} Otro ítem</button>
      <button type="button" class="btn sec2" data-act="catalogo">${ico('catalogo')} Del catálogo</button></div>`}
    <div class="card"><h2>Promociones <button type="button" class="btn chico sec2" data-act="promo">${ico('plus')} Agregar</button></h2>
      <p class="sub" style="margin:0">Un regalo se factura como un bien a su precio con su IVA normal; una línea negativa rebaja el total a pagar sin reducir el IVA.</p>
      ${d.promociones.map((p, i) => `<div class="promo-linea"><span>${esc(p.descripcion)}</span><span class="num">− Bs. ${esc(p.monto)} <button type="button" class="btn chico linea" data-act="quitar-promo" data-i="${i}" aria-label="Quitar promoción" style="min-height:28px;padding:0 8px">${ico('cerrar', 'width="12" height="12"')}</button></span></div>`).join('')}
    </div>
    ${dp ? '' : `<button type="button" class="btn sec2 borrador-btn" data-act="borrador">${ico('nota')} Guardar como borrador</button>`}
    ${ctaHtml(app, st, c, { boton: '<button type="button" class="btn" data-act="sig">Continuar</button>' })}`;
}

function paso3(app, st, tipo, c) {
  const tp = F.TIPOS[tipo];
  const accion = st.tipoDoc === 'PROFORMA' ? 'Guardar proforma' : 'Firmar y emitir';
  return `${progreso(st)}
    <button type="button" class="tipo-linea" data-act="ayuda-tipo" aria-label="Tipo de contribuyente: ${esc(tp.nombre)}. Ver explicación">Tipo de contribuyente: <b>${esc(tp.nombre)}</b> ${ico('info', 'width="16" height="16"')}</button>
    ${pagoHtml(st, c, tipo)}
    ${resumenHtml(c, st, tipo)}
    ${revisionHtml(st, c)}
    ${st.despacho ? '' : `<button type="button" class="btn sec2 borrador-btn" data-act="borrador">${ico('nota')} Guardar como borrador</button>`}
    ${ctaHtml(app, st, c, { boton: `<button type="button" class="btn dos-lineas" data-act="emitir"><span>${accion}</span><small class="num">${money(c.totalPagar)}</small></button>` })}`;
}

const periodoCerrado = (app, dp) => String(dp.fechaEmision).slice(0, 7) < new Date(app.hoy().getTime() - 4 * 3600e3).toISOString().slice(0, 7);

/* ---------- firma (simulada) ---------- */
function hojaFirma(app, alFirmar) {
  if (bloqueoCertificado(app)) return;
  const f = { pin: '', error: '', cerrada: false, ocupada: false };
  const etiqueta = estado(app).tipoDoc === 'PROFORMA' ? 'Proforma guardada' : 'Factura emitida';
  const terminar = (a, r) => { if (f.ocupada) return; f.ocupada = true; confirmarConRostro(document.getElementById('telefono'), { final: etiqueta }, () => { a.cerrarHoja(); alFirmar(r); }); };
  const html = () => {
    const bloq = firma.bloqueadoHasta();
    return `<p class="sub" style="margin:0 0 12px">Para emitir el documento firma con tu certificado de facturación. Es una demostración: no tiene validez fiscal.</p>
      ${bloq ? `<div class="aviso mal">La firma está bloqueada por intentos fallidos hasta ${esc(bloq.slice(11, 16))}. Usa «Firmar con rostro o huella».</div>` : `<label class="campo"><span>PIN de firma</span><input type="password" data-f="pin" data-in="pin" value="${esc(f.pin)}" autocomplete="off" placeholder="Tu PIN" ${f.error ? 'class="malo"' : ''}></label>
      ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : `<div class="ayuda">PIN de la cuenta de demostración: <b>${esc(PIN_DEMO)}</b>. Tras 5 fallos se bloquea 15 minutos.</div>`}`}
      <div class="acciones" style="margin-top:14px">
        ${bloq ? '' : '<button type="button" class="btn" data-act="firmar-pin">Firmar con PIN</button>'}
        <button type="button" class="btn sec2" data-act="firmar-app">${ico('escanear')} Firmar con rostro o huella</button></div>
      <p class="sub" style="margin:10px 0 0;text-align:center">Confirmarás con tu rostro o tu huella.</p>`;
  };
  app.hoja({
    titulo: 'Firmar y emitir', html, alCerrar: () => { f.cerrada = true; },
    entrada: { pin: (a, el) => { f.pin = el.value; } },
    act: {
      'firmar-pin': a => { try { terminar(a, firma.verificarPin(f.pin)); } catch (e) { f.error = e.message; a.refrescarHoja(); } },
      'firmar-app': a => terminar(a, firma.simulada()),
    },
  });
}

function emitir(app, firmaDatos) {
  const st = estado(app);
  try {
    const extra = { firma: firmaDatos };
    if (st.despacho) {
      const dp = st.despacho;
      app.despachos?.citar?.({ despachoReferido: dp.id, items: st.draft.items.map(i => ({ descripcion: i.descripcion, cantidad: Number(String(i.cantidad).replace(/\./g, '').replace(',', '.')) })) });
      extra.refDespacho = { id: dp.id, tipo: dp.tipo, etiqueta: etiquetaDp(dp), numero: dp.numero, fecha: dp.fechaEmision };
    }
    const doc = app.store.emitirFactura(st.draft, { extra });
    if (st.despacho) app.despachos?.alFacturar?.(st.despacho.id, doc);
    borrarBorrador(app); app.s.fact = null;
    app.toast(`Factura ${doc.numero} emitida y firmada`);
    app.ir(`#/doc/${doc.id}`);
  } catch (e) { app.toast(e.message, true); }
}

/** Entrada desde el escáner QR: arranca una factura con el RIF leído y lo consulta. */
export function facturarConRif(app, rif) {
  app.s.fact = null;
  const st = estado(app), [tipo, num] = partirRif(rif);
  st.tipoRif = tipo; st.numRif = num; st.paso = 1;
  app.ir('#/factura/nueva');
  setTimeout(() => consultar(app), 0);
}

/** «Cobrar»: una sola hoja con lo mínimo (cliente, concepto, monto y alícuota). Prepara la factura y te deja en «Pago y firma» (paso 3). */
export function cobrarRapido(app) {
  const f = { rif: '', concepto: 'Venta de mercancía', monto: '', alicuota: 'G', error: '' };
  app.hoja({
    titulo: 'Cobrar',
    html: () => `<p class="sub" style="margin:0 0 12px">Cobro rápido de un solo concepto. Después eliges la forma de pago y firmas.</p>
      <label class="campo"><span>RIF o cédula del cliente</span><input type="text" data-f="cr" data-in="crif" value="${esc(f.rif)}" placeholder="J-40123456-7 o V-12345678" autocomplete="off" autocapitalize="characters"></label>
      <label class="campo"><span>Concepto</span><input type="text" data-f="cc" data-in="cconcepto" maxlength="120" value="${esc(f.concepto)}" autocomplete="off"></label>
      <label class="campo"><span>Monto sin IVA (Bs.)</span><input type="text" inputmode="decimal" data-f="cm" data-in="cmonto" value="${esc(f.monto)}" placeholder="0,00"></label>
      <div class="sub">Alícuota</div>
      <div class="alic" role="group" aria-label="Alícuota">${F.ALICUOTAS.map(a => `<button type="button" data-act="calic" data-a="${a}" aria-pressed="${f.alicuota === a}">${esc(F.ETIQUETA_CORTA[a])}</button>`).join('')}</div>
      ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : ''}
      <div class="acciones" style="margin-top:14px"><button type="button" class="btn" data-act="cseguir">Cobrar</button></div>`,
    entrada: { crif: (a, el) => { f.rif = el.value; }, cconcepto: (a, el) => { f.concepto = el.value; }, cmonto: (a, el) => { f.monto = el.value; } },
    act: {
      calic: (a, el) => { f.alicuota = el.dataset.a; a.refrescarHoja(); },
      cseguir: a => {
        const rif = f.rif.trim().toUpperCase().replace(/\s/g, ''), [tipo, num] = partirRif(rif.includes('-') ? rif : rif.replace(/^([VEJGP])(\d+)$/, '$1-$2'));
        if (!rifPartes(tipo, num).ok) { f.error = 'Escribe el RIF con su dígito final (J-40123456-7) o la cédula (V-12345678).'; return a.refrescarHoja(); }
        if (!f.concepto.trim()) { f.error = 'Escribe el concepto.'; return a.refrescarHoja(); }
        if (!(F.parseAmount(f.monto) > 0n)) { f.error = 'El monto debe ser mayor que 0.'; return a.refrescarHoja(); }
        a.cerrarHoja(); a.s.fact = null; const st = estado(a);
        st.tipoDoc = 'FACTURA'; st.tipoRif = tipo; st.numRif = num; st.paso = 1;
        st.draft.items = [{ ...nuevoItem(st), descripcion: f.concepto.trim(), precio: f.monto.trim(), alicuota: f.alicuota }];
        a.ir('#/factura/nueva');
        setTimeout(() => consultar(a, () => { sigue(a, st); if (st.paso === 2) sigue(a, st); }), 0);
      },
    },
  });
}

/** Entrada desde Despachos: «Generar factura» lleva cliente e ítems del documento al paso 2. */
export function facturarDesdeDespacho(app, d) {
  app.s.fact = null;
  const st = estado(app), [tipo, num] = partirRif(d.destinatario?.rif);
  st.tipoDoc = 'FACTURA'; st.tipoRif = tipo; st.numRif = num; st.paso = 2; st.despacho = d;
  const p = rifPartes(tipo, num);
  st.draft.receptor = { rif: p.ok ? p.rif : String(d.destinatario?.rif ?? ''), nombre: d.destinatario?.nombre ?? '', contribuyente: tipo === 'J' || tipo === 'G' };
  st.cliente = { estado: 'ok' };
  st.draft.items = (d.lineas ?? []).map(l => ({ ...nuevoItem(st), descripcion: l.descripcion, cantidad: String(l.cantidad).replace('.', ','), precio: Number(l.precioUnitario) > 0 ? Number(l.precioUnitario).toFixed(2).replace('.', ',') : '', alicuota: 'G', bloq: true }));
  app.ir('#/factura/nueva');
}

const sigue = (app, st) => {
  if (st.paso === 1) {
    st.intento = true;
    const p = rifPartes(st.tipoRif, st.numRif);
    if (!p.ok) { st.foco = true; return app.render(); }
    if (st.cliente.estado !== 'ok' && st.cliente.estado !== 'no') { consultar(app, () => sigue(app, st)); return; }
    if (!st.draft.receptor.nombre.trim()) { st.foco = true; return app.render(); }
    st.intento = false; st.paso = 2; if (!st.draft.items.length) st.draft.items.push(nuevoItem(st));
    return app.render();
  }
  if (st.paso === 2) {
    st.intento = true;
    const c = F.calcular(st.draft, { tipo: app.store.perfil.tipo });
    if (c.errores.filter(e => /ítem|Agrega|promoci|bien/i.test(e)).length) { st.foco = true; return app.render(); }
    if (st.despacho && periodoCerrado(app, st.despacho) && !st.periodoOk) { app.toast('Confirma que quieres facturar un documento de un período cerrado.', true); return; }
    st.intento = false; st.paso = 3; return app.render();
  }
};

function consultar(app, despues) {
  const st = estado(app), p = rifPartes(st.tipoRif, st.numRif);
  clearTimeout(timerRif);
  if (!p.ok) { st.cliente = { estado: 'idle' }; return app.render(); }
  st.cliente = { estado: 'buscando' }; app.render();
  setTimeout(() => {
    const r = consultarRif(st.tipoRif, st.numRif);
    st.draft.receptor.rif = p.rif;
    if (r) { st.draft.receptor.nombre = r.nombre; st.draft.receptor.contribuyente = st.tipoRif === 'J' || st.tipoRif === 'G'; st.cliente = { estado: 'ok', domicilio: r.domicilio }; }
    else { st.draft.receptor.nombre = ''; st.draft.receptor.contribuyente = st.tipoRif === 'J' || st.tipoRif === 'G'; st.cliente = { estado: 'no' }; }
    app.render(); despues?.();
  }, 900);   // demostración: la consulta tarda lo bastante para ver el indicador de carga (con internet lento tarda más)
}

function cambiarCant(app, el, d) {
  const it = item(estado(app), el.dataset.k); if (!it) return;
  const v = Number(String(it.cantidad).replace(/\./g, '').replace(',', '.')) || 0, n = Math.max(d < 0 ? (v > 1 ? v - 1 : v) : v + 1, 0);
  it.cantidad = String(Number.isInteger(n) ? n : n.toFixed(2)).replace('.', ',');
  app.render();
}

export default {
  tab: 'facturar',
  atras: () => '#/facturar',
  sinTitulo: true,
  paso(app) { const st = estado(app); return { eyebrow: `Paso ${st.paso} de 3`, titulo: st.tipoDoc === 'PROFORMA' ? 'Nueva proforma' : 'Nueva factura', n: st.paso, total: 3, atras: st.paso === 1 ? '#/facturar' : 'atras-paso' }; },
  titulo: app => (estado(app).tipoDoc === 'PROFORMA' ? 'Nueva proforma' : 'Nueva factura'),
  html(app) {
    const st = estado(app), tipo = app.store.perfil.tipo, c = F.calcular(st.draft, { tipo });
    return st.paso === 1 ? paso1(app, st, tipo) : st.paso === 2 ? paso2(app, st, tipo, c) : paso3(app, st, tipo, c);
  },
  entrada: {
    numrif: (app, el, ev) => {
      const st = estado(app); st.numRif = el.value.replace(/[^\d-]/g, '');
      if (el.value !== st.numRif) el.value = st.numRif;
      const hubo = st.cliente.estado !== 'idle';
      if (hubo) { if (st.cliente.estado === 'ok') st.draft.receptor.nombre = ''; st.cliente = { estado: 'idle' }; }
      const bc = document.querySelector('[data-act="consultar-rif"]'); if (bc) bc.disabled = !rifPartes(st.tipoRif, st.numRif).ok;
      clearTimeout(timerRif);
      if (ev.type === 'change') return consultar(app);
      timerRif = setTimeout(() => consultar(app), 700);
      if (hubo) app.render();
    },
    nombre: (app, el) => { estado(app).draft.receptor.nombre = el.value; },
    desc: (app, el) => { item(estado(app), el.dataset.k).descripcion = el.value; app.render(); },
    cant: (app, el) => { item(estado(app), el.dataset.k).cantidad = el.value; app.render(); },
    precio: (app, el) => {
      const st = estado(app), it = item(st, el.dataset.k), m = st.draft.moneda;
      if (isForeign(m)) { const r = priceFromForeign(el.value, m, rateOf(m)); it.precioDivisa = el.value; it.precio = r.precio; } else it.precio = el.value;
      app.render();
    },
    regalo: (app, el) => { item(estado(app), el.dataset.k).regalo = el.checked; app.render(); },
    periodo: (app, el) => { estado(app).periodoOk = el.checked; },
    dias: (app, el) => { const p = estado(app).draft.pago; p.diasCredito = el.value.replace(/\D/g, '').slice(0, 3); el.value = p.diasCredito; app.render(); },
    pmonto: (app, el) => { estado(app).draft.pago.lineas[Number(el.dataset.i)].monto = el.value; app.render(); },
  },
  act: {
    'elegir-moneda': app => {
      const st = estado(app);
      hojaMoneda(app, { titulo: 'Moneda de la factura', actual: st.draft.moneda, opciones: CURRENCY_OPTIONS, alElegir: c => { st.draft.moneda = c; st.draft.items = repriceItems(st.draft.items, c); if (isForeign(c)) st.draft.referencia = c; app.render(); } });
    },
    forma: (app, el) => { const st = estado(app), p = st.draft.pago, v = el.dataset.v; if (p.formaPago === v) return; p.formaPago = v; if (!F.mediosDe(v).includes(p.medioPago)) { p.medioPago = F.medioPorDefecto(v); p.banco = ''; } p.lineas = [{ divisa: p.lineas[0]?.divisa ?? 'USD', monto: '' }]; st.draft.referencia = p.lineas[0].divisa; app.render(); },
    medio: (app, el) => { const p = estado(app).draft.pago; p.medioPago = el.dataset.v; if (!F.medioLlevaBanco(p.medioPago)) p.banco = ''; app.render(); },
    'elegir-banco': app => { const p = estado(app).draft.pago; hojaBanco(app, p.banco, b => { p.banco = b; app.render(); }); },
    condicion: (app, el) => { estado(app).draft.pago.condicionPago = el.dataset.v; app.render(); },
    'dias-q': (app, el) => { estado(app).draft.pago.diasCredito = el.dataset.v; app.render(); },
    'elegir-pdivisa': (app, el) => {
      const st = estado(app), i = Number(el.dataset.i), l = st.draft.pago.lineas[i], otras = new Set(st.draft.pago.lineas.filter((_, k) => k !== i).map(x => x.divisa));
      hojaMoneda(app, { titulo: 'Divisa del pago', actual: l.divisa, opciones: DIVISAS.filter(o => !otras.has(o.code)), alElegir: c => { l.divisa = c; if (i === 0) st.draft.referencia = c; app.render(); } });
    },
    tipodoc: (app, el) => { estado(app).tipoDoc = el.dataset.v; app.render(); },
    tiporif: (app, el) => { const st = estado(app); st.tipoRif = el.dataset.v; st.cliente = { estado: 'idle' }; st.draft.receptor.nombre = ''; app.render(); if (st.numRif) consultar(app); },
    contrib: (app, el) => { estado(app).draft.receptor.contribuyente = el.dataset.v === '1'; app.render(); },
    sig: app => sigue(app, estado(app)),
    'consultar-rif': app => consultar(app),
    'qr-campo': app => escanearCampo(app, { tipo: 'rif', alLeer: rif => { const st = estado(app), [tipo, num] = partirRif(rif); st.tipoRif = tipo; st.numRif = num; st.cliente = { estado: 'idle' }; app.render(); setTimeout(() => consultar(app), 0); } }),
    'atras-paso': app => { const st = estado(app); st.paso = Math.max(1, st.paso - 1); st.intento = false; app.render(); },
    'cambiar-cliente': app => { const st = estado(app); st.paso = 1; app.render(); const n = document.querySelector('[data-f="nr"]'); n?.focus(); n?.select?.(); },
    agregar: app => { const st = estado(app); st.draft.items.push(nuevoItem(st)); app.render(); },
    quitar: (app, el) => { const st = estado(app), k = Number(el.dataset.k); st.draft.items = st.draft.items.filter(i => i.key !== k); st.draft.promociones = st.draft.promociones.filter(p => p.itemKey !== k); app.render(); },
    'cant-menos': (app, el) => cambiarCant(app, el, -1), 'cant-mas': (app, el) => cambiarCant(app, el, 1),
    alic: (app, el) => { item(estado(app), el.dataset.k).alicuota = el.dataset.a; app.render(); },
    'usar-sug': (app, el) => { item(estado(app), el.dataset.k).alicuota = el.dataset.a; app.render(); },
    'usar-cat': (app, el) => {
      const it = item(estado(app), el.dataset.k), r = F.REGLAS.find(x => x.categoria === el.dataset.c);
      it.alicuota = F.alicuotaDeCategoria(r, it.precio).alicuota;
      if (!it.descripcion.trim()) it.descripcion = r.categoria;
      app.render();
    },
    'otra-divisa': app => { const st = estado(app), usadas = new Set(st.draft.pago.lineas.map(l => l.divisa)); const o = DIVISAS.find(x => !usadas.has(x.code)); if (o) st.draft.pago.lineas.push({ divisa: o.code, monto: '' }); app.render(); },
    'quitar-pago': (app, el) => { const st = estado(app); st.draft.pago.lineas.splice(Number(el.dataset.i), 1); st.draft.referencia = st.draft.pago.lineas[0]?.divisa ?? 'USD'; app.render(); },
    'ayuda-tipo': app => app.hoja({ titulo: 'Tipo de contribuyente', html: () => `<p class="sub">El tipo sale del perfil del emisor y gobierna la factura:</p>
      ${Object.entries(F.TIPOS).map(([k, v]) => `<div class="radio-card" ${k === app.store.perfil.tipo ? 'aria-pressed="true"' : ''}><b>${esc(v.nombre)}</b><span class="sub">${esc(v.detalle)}</span></div>`).join('')}
      <div class="acciones" style="margin-top:10px"><button type="button" class="btn sec2" data-ir="#/perfil">Cambiar en Perfil</button></div>` }),
    recuperar: app => {
      const b = leerBorrador(app), st = estado(app); if (!b) return;
      Object.assign(st, { draft: b.draft, tipoDoc: b.tipoDoc, tipoRif: b.tipoRif, numRif: b.numRif, sig: b.sig, paso: b.paso ?? 2, cliente: b.cliente ?? { estado: 'ok' } });
      app.render(); app.toast('Borrador recuperado');
    },
    descartar: app => { borrarBorrador(app); app.render(); app.toast('Borrador descartado'); },
    borrador: app => { const st = estado(app); const ok = guardarBorrador(app, st); app.toast(ok ? 'Borrador guardado en este dispositivo' : 'No se pudo guardar el borrador', !ok); },
    catalogo: app => {
      app.hoja({
        titulo: 'Elegir del catálogo',
        html: () => (app.store.combos.length ? `<div class="sec" style="margin-top:0">Combos</div>${app.store.combos.map(k => `<button type="button" class="menu-fila" data-act="combo-add" data-id="${k.id}"><span class="ic">${ico('catalogo')}</span><span><b>${esc(k.nombre)}</b><span class="sub">${k.componentes.length} productos · se agregan como líneas</span></span>${ico('plus', 'class="chev" width="18" height="18"')}</button>`).join('')}<div class="sec">Productos</div>` : '') + (app.store.catalogo.length
          ? app.store.catalogo.map(x => `<button type="button" class="menu-fila" data-act="cat-add" data-id="${x.id}"><span class="ic">${ico('catalogo')}</span><span><b>${esc(x.nombre)}</b><span class="sub">${esc(precioEtq(x))} · ${esc(alic(x.alicuota))}</span></span>${ico('plus', 'class="chev" width="18" height="18"')}</button>`).join('')
          : '<div class="vacio">Tu catálogo está vacío. Agrégalo desde Más → Catálogo.</div>'),
        act: {
          'combo-add': (a, el) => {
            const k = a.store.combos.find(c => c.id === el.dataset.id), st = estado(a), m = st.draft.moneda;
            const aBs = x => (!x.precio ? '' : x.moneda === 'USD' || x.moneda === 'EUR' ? priceFromForeign(x.precio, x.moneda, rateOf(x.moneda)).precio : x.precio);
            const lineas = expandir(k, a.store.catalogo, '1', aBs).map(l => { const it = { ...nuevoItem(st), ...l }; return isForeign(m) ? repriceItems([it], m)[0] : it; });
            if (st.draft.items.length === 1 && !st.draft.items[0].descripcion && !st.draft.items[0].precio) st.draft.items.length = 0;
            st.draft.items.push(...lineas); a.cerrarHoja(); a.render(); a.toast(`Combo agregado: ${lineas.length} líneas`);
          },
          'cat-add': (a, el) => {
            const x = a.store.catalogo.find(c => c.id === el.dataset.id), st = estado(a), m = st.draft.moneda;
            const enBs = !x.precio ? '' : x.moneda === 'USD' || x.moneda === 'EUR' ? priceFromForeign(x.precio, x.moneda, rateOf(x.moneda)).precio : x.precio;   // dólares/euros → Bs. a la tasa BCV
            const it = { ...nuevoItem(st), descripcion: x.nombre, precio: enBs, alicuota: x.alicuota };
            st.draft.items.push(isForeign(m) ? repriceItems([it], m)[0] : it);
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
      if (c.errores.length) { st.foco = true; app.render(); return app.toast(c.errores[0], true); }
      if (st.tipoDoc === 'PROFORMA') {
        try { const doc = app.store.guardarProforma(st.draft); borrarBorrador(app); app.s.fact = null; app.toast(`Proforma ${doc.numero} registrada`); app.ir(`#/doc/${doc.id}`); } catch (e) { app.toast(e.message, true); }
        return;
      }
      hojaFirma(app, datos => emitir(app, datos));
    },
  },
  montar(app) {
    const st = estado(app);
    if (st.foco) { st.foco = false; const n = document.querySelector('#vista .malo, #vista .err'); if (n) { n.scrollIntoView({ block: 'center' }); n.focus?.({ preventScroll: true }); } }
  },
};
