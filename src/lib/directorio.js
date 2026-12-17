/* Consulta de RIF o cédula (autocompleta nombre y domicilio). En snt-web es GET /api/taxpayers/billing-parties/{rif};
 * aquí es un directorio de demostración pequeño y local: lo que no está responde «no encontrado», como el servicio real. */
export const TIPOS_RIF = [
  { v: 'V', nombre: 'Persona natural venezolana' }, { v: 'E', nombre: 'Persona natural extranjera' },
  { v: 'J', nombre: 'Persona jurídica' }, { v: 'G', nombre: 'Ente gubernamental' }, { v: 'P', nombre: 'Pasaporte' },
];
const DIRECTORIO = {
  J412345670: { nombre: 'INVERSIONES LARA 2020, C.A.', domicilio: 'Av. Lara, Barquisimeto, Lara' },
  J304567891: { nombre: 'COMERCIAL LOS ANDES C.A.', domicilio: 'Calle 5, Mérida, Mérida' },
  J309876541: { nombre: 'COMERCIAL ORIENTE C.A.', domicilio: 'Calle 8, Maracay, Aragua' },
  J298765432: { nombre: 'PAPELERÍA CENTRAL C.A.', domicilio: 'Av. Bolívar, Valencia, Carabobo' },
  J401234567: { nombre: 'DISTRIBUIDORA ÁVILA, C.A.', domicilio: 'Av. Principal de Los Ruices, Caracas' },
  J309876543: { nombre: 'JOYERÍA CARACAS, C.A.', domicilio: 'Centro Comercial Sambil, nivel Feria, Caracas' },
  V12345678: { nombre: 'PEDRO JOSÉ PÉREZ GÓMEZ', domicilio: 'Caracas' },
  V14567890: { nombre: 'JOSÉ RODRÍGUEZ', domicilio: 'Valencia' },
  V15555666: { nombre: 'ANA MARÍA GONZÁLEZ', domicilio: 'Maracaibo, Zulia' },
};
const SOLO = s => String(s ?? '').replace(/\D/g, '');
/** J, G y P llevan siempre su dígito verificador: sin él, el último dígito se leería como verificador y saldría otro RIF. */
export function rifPartes(tipo, numero) {
  const d = SOLO(numero);
  const conVerif = tipo === 'J' || tipo === 'G' || tipo === 'P';
  if (tipo === 'P') return d.length >= 5 && d.length <= 12 ? { ok: true, rif: `P-${d}`, clave: `P${d}` } : { ok: false, ayuda: 'Escribe el número de pasaporte con su dígito final.' };
  if (conVerif) return /^\d{7,9}-?\d$/.test(String(numero).trim()) || (d.length >= 8 && d.length <= 10) ? { ok: true, rif: `${tipo}-${d.slice(0, -1)}-${d.slice(-1)}`, clave: `${tipo}${d}` } : { ok: false, ayuda: 'Escribe el RIF con su dígito verificador, por ejemplo 40123456-7.' };
  if (d.length >= 6 && d.length <= 9) return { ok: true, rif: `${tipo}-${d}`, clave: `${tipo}${d}` };
  if (d.length === 10) return { ok: true, rif: `${tipo}-${d.slice(0, 9)}-${d.slice(9)}`, clave: `${tipo}${d.slice(0, 9)}` };
  return { ok: false, ayuda: 'Escribe la cédula sin letras, por ejemplo 12345678; o el RIF con su dígito final, por ejemplo 12345678-9.' };
}
/** Devuelve { nombre, domicilio } o null. Acepta claves con o sin dígito verificador. */
export function consultarRif(tipo, numero) {
  const p = rifPartes(tipo, numero);
  if (!p.ok) return null;
  return DIRECTORIO[p.clave] ?? DIRECTORIO[p.clave.slice(0, -1)] ?? null;
}
/** Parte «J-40123456-7» o «V12345678» en [tipo, número]. */
export function partirRif(rif, defecto = 'J') {
  const m = String(rif ?? '').toUpperCase().match(/^([VEJGPC])-?(.*)$/);
  return m ? [m[1] === 'C' ? 'J' : m[1], m[2]] : [defecto, ''];
}
