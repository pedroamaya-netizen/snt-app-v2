/* Datos personales y RIF: credencial del RIF (como la de la app oficial), copiar (Copiar → Copiado ✓), compartir e imprimir el comprobante, y Actualizar RIF (3 pasos). */
import { esc, ico, fechaCorta } from '../ui.js';
import * as F from '../lib/fiscal.js';

const hoyIso = app => new Date(app.hoy().getTime() - 4 * 3600e3).toISOString().slice(0, 10);

/* Trazo de la «S» triple del logo SENIAT (lienzo de 616×460), usada en la credencial. */
const S_MARCA = 'M159.72 33.88 L387.2 0 C290.4 60.5 205.7 121 229.9 174.24 C249.26 217.8 338.8 229.9 333.96 302.5 C329.12 363 271.04 406.56 227.48 430.76 L0 459.8 C72.6 399.3 150.04 338.8 145.2 285.56 C140.36 237.16 48.4 222.64 53.24 150.04 C58.08 91.96 111.32 58.08 159.72 33.88 Z';

export default {
  tab: 'perfil',
  titulo: () => 'Datos personales y RIF',
  atras: () => '#/perfil',
  atrasPrevia: true,
  html(app) {
    const p = app.store.perfil, hoy = hoyIso(app);
    const impreso = String(p.rif ?? '').replace(/-/g, ''), juridica = /^[JG]/i.test(p.rif ?? '');
    return `<div class="acciones dos no-imprimir">
        <button type="button" class="btn" data-act="actualizar">${ico('lapiz')} Actualizar RIF</button>
        <button type="button" class="btn linea" data-act="imprimir">${ico('imprimir')} Imprimir</button></div>
      <div class="rif-card" id="papel">
        <svg class="rif-card__marks" viewBox="0 0 616 460" width="330" aria-hidden="true">${[['#2C3679', 0], ['#3A4590', 114], ['#4E5BA3', 229]].map(([c, x]) => `<path fill="${c}" transform="translate(${x} 0)" d="${S_MARCA}"/>`).join('')}</svg>
        <div class="rif-card__body">
          <div class="rif-card__eyebrow">Registro de Información Fiscal</div>
          <div class="rif-card__rif">${esc(impreso)}</div>
          <div class="rif-card__holder">${esc(String(p.nombre ?? '').toUpperCase())}</div>
          <hr class="rif-card__line">
          <div class="rif-card__meta">Comprobante de RIF, emitido el ${fechaCorta(hoy)}</div>
        </div></div>
      <div class="card rif-datos">
        <div class="rif-fila"><span>${juridica ? 'Razón social' : 'Nombre'}</span><b>${esc(p.nombre)}</b></div>
        <div class="rif-fila"><span>Tipo de contribuyente</span><b>${esc(F.TIPOS[p.tipo].nombre.toUpperCase())}</b></div></div>
      <div class="sec">Domicilio fiscal</div>
      <div class="card" style="font-weight:500">${esc(String(p.domicilio ?? '').toUpperCase())}</div>
      <div class="acciones dos no-imprimir" style="margin-top:12px">
        <button type="button" class="btn sec2" data-act="copiar" id="btn-copiar">${ico('copiar')} Copiar RIF</button>
        <button type="button" class="btn sec2" data-act="compartir">${ico('compartir')} Compartir</button></div>
      <div class="rif-nota"><span class="ic">${ico('info')}</span><div><b>Nota de autenticidad</b>
        <p>Este comprobante es informativo y, en esta demostración, no tiene validez fiscal. Su validez real se verifica con el código QR o consultando el RIF en los servicios oficiales del SENIAT.</p></div></div>`;
  },
  act: {
    copiar: async app => {
      const btn = document.getElementById('btn-copiar'), rif = F.formatearRif(app.store.perfil.rif);
      try { await navigator.clipboard.writeText(rif); } catch { const t = document.createElement('textarea'); t.value = rif; document.body.append(t); t.select(); try { document.execCommand('copy'); } catch { /* sin portapapeles */ } t.remove(); }
      if (btn) { btn.classList.add('copiado'); btn.innerHTML = `${ico('check')} Copiado ✓`; setTimeout(() => { if (btn.isConnected) { btn.classList.remove('copiado'); btn.innerHTML = `${ico('copiar')} Copiar`; } }, 2000); }
    },
    compartir: async app => {
      const p = app.store.perfil, texto = `${p.nombre} · RIF ${F.formatearRif(p.rif)}`;
      try { if (navigator.share) await navigator.share({ title: 'Comprobante Digital de RIF', text: texto }); else { await navigator.clipboard.writeText(texto); app.toast('Datos copiados'); } } catch { /* cancelado */ }
    },
    imprimir: () => window.print(),
    actualizar: app => { app.s.rifAct = null; app.ir('#/rif/actualizar'); },
  },
};


/* ---------- Actualizar RIF: 1 Datos actuales (solo lectura) → 2 Modificaciones (domicilio fiscal) → 3 Confirmación (anterior y nuevo) → resultado.
 * Solo se cambia el domicilio fiscal; RIF, nombre y tipo los asigna el SENIAT. La escritura es inmediata (no queda solicitud pendiente). */
