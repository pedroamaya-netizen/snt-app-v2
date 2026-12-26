/* Núcleo puro de los libros de compra y venta (sin DOM): columnas legales, sumas, resumen del período y exportación CSV.
 *
 * Base: Reglamento General de la Ley del IVA, arts. 70-78 (mismas columnas y criterios que BooksPage.proto.js de snt-web).
 *  - Art. 71: orden cronológico.   - Art. 72: columnas del libro de ventas.   - Art. 73: resumen de ventas (débito fiscal).
 *  - Art. 74: columnas del libro de compras.   - Art. 75: resumen de compras (crédito fiscal).
 * Un «renglón» es un documento ya con su signo: las notas de crédito restan (−) y las de débito suman (+).
 * Forma común de un renglón: { id, n, fecha, tipo, numero, control, afecta, rif, nombre, contribuyente, anulado, tt, ret, montos, enlace }. */
import * as F from './fiscal.js';

export const r2 = F.r2;

/* ---------- Textos y plurales ---------- */
const PR = new Intl.PluralRules('es');
/** «1 documento» / «2 documentos»: usa las reglas plurales del idioma, no un if suelto. */
export const plural = (n, uno, otros) => (PR.select(Math.abs(Number(n) || 0)) === 'one' ? uno : otros);
export const cuenta = (n, uno, otros) => `${n} ${plural(n, uno, otros)}`;
export const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const TIPO_NOMBRE = { FAC: 'Factura', ND: 'Nota de débito', NC: 'Nota de crédito', RZ: 'Reporte Z', IMP: 'Planilla de importación' };
export const TT_NOMBRE = { '01': 'Registro', '02': 'Complemento', '03': 'Anulación', '04': 'Ajuste' };

export const dmy = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
/** RIF listo para mostrar: «-1» o vacío (consumidor final) se ve como «—». */
export const rifVisible = rif => { const x = String(rif ?? '').trim(); return !x || x === '-1' ? '—' : F.formatearRif(x); };

/* ---------- Columnas ---------- */
export const MONTOS = ['total', 'noGravadas', 'exportacion', 'baseImp', 'ivaImp', 'base16', 'iva16', 'base8', 'iva8', 'baseAd', 'iva16Ad', 'iva15Ad', 'retenido'];
const AUX = ['exentas', 'sinDerecho'];   // desgloses internos (no son columnas del libro)
export const montosVacios = () => Object.fromEntries([...MONTOS, ...AUX].map(k => [k, 0]));
/** Suma renglones (se omiten los anulados). Cada paso se redondea a céntimos para no arrastrar error de coma flotante. */
export function sumar(rs) {
  const t = montosVacios();
  for (const r of rs) { if (r.anulado) continue; for (const k of Object.keys(t)) t[k] = r2(t[k] + (r.montos[k] || 0)); }
  return t;
}

