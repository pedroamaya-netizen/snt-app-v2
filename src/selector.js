/* Selector propio para los <select>: el desplegable nativo del navegador se dibuja fuera del teléfono; este se queda dentro.
 * Sigue siendo el <select> de siempre (valor, eventos, teclado): solo cambia cómo se elige. */
import { esc, ico } from './ui.js';

export function montarSelectores(tel) {
  let velo = null, origen = null;
  const cerrar = (devolverFoco = true) => {
    if (!velo) return;
    velo.remove(); velo = null; document.removeEventListener('keydown', teclas, true);
    origen?.setAttribute('aria-expanded', 'false'); if (devolverFoco) origen?.focus({ preventScroll: true }); origen = null;
  };
  const teclas = ev => {
    if (!velo) return;
    const ops = [...velo.querySelectorAll('[role=option]:not([disabled])')], i = ops.indexOf(document.activeElement);
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrar(); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); ops[Math.min(ops.length - 1, i + 1)]?.focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); ops[Math.max(0, i - 1)]?.focus(); }
    else if (ev.key === 'Home') { ev.preventDefault(); ops[0]?.focus(); }
    else if (ev.key === 'End') { ev.preventDefault(); ops.at(-1)?.focus(); }
    else if (ev.key === 'Tab') cerrar(false);
  };
  function abrir(sel) {
    cerrar(false);
    origen = sel; sel.setAttribute('aria-expanded', 'true');
    const opts = [...sel.options];
    velo = document.createElement('div'); velo.className = 'sel-velo';
    velo.innerHTML = `<div class="sel-menu" role="listbox" aria-label="${esc(sel.getAttribute('aria-label') ?? sel.closest('label,.campo')?.querySelector('span')?.textContent ?? 'Opciones')}">${opts.map((o, i) => `<button type="button" role="option" class="sel-op" data-i="${i}" aria-selected="${o.selected}" ${o.disabled ? 'disabled' : ''}><span>${esc(o.textContent)}</span>${o.selected ? ico('check', 'width="18" height="18" stroke-width="2.6"') : ''}</button>`).join('')}</div>`;
    tel.append(velo);
    const m = velo.querySelector('.sel-menu'), t = tel.getBoundingClientRect(), r = sel.getBoundingClientRect(), margen = 10;
    const ancho = Math.min(t.width - margen * 2, Math.max(r.width, 170));
    let izq = Math.min(Math.max(margen, r.left - t.left), t.width - margen - ancho);
    const abajo = t.bottom - r.bottom - margen - 6, arriba = r.top - t.top - margen - 6;
    const alto = Math.min(m.scrollHeight, 300), ponerArriba = abajo < Math.min(alto, 180) && arriba > abajo;
    m.style.width = `${ancho}px`; m.style.left = `${izq}px`;
    m.style.maxHeight = `${Math.max(120, Math.min(300, ponerArriba ? arriba : abajo))}px`;
    if (ponerArriba) { m.style.bottom = `${t.bottom - r.top + 6}px`; m.classList.add('arriba'); } else m.style.top = `${r.bottom - t.top + 6}px`;
    (m.querySelector('[aria-selected=true]') ?? m.querySelector('.sel-op'))?.focus({ preventScroll: true });
    m.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
    document.addEventListener('keydown', teclas, true);
  }
  const esSelector = el => { const s = el?.closest?.('select:not([multiple])'); return s && !s.disabled && tel.contains(s) ? s : null; };
  // El menú se abre al apretar (mousedown). El «click» del mismo gesto cae sobre el velo recién creado y lo cerraba al instante: se descarta.
  let clickDelGesto = false;
  tel.addEventListener('mousedown', ev => { const s = esSelector(ev.target); if (s) { ev.preventDefault(); s.focus({ preventScroll: true }); if (velo) { cerrar(); clickDelGesto = false; } else { abrir(s); clickDelGesto = true; } } else clickDelGesto = false; });
  tel.addEventListener('keydown', ev => { const s = esSelector(ev.target); if (s && !velo && ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(ev.key)) { ev.preventDefault(); abrir(s); } });
  tel.addEventListener('click', ev => {
    if (clickDelGesto) { clickDelGesto = false; return; }
    if (!velo) return;
    const op = ev.target.closest('.sel-op');
    if (op) { const s = origen, i = Number(op.dataset.i); cerrar(); if (s && s.selectedIndex !== i) { s.selectedIndex = i; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    if (!ev.target.closest('.sel-menu')) cerrar();
  });
  window.addEventListener('hashchange', () => cerrar(false));
}
