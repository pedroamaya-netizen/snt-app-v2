// Genera src/lib/bcv.js a partir de bcvCurrency.ts de snt-web (mismo código, sin tipos).
// Uso: node scripts/generar-bcv.mjs [ruta/a/bcvCurrency.ts]
import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
const origen = process.argv[2] ?? '../snt-design-local/prototype/invoice/react/bcvCurrency.ts';
const js = stripTypeScriptTypes(await readFile(origen, 'utf8'));
await writeFile(new URL('../src/lib/bcv.js', import.meta.url),
  `// GENERADO por scripts/generar-bcv.mjs desde bcvCurrency.ts de snt-web. No editar a mano.\n${js}`);
console.log('src/lib/bcv.js generado desde', origen);
