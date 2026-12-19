/* Despachos: lista con búsqueda y filtros, y detalle del documento (XML, imprimir, compartir, facturar y anular con «Deshacer»).
 * El formulario de emisión por pasos vive en despachos-nuevo.js. Las reglas salen de lib/despacho-core.js a través de app.despachos. */
import { esc, ico, fechaCorta, hora, nombrePeriodo, periodoDe } from '../ui.js';
import { dpcPuedeFacturar, dpcPuedeEntregar } from '../lib/despacho-core.js';
import { TIPOS, badgeTipo, estadoBadges, documentoHtml, motivoTexto, rotulo, contar, norm, ligarBarra } from './despachos-comun.js';
import { GRACIA_MS } from '../lib/despachos.js';
import { bajarPdf } from './descargas.js';

export { despachoNuevo } from './despachos-nuevo.js';

const ESTADOS = [['', 'Todos'], ['PENDIENTE', 'Por facturar'], ['FACTURADA', 'Facturadas'], ['NO_APLICA', 'No se facturan'], ['ANULADA', 'Anuladas']];
const TIPOS_F = [['', 'Todos'], ['ORDEN_ENTREGA', 'Órdenes'], ['GUIA_DESPACHO', 'Guías']];
const est = app => (app.s.dpl ??= { q: '', tipo: '', estado: '' });
const pasaEstado = (d, f) => !f || (f === 'ANULADA' ? d.vigencia === 'ANULADA' : d.vigencia !== 'ANULADA' && d.facturacion === f);
const textoBusqueda = d => norm([d.numero, d.numeroControl, d.destinatario?.nombre, d.destinatario?.rif, d.direccionDestino, motivoTexto(d), d.factura?.numero, TIPOS[d.tipo].label].join(' '));

export const despachos = {
  tab: 'despachos',
  titulo: () => 'Despachos',
  atras: () => '#/servicios',
  html(app) {
    const s = est(app), todos = app.despachos.listar(), r = app.despachos.resumen(), q = norm(s.q);
    const docs = todos.filter(d => (!s.tipo || d.tipo === s.tipo) && pasaEstado(d, s.estado) && (!q || textoBusqueda(d).includes(q)));
    const filtrado = !!(s.q.trim() || s.tipo || s.estado);
    const aviso = r.pendientes > 0
      ? `<div class="aviso warn"><b>${contar(r.pendientes, 'documento pendiente', 'documentos pendientes')} por facturar.</b> Ábrelo y usa «Facturar»: la factura indicará su número y fecha, y debe emitirse en el período en que salió la mercancía.
        ${s.estado === 'PENDIENTE' ? '' : '<div style="margin-top:8px"><button type="button" class="btn sec2 dp-mini" data-act="ver-pendientes">Ver los pendientes</button></div>'}</div>` : '';
    const tarjeta = d => `<button type="button" class="dp-card" data-ir="#/despacho/${esc(d.id)}">
        <span class="dp-card-top">${badgeTipo(d)}<span class="dp-card-n nro">Nº ${esc(d.numero)}</span></span>
        <span class="dp-card-t">${esc(d.destinatario?.nombre || '—')}</span>
        <span class="dp-card-s">${esc(motivoTexto(d))} · ${fechaCorta(d.fechaEmision)}${d.factura ? ` · Factura <span class="nro">${esc(d.factura.numero)}</span>` : ''}</span>
        <span class="dp-card-b">${estadoBadges(d)}</span><span class="dp-card-c" aria-hidden="true">${ico('der', 'width="18" height="18"')}</span></button>`;
    return `<p class="sub dp-intro">Amparan el traslado de la mercancía: sin IVA y fuera del Libro de Ventas. El precio, si lo llevan, es referencial.</p>
      <div class="acciones" style="margin:4px 0 14px"><button type="button" class="btn" data-act="nuevo">${ico('plus')} Nuevo despacho</button></div>
      ${aviso}
      ${todos.length ? `<label class="campo" style="margin-top:12px"><input type="search" data-f="dq" data-in="q" value="${esc(s.q)}" placeholder="Buscar por número, destinatario o factura" aria-label="Buscar despachos" autocomplete="off"></label>
      <div class="segmento dp-seg" role="group" aria-label="Tipo de documento" style="margin-bottom:10px">${TIPOS_F.map(([k, t]) => `<button type="button" data-act="tipo" data-v="${k}" aria-pressed="${s.tipo === k}">${t}</button>`).join('')}</div>
      <div class="chips dp-chips" role="group" aria-label="Estado" style="margin-bottom:6px">${ESTADOS.map(([k, t]) => `<button type="button" class="chip" data-act="estado" data-v="${k}" aria-pressed="${s.estado === k}">${t}</button>`).join('')}</div>
      <div class="dp-cuenta" role="status">${contar(docs.length, 'despacho', 'despachos')}${filtrado && docs.length !== todos.length ? ` de ${todos.length}` : ''}</div>` : ''}
      ${docs.length ? docs.map(tarjeta).join('')
        : todos.length ? '<div class="card vacio">Ningún despacho coincide con la búsqueda o el filtro.<div style="margin-top:10px"><button type="button" class="btn linea dp-mini" data-act="limpiar">Quitar filtros</button></div></div>'
          : '<div class="card vacio"><b>Todavía no has emitido órdenes ni guías de despacho.</b><br>Pulsa «Nuevo despacho» para amparar el traslado de tu mercancía.</div>'}`;
  },
  entrada: { q: (app, el) => { est(app).q = el.value; app.render(); } },
  act: {
    nuevo: app => { app.s.dpn = null; app.s.dpnInicio = null; app.ir('#/despacho/nuevo'); },
    tipo: (app, el) => { est(app).tipo = el.dataset.v; app.render(); },
    estado: (app, el) => { est(app).estado = el.dataset.v; app.render(); },
    'ver-pendientes': app => { Object.assign(est(app), { estado: 'PENDIENTE', tipo: '', q: '' }); app.render(); },
    limpiar: app => { Object.assign(est(app), { q: '', tipo: '', estado: '' }); app.render(); },
  },
  montar: app => ligarBarra(app),
};

