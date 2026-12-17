/* Tu RIF: copiar (Copiar → Copiado ✓), Comprobante Digital imprimible/compartible y obligaciones por terminal. Calendario REFERENCIAL. */
import { esc, ico, fechaCorta, MESES } from '../ui.js';
import * as F from '../lib/fiscal.js';

const hoyIso = app => new Date(app.hoy().getTime() - 4 * 3600e3).toISOString().slice(0, 10);

export default {
  tab: 'perfil',
  titulo: () => 'Datos personales y RIF',
  atras: () => '#/perfil',
  atrasPrevia: true,
  html(app) {
    const p = app.store.perfil, rif = F.formatearRif(p.rif), term = F.terminalRif(p.rif), hoy = hoyIso(app);
    const prox = F.proximasObligaciones(hoy, term, 6);
    return `<div class="doc-papel" id="papel"><div class="sub">Registro Único de Información Fiscal</div>
        <div class="rif-grande rif">${esc(rif)}</div><div style="font-weight:700">${esc(p.nombre)}</div>
        <div class="sub">${esc(p.domicilio)}</div>
        <div class="sub">Contribuyente ${esc(F.TIPOS[p.tipo].nombre)} · Terminal de RIF <b class="num">${esc(term ?? '—')}</b></div>
        <div class="leyenda">Comprobante Digital de RIF · generado el ${fechaCorta(hoy)} · demostración, sin validez fiscal.</div></div>
      <div class="acciones dos no-imprimir">
        <button type="button" class="btn sec2" data-act="copiar" id="btn-copiar">${ico('copiar')} Copiar</button>
        <button type="button" class="btn sec2" data-act="compartir">${ico('compartir')} Compartir</button></div>
      <button type="button" class="btn linea no-imprimir" data-act="imprimir" style="margin-top:8px">${ico('imprimir')} Imprimir comprobante</button>
      <div class="sec no-imprimir">Obligaciones del terminal ${esc(term ?? '')}</div>
      <div class="card no-imprimir">
        <div class="aviso warn"><b>Calendario referencial.</b> Las fechas siguen el supuesto del portal (IVA el día 15 de cada mes, ajustado a día hábil). El calendario oficial por terminal lo publica el SENIAT: verifícalo antes de declarar.</div>
        ${prox.map(e => { const d = F.diasHasta(hoy, e.fecha), [y, m, dd] = e.fecha.split('-').map(Number); return `<div class="cal-item ${e.tipo}"><div class="f"><b class="num">${dd}</b><small>${MESES[m - 1].slice(0, 3)}</small></div>
          <div style="flex:1"><b>${esc(e.titulo)}</b><div class="sub">${esc(e.detalle)} · ${y}</div></div><span class="badge ${d <= 7 ? 'nd' : ''}">${d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `en ${d} días`}</span></div>`; }).join('')}</div>`;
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
  },
};
