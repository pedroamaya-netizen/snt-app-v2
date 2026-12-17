/* Barra de desplazamiento "overlay" como la de Material en escritorio/web: aparece al mover, se agranda con el cursor encima y se desvanece.
 * En pantallas táctiles no existe (solo el gesto). Es superpuesta: nunca empuja el contenido. */
export function montarBarra(vista, telefono) {
  if (!globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
  const sb = document.createElement('div');
  sb.className = 'sb'; sb.hidden = true; sb.setAttribute('aria-hidden', 'true');
  sb.innerHTML = '<div class="sb-riel"></div><div class="sb-pulgar"></div>';
  telefono.append(sb);
  const pulgar = sb.querySelector('.sb-pulgar');
  let temporizador = 0, encima = false, arrastrando = false, largo = 48;

  const medidas = () => { const { scrollHeight: sh, clientHeight: ch, scrollTop: st } = vista; return { sh, ch, st, util: sh - ch, libre: ch - largo }; };
  const colocar = () => {
    const { sh, ch, st } = medidas();
    if (sh <= ch + 1) { sb.hidden = true; return; }
    sb.hidden = false;
    largo = Math.max(48, (ch * ch) / sh);
    sb.style.top = `${vista.offsetTop}px`; sb.style.height = `${ch}px`;
    pulgar.style.height = `${largo}px`;
    pulgar.style.transform = `translateY(${(st / (sh - ch)) * (ch - largo)}px)`;
  };
  const mostrar = () => {
    sb.classList.add('visible'); clearTimeout(temporizador);
    if (!encima && !arrastrando) temporizador = setTimeout(() => sb.classList.remove('visible'), 600);   // luego se desvanece 300 ms (CSS)
  };

  vista.addEventListener('scroll', () => { colocar(); mostrar(); }, { passive: true });
  new ResizeObserver(colocar).observe(vista);
  new MutationObserver(colocar).observe(vista, { childList: true, subtree: true });
  addEventListener('resize', colocar);

  sb.addEventListener('pointerenter', () => { encima = true; sb.classList.add('hover'); mostrar(); });
  sb.addEventListener('pointerleave', () => { encima = false; if (!arrastrando) sb.classList.remove('hover'); mostrar(); });

  // Clic en el riel: salta a esa posición. Arrastrar el pulgar: desplaza.
  sb.addEventListener('pointerdown', ev => {
    const { util, libre, st } = medidas();
    if (util <= 0) return;
    const r = sb.getBoundingClientRect(), enPulgar = ev.target === pulgar;
    vista.style.scrollBehavior = 'auto';
    if (!enPulgar) vista.scrollTop = ((ev.clientY - r.top - largo / 2) / libre) * util;
    const y0 = ev.clientY, s0 = vista.scrollTop;
    arrastrando = true; sb.classList.add('arrastrando'); sb.setPointerCapture(ev.pointerId); mostrar(); ev.preventDefault();
    const mover = e => { vista.scrollTop = s0 + ((e.clientY - y0) / libre) * util; };
    const soltar = () => {
      arrastrando = false; sb.classList.remove('arrastrando'); vista.style.scrollBehavior = '';
      sb.removeEventListener('pointermove', mover); sb.removeEventListener('pointerup', soltar); sb.removeEventListener('pointercancel', soltar);
      if (!encima) sb.classList.remove('hover'); mostrar();
    };
    sb.addEventListener('pointermove', mover); sb.addEventListener('pointerup', soltar); sb.addEventListener('pointercancel', soltar);
  });
  colocar();
}
