/* «Mi código para facturas»: el QR con tu RIF que le muestras a quien te va a facturar (como la app oficial). Se arma en el teléfono. */
import { esc, ico } from '../ui.js';
import { qrSvg } from '../lib/qr.js';
import { codigoFactura, rifConGuiones } from '../lib/qr-factura.js';
import * as F from '../lib/fiscal.js';

const esEmpresa = r => /^[JG]/i.test(r ?? '');
/** Los RIF que puedes mostrar: el tuyo (persona natural o empresa activa) y, si eres persona natural, tus empresas vinculadas y activas. */
export function opcionesCodigo(app) {
  const p = app.store.perfil, ops = [{ rif: p.rif, nombre: p.nombre, personal: !esEmpresa(p.rif) }];
  if (!esEmpresa(p.rif)) for (const e of app.cuenta.obtener().empresas) if (e.estado === 'Activa' && e.rif) ops.push({ rif: e.rif, nombre: e.nombre, personal: false });
  return ops;
}
export default {
  tab: 'facturar',
  titulo: () => 'Mi código',
  subtitulo: () => 'Para facturas',
  atras: () => '#/facturar',
  html(app) {
    const ops = opcionesCodigo(app), i = Math.min(app.s.miCodigo ?? 0, ops.length - 1), o = ops[i];
    const codigo = codigoFactura(o.rif);
    return `<div class="micodigo">
      <div class="mc-qr">${qrSvg(codigo, { tam: 224, etiqueta: `Código QR para facturas de ${o.nombre}` })}</div>
      <div class="mc-id"><b>${esc(o.nombre)}</b><span class="sub">RIF ${esc(F.formatearRif ? F.formatearRif(o.rif) : rifConGuiones(o.rif))} · ${o.personal ? 'Persona natural' : 'Empresa'}</span></div>
      ${ops.length > 1 ? `<button type="button" class="btn linea" data-act="cambiar" style="margin-top:6px">${ico('cambio', 'width="18" height="18"')} Cambiar de RIF</button>` : ''}
      <ul class="mc-notas"><li><b>Sube el brillo si cuesta leerlo.</b> Así el lector lo toma al instante.</li><li><b>Solo lleva el RIF.</b> No da acceso a tu cuenta.</li></ul>
      <div class="aviso warn"><b>Demostración:</b> el código se genera en el teléfono con el formato de la app (<span class="num">${esc(codigo)}</span>). En esta versión no hay cámara para leerlo: en «Facturar» → «Con QR» puedes simular que lo lee.</div>
    </div>`;
  },
  act: {
    cambiar: app => {
      const ops = opcionesCodigo(app);
      app.hoja({
        titulo: '¿Qué código quieres mostrar?',
        html: () => ops.map((o, i) => `<button type="button" class="menu-fila" data-act="elegir" data-i="${i}" aria-pressed="${(app.s.miCodigo ?? 0) === i}"><span class="ic">${ico(o.personal ? 'perfil' : 'catalogo')}</span><span><b>${esc(o.nombre)}</b><span class="sub">RIF ${esc(rifConGuiones(String(o.rif).replace(/-/g, '')))} · ${o.personal ? 'Persona natural' : 'Empresa'}</span></span></button>`).join(''),
        act: { elegir: (a, el) => { a.s.miCodigo = Number(el.dataset.i); a.cerrarHoja(); a.render(); } },
      });
    },
  },
};
