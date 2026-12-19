/* Piezas compartidas de las pantallas de Despachos: formatos, etiquetas, el documento (detalle y vista previa) y la barra de «Deshacer». */
import { esc, ico, fechaCorta, hora } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { DPC_MOTIVOS, dpcTotales, dpcPesoLinea, dpcSubtotal } from '../lib/despacho-core.js';
import { tipoVehiculoEtq } from '../lib/despachos-form.js';
/** Bloque de hasta tres líneas (la primera en negrita): vehículo = tipo · marca y modelo · placa y N.º de transporte; conductor = nombre · identificación y licencia · contacto. */
const lineas = ls => ls.filter(Boolean).map((t, i) => `<div class="dp-lin${i ? '' : ' dp-lin1'}">${esc(t)}</div>`).join('');

/* ---------- formatos ---------- */
const nf = (min, max) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: min, maximumFractionDigits: max });
const NF_QTY = nf(0, 6), NF_PESO = nf(2, 3);
export const qty = n => NF_QTY.format(Number(n) || 0);
export const pesoTxt = n => NF_PESO.format(Number(n) || 0);
export const monto = n => F.fmt(n);
const PR = new Intl.PluralRules('es');
/** plural(1, 'despacho', 'despachos') → «despacho»; plural(0 | 2 | …) → «despachos». */
export const plural = (n, uno, otros) => (PR.select(n) === 'one' ? uno : otros);
export const contar = (n, uno, otros) => `${qty(n)} ${plural(n, uno, otros)}`;
export const norm = s => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- etiquetas ---------- */
export const TIPOS = {
  ORDEN_ENTREGA: { label: 'Orden de entrega', plural: 'Órdenes de entrega', clase: 'fac', articulo: 'la' },
  GUIA_DESPACHO: { label: 'Guía de despacho', plural: 'Guías de despacho', clase: 'dp-gd', articulo: 'la' },
};
export const MOTIVOS = DPC_MOTIVOS;
export const badgeTipo = d => `<span class="badge ${TIPOS[d.tipo].clase}">${TIPOS[d.tipo].label}</span>`;
export const FACT_ETQ = { PENDIENTE: ['nd', 'Pendiente por facturar'], FACTURADA: ['nc', 'Facturada'], NO_APLICA: ['prf', 'No se factura'] };
export function estadoBadges(d) {
  if (d.vigencia === 'ANULADA') return '<span class="badge anulado">Anulada</span>';
  const [c, t] = FACT_ETQ[d.facturacion] ?? FACT_ETQ.NO_APLICA;
  return `<span class="badge ${c}">${t}</span>`;
}
export const motivoTexto = d => `${MOTIVOS[d.motivo] ?? d.motivo ?? '—'}${d.motivoDescripcion ? `: ${d.motivoDescripcion}` : ''}`;
// Texto de la relación con la factura (igual que en el portal).
export const textoFactura = d => (d.factura
  ? (d.origenFactura ? `Entrega de la factura Nº ${d.factura.numero} · control ${d.factura.numeroControl ?? '—'} · ${fechaCorta(d.factura.fechaEmision)}` : `Facturada en la factura Nº ${d.factura.numero} del ${fechaCorta(d.factura.fechaEmision)}`)
  : d.vigencia === 'ANULADA' ? 'No aplica (documento anulado)' : d.facturacion === 'NO_APLICA' ? 'No aplica (traslado sin venta)' : 'Pendiente: la factura debe indicar el número y la fecha de este documento');
export const rotulo = d => `${TIPOS[d.tipo].label} Nº ${d.numero} del ${fechaCorta(d.fechaEmision)}`;

/* ---------- el documento (mismo contenido en el detalle y en la vista previa) ---------- */
export const LEYENDA_NORMA = 'Este documento no da derecho a crédito fiscal. Emitido conforme a las Providencias Administrativas SNAT/2011/00071 y SNAT/2024/000102.';
const LEYENDA_CONTROL = 'El número de control lo asigna el Sistema de Facturación Electrónica del SENIAT.';
const LEYENDAS = ['Este documento debe acompañar la mercancía durante todo el traslado (impreso o en formato digital verificable).', 'No genera débito fiscal ni se registra en el Libro de Ventas.'];
const LEYENDA_PRECIOS = 'Este documento no da derecho a crédito fiscal ni sustituye la factura.';
const dato = (k, v) => `<div class="dp-dato"><span>${k}</span><b>${esc(v || '—')}</b></div>`;

