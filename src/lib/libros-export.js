/* Exportación de los libros de compra y venta a Excel (.xlsx) y PDF, y el TXT de retenciones de IVA (forma 35). Todo se genera en el navegador.
 * Mismas columnas legales que el CSV (Reglamento General de la Ley del IVA, arts. 72-75). */
import * as L from './libros.js';
import { escribirXlsx } from './xlsx.js';
import { Pdf, anchoTexto } from './pdf.js';

const neutro = x => { const v = String(x ?? ''); return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; };
const nombreMes = periodo => { const [y, m] = periodo.split('-'); return `${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][Number(m) - 1]} ${y}`; };
const monto = x => L.r2(x);
const miles = x => { const v = L.r2(x), [e, d] = Math.abs(v).toFixed(2).split('.'); return `${v < 0 ? '-' : ''}${e.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d}`; };

/** Estructura común: encabezados, secciones con renglones, subtotales, totales y resúmenes. */
function armar({ libro, renglones, titular, rif, periodo, marca = '' }) {
  const ventas = libro === 'VENTAS', txt = L.TEXTO[libro], din = L.COL_MONTO[libro];
  const secs = L.secciones(libro, renglones).map(s => ({ titulo: s.titulo, rs: s.rs, total: L.sumar(s.rs) }));
  const celdasTexto = r => txt.map(c => neutro(L.valorTexto(r, c.k) + (r.anulado && c.k === 'tipo' ? ' (anulado)' : '')));
  return { ventas, libro, txt, din, secs, total: L.sumar(renglones), resumen: L.resumenDe(libro, renglones), pc: ventas ? L.porComprador(renglones) : null, celdasTexto,
    titulo: `${marca ? `${marca} · ` : ''}Libro de ${ventas ? 'Ventas' : 'Compras'} · Período ${nombreMes(periodo)}`, art: `Reglamento General de la Ley del IVA, ${ventas ? 'arts. 72 y 73' : 'arts. 74 y 75'}`, titular, rif, periodo, renglones };
}
const NOTA = 'Las notas de débito suman; las notas de crédito restan (en negativo). Los documentos anulados se listan pero no suman. Las proformas no son documentos fiscales y no entran en el libro.';

/** Excel (.xlsx): los montos son números reales (se pueden sumar en Excel). */
export function xlsxLibro(args) {
  const a = armar(args), nt = a.txt.length, filas = [[a.titulo], ['Contribuyente', neutro(a.titular)], ['RIF', neutro(a.rif)], [a.art], [], [...a.txt.map(c => c.t), ...a.din.map(c => c.full)]];
  const n = v => monto(v);
  for (const s of a.secs) {
    if (s.titulo) filas.push([s.titulo]);
    for (const r of s.rs) filas.push([...a.celdasTexto(r), ...a.din.map(c => n(r.montos[c.k]))]);
    if (s.titulo) filas.push([`Subtotal · ${s.titulo}`, ...Array(nt - 1).fill(''), ...a.din.map(c => n(s.total[c.k]))]);
  }
  filas.push(['Totales del período', ...Array(nt - 1).fill(''), ...a.din.map(c => n(a.total[c.k]))], []);
  filas.push([`Resumen del período (${a.ventas ? 'art. 73' : 'art. 75'})`, 'Base imponible', a.ventas ? 'Débito fiscal' : 'Crédito fiscal']);
  for (const l of a.resumen) filas.push([(l.sub ? '   ' : '') + l.label, l.base == null ? '' : n(l.base), l.iva == null ? '' : n(l.iva)]);
  if (a.ventas) filas.push([], ['Por tipo de comprador', 'Ventas no gravadas', 'Base imponible', 'Débito fiscal'], ['Contribuyentes', n(a.pc.c.noGravadas), n(a.pc.c.base), n(a.pc.c.iva)], ['No contribuyentes', n(a.pc.n.noGravadas), n(a.pc.n.base), n(a.pc.n.iva)]);
  filas.push([], [NOTA]);
  const anchos = [...a.txt.map(c => (c.k === 'nombre' ? 34 : c.k === 'tipo' || c.k === 'tt' ? 18 : 16)), ...a.din.map(() => 18)];
  return escribirXlsx([{ nombre: a.ventas ? 'Libro de ventas' : 'Libro de compras', filas, anchos }]);
}

