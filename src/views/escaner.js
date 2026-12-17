/* Escáner QR de acceso rápido (cabecera). En la demostración no hay cámara: la hoja muestra el visor y deja SIMULAR dos lecturas. */
import { esc, ico } from '../ui.js';
import { facturarConRif } from './facturar.js';

export function abrirEscaner(app) {
  app.hoja({
    titulo: 'Escanear código QR',
    html: () => `<div class="visor" aria-hidden="true"><i></i><i></i><i></i><i></i><span>Apunta al código QR</span></div>
      <p class="sub" style="margin:12px 0">Lee el QR de un cliente para facturarle, o el de una factura para verificarla. <b>Demostración:</b> esta versión no usa la cámara; simula una lectura.</p>
      <div class="acciones">
        <button type="button" class="btn sec2" data-act="qr-cliente">${ico('rif')} Simular QR de un cliente</button>
        <button type="button" class="btn sec2" data-act="qr-factura">${ico('factura')} Simular QR de una factura</button></div>`,
    act: {
      'qr-cliente': a => { a.cerrarHoja(); facturarConRif(a, 'J-40123456-7'); a.toast('RIF leído del código QR'); },
      'qr-factura': a => {
        const d = [...a.store.docs].reverse().find(x => x.tipo !== 'PROFORMA');
        a.cerrarHoja();
        if (!d) return a.toast('Aún no hay facturas emitidas para verificar.', true);
        a.ir(`#/doc/${d.id}`); a.toast(`Factura ${d.numero}: firmada y vigente`);
      },
    },
  });
}

/** Lector QR para llenar un campo de RIF o cédula. Demostración: sin cámara, «simula» la lectura de un código. */
export function escanearCampo(app, { tipo = 'rif', alLeer }) {
  const demo = tipo === 'cedula' ? 'V-12345678' : 'J-40123456-7';
  app.hoja({
    titulo: tipo === 'cedula' ? 'Escanear cédula' : 'Escanear código QR',
    html: () => `<div class="visor" aria-hidden="true"><i></i><i></i><i></i><i></i><span>Apunta al código QR</span></div>
      <p class="sub" style="margin:12px 0">${tipo === 'cedula' ? 'Lee el QR de la persona para completar su cédula.' : 'Lee el QR del contribuyente para completar su RIF o cédula.'} <b>Demostración:</b> esta versión no usa la cámara; simula una lectura.</p>
      <div class="acciones"><button type="button" class="btn sec2" data-act="leer">${ico('escanear')} Simular lectura (${esc(demo)})</button></div>`,
    act: { leer: a => { a.cerrarHoja(); alLeer(demo); a.toast('Código QR leído'); } },
  });
}
