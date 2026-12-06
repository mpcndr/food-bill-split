import { readFileSync } from 'node:fs';
import { rowsFromWords, findPaper } from '/home/claude/food-bill-split/shared/src/index.ts';
const [mode, file, w] = process.argv.slice(2);
if (mode === 'rows') console.log(JSON.stringify(rowsFromWords(JSON.parse(readFileSync(file, 'utf8')))));
else { const g = new Uint8Array(readFileSync(file)); console.log(JSON.stringify(findPaper(g, Number(w), g.length / Number(w)))); }
