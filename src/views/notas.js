/* Notas de crédito (3 casos, cantidades exactas, varias parciales hasta agotar el saldo) y notas de débito (valor sin IVA por ítem). */
import { esc, ico, alic } from '../ui.js';
import * as F from '../lib/fiscal.js';

const est = (app, tipo, id) => { const k = `${tipo}:${id}`; return (app.s.nota ??= {})[k] ??= { caso: 'DEVOLUCION', motivo: tipo === 'nc' ? F.NC_MOTIVO_DEFECTO : '', motivoND: '', sel: {}, confirmo: false, intento: false }; };
const factura = (app, id) => { const f = app.store.doc(id); return f && f.tipo === 'FACTURA' ? f : null; };

export const notaCredito = {
  tab: 'facturar', sinTitulo: true,
  titulo: () => 'Nota de crédito',
  atras: (app, [id]) => `#/doc/${id}`,
  paso: (app, [id]) => ({ eyebrow: factura(app, id) ? `Factura ${factura(app, id).numero}` : 'Documento fiscal', titulo: 'Nota de crédito', total: 0, atras: `#/doc/${id}` }),
  html(app, [id]) {
    const f = factura(app, id);
    if (!f) return '<div class="card vacio">Factura no encontrada.</div>';
    const s = est(app, 'nc', id), cons = F.consumoNC(f, app.store.docs), caso = F.NC_CASOS.find(c => c.value === s.caso);
    if (cons.saldo <= 0) return `<div class="aviso warn"><b>Sin saldo.</b> Las notas de crédito de esta factura ya suman toda su base imponible (Bs. ${F.fmt(cons.baseFactura)}).</div>`;
    const lineas = f.items.map(i => {
      const disp = cons.lineas.get(i.linea), d = s.sel[i.linea] ?? {};
      if (disp.base <= 0) return `<div class="linea-item" style="opacity:.55"><div class="nro-linea">Línea ${i.linea}</div>${esc(i.descripcion)}<div class="sub">Totalmente acreditada.</div></div>`;
      const marcada = s.caso === 'ANULACION' || d.sel;
      const r = marcada ? F.lineaNC(s.caso, i, disp, d) : null;
      return `<div class="linea-item">
        ${s.caso === 'ANULACION' ? '' : `<label class="casilla" style="padding:0 0 8px"><input type="checkbox" data-in="sel" data-l="${i.linea}" ${d.sel ? 'checked' : ''}><span><b>${esc(i.descripcion)}</b></span></label>`}
        ${s.caso === 'ANULACION' ? `<div><b>${esc(i.descripcion)}</b></div>` : ''}
        <div class="sub">Facturadas ${i.cantidad} · ${alic(i.alicuota)} · Bs. ${F.fmt(i.precio)} c/u · Disponible: ${disp.cant} u. / Bs. ${F.fmt(disp.base)}${disp.devuelto ? ` · Ya devueltas ${disp.devuelto}` : ''}</div>
        ${s.caso !== 'ANULACION' && d.sel ? `<div class="dos" style="margin-top:8px">
          <label class="campo"><span>${s.caso === 'DEVOLUCION' ? 'Unidades devueltas' : 'Unidades con precio errado'}</span><input type="text" inputmode="decimal" data-f="c${i.linea}" data-in="cant" data-l="${i.linea}" value="${esc(d.cant ?? '')}"></label>
          ${s.caso === 'ERROR_PRECIO' ? `<label class="campo"><span>Cobrado de más por unidad (sin IVA)</span><input type="text" inputmode="decimal" data-f="p${i.linea}" data-in="precio" data-l="${i.linea}" value="${esc(d.precio ?? '')}"></label>` : ''}</div>` : ''}
        ${r && r.error && (s.intento || d.cant) ? `<div class="err">${esc(r.error)}</div>` : ''}
        ${r && !r.error ? `<div class="fila"><span class="k">Se acredita</span><span class="v num">Bs. ${F.fmt(r.monto)}</span></div>` : ''}
      </div>`;
    }).join('');
    const previa = F.armarNotaCredito({ factura: f, docs: app.store.docs, caso: s.caso, motivo: s.motivo || 'x', sel: s.sel });
    return `<div class="card"><h2>Factura ${esc(f.numero)}</h2>
        <div class="fila"><span class="k">Cliente</span><span class="v">${esc(f.receptor.nombre)}</span></div>
        <div class="fila"><span class="k">Base de la factura</span><span class="v num">Bs. ${F.fmt(cons.baseFactura)}</span></div>
        <div class="fila"><span class="k">Ya acreditado</span><span class="v num">Bs. ${F.fmt(cons.acreditado)}</span></div>
        <div class="fila"><span class="k">Saldo por acreditar</span><span class="v num"><b>Bs. ${F.fmt(cons.saldo)}</b></span></div></div>
      <div class="card"><h2>Tipo de nota</h2>
        ${F.NC_CASOS.map(c => `<button type="button" class="radio-card" data-act="caso" data-v="${c.value}" aria-pressed="${s.caso === c.value}"><b>${esc(c.label)}</b></button>`).join('')}
        <div class="sub">${esc(caso.help)}</div>
        <div class="aviso warn"><b>Descuentos posteriores a la venta:</b> no se documentan con nota de crédito.</div></div>
      <div class="sec">Ítems</div>${lineas}
      <div class="card"><h2>Motivo</h2><label class="campo"><span>Motivo (hasta ${F.NC_MOTIVO_MAX} caracteres)</span><textarea data-f="mot" data-in="motivo" maxlength="${F.NC_MOTIVO_MAX}">${esc(s.motivo)}</textarea></label>
        <div class="ayuda">Por defecto: «${F.NC_MOTIVO_DEFECTO}».</div></div>
      ${s.intento && previa.error ? `<div class="aviso mal">${esc(previa.error)}</div>` : ''}
      ${!previa.error ? `<div class="card"><h2>Resultado</h2>
        <div class="fila"><span class="k">Base de la nota</span><span class="v num">Bs. ${F.fmt(previa.doc.totales.subtotal)}</span></div>
        <div class="fila"><span class="k">IVA</span><span class="v num">Bs. ${F.fmt(previa.doc.totales.ivaTotal)}</span></div>
        <div class="fila total"><span class="k">Total a acreditar</span><span class="v num">Bs. ${F.fmt(previa.doc.totales.totalPagar)}</span></div>
        <div class="fila"><span class="k">Saldo restante de la factura</span><span class="v num">Bs. ${F.fmt(previa.saldoRestante)}</span></div>
        ${previa.igtfProporcional > 0 ? `<div class="aviso warn">La factura tiene IGTF. Esta nota <b>no lo reversa</b> (norma pendiente); proporcional informativo: Bs. ${F.fmt(previa.igtfProporcional)}.</div>` : ''}</div>` : ''}
      <div class="cta"><button type="button" class="btn" data-act="emitir">Emitir nota de crédito</button></div>`;
  },
  entrada: {
    sel: (app, el, ev, [id]) => { est(app, 'nc', id).sel[el.dataset.l] = { ...(est(app, 'nc', id).sel[el.dataset.l] ?? {}), sel: el.checked }; app.render(); },
    cant: (app, el, ev, [id]) => { const s = est(app, 'nc', id); s.sel[el.dataset.l] = { ...s.sel[el.dataset.l], cant: el.value }; app.render(); },
    precio: (app, el, ev, [id]) => { const s = est(app, 'nc', id); s.sel[el.dataset.l] = { ...s.sel[el.dataset.l], precio: el.value }; app.render(); },
    motivo: (app, el, ev, [id]) => { est(app, 'nc', id).motivo = el.value; },
  },
  act: {
    caso: (app, el, ev, [id]) => { est(app, 'nc', id).caso = el.dataset.v; app.render(); },
    emitir: (app, el, ev, [id]) => {
      const s = est(app, 'nc', id); s.intento = true;
      try {
        const r = app.store.emitirNotaCredito({ facturaId: id, caso: s.caso, motivo: s.motivo, sel: s.sel });
        delete app.s.nota[`nc:${id}`];
        app.toast(`Nota de crédito ${r.nota.numero} emitida · saldo Bs. ${F.fmt(r.saldoRestante)}`);
        app.ir(`#/doc/${r.nota.id}`);
      } catch (e) { app.render(); app.toast(e.message, true); }
    },
  },
};

