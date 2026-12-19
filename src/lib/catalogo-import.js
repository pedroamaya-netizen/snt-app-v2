/* Importar el catálogo desde CSV o Excel — mismas reglas que snt-web: columnas nombre, seccion, iva, codigo (hasta 2.000 filas),
 * IVA 16 / 8 / 31 / E, duplicados por (sección + nombre) con «Actualizar» o «Agregar», y secciones nuevas creadas solas.
 * Además admite las columnas opcionales «precio» y «moneda» (VES, USD, EUR) del catálogo móvil. */
import { leerXlsx } from './xlsx.js';

export const COLUMNAS = ['nombre', 'seccion', 'iva', 'codigo'];
export const MAX_FILAS = 2000;
const IVA = { 16: 'G', 8: 'R', 31: 'A', e: 'E' };
export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
export const alicuotaDeIva = v => IVA[norm(v).replace(/[%\s]/g, '').replace(',', '.').replace(/\.0+$/, '')];

export const plantillaCsv = () => '\uFEFF' + ['nombre;seccion;iva;codigo', 'Zapato deportivo Nike B1;Calzado;16;NK-B1', 'Harina de maíz precocida 1 kg;Víveres;E;'].join('\r\n');
export const plantillaFilas = () => [['nombre', 'seccion', 'iva', 'codigo'], ['Zapato deportivo Nike B1', 'Calzado', 16, 'NK-B1'], ['Harina de maíz precocida 1 kg', 'Víveres', 'E', '']];

function partirLinea(l, sep) {
  const out = []; let c = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const ch = l[i];
    if (ch === '"') { if (q && l[i + 1] === '"') { c += '"'; i++; } else q = !q; }
    else if (ch === sep && !q) { out.push(c); c = ''; } else c += ch;
  }
  out.push(c); return out.map(x => x.trim());
}

/** CSV → filas crudas (arreglos). Detecta «;» o «,». */
export function filasDeCsv(texto) {
  const ls = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const i0 = ls.findIndex(l => l.trim() !== '');
  if (i0 < 0) return [];
  const sep = (ls[i0].match(/;/g)?.length ?? 0) >= (ls[i0].match(/,/g)?.length ?? 0) ? ';' : ',';
  return ls.slice(i0).map(l => (l.trim() === '' ? null : partirLinea(l, sep)));
}

/** Filas crudas (con encabezado) → [{ fila, nombre, seccion, iva, codigo, precio, moneda }]; null si faltan las columnas. */
export function filasDeTabla(crudas) {
  const k = crudas.findIndex(f => f && f.some(x => String(x).trim() !== ''));
  if (k < 0) return null;
  const enc = crudas[k].map(norm), ix = n => enc.indexOf(n);
  if (ix('nombre') < 0) return null;
  const out = [];
  crudas.forEach((f, i) => {
    if (i <= k || !f || f.every(x => String(x ?? '').trim() === '')) return;
    const g = n => (ix(n) >= 0 ? String(f[ix(n)] ?? '').trim() : '');
    let iva = g('iva'); const num = Number(iva.replace(',', '.'));
    if (iva !== '' && Number.isFinite(num) && num > 0 && num < 1) iva = String(Math.round(num * 100));   // Excel con formato de porcentaje: 0,16 → 16
    out.push({ fila: i + 1, nombre: g('nombre'), seccion: g('seccion'), iva, codigo: g('codigo'), precio: g('precio'), moneda: g('moneda') });
  });
  return out;
}

/** Archivo (.csv o .xlsx) → filas. Lanza Error con un mensaje para la persona. */
export async function leerArchivo(file) {
  const nombre = file.name ?? '';
  let filas;
  if (/\.xlsx$/i.test(nombre)) filas = filasDeTabla((await leerXlsx(await file.arrayBuffer())).map(f => f.map(String)));
  else if (/\.csv$/i.test(nombre)) filas = filasDeTabla(filasDeCsv(await file.text()));
  else throw new Error('Elige un archivo .csv o .xlsx (en Excel: Guardar como › CSV, o súbelo como Excel).');
  if (!filas || filas.length === 0) throw new Error('El archivo está vacío o le faltan las columnas de la plantilla.');
  return filas;
}

/** Errores de una fila (vacío = lista para importar). */
export function errores(f) {
  const e = [], n = f.nombre.trim();
  if (n.length < 2) e.push('Falta el nombre'); else if (n.length > 120) e.push('El nombre pasa de 120 caracteres');
  if (f.seccion.trim().length > 60) e.push('La sección pasa de 60 caracteres');
  if (!f.iva.trim()) e.push('Falta el IVA'); else if (!alicuotaDeIva(f.iva)) e.push(`IVA desconocido: ${f.iva.trim()}`);
  if (f.codigo.trim().length > 40) e.push('El código pasa de 40 caracteres');
  if (f.moneda.trim() && !['VES', 'BS', 'USD', 'EUR'].includes(f.moneda.trim().toUpperCase())) e.push(`Moneda desconocida: ${f.moneda.trim()}`);
  if (f.precio.trim() && !(Number(f.precio.replace(/\./g, '').replace(',', '.')) >= 0)) e.push(`Precio no válido: ${f.precio.trim()}`);
  return e;
}

/** De las filas válidas, las que ya existen (mismo nombre y sección) en el catálogo o están repetidas dentro del archivo. */
export function duplicadas(catalogo, validas) {
  const vistas = new Set(), existentes = new Set(catalogo.map(x => `${norm(x.seccion)}\u0000${norm(x.nombre)}`));
  return validas.filter(f => {
    const k = `${norm(f.seccion)}\u0000${norm(f.nombre)}`, rep = vistas.has(k);
    vistas.add(k);
    return rep || existentes.has(k);
  });
}

const monedaDe = m => { const u = m.trim().toUpperCase(); return u === 'USD' || u === 'EUR' ? u : 'BS'; };
const precioDe = p => { const n = Number(p.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n.toFixed(2).replace('.', ',') : ''; };

/** Aplica la importación sobre una copia del catálogo y las secciones. Devuelve { catalogo, secciones, creados, actualizados, seccionesNuevas }. */
export function aplicar(catalogo, secciones, validas, duplicados /* 'ACTUALIZAR' | 'AGREGAR' */, nuevoId) {
  let cat = catalogo.map(x => ({ ...x })); const secs = [...secciones];
  for (const x of cat) if (x.seccion && !secs.some(s => norm(s) === norm(x.seccion))) secs.push(x.seccion);   // secciones que ya traen los productos
  let creados = 0, actualizados = 0, seccionesNuevas = 0;
  for (const f of validas) {
    let sec = f.seccion.trim();
    if (sec) { const ya = secs.find(s => norm(s) === norm(sec)); if (ya) sec = ya; else { secs.push(sec); seccionesNuevas++; } }
    const datos = { nombre: f.nombre.trim(), seccion: sec, alicuota: alicuotaDeIva(f.iva), codigo: f.codigo.trim() };
    const igual = cat.find(x => norm(x.seccion) === norm(sec) && norm(x.nombre) === norm(f.nombre));
    if (igual && duplicados === 'ACTUALIZAR') {
      Object.assign(igual, { alicuota: datos.alicuota, codigo: datos.codigo });
      if (f.precio.trim()) Object.assign(igual, { precio: precioDe(f.precio), moneda: monedaDe(f.moneda) });
      actualizados++;
    } else {
      cat.push({ id: nuevoId(), ...datos, categoria: '', precio: precioDe(f.precio), moneda: monedaDe(f.moneda) }); creados++;
    }
  }
  return { catalogo: cat, secciones: secs, creados, actualizados, seccionesNuevas };
}
