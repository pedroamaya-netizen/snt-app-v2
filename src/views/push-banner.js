/* Aviso emergente de un push simulado (arriba del teléfono, 5 s). Tocarlo abre lo que dice; deslizarlo hacia arriba o la «×» lo cierra. */
import { esc, ico } from '../ui.js';

const reducido = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export function montarPush(app) {
  const tel = typeof document !== 'undefined' && document.getElementById('telefono'); if (!tel || document.getElementById('push-banner')) return;
  const el = document.createElement('div'); el.id = 'push-banner'; el.className = 'push'; el.hidden = true; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); tel.appendChild(el);
  let t = null, y0 = null;
  const cerrar = () => { clearTimeout(t); el.classList.remove('entra'); setTimeout(() => { if (!el.classList.contains('entra')) el.hidden = true; }, reducido() ? 0 : 220); };
  app.push.suscribir(p => {
    el.innerHTML = `<button type="button" class="push-c" data-push="abrir"><span class="push-ic">${ico(p.icono, 'width="20" height="20"')}</span><span class="push-t"><span class="push-app">SeniatApp · ahora · <i>demostración</i></span><b>${esc(p.titulo)}</b><span>${esc(p.texto)}</span></span></button><button type="button" class="push-x" data-push="cerrar" aria-label="Cerrar aviso">${ico('cerrar', 'width="16" height="16"')}</button>`;
    el.hidden = false; requestAnimationFrame(() => el.classList.add('entra')); clearTimeout(t); t = setTimeout(cerrar, 5000);
    el.onclick = ev => { const a = ev.target.closest('[data-push]')?.dataset.push; if (a === 'cerrar') return cerrar(); if (a === 'abrir') { cerrar(); app.notificaciones.marcar?.(p.id); app.ir(p.ir); } };
  });
  el.addEventListener('pointerdown', ev => { y0 = ev.clientY; }); el.addEventListener('pointerup', ev => { if (y0 != null && y0 - ev.clientY > 24) cerrar(); y0 = null; });
}
