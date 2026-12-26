import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorizeChange, emptyBill, mergeBill, newItem, newPerson, visionToLines, type Bill } from '../src/index.ts';

function start(qty = 1) {
  const people = ['a', 'b', 'c'].map((n) => ({ ...newPerson(n), id: n }));
  const b: Bill = { ...emptyBill(), people, ownerId: 'u' };
  b.items = [{ ...newItem(b.receipts[0].id, { name: 'x', qty, lineTotal: 300 }), id: 'i1' }, { ...newItem(b.receipts[0].id, { name: 'y', qty: 1, lineTotal: 50 }), id: 'i2' }];
  return b;
}
const pick = (b: Bill, id: string, shares: Record<string, number>): Bill => ({ ...b, items: b.items.map((i) => (i.id === id ? { ...i, shares: { ...i.shares, ...shares } } : i)) });

test('three phones pick at the same time: nobody is lost', () => {
  const base = start();
  let now = base;
  for (const p of ['a', 'b', 'c']) now = mergeBill(base, pick(base, 'i1', { [p]: 1 }), now);
  assert.deepEqual(now.items[0].shares, { a: 1, b: 1, c: 1 });
  // the stale copy unpicks only itself
  const mine = pick(base, 'i1', { a: 1 });
  assert.deepEqual(mergeBill(mine, base, now).items[0].shares, { b: 1, c: 1 });
});

test('two people take the last piece at once: more than there is becomes an equal split', () => {
  const base = pick(start(3), 'i1', { a: 2 });
  const now = mergeBill(base, pick(base, 'i1', { b: 1 }), pick(base, 'i1', { c: 1 }));
  assert.deepEqual(now.items[0].shares, { a: 1, b: 1, c: 1 });
});

test('added and deleted items, and a person removed meanwhile', () => {
  const base = start();
  const theirs = { ...base, title: 'new', items: [...base.items, { ...base.items[0], id: 'i3' }] };
  const mine = { ...base, items: [{ ...base.items[0], name: 'z' }] };
  const out = mergeBill(base, mine, theirs);
  assert.deepEqual(out.items.map((i) => i.id + i.name), ['i1z', 'i3x']);
  assert.equal(out.title, 'new');
  const gone = { ...base, people: base.people.slice(0, 2) };
  assert.deepEqual(mergeBill(base, pick(base, 'i1', { c: 1 }), gone).items[0].shares, {});
});

test('a made-up base gives no extra rights', () => {
  const now: Bill = { ...start(), members: { f: 'editor' } };
  const mine = { ...now, title: 'hacked', ownerId: 'f' };
  const merged = mergeBill({ ...now, title: 'other' }, mine, now);
  assert.equal(merged.ownerId, 'u');
  assert.ok(authorizeChange(now, merged, 'f').violations.length);
});

for (const deg of [0, 3, -4, 90]) {
  test(`photo turned ${deg} degrees: prices stay with their names`, () => {
    const r = (deg * Math.PI) / 180;
    const at = (x: number, y: number) => ({ x: x * Math.cos(r) - y * Math.sin(r) + 2000, y: x * Math.sin(r) + y * Math.cos(r) + 2000 });
    const word = (text: string, x: number, y: number, w: number) => ({ symbols: [{ text, property: { detectedBreak: { type: 'LINE_BREAK' } } }], confidence: 0.9, boundingBox: { vertices: [at(x, y), at(x + w, y), at(x + w, y + 28), at(x, y + 28)] } });
    const names = Array.from({ length: 8 }, (_, i) => word(`Menu${i}`, 0, i * 40, 300));
    const prices = Array.from({ length: 8 }, (_, i) => word(`${i}00.00`, 850, i * 40, 100));
    const block = (words: ReturnType<typeof word>[]) => ({ paragraphs: words.map((w) => ({ words: [w] })) });
    const lines = visionToLines({ responses: [{ fullTextAnnotation: { pages: [{ blocks: [block(names), block(prices)] }] } }] });
    assert.deepEqual(lines.map((l) => l.text.replace(/\s+/g, ' ')), names.map((_, i) => `Menu${i} ${i}00.00`));
  });
}
