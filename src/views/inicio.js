/* Inicio: lo primero que necesita un contribuyente es saber cuándo debe pagar. Saludo → próxima obligación → accesos rápidos → pendientes. */
import { esc, ico, nombrePeriodo, BADGES, fechaCorta, bsNeg, plural } from '../ui.js';
import * as F from '../lib/fiscal.js';

/* Cifras de la tabla sin el prefijo «Bs.» (va en el encabezado): así caben montos de 13 dígitos en una sola línea. */
const cifra = n => (n < 0 ? `<span class="neg">− ${F.fmt(Math.abs(n))}</span>` : F.fmt(n));

export const bloqueReporteX = X => `<div class="card"><h2>Reporte X · ${esc(nombrePeriodo(X.periodo))}</h2>
  <p class="sub" style="margin:0 0 6px">Lectura del período: no cierra ni reinicia contadores. El IVA va separado por alícuota.</p>
  <table class="tabla tabla-x"><thead><tr><th>Alícuota</th><th class="d">Base (Bs.)</th><th class="d">IVA (Bs.)</th></tr></thead><tbody>
    ${X.alicuotas.map(a => `<tr class="${a.detalle ? 'con-det' : ''}"><td>${esc(a.etiqueta)}</td><td class="d num">${cifra(a.base)}</td><td class="d num">${a.clave === 'E' ? '—' : cifra(a.iva)}</td></tr>${a.detalle ? `<tr class="det"><td colspan="3"><span>16 %: Bs.&nbsp;${F.fmt(a.detalle.iva16)}</span><span>15 % adicional: Bs.&nbsp;${F.fmt(a.detalle.adicional15)}</span></td></tr>` : ''}`).join('')}
  </tbody></table>
  <div class="fila total"><span class="k">IVA del período</span><span class="v num">${bsNeg(X.ivaTotal)}</span></div>
  <div class="fila"><span class="k">Facturas · NC · ND</span><span class="v num">${X.documentos.facturas} · ${X.documentos.notasCredito} · ${X.documentos.notasDebito}</span></div>
  ${X.totales.igtf ? `<div class="fila"><span class="k">IGTF percibido</span><span class="v num">${bsNeg(X.totales.igtf)}</span></div>` : ''}</div>`;

const acceso = (h, i, t, s, extra = '') => `<button type="button" class="acceso" data-ir="${h}"><span class="acceso-ic">${ico(i, 'width="26" height="26"')}</span>${ico('der', 'class="acceso-chev" width="18" height="18"')}<span class="acceso-t"><b>${t}</b><span class="sub">${s}</span></span>${extra}</button>`;
const fila = (h, i, t, s, extra = '') => `<button type="button" class="menu-fila" data-ir="${h}"><span class="ic">${ico(i)}</span><span><b>${t}</b><span class="sub">${s}</span></span>${extra}${ico('der', 'class="chev" width="18" height="18"')}</button>`;
const cuenta = n => (n > 0 ? `<span class="cuenta">${n}</span>` : '');
const cuando = e => (e.dias === 0 ? 'vence hoy' : e.dias === 1 ? 'vence mañana' : e.dias > 1 ? `vence en ${e.dias} días` : e.dias === -1 ? 'venció ayer' : `venció hace ${-e.dias} días`);

export default {
  tab: 'inicio',
  titulo: () => 'Inicio',
  sinTitulo: true,
  html(app) {
    const perfil = app.store.perfil, tp = F.TIPOS[perfil.tipo];
    const cart = app.cartelera.resumen(), sig = cart.proxima;
    const prof = app.store.docs.filter(d => d.tipo === 'PROFORMA' && d.estado !== 'CONVERTIDA').length;
    const dp = app.despachos?.resumen?.() ?? { pendientes: 0 }, cp = app.compras?.resumen?.() ?? { sinRetencion: 0 };
    const ultimos = [...app.store.docs].reverse().slice(0, 3);
    const pendientes = [
      prof ? fila('#/facturar', 'nota', plural(prof, 'proforma por convertir', 'proformas por convertir'), 'Conviértelas en factura cuando el cliente confirme', cuenta(prof)) : '',
      dp.pendientes ? fila('#/despachos', 'camion', plural(dp.pendientes, 'despacho por facturar', 'despachos por facturar'), 'Ventas despachadas que aún no tienen factura', cuenta(dp.pendientes)) : '',
      cp.sinRetencion ? fila('#/recibidos', 'rif', plural(cp.sinRetencion, 'compra sin retención', 'compras sin retención'), 'Si eres agente de retención, emite el comprobante', cuenta(cp.sinRetencion)) : '',
    ].join('');
    return `<section class="saludo"><p class="saludo-t">Hola, <b>${esc(perfil.nombre)}</b></p>
        <button type="button" class="hero-link" data-ir="#/rif"><span class="rif">${esc(F.formatearRif(perfil.rif))}</span> · Contribuyente ${esc(tp.nombre)} ${ico('der', 'width="16" height="16"')}</button></section>
      ${sig ? `<button type="button" class="tarjeta-flota ${sig.estado === 'VENCIDA' ? 'vencida' : ''}" data-ir="#/cartelera"><span class="tarjeta-flota-et">${sig.estado === 'VENCIDA' ? 'Obligación vencida' : 'Próximo pago'} · referencial</span>
        <span class="tarjeta-flota-t">${esc(sig.titulo)}</span><span class="tarjeta-flota-s">${esc(fechaCorta(sig.fecha))} · ${esc(cuando(sig))}${cart.porPagar > 1 ? ` · y ${cart.porPagar - 1} más` : ''}</span>
        <span class="tarjeta-flota-link">Ver cartelera fiscal ${ico('der', 'width="16" height="16"')}</span></button>`
        : `<button type="button" class="tarjeta-flota" data-ir="#/cartelera"><span class="tarjeta-flota-et">Cartelera fiscal</span><span class="tarjeta-flota-t">Estás al día</span><span class="tarjeta-flota-s">No tienes pagos pendientes en los próximos 30 días</span><span class="tarjeta-flota-link">Ver cartelera ${ico('der', 'width="16" height="16"')}</span></button>`}
      <div class="sec">Accesos rápidos</div>
      <div class="accesos">
        ${acceso('#/rif', 'rif', 'Mi RIF', 'Comprobante y datos')}
        ${acceso('#/cartelera', 'cartelera', 'Cartelera', cart.porPagar ? plural(cart.porPagar, 'pago pendiente', 'pagos pendientes') : 'Estás al día', cart.vencidas ? `<span class="acceso-punto" aria-label="Hay vencidas"></span>` : '')}
        ${acceso('#/cartelera/calendario', 'calendario', 'Calendario', 'Fechas de IVA e ISLR')}
        ${acceso('#/facturar', 'factura', 'Facturar', 'Emite y consulta tus documentos')}
      </div>
      ${pendientes ? `<div class="sec">Pendientes</div><div class="grupo">${pendientes}</div>` : ''}
      <div class="sec">Últimos documentos</div>
      ${ultimos.length ? ultimos.map(d => `<button type="button" class="item-doc" data-ir="#/doc/${d.id}"><span class="t">${esc(d.receptor.nombre)}</span><span class="m num">${bsNeg((d.tipo === 'NOTA_CREDITO' ? -1 : 1) * d.totales.totalPagar)}</span><span class="s"><span class="nro">${esc(d.numero)}</span> · ${fechaCorta(d.fechaEmision)}</span><span class="b">${BADGES[d.tipo]}</span></button>`).join('')
        : '<div class="card vacio">Aún no has emitido documentos. Pulsa «Nueva factura» en Facturar.</div>'}`;
  },
};
