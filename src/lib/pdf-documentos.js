/* PDF de los documentos (factura, notas, proforma, despacho, comprobante de retención y comprobante de RIF), armados en el teléfono con `pdf.js`.
 * Demostración: llevan la nota «sin validez fiscal» y un QR de verificación simulado. El logo del contribuyente (ya en JPEG) va debajo de «SENIAT». */
import { Pdf } from './pdf.js';
import { qrEnPdf } from './qr.js';
import * as F from './fiscal.js';

// Colores en 0–255, como los espera pdf.js
const AZUL = [15, 38, 87], GRIS = [107, 115, 128], LINEA = [212, 217, 224], FONDO = [237, 242, 250], AMBAR = [255, 242, 204], ZEBRA = [248, 249, 252], ROJO_SUAVE = [250, 219, 214], BLANCO = [255, 255, 255], NEGRO = [0, 0, 0];
const NOTA_DEMO = 'Demostración: documento generado en la app, sin validez fiscal.';
const f2 = n => F.fmt(n);
const bs = n => `Bs. ${F.fmt(n)}`;
export const fechaTxt = iso => { const s = String(iso ?? ''); return /^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—'; };
const horaTxt = iso => (String(iso ?? '').length >= 16 ? String(iso).slice(11, 16) : '');
export const TITULOS = { FACTURA: 'FACTURA', NOTA_CREDITO: 'NOTA DE CRÉDITO', NOTA_DEBITO: 'NOTA DE DÉBITO', PROFORMA: 'PROFORMA' };

class Hoja {
  constructor(titulo, { horizontal = false, logo = null, pie = '' } = {}) {
    this.p = new Pdf(horizontal ? { ancho: 841.89, alto: 595.28, titulo } : { titulo });
    Object.assign(this, { W: this.p.ancho, H: this.p.alto, M: 36, y: 36, logo, pie, n: 1 });
  }
  get ancho() { return this.W - this.M * 2; }
  asegurar(alto) { if (this.y + alto > this.H - 46) { this.pieDePagina(); this.p.pagina(); this.n++; this.y = this.M; return true; } return false; }
  pieDePagina() {
    const { p, W, H, M } = this;
    p.linea(M, H - 36, W - M, H - 36, { color: LINEA });
    p.texto(M, H - 24, p.recortar(this.pie, W - M * 2 - 60, 7), { size: 7, color: GRIS }); p.texto(W - M, H - 24, `Página ${this.n}`, { size: 7, color: GRIS, align: 'right' });
  }
  fin() { this.pieDePagina(); return this.p.salida(); }
  /** Cabecera: «SENIAT» + logo del contribuyente a la izquierda; a la derecha el título y la numeración. */
  cabecera({ titulo, lineas }) {
    const { p, M, W } = this; let yl = this.y + 14;
    p.texto(M, yl, 'SENIAT', { size: 20, negrita: true, color: AZUL }); p.texto(M, yl + 10, 'Servicio Nacional Integrado de Administración Aduanera y Tributaria', { size: 6.5, color: GRIS }); yl += 20;
    if (this.logo) { const k = Math.min(110 / this.logo.pw, 46 / this.logo.ph); p.imagenJpeg(this.logo.bytes, this.logo.pw, this.logo.ph, M, yl, this.logo.pw * k, this.logo.ph * k); yl += this.logo.ph * k + 4; }
    let yr = this.y + 14; p.texto(W - M, yr, titulo, { size: 16, negrita: true, color: AZUL, align: 'right' }); yr += 14;
    for (const [k, v] of lineas) { p.texto(W - M, yr, `${k}  ${v}`, { size: 8.5, align: 'right' }); yr += 11; }
    this.y = Math.max(yl, yr) + 6; p.linea(M, this.y, W - M, this.y, { color: AZUL, grosor: 1.2 }); this.y += 10;
  }
  aviso(texto, { color = AMBAR } = {}) { const { p, M } = this; this.asegurar(26); p.rect(M, this.y, this.ancho, 20, { relleno: color }); p.texto(M + 8, this.y + 13.5, texto, { size: 8.5, negrita: true }); this.y += 28; }
  /** Dos cuadros lado a lado, cada uno con título y filas [clave, valor]. */
  cuadros(izq, der) {
    const { p, M } = this, w = (this.ancho - 10) / 2, alto = 22 + Math.max(izq.filas.length, der?.filas.length ?? 0) * 12 + 4;
    this.asegurar(alto);
    [[izq, M], [der, M + w + 10]].forEach(([c, x]) => {
      if (!c) return; p.rect(x, this.y, w, alto, { borde: LINEA }); p.rect(x, this.y, w, 15, { relleno: FONDO }); p.texto(x + 6, this.y + 10.5, c.titulo, { size: 8, negrita: true, color: AZUL });
      c.filas.forEach(([k, v], i) => { const yy = this.y + 27 + i * 12; p.texto(x + 6, yy, k, { size: 7.5, color: GRIS }); p.texto(x + w - 6, yy, p.recortar(String(v ?? '—'), w - 12 - p.ancho_(k, 7.5) - 8, 8.5), { size: 8.5, align: 'right' }); });
    });
    this.y += alto + 8;
  }
  /** Tabla con cabecera repetida. cols = [{ t, w (fracción), al: 'left'|'right' }]. */
  tabla(cols, filas) {
    const { p, M } = this, tot = cols.reduce((s, c) => s + c.w, 0), ws = cols.map(c => (c.w / tot) * this.ancho);
    const cab = () => { p.rect(M, this.y, this.ancho, 16, { relleno: AZUL }); let x = M; cols.forEach((c, i) => { p.texto(c.al === 'right' ? x + ws[i] - 4 : x + 4, this.y + 11, p.recortar(c.t, ws[i] - 8, 7.5, true), { size: 7.5, negrita: true, color: BLANCO, align: c.al === 'right' ? 'right' : 'left' }); x += ws[i]; }); this.y += 16; };
    this.asegurar(40); cab();
    filas.forEach((fila, k) => {
      if (this.asegurar(16)) cab();
      if (k % 2) p.rect(M, this.y, this.ancho, 15, { relleno: ZEBRA });
      let x = M; fila.forEach((v, i) => { p.texto(cols[i].al === 'right' ? x + ws[i] - 4 : x + 4, this.y + 10.5, p.recortar(String(v ?? ''), ws[i] - 8, 8), { size: 8, align: cols[i].al === 'right' ? 'right' : 'left' }); x += ws[i]; });
      this.y += 15;
    });
    p.linea(M, this.y, M + this.ancho, this.y, { color: LINEA }); this.y += 8;
  }
  /** Filas [etiqueta, valor, fuerte?] alineadas a la derecha en un bloque de ancho `w`. */
  totales(filas, { w = 230 } = {}) {
    const { p, W, M } = this; this.asegurar(filas.length * 13 + 10); const x = W - M - w;
    filas.forEach(([k, v, fuerte]) => { if (fuerte) p.rect(x, this.y - 2, w, 16, { relleno: FONDO }); p.texto(x + 6, this.y + 9, k, { size: fuerte ? 10 : 8.5, negrita: !!fuerte }); p.texto(x + w - 6, this.y + 9, v, { size: fuerte ? 10 : 8.5, negrita: !!fuerte, align: 'right' }); this.y += fuerte ? 18 : 13; });
    this.y += 6;
  }
  nota(titulo, texto) { const { p, M } = this; const ls = p.ajustar(texto, this.ancho, 7.5); this.asegurar(14 + ls.length * 9); p.texto(M, this.y + 8, titulo, { size: 8, negrita: true, color: AZUL }); this.y += 12; for (const l of ls) { p.texto(M, this.y + 6, l, { size: 7.5, color: GRIS }); this.y += 9; } this.y += 4; }
  qr(texto, { etiqueta = 'Código de verificación (demostración)' } = {}) { const { p, M } = this, lado = 78; this.asegurar(lado + 8); qrEnPdf(p, texto, M, this.y, lado); p.texto(M + lado + 8, this.y + 34, etiqueta, { size: 7.5, color: GRIS }); p.texto(M + lado + 8, this.y + 45, p.recortar(texto, this.ancho - lado - 12, 6.5), { size: 6.5, color: GRIS }); this.y += lado + 6; }
}

const verificacion = d => `seniat://verificar?tipo=${d.tipo}&rif=${d.emisor?.rif ?? ''}&numero=${d.numero}&control=${d.numeroControl ?? ''}&total=${d.totales?.totalPagar ?? ''}`;
const filaFirma = d => (d.firma ? `Firmado por ${d.firma.firmante ?? '—'} el ${fechaTxt(d.firma.fecha)} ${horaTxt(d.firma.fecha)} · ${d.firma.metodo === 'PIN' ? 'con PIN' : 'desde la app'} · certificado ${d.firma.certificado}` : '');

/* ---------- Factura, notas y proforma ---------- */
export function pdfDocumento(d, { logo = null } = {}) {
  const prof = d.tipo === 'PROFORMA', h = new Hoja(`${TITULOS[d.tipo] ?? 'Documento'} ${d.numero}`, { logo, pie: `${d.emisor.nombre} · RIF ${d.emisor.rif} · ${NOTA_DEMO}` });
  h.cabecera({ titulo: TITULOS[d.tipo] ?? 'DOCUMENTO', lineas: [['N.º', d.numero], d.numeroControl ? ['N.º de control', d.numeroControl] : null, ['Fecha de emisión', `${fechaTxt(d.fechaEmision)} ${horaTxt(d.fechaEmision)}`]].filter(Boolean) });
  if (prof) h.aviso('PROFORMA · documento sin valor fiscal');
  else if (d.estado === 'ANULADO') h.aviso('DOCUMENTO ANULADO', { color: ROJO_SUAVE });
  h.cuadros({ titulo: 'EMISOR', filas: [['Razón social', d.emisor.nombre], ['RIF', d.emisor.rif], ['Domicilio fiscal', d.emisor.domicilio], ['Contribuyente', F.TIPOS[d.emisor.tipo]?.nombre ?? d.emisor.tipo]] },
    { titulo: 'CLIENTE', filas: [['Nombre o razón social', d.receptor.nombre], ['RIF / cédula', d.receptor.rif], ['Tipo', d.receptor.contribuyente ? 'Contribuyente' : 'Consumidor final']] });
  if (d.referencia) h.cuadros({ titulo: d.tipo === 'NOTA_CREDITO' ? 'DOCUMENTO QUE SE AJUSTA' : 'DOCUMENTO AFECTADO', filas: [['Factura N.º', d.referencia.numero], ['N.º de control', d.referencia.numeroControl], ['Fecha', fechaTxt(d.referencia.fecha)], ['Motivo', d.motivo ?? d.tipoAjuste]] });
  h.tabla([{ t: 'N.º', w: 4 }, { t: 'Descripción', w: 40 }, { t: 'Cant.', w: 9, al: 'right' }, { t: 'Precio unit.', w: 14, al: 'right' }, { t: 'Alícuota', w: 9, al: 'right' }, { t: 'Monto', w: 16, al: 'right' }],
    d.items.map((i, k) => [i.linea ?? k + 1, i.regalo ? `${i.descripcion} (regalo)` : i.descripcion, String(i.cantidad).replace('.', ','), f2(i.precio), F.alicuotaEtiqueta?.(i.alicuota) ?? ({ E: 'Exento', R: '8 %', G: '16 %', A: '16 % + 15 %' }[i.alicuota] ?? i.alicuota), f2(i.monto)]));
  const t = d.totales, signo = d.tipo === 'NOTA_CREDITO' ? '-' : '';
  const filas = [['Subtotal', bs(t.subtotal)]];
  for (const p of d.promociones ?? []) filas.push([p.descripcion ?? p.nombre ?? 'Promoción', `- ${bs(Math.abs(p.monto ?? p.importe ?? 0))}`]);
  for (const a of t.porAlicuota) filas.push([`Base ${a.etiqueta}`, bs(a.base)], ...(a.iva || a.adicional ? [[`IVA ${a.etiqueta}${a.adicional ? ` + adicional ${f2(a.adicional)}` : ''}`, bs(a.iva + (a.adicional ?? 0))]] : []));
  filas.push(['IVA total', bs(t.ivaTotal)]); if (t.igtf) filas.push(['IGTF (3 %)', bs(t.igtf)]);
  filas.push(['TOTAL A PAGAR', `${signo}${bs(t.totalPagar)}`, true]);
  const yAntes = h.y; h.totales(filas);
  // Pago a la izquierda del bloque de totales
  if (!prof && d.pago) {
    const pg = d.pago, forma = { BOLIVARES: 'Bolívares', DIVISAS: 'Divisas', MIXTO: 'Mixto' }[pg.formaPago] ?? pg.formaPago, y0 = h.y;
    h.y = yAntes; const ps = [['Forma de pago', forma], pg.medioPago ? ['Medio de pago', pg.medioPago] : null, pg.banco ? ['Banco', pg.banco] : null, ['Condición', pg.condicionPago === 'CREDITO' ? `Crédito a ${pg.diasCredito} días` : 'Contado']].filter(Boolean);
    ps.forEach(([k, v], i) => { h.p.texto(h.M, h.y + 9 + i * 13, `${k}:`, { size: 8.5, color: GRIS }); h.p.texto(h.M + 78, h.y + 9 + i * 13, String(v), { size: 8.5 }); });
    h.y = Math.max(y0, yAntes + ps.length * 13 + 6);
  }
  if (d.monedaReferencia?.totalDivisa) h.nota('Equivalente en divisas', `${d.monedaReferencia.codigo} ${f2(d.monedaReferencia.totalDivisa)} a la tasa BCV del ${fechaTxt(d.monedaReferencia.fechaTasa)} (${d.monedaReferencia.tasa} Bs./${d.monedaReferencia.codigo}). Informativo.`);
  const fm = filaFirma(d); if (fm) h.nota('Firma', fm);
  if (!prof) h.qr(verificacion(d));
  for (const l of d.leyendas ?? []) h.nota('Nota', l);
  h.nota('Demostración', NOTA_DEMO);
  return h.fin();
}

/* ---------- Orden de entrega / guía de despacho ---------- */
export function pdfDespacho(d, { logo = null } = {}) {
  const h = new Hoja(`${d.tipoEtiqueta} ${d.numero}`, { logo, pie: `${d.emisor?.nombre ?? ''} · RIF ${d.emisor?.rif ?? ''} · ${NOTA_DEMO}` });
  h.cabecera({ titulo: String(d.tipoEtiqueta ?? 'DESPACHO').toUpperCase(), lineas: [['N.º', d.numero], ['N.º de control', d.numeroControl], ['Fecha de emisión', `${fechaTxt(d.fechaEmision)} ${horaTxt(d.fechaEmision)}`], d.fechaTraslado ? ['Fecha de traslado', fechaTxt(d.fechaTraslado)] : null].filter(Boolean) });
  if (d.vigencia && d.vigencia !== 'EMITIDA') h.aviso('DOCUMENTO ANULADO', { color: ROJO_SUAVE });
  h.cuadros({ titulo: 'EMISOR', filas: [['Razón social', d.emisor?.nombre], ['RIF', d.emisor?.rif], ['Domicilio', d.emisor?.domicilio]] },
    { titulo: 'DESTINATARIO', filas: [['Nombre', d.destinatario?.nombre ?? d.emisor?.nombre], ['RIF', d.destinatario?.rif], ['Dirección de destino', d.direccionDestino], ['Motivo', d.motivoEtiqueta]] });
  const t = d.transporte;
  if (t) h.cuadros({ titulo: 'TRANSPORTE', filas: [['Placa', t.placa], ['Vehículo', t.vehiculo], ['Marca / modelo', [t.marca, t.modelo].filter(Boolean).join(' ')], ['N.º de transporte', t.numeroTransporte]] },
    { titulo: 'CONDUCTOR', filas: [['Nombre', t.conductorNombre], ['Cédula', t.conductorCedula], ['Licencia exigida', t.licencia], ['Contacto', t.contacto]] });
  const precios = !!d.conPrecios;
  h.tabla(precios ? [{ t: 'Cant.', w: 8, al: 'right' }, { t: 'Unidad', w: 8 }, { t: 'Descripción', w: 44 }, { t: 'Precio unit.', w: 14, al: 'right' }, { t: 'Subtotal', w: 14, al: 'right' }] : [{ t: 'Cant.', w: 10, al: 'right' }, { t: 'Unidad', w: 10 }, { t: 'Descripción', w: 60 }, { t: 'Peso (kg)', w: 12, al: 'right' }],
    (d.lineas ?? []).map(l => (precios ? [l.cantidad, l.unidad, l.descripcion, f2(l.precioUnitario ?? 0), f2((l.cantidad ?? 0) * (l.precioUnitario ?? 0))] : [l.cantidad, l.unidad, l.descripcion, l.pesoUnitarioKg ? f2(l.pesoUnitarioKg * l.cantidad) : '—'])));
  if (d.factura) h.nota('Factura relacionada', `N.º ${d.factura.numero} · control ${d.factura.numeroControl}`);
  const fm = filaFirma(d); if (fm) h.nota('Firma', fm);
  h.qr(`seniat://verificar?tipo=${d.tipo}&rif=${d.emisor?.rif ?? ''}&numero=${d.numero}&control=${d.numeroControl}`);
  h.nota('Demostración', NOTA_DEMO);
  return h.fin();
}

/* ---------- Comprobante de retención (IVA o ISLR) ---------- */
export function pdfRetencion(r, { logo = null } = {}) {
  const iva = r.tipo === 'IVA', h = new Hoja(`Comprobante de retención ${r.numero}`, { horizontal: true, logo, pie: `${r.agente.nombre} · RIF ${r.agente.rif} · ${NOTA_DEMO}` });
  h.cabecera({ titulo: iva ? 'COMPROBANTE DE RETENCIÓN DEL IVA' : 'COMPROBANTE DE RETENCIÓN DEL ISLR', lineas: [['N.º de comprobante', r.numero], ['Fecha de emisión', fechaTxt(r.fechaEmision)], ['Período fiscal', r.periodo]] });
  h.cuadros({ titulo: 'AGENTE DE RETENCIÓN', filas: [['Razón social', r.agente.nombre], ['RIF', r.agente.rif], ['Domicilio', r.agente.domicilio]] }, { titulo: 'SUJETO RETENIDO', filas: [['Razón social', r.sujeto.nombre], ['RIF', r.sujeto.rif], ['Domicilio', r.sujeto.domicilio]] });
  const L = r.lineas ?? [];
  if (iva) h.tabla([{ t: 'N.º', w: 3 }, { t: 'Fecha', w: 7 }, { t: 'Factura / nota', w: 11 }, { t: 'N.º control', w: 9 }, { t: 'Total con IVA', w: 9, al: 'right' }, { t: 'Sin derecho', w: 8, al: 'right' }, { t: 'Base imponible', w: 9, al: 'right' }, { t: 'Alícuota', w: 6, al: 'right' }, { t: 'IVA causado', w: 8, al: 'right' }, { t: '% ret.', w: 5, al: 'right' }, { t: 'IVA retenido', w: 9, al: 'right' }],
    L.map((x, i) => [i + 1, fechaTxt(x.fecha), `${x.tipoDoc === 'FAC' ? '' : `${x.tipoDoc} `}${x.numeroFactura}`, x.numeroControl, f2(x.calc.total), f2(x.calc.sinDerecho), f2(x.calc.base), `${x.alicuota} %`, f2(x.calc.iva), `${r.pct} %`, f2(x.calc.retenido)]));
  else h.tabla([{ t: 'Fecha', w: 8 }, { t: 'Factura', w: 11 }, { t: 'N.º control', w: 10 }, { t: 'Concepto', w: 26 }, { t: 'Base sujeta', w: 10, al: 'right' }, { t: '% ret.', w: 6, al: 'right' }, { t: 'Sustraendo', w: 9, al: 'right' }, { t: 'Impuesto retenido', w: 11, al: 'right' }],
    L.map(x => [fechaTxt(x.fecha), x.numeroFactura, x.numeroControl, x.concepto, f2(x.calc.base), `${x.calc.pct} %`, f2(x.calc.sustraendo), f2(x.calc.retenido)]));
  h.totales([[iva ? 'Total IVA retenido' : 'Total impuesto retenido', bs(r.totales.retenido), true]], { w: 260 });
  h.qr(`seniat://verificar?tipo=RETENCION_${r.tipo}&rif=${r.agente.rif}&numero=${r.numero}&retenido=${r.totales.retenido}`);
  h.nota('Demostración', NOTA_DEMO);
  return h.fin();
}

/* ---------- Comprobante de RIF ---------- */
export function pdfRif(perfil, hoy = new Date(), { logo = null } = {}) {
  const h = new Hoja('Comprobante de RIF', { logo, pie: `${NOTA_DEMO}` }), p = h.p, rif = F.formatearRif(perfil.rif);
  h.cabecera({ titulo: 'COMPROBANTE DE RIF', lineas: [['Emitido el', fechaTxt(new Date(hoy.getTime() - 4 * 3600e3).toISOString())]] });
  p.rect(h.M, h.y, h.ancho, 120, { relleno: AZUL }); p.texto(h.M + 18, h.y + 26, 'REGISTRO DE INFORMACIÓN FISCAL', { size: 9, color: [217, 230, 255] });
  p.texto(h.M + 18, h.y + 62, rif, { size: 28, negrita: true, color: BLANCO }); p.texto(h.M + 18, h.y + 86, p.recortar(String(perfil.nombre ?? '').toUpperCase(), h.ancho - 36, 12, true), { size: 12, negrita: true, color: BLANCO });
  p.texto(h.M + 18, h.y + 106, 'Comprobante de RIF', { size: 8, color: [217, 230, 255] }); h.y += 134;
  h.cuadros({ titulo: 'DATOS DEL CONTRIBUYENTE', filas: [[/^[JG]/i.test(perfil.rif) ? 'Razón social' : 'Nombre', perfil.nombre], ['Tipo de contribuyente', String(F.TIPOS[perfil.tipo]?.nombre ?? '').toUpperCase()], ['Domicilio fiscal', String(perfil.domicilio ?? '').toUpperCase()]] });
  h.qr(`seniat://rif/${perfil.rif}`, { etiqueta: 'Código del RIF (demostración)' });
  h.nota('Nota de autenticidad', 'Este comprobante es informativo y, en esta demostración, no tiene validez fiscal. Su validez real se verifica con el código QR o consultando el RIF en los servicios oficiales del SENIAT.');
  return h.fin();
}

/* ---------- Planilla de pago (simulada) ---------- */
/** pago: { numero|planilla, fecha, titulo, detalle, monto, banco, referencia, vencimiento?, conciliaEl? }; contribuyente: { rif, nombre }. */
export function pdfPlanilla(pago, contribuyente, { logo = null } = {}) {
  const num = pago.numero ?? pago.planilla, h = new Hoja(`Planilla de pago ${num}`, { logo, pie: `${contribuyente.nombre} · RIF ${contribuyente.rif} · ${NOTA_DEMO}` }), p = h.p;
  h.cabecera({ titulo: 'PLANILLA DE PAGO', lineas: [['N.º', num], ['Fecha', fechaTxt(pago.fecha)]] });
  h.aviso('DEMOSTRACIÓN · Esta planilla se generó en la app: no es un pago real ni tiene validez ante el SENIAT');
  h.cuadros({ titulo: 'CONTRIBUYENTE', filas: [['Nombre o razón social', contribuyente.nombre], ['RIF', F.formatearRif(contribuyente.rif)]] }, { titulo: 'OBLIGACIÓN', filas: [['Concepto', pago.titulo], ['Período', pago.detalle || '—'], ['Vencimiento', fechaTxt(pago.vencimiento)]] });
  h.cuadros({ titulo: 'PAGO', filas: [['Banco', pago.banco ?? '—'], ['Referencia', pago.referencia ?? '—'], ['Conciliación prevista', fechaTxt(pago.conciliaEl)]] });
  h.totales([['Monto pagado', `Bs. ${F.fmt(pago.monto)}`, true]], { w: 240 });
  h.qr(`seniat://planilla?n=${num}&rif=${contribuyente.rif}&monto=${pago.monto}`, { etiqueta: 'Código de la planilla (demostración)' });
  h.nota('Nota', 'Comprobante de un pago simulado. El pago real se hace por los canales del SENIAT y queda conciliado cuando el banco lo informa.');
  return h.fin();
}

/* ---------- XML firmado (simulado) ---------- */
const xe = s => String(s ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
export function xmlFirmado(d) {
  const t = d.totales ?? {}, sello = [...`${d.numero}|${d.numeroControl}|${t.totalPagar}`].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, '0');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- DEMOSTRACIÓN: XML simulado. No es un documento fiscal ni lleva una firma electrónica real. -->
<DocumentoFiscal demostracion="true" tipo="${xe(d.tipo)}" version="0.1-demo">
  <Identificacion><Numero>${xe(d.numero)}</Numero><NumeroControl>${xe(d.numeroControl ?? '')}</NumeroControl><FechaEmision>${xe(d.fechaEmision)}</FechaEmision></Identificacion>
  <Emisor><Rif>${xe(d.emisor?.rif)}</Rif><RazonSocial>${xe(d.emisor?.nombre)}</RazonSocial></Emisor>
  <Receptor><Rif>${xe(d.receptor?.rif)}</Rif><RazonSocial>${xe(d.receptor?.nombre)}</RazonSocial></Receptor>
  <Detalle>${(d.items ?? []).map(i => `\n    <Linea n="${xe(i.linea)}" alicuota="${xe(i.alicuota)}"><Descripcion>${xe(i.descripcion)}</Descripcion><Cantidad>${xe(i.cantidad)}</Cantidad><Precio>${xe(i.precio)}</Precio><Monto>${xe(i.monto)}</Monto></Linea>`).join('')}
  </Detalle>
  <Totales><Subtotal>${xe(t.subtotal)}</Subtotal><Iva>${xe(t.ivaTotal)}</Iva><Igtf>${xe(t.igtf)}</Igtf><TotalPagar>${xe(t.totalPagar)}</TotalPagar></Totales>
  <Signature demostracion="true"><SignedBy>${xe(d.firma?.firmante ?? '')}</SignedBy><Certificate>${xe(d.firma?.certificado ?? '')}</Certificate><SignatureValue>SIMULADA-${sello}</SignatureValue></Signature>
</DocumentoFiscal>
`;
}