/* ---------- detalle ---------- */
const estD = (app, id) => ((app.s.dpd ??= {})[id] ??= { acepto: false });
const NO_SE_ANULA = {
  DESPACHO_ENTREGADO: 'Ya se entregó: no se puede anular.',
  DESPACHO_FACTURADO: 'Es una venta ya facturada y su factura está vigente: anula primero la factura con una nota de crédito.',
};
const nombreArchivo = (d, ext) => `${d.tipo === 'GUIA_DESPACHO' ? 'guia-despacho' : 'orden-entrega'}-${d.numero}.${ext}`;
function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Línea de tiempo del documento: emisión, facturación y, si fue el caso, anulación. Solo hechos ya registrados. */
function seguimiento(app, d) {
  const pasos = [{ ok: true, t: `${TIPOS[d.tipo].label} emitida`, s: `${fechaCorta(d.fechaEmision)} · ${hora(d.fechaEmision)}` }];
  if (d.vigencia === 'ANULADA') pasos.push({ mal: true, t: 'Anulada', s: `${d.anuladaEn ? `${fechaCorta(d.anuladaEn)} · ` : ''}${d.motivoAnulacion ?? ''}` });
  else if (d.factura) pasos.push({ ok: true, t: `${d.origenFactura ? 'Entrega de la factura' : 'Facturada en la factura'} ${d.factura.numero}`, s: fechaCorta(d.factura.fechaEmision), ir: app.store.doc(d.factura.id) ? `#/doc/${d.factura.id}` : '' });
  else if (d.facturacion === 'PENDIENTE') pasos.push({ t: 'Pendiente por facturar', s: 'La factura debe indicar el número y la fecha de este documento.' });
  else pasos.push({ t: 'No se factura', s: 'Traslado sin venta.' });
  if (d.vigencia !== 'ANULADA') pasos.push(d.entregadaEn ? { ok: true, t: 'Entregada', s: `${fechaCorta(d.entregadaEn)} · ${hora(d.entregadaEn)}` } : { t: 'En camino', s: 'Márcala como entregada cuando llegue a su destino.' });
  return `<div class="sec no-imprimir">Seguimiento</div><ol class="linea-tiempo no-imprimir">${pasos.map(p => {
    const cuerpo = `<span class="lt-t"><b>${esc(p.t)}</b>${p.s ? `<span class="sub">${esc(p.s)}</span>` : ''}</span>`;
    return `<li class="${p.ok ? 'ok' : p.mal ? 'mal' : ''}"><i aria-hidden="true">${p.ok ? ico('check', 'width="12" height="12" stroke-width="3"') : ''}</i>${p.ir ? `<button type="button" data-ir="${p.ir}">${cuerpo}${ico('der', 'width="16" height="16"')}</button>` : `<div>${cuerpo}</div>`}</li>`;
  }).join('')}</ol>`;
}

