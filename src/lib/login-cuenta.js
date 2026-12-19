/* Piezas del acceso con clave (todo simulado en el teléfono, sin servidor): imagen de verificación (captcha), código por correo,
 * reglas de la clave nueva y validaciones de cédula/RIF y correo. */
export const REGLAS_CLAVE_CUENTA = [[/^.{8,64}$/s, '8 a 64 caracteres'], [/[A-Z]/, 'una mayúscula'], [/[a-z]/, 'una minúscula'], [/\d/, 'un número']];
export const faltasClaveCuenta = c => REGLAS_CLAVE_CUENTA.filter(([re]) => !re.test(String(c ?? ''))).map(([, t]) => t);
export const claveCuentaValida = c => faltasClaveCuenta(c).length === 0;
export const correoValido = c => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(c ?? '').trim());
export const identificacionValida = t => /^[VEJGP]-?\d{6,9}(-?\d)?$/i.test(String(t ?? '').trim());
export const enmascararCorreo = c => { const [u = '', d = ''] = String(c).trim().split('@'); return `${u.slice(0, 2)}${'*'.repeat(Math.max(3, u.length - 2))}@${d}`; };

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sin O/0 ni I/1 para no confundir
/** Imagen de verificación: 5 caracteres deformados con rayas, como SVG. `rand` se inyecta para probar. */
export function crearCaptcha(rand = Math.random, n = 5) {
  const texto = Array.from({ length: n }, () => LETRAS[Math.floor(rand() * LETRAS.length)]).join('');
  const r = (a, b) => a + rand() * (b - a);
  const letras = [...texto].map((ch, i) => `<text x="${14 + i * 30}" y="${r(34, 42).toFixed(1)}" font-size="${r(26, 32).toFixed(0)}" font-weight="700" font-family="Arial, sans-serif" fill="hsl(${Math.floor(r(200, 240))} 55% ${Math.floor(r(22, 38))}%)" transform="rotate(${r(-22, 22).toFixed(1)} ${22 + i * 30} 30)">${ch}</text>`).join('');
  const rayas = Array.from({ length: 5 }, () => `<path d="M${r(0, 20).toFixed(0)} ${r(5, 50).toFixed(0)} Q ${r(60, 90).toFixed(0)} ${r(0, 56).toFixed(0)} ${r(120, 170).toFixed(0)} ${r(5, 50).toFixed(0)}" stroke="hsl(${Math.floor(r(0, 360))} 40% 55% / .55)" stroke-width="1.6" fill="none"/>`).join('');
  return { texto, svg: `<svg viewBox="0 0 170 56" role="img" aria-label="Imagen de verificación de ${n} caracteres" xmlns="http://www.w3.org/2000/svg"><rect width="170" height="56" rx="10" fill="#eef2f9"/>${rayas}${letras}</svg>` };
}
export const captchaOk = (captcha, escrito) => !!captcha && String(escrito ?? '').trim().toUpperCase() === captcha.texto;
/** Código de 6 dígitos que «llega por correo» (en la demostración se muestra en pantalla). */
export const codigoPorCorreo = (rand = Math.random) => String(Math.floor(rand() * 1e6)).padStart(6, '0');
