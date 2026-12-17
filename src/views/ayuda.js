/* Soporte: Centro de ayuda (13 preguntas fijas + buscador), Ayuda y soporte, Oficinas y Términos y privacidad.
 * El contenido es fijo, como en la app oficial: no hay servicio detrás. Solo la llamada usa algo real (el marcador del teléfono). */
import { esc, ico } from '../ui.js';

const sinTildes = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const negrita = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const TELEFONO = { texto: '0800-SENIAT-1', marcar: '08007364281', horario: 'De lunes a viernes, de 8:00 a. m. a 5:00 p. m.' };

const acordeon = (items, abierta, accion = 'abrir') => `<div class="grupo acordeon">${items.map(([q, a, i]) => `<div class="acc ${abierta === i ? 'abierta' : ''}">
  <button type="button" class="acc-q" data-act="${accion}" data-i="${i}" aria-expanded="${abierta === i}"><span>${esc(q)}</span>${ico('abajo', 'width="18" height="18"')}</button>
  ${abierta === i ? `<div class="acc-a">${negrita(a)}</div>` : ''}</div>`).join('')}</div>`;

/* ---------- Centro de ayuda (/ayuda) ---------- */
const FAQ = [
  ['¿Cuál es mi usuario para ingresar?', 'Si ya tenías cuenta, es el mismo de siempre. Si no, se crea cuando te registras. Si no lo recuerdas, usa **Recuperar mis datos** en la pantalla de ingreso.'],
  ['¿Mi clave de la app sirve en la web?', 'Sí. Usas el mismo usuario y la misma clave en la app y en el portal. Si la cambias en uno, queda cambiada en los dos.'],
  ['Olvidé mi contraseña, ¿qué hago?', 'Toca **¿Olvidaste tu contraseña?**, escribe tu usuario, recibe un código por correo o SMS y crea una clave nueva de 8 a 16 caracteres.'],
  ['No recuerdo mi usuario, mi correo ni mi teléfono', 'Usa **Recuperar mis datos**: validas tu cédula y tu rostro, te mostramos tu usuario y dejamos tu cuenta lista.'],
  ['Ya tenía usuario del SENIAT, ¿cómo entro?', 'Toca **Activa tu cuenta**, escribe tu cédula, valida tu rostro y crea una clave nueva. Te sirve para la app y para la web.'],
  ['¿Cómo activo el ingreso con huella o rostro?', 'Ve a Perfil → Autenticación biométrica y toca **Activar biometría**.'],
  ['¿Cómo descargo mi RIF?', 'Entra a Inicio → **Mi RIF** y usa **Compartir** o **Imprimir** para obtener tu comprobante.'],
  ['¿Qué es la cartelera fiscal?', 'Es lo que tienes por pagar y lo que ya pagaste. En una empresa, también lo declarado y pagado.'],
  ['¿Dónde veo mis obligaciones por vencer?', 'En Cartelera → **Calendario**. En Inicio, la tarjeta de arriba te muestra lo más urgente.'],
  ['¿Cómo pido acceso a una empresa?', 'Ve a Perfil → Mis empresas → **Vincular otra empresa**, elige tu rol (autorizado o representante legal) y la empresa debe aprobar tu solicitud.'],
  ['¿Cómo le doy acceso a mi contador u otra persona?', 'Ve a Perfil → Personas autorizadas → **Invitar usuario**. Indica su cédula y el rol que tendrá.'],
  ['Olvidé la clave de la empresa, ¿qué hago?', 'Toca **¿Olvidaste la clave de la empresa?** y recibe un código en el correo o teléfono de la empresa. Si no tiene, un socio activo debe activar su cuenta natural.'],
  ['¿Mis datos están seguros?', 'Sí. Usamos cifrado y verificación de identidad. Las imágenes de tu rostro y tu cédula solo sirven para validar tu identidad.'],
];
const estadoAyuda = app => (app.s.ayuda ??= { q: '', abierta: -1 });

