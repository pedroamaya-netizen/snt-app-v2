// Garantiza que el registro docs/paridad.json y las rutas de src/app.js no se desincronicen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const reg = JSON.parse(readFileSync(new URL('../docs/paridad.json', import.meta.url), 'utf8'));
const bloque = app.slice(app.indexOf('const RUTAS = ['), app.indexOf('];', app.indexOf('const RUTAS = [')));
const rutas = [...bloque.matchAll(/\[(\/\^#.*?\$\/),\s*[A-Za-z]+\]/g)].map(m => ({ txt: m[1], re: eval(m[1]) }));
const muestras = reg.funciones.filter(f => f.muestra).map(f => f.muestra);
const ESTADOS = ['igual', 'adaptada', 'solo-app', 'pendiente', 'quitada-en-web'];

test('se leen las rutas de app.js', () => assert.ok(rutas.length >= 20, `solo ${rutas.length}`));
test('toda ruta de la app está en el registro de paridad', () => {
  for (const r of rutas) assert.ok(muestras.some(m => r.re.test(m)), `Falta en docs/paridad.json la ruta ${r.txt}`);
});
test('todo ejemplo del registro existe como ruta en la app', () => {
  for (const m of muestras) assert.ok(rutas.some(r => r.re.test(m)), `El registro apunta a ${m}, que ya no existe en app.js`);
});
test('estados válidos e ids únicos', () => {
  const ids = reg.funciones.map(f => f.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of reg.funciones) assert.ok(ESTADOS.includes(f.estado), `${f.id}: estado «${f.estado}»`);
});
