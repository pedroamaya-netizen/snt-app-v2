/* Certificado de facturación: estado, solicitud (cédula, clave de firma con sus reglas, dónde se guarda), revocación y bitácora.
 * Todo simulado: el «ente certificador» se maneja con los botones de demostración. */
import { esc, ico, fechaCorta, hora } from '../ui.js';
import * as C from '../lib/certificado.js';

const chip = s => `<span class="chip-${{ ok: 'ok', pend: 'pend', mal: 'mal', nd: 'pend' }[C.ESTADOS[s].tono]}">${C.ESTADOS[s].etiqueta}</span>`;
const fecha = iso => (iso ? `${fechaCorta(iso)}` : '—');

/** Si el certificado no está activo, abre una hoja que lo explica y devuelve true (para detener la firma). */
export function bloqueoCertificado(app) {
  const motivo = app.certificado?.motivoBloqueo?.(); if (!motivo) return false;
  app.hoja({
    titulo: 'No puedes firmar todavía',
    html: () => `<p class="sub" style="margin:0 0 14px">${esc(motivo)}</p><div class="acciones"><button type="button" class="btn" data-act="ir-cert">Ir al certificado de facturación</button></div>`,
    act: { 'ir-cert': a => { a.cerrarHoja(); a.ir('#/certificado'); } },
  });
  return true;
}

function hojaSolicitud(app) {
  const p = app.store.perfil, natural = !/^[JG]/i.test(p.rif ?? '');
  const f = { cedula: natural ? (p.rif.match(/\d{6,9}/)?.[0] ?? '') : '', clave: '', clave2: '', custodia: 'TELEFONO', acepta: false, ver: false, err: '' };
  app.hoja({
    titulo: 'Solicitar certificado',
    html: () => {
      const reglas = C.reglasClave(f.clave);
      return `<p class="sub" style="margin:0 0 10px">${natural ? 'El certificado queda a tu nombre.' : 'El certificado queda a nombre de la persona que firma por la empresa.'}</p>
      <label class="campo"><span>Cédula del titular</span><input type="text" inputmode="numeric" data-f="ced" data-in="cedula" value="${esc(f.cedula)}" placeholder="12345678" autocomplete="off"></label>
      <label class="campo"><span>Clave de firma</span><input type="${f.ver ? 'text' : 'password'}" data-f="cl" data-in="clave" value="${esc(f.clave)}" autocomplete="new-password" spellcheck="false"></label>
      <ul class="reglas" aria-label="Reglas de la clave">${reglas.map(r => `<li class="${f.clave ? (r.ok ? 'ok' : 'no') : ''}">${f.clave && r.ok ? '✓' : '•'} ${esc(r.etiqueta)}</li>`).join('')}</ul>
      <label class="campo"><span>Repite la clave</span><input type="${f.ver ? 'text' : 'password'}" data-f="cl2" data-in="clave2" value="${esc(f.clave2)}" autocomplete="new-password" spellcheck="false"></label>
      <label class="check"><input type="checkbox" data-in="ver" ${f.ver ? 'checked' : ''}> Mostrar las claves</label>
      <div class="sub" style="margin:12px 0 6px">¿Dónde se guarda la clave?</div>
      <div class="roles" role="radiogroup" aria-label="Custodia">${C.CUSTODIAS.map(c => `<button type="button" role="radio" aria-checked="${f.custodia === c.id}" aria-pressed="${f.custodia === c.id}" class="rol" data-act="custodia" data-v="${c.id}"><span class="rol-pto"></span><span><b>${c.etiqueta}</b><span class="sub">${c.detalle}</span></span></button>`).join('')}</div>
      <label class="check" style="margin-top:12px"><input type="checkbox" data-in="acepta" ${f.acepta ? 'checked' : ''}> Acepto las condiciones del certificado de facturación. Sin tu clave no se puede recuperar.</label>
      ${f.err ? `<div class="err" role="alert">${esc(f.err)}</div>` : ''}
      <div class="aviso" style="margin-top:12px">Demostración: la solicitud no sale de este navegador y la clave se guarda solo como huella.</div>
      <button type="button" class="btn" data-act="enviar" style="margin-top:12px">Enviar solicitud</button>`;
    },
    entrada: {
      cedula: (a, el) => { f.cedula = el.value.replace(/\D/g, '').slice(0, 9); },
      clave: (a, el) => { f.clave = el.value; a.refrescarHoja(); }, clave2: (a, el) => { f.clave2 = el.value; },
      ver: (a, el) => { f.ver = el.checked; a.refrescarHoja(); }, acepta: (a, el) => { f.acepta = el.checked; },
    },
    act: {
      custodia: (a, el) => { f.custodia = el.dataset.v; a.refrescarHoja(); },
      enviar: a => { try { a.certificado.solicitar(f); a.cerrarHoja(); a.render(); a.toast('Solicitud enviada: queda en revisión'); } catch (e) { f.err = e.message; a.refrescarHoja(); } },
    },
  });
}