export function documentoHtml(doc) {
  const t = TIPOS[doc.tipo], tr = doc.transporte ?? {}, tot = dpcTotales(doc), ls = doc.lineas ?? [];
  const conPeso = ls.some(l => dpcPesoLinea(l) > 0), anulada = doc.vigencia === 'ANULADA';
  const items = ls.map(l => {
    const p = dpcPesoLinea(l);
    const sub = [conPeso ? `Peso ${p ? `${pesoTxt(p)} kg` : '—'}` : '', doc.conPrecios && l.precioUnitario ? `Bs. ${monto(l.precioUnitario)} c/u` : ''].filter(Boolean).join(' · ');
    return `<li><span class="dp-q"><b class="num">${qty(l.cantidad)}</b><small>${esc(l.unidad)}</small></span>
      <span class="dp-d"><span class="dp-desc">${esc(l.descripcion)}</span>${sub ? `<span class="sub num">${esc(sub)}</span>` : ''}</span>
      ${doc.conPrecios ? `<span class="dp-m num">${l.precioUnitario ? `Bs. ${monto(dpcSubtotal(l))}` : '—'}</span>` : ''}</li>`;
  }).join('');
  return `<article class="doc-papel dp-doc" aria-label="${esc(t.label)}">
    <div class="enc"><div><h2>${esc(t.label.toUpperCase())}</h2><div class="sub">${doc.numero ? `Nº <b class="nro">${esc(doc.numero)}</b>` : 'Nº se asigna al emitir'}</div></div><div>${anulada ? '<span class="badge anulado">Anulada</span>' : ''}</div></div>
    ${anulada ? `<div class="aviso mal"><b>Anulada</b>${doc.motivoAnulacion ? `: ${esc(doc.motivoAnulacion)}` : ''}</div>` : ''}
    <div class="dp-meta">
      ${dato('Nº de control', doc.numeroControl ?? 'se asigna al emitir')}
      ${dato('Fecha de emisión', fechaCorta(doc.fechaEmision))}
      ${dato('Hora de emisión', hora(doc.fechaEmision))}
      ${doc.factura ? dato('Factura asociada', `Nº ${doc.factura.numero} del ${fechaCorta(doc.factura.fechaEmision)}`) : ''}
    </div>
    <section class="dp-caja" aria-label="Emisor"><h3 class="dp-et">Emisor</h3>${dato('Nombre o razón social', doc.emisor?.nombre)}${dato('RIF / CI', doc.emisor?.rif)}${dato('Domicilio fiscal', doc.emisor?.domicilio)}</section>
    <section class="dp-caja" aria-label="Destinatario"><h3 class="dp-et">Destinatario</h3>${dato('Nombre o razón social', doc.destinatario?.nombre)}${dato('RIF / CI', doc.destinatario?.rif)}${dato('Dirección de destino', doc.direccionDestino)}</section>
    <section class="dp-caja" aria-label="Traslado, vehículo y conductor">
      <h3 class="dp-et">Traslado</h3>${dato('Motivo del traslado', motivoTexto(doc))}${dato('Factura', textoFactura(doc))}
      <h3 class="dp-et dp-et2">Vehículo</h3>${lineas([tipoVehiculoEtq(tr.tipoVehiculo) || tr.vehiculo, [tr.marca, tr.modelo].filter(Boolean).join(' '), [tr.placa && `Placa ${tr.placa}`, tr.numeroTransporte && `N.º de transporte ${tr.numeroTransporte}`].filter(Boolean).join(' · ')])}
      <h3 class="dp-et dp-et2">Conductor</h3>${lineas([tr.conductorNombre, [tr.conductorCedula, tr.licencia].filter(Boolean).join(' - '), tr.contacto && `Contacto ${tr.contacto}`])}
    </section>
    <h3 class="dp-et dp-et3">Ítems trasladados</h3>
    <ul class="dp-items" aria-label="Ítems trasladados">${items || '<li class="dp-vacio">Sin ítems todavía.</li>'}</ul>
    <div class="dp-tot">
      <div class="fila"><span class="k">Total de unidades</span><span class="v num">${qty(tot.unidades)}</span></div>
      ${conPeso ? `<div class="fila"><span class="k">Peso total</span><span class="v num">${pesoTxt(tot.pesoKg)} kg</span></div>` : ''}
      ${doc.conPrecios ? `<div class="fila total"><span class="k">Total referencial</span><span class="v num">Bs. ${monto(tot.total)}</span></div><div class="leyenda formal">${LEYENDA_PRECIOS}</div>`
        : '<div class="leyenda">Documento sin precios ni IVA: solo ampara el traslado de los ítems.</div>'}
    </div>
    <div class="dp-pie">
      <div class="leyenda"><b>${LEYENDA_NORMA}</b></div>
      <div class="leyenda"><b>${doc.firma ? 'DOCUMENTO EMITIDO ELECTRÓNICAMENTE · NO REQUIERE SELLO HÚMEDO' : 'Vista previa: documento sin emitir'}</b></div>
      ${doc.firma ? `<div class="leyenda">Firmado por ${esc(doc.firma.firmante)} el ${fechaCorta(doc.firma.fecha)} ${hora(doc.firma.fecha)} · ${esc(doc.firma.certificado)}</div>` : ''}
      ${doc.huella ? `<div class="leyenda dp-huella">Huella (SHA-256): ${esc(doc.huella)}</div>` : ''}
      <div class="leyenda">${LEYENDA_CONTROL}</div>
      ${LEYENDAS.map(x => `<div class="leyenda">${x}</div>`).join('')}
      ${(doc.leyendas ?? []).map(x => `<div class="leyenda">${esc(x)}</div>`).join('')}
    </div>
  </article>`;
}

