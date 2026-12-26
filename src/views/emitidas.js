/* Facturas emitidas (lista con filtros) y detalle imprimible con acceso a notas de crédito/débito. */
import { esc, ico, bs, bsNeg, alic, fechaCorta, hora, BADGES, estadoBadge, TITULO_DOC, segmentoDocs } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { mensajeSin } from '../lib/permisos.js';
import { bajarPdf, bajarXml } from './descargas.js';
import { abrirEscaner } from './escaner.js';
import { cobrarRapido } from './facturar.js';

const FILTROS = [['TODOS', 'Todos'], ['FACTURA', 'Facturas'], ['NOTAS', 'Notas'], ['PROFORMA', 'Proformas']];
const est = app => (app.s.emit ??= { filtro: 'TODOS', q: '' });
const coincide = (d, f) => f === 'TODOS' || (f === 'NOTAS' ? d.tipo === 'NOTA_CREDITO' || d.tipo === 'NOTA_DEBITO' : d.tipo === f);
const signo = d => (d.tipo === 'NOTA_CREDITO' ? -1 : 1);

export const emitidas = {
  tab: 'facturar',
  titulo: () => 'Facturar',
  html(app) {
    const s = est(app), q = s.q.trim().toLowerCase();
    const docs = [...app.store.docs].reverse().filter(d => coincide(d, s.filtro)
      && (!q || [d.numero, d.numeroControl, d.receptor.nombre, d.receptor.rif].some(x => String(x ?? '').toLowerCase().includes(q))));
    const crea = app.acceso.tiene('CREAR_FACTURAS'), pn = crea ? '' : ' disabled aria-describedby="sin-crear"';
    return `<div class="cta-hub"><button type="button" class="btn" data-act="nueva" data-tipo="FACTURA"${pn}>Nueva factura</button><button type="button" class="btn sec2" data-act="nueva" data-tipo="PROFORMA"${pn}>Proforma</button></div><div class="rapidas" role="group" aria-label="Emisión rápida"><button type="button" class="btn linea chico" data-act="cobrar"${pn}>${ico('billetera')} Cobrar</button><button type="button" class="btn linea chico" data-act="con-qr"${pn}>${ico('escanear')} Con QR</button><button type="button" class="btn linea chico" data-ir="#/mi-codigo">${ico('rif')} Mi código</button></div><div class="rapidas dec-entradas" role="group" aria-label="Declaraciones"><button type="button" class="btn linea chico" data-ir="#/dpp">${ico('billetera')} Aporte DPP</button><button type="button" class="btn linea chico" data-ir="#/renta">${ico('reporte')} Renta (ISLR)</button></div>${crea ? '' : `<div class="aviso" id="sin-crear" style="margin-top:10px">${esc(mensajeSin('CREAR_FACTURAS'))}</div>`}${segmentoDocs('emitidos')}<label class="campo" style="margin-top:14px"><input type="search" data-f="q" data-in="q" value="${esc(s.q)}" placeholder="Buscar por número, cliente o RIF" aria-label="Buscar documentos"></label>
      <div class="chips" style="margin-bottom:12px">${FILTROS.map(([k, t]) => `<button type="button" class="chip" data-act="filtro" data-v="${k}" aria-pressed="${s.filtro === k}">${t}</button>`).join('')}</div>
      ${docs.length ? docs.map(d => `<button type="button" class="item-doc" data-ir="#/doc/${d.id}">
        <span class="t">${esc(d.receptor.nombre)}</span><span class="m num">${bsNeg(signo(d) * d.totales.totalPagar)}</span>
        <span class="s"><span class="nro">${esc(d.numero)}</span> · ${fechaCorta(d.fechaEmision)}</span><span class="b">${BADGES[d.tipo]} ${estadoBadge(d)}${d.retencionRecibida ? ' <span class="badge ok">IVA retenido</span>' : ''}</span></button>`).join('')
        : '<div class="card vacio">No hay documentos que coincidan.</div>'}`;
  },
  entrada: { q: (app, el) => { est(app).q = el.value; app.render(); } },
  act: {
    cobrar: app => cobrarRapido(app),
    'con-qr': app => abrirEscaner(app),
    filtro: (app, el) => { est(app).filtro = el.dataset.v; app.render(); },
    nueva: (app, el) => { app.s.fact = null; app.s.tipoInicial = el.dataset.tipo; app.ir('#/factura/nueva'); },
  },
};

