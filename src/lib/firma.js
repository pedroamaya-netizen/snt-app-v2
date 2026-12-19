/* Firma del documento (simulada): PIN de la cuenta de demostración con 5 intentos y bloqueo de 15 min (misma regla que el core,
 * `dpcVerificarPin`), o «Simular la firma en la app» que hace de teléfono (biometría/QR). Nada llega a un backend ni tiene validez fiscal. */
import { dpcVerificarPin, dpcCaracasIso } from './despacho-core.js';
import { huella as huellaClave } from './certificado.js';

const CLAVE = 'snt-app.firma.v1';
export const PIN_DEMO = 'Fact#2026x';
const nuevo = () => ({ serie: 'CERTIFICADO DE DEMOSTRACIÓN', titular: 'Usuario Demo', pin: PIN_DEMO, intentosFallidos: 0, bloqueadoHasta: null });
const leer = () => { try { return { ...nuevo(), ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return nuevo(); } };
const guardar = c => { try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch { /* sin almacenamiento */ } };

export const firma = {
  certificado: () => { const c = leer(); delete c.pin; return c; },
  /** Lanza Error con `.message` en español si el PIN falla o la firma está bloqueada. */
  verificarPin(pin, ahora = new Date()) {
    const c = leer();
    const entrada = String(pin ?? '');
    try { dpcVerificarPin(c, c.pin?.startsWith('h:') ? huellaClave(entrada) : entrada, dpcCaracasIso(ahora)); } finally { guardar(c); }
    return { metodo: 'PIN', certificado: c.serie, firmante: c.titular, fecha: dpcCaracasIso(ahora) };
  },
  simulada(ahora = new Date()) { const c = leer(); return { metodo: 'BIOMETRIA_APP', certificado: c.serie, firmante: c.titular, fecha: dpcCaracasIso(ahora) }; },
  bloqueadoHasta() { const c = leer(); return c.bloqueadoHasta && new Date(c.bloqueadoHasta) > new Date() ? c.bloqueadoHasta : null; },
  /** El certificado nuevo trae su serie y la huella de su clave («h:…»); sin ellos vuelve el de demostración. */
  fijarCertificado({ serie, clave }) { const c = leer(); c.serie = serie ?? nuevo().serie; c.pin = clave ?? PIN_DEMO; c.intentosFallidos = 0; c.bloqueadoHasta = null; guardar(c); },
  reiniciar() { guardar(nuevo()); },
};
