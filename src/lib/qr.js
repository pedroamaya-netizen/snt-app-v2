/* Generador de códigos QR (modo byte, corrección M, versiones 1 a 10: hasta 213 bytes). Sin dependencias.
 * `qrMatriz(texto)` → arreglo de filas de booleanos (true = módulo oscuro). */

/* ---------- Reed-Solomon en GF(256), polinomio 0x11D ---------- */
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function generador(n) { let g = [1]; for (let i = 0; i < n; i++) { const s = new Array(g.length + 1).fill(0); g.forEach((c, j) => { s[j] ^= c; s[j + 1] ^= mul(c, EXP[i]); }); g = s; } return g; }
export function restoRS(datos, n) {
  const g = generador(n), r = new Array(n).fill(0);
  for (const d of datos) { const f = d ^ r.shift(); r.push(0); if (f) g.slice(1).forEach((c, i) => { r[i] ^= mul(c, f); }); }
  return r;
}

/* ---------- Tablas (nivel M): [codewords de corrección por bloque, [[bloques, datos por bloque], …]] ---------- */
const BLOQUES = [null, [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
const ALINEA = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const capacidad = v => BLOQUES[v][1].reduce((s, [n, d]) => s + n * d, 0);
export const MAX_BYTES = 213;

/** Bits de formato (nivel M = 00 + máscara) con BCH(15,5) y la máscara 0x5412. */
export function bitsFormato(mascara) {
  const d = (0 << 3) | mascara; let r = d << 10;
  for (let i = 14; i >= 10; i--) if ((r >>> i) & 1) r ^= 0x537 << (i - 10);
  return ((d << 10) | r) ^ 0x5412;
}
/** Bits de versión (v ≥ 7) con BCH(18,6). */
export function bitsVersion(v) { let r = v << 12; for (let i = 17; i >= 12; i--) if ((r >>> i) & 1) r ^= 0x1f25 << (i - 12); return (v << 12) | r; }

function bytesDe(texto) { return [...new TextEncoder().encode(String(texto))]; }

function codewords(bytes, v) {
  const bits = []; const poner = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  poner(0b0100, 4); poner(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => poner(b, 8));
  const total = capacidad(v) * 8; poner(0, Math.min(4, total - bits.length)); while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0; cw.length < capacidad(v); p++) cw.push(p % 2 ? 0x11 : 0xec);
  // bloques + corrección + entrelazado
  const [ec, grupos] = BLOQUES[v], bl = []; let pos = 0;
  for (const [n, d] of grupos) for (let i = 0; i < n; i++) { const dat = cw.slice(pos, pos + d); pos += d; bl.push({ dat, ec: restoRS(dat, ec) }); }
  const out = [], maxD = Math.max(...bl.map(b => b.dat.length));
  for (let i = 0; i < maxD; i++) for (const b of bl) if (i < b.dat.length) out.push(b.dat[i]);
  for (let i = 0; i < ec; i++) for (const b of bl) out.push(b.ec[i]);
  return out;
}

export function esquema(v) {
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => new Array(n).fill(false)), f = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, oscuro) => { if (x >= 0 && y >= 0 && x < n && y < n) { m[y][x] = oscuro; f[y][x] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const buscador = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); } };
  buscador(3, 3); buscador(n - 4, 3); buscador(3, n - 4);
  const c = ALINEA[v];
  for (const cy of c) for (const cx of c) { if ((cx === 6 && cy === 6) || (cx === 6 && cy === n - 7) || (cx === n - 7 && cy === 6)) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
  for (let i = 0; i < 9; i++) { set(8, i, false); set(i, 8, false); }   // reserva del formato
  for (let i = 0; i < 8; i++) { set(n - 1 - i, 8, false); set(8, n - 1 - i, false); }
  set(8, n - 8, true);   // módulo oscuro fijo
  if (v >= 7) for (let i = 0; i < 18; i++) { const b = (bitsVersion(v) >>> i) & 1, a = n - 11 + (i % 3), q = Math.floor(i / 3); set(a, q, !!b); set(q, a, !!b); }
  return { n, m, f };
}
const MASCARAS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];