function tablaItems(d) {
  const sg = signo(d);
  return `<table class="tabla"><thead><tr><th>Descripción</th><th class="d">Cant.</th><th class="d">Monto</th></tr></thead><tbody>
    ${d.items.map(i => `<tr><td>${esc(i.descripcion)}<br><span class="sub">${esc(alic(i.alicuota))} · Bs. ${F.fmt(i.precio)} c/u</span></td><td class="d num">${i.cantidad}</td><td class="d num">${bsNeg(sg * i.monto)}</td></tr>`).join('')}
    ${(d.promociones ?? []).map(p => `<tr><td>${esc(p.descripcion)}</td><td class="d"></td><td class="d num neg">− Bs. ${F.fmt(p.monto)}</td></tr>`).join('')}
  </tbody></table>`;
}
function totalesHtml(d) {
  const t = d.totales, sg = signo(d), neg = sg < 0 ? '− ' : '';
  const filas = t.porAlicuota.map(g => `<div class="fila"><span class="k">Base ${esc(alic(g.alicuota))}</span><span class="v num">${neg}Bs. ${F.fmt(g.base)}</span></div>`
    + (g.iva > 0 ? `<div class="fila"><span class="k">IVA ${g.alicuota === 'A' ? '16 %' : esc(alic(g.alicuota))}</span><span class="v num">${neg}Bs. ${F.fmt(g.iva)}</span></div>` : '')
    + (g.adicional > 0 ? `<div class="fila"><span class="k">IVA 15 % adicional</span><span class="v num">${neg}Bs. ${F.fmt(g.adicional)}</span></div>` : '')).join('');
  return `${filas}
    <div class="fila"><span class="k">IVA total</span><span class="v num">${neg}Bs. ${F.fmt(t.ivaTotal)}</span></div>
    ${t.promociones > 0 ? `<div class="fila"><span class="k">Promociones</span><span class="v num neg">− Bs. ${F.fmt(t.promociones)}</span></div>` : ''}
    ${t.igtf > 0 ? `<div class="fila"><span class="k">IGTF 3 %</span><span class="v num">Bs. ${F.fmt(t.igtf)}</span></div>` : ''}
    <div class="fila total"><span class="k">Total</span><span class="v num">${sg < 0 ? `<span class="neg">− Bs. ${F.fmt(t.totalPagar)}</span>` : `Bs. ${F.fmt(t.totalPagar)}`}</span></div>`;
}

function saldoNC(app, f) {
  const c = F.consumoNC(f, app.store.docs);
  if (!c.notas.length) return '';
  const pct = c.baseFactura ? Math.min(100, Math.round(c.acreditado / c.baseFactura * 100)) : 0;
  return `<div class="card"><h2>Notas de crédito aplicadas</h2>
    ${c.notas.map(n => `<button type="button" class="item-doc" style="box-shadow:none;background:var(--gris-50)" data-ir="#/doc/${n.id}"><span class="t">${esc(n.numero)} · ${esc(F.NC_CASOS.find(x => x.value === n.tipoAjuste)?.label ?? '')}</span><span class="m num neg">− Bs. ${F.fmt(n.totales.totalPagar)}</span><span class="s">${fechaCorta(n.fechaEmision)}</span></button>`).join('')}
    <div class="fila"><span class="k">Base acreditada</span><span class="v num txt">Bs. ${F.fmt(c.acreditado)} de Bs. ${F.fmt(c.baseFactura)}</span></div>
    <div class="barra-saldo"><i style="width:${pct}%"></i></div>
    <div class="fila"><span class="k">Saldo por acreditar</span><span class="v num">Bs. ${F.fmt(c.saldo)}</span></div></div>`;
}

/** Línea de tiempo del documento: emisión y, si es factura, las notas que la afectan. Solo muestra hechos ya registrados. */
function lineaTiempo(app, d) {
  const pasos = [{ ok: true, t: `${TITULO_DOC[d.tipo]} emitida`, s: `${fechaCorta(d.fechaEmision)} · ${hora(d.fechaEmision)}` }];
  if (d.tipo === 'FACTURA') {
    for (const n of app.store.docs.filter(x => x.referencia?.id === d.id)) {
      pasos.push({ ok: true, t: `${TITULO_DOC[n.tipo]} ${n.numero}`, s: `${fechaCorta(n.fechaEmision)} · Bs. ${F.fmt(n.totales.totalPagar)}`, ir: `#/doc/${n.id}` });
    }
    if (d.estado === 'ANULADO') pasos.push({ mal: true, t: 'Anulada', s: 'La nota de crédito agotó el saldo de la factura.' });
  }
  if (d.tipo === 'PROFORMA') pasos.push(d.estado === 'CONVERTIDA' ? { ok: true, t: 'Convertida en factura', s: '', ir: `#/doc/${d.facturaId}` } : { t: 'Pendiente de convertir', s: 'Sin valor fiscal hasta convertirla en factura.' });
  return `<div class="sec no-imprimir">Seguimiento</div><ol class="linea-tiempo no-imprimir">${pasos.map(p => {
    const cuerpo = `<span class="lt-t"><b>${esc(p.t)}</b>${p.s ? `<span class="sub">${esc(p.s)}</span>` : ''}</span>`;
    return `<li class="${p.ok ? 'ok' : p.mal ? 'mal' : ''}"><i aria-hidden="true">${p.ok ? ico('check', 'width="12" height="12" stroke-width="3"') : ''}</i>${p.ir ? `<button type="button" data-ir="${p.ir}">${cuerpo}${ico('der', 'width="16" height="16"')}</button>` : `<div>${cuerpo}</div>`}</li>`;
  }).join('')}</ol>`;
}

