import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargeLines, chargeNote, computeSplit, newCharge, newItem, newReceipt, refreshAutoCharges, setChargeAmount, setChargeRate, type Bill } from '../src/index.ts';

function bill(prices: number[]): Bill {
  const r = newReceipt(1);
  return {
    id: 'b', title: 't', restaurant: '', date: '2026-12-26', people: [{ id: 'p1', name: 'เอ' }], receipts: [r],
    items: prices.map((p) => newItem(r.id, { name: 'x', qty: 1, lineTotal: p, shares: { p1: 1 } })),
    charges: [], splitMode: 'by-item', matchStatedTotal: false, createdAt: '', updatedAt: '',
  };
}

test('SC 10% then VAT 7%: VAT counts the SC, like Thai receipts', () => {
  let b = setChargeRate(bill([620]), 'service', 10);
  b = setChargeRate(b, 'vat', 7);
  const l = chargeLines(b);
  assert.equal(l.service.amount, 62);
  assert.equal(l.vat.amount, 47.74);
  assert.equal(computeSplit(b).billTotal, 729.74);
  assert.equal(chargeNote(b), 'รวมค่าบริการ 10% + VAT 7% แล้ว');
});

test('a % follows the food total when items change, keeping the charge ids', () => {
  let b = setChargeRate(setChargeRate(bill([620]), 'service', 10), 'vat', 7);
  const ids = b.charges.map((c) => c.id);
  b = refreshAutoCharges({ ...b, items: [...b.items, newItem(b.receipts[0]!.id, { name: 'y', qty: 1, lineTotal: 80, shares: { p1: 1 } })] });
  assert.equal(chargeLines(b).service.amount, 70);
  assert.equal(chargeLines(b).vat.amount, 53.9);
  assert.deepEqual(b.charges.map((c) => c.id), ids);
  assert.equal(refreshAutoCharges(b), b, 'nothing to change gives the same bill back');
});

test('an amount in baht stays as typed; VAT as % still follows it', () => {
  let b = setChargeRate(bill([620]), 'vat', 7);
  b = setChargeAmount(b, 'service', 60);
  assert.equal(chargeLines(b).service.amount, 60);
  assert.equal(chargeLines(b).service.auto, false);
  assert.equal(chargeLines(b).vat.amount, 47.6);
  b = refreshAutoCharges({ ...b, items: [...b.items, newItem(b.receipts[0]!.id, { name: 'y', qty: 1, lineTotal: 100, shares: { p1: 1 } })] });
  assert.equal(chargeLines(b).service.amount, 60);
  assert.equal(chargeLines(b).vat.amount, 54.6);
});

test('charges read from a receipt are never recalculated', () => {
  const b0 = bill([620]);
  const b = { ...b0, charges: [newCharge({ kind: 'service', amount: 61.99, rate: 10, receiptId: b0.receipts[0]!.id })] };
  const more = { ...b, items: [...b.items, newItem(b.receipts[0]!.id, { name: 'y', qty: 1, lineTotal: 80, shares: { p1: 1 } })] };
  assert.equal(refreshAutoCharges(more), more);
  assert.equal(chargeLines(setChargeRate(b, 'vat', 7)).service.amount, 61.99);
  assert.equal(chargeLines(setChargeRate(b, 'vat', 7)).vat.amount, 47.74);
});

test('turning off, discounts, and the one-line note', () => {
  let b = setChargeRate(setChargeRate(bill([620]), 'service', 10), 'vat', 7);
  b = setChargeRate(b, 'service', null);
  assert.equal(chargeLines(b).service.on, false);
  assert.equal(chargeLines(b).vat.amount, 43.4);
  b = setChargeAmount(b, 'discount', 50);
  assert.equal(computeSplit(b).billTotal, 613.4);
  assert.equal(chargeNote(b), 'รวม VAT 7% แล้ว · หักส่วนลด 50.00');
  assert.equal(chargeNote(bill([620])), 'ยังไม่มีค่าบริการ / VAT');
});

test('switching on before any item keeps the line at 0 until items come', () => {
  let b = setChargeRate(bill([]), 'service', 10);
  assert.equal(chargeLines(b).service.on, true);
  assert.equal(chargeLines(b).service.amount, 0);
  b = refreshAutoCharges({ ...b, items: [newItem(b.receipts[0]!.id, { name: 'y', qty: 1, lineTotal: 200, shares: { p1: 1 } })] });
  assert.equal(chargeLines(b).service.amount, 20);
});
