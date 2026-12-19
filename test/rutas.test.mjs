// Ningún enlace de la app puede apuntar a una ruta que no existe (así se perdió «#/calendario» al fusionarlo en Cartelera).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const raiz = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const app = readFileSync(join(raiz, 'app.js'), 'utf8');
const bloque = app.slice(app.indexOf('const RUTAS = ['), app.indexOf('];', app.indexOf('const RUTAS = [')));
const rutas = [...bloque.matchAll(/\[(\/\^#.*?\$\/),\s*[A-Za-z]+\]/g)].map(m => eval(m[1]));
const archivos = [];
(function recorrer(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? recorrer(p) : /\.js$/.test(f) && archivos.push(p); } })(raiz);
const DESHABILITADAS = new Set(['#/contingencia']);   // «Próximamente»: el botón está deshabilitado
const PLANTILLAS = { '#/cartelera/${k}': ['#/cartelera/pagar', '#/cartelera/calendario', '#/cartelera/pagadas'], '#/empresa/${k}': ['#/empresa/expediente', '#/empresa/sucursales', '#/empresa/accionistas', '#/empresa/actividad'] };

test('todo enlace #/… de src/ corresponde a una ruta de app.js', () => {
  const rotos = [];
  for (const f of archivos) {
    readFileSync(f, 'utf8').split('\n').forEach((linea, i) => {
      for (const m of linea.matchAll(/#\/[A-Za-z0-9_\/${}.\-]+/g)) {
        const crudo = m[0].replace(/\/$/, '');
        if (DESHABILITADAS.has(crudo)) continue;
        const ejemplos = PLANTILLAS[crudo] ?? [crudo.replace(/\$\{[^}]*\}/g, '1')];
        for (const e of ejemplos) if (!rutas.some(r => r.test(e))) rotos.push(`${f.split('src')[1]}:${i + 1} ${crudo}`);
      }
    });
  }
  assert.deepEqual(rotos, [], `Enlaces sin ruta:\n${rotos.join('\n')}`);
});