const PASOS = ['Datos actuales', 'Modificaciones', 'Confirmación'];
const estado = app => (app.s.rifAct ??= { paso: 1, nuevo: '', intento: false, listo: null });
const norm = t => String(t ?? '').trim().replace(/\s+/g, ' ');
const errorDomicilio = (nuevo, actual) => {
  const n = norm(nuevo);
  if (n.length < 10) return 'Escribe la dirección completa: calle o avenida, edificio y ciudad.';
  if (n.length > 250) return 'La dirección es demasiado larga (máximo 250 caracteres).';
  if (n.toLowerCase() === norm(actual).toLowerCase()) return 'Escribe un domicilio distinto al actual.';
  return '';
};
const progreso = st => `<div class="dp-prog" role="progressbar" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${st.paso}" aria-valuetext="Paso ${st.paso} de 3: ${PASOS[st.paso - 1]}">${PASOS.map((_, i) => `<i class="${i < st.paso ? 'on' : ''}"></i>`).join('')}</div>
  <p class="dp-paso">Actualizar RIF · Paso ${st.paso} de 3</p><h1 class="pag">${PASOS[st.paso - 1]}</h1>`;
const cta = (boton, atras = true) => `<div class="cta dp-cta"><div class="dp-cta-fila">${atras ? `<button type="button" class="btn linea atras-ic" data-act="atras-paso" aria-label="Volver al paso anterior">${ico('atras')}</button>` : ''}${boton}</div></div>`;
const dato = (et, v) => `<div class="rif-fila"><span>${et}</span><b>${esc(v)}</b></div>`;

export const rifActualizar = {
  tab: 'perfil', sinTitulo: true,
  titulo: () => 'Actualizar RIF',
  atras: () => '#/rif',
  html(app) {
    const st = estado(app), p = app.store.perfil, juridica = /^[JG]/i.test(p.rif ?? '');
    if (st.listo) return `<div class="card rif-listo"><span class="rif-listo__ic">${ico('check')}</span>
        <h1 class="pag">Domicilio fiscal actualizado</h1>
        <p class="sub">El cambio quedó registrado de inmediato en tu RIF. No queda como solicitud pendiente.</p>
        <div class="rif-cambio"><span>Antes</span><b>${esc(st.listo.anterior)}</b></div>
        <div class="rif-cambio nuevo"><span>Ahora</span><b>${esc(st.listo.nuevo)}</b></div></div>
      <div class="cta dp-cta"><button type="button" class="btn" data-act="volver">Volver al comprobante</button></div>`;
    if (st.paso === 1) return `${progreso(st)}
      <div class="card rif-datos">${dato('RIF', F.formatearRif(p.rif))}${dato(juridica ? 'Razón social' : 'Nombre', p.nombre)}${dato('Tipo de contribuyente', F.TIPOS[p.tipo].nombre)}${dato('Domicilio fiscal', p.domicilio)}</div>
      <div class="aviso info"><b>Qué puedes cambiar.</b> Solo el domicilio fiscal. El RIF, el nombre y el tipo de contribuyente los asigna el SENIAT.${juridica ? ' Con la cuenta de una empresa, solo quien tenga permiso para administrar sus datos puede actualizar el RIF.' : ''}</div>
      ${cta('<button type="button" class="btn" data-act="sig">Continuar</button>', false)}`;
    if (st.paso === 2) {
      const err = st.intento ? errorDomicilio(st.nuevo, p.domicilio) : '';
      return `${progreso(st)}
      <label class="campo"><span>Domicilio fiscal nuevo</span>
        <textarea rows="4" maxlength="250" data-f="rd" data-in="domicilio" placeholder="Calle o avenida, edificio, ciudad y estado" ${err ? 'class="malo"' : ''}>${esc(st.nuevo)}</textarea></label>
      ${err ? `<div class="aviso warn" role="alert">${esc(err)}</div>` : '<div class="ayuda">Escribe la dirección tal como debe constar en tu RIF.</div>'}
      ${cta('<button type="button" class="btn" data-act="sig">Continuar</button>')}`;
    }
    return `${progreso(st)}
      <p class="sub" style="margin:0 0 12px">Revisa el cambio antes de confirmarlo.</p>
      <div class="rif-cambio"><span>Domicilio actual</span><b>${esc(p.domicilio)}</b></div>
      <div class="rif-cambio nuevo"><span>Domicilio nuevo</span><b>${esc(norm(st.nuevo))}</b></div>
      <div class="aviso warn">El cambio se aplica de inmediato y sustituye al domicilio fiscal que consta en tu RIF.</div>
      ${cta('<button type="button" class="btn" data-act="confirmar">Confirmar cambio</button>')}`;
  },
  entrada: { domicilio: (app, el) => { estado(app).nuevo = el.value; } },
  act: {
    sig(app) {
      const st = estado(app), p = app.store.perfil;
      if (st.paso === 1) { st.paso = 2; st.intento = false; if (!st.nuevo) st.nuevo = p.domicilio ?? ''; }
      else if (st.paso === 2) { if (errorDomicilio(st.nuevo, p.domicilio)) { st.intento = true; } else st.paso = 3; }
      app.render();
    },
    'atras-paso'(app) { const st = estado(app); st.paso = Math.max(1, st.paso - 1); st.intento = false; app.render(); },
    confirmar(app) {
      const st = estado(app), anterior = app.store.perfil.domicilio, nuevo = norm(st.nuevo);
      if (errorDomicilio(nuevo, anterior)) { st.paso = 2; st.intento = true; app.render(); return; }
      app.store.setPerfil({ domicilio: nuevo });
      st.listo = { anterior, nuevo };
      app.toast('Domicilio fiscal actualizado');
      app.render();
    },
    volver(app) { app.s.rifAct = null; app.ir('#/rif'); },
  },
};