export const despachoDetalle = {
  tab: 'despachos',
  atrasPrevia: true,
  titulo: (app, [id]) => { const d = app.despachos.obtener(id); return d ? TIPOS[d.tipo].label : 'Despacho'; },
  subtitulo: (app, [id]) => { const d = app.despachos.obtener(id); return d ? `Nº ${d.numero}` : ''; },
  atras: () => '#/despachos',
  html(app, [id]) {
    const d = app.despachos.obtener(id);
    if (!d) return '<div class="card vacio">No se encontró el despacho.</div>';
    const pend = app.despachos.anulacionPendiente(), enCurso = pend?.id === d.id, otra = pend && !enCurso;
    const pendE = app.despachos.entregaPendiente(), entregando = pendE?.id === d.id, puedeEntregar = dpcPuedeEntregar(d) && !enCurso && !pendE;
    const anulada = d.vigencia === 'ANULADA', no = anulada ? null : app.despachos.noSeAnula(id);
    const puedeFacturar = !enCurso && dpcPuedeFacturar(d), cerrado = puedeFacturar && app.despachos.periodoCerrado(d), s = estD(app, id);
    const tp = TIPOS[d.tipo], facturaEnApp = d.factura && app.store.doc(d.factura.id);
    return `<div class="dp-estado">${badgeTipo(d)} ${estadoBadges(d)}</div>
      <p class="sub dp-para">Para <b>${esc(d.destinatario?.nombre || '—')}</b> · ${fechaCorta(d.fechaEmision)} ${hora(d.fechaEmision)}</p>
      ${enCurso ? '<div class="aviso warn"><b>Anulación en curso.</b> Mientras corre la cuenta regresiva el documento sigue vigente. Usa «Deshacer» en la barra inferior para cancelarla; si termina, queda firme.</div>' : ''}
      ${anulada ? `<div class="aviso mal"><b>${tp.label} anulada</b>${d.anuladaEn ? ` el ${fechaCorta(d.anuladaEn)}` : ''}${d.motivoAnulacion ? `: ${esc(d.motivoAnulacion)}` : ''}. El documento se conserva; ya no se entrega ni se factura.${d.origenFactura ? ' Las cantidades vuelven a estar pendientes de despachar.' : ''}</div>` : ''}
      ${d.factura && !anulada ? `<div class="aviso">${d.origenFactura ? `Entrega de mercancía de la factura Nº <b class="nro">${esc(d.factura.numero)}</b> del ${fechaCorta(d.factura.fechaEmision)}.`
        : `Facturada en la factura Nº <b class="nro">${esc(d.factura.numero)}</b> del ${fechaCorta(d.factura.fechaEmision)}. La factura indica: «Ref. ${esc(rotulo(d))}». Mientras esa factura esté vigente no se puede facturar de nuevo ni anular este documento.`}
        ${facturaEnApp ? `<div style="margin-top:8px"><button type="button" class="btn sec2 dp-mini" data-ir="#/doc/${esc(d.factura.id)}">Ver la factura</button></div>` : ''}</div>` : ''}
      ${puedeFacturar ? `<div class="dp-grupo no-imprimir"><h2 class="dp-h">Facturar</h2>
        ${cerrado ? `<div class="aviso warn"><b>La mercancía salió en ${esc(nombrePeriodo(periodoDe(d.fechaEmision)).toLowerCase())}, un mes ya cerrado.</b> La factura debe emitirse en el mismo período de imposición en que salió la mercancía. Si la emites ahora, consulta antes con tu contador.</div>
          <label class="casilla"><input type="checkbox" data-in="acepto" ${s.acepto ? 'checked' : ''}><span>Entiendo el riesgo y quiero facturar igualmente</span></label>` : ''}
        <button type="button" class="btn" data-act="facturar" ${cerrado && !s.acepto ? 'disabled' : ''} style="margin-top:12px">Facturar ${d.tipo === 'ORDEN_ENTREGA' ? 'esta orden' : 'esta guía'}</button>
        <p class="sub" style="margin:10px 0 0">Se copian el cliente y los bienes con sus precios (sin IVA). En la factura la descripción y la cantidad no se cambian; el precio y el cliente sí. Al firmarla queda vinculada a este documento.</p></div>` : ''}
      ${documentoHtml(d)}
      ${seguimiento(app, d)}
      <div class="acciones no-imprimir" style="margin-top:6px">
        <div class="acciones dos"><button type="button" class="btn linea" data-act="imprimir">${ico('imprimir')} Imprimir</button><button type="button" class="btn linea" data-act="compartir">${ico('compartir')} Compartir</button></div>
        <button type="button" class="btn sec2" data-act="pdf">${ico('bajar')} PDF</button><button type="button" class="btn sec2" data-act="xml">${ico('copiar')} Descargar XML</button>
        ${entregando ? '<div class="aviso warn"><b>Entrega en curso.</b> Usa «Deshacer» en la barra inferior para cancelarla; si termina, queda marcada como entregada.</div>' : ''}
        ${puedeEntregar ? `<button type="button" class="btn" data-act="entregar">${ico('check')} Marcar entregada</button>` : ''}
        ${!anulada && !no && !enCurso && !entregando ? `<button type="button" class="btn peligro" data-act="anular" ${otra ? 'disabled' : ''}>Anular ${tp.label.toLowerCase()}</button>${otra ? '<p class="sub" style="margin:0">Hay otra anulación en curso: espera a que termine o deshazla.</p>' : ''}` : ''}
        ${!anulada && no && NO_SE_ANULA[no] ? `<p class="sub" style="margin:0">${NO_SE_ANULA[no]}</p>` : ''}
      </div>`;
  },
  entrada: { acepto: (app, el, ev, [id]) => { if (ev.type !== 'change') return; estD(app, id).acepto = el.checked; app.render(); } },
  act: {
    imprimir: () => window.print(),
    compartir: async (app, el, ev, [id]) => {
      const d = app.despachos.obtener(id); if (!d) return;
      const texto = `${rotulo(d)} · ${d.destinatario?.nombre ?? ''} · ${motivoTexto(d)}`;
      try { if (navigator.share) await navigator.share({ title: `${TIPOS[d.tipo].label} Nº ${d.numero}`, text: texto }); else { await navigator.clipboard.writeText(texto); app.toast('Resumen copiado'); } } catch { /* cancelado */ }
    },
    pdf: (app, el, ev, [id]) => bajarPdf(app, 'despacho', app.despachos.obtener(id)),
    xml: (app, el, ev, [id]) => {
      try { const d = app.despachos.obtener(id); descargar(new Blob([app.despachos.xml(id)], { type: 'application/xml' }), nombreArchivo(d, 'xml')); app.toast('XML descargado'); }
      catch { app.toast('No pudimos preparar el archivo. Inténtalo de nuevo.', true); }
    },
    facturar: (app, el, ev, [id]) => {
      const d = app.despachos.obtener(id); if (!d) return;
      if (app.despachos.periodoCerrado(d) && !estD(app, id).acepto) return app.toast('Confirma que entiendes el riesgo para facturar.', true);
      if (typeof app.facturarDesdeDespacho === 'function') app.facturarDesdeDespacho(d);
      else app.toast('Facturar desde un despacho todavía no está disponible.', true);
    },
    entregar: (app, el, ev, [id]) => { try { app.despachos.programarEntrega(id); } catch (e) { app.toast(e.message, true); } },
    anular: (app, el, ev, [id]) => hojaAnular(app, id),
  },
  montar: app => ligarBarra(app),
};

