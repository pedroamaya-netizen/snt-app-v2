/* La hoja de firma de la app (simulada): PIN de la cuenta de demostración o rostro/huella. La usan la factura, la retención de ISLR
 * y las declaraciones. `alFirmar(firma)` recibe { metodo, certificado, firmante, fecha }. Nada se envía ni tiene validez fiscal. */
import { esc, ico } from '../ui.js';
import { firma, PIN_DEMO } from '../lib/firma.js';
import { bloqueoCertificado } from './certificado.js';
import { confirmarConRostro } from './rostro.js';

export function pedirFirma(app, { titulo = 'Firmar', intro, resumen = [], final = 'Firmado', alFirmar }) {
  if (bloqueoCertificado(app)) return;
  const f = { pin: '', error: '', ocupada: false };
  const terminar = (a, r) => {
    if (f.ocupada) return; f.ocupada = true;
    const listo = () => { a.cerrarHoja(); alFirmar(r); };
    const raiz = globalThis.document?.getElementById('telefono');
    if (raiz) confirmarConRostro(raiz, { final }, listo); else listo();   // sin pantalla (pruebas) no hay animación
  };
  const html = () => {
    const bloq = firma.bloqueadoHasta();
    return `${resumen.map(([k, v]) => `<div class="fila"><span class="k">${esc(k)}</span><span class="v num">${esc(v)}</span></div>`).join('')}<p class="sub" style="margin:${resumen.length ? '10px' : '0'} 0 12px">${esc(intro)} Es una demostración: no tiene validez fiscal.</p>
      ${bloq ? `<div class="aviso mal">La firma está bloqueada por intentos fallidos hasta ${esc(bloq.slice(11, 16))}. Usa «Firmar con rostro o huella».</div>` : `<label class="campo"><span>PIN de firma</span><input type="password" data-f="pin" data-in="pin" autocomplete="off" inputmode="text"></label>
      ${f.error ? `<div class="err" role="alert">${esc(f.error)}</div>` : `<div class="ayuda">PIN de la cuenta de demostración: <b>${esc(PIN_DEMO)}</b>. Tras 5 fallos se bloquea 15 minutos.</div>`}`}
      <div class="acciones" style="margin-top:14px">
        ${bloq ? '' : '<button type="button" class="btn" data-act="firmar-pin">Firmar con PIN</button>'}
        <button type="button" class="btn sec2" data-act="firmar-app">${ico('escanear')} Firmar con rostro o huella</button></div>
      <p class="sub" style="margin:10px 0 0;text-align:center">Confirmarás con tu rostro o tu huella.</p>`;
  };
  app.hoja({
    titulo, html,
    entrada: { pin: (a, el) => { f.pin = el.value; } },
    act: {
      'firmar-pin': a => { try { terminar(a, firma.verificarPin(f.pin)); } catch (e) { f.error = e.message; a.refrescarHoja(); } },
      'firmar-app': a => terminar(a, firma.simulada()),
    },
  });
}
