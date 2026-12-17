/* Confirmación biométrica simulada (como en la app oficial): «Rostro» → «Rostro reconocido» (aro y marca verdes) → resultado.
 * No usa la cámara. Se pinta dentro del teléfono, bloquea los toques mientras dura y llama a `alTerminar` al acabar. */
import { esc } from '../ui.js';

const CARA = `<svg class="rs-cara" viewBox="0 0 64 64" width="76" height="76" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path class="rs-esq" d="M9 22v-6a7 7 0 0 1 7-7h6M42 9h6a7 7 0 0 1 7 7v6M55 42v6a7 7 0 0 1-7 7h-6M22 55h-6a7 7 0 0 1-7-7v-6"/>
  <path class="rs-rasgo" d="M24 25v5M40 25v5M32 25v9h-3M23 41c4.4 4.8 13.6 4.8 18 0"/></svg>`;
const ARO = `<svg class="rs-aro" viewBox="0 0 64 64" width="76" height="76" fill="none" aria-hidden="true">
  <circle class="rs-punto" cx="32" cy="32" r="2.4" fill="currentColor"/>
  <circle class="rs-circulo" cx="32" cy="32" r="26" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" pathLength="100"/>
  <path class="rs-marca" d="M20.5 33.5l8 8 15-17" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" pathLength="100"/></svg>`;
const OK = `<svg class="rs-ok" viewBox="0 0 64 64" width="64" height="64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#1E7A46"/>
  <path class="rs-marca" d="M19 33.5l9 9 17-19" stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round" pathLength="100"/></svg>`;

const reducido = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** `final`: texto de la última pantalla («Factura emitida»). Devuelve una función para cancelar. */
export function confirmarConRostro(raiz, { final = 'Listo' } = {}, alTerminar = () => {}) {
  const velo = document.createElement('div');
  velo.className = 'rs-velo'; velo.setAttribute('role', 'status'); velo.setAttribute('aria-live', 'polite');
  const pinta = (fase, texto, icono) => { velo.innerHTML = `<div class="rs-card rs-${fase}">${icono}<b>${esc(texto)}</b></div>`; };
  raiz.append(velo); pinta('busca', 'Rostro', CARA);
  const t = reducido() ? [250, 250, 500] : [1100, 1150, 1000], sinFinal = final == null;
  const ids = [
    setTimeout(() => pinta('reconoce', 'Rostro reconocido', ARO), t[0]),
    sinFinal ? 0 : setTimeout(() => pinta('final', final, OK), t[0] + t[1]),
    setTimeout(() => { velo.classList.add('sale'); setTimeout(() => { velo.remove(); alTerminar(); }, reducido() ? 0 : 160); }, t[0] + t[1] + (sinFinal ? 350 : t[2])),
  ];
  return () => { ids.forEach(clearTimeout); velo.remove(); };
}
