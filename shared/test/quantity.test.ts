import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseReceiptText } from '../src/index.ts';

const read = (line: string) => {
  const i = parseReceiptText(`ร้านทดสอบ\nข้าวเปล่า 20.00\n${line}\nTotal 9999.00`, { force: true }).items.at(-1)!;
  return [i.name, i.qty, i.lineTotal];
};

// a number in the menu name is not the quantity (a real user got 600+ of one item)
const CASES: [string, string, number | null, number][] = [
  ['Beer Chang 620 1 150.00', 'Beer Chang 620', 1, 150],
  ['Singha 630 2 300.00', 'Singha 630', 2, 300],
  ['Singha 630 x 1 150.00', 'Singha 630', 1, 150],
  ['1 Leo 620 120.00', 'Leo 620', 1, 120],
  ['1 Set 88 199.00', 'Set 88', 1, 199],
  ['Beer 62 1 150.00', 'Beer 62', 1, 150],
  ['Coke 325 45.00', 'Coke 325', null, 45],
  ['600 g Wagyu 890.00', '600 g Wagyu', null, 890],
  ['7 Up 30.00', '7 Up', null, 30],
  ['บุฟเฟ่ต์ 699 4 2796.00', 'บุฟเฟ่ต์', 4, 2796],
  // and real quantities still are
  ['4 บุฟเฟ่ต์ 699.00 2796.00', 'บุฟเฟ่ต์', 4, 2796],
  ['2 Highball 180.00', 'Highball', 2, 180],
  ['LEO 3 ขวด 2 179.00 358.00', 'LEO 3 ขวด', 2, 358],
  ['น้ำเปล่า 12 10.00 120.00', 'น้ำเปล่า', 12, 120],
];
for (const [line, name, qty, total] of CASES) test(`quantity: ${line}`, () => assert.deepEqual(read(line), [name, qty, total]));

test('no line ever gets a quantity above 99', () => {
  for (const n of [100, 325, 620, 699, 1000]) for (const line of [`เมนู ${n} 1 150.00`, `เมนู ${n} 150.00`, `${n} เมนู 150.00`, `เมนู ${n} x 1 150.00`, `${n} (55)เมนู ${n}.00`]) {
    const qty = read(line)[1] as number | null;
    assert.ok(qty === null || qty <= 99, `${line} -> ${qty}`);
  }
});