const tx = (k, t, c) => ({ k, t, c: c ?? t });
export const TEXTO = {
  VENTAS: [tx('n', 'N.º de operación', 'N.º oper.'), tx('fecha', 'Fecha del documento', 'Fecha'), tx('rif', 'RIF'), tx('nombre', 'Nombre o razón social'),
    tx('ret', 'N.º de comprobante de retención', 'Comprob. retención'), tx('retFecha', 'Fecha del comprobante de retención', 'Fecha comprob.'),
    tx('tipo', 'Tipo de documento', 'Tipo'), tx('numero', 'N.º de documento', 'N.º documento'), tx('control', 'N.º de control', 'N.º control'), tx('afecta', 'N.º de documento afectado', 'N.º afectado')],
  COMPRAS: [tx('n', 'N.º de operación', 'N.º oper.'), tx('fecha', 'Fecha del documento', 'Fecha'), tx('rif', 'RIF'), tx('nombre', 'Nombre o razón social'),
    tx('ret', 'N.º de comprobante de retención', 'Comprob. retención'), tx('retFecha', 'Fecha del comprobante de retención', 'Fecha comprob.'),
    tx('tipo', 'Tipo de documento', 'Tipo'), tx('numero', 'N.º de factura o documento', 'N.º documento'), tx('control', 'N.º de control', 'N.º control'), tx('afecta', 'N.º de documento afectado', 'N.º afectado'),
    tx('tt', 'Tipo de transacción')],
};
const mo = (k, g, t, full) => ({ k, g, t, full });
export const COL_MONTO = {
  VENTAS: [
    mo('total', 'Ventas', 'Total con IVA', 'Total ventas incluyendo IVA'),
    mo('noGravadas', 'Ventas', 'Internas no gravadas', 'Ventas internas no gravadas (exentas, exoneradas, no sujetas)'),
    mo('exportacion', 'Ventas', 'Exportación', 'Ventas de exportación'),
    mo('base16', 'Alícuota general 16 %', 'Base imponible', 'Base imponible alícuota general 16 %'),
    mo('iva16', 'Alícuota general 16 %', 'IVA 16 %', 'Débito fiscal 16 %'),
    mo('base8', 'Alícuota reducida 8 %', 'Base imponible', 'Base imponible alícuota reducida 8 %'),
    mo('iva8', 'Alícuota reducida 8 %', 'IVA 8 %', 'Débito fiscal 8 %'),
    mo('baseAd', 'General + adicional (16 % + 15 %)', 'Base imponible', 'Base imponible alícuota general + adicional'),
    mo('iva16Ad', 'General + adicional (16 % + 15 %)', 'IVA 16 %', 'Débito fiscal 16 % (bienes y servicios suntuarios)'),
    mo('iva15Ad', 'General + adicional (16 % + 15 %)', 'IVA 15 % adicional', 'Débito fiscal 15 % adicional'),
    mo('retenido', 'Retención', 'IVA retenido', 'IVA retenido por el comprador'),
  ],
  COMPRAS: [
    mo('total', 'Compras', 'Total con IVA', 'Total compras incluyendo IVA'),
    mo('noGravadas', 'Compras', 'Sin derecho a crédito', 'Compras exentas, exoneradas, no sujetas o sin derecho a crédito fiscal'),
    mo('baseImp', 'Importaciones', 'Base imponible', 'Base imponible importaciones'),
    mo('ivaImp', 'Importaciones', 'IVA', 'Crédito fiscal importaciones'),
    mo('base16', 'Internas 16 %', 'Base imponible', 'Base imponible compras internas 16 %'),
    mo('iva16', 'Internas 16 %', 'IVA 16 %', 'Crédito fiscal 16 %'),
    mo('base8', 'Internas 8 %', 'Base imponible', 'Base imponible compras internas 8 %'),
    mo('iva8', 'Internas 8 %', 'IVA 8 %', 'Crédito fiscal 8 %'),
    mo('baseAd', 'Internas general + adicional (16 % + 15 %)', 'Base imponible', 'Base imponible compras internas general + adicional'),
    mo('iva16Ad', 'Internas general + adicional (16 % + 15 %)', 'IVA 16 %', 'Crédito fiscal 16 % (bienes y servicios suntuarios)'),
    mo('iva15Ad', 'Internas general + adicional (16 % + 15 %)', 'IVA 15 % adicional', 'Crédito fiscal 15 % adicional'),
    mo('retenido', 'Retención', 'IVA retenido', 'IVA retenido al vendedor'),
  ],
};
export function grupos(cols) {
  const out = [];
  for (const c of cols) { const u = out[out.length - 1]; if (u && u.t === c.g) u.span++; else out.push({ t: c.g, span: 1 }); }
  return out;
}
/** Valor de texto de un renglón en una columna de texto. */
export function valorTexto(r, k) {
  switch (k) {
    case 'n': return String(r.n ?? '');
    case 'fecha': return dmy(r.fecha);
    case 'rif': return rifVisible(r.rif);
    case 'nombre': return String(r.nombre ?? '');
    case 'ret': return r.ret?.numero ?? '';
    case 'retFecha': return r.ret?.fecha ? dmy(r.ret.fecha) : '';
    case 'tipo': return TIPO_NOMBRE[r.tipo] ?? r.tipo ?? '';
    case 'numero': return String(r.numero ?? '');
    case 'control': return String(r.control ?? '');
    case 'afecta': return String(r.afecta ?? '');
    case 'tt': return r.tt ? `${r.tt}-${TT_NOMBRE[r.tt] ?? ''}` : '';
    default: return '';
  }
}

