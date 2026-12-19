/* Combos del catálogo: un nombre que agrupa de 2 a 50 productos con su cantidad (como en la app Dart: {id, nombre, seccionId, componentes[{productoId, cantidad}]}).
 * El combo no tiene precio propio: al agregarlo a una factura se «expande» en una línea por producto, cada una con su alícuota. */
import { parseQuantity, parseAmount, formatAmount } from './fiscal.js';
import { norm } from './catalogo-import.js';
import { seccionContrato } from './contrato.js';

export const MIN_COMBO = 2, MAX_COMBO = 50;

/** null si el combo es válido; si no, el mensaje (en español) para la persona. `existentes` = otros combos (para no repetir nombre). */
export function validarCombo(c, catalogo, existentes = []) {
  const nombre = String(c.nombre ?? '').trim();
  if (!nombre) return 'Escribe el nombre del combo.';
  if (nombre.length > 80) return 'El nombre del combo admite hasta 80 caracteres.';
  if (existentes.some(x => x.id !== c.id && norm(x.nombre) === norm(nombre))) return 'Ya tienes un combo con ese nombre.';
  const comp = c.componentes ?? [];
  if (comp.length < MIN_COMBO) return `Un combo lleva al menos ${MIN_COMBO} productos distintos.`;
  if (comp.length > MAX_COMBO) return `Un combo admite hasta ${MAX_COMBO} productos.`;
  if (new Set(comp.map(x => x.productoId)).size !== comp.length) return 'Hay un producto repetido en el combo.';
  for (const x of comp) {
    if (!catalogo.some(p => p.id === x.productoId)) return 'Un producto del combo ya no está en el catálogo.';
    if (!(parseQuantity(x.cantidad) > 0n)) return 'Cada producto necesita una cantidad mayor que 0 (hasta 6 decimales).';
  }
  return null;
}

/** Líneas de factura del combo (cantidad × `veces`), con el precio de cada producto en bolívares ya convertido por `aBs(producto)`. */
export function expandir(c, catalogo, veces = '1', aBs = p => p.precio) {
  const k = parseQuantity(veces) || 1000000n;
  return c.componentes.map(x => {
    const p = catalogo.find(q => q.id === x.productoId); if (!p) return null;
    const cant = (parseQuantity(x.cantidad) * k) / 1000000n;
    return { descripcion: p.nombre, cantidad: formatCantidad(cant), precio: aBs(p) ?? '', alicuota: p.alicuota };
  }).filter(Boolean);
}
const formatCantidad = n => { const e = n / 1000000n, d = String(n % 1000000n).padStart(6, '0').replace(/0+$/, ''); return d ? `${e},${d}` : String(e); };
export { formatCantidad };

/** Suma informativa en la moneda del primer producto con precio, o null si no se puede sumar (monedas mezcladas o sin precio). */
export function precioCombo(c, catalogo) {
  let total = 0n, moneda = null;
  for (const x of c.componentes) {
    const p = catalogo.find(q => q.id === x.productoId); if (!p?.precio) return null;
    const m = p.moneda ?? 'BS'; if (moneda && m !== moneda) return null; moneda = m;
    total += (parseAmount(p.precio) * parseQuantity(x.cantidad)) / 1000000n;
  }
  return { moneda: moneda ?? 'BS', texto: formatAmount(total) };
}

/** Combo → cuerpo para el backend/Dart. */
export function comboContrato(c, secciones = []) {
  const i = secciones.findIndex(s => norm(s) === norm(c.seccion ?? ''));
  return { id: c.id, nombre: String(c.nombre).trim(), seccionId: i >= 0 ? seccionContrato(secciones[i], i).id : null, componentes: c.componentes.map(x => ({ productoId: x.productoId, cantidad: Number(parseQuantity(x.cantidad)) / 1e6 })) };
}
