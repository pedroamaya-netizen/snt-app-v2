/* Videos de ayuda: lista por categoría con buscador y reproductor de cada video.
 * El catálogo es el de la app oficial; el reproductor es de demostración (cuenta los segundos y los pasos, sin archivo de video). */
import { esc, ico, plural } from '../ui.js';
import { CATEGORIAS, VIDEOS, DESTACADOS, video, duracion } from '../lib/videos.js';

const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const estado = app => (app.s.vids ??= { q: '' });

/** Tarjeta de «Aprende en un minuto» (Perfil). */
export const tarjetaVideo = v => `<button type="button" class="vid-t" data-ir="#/video/${esc(v.id)}" aria-label="${esc(v.titulo)}, ${duracion(v.seg)}">
  <span class="vid-play">${ico('play', 'width="14" height="14"')}</span><span class="vid-dur num">${duracion(v.seg)}</span>
  ${ico(v.icono, 'class="vid-fondo" width="76" height="76" stroke-width="1.4"')}<span class="vid-tit">${esc(v.titulo)}</span></button>`;
export const carruselVideos = () => `<div class="vid-pista">${DESTACADOS.map(id => tarjetaVideo(video(id))).join('')}</div>`;

const fila = v => `<button type="button" class="vid-fila" data-ir="#/video/${esc(v.id)}"><span class="vid-mini"><span class="vid-mini-ic">${ico(v.icono, 'width="22" height="22"')}</span><span class="vid-mini-play">${ico('play', 'width="9" height="9"')}</span></span>
  <span class="vid-fila-t"><b>${esc(v.titulo)}</b><span class="sub num">${duracion(v.seg)}, ${plural(v.pasos, 'paso', 'pasos')}</span></span>${ico('der', 'class="chev" width="18" height="18"')}</button>`;

export const videos = {
  tab: 'perfil',
  titulo: () => 'Videos de ayuda',
  atras: () => '#/perfil',
  atrasPrevia: true,
  html(app) {
    const q = sinTildes(estado(app).q.trim());
    const grupos = CATEGORIAS.map(c => ({ ...c, vs: VIDEOS.filter(v => v.cat === c.id && (!q || sinTildes(v.titulo).includes(q))) })).filter(g => g.vs.length);
    return `<p class="sub" style="margin:0 0 12px">Cada proceso de la app, paso a paso, en un video corto.</p>
      <label class="campo vid-buscar"><span class="vid-lupa">${ico('buscar', 'width="18" height="18"')}</span><input type="search" data-f="qv" data-in="q" value="${esc(estado(app).q)}" placeholder="Buscar un video" aria-label="Buscar un video" autocomplete="off"></label>
      ${q ? '' : `<div class="vid-chips" role="group" aria-label="Categorías">${CATEGORIAS.map(c => `<button type="button" class="chip" data-act="ir-cat" data-c="${c.id}">${esc(c.nombre)}</button>`).join('')}</div>`}
      ${grupos.length ? grupos.map(g => `<div class="sec sec-cuenta" id="cat-${g.id}"><span>${esc(g.nombre)}</span><small class="num">${plural(g.vs.length, 'video', 'videos')}</small></div><div class="grupo">${g.vs.map(fila).join('')}</div>`).join('')
        : '<div class="card vacio">No encontramos videos con ese nombre.</div>'}`;
  },
  entrada: { q: (app, el) => { estado(app).q = el.value; app.render(); } },
  act: { 'ir-cat': (app, el) => document.getElementById(`cat-${el.dataset.c}`)?.scrollIntoView({ block: 'start' }) },
};