/* ---------- Libro de ventas: adaptación de los documentos emitidos ---------- */
/** Renglones del libro de ventas de un período (AAAA-MM) con las columnas del art. 72.
 * Si un documento trae `retencionRecibida: { numero, fecha, monto }`, se refleja en las columnas de retención. */
export function renglonesVentas(docs, periodo) {
  const L = F.libroVentas(docs, periodo), porId = new Map(docs.map(d => [d.id, d]));
  return L.renglones.map((r, i) => {
    const rr = porId.get(r.id)?.retencionRecibida ?? null;
    return {
      id: r.id, n: i + 1, fecha: String(r.fecha).slice(0, 10), tipo: r.tipo, numero: r.numero, control: r.control ?? '', afecta: r.afecta ?? '',
      rif: r.rif, nombre: r.nombre, contribuyente: !!r.contribuyente, anulado: !!r.anulado, tt: null,
      ret: rr ? { numero: rr.numero, fecha: rr.fecha, monto: Math.abs(Number(rr.monto) || 0) } : null,
      montos: r.anulado ? montosVacios() : {          // las anuladas conservan su lugar y van en cero
        ...montosVacios(), total: r.total, noGravadas: r.exenta, exportacion: 0, base16: r.base16, iva16: r.iva16General, base8: r.base8, iva8: r.iva8,
        baseAd: r.baseAdic, iva16Ad: r.iva16Adic, iva15Ad: r.ivaAdicional, retenido: rr ? Math.abs(Number(rr.monto) || 0) : 0, exentas: r.exenta,
      },
      enlace: `#/doc/${r.id}`,
    };
  });
}

/* ---------- Búsqueda, filtros y páginas (solo cambian lo que se ve, nunca los totales del período) ---------- */
export const FILTROS = [['todos', 'Todos'], ['fac', 'Facturas'], ['nc', 'Notas de crédito'], ['nd', 'Notas de débito'], ['anul', 'Anuladas'], ['ret', 'Con retención']];
export const FILAS = [20, 50, 100];
const PASA = { todos: () => true, fac: r => r.tipo === 'FAC', nc: r => r.tipo === 'NC', nd: r => r.tipo === 'ND', anul: r => r.anulado, ret: r => !!r.ret };
/** Sin distinguir mayúsculas ni acentos, y el RIF con o sin guiones. */
export function filtrar(rs, { q = '', tipo = 'todos' } = {}) {
  const busca = sinTildes(q).trim(), sinGuion = busca.replace(/[-.\s]/g, ''), pasa = PASA[tipo] ?? PASA.todos;
  return rs.filter(r => {
    if (!pasa(r)) return false;
    if (!busca) return true;
    const texto = sinTildes([r.numero, r.control, r.afecta, rifVisible(r.rif), r.nombre, r.ret?.numero].join(' · '));
    return texto.includes(busca) || (/\d/.test(sinGuion) && texto.replace(/-/g, '').includes(sinGuion));
  });
}
export function paginar(total, pag, porPag) {
  const paginas = Math.max(1, Math.ceil(total / porPag)), p = Math.min(Math.max(1, pag || 1), paginas);
  return { pag: p, paginas, desde: total ? (p - 1) * porPag + 1 : 0, hasta: Math.min(total, p * porPag) };
}

/* ---------- Resúmenes ---------- */
const ivaDe = s => r2(s.iva16 + s.iva8 + s.iva16Ad + s.iva15Ad + s.ivaImp);
const baseDe = s => r2(s.base16 + s.base8 + s.baseAd + s.baseImp);
const vivos = rs => rs.filter(r => !r.anulado);

