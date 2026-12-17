// Copia las reglas de Órdenes de Entrega / Guías de Despacho de snt-web (mismo archivo, sin cambios) a src/lib/despacho-core.js.
// Uso: node scripts/generar-despacho.mjs [ruta/a/dispatch-core.mjs]
import { readFile, writeFile } from 'node:fs/promises';
const origen = process.argv[2] ?? '../snt-design-local/prototype/dispatch/dispatch-core.mjs';
await writeFile(new URL('../src/lib/despacho-core.js', import.meta.url),
  `// COPIA de snt-web (prototype/dispatch/dispatch-core.mjs) generada por scripts/generar-despacho.mjs. No editar a mano.\n${await readFile(origen, 'utf8')}`);
console.log('src/lib/despacho-core.js generado desde', origen);
