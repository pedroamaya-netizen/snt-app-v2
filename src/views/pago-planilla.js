/* Pago con planilla (simulado): resumen de la obligación, banco, «Pagar» y comprobante. No se mueve dinero ni se contacta a ningún banco:
 * el pago queda registrado en este navegador y se refleja en la cartelera, el calendario y el estado de cuenta. */
import { esc, ico, fechaCorta } from '../ui.js';
import * as F from '../lib/fiscal.js';
import { bajarPdf } from './descargas.js';

const cuando = d => (d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : d > 1 ? `Vence en ${d} días` : d === -1 ? 'Venció ayer' : `Venció hace ${-d} días`);

/** Abre la hoja de pago de una obligación pendiente (`id` de la cartelera). `alTerminar` se llama al cerrar tras pagar. */
export function pagarConPlanilla(app, id, alTerminar = () => {}) {
  const plan = app.cartelera.planillaPara(id); if (!plan) return app.toast('Esa obligación ya está pagada.', true);
  const f = { banco: '', error: '', pago: null };
  app.hoja({
    titulo: f.pago ? 'Pago registrado' : 'Pagar con planilla',
    html: () => {
      const p = app.store.perfil;
      if (f.pago) {
        const x = f.pago;
        return `<div class="aviso ok"><b>Pago registrado.</b> Quedó como «no conciliado» hasta el ${esc(fechaCorta(x.conciliaEl))}.</div>
          <div class="fila"><span class="k">Planilla</span><span class="v num">${esc(x.numero)}</span></div>
          <div class="fila"><span class="k">Concepto</span><span class="v">${esc(x.titulo)}</span></div>
          <div class="fila"><span class="k">Banco</span><span class="v">${esc(x.banco)}</span></div>
          <div class="fila"><span class="k">Referencia</span><span class="v num">${esc(x.referencia)}</span></div>
          <div class="fila total"><span class="k">Monto pagado</span><span class="v num">Bs. ${F.fmt(x.monto)}</span></div>
          <div class="aviso warn" style="margin-top:12px"><b>Demostración:</b> no se movió dinero ni se contactó a ningún banco.</div>
          <div class="acciones" style="margin-top:12px"><button type="button" class="btn sec2" data-act="pl-pdf">${ico('bajar')} Descargar planilla (PDF)</button><button type="button" class="btn" data-act="pl-listo">Listo</button></div>`;
      }
      return `<div class="fila"><span class="k">Planilla</span><span class="v num">${esc(plan.numero)}</span></div>
        <div class="fila"><span class="k">Contribuyente</span><span class="v">${esc(p.nombre)}</span></div>
        <div class="fila"><span class="k">RIF</span><span class="v">${esc(F.formatearRif(p.rif))}</span></div>
        <div class="fila"><span class="k">Concepto</span><span class="v">${esc(plan.titulo)}</span></div>
        <div class="fila"><span class="k">Período</span><span class="v">${esc(plan.detalle)}</span></div>
        <div class="fila"><span class="k">Vencimiento</span><span class="v ${plan.dias < 0 ? 'neg' : ''}">${esc(fechaCorta(plan.vencimiento))} · ${esc(cuando(plan.dias))}</span></div>
        <div class="fila total"><span class="k">${plan.estimado ? 'Monto estimado' : 'Monto a pagar'}</span><span class="v num">Bs. ${F.fmt(plan.monto)}</span></div>
        <label class="campo" style="margin-top:12px"><span>Banco con el que pagas</span><select data-f="pb" data-in="pbanco"><option value="">Elige un banco</option>${F.BANCOS.map(b => `<option ${b === f.banco ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>
        ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : ''}
        <div class="aviso warn"><b>Demostración:</b> «Pagar» solo registra el pago en este teléfono. El pago real se hace por los canales del SENIAT.</div>
        <div class="acciones" style="margin-top:12px"><button type="button" class="btn" data-act="pl-pagar">Pagar Bs. ${F.fmt(plan.monto)}</button></div>`;
    },
    entrada: { pbanco: (a, el) => { f.banco = el.value; f.error = ''; } },
    act: {
      'pl-pagar': a => {
        if (!f.banco) { f.error = 'Elige el banco con el que pagas.'; return a.refrescarHoja(); }
        try { f.pago = a.cartelera.pagar(id, { banco: f.banco }); } catch (e) { f.error = e.message; return a.refrescarHoja(); }
        a.push?.enviar({ categoria: 'vencimientos', titulo: 'Pago registrado', texto: `Planilla ${f.pago.numero} · Bs. ${F.fmt(f.pago.monto)} · ${f.pago.titulo}`, ir: '#/estado-cuenta', icono: 'check' });
        a.render(); a.refrescarHoja();
      },
      'pl-pdf': a => bajarPdf(a, 'planilla', f.pago),
      'pl-listo': a => { a.cerrarHoja(); alTerminar(); a.render(); },
    },
  });
}