/* ---------- Reproductor de demostración ---------- */
const pintarTiempo = (v, t) => {
  const r = document.querySelector('.vp'); if (!r) return false;
  r.querySelector('.vp-prog i').style.width = `${Math.min(100, (t / v.seg) * 100)}%`;
  r.querySelector('.vp-t').textContent = `${duracion(Math.floor(t))} / ${duracion(v.seg)}`;
  r.querySelector('.vp-prog').setAttribute('aria-valuenow', String(Math.floor(t)));
  const paso = Math.min(v.pasos, Math.floor((t / v.seg) * v.pasos) + 1);
  r.querySelector('.vp-paso b').textContent = String(paso);
  r.querySelectorAll('.vp-pasos i').forEach((p, i) => p.classList.toggle('on', i < paso));
  return true;
};
const pintarBoton = (play, fin) => {
  const b = document.querySelector('.vp-play'); if (!b) return;
  b.innerHTML = ico(fin ? 'repetir' : play ? 'pausa' : 'play', 'width="18" height="18"'); b.setAttribute('aria-label', fin ? 'Ver otra vez' : play ? 'Pausar' : 'Reproducir');
  document.querySelector('.vp-escena')?.classList.toggle('en-pausa', !play);
};

export const reproductor = {
  tab: 'perfil',
  titulo: (app, [id]) => video(id)?.titulo ?? 'Video de ayuda',
  atras: () => '#/videos',
  atrasPrevia: true,
  html(app, [id]) {
    const v = video(id); if (!v) return '<div class="card vacio">No encontramos este video.</div><button type="button" class="btn" data-ir="#/videos">Ver todos los videos</button>';
    const cat = CATEGORIAS.find(c => c.id === v.cat)?.nombre;
    return `<p class="sub" style="margin:-4px 0 14px">${esc(cat)} · <span class="num">${plural(v.pasos, 'paso', 'pasos')}</span></p>
      <div class="vp" data-id="${esc(v.id)}">
        <div class="vp-escena" role="img" aria-label="Escena del video: ${esc(v.titulo)}">
          <img class="vp-logo" src="./src/assets/seniat-sintesis-positivo.svg" alt="" width="120" height="34">
          <span class="vp-ic">${ico(v.icono, 'width="34" height="34" stroke-width="1.8"')}</span>
          <div class="vp-paso">Paso <b>1</b> de ${v.pasos}</div>
          <div class="vp-pasos" aria-hidden="true">${Array.from({ length: v.pasos }, () => '<i></i>').join('')}</div>
        </div>
        <div class="vp-barra"><button type="button" class="vp-play" data-act="pp" aria-label="Pausar">${ico('pausa', 'width="18" height="18"')}</button>
          <div class="vp-prog" role="progressbar" aria-label="Avance del video" aria-valuemin="0" aria-valuemax="${v.seg}" aria-valuenow="0"><i></i></div>
          <span class="vp-t num">0:00 / ${duracion(v.seg)}</span>
          <button type="button" class="vp-vol" data-act="vol" aria-pressed="false" aria-label="Silenciar">${ico('volumen', 'width="20" height="20"')}</button></div>
      </div>
      <p class="sub" style="margin:12px 2px 0">Vista de demostración: aquí se reproducirá el video oficial cuando esté conectado.</p>`;
  },
  montar(app, [id]) {
    const v = video(id); clearInterval(app.s.vidT); if (!v) return;
    if (app.s.vid?.id !== id) app.s.vid = { id, t: 0, play: true };
    const s = app.s.vid; pintarTiempo(v, s.t); pintarBoton(s.play, s.t >= v.seg);
    app.s.vidT = setInterval(() => {
      if (!pintarTiempo(v, s.t)) { clearInterval(app.s.vidT); app.s.vid = null; return; }
      if (!s.play) return;
      s.t = Math.min(v.seg, s.t + 0.25); pintarTiempo(v, s.t);
      if (s.t >= v.seg) { s.play = false; pintarBoton(false, true); }
    }, 250);
  },
  act: {
    pp(app, el, ev, [id]) {
      const v = video(id), s = app.s.vid; if (!v || !s) return;
      if (s.t >= v.seg) { s.t = 0; s.play = true; } else s.play = !s.play;
      pintarTiempo(v, s.t); pintarBoton(s.play, false);
    },
    vol(app, el) { const m = el.getAttribute('aria-pressed') !== 'true'; el.setAttribute('aria-pressed', String(m)); el.setAttribute('aria-label', m ? 'Activar sonido' : 'Silenciar'); el.innerHTML = ico(m ? 'silencio' : 'volumen', 'width="20" height="20"'); },
  },
};
