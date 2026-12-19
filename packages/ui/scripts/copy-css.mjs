// Copia o CSS para dist/ corrigindo o caminho das fontes (src/web -> dist).
import { readFileSync, writeFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/web/styles.css', import.meta.url), 'utf8').replaceAll('../../fonts/', '../fonts/');
writeFileSync(new URL('../dist/styles.css', import.meta.url), css);
console.log('dist/styles.css ok');
