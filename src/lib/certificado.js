/* Certificado de facturación (simulado): sin certificado → en revisión → activo / rechazado; además vencido y revocado. Con él se firman las facturas y los despachos.
 * La clave de firma se guarda solo como huella (no reversible) en este navegador. Nada se envía; el «ente certificador» se simula con botones de demostración. */
import { firma } from './firma.js';

const CLAVE = 'snt-app.certificado.v1';
export const ESTADOS = {
  SIN_CERTIFICADO: { etiqueta: 'Sin certificado', tono: 'nd' },
  EN_TRAMITE: { etiqueta: 'En revisión', tono: 'pend' },
  ACTIVO: { etiqueta: 'Activo', tono: 'ok' },
  RECHAZADO: { etiqueta: 'Rechazado', tono: 'mal' },
  VENCIDO: { etiqueta: 'Vencido', tono: 'mal' },
  REVOCADO: { etiqueta: 'Revocado', tono: 'mal' },
};
export const CUSTODIAS = [
  { id: 'TELEFONO', etiqueta: 'En este teléfono', detalle: 'La clave queda protegida con tu huella o rostro. Firma también las proformas.' },
  { id: 'SERVIDOR', etiqueta: 'En el servidor', detalle: 'El servidor firma por ti con tu clave. Sirve desde cualquier equipo.' },
];