export const ayuda = {
  tab: 'perfil',
  titulo: () => 'Centro de ayuda',
  atras: () => '#/perfil',
  atrasPrevia: true,
  html(app) {
    const s = estadoAyuda(app), q = sinTildes(s.q.trim().replace(/\*\*/g, ''));
    const vis = FAQ.map(([p, r], i) => [p, r, i]).filter(([p, r]) => !q || sinTildes(p).includes(q) || sinTildes(r.replace(/\*\*/g, '')).includes(q));
    return `<p class="sub" style="margin:0 0 12px">Respuestas rápidas a lo que más nos preguntan.</p>
      <label class="campo"><input type="search" data-f="qa" data-in="q" value="${esc(s.q)}" placeholder="Buscar en la ayuda" aria-label="Buscar en la ayuda" autocomplete="off"></label>
      ${vis.length ? acordeon(vis, s.abierta) : '<div class="card vacio">No encontramos respuestas.<br>Escríbenos desde Ayuda y soporte.</div>'}
      <button type="button" class="btn linea" data-ir="#/ayuda/soporte" style="margin-top:14px">${ico('auricular')} Contactar soporte</button>`;
  },
  entrada: { q: (app, el) => { estadoAyuda(app).q = el.value; app.render(); } },
  act: { abrir: (app, el) => { const s = estadoAyuda(app), i = Number(el.dataset.i); s.abierta = s.abierta === i ? -1 : i; app.render(); } },
};

/* ---------- Ayuda y soporte (/ayuda/soporte) ---------- */
const fila = (i, t, s, atr) => `<button type="button" class="menu-fila" ${atr}><span class="ic">${ico(i)}</span><span><b>${t}</b><span class="sub">${s}</span></span>${ico('der', 'class="chev" width="18" height="18"')}</button>`;
export const soporte = {
  tab: 'perfil',
  titulo: () => 'Ayuda y soporte',
  atras: () => '#/perfil',
  atrasPrevia: true,
  html() {
    return `<p class="sub" style="margin:0 0 12px">Elige cómo quieres comunicarte con el SENIAT.</p>
      <div class="grupo">
        ${fila('telefono', `Llamar al ${TELEFONO.texto}`, TELEFONO.horario, 'data-act="llamar"')}
        ${fila('ubicacion', 'Oficinas del SENIAT', 'Dónde están y su horario', 'data-ir="#/ayuda/oficinas"')}
      </div>
      <div class="sec">Otras opciones</div>
      <div class="grupo"><button type="button" class="menu-fila" data-ir="#/ayuda"><span style="flex:1"><b>Centro de ayuda</b></span>${ico('der', 'class="chev" width="18" height="18"')}</button></div>`;
  },
  act: {
    llamar: async app => {
      if (/Android|iPhone|iPad/i.test(navigator.userAgent)) { location.href = `tel:${TELEFONO.marcar}`; return; }
      try { await navigator.clipboard.writeText(TELEFONO.texto); } catch { /* sin portapapeles */ }
      app.toast('Número copiado');
    },
  },
};

