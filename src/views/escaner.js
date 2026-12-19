/* Escáner QR de acceso rápido (cabecera). En la demostración no hay cámara: la hoja muestra el visor y deja SIMULAR dos lecturas. */
import { esc, ico } from '../ui.js';
import { facturarConRif } from './facturar.js';
import { codigoFactura, rifDeCodigo, rifConGuiones, RECHAZO_CODIGO, CODIGO_PROPIO } from '../lib/qr-factura.js';

/** Lo que se hace con un texto leído de un QR de «Mi código para facturas»: { rif } listo para facturar, o { error } para mostrar. */
export function leerCodigoFactura(app, texto) {
  const rif = rifDeCodigo(texto); if (!rif) return { error: RECHAZO_CODIGO };
  if (rif === String(app.store.perfil.rif).replace(/-/g, '').toUpperCase()) return { error: CODIGO_PROPIO };
  return { rif: rifConGuiones(rif) };
}

export function abrirEscaner(app) {
  let escrito = '', error = '';
  app.hoja({
    titulo: 'Facturar con QR',
    html: () => `<div class="visor" aria-hidden="true"><i></i><i></i><i></i><i></i><span>Apunta al código QR</span></div>
      <p class="sub" style="margin:12px 0">Lee «Mi código para facturas» de tu cliente y sigues directo a facturarle; también puedes leer el QR de una factura para verificarla. <b>Demostración:</b> esta versión no usa la cámara; simula una lectura.</p>
      <div class="acciones">
        <button type="button" class="btn sec2" data-act="qr-cliente">${ico('rif')} Simular el código de un cliente</button>
        <button type="button" class="btn sec2" data-act="qr-factura">${ico('factura')} Simular QR de una factura</button></div>
      <label class="campo" style="margin-top:14px"><span>O escribe el código o el RIF del cliente</span><input type="text" data-f="qc" data-in="codigo" value="${esc(escrito)}" placeholder="SENIAT:RIF:J401234567" autocomplete="off" autocapitalize="characters"></label>
      ${error ? `<div class="err" role="alert">${esc(error)}</div>` : ''}
      <div class="acciones"><button type="button" class="btn" data-act="qr-usar">Usar este código</button><button type="button" class="btn-texto centrado" data-act="qr-ajeno">Simular un código que no es de la app</button></div>`,
    entrada: { codigo: (a, el) => { escrito = el.value; error = ''; } },
    act: {
      'qr-usar': a => { const r = leerCodigoFactura(a, escrito); if (r.error) { error = r.error; return a.refrescarHoja(); } a.cerrarHoja(); facturarConRif(a, r.rif); a.toast('RIF leído del código QR'); },
      'qr-ajeno': a => { escrito = 'seniat://app/certificado?solicitud=demo'; error = leerCodigoFactura(a, escrito).error; a.refrescarHoja(); },
      'qr-cliente': a => { a.cerrarHoja(); facturarConRif(a, rifConGuiones(rifDeCodigo(codigoFactura('J-40123456-7')))); a.toast('RIF leído del código QR'); },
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
