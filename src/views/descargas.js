/* Descargas en PDF y XML: arma el archivo en el navegador (con el logo del contribuyente si lo hay) y lo baja. */
import { descargar } from '../lib/descarga.js';
import * as D from '../lib/pdf-documentos.js';

const nombre = (pref, d, ext) => `${pref}-${String(d.numero ?? d.rif ?? 'documento').replace(/[^\w.-]+/g, '')}.${ext}`;
export async function bajarPdf(app, tipo, d) {
  try {
    const logo = await app.personalizacion?.paraPdf?.().catch(() => null);
    const pdf = { documento: () => D.pdfDocumento(d, { logo }), despacho: () => D.pdfDespacho(d, { logo }), retencion: () => D.pdfRetencion(d, { logo }), rif: () => D.pdfRif(d, app.hoy(), { logo }), planilla: () => D.pdfPlanilla(d, app.store.perfil, { logo }) }[tipo]();
    const pref = { documento: String(d.tipo ?? 'documento').toLowerCase(), despacho: String(d.tipo ?? 'despacho').toLowerCase(), retencion: `retencion-${String(d.tipo ?? '').toLowerCase()}`, rif: 'comprobante-rif', planilla: 'planilla-pago' }[tipo];
    descargar(nombre(pref, d, 'pdf'), pdf, 'application/pdf'); app.toast('PDF generado');
  } catch (e) { app.toast(`No se pudo generar el PDF: ${e.message}`, true); }
}
export function bajarXml(app, d) { descargar(nombre(`${String(d.tipo ?? 'documento').toLowerCase()}-demo`, d, 'xml'), D.xmlFirmado(d), 'application/xml'); app.toast('XML de demostración descargado (no es fiscal)'); }