function hojaRevocar(app) {
  const f = { motivo: '', ok: false, err: '' };
  app.hoja({
    titulo: 'Revocar certificado',
    html: () => `<p class="sub" style="margin:0 0 10px">Al revocarlo dejarás de poder firmar facturas y despachos hasta que solicites uno nuevo. No se puede deshacer.</p>
      <label class="campo"><span>Motivo (opcional)</span><input type="text" data-f="mot" data-in="motivo" value="${esc(f.motivo)}" maxlength="120" placeholder="Por ejemplo: perdí mi teléfono"></label>
      <label class="check"><input type="checkbox" data-in="ok" ${f.ok ? 'checked' : ''}> Entiendo que la revocación es definitiva</label>
      ${f.err ? `<div class="err" role="alert">${esc(f.err)}</div>` : ''}
      <div class="acciones dos" style="margin-top:14px"><button type="button" class="btn linea" data-act="__cerrar">Cancelar</button><button type="button" class="btn peligro" data-act="revocar-ok">Revocar</button></div>`,
    entrada: { motivo: (a, el) => { f.motivo = el.value; }, ok: (a, el) => { f.ok = el.checked; } },
    act: { 'revocar-ok': a => { if (!f.ok) { f.err = 'Confirma que entiendes la revocación.'; return a.refrescarHoja(); } a.certificado.revocar(f.motivo); a.cerrarHoja(); a.render(); a.toast('Certificado revocado'); } },
  });
}

export const certificado = {
  tab: 'servicios',
  titulo: () => 'Certificado de facturación',
  atras: () => '#/servicios',
  html(app) {
    const d = app.certificado.datos(), s = d.estado;
    const filas = [['Estado', chip(s)], d.serie ? ['Serie', `<span class="num">${esc(d.serie)}</span>`] : null, d.emitidoEl ? ['Emitido', fecha(d.emitidoEl)] : null, d.venceEl ? ['Vence', fecha(d.venceEl)] : null,
      d.cedula ? ['Titular', `<span class="num">V-${esc(d.cedula)}</span>`] : null, d.solicitadoEl && s !== 'ACTIVO' ? ['Solicitado', fecha(d.solicitadoEl)] : null,
      d.estado !== 'SIN_CERTIFICADO' && d.custodia && d.cedula ? ['Clave guardada', esc(C.CUSTODIAS.find(c => c.id === d.custodia)?.etiqueta ?? '')] : null].filter(Boolean);
    const mensaje = {
      SIN_CERTIFICADO: ['Sin certificado', 'Con el certificado firmas tus facturas y despachos. Solicítalo una sola vez.'],
      EN_TRAMITE: ['Tu solicitud está en revisión', 'El ente certificador la revisa. Te avisaremos cuando esté lista; mientras tanto no puedes firmar.'],
      ACTIVO: ['Certificado activo', 'Ya puedes firmar facturas, notas, proformas y despachos.'],
      RECHAZADO: ['Solicitud rechazada', d.motivo ?? ''], VENCIDO: ['Certificado vencido', 'Solicita uno nuevo para seguir firmando.'], REVOCADO: ['Certificado revocado', d.motivo ? `Motivo: ${d.motivo}` : 'Solicita uno nuevo para seguir firmando.'],
    }[s];
    const puedePedir = ['SIN_CERTIFICADO', 'RECHAZADO', 'VENCIDO', 'REVOCADO'].includes(s);
    return `<div class="card cert-estado ${C.ESTADOS[s].tono}"><div class="cert-ic">${ico('rif', 'width="26" height="26"')}</div><div><b>${esc(mensaje[0])}</b><p class="sub" style="margin:2px 0 0">${esc(mensaje[1])}</p></div></div>
      <div class="grupo" style="margin-top:12px"><div class="card" style="padding:4px 16px">${filas.map(([k, v]) => `<div class="fila"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('')}</div></div>
      <div class="acciones" style="margin-top:14px">${puedePedir ? '<button type="button" class="btn" data-act="solicitar">Solicitar certificado</button>' : ''}${s === 'ACTIVO' ? '<button type="button" class="btn peligro" data-act="revocar">Revocar certificado</button>' : ''}</div>
      ${s === 'EN_TRAMITE' ? `<ol class="pasos-cert"><li class="hecho">Solicitud enviada</li><li class="actual">Revisión del ente certificador</li><li>Certificado activo</li></ol>` : ''}
      <details class="demo-tools" style="margin-top:16px"><summary>Herramientas de demostración</summary>
        <p class="sub" style="margin:10px 0 8px">Simula la respuesta del ente certificador.</p>
        <div class="chips"><button type="button" class="chip" data-act="aprobar" ${s === 'EN_TRAMITE' ? '' : 'disabled'}>Aprobar la solicitud</button><button type="button" class="chip" data-act="rechazar" ${s === 'EN_TRAMITE' ? '' : 'disabled'}>Rechazarla</button><button type="button" class="chip" data-act="vencer" ${s === 'ACTIVO' ? '' : 'disabled'}>Hacer que venza</button></div></details>
      ${d.bitacora.length ? `<div class="sec">Historial</div><div class="grupo">${d.bitacora.map(b => `<div class="menu-fila una"><span><b>${esc(b.texto)}</b><span class="sub">${fechaCorta(b.fecha)} ${hora(b.fecha)}</span></span></div>`).join('')}</div>` : ''}`;
  },
  act: {
    solicitar: app => hojaSolicitud(app),
    revocar: app => hojaRevocar(app),
    aprobar: app => { app.certificado.resolver(true); app.render(); app.toast('Certificado aprobado: ya puedes firmar'); },
    rechazar: app => { app.certificado.resolver(false); app.render(); app.toast('Solicitud rechazada', true); },
    vencer: app => { app.certificado.vencer(); app.render(); app.toast('El certificado venció', true); },
  },
};