/* ---------- Oficinas (/ayuda/oficinas) ---------- */
const OFICINAS = [
  ['Región Capital, Caracas', 'Torre SENIAT, final Gran Avenida de Sabana Grande, Plaza Venezuela'],
  ['Región Central, Valencia', 'Torre SENIAT, Paseo Cabriales, a una cuadra de la Escuela de Policía, Valencia, Carabobo'],
  ['Región Zuliana, Maracaibo', 'Edificio SENIAT, calle 77 (Boulevard 5 de Julio), entre avenidas 12 y 13, Maracaibo, Zulia'],
  ['Región Los Andes, San Cristóbal', 'San Cristóbal, Táchira'],
  ['Región Nor-Oriental, Barcelona', 'Barcelona, Anzoátegui'],
];
export const oficinas = {
  tab: 'perfil',
  titulo: () => 'Oficinas del SENIAT',
  atras: () => '#/ayuda/soporte',
  atrasPrevia: true,
  html() {
    return `<p class="sub" style="margin:0 0 12px">Ubica la oficina más cercana y su horario de atención.</p>
      ${OFICINAS.map(([n, d], i) => `<div class="card oficina"><div class="of-cab"><span class="ic">${ico('ubicacion')}</span><span><b>${esc(n)}</b><span class="sub">${esc(d)}</span></span></div>
        <div class="of-hora">${ico('reloj', 'width="15" height="15"')} De lunes a viernes, de 8:00 a. m. a 3:30 p. m.</div>
        <button type="button" class="btn linea" data-act="llegar" data-i="${i}">${ico('ruta', 'width="18" height="18"')} Cómo llegar</button></div>`).join('')}`;
  },
  act: {
    llegar: (app, el) => {
      const d = OFICINAS[Number(el.dataset.i)][1];
      const w = window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`SENIAT ${d}`)}`, '_blank', 'noopener');
      if (!w) app.toast('No pudimos abrir el mapa', true);
    },
  },
};

/* ---------- Términos y privacidad (/privacidad) ---------- */
const TERMINOS = [
  ['Términos de uso', 'SeniatApp es el canal móvil del SENIAT para consultar información fiscal y hacer trámites. Quien la usa se compromete a dar datos verdaderos y a cuidar su clave, que es personal e intransferible.'],
  ['Privacidad de tus datos', 'Usamos tus datos solo para prestar los servicios tributarios. No los compartimos con terceros fuera de los casos que la ley establece.'],
  ['Verificación de identidad y biometría', 'La prueba de vida se compara en vivo con el SAIME y la imagen no se guarda. La huella o el rostro quedan en tu teléfono; el SENIAT nunca los recibe.'],
  ['Expediente digital', 'Los documentos que cargas y los que el SENIAT te emite forman tu expediente digital, que puedes consultar y descargar cuando quieras.'],
  ['Notificaciones', 'Las notificaciones de la app tienen valor informativo. Las oficiales se publican también en el buzón tributario.'],
];
export const privacidad = {
  tab: 'perfil',
  titulo: () => 'Términos y privacidad',
  atras: () => '#/perfil',
  html(app) {
    const s = (app.s.priv ??= { abierta: 0 });
    return `<p class="sub" style="margin:0 0 12px">Actualizados el 01/10/2026.</p>${acordeon(TERMINOS.map(([q, a], i) => [q, a, i]), s.abierta)}`;
  },
  act: { abrir: (app, el) => { const s = (app.s.priv ??= { abierta: 0 }), i = Number(el.dataset.i); s.abierta = s.abierta === i ? -1 : i; app.render(); } },
};

/* ---------- Reportar un problema (/reportar) ---------- */
const MOTIVOS = ['La app se cierra o no responde', 'Un dato o un monto es incorrecto', 'No puedo iniciar sesión', 'Un documento no se genera o no se firma', 'Una sugerencia o mejora', 'Otro motivo'];
const rep = app => (app.s.rep ??= { motivo: '', texto: '' });
const listo = s => !!s.motivo && s.texto.trim().length >= 10;
export const reportar = {
  tab: 'perfil',
  titulo: () => 'Reportar un problema',
  atras: () => '#/perfil',
  html(app) {
    const s = rep(app);
    return `<p class="sub" style="margin:0 0 14px">Cuéntanos qué pasó y lo revisamos.</p>
      <label class="campo"><span>Motivo</span><select data-in="motivo"><option value="" ${s.motivo ? '' : 'selected'}>Selecciona</option>${MOTIVOS.map(m => `<option ${s.motivo === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
      <label class="campo"><span>Descripción</span><textarea rows="6" maxlength="300" data-f="rt" data-in="texto" placeholder="Describe lo que ocurre">${esc(s.texto)}</textarea></label>
      <div class="rep-cuenta"><span class="ayuda" id="rep-ayuda">Cuéntanos con al menos 10 caracteres.</span><span class="num" id="rep-n">${s.texto.length}/300</span></div>
      <div class="acciones" style="margin-top:14px"><button type="button" class="btn" data-act="enviar" ${listo(s) ? '' : 'disabled'}>Enviar</button></div>`;
  },
  entrada: {
    motivo: (app, el) => { rep(app).motivo = el.value; const b = document.querySelector('[data-act="enviar"]'); if (b) b.disabled = !listo(rep(app)); },
    texto: (app, el) => { const s = rep(app); s.texto = el.value; const n = document.getElementById('rep-n'); if (n) n.textContent = `${s.texto.length}/300`; const b = document.querySelector('[data-act="enviar"]'); if (b) b.disabled = !listo(s); },
  },
  act: { enviar: app => { const s = rep(app); if (!listo(s)) return; app.cuenta.enviarReporte(s.motivo, s.texto.trim()); app.s.rep = null; app.ir('#/perfil'); app.toast('Reporte enviado. Gracias por avisarnos'); } },
};
