/* Servicios: lo que no es el día a día de Facturar. Mismos nombres que el menú de la web. */
import { ico, plural } from '../ui.js';

const fila = (h, i, t, s, extra = '', off = false) => `<button type="button" class="menu-fila ${off ? 'off' : ''}" ${off ? 'disabled' : `data-ir="${h}"`}><span class="ic">${ico(i)}</span><span><b>${t}</b><span class="sub">${s}</span></span>${extra}${off ? '' : ico('der', 'class="chev" width="18" height="18"')}</button>`;
const ESTADO_CERT = { SIN_CERTIFICADO: 'Sin certificado: solicítalo para firmar', EN_TRAMITE: 'Solicitud en revisión', ACTIVO: 'Activo: firmas tus documentos', RECHAZADO: 'Rechazado: puedes volver a pedirlo', VENCIDO: 'Vencido: solicita uno nuevo', REVOCADO: 'Revocado: solicita uno nuevo' };
const cuenta = n => (n > 0 ? `<span class="cuenta">${n}</span>` : '');

export default {
  tab: 'servicios',
  titulo: () => 'Servicios',
  sinAtras: true,
  html(app) {
    const dp = app.despachos?.resumen?.() ?? { total: 0, pendientes: 0 }, rt = app.retenciones?.resumen?.() ?? { total: 0 }, cp = app.compras?.resumen?.() ?? { sinRetencion: 0 };
    return `<div class="sec" style="margin-top:6px">Facturación electrónica</div>
      <div class="grupo">
        ${fila('#/certificado', 'rif', 'Certificado de facturación', ESTADO_CERT[app.certificado?.estado?.() ?? 'ACTIVO'] ?? '')}
        ${fila('#/despachos', 'camion', 'Órdenes y guías de despacho', plural(dp.total, 'documento', 'documentos'), cuenta(dp.pendientes))}
        ${fila('#/retenciones', 'rif', 'Comprobantes de retención', `IVA e ISLR · ${plural(rt.total, 'comprobante', 'comprobantes')}`, cuenta(cp.sinRetencion))}
        ${fila('#/libros', 'libro', 'Libros de compra y venta', 'Art. 70-78 del Reglamento del IVA')}
        ${fila('#/catalogo', 'catalogo', 'Catálogo', `${app.store.catalogo.length} ítems con su alícuota`)}
        ${fila('#/contingencia', 'info', 'Contingencia', 'Próximamente', '', true)}
      </div>
      <div class="sec">Verificación</div>
      <div class="grupo">
        <button type="button" class="menu-fila" data-act-global="escanear"><span class="ic">${ico('escanear')}</span><span><b>Verificar una factura</b><span class="sub">Escanea su código QR</span></span>${ico('der', 'class="chev" width="18" height="18"')}</button>
      </div>`;
  },
};