/* Confirmación de la anulación: motivo (hasta 250), aviso y, al confirmar, 15 s para deshacer. */
function hojaAnular(app, id) {
  const d = app.despachos.obtener(id); if (!d) return;
  const f = { motivo: '', error: '' };
  app.hoja({
    titulo: 'Anular documento',
    html: () => `<div class="aviso warn"><b>Vas a anular la ${esc(rotulo(d))}.</b> Queda anulada y se conserva: ya no se entrega, no se factura y no cuenta en lo pendiente de una factura. Después de confirmar tendrás ${GRACIA_MS / 1000} segundos para deshacerla; pasado ese tiempo queda firme.</div>
      <label class="campo" style="margin-top:12px"><span>Motivo de la anulación</span><textarea data-f="amot" data-in="motivo" maxlength="250" rows="3" placeholder="Ej.: el cliente canceló el pedido">${esc(f.motivo)}</textarea></label>
      <div class="ayuda dp-cont"><span data-cont>${f.motivo.length}</span>/250</div>
      ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : ''}
      <div class="acciones" style="margin-top:14px"><button type="button" class="btn peligro" data-act="confirmar" ${f.motivo.trim() ? '' : 'disabled'}>Anular documento</button>
        <button type="button" class="btn linea" data-act="__cerrar">Cancelar</button></div>`,
    entrada: {
      motivo: (a, el) => {
        f.motivo = el.value.slice(0, 250); f.error = '';
        const h = document.getElementById('hoja');
        h.querySelector('[data-act="confirmar"]').disabled = !f.motivo.trim(); h.querySelector('[data-cont]').textContent = String(f.motivo.length);
      },
    },
    act: {
      confirmar: a => {
        if (!f.motivo.trim()) return;
        try { a.despachos.programarAnulacion(id, f.motivo.trim()); a.cerrarHoja(); }
        catch (e) { f.error = e.message; a.refrescarHoja(); }
      },
    },
  });
}
