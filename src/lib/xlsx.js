/* Excel (.xlsx) sin dependencias: lectura de la primera hoja y escritura de libros simples (texto y números). */
import { leerZip, escribirZip } from './zip.js';

const TD = new TextDecoder();
const desescapar = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
const escapar = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colAIdx = ref => { let n = 0; for (const ch of ref.replace(/[0-9]/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const idxACol = i => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const textoDe = x => [...x.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => desescapar(m[1])).join('');

/** Lee la primera hoja de un .xlsx → filas (arreglos de texto; las celdas vacías son ''). */
export async function leerXlsx(buf) {
  const z = await leerZip(buf);
  const hoja = Object.keys(z).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0];
  if (!hoja) throw new Error('El Excel no tiene hojas.');
  const compartidas = z['xl/sharedStrings.xml'] ? [...TD.decode(z['xl/sharedStrings.xml']).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => textoDe(m[1])) : [];
  const xml = TD.decode(z[hoja]), filas = [];
  for (const fm of xml.matchAll(/<row\b[^>]*?(?:\sr="(\d+)")?[^>]*>([\s\S]*?)<\/row>/g)) {
    const fila = [];
    for (const cm of fm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = cm[1], ref = /\sr="([A-Z]+)\d+"/.exec(' ' + at)?.[1], t = /\st="(\w+)"/.exec(' ' + at)?.[1], cuerpo = cm[2] ?? '';
      if (!ref) continue;
      let v = '';
      if (t === 's') v = compartidas[+/<v>(\d+)<\/v>/.exec(cuerpo)?.[1]] ?? '';
      else if (t === 'inlineStr') v = textoDe(cuerpo);
      else { const m = /<v>([\s\S]*?)<\/v>/.exec(cuerpo); v = m ? desescapar(m[1]) : ''; }
      fila[colAIdx(ref)] = v;
    }
    filas.push(Array.from(fila, x => x ?? ''));
  }
  return filas;
}

/** Escribe un libro .xlsx. hojas: [{ nombre, filas: [[...]], anchos?: [..], negrita?: n (primeras n filas) }] → Uint8Array. */
export function escribirXlsx(hojas) {
  const hs = hojas.map((h, i) => ({ ...h, id: i + 1, nombre: String(h.nombre).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Hoja${i + 1}` }));
  const celda = (v, r, c, neg) => {
    const ref = idxACol(c) + (r + 1), s = neg ? ' s="1"' : '';
    if (v == null || v === '') return '';
    return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}"${s}><v>${v}</v></c>` : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapar(v)}</t></is></c>`;
  };
  const archivos = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hs.map(h => `<Override PartName="/xl/worksheets/sheet${h.id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hs.map(h => `<sheet name="${escapar(h.nombre)}" sheetId="${h.id}" r:id="rId${h.id}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hs.map(h => `<Relationship Id="rId${h.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${h.id}.xml"/>`).join('')}<Relationship Id="rId${hs.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>',
  };
  for (const h of hs) {
    const cols = h.anchos ? `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    archivos[`xl/worksheets/sheet${h.id}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${h.filas.map((f, r) => `<row r="${r + 1}">${f.map((v, c) => celda(v, r, c, r < (h.negrita ?? 0))).join('')}</row>`).join('')}</sheetData></worksheet>`;
  }
  return escribirZip(archivos);
}