/** Cuadro resumen del libro de ventas (art. 73), por alícuota. Cada línea: { label, base?, iva?, sub?, fuerte?, nota? } */
export function resumenVentas(rs) {
  const v = vivos(rs), s = sumar(v), nd = sumar(v.filter(r => r.tipo === 'ND')), nc = sumar(v.filter(r => r.tipo === 'NC'));
  return [
    { label: 'Ventas internas no gravadas (exentas, exoneradas y no sujetas)', base: s.noGravadas },
    { label: 'Ventas de exportación', base: s.exportacion },
    { label: 'Ventas internas gravadas · alícuota general 16 %', base: s.base16, iva: s.iva16 },
    { label: 'Ventas internas gravadas · alícuota reducida 8 %', base: s.base8, iva: s.iva8 },
    { label: 'Ventas internas gravadas · alícuota general + adicional', base: s.baseAd, iva: r2(s.iva16Ad + s.iva15Ad) },
    { label: 'IVA alícuota general 16 %', iva: s.iva16Ad, sub: true },
    { label: 'IVA alícuota adicional 15 %', iva: s.iva15Ad, sub: true },
    { label: 'Total débito fiscal', base: r2(s.base16 + s.base8 + s.baseAd), iva: r2(s.iva16 + s.iva8 + s.iva16Ad + s.iva15Ad), fuerte: true },
    { label: 'Ajustes del período · notas de débito emitidas (suman)', base: baseDe(nd), iva: ivaDe(nd), nota: true },
    { label: 'Ajustes del período · notas de crédito emitidas (restan)', base: baseDe(nc), iva: ivaDe(nc), nota: true },
    { label: 'IVA retenido por los compradores (contribuyentes especiales)', iva: s.retenido, fuerte: true },
  ];
}
/** Cuadro resumen del libro de compras (art. 75). */
export function resumenCompras(rs) {
  const v = vivos(rs), s = sumar(v), nd = sumar(v.filter(r => r.tipo === 'ND')), nc = sumar(v.filter(r => r.tipo === 'NC'));
  return [
    { label: 'Compras exentas, exoneradas y no sujetas', base: s.exentas },
    { label: 'Compras sin derecho a crédito fiscal', base: s.sinDerecho },
    { label: 'Importaciones gravadas', base: s.baseImp, iva: s.ivaImp },
    { label: 'Compras internas gravadas · alícuota general 16 %', base: s.base16, iva: s.iva16 },
    { label: 'Compras internas gravadas · alícuota reducida 8 %', base: s.base8, iva: s.iva8 },
    { label: 'Compras internas gravadas · alícuota general + adicional', base: s.baseAd, iva: r2(s.iva16Ad + s.iva15Ad) },
    { label: 'IVA alícuota general 16 %', iva: s.iva16Ad, sub: true },
    { label: 'IVA alícuota adicional 15 %', iva: s.iva15Ad, sub: true },
    { label: 'Total crédito fiscal deducible', base: baseDe(s), iva: ivaDe(s), fuerte: true },
    { label: 'Ajustes del período · notas de débito recibidas (suman)', base: baseDe(nd), iva: ivaDe(nd), nota: true },
    { label: 'Ajustes del período · notas de crédito recibidas (restan)', base: baseDe(nc), iva: ivaDe(nc), nota: true },
    { label: 'IVA retenido a proveedores', iva: s.retenido, fuerte: true },
  ];
}
export const resumenDe = (libro, rs) => (libro === 'VENTAS' ? resumenVentas(rs) : resumenCompras(rs));
/** Ventas por tipo de comprador (contribuyentes / no contribuyentes). */
export function porComprador(rs) {
  const desde = list => { const s = sumar(list); return { noGravadas: s.noGravadas, base: r2(s.base16 + s.base8 + s.baseAd), iva: r2(s.iva16 + s.iva8 + s.iva16Ad + s.iva15Ad) }; };
  const v = vivos(rs);
  return { c: desde(v.filter(r => r.contribuyente)), n: desde(v.filter(r => !r.contribuyente)) };
}
/** Secciones del libro: ventas separa contribuyentes y no contribuyentes (art. 72); compras es una sola. */
export function secciones(libro, rs) {
  if (libro === 'COMPRAS') return [{ k: 'todas', titulo: null, rs }];
  return [
    { k: 'c', titulo: 'Operaciones con contribuyentes', rs: rs.filter(r => r.contribuyente) },
    { k: 'n', titulo: 'Operaciones con no contribuyentes (consumidores finales)', rs: rs.filter(r => !r.contribuyente) },
  ];
}

