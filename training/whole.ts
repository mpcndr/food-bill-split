import { readFileSync } from 'node:fs';
import { parseReceiptText, receiptCheck, rowsFromWords } from '/home/claude/food-bill-split/shared/src/index.ts';
const units = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const r = parseReceiptText(rowsFromWords(units));
const c = receiptCheck(r);
console.log(JSON.stringify({ items: r.items.length, priced: r.items.filter((i) => i.lineTotal).length, total: r.total.value, gap: c.gap, names: r.items.slice(0, 4).map((i) => i.name) }));
