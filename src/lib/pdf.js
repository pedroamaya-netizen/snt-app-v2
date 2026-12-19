/* Generador de PDF mínimo, sin dependencias y sin red: páginas, texto (Helvetica), líneas, rectángulos e imágenes JPEG.
 * Las coordenadas van en puntos con origen ARRIBA a la izquierda; `y` del texto es la línea base. */
const W_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const W_NEG = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975,
  722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333,
  556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const CP1252 = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };

const normaliza = s => String(s ?? '').replace(/\u2212/g, '-').replace(/[\u00a0\u202f]/g, ' ').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const codigo = ch => { const c = ch.charCodeAt(0); return CP1252[ch] ?? (c < 256 ? c : 63); };
const f = n => (Math.round(n * 100) / 100).toString();
const hex = c => c.map(v => f(v / 255)).join(' ');

export function anchoTexto(s, size, negrita = false) {
  const tabla = negrita ? W_NEG : W_REG; let w = 0;
  for (const ch of normaliza(s)) {
    let c = ch.charCodeAt(0);
    if (c < 32 || c > 126) { const b = ch.normalize('NFD')[0].charCodeAt(0); c = b >= 32 && b <= 126 ? b : 0; w += c ? tabla[c - 32] : (c === 0 ? 556 : 556); continue; }
    w += tabla[c - 32];
  }
  return (w * size) / 1000;
}

export class Pdf {
  constructor({ ancho = 595.28, alto = 841.89, margen = 36, titulo = 'Documento' } = {}) {
    Object.assign(this, { ancho, alto, margen, titulo, paginas: [], imagenes: [] }); this.pagina();
  }
  get actual() { return this.paginas[this.paginas.length - 1]; }
  pagina() { this.paginas.push({ ops: [], imgs: new Set() }); return this.paginas.length; }
  _op(s) { this.actual.ops.push(s); }
  _y(y) { return this.alto - y; }
  ancho_(s, size, negrita) { return anchoTexto(s, size, negrita); }
  /** Recorta con «…» para que quepa en maxAncho. */
  recortar(s, maxAncho, size = 10, negrita = false) {
    s = normaliza(s); if (anchoTexto(s, size, negrita) <= maxAncho) return s;
    while (s.length > 1 && anchoTexto(s + '…', size, negrita) > maxAncho) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  }
  /** Parte en líneas que quepan en maxAncho (corta palabras largas). */
  ajustar(s, maxAncho, size = 10, negrita = false) {
    const out = []; let linea = '';
    for (const pal of normaliza(s).split(/\s+/).filter(Boolean)) {
      let p = pal;
      while (anchoTexto(p, size, negrita) > maxAncho) { let k = p.length; while (k > 1 && anchoTexto(p.slice(0, k), size, negrita) > maxAncho) k--; if (linea) { out.push(linea); linea = ''; } out.push(p.slice(0, k)); p = p.slice(k); }
      const t = linea ? `${linea} ${p}` : p;
      if (anchoTexto(t, size, negrita) <= maxAncho) linea = t; else { out.push(linea); linea = p; }
    }
    if (linea) out.push(linea);
    return out.length ? out : [''];
  }
  texto(x, y, s, { size = 10, negrita = false, color = [0, 0, 0], align = 'left' } = {}) {
    s = normaliza(s); if (!s) return;
    const w = anchoTexto(s, size, negrita), px = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const bytes = [...s].map(ch => codigo(ch).toString(16).padStart(2, '0')).join('');
    this._op(`BT /${negrita ? 'F2' : 'F1'} ${f(size)} Tf ${hex(color)} rg ${f(px)} ${f(this._y(y))} Td <${bytes}> Tj ET`);
  }
  linea(x1, y1, x2, y2, { grosor = 0.6, color = [0, 0, 0], guion = null } = {}) {
    this._op(`${hex(color)} RG ${f(grosor)} w ${guion ? `[${guion.join(' ')}] 0 d` : '[] 0 d'} ${f(x1)} ${f(this._y(y1))} m ${f(x2)} ${f(this._y(y2))} l S`);
  }
  rect(x, y, w, h, { relleno = null, borde = null, grosor = 0.6 } = {}) {
    const op = relleno && borde ? 'B' : relleno ? 'f' : borde ? 'S' : 'n';
    this._op(`${relleno ? `${hex(relleno)} rg ` : ''}${borde ? `${hex(borde)} RG ${f(grosor)} w ` : ''}${f(x)} ${f(this._y(y + h))} ${f(w)} ${f(h)} re ${op}`);
  }
  /** Imagen JPEG (bytes, tamaño en píxeles) dibujada en x, y, w, h. */
  imagenJpeg(bytes, pw, ph, x, y, w, h, gris = false) {
    let i = this.imagenes.findIndex(m => m.bytes === bytes);
    if (i < 0) { this.imagenes.push({ bytes, pw, ph, gris }); i = this.imagenes.length - 1; }
    this.actual.imgs.add(i);
    this._op(`q ${f(w)} 0 0 ${f(h)} ${f(x)} ${f(this._y(y + h))} cm /Im${i} Do Q`);
  }
  salida() {
    const TE = (s) => Uint8Array.from([...s].map(ch => ch.charCodeAt(0) & 255));
    const objs = [];   // cada objeto: Uint8Array del cuerpo (sin «n 0 obj»)
    const nPag = this.paginas.length, base = 5 + nPag * 2, idPag = i => 5 + i * 2, idCont = i => 6 + i * 2, idImg = i => base + i;
    objs[1] = TE('<< /Type /Catalog /Pages 2 0 R >>');
    objs[2] = TE(`<< /Type /Pages /Count ${nPag} /Kids [${this.paginas.map((_, i) => `${idPag(i)} 0 R`).join(' ')}] >>`);
    objs[3] = TE('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs[4] = TE('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    this.paginas.forEach((p, i) => {
      const xo = p.imgs.size ? ` /XObject << ${[...p.imgs].map(k => `/Im${k} ${idImg(k)} 0 R`).join(' ')} >>` : '';
      objs[idPag(i)] = TE(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(this.ancho)} ${f(this.alto)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xo} >> /Contents ${idCont(i)} 0 R >>`);
      const flujo = TE(p.ops.join('\n'));
      objs[idCont(i)] = Uint8Array.from([...TE(`<< /Length ${flujo.length} >>\nstream\n`), ...flujo, ...TE('\nendstream')]);
    });
    this.imagenes.forEach((m, k) => {
      objs[idImg(k)] = Uint8Array.from([...TE(`<< /Type /XObject /Subtype /Image /Width ${m.pw} /Height ${m.ph} /ColorSpace /${m.gris ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.bytes.length} >>\nstream\n`), ...m.bytes, ...TE('\nendstream')]);
    });
    const info = objs.length; objs[info] = TE(`<< /Title (${normaliza(this.titulo).replace(/[()\\]/g, ' ')}) /Producer (SeniatApp demostración) >>`);
    const trozos = [TE('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')], offs = []; let pos = trozos[0].length;
    for (let n = 1; n < objs.length; n++) {
      offs[n] = pos; const cab = TE(`${n} 0 obj\n`), pie = TE('\nendobj\n');
      trozos.push(cab, objs[n], pie); pos += cab.length + objs[n].length + pie.length;
    }
    const xref = [`xref\n0 ${objs.length}\n0000000000 65535 f \n`, ...offs.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`), `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`].join('');
    trozos.push(TE(xref));
    const out = new Uint8Array(trozos.reduce((s, t) => s + t.length, 0)); let q = 0; for (const t of trozos) { out.set(t, q); q += t.length; }
    return out;
  }
}
