/* QR de «Mi código para facturas» (mismo formato que la app Dart, invoice_qr.dart): `SENIAT:RIF:` + RIF sin guiones y en mayúsculas.
 * Solo lleva el RIF; los datos fiscales se consultan al leerlo. Se arma en el teléfono, sin servidor. */
const PREFIJO = 'SENIAT:RIF:';
const RIF_SUELTO = /^[VEJGPC]-?\d{6,9}-?\d?$/i;
export const RECHAZO_CODIGO = 'No reconocemos ese código. Pídele al cliente que abra «Mi código para facturas» en su app.';
export const CODIGO_PROPIO = 'Es tu propio código. No puedes facturarte a ti mismo.';
const normalizar = rif => String(rif).replace(/-/g, '').trim().toUpperCase();

export const codigoFactura = rif => `${PREFIJO}${normalizar(rif)}`;
/** El RIF (sin guiones, en mayúsculas) que trae el texto leído, o null si no es un código para facturas (p. ej. el QR del certificado). */
export function rifDeCodigo(texto) {
  const v = String(texto ?? '').trim();
  if (v.toUpperCase().startsWith(PREFIJO)) { const r = normalizar(v.slice(PREFIJO.length)); return RIF_SUELTO.test(r) ? r : null; }
  return RIF_SUELTO.test(v) ? normalizar(v) : null;
}
/** «J501234567» → «J-50123456-7» para mostrarlo; deja igual lo que no encaje. */
export const rifConGuiones = r => { const m = /^([VEJGPC])(\d{6,9})$/.exec(String(r)); if (!m) return String(r); const [, t, d] = m; return /[VE]/.test(t) && d.length < 9 ? `${t}-${d}` : `${t}-${d.slice(0, -1)}-${d.slice(-1)}`; };