/* ---------- Reglas de la clave de firma (las de la app Dart y del core facturador, `ReglasPin.esFuerte`) ---------- */
const clase = c => (/[0-9]/.test(c) ? 'd' : /[a-z]/i.test(c) ? 'l' : 's');
const hayRepeticion = k => { const l = k.toLowerCase(); for (let i = 2; i < l.length; i++) if (l[i] === l[i - 1] && l[i] === l[i - 2]) return true; return false; };
function haySecuencia(k) {   // cuatro letras o cuatro dígitos seguidos que suben o bajan de uno en uno; un símbolo o pasar de letra a dígito corta la serie
  const l = k.toLowerCase();
  for (let i = 0; i + 3 < l.length; i++) {
    const q = [l[i], l[i + 1], l[i + 2], l[i + 3]], c = clase(q[0]);
    if (c === 's' || !q.every(x => clase(x) === c)) continue;
    const d = q[1].charCodeAt(0) - q[0].charCodeAt(0);
    if ((d === 1 || d === -1) && q.every((x, j) => j === 0 || x.charCodeAt(0) - q[j - 1].charCodeAt(0) === d)) return true;
  }
  return false;
}
export const REGLAS_CLAVE = [
  { id: 'largo', etiqueta: 'De 8 a 64 caracteres', ok: k => k.length >= 8 && k.length <= 64 },
  { id: 'mayuscula', etiqueta: 'Al menos una letra mayúscula', ok: k => /[A-Z]/.test(k) },
  { id: 'minuscula', etiqueta: 'Al menos una letra minúscula', ok: k => /[a-z]/.test(k) },
  { id: 'numero', etiqueta: 'Al menos un número', ok: k => /[0-9]/.test(k) },
  { id: 'simbolo', etiqueta: 'Al menos un símbolo (por ejemplo . @ # * -)', ok: k => /[!-/:-@[-`{-~]/.test(k) },
  { id: 'debil', etiqueta: 'Sin repeticiones ni secuencias (aaa, 1234)', ok: k => k.length > 0 && !hayRepeticion(k) && !haySecuencia(k) },
  { id: 'juego', etiqueta: 'Solo letras sin acentos, números y símbolos, sin espacios', ok: k => /^[!-~]+$/.test(k) },
];
export const reglasClave = k => REGLAS_CLAVE.map(r => ({ id: r.id, etiqueta: r.etiqueta, ok: r.ok(String(k ?? '')) }));
export const claveValida = k => reglasClave(k).every(r => r.ok);
/** Huella no reversible de la clave (FNV-1a doble, en hexadecimal): basta para la demostración, no es criptografía. */
export function huella(s) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (const ch of String(s)) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b + c, 0x85ebca6b) >>> 0; b ^= b >>> 13; }
  return `h:${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}
export const cedulaValida = c => /^\d{6,9}$/.test(String(c ?? ''));

const SEMILLA = () => ({ estado: 'ACTIVO', serie: 'CERTIFICADO DE DEMOSTRACIÓN', emitidoEl: null, venceEl: null, solicitadoEl: null, cedula: '', custodia: 'TELEFONO', claveHuella: null, motivo: null, bitacora: [] });

export function crearCertificado(app, storage = globalThis.localStorage) {
  const leer = () => { try { const j = JSON.parse(storage?.getItem(CLAVE) ?? 'null'); return j && typeof j === 'object' ? { ...SEMILLA(), ...j } : SEMILLA(); } catch { return SEMILLA(); } };
  let e = leer();
  const guardar = () => { try { storage?.setItem(CLAVE, JSON.stringify(e)); } catch { /* sin almacenamiento */ } };
  const ahora = () => (app?.hoy?.() ?? new Date());
  const nota = texto => { e.bitacora = [{ fecha: ahora().toISOString(), texto }, ...e.bitacora].slice(0, 30); };
  const api = {
    datos: () => ({ ...e, estado: api.estado() }),
    /** Estado vigente: un certificado activo cuya fecha ya pasó se muestra como vencido. */
    estado: () => (e.estado === 'ACTIVO' && e.venceEl && new Date(e.venceEl) <= ahora() ? 'VENCIDO' : e.estado),
    puedeFirmar: () => api.estado() === 'ACTIVO',
    /** Texto que explica por qué no se puede firmar (o null si se puede). */
    motivoBloqueo() {
      const s = api.estado(); if (s === 'ACTIVO') return null;
      return { SIN_CERTIFICADO: 'Todavía no tienes un certificado de facturación. Solicítalo para poder firmar.', EN_TRAMITE: 'Tu solicitud está en revisión. Podrás firmar cuando el ente certificador la apruebe.', RECHAZADO: 'El ente certificador rechazó tu solicitud. Puedes volver a pedirlo.', VENCIDO: 'Tu certificado de facturación venció. Solicita uno nuevo para seguir firmando.', REVOCADO: 'Tu certificado de facturación fue revocado. Solicita uno nuevo para seguir firmando.' }[s];
    },
    /** PIN que espera el firmador cuando el certificado se pidió con una clave propia; null si se usa el PIN de demostración. */
    pinInterno: () => e.claveHuella,
    pinDe: pin => (e.claveHuella ? huella(pin) : pin),
    solicitar({ cedula, clave, clave2, custodia, acepta }) {
      if (!['SIN_CERTIFICADO', 'RECHAZADO', 'VENCIDO', 'REVOCADO'].includes(api.estado())) throw new Error('Ya tienes un certificado o una solicitud en curso.');
      if (!cedulaValida(cedula)) throw new Error('Escribe la cédula del titular (6 a 9 dígitos).');
      if (!claveValida(clave)) throw new Error('La clave de firma no cumple todas las reglas.');
      if (clave !== clave2) throw new Error('Las dos claves no coinciden.');
      if (!CUSTODIAS.some(c => c.id === custodia)) throw new Error('Elige dónde se guarda la clave.');
      if (!acepta) throw new Error('Acepta las condiciones del certificado para continuar.');
      e = { ...e, estado: 'EN_TRAMITE', cedula: String(cedula), custodia, claveHuella: huella(clave), solicitadoEl: ahora().toISOString(), motivo: null, serie: null, emitidoEl: null, venceEl: null };
      nota('Solicitud enviada para revisión'); guardar(); return api.datos();
    },
    /** Demostración: responde el ente certificador. */
    resolver(aprobar, motivo = 'Los datos del titular no coinciden con el registro.') {
      if (e.estado !== 'EN_TRAMITE') throw new Error('No hay una solicitud en revisión.');
      const hoy = ahora();
      if (aprobar) {
        const v = new Date(hoy); v.setUTCFullYear(v.getUTCFullYear() + 2);
        e = { ...e, estado: 'ACTIVO', serie: `CFE-${hoy.toISOString().slice(0, 10).replace(/-/g, '')}-${e.cedula.slice(-4).padStart(4, '0')}`, emitidoEl: hoy.toISOString(), venceEl: v.toISOString(), motivo: null };
        nota('Certificado aprobado y activo'); firma.fijarCertificado({ serie: e.serie, clave: e.claveHuella });
        app.push?.enviar({ categoria: 'seguridad', titulo: 'Tu certificado de facturación está activo', texto: 'Ya puedes firmar facturas, notas y despachos desde tu teléfono.', ir: '#/certificado', tono: 'ok', icono: 'escudo' });
      } else { e = { ...e, estado: 'RECHAZADO', motivo }; nota(`Solicitud rechazada: ${motivo}`); app.push?.enviar({ categoria: 'seguridad', titulo: 'Rechazaron tu solicitud de certificado', texto: motivo, ir: '#/certificado', tono: 'mal', icono: 'escudo' }); }
      guardar(); return api.datos();
    },
    /** Demostración: adelanta el vencimiento (el certificado queda vencido de inmediato). */
    vencer() { if (e.estado !== 'ACTIVO') throw new Error('Solo un certificado activo puede vencer.'); e = { ...e, venceEl: new Date(ahora().getTime() - 864e5).toISOString() }; nota('El certificado venció'); guardar(); return api.datos(); },
    revocar(motivo = '') {
      if (api.estado() !== 'ACTIVO') throw new Error('Solo se revoca un certificado activo.');
      e = { ...e, estado: 'REVOCADO', motivo: String(motivo).trim() || null, claveHuella: null };
      nota('Certificado revocado por el titular'); firma.fijarCertificado({ serie: null, clave: null }); guardar(); return api.datos();
    },
    resumen: () => ({ estado: api.estado() }),
    reiniciar() { e = SEMILLA(); guardar(); firma.reiniciar(); },
  };
  return api;
}
