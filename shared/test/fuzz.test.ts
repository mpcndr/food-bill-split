/**
 * Random bills, checked against the rules the app promises (เสถียรภาพก่อนให้เพื่อนลอง):
 *  - every satang is paid by someone: people's totals add up to the grand total exactly
 *  - a gap of a few baht to the printed total is spread, and then the bill matches the receipt
 *  - nobody's share is off from their exact share by more than rounding
 *  - rounding up for นังหนู never lowers what anyone pays, and stays under one step
 *  - a person's receipt lines add up to their share
 *  - a long bill cut into overlapping photos merges back to the same items
 * Seeded, so a failure always repeats. Change SEED to explore more.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSplit,
  emptyBill,
  mergeSections,
  newCharge,
  newItem,
  newPerson,
  newReceipt,
  personReceipt,
  roundUpForTip,
  toCents,
  type Bill,
  type ParsedItem,
  type ParsedReceipt,
} from '../src/index.ts';

const SEED = Number(process.env.FUZZ_SEED ?? 20261213);
const RUNS = Number(process.env.FUZZ_RUNS ?? 3000);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBill(r: () => number): Bill {
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const bill = emptyBill();
  bill.people = Array.from({ length: int(1, 8) }, (_, i) => newPerson(`p${i}`));
  bill.receipts = Array.from({ length: int(1, 3) }, (_, i) => newReceipt(i + 1));
  bill.splitMode = r() < 0.2 ? 'equal' : 'by-item';
  bill.matchStatedTotal = r() < 0.85;
  const nItems = int(0, 25);
  for (let i = 0; i < nItems; i++) {
    const rec = bill.receipts[int(0, bill.receipts.length - 1)];
    const it = newItem(rec.id, { name: `item${i}`, qty: int(1, 4), lineTotal: int(0, 99999) / 100 });
    // most items get eaten by 1-3 people, some by everybody, a few by nobody yet
    const roll = r();
    for (const p of bill.people) {
      if (roll < 0.05) continue;
      if (roll < 0.25 || r() < 0.3) it.shares[p.id] = r() < 0.15 ? int(2, 3) : 1;
    }
    bill.items.push(it);
  }
  const sub = bill.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0);
  if (r() < 0.6) bill.charges.push(newCharge({ kind: 'service', amount: Math.round(sub * 10) / 100, split: 'proportional' }));
  if (r() < 0.6) bill.charges.push(newCharge({ kind: 'vat', amount: Math.round(sub * 7) / 100, split: r() < 0.5 ? 'proportional' : 'equal' }));
  if (r() < 0.25) bill.charges.push(newCharge({ kind: 'discount', amount: int(0, Math.max(0, Math.floor(sub / 4) * 100)) / 100, split: 'proportional' }));
  // printed totals: usually right, sometimes a few satang/baht off (store rounding), sometimes missing
  const computed = sub + bill.charges.reduce((s, c) => s + (c.kind === 'discount' ? -c.amount : c.amount), 0);
  const share = computed / bill.receipts.length;
  for (const rec of bill.receipts) {
    const roll = r();
    rec.statedTotal = roll < 0.15 ? null : Math.round((share + (roll < 0.7 ? 0 : (int(-150, 150) / 100))) * 100) / 100;
  }
  return bill;
}

const cents = (n: number) => toCents(n);

test(`fuzz: ${RUNS} random bills add up to the satang`, () => {
  const r = rng(SEED);
  const seen = { matchedReceipt: 0, spreadGap: 0, equalMode: 0, unassigned: 0, discounts: 0, tips: 0, sharedDish: 0 };
  for (let run = 0; run < RUNS; run++) {
    const bill = randomBill(r);
    const split = computeSplit(bill);
    const where = `run ${run} (seed ${SEED})`;

    for (const p of split.people) assert.ok(Number.isFinite(p.total), `${where}: total is a number`);

    // 1. totals add up exactly
    const sum = split.people.reduce((s, p) => s + cents(p.total), 0);
    assert.equal(sum, cents(split.grandTotal), `${where}: people add up to grand total`);

    // 2. grand total = what was allocated + charges + spread gap
    assert.equal(cents(split.grandTotal), cents(split.allocatedItems + split.chargesTotal + split.adjustment), `${where}: grand total parts`);

    // the whole bill shown on screen: equals what people pay once everything is split
    assert.equal(cents(split.billTotal), cents(split.itemsSubtotal + split.chargesTotal + split.adjustment), `${where}: bill total`);
    if (split.items.every((i) => i.ok)) assert.equal(cents(split.billTotal), cents(split.grandTotal), `${where}: bill total = paid when all split`);

    // 3. everything assigned, gap within tolerance, matching on: the bill equals the printed total
    const unassigned = split.items.some((i) => !i.ok);
    if (unassigned) seen.unassigned++;
    if (split.adjustment !== 0) seen.spreadGap++;
    if (bill.splitMode === 'equal') seen.equalMode++;
    if (bill.charges.some((c) => c.kind === 'discount' && c.amount > 0)) seen.discounts++;
    if (bill.items.some((i) => Object.values(i.shares).filter((v) => v > 0).length > 1)) seen.sharedDish++;
    if (!unassigned && bill.matchStatedTotal && split.statedTotal !== null) {
      const gap = Math.abs(split.statedTotal - split.computedTotal);
      if (gap <= 1 + bill.receipts.length + 1e-9) seen.matchedReceipt++;
      if (gap <= 1 + bill.receipts.length + 1e-9) assert.equal(cents(split.grandTotal), cents(split.statedTotal), `${where}: matches receipt`);
    }
    // the gap spread is never more than the tolerance
    assert.ok(Math.abs(split.adjustment) <= 1 + bill.receipts.length + 1e-9, `${where}: adjustment within tolerance`);

    // 4. each person within a satang of their exact share
    for (const p of split.people) {
      const exact = p.items + p.charges + p.adjustment;
      assert.ok(Math.abs(p.total - exact) <= 0.01 + 1e-9, `${where}: ${p.personId} ${p.total} vs exact ${exact}`);
    }

    // 5. equal mode: nobody differs from anybody by more than a satang
    if (bill.splitMode === 'equal' && bill.items.length) {
      const t = split.people.map((p) => cents(p.total));
      assert.ok(Math.max(...t) - Math.min(...t) <= 1, `${where}: equal split within a satang`);
    }

    // 6. rounding up for นังหนู
    const steps = Object.fromEntries(bill.people.map((p) => [p.id, [0, 1, 5, 10][Math.floor(r() * 4)]]));
    const tip = roundUpForTip(split, steps);
    for (const row of tip.rows) {
      assert.ok(row.pay >= row.exact - 1e-9, `${where}: tip never lowers pay`);
      if (row.step && row.exact > 0) {
        assert.equal(cents(row.pay) % cents(row.step), 0, `${where}: pay is a multiple of the step`);
        assert.ok(row.tip < row.step, `${where}: tip under one step`);
      } else assert.equal(row.tip, 0, `${where}: no step, no tip`);
    }
    if (tip.totalTip > 0) seen.tips++;
    assert.equal(cents(tip.totalPay), tip.rows.reduce((s, x) => s + cents(x.pay), 0), `${where}: tip totals`);

    // 7. person receipts add up
    for (const p of bill.people) {
      const row = tip.rows.find((x) => x.personId === p.id) ?? null;
      const rec = personReceipt(bill, split, p.id, row);
      const lines = rec.items.reduce((s, l) => s + cents(l.amount), 0) + rec.charges.reduce((s, l) => s + cents(l.amount), 0) + cents(rec.adjustment);
      assert.equal(lines, cents(rec.share), `${where}: receipt lines add up for ${p.name}`);
      assert.equal(cents(rec.total), cents(rec.share) + cents(rec.tip), `${where}: receipt total = share + tip`);
    }
  }
  // make sure the random bills really reach the cases that matter
  for (const [k, v] of Object.entries(seen)) assert.ok(v > RUNS * 0.03, `only ${v} bills with ${k}`);
  if (process.env.FUZZ_STATS) console.log(seen);
});

function item(name: string, price: number): ParsedItem {
  return { code: '', name, note: '', qty: 1, unitPrice: price, lineTotal: price, discount: null, options: [], confidence: 95, uncertain: [], raw: `1 ${name} ${price}` };
}

function receiptOf(items: ParsedItem[], total: number | null): ParsedReceipt {
  const f = (v: number | null) => ({ value: v, raw: v === null ? null : String(v), confidence: v === null ? null : 95 });
  return {
    restaurant: null, date: null, time: null, table: null, staff: null, guests: null, itemCount: null, currency: null,
    items, subtotal: f(null), serviceCharge: { ...f(null), rate: null }, vat: { ...f(null), rate: null },
    discount: f(null), rounding: f(null), total: f(total), unparsed: [], warnings: [], notReceipt: false,
  };
}

test('fuzz: long bills cut into overlapping photos merge back', () => {
  const r = rng(SEED + 1);
  const menu = ['ข้าวผัด', 'ต้มยำกุ้ง', 'ผัดกะเพรา', 'ไข่เจียว', 'เป๊ปซี่', 'น้ำเปล่า', 'ชาเย็น', 'ส้มตำ', 'ไก่ทอด', 'ลาบหมู', 'คอหมูย่าง', 'ข้าวเหนียว'];
  let checked = 0;
  for (let run = 0; run < 1500; run++) {
    const n = 4 + Math.floor(r() * 20);
    const all = Array.from({ length: n }, () => {
      const i = Math.floor(r() * menu.length);
      return item(menu[i], 20 + i * 10 + (r() < 0.3 ? 5 : 0));
    });
    const total = all.reduce((s, i) => s + (i.lineTotal ?? 0), 0);
    // cut into 2-4 photos, each overlapping the previous by 2-3 lines
    const parts = 2 + Math.floor(r() * 3);
    const step = Math.ceil(n / parts);
    const sections: ParsedReceipt[] = [];
    for (let s = 0, start = 0; start < n; s++) {
      const from = s === 0 ? 0 : Math.max(0, start - (2 + Math.floor(r() * 2)));
      const end = Math.min(n, start + step);
      sections.push(receiptOf(all.slice(from, end), end === n ? total : null));
      start = end;
    }
    if (sections.length < 2) continue;
    const m = mergeSections(sections);
    // a merge may be ambiguous when the overlap itself repeats (same dish twice in a row at the seam):
    // then the app must say so, never silently lose money
    const got = m.receipt.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0);
    if (m.receipt.items.length === n) {
      assert.deepEqual(m.receipt.items.map((i) => i.name + i.lineTotal), all.map((i) => i.name + i.lineTotal), `run ${run}: same items in order`);
      assert.equal(m.missing, 0, `run ${run}: adds up`);
      checked++;
    } else {
      assert.notEqual(Math.round(got * 100), Math.round(total * 100), `run ${run}: a wrong merge must not add up`);
      assert.ok(m.missing !== 0, `run ${run}: a wrong merge is reported as missing`);
    }
  }
  assert.ok(checked > 1000, `most merges are exact (${checked})`);
});