function ponerFormato(m, n, mascara) {
  const b = bitsFormato(mascara), bit = i => ((b >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) m[i][8] = bit(i);
  m[7][8] = bit(6); m[8][8] = bit(7); m[8][7] = bit(8);
  for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
  for (let i = 0; i < 8; i++) m[8][n - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) m[n - 15 + i][8] = bit(i);
  m[n - 8][8] = true;
}
function penalidad(m, n) {
  let p = 0;
  const linea = a => { let run = 1; for (let i = 1; i < n; i++) { if (a[i] === a[i - 1]) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } };
  for (let y = 0; y < n; y++) { linea(m[y]); linea(m.map(r => r[y])); }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
  const pat = [true, false, true, true, true, false, true, false, false, false, false], pat2 = [...pat].reverse();
  const casa = (a, i, q) => q.every((v, k) => a[i + k] === v);
  for (let y = 0; y < n; y++) { const col = m.map(r => r[y]); for (let i = 0; i + 11 <= n; i++) { if (casa(m[y], i, pat) || casa(m[y], i, pat2)) p += 40; if (casa(col, i, pat) || casa(col, i, pat2)) p += 40; } }
  const oscuros = m.flat().filter(Boolean).length; p += Math.floor(Math.abs((oscuros * 100) / (n * n) - 50) / 5) * 10;
  return p;
}

export function qrMatriz(texto) {
  const bytes = bytesDe(texto);
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(x => bytes.length <= capacidad(x) - (x < 10 ? 2 : 3));
  if (!v) throw new Error(`El texto es demasiado largo para el código QR (máximo ${MAX_BYTES} bytes).`);
  const cw = codewords(bytes, v), { n, m, f } = esquema(v), bits = [];
  cw.forEach(c => { for (let i = 7; i >= 0; i--) bits.push((c >>> i) & 1); });
  let k = 0;
  for (let der = n - 1; der >= 1; der -= 2) {
    if (der === 6) der = 5;
    for (let j = 0; j < n; j++) for (let c = 0; c < 2; c++) {
      const x = der - c, arriba = ((der + 1) & 2) === 0, y = arriba ? n - 1 - j : j;
      if (!f[y][x]) { m[y][x] = k < bits.length ? bits[k] === 1 : false; k++; }
    }
  }
  let mejor = null;
  for (let q = 0; q < 8; q++) {
    const t = m.map((r, y) => r.map((c, x) => (f[y][x] ? c : c !== MASCARAS[q](x, y))));
    ponerFormato(t, n, q);
    const p = penalidad(t, n); if (!mejor || p < mejor.p) mejor = { p, t, q };
  }
  return mejor.t;
}

/** SVG listo para insertar (módulos negros sobre blanco, con margen de 4 módulos). */
export function qrSvg(texto, { tam = 180, margen = 4, clase = '', etiqueta = 'Código QR' } = {}) {
  const m = qrMatriz(texto), n = m.length, t = n + margen * 2; let d = '';
  m.forEach((fila, y) => { let x = 0; while (x < n) { if (fila[x]) { let w = 1; while (x + w < n && fila[x + w]) w++; d += `M${x + margen} ${y + margen}h${w}v1h-${w}z`; x += w; } else x++; } });
  return `<svg class="${clase}" width="${tam}" height="${tam}" viewBox="0 0 ${t} ${t}" role="img" aria-label="${etiqueta}" shape-rendering="crispEdges"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
/** Dibuja el QR en un PDF (origen arriba a la izquierda) con un lado de `lado` puntos. */
export function qrEnPdf(pdf, texto, x, y, lado) {
  const m = qrMatriz(texto), n = m.length, t = n + 8, u = lado / t;
  pdf.rect(x, y, lado, lado, { relleno: [255, 255, 255] });
  m.forEach((fila, j) => fila.forEach((c, i) => { if (c) pdf.rect(x + (i + 4) * u, y + (j + 4) * u, u + 0.2, u + 0.2, { relleno: [0, 0, 0] }); }));
}