/* ---------- barra flotante «Deshacer» (anulación con 15 s) ---------- */
const ligadas = new WeakSet();
export const enRutaDespacho = () => /^#\/despacho/.test(location.hash);
/** Crea (una sola vez) la barra que cuenta los 15 s de una anulación. Persiste mientras se navega; al terminar, la anulación queda firme. */
export function ligarBarra(app) {
  const api = app.despachos;
  if (!api || ligadas.has(api) || typeof document === 'undefined') return;
  const tel = document.getElementById('telefono');
  if (!tel) return;
  ligadas.add(api);
  const el = document.createElement('div');
  el.className = 'dp-barra'; el.id = 'dp-barra'; el.hidden = true; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  tel.appendChild(el);
  let iv = null;
  const segs = p => Math.max(0, Math.ceil((p.fin - Date.now()) / 1000));
  const parar = () => { clearInterval(iv); iv = null; el.hidden = true; el.innerHTML = ''; };
  const arrancar = () => {
    const pa = api.anulacionPendiente(), pe = api.entregaPendiente?.(), p = pa ?? pe, d = p && api.obtener(p.id), entrega = !pa && !!pe;
    if (!p || !d) return parar();
    el.hidden = false; el.dataset.modo = entrega ? 'entrega' : 'anulacion';
    el.innerHTML = `<div class="dp-barra-c"><span class="dp-barra-t">${entrega ? 'Marcando como entregada' : 'Anulando'} ${esc(TIPOS[d.tipo].label.toLowerCase())} Nº <b class="nro">${esc(d.numero)}</b>. Queda firme en <b class="num" data-seg>${segs(p)} s</b></span>
      <button type="button" class="dp-deshacer" data-dp="deshacer">Deshacer</button></div><i class="dp-barra-p" style="animation-duration:${p.ms}ms"></i>`;
    clearInterval(iv);
    iv = setInterval(() => { const q = api.anulacionPendiente() ?? api.entregaPendiente?.(); const n = el.querySelector('[data-seg]'); if (q && n) n.textContent = `${segs(q)} s`; else if (!q) parar(); }, 250);
  };
  el.addEventListener('click', ev => { if (ev.target.closest('[data-dp="deshacer"]')) { if (api.entregaPendiente?.() && !api.anulacionPendiente()) api.deshacerEntrega(); else api.deshacerAnulacion(); } });
  api.suscribir(ev => {
    if (ev.tipo === 'programada') arrancar();
    else if (ev.tipo === 'deshecha') { parar(); app.toast('Anulación deshecha: el documento sigue vigente'); }
    else if (ev.tipo === 'confirmada') { parar(); app.toast('Documento anulado'); }
    else if (ev.tipo === 'error') { parar(); app.toast(ev.error?.message ?? 'No se pudo anular', true); }
    else if (ev.tipo === 'entrega-programada') arrancar();
    else if (ev.tipo === 'entrega-deshecha') { parar(); app.toast('Entrega deshecha: el documento sigue sin entregar'); }
    else if (ev.tipo === 'entrega-confirmada') { parar(); app.toast('Documento marcado como entregado'); }
    else if (ev.tipo === 'entrega-error') { parar(); app.toast(ev.error?.message ?? 'No se pudo marcar como entregado', true); }
    else return;
    if (enRutaDespacho()) app.render();
  });
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { api.confirmarAnulacion(); api.confirmarEntrega?.(); });
  arrancar();
}

export { ico };