/* ---------- Exportación CSV (separador «;», coma decimal, BOM para Excel) ---------- */
const csvNum = x => { const v = r2(x); return v === 0 ? '0,00' : v.toFixed(2).replace('.', ','); };
/** Neutraliza fórmulas: una celda de texto que empieza por = + - @ se prefija con comilla simple. */
const csvTexto = x => { const v = String(x ?? ''); return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; };
const csvCelda = v => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const fila = celdas => celdas.map(c => csvCelda(String(c ?? ''))).join(';');

export function nombreArchivo(libro, rif, periodo, ext = 'csv') {
  return `libro-${libro === 'VENTAS' ? 'ventas' : 'compras'}-${String(rif ?? '').replace(/[^A-Z0-9]/gi, '')}-${periodo}.${ext}`;
}
export function csvLibro({ libro, renglones, titular, rif, periodo }) {
  const txt = TEXTO[libro], dinero = COL_MONTO[libro], [y, m] = periodo.split('-');
  const ventas = libro === 'VENTAS';
  const L = [
    fila([`Libro de ${ventas ? 'Ventas' : 'Compras'} · Período ${m}/${y}`]), fila(['Contribuyente', csvTexto(titular)]), fila(['RIF', csvTexto(rif)]),
    fila([`Reglamento General de la Ley del IVA, ${ventas ? 'arts. 72 y 73' : 'arts. 74 y 75'}`]), '',
    fila([...txt.map(c => c.t), ...dinero.map(c => c.full)]),
  ];
  const celdasTexto = r => txt.map(c => csvTexto(valorTexto(r, c.k) + (r.anulado && c.k === 'tipo' ? ' (anulado)' : '')));
  for (const sec of secciones(libro, renglones)) {
    if (sec.titulo) L.push(fila([sec.titulo]));
    for (const r of sec.rs) L.push(fila([...celdasTexto(r), ...dinero.map(c => csvNum(r.montos[c.k]))]));
    if (sec.titulo) { const s = sumar(sec.rs); L.push(fila([`Subtotal · ${sec.titulo}`, ...txt.slice(1).map(() => ''), ...dinero.map(c => csvNum(s[c.k]))])); }
  }
  const tot = sumar(renglones);
  L.push(fila(['Totales del período', ...txt.slice(1).map(() => ''), ...dinero.map(c => csvNum(tot[c.k]))]), '');
  L.push(fila([`Resumen del período (${ventas ? 'art. 73' : 'art. 75'})`, 'Base imponible', ventas ? 'Débito fiscal' : 'Crédito fiscal']));
  for (const l of resumenDe(libro, renglones)) L.push(fila([(l.sub ? '   ' : '') + l.label, l.base == null ? '' : csvNum(l.base), l.iva == null ? '' : csvNum(l.iva)]));
  if (ventas) {
    const pc = porComprador(renglones);
    L.push('', fila(['Por tipo de comprador', 'Ventas no gravadas', 'Base imponible', 'Débito fiscal']));
    L.push(fila(['Contribuyentes', csvNum(pc.c.noGravadas), csvNum(pc.c.base), csvNum(pc.c.iva)]), fila(['No contribuyentes', csvNum(pc.n.noGravadas), csvNum(pc.n.base), csvNum(pc.n.iva)]));
  }
  L.push('', fila(['Las notas de débito suman; las notas de crédito restan (en negativo). Los documentos anulados se listan pero no suman. Las proformas no son documentos fiscales y no entran en el libro.']));
  return `\uFEFF${L.join('\r\n')}\r\n`;
}