/** PDF en A3 horizontal (21 columnas legales caben con letra de 6,5 pt). Con encabezado repetido, subtotales y resúmenes. */
export function pdfLibro(args) {
  const a = armar(args), AN = 1190.55, AL = 841.89, M = 30, pdf = new Pdf({ ancho: AN, alto: AL, margen: M, titulo: a.titulo });
  const AZ = [15, 42, 94], GR = [110, 118, 135], FD = [233, 238, 248], FS = 6.5, RH = 11.5;
  const wTxt = { n: 24, fecha: 40, rif: 56, nombre: 118, ret: 58, retFecha: 42, tipo: 54, numero: 54, control: 54, afecta: 50, tt: 62 };
  const colT = a.txt.map(c => wTxt[c.k] ?? 50), anchoMoney = (AN - 2 * M - colT.reduce((s, x) => s + x, 0)) / a.din.length;
  const xs = []; let x = M; for (const w of colT) { xs.push([x, w]); x += w; } for (let i = 0; i < a.din.length; i++) { xs.push([x, anchoMoney]); x += anchoMoney; }
  const todas = [...a.txt.map(c => ({ t: c.c ?? c.t, num: false })), ...a.din.map(c => ({ t: c.t, num: true }))];
  const pie = n => { pdf.texto(M, AL - 16, `${a.titular} · RIF ${a.rif} · Demostración: documento generado en la app, sin validez fiscal`, { size: 6.5, color: GR }); pdf.texto(AN - M, AL - 16, `Página ${n}`, { size: 6.5, color: GR, align: 'right' }); };
  let y = 0, pag = 1;
  const cabecera = primera => {
    y = M + 8;
    pdf.texto(M, y, a.titulo, { size: primera ? 15 : 11, negrita: true, color: AZ }); y += primera ? 15 : 12;
    pdf.texto(M, y, `${a.titular} · RIF ${a.rif}`, { size: 8.5 }); pdf.texto(AN - M, y, a.art, { size: 7.5, color: GR, align: 'right' }); y += 14;
    // fila de grupos
    let gx = M + colT.reduce((s, w) => s + w, 0);
    pdf.rect(M, y, AN - 2 * M, 10, { relleno: AZ });
    for (const g of L.grupos(a.din)) { const gw = g.span * anchoMoney; pdf.texto(gx + gw / 2, y + 7.2, pdf.recortar(g.t, gw - 3, 6, true), { size: 6, negrita: true, color: [255, 255, 255], align: 'center' }); gx += gw; }
    y += 10;
    // encabezados de columna (hasta 3 líneas)
    const lineas = todas.map((c, i) => pdf.ajustar(c.t, xs[i][1] - 4, 6, true).slice(0, 3)), alto = Math.max(...lineas.map(l => l.length)) * 7 + 5;
    pdf.rect(M, y, AN - 2 * M, alto, { relleno: FD, borde: [200, 208, 224] });
    lineas.forEach((ls, i) => ls.forEach((t, k) => pdf.texto(todas[i].num ? xs[i][0] + xs[i][1] - 2 : xs[i][0] + 2, y + 8 + k * 7, t, { size: 6, negrita: true, color: AZ, align: todas[i].num ? 'right' : 'left' })));
    y += alto;
  };
  const sinEspacio = h => { if (y + h > AL - 30) { pie(pag); pdf.pagina(); pag++; cabecera(false); } };
  const anchoTextos = colT.reduce((s, w) => s + w, 0) - 4;
  const filaDatos = (celdas, { negrita = false, relleno = null, color = [0, 0, 0], etiqueta = null } = {}) => {
    sinEspacio(RH); if (relleno) pdf.rect(M, y, AN - 2 * M, RH, { relleno });
    if (etiqueta) pdf.texto(M + 2, y + 8, pdf.recortar(etiqueta, anchoTextos, FS, true), { size: FS, negrita: true, color });
    celdas.forEach((v, i) => { if (v === '' || v == null || (etiqueta && i < a.txt.length)) return; const w = xs[i][1] - 4; if (todas[i].num) pdf.texto(xs[i][0] + xs[i][1] - 2, y + 8, typeof v === 'number' ? miles(v) : v, { size: FS, negrita, color, align: 'right' }); else pdf.texto(xs[i][0] + 2, y + 8, pdf.recortar(v, w, FS, negrita), { size: FS, negrita, color }); });
    pdf.linea(M, y + RH, AN - M, y + RH, { grosor: 0.25, color: [225, 229, 238] }); y += RH;
  };
  cabecera(true);
  if (!a.renglones.length) { pdf.texto(M, y + 20, 'No hay documentos en este período.', { size: 9, color: GR }); y += 30; }
  for (const s of a.secs) {
    if (s.titulo) { filaDatos([], { relleno: [246, 248, 252], etiqueta: `${s.titulo} · ${s.rs.length}` }); }
    for (const r of s.rs) filaDatos([...a.celdasTexto(r), ...a.din.map(c => monto(r.montos[c.k]))], { color: r.anulado ? GR : [0, 0, 0] });
    if (s.titulo) filaDatos([...Array(a.txt.length).fill(''), ...a.din.map(c => monto(s.total[c.k]))], { negrita: true, relleno: [246, 248, 252], etiqueta: `Subtotal · ${s.titulo}` });
  }
  filaDatos([...Array(a.txt.length).fill(''), ...a.din.map(c => monto(a.total[c.k]))], { negrita: true, relleno: FD, etiqueta: 'Totales del período' });
  // Resumen del período
  sinEspacio(30 + a.resumen.length * 12); y += 14;
  pdf.texto(M, y, `Resumen del período · ${a.ventas ? 'art. 73' : 'art. 75'}`, { size: 10, negrita: true, color: AZ }); y += 6;
  const X1 = M + 380, X2 = M + 480;
  pdf.rect(M, y, 560, 12, { relleno: FD }); pdf.texto(M + 3, y + 8.5, 'Concepto', { size: 7, negrita: true }); pdf.texto(X1, y + 8.5, 'Base imponible', { size: 7, negrita: true, align: 'right' }); pdf.texto(X2 + 70, y + 8.5, a.ventas ? 'Débito fiscal' : 'Crédito fiscal', { size: 7, negrita: true, align: 'right' }); y += 12;
  for (const l of a.resumen) { sinEspacio(12); pdf.texto(M + 3 + (l.sub ? 12 : 0), y + 8.5, pdf.recortar(l.label, 360, 7, !!l.fuerte), { size: 7, negrita: !!l.fuerte }); if (l.base != null) pdf.texto(X1, y + 8.5, miles(l.base), { size: 7, negrita: !!l.fuerte, align: 'right' }); if (l.iva != null) pdf.texto(X2 + 70, y + 8.5, miles(l.iva), { size: 7, negrita: !!l.fuerte, align: 'right' }); pdf.linea(M, y + 12, M + 560, y + 12, { grosor: 0.25, color: [225, 229, 238] }); y += 12; }
  if (a.ventas) {
    sinEspacio(50); y += 10; pdf.texto(M, y, 'Por tipo de comprador', { size: 9, negrita: true, color: AZ }); y += 6;
    for (const [t, v] of [['Contribuyentes', a.pc.c], ['No contribuyentes', a.pc.n]]) { sinEspacio(12); pdf.texto(M + 3, y + 8.5, t, { size: 7 }); pdf.texto(M + 250, y + 8.5, `No gravadas ${miles(v.noGravadas)}`, { size: 7, align: 'right' }); pdf.texto(X1 + 70, y + 8.5, `Base ${miles(v.base)}`, { size: 7, align: 'right' }); pdf.texto(X2 + 70 + 90, y + 8.5, `Débito ${miles(v.iva)}`, { size: 7, align: 'right' }); y += 12; }
  }
  sinEspacio(30); y += 10;
  for (const ln of pdf.ajustar(NOTA, AN - 2 * M, 6.5)) { pdf.texto(M, y, ln, { size: 6.5, color: GR }); y += 8; }
  pie(pag);
  return pdf.salida();
}