export const detalle = {
  tab: 'facturar',
  atrasPrevia: true,
  titulo: (app, [id]) => { const d = app.store.doc(id); return d ? TITULO_DOC[d.tipo] : 'Documento'; },
  subtitulo: (app, [id]) => { const d = app.store.doc(id); return d ? `Nº ${d.numero}` : ''; },
  atras: () => '#/facturar',
  html(app, [id]) {
    const d = app.store.doc(id);
    if (!d) return '<div class="card vacio">No se encontró el documento.</div>';
    const esFact = d.tipo === 'FACTURA', cons = esFact ? F.consumoNC(d, app.store.docs) : null;
    const notas = app.store.docs.filter(n => n.referencia?.id === d.id && n.tipo === 'NOTA_DEBITO');
    return `<div class="doc-papel" id="papel">
        <div class="enc"><div><h2>${TITULO_DOC[d.tipo]}</h2><div class="sub">N.º <span class="nro"><b>${esc(d.numero)}</b></span>${d.numeroControl ? ` · Control <span class="nro">${esc(d.numeroControl)}</span>` : ''}</div>
          <div class="sub">${fechaCorta(d.fechaEmision)} ${hora(d.fechaEmision)}</div></div><div>${estadoBadge(d)}</div></div>
        <div class="sub"><b>${esc(d.emisor.nombre)}</b><br>RIF <span class="rif">${esc(d.emisor.rif)}</span> · ${esc(d.emisor.domicilio ?? '')}</div><hr class="sep">
        <div class="sub"><b>Cliente:</b> ${esc(d.receptor.nombre)}<br>RIF <span class="rif">${esc(d.receptor.rif)}</span> · ${d.receptor.contribuyente ? 'Contribuyente' : 'No contribuyente'}</div>
        ${d.refDespacho ? `<div class="aviso"><b>Ref. ${esc(d.refDespacho.etiqueta)} Nº ${esc(d.refDespacho.numero)}</b> de fecha ${fechaCorta(String(d.refDespacho.fecha).slice(0, 10))}. Esta factura ampara ese traslado.</div>` : ''}
        ${d.referencia ? `<div class="aviso">Afecta la factura N.º <b class="nro">${esc(d.referencia.numero)}</b> del ${fechaCorta(d.referencia.fecha)} (control ${esc(d.referencia.numeroControl)}).${d.motivo ? `<br>Motivo: ${esc(d.motivo)}` : ''}</div>` : ''}
        <hr class="sep">${tablaItems(d)}<hr class="sep">${totalesHtml(d)}
        ${d.pago?.formaPago ? `<div class="sub" style="margin-top:6px">Forma de pago: <b>${{ BOLIVARES: 'Bolívares', DIVISAS: 'Divisas', MIXTO: 'Mixto' }[d.pago.formaPago]}</b> · Condición: <b>${d.pago.condicionPago === 'CREDITO' ? `Crédito a ${d.pago.diasCredito} días` : 'Contado'}</b></div>` : ''}
        ${d.pago && d.pago.divisaMonto > 0 ? `<div class="sub" style="margin-top:6px">Pagado: Bs. ${F.fmt(d.pago.bs)} en bolívares + ${d.pago.lineas && d.pago.lineas.length > 1 ? d.pago.lineas.map(l => `${F.fmt(l.monto)} ${esc(l.divisa)}`).join(' + ') + ` (Bs. ${F.fmt(d.pago.divisaBs)})` : `${F.fmt(d.pago.divisaMonto)} ${esc(d.pago.divisa)} (Bs. ${F.fmt(d.pago.divisaBs)})`}.</div>` : ''}
        ${d.leyendas.filter(l => l.startsWith('CONTRIBUYENTE FORMAL')).map(l => `<div class="leyenda formal">${esc(l)}</div>`).join('')}
        ${d.tipo !== 'PROFORMA' ? `<div class="leyenda">${esc(F.leyendaDivisasDoc(d))}</div>` : '<div class="leyenda">Proforma: documento sin valor fiscal.</div>'}
        <div class="leyenda">${esc(F.leyendaNorma())}</div>
        ${d.firma ? `<div class="leyenda">Firmado ${d.firma.metodo === 'PIN' ? 'con PIN' : 'desde la app'} · ${esc(d.firma.certificado)} · ${fechaCorta(String(d.firma.fecha).slice(0, 10))}.</div>` : ''}
        ${d.estado === 'ANULADO' ? '<div class="aviso mal"><b>Factura anulada</b> por nota de crédito.</div>' : ''}
      </div>
      ${lineaTiempo(app, d)}
      ${esFact ? saldoNC(app, d) : ''}
      ${notas.length ? `<div class="card"><h2>Notas de débito</h2>${notas.map(n => `<button type="button" class="item-doc" style="box-shadow:none;background:var(--gris-50)" data-ir="#/doc/${n.id}"><span class="t">${esc(n.numero)} · ${esc(n.motivo)}</span><span class="m num">Bs. ${F.fmt(n.totales.totalPagar)}</span><span class="s">${fechaCorta(n.fechaEmision)}</span></button>`).join('')}</div>` : ''}
      <div class="acciones no-imprimir">
        <div class="acciones dos"><button type="button" class="btn linea" data-act="pdf">${ico('bajar')} PDF</button><button type="button" class="btn linea" data-act="imprimir">${ico('imprimir')} Imprimir</button></div>
        <div class="acciones dos"><button type="button" class="btn linea" data-act="compartir">${ico('compartir')} Compartir</button>${d.tipo !== 'PROFORMA' ? `<button type="button" class="btn linea" data-act="xml">${ico('bajar')} XML (demostración)</button>` : ''}</div>
        ${esFact && d.estado !== 'ANULADO' ? `<div class="acciones dos">
          <button type="button" class="btn sec2 ${cons.saldo <= 0 || !app.acceso.tiene('EMITIR_NOTAS') ? 'off' : ''}" ${cons.saldo <= 0 || !app.acceso.tiene('EMITIR_NOTAS') ? 'disabled' : ''} data-ir="#/nc/${d.id}">${ico('nota')} Nota de crédito</button>
          <button type="button" class="btn sec2 ${app.acceso.tiene('EMITIR_NOTAS') ? '' : 'off'}" ${app.acceso.tiene('EMITIR_NOTAS') ? '' : 'disabled'} data-ir="#/nd/${d.id}">${ico('nota')} Nota de débito</button></div>${app.acceso.tiene('EMITIR_NOTAS') ? '' : `<div class="aviso">${esc(mensajeSin('EMITIR_NOTAS'))}</div>`}` : ''}
        ${d.tipo === 'PROFORMA' && d.estado !== 'CONVERTIDA' ? `<button type="button" class="btn" data-act="convertir" ${app.acceso.tiene('CREAR_FACTURAS') ? '' : 'disabled'}>Convertir en factura</button>` : ''}
        ${d.tipo === 'PROFORMA' && d.estado === 'CONVERTIDA' ? `<button type="button" class="btn sec2" data-ir="#/doc/${d.facturaId}">Ver la factura</button>` : ''}
      </div>`;
  },
  act: {
    imprimir: () => window.print(),
    pdf: (app, el, ev, [id]) => bajarPdf(app, 'documento', app.store.doc(id)),
    xml: (app, el, ev, [id]) => bajarXml(app, app.store.doc(id)),
    compartir: async (app, el, ev, [id]) => {
      const d = app.store.doc(id), texto = `${TITULO_DOC[d.tipo]} ${d.numero} · ${d.receptor.nombre} · Total Bs. ${F.fmt(d.totales.totalPagar)}`;
      try { if (navigator.share) await navigator.share({ title: `${TITULO_DOC[d.tipo]} ${d.numero}`, text: texto }); else { await navigator.clipboard.writeText(texto); app.toast('Resumen copiado'); } } catch { /* cancelado */ }
    },
    convertir: (app, el, ev, [id]) => {
      try { const f = app.store.convertirProforma(id); app.toast(`Factura ${f.numero} emitida`); app.ir(`#/doc/${f.id}`); } catch (e) { app.toast(e.message, true); }
    },
  },
};
