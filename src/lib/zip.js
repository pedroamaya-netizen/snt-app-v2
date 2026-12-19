/* ZIP mínimo sin dependencias: lee entradas (almacenadas o deflate) y escribe sin compresión. Sirve para los .xlsx. */
const TE = new TextEncoder(), TD = new TextDecoder();

let TABLA = null;
export function crc32(u8) {
  if (!TABLA) { TABLA = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABLA[n] = c >>> 0; } }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = TABLA[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

async function inflar(datos) {
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter(); w.write(datos); w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

/** Lee un ZIP y devuelve { nombre: Uint8Array }. */
export async function leerZip(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let fin = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('El archivo no es un ZIP/Excel válido.');
  const n = dv.getUint16(fin + 10, true);
  let p = dv.getUint32(fin + 16, true);
  const out = {};
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('El archivo está dañado.');
    const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nombre = TD.decode(u8.subarray(p + 46, p + 46 + nl));
    const lnl = dv.getUint16(off + 26, true), lel = dv.getUint16(off + 28, true), ini = off + 30 + lnl + lel;
    const datos = u8.subarray(ini, ini + tam);
    out[nombre] = metodo === 0 ? datos.slice() : metodo === 8 ? await inflar(datos) : (() => { throw new Error('Compresión no admitida.'); })();
    p += 46 + nl + el + cl;
  }
  return out;
}

/** Escribe un ZIP sin compresión. archivos: { nombre: string | Uint8Array } → Uint8Array. */
export function escribirZip(archivos) {
  const trozos = [], central = [];
  let off = 0;
  const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  for (const [nombre, c] of Object.entries(archivos)) {
    const nb = TE.encode(nombre), d = typeof c === 'string' ? TE.encode(c) : c, crc = crc32(d);
    const loc = Uint8Array.from([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nb.length), ...u16(0)]);
    trozos.push(loc, nb, d);
    central.push(Uint8Array.from([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += loc.length + nb.length + d.length;
  }
  const tamC = central.reduce((s, x) => s + x.length, 0);
  const fin = Uint8Array.from([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(Object.keys(archivos).length), ...u16(Object.keys(archivos).length), ...u32(tamC), ...u32(off), 0, 0]);
  const todo = [...trozos, ...central, fin], out = new Uint8Array(todo.reduce((s, x) => s + x.length, 0));
  let q = 0; for (const x of todo) { out.set(x, q); q += x.length; }
  return out;
}
