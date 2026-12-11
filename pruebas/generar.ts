/** Genera los archivos de `pruebas/carga-masiva/` a partir de `casos.ts`. Uso: `npm run pruebas:generar`. */
/// <reference types="node" />
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { libroPlantilla } from '../src/infra/excel';
import { CASOS } from './casos';

const destino = fileURLToPath(new URL('./carga-masiva/', import.meta.url));
mkdirSync(destino, { recursive: true });

for (const caso of CASOS) {
  await libroPlantilla(caso.filas).xlsx.writeFile(`${destino}${caso.archivo}`);
  process.stdout.write(`✓ ${caso.archivo} (${caso.filas.length} filas)\n`);
}