/* ---------- TXT de retenciones de IVA para la declaración (forma 35) ---------- */
const sinGuion = s => String(s ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
const dec = x => Math.abs(L.r2(x)).toFixed(2);
const TIPO_DOC = { FAC: '01', ND: '02', NC: '03' };
export const quincenas = [[0, 'Todo el mes'], [1, 'Del 1 al 15'], [2, 'Del 16 al fin de mes']];
export const nombreTxt = (periodo, quincena) => `retenciones-${periodo.replace('-', '')}${quincena ? `-q${quincena}` : ''}.txt`;

/** Comprobantes de retención de IVA del período (y quincena) → líneas del TXT. Campos separados por tabulador. */
export function txtForma35({ retenciones, periodo, quincena = 0 }) {
  const dia = d => Number(String(d).slice(8, 10)), ym = d => String(d.periodo ?? d.fechaEmision).slice(0, 7);
  const docs = retenciones.filter(d => d.tipo === 'IVA' && ym(d) === periodo && (!quincena || (quincena === 1 ? dia(d.fechaEmision) <= 15 : dia(d.fechaEmision) > 15)))
    .sort((a, b) => String(a.fechaEmision).localeCompare(String(b.fechaEmision)) || String(a.numero).localeCompare(String(b.numero)));
  const lineas = [];
  for (const d of docs) for (const l of d.lineas) {
    lineas.push([sinGuion(d.agente.rif), periodo.replace('-', ''), String(l.fecha ?? d.fechaEmision).slice(0, 10), 'C', TIPO_DOC[l.tipoDoc] ?? '01', sinGuion(d.sujeto.rif), sinGuion(l.numeroFactura) || '0', sinGuion(l.numeroControl) || '0',
      dec(l.calc.total), dec(l.calc.base), dec(l.calc.retenido), sinGuion(l.afecta) || '0', sinGuion(d.numero), dec(l.calc.sinDerecho), Number(l.alicuota || 0).toFixed(2), '0'].join('\t'));
  }
  return { texto: lineas.length ? `${lineas.join('\r\n')}\r\n` : '', lineas: lineas.length, comprobantes: docs.length };
}
