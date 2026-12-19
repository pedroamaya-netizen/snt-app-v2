/* Contrato de datos con el backend / la app Dart (lo que viajaría si la conexión fuera real; en esta demostración no se envía nada).
 *
 * Catálogo — la app Dart (lib/features/invoicing/domain/entities/catalog.dart) define el producto como { nombre, alicuota, seccionId, codigo } y
 * dice que el catálogo «no lleva precios ni existencias». Este prototipo SÍ guarda precio y moneda (decisión del equipo 18/12), así que se envían
 * como CAMPOS ADICIONALES: `precio` (2 decimales) y `moneda` (VES | USD | EUR). Si el backend no los acepta, basta quitarlos aquí.
 * Transporte — el despacho ya lleva placa, vehiculo, conductorCedula y conductorNombre (contrato de Guillermo/Dart) más, como extensión,
 * marca, modelo, numeroTransporte, licencia y contacto (ver despacho-core.js, `transporte`). */
import { norm } from './catalogo-import.js';

const MONEDA = { BS: 'VES', VES: 'VES', USD: 'USD', EUR: 'EUR' };
export const MONEDAS_CONTRATO = ['VES', 'USD', 'EUR'];
export const monedaContrato = m => MONEDA[String(m ?? 'BS').toUpperCase()] ?? 'VES';
/** «1.234,50» (como se escribe en pantalla) → 1234.5; vacío o inválido → null. */
export const numeroDePrecio = t => { const s = String(t ?? '').trim(); if (!s) return null; const n = Number(s.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
/** Precio con exactamente 2 decimales, como texto («25.00»), o null. */
export const precio2 = t => { const n = numeroDePrecio(t); return n == null ? null : (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2); };

/** Sección → `{ id, nombre, orden }`. */
export const seccionContrato = (nombre, i) => ({ id: `sec-${norm(nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, nombre, orden: i + 1 });
export const seccionesContrato = nombres => nombres.map(seccionContrato);
/** Producto del catálogo → cuerpo para el backend. */
export function productoContrato(item, secciones = []) {
  const i = secciones.findIndex(s => norm(s) === norm(item.seccion ?? ''));
  const p = precio2(item.precio);
  return {
    nombre: String(item.nombre).trim(), alicuota: item.alicuota, seccionId: i >= 0 ? seccionContrato(secciones[i], i).id : null, codigo: item.codigo ? String(item.codigo).trim() : null,
    ...(p != null ? { precio: Number(p), moneda: monedaContrato(item.moneda) } : {}),
  };
}