export const notaDebito = {
  tab: 'facturar', sinTitulo: true,
  titulo: () => 'Nota de débito',
  atras: (app, [id]) => `#/doc/${id}`,
  paso: (app, [id]) => ({ eyebrow: factura(app, id) ? `Factura ${factura(app, id).numero}` : 'Documento fiscal', titulo: 'Nota de débito', total: 0, atras: `#/doc/${id}` }),
  html(app, [id]) {
    const f = factura(app, id);
    if (!f) return '<div class="card vacio">Factura no encontrada.</div>';
    const s = est(app, 'nd', id);
    const previa = F.armarNotaDebito({ factura: f, motivo: s.motivoND, sel: s.sel, confirmo: true });
    return `<div class="card"><h2>Factura ${esc(f.numero)}</h2><div class="sub">${esc(f.receptor.nombre)} · Total Bs. ${F.fmt(f.totales.totalPagar)}</div>
        <div class="aviso">La nota de débito <b>suma</b> a la factura: úsala cuando facturaste de menos o debes cobrar cargos adicionales.</div></div>
      <div class="card"><h2>Motivo</h2>
        ${F.ND_MOTIVOS.map(m => `<button type="button" class="radio-card" data-act="motivo" data-v="${m.value}" aria-pressed="${s.motivoND === m.value}"><b>${esc(m.label)}</b></button>`).join('')}</div>
      <div class="sec">Ítems a ajustar</div>
      ${f.items.map(i => { const d = s.sel[i.linea] ?? {}; return `<div class="linea-item">
        <label class="casilla" style="padding:0 0 6px"><input type="checkbox" data-in="sel" data-l="${i.linea}" ${d.sel ? 'checked' : ''}><span><b>${esc(i.descripcion)}</b></span></label>
        <div class="sub">${alic(i.alicuota)} · Facturado Bs. ${F.fmt(i.monto)} sin IVA</div>
        ${d.sel ? `<label class="campo" style="margin-top:8px"><span>Valor sin IVA (Bs.)</span><input type="text" inputmode="decimal" data-f="v${i.linea}" data-in="valor" data-l="${i.linea}" value="${esc(d.valor ?? '')}" placeholder="0,00"></label>` : ''}</div>`; }).join('')}
      <label class="casilla card" style="margin-bottom:12px"><input type="checkbox" data-in="confirmo" ${s.confirmo ? 'checked' : ''}><span>Confirmo el motivo y los montos</span></label>
      ${s.intento && F.armarNotaDebito({ factura: f, motivo: s.motivoND, sel: s.sel, confirmo: s.confirmo }).error ? `<div class="aviso mal">${esc(F.armarNotaDebito({ factura: f, motivo: s.motivoND, sel: s.sel, confirmo: s.confirmo }).error)}</div>` : ''}
      ${!previa.error ? `<div class="card"><h2>Resultado</h2><div class="fila"><span class="k">Base</span><span class="v num">Bs. ${F.fmt(previa.doc.totales.subtotal)}</span></div>
        <div class="fila"><span class="k">IVA</span><span class="v num">Bs. ${F.fmt(previa.doc.totales.ivaTotal)}</span></div>
        <div class="fila total"><span class="k">Total a cobrar</span><span class="v num">Bs. ${F.fmt(previa.doc.totales.totalPagar)}</span></div></div>` : ''}
      <div class="cta"><button type="button" class="btn" data-act="emitir">Emitir nota de débito</button></div>`;
  },
  entrada: {
    sel: (app, el, ev, [id]) => { const s = est(app, 'nd', id); s.sel[el.dataset.l] = { ...s.sel[el.dataset.l], sel: el.checked }; app.render(); },
    valor: (app, el, ev, [id]) => { const s = est(app, 'nd', id); s.sel[el.dataset.l] = { ...s.sel[el.dataset.l], valor: el.value }; app.render(); },
    confirmo: (app, el, ev, [id]) => { est(app, 'nd', id).confirmo = el.checked; app.render(); },
  },
  act: {
    motivo: (app, el, ev, [id]) => { est(app, 'nd', id).motivoND = el.dataset.v; app.render(); },
    emitir: (app, el, ev, [id]) => {
      const s = est(app, 'nd', id); s.intento = true;
      try {
        const nd = app.store.emitirNotaDebito({ facturaId: id, motivo: s.motivoND, sel: s.sel, confirmo: s.confirmo });
        delete app.s.nota[`nd:${id}`];
        app.toast(`Nota de débito ${nd.numero} emitida`); app.ir(`#/doc/${nd.id}`);
      } catch (e) { app.render(); app.toast(e.message, true); }
    },
  },
};
