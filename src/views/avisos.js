/* Anuncios del inicio: tarjetas azules que se deslizan de lado (con topes), una por aviso, y una barrita por tarjeta que marca cuál estás viendo.
 * Mismo lenguaje que la credencial del RIF: fondo azul, tres «S» al fondo y una pastilla de color que dice el tipo de aviso. */
import { esc, ico } from '../ui.js';
import { marcasS } from '../marca.js';

const ICONO = { vence: 'reloj', vencida: 'alertac', logro: 'check', info: 'info' };

const tarjeta = (a, i, n) => `<div class="aviso-t" role="group" aria-roledescription="aviso" aria-label="${i + 1} de ${n}, ${esc(a.etiqueta)}">${marcasS('avisos-s', 330)}
  <span class="aviso-chip ${a.tipo}"><span class="aviso-chip-ic" aria-hidden="true">${ico(ICONO[a.tipo] ?? 'info', 'width="12" height="12" stroke-width="2.5"')}</span>${esc(a.etiqueta)}</span>
  <h2 class="aviso-tit">${esc(a.titulo)}</h2><p class="aviso-txt">${esc(a.texto)}</p>
  <span class="aviso-aire" aria-hidden="true"></span>
  <button type="button" class="aviso-btn" data-act="aviso" data-id="${esc(a.id)}">${esc(a.boton)} ${ico('der', 'width="18" height="18"')}</button></div>`;

export const bloqueAvisos = lista => `<section class="avisos" aria-label="De interés">
  <div class="avisos-pista" tabindex="0">${lista.map((a, i) => tarjeta(a, i, lista.length)).join('')}</div>
  ${lista.length > 1 ? `<div class="avisos-puntos" role="tablist" aria-label="Avisos de hoy">${lista.map((a, i) => `<button type="button" role="tab" aria-selected="${i === 0}" aria-label="Aviso ${i + 1}" data-i="${i}"><i></i></button>`).join('')}</div>` : ''}
</section>`;

/** Engancha el carrusel: marca la barrita activa al deslizar, deja tocar una barrita y, con el mouse, arrastrar. */
export function montarAvisos(raiz) {
  const pista = raiz?.querySelector('.avisos-pista'); if (!pista) return;
  const tarjetas = [...pista.children], puntos = [...raiz.querySelectorAll('.avisos-puntos button')];
  const activa = () => { const paso = tarjetas[1] ? tarjetas[1].offsetLeft - tarjetas[0].offsetLeft : pista.clientWidth; return Math.min(tarjetas.length - 1, Math.max(0, Math.round(pista.scrollLeft / paso))); };
  const pintar = () => { const a = activa(); puntos.forEach((b, i) => { b.setAttribute('aria-selected', String(i === a)); }); };
  pista.addEventListener('scroll', pintar, { passive: true });
  puntos.forEach(b => b.addEventListener('click', () => tarjetas[Number(b.dataset.i)]?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })));
  let x0 = null, s0 = 0, movido = false;
  const suelta = () => { if (x0 == null) return; x0 = null; pista.classList.remove('arrastra'); if (movido) tarjetas[activa()]?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); };
  pista.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; x0 = e.clientX; s0 = pista.scrollLeft; movido = false; });
  pista.addEventListener('pointermove', e => { if (x0 == null) return; const d = e.clientX - x0; if (!movido && Math.abs(d) > 5) { movido = true; pista.classList.add('arrastra'); pista.setPointerCapture(e.pointerId); } if (movido) pista.scrollLeft = s0 - d; });
  pista.addEventListener('pointerup', suelta); pista.addEventListener('pointercancel', suelta);
  pista.addEventListener('click', e => { if (movido) { e.stopPropagation(); e.preventDefault(); movido = false; } }, true);
}
