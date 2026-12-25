import type { Bill, BillItem, Charge, Issue } from './types.ts';
import { allocateCents, round2, toCents } from './money.ts';

export interface ItemSplit {
  itemId: string;
  /** Column G "ราคา / หน่วย" = ราคารวม ÷ จำนวนส่วนที่ทุกคนกินรวมกัน (null when nobody is assigned). */
  pricePerPortion: number | null;
  totalPortions: number;
  /** Exact (unrounded) amount per person. */
  perPerson: Record<string, number>;
  /** Column U check: everything allocated? */
  ok: boolean;
}

export interface ChargeSplitResult {
  chargeId: string;
  /** Signed amount (discounts negative). */
  signedAmount: number;
  perPerson: Record<string, number>;
}

export interface PersonTotal {
  personId: string;
  items: number;
  charges: number;
  adjustment: number;
  /** Final amount, rounded to satang. Sum of all totals === grandTotal. */
  total: number;
}

export interface SplitResult {
  items: ItemSplit[];
  charges: ChargeSplitResult[];
  people: PersonTotal[];
  itemsSubtotal: number;
  allocatedItems: number;
  chargesTotal: number;
  /** items + charges, before matching the printed total. */
  computedTotal: number;
  /** Sum of the totals printed on the receipts, when every receipt has one. */
  statedTotal: number | null;
  /** statedTotal - computedTotal when it is applied, else 0. */
  adjustment: number;
  /** What everybody pays together: only what is already split. Short of billTotal while a dish has nobody on it. */
  grandTotal: number;
  /** The whole bill: every item plus charges plus the spread gap, whether or not it is split yet. Show this as "รวมทั้งบิล". */
  billTotal: number;
  issues: Issue[];
}

export function chargeSign(c: Pick<Charge, 'kind'>): number {
  return c.kind === 'discount' ? -1 : 1;
}

export function receiptSubtotal(bill: Bill, receiptId: string | null): number {
  return bill.items
    .filter((i) => receiptId === null || i.receiptId === receiptId)
    .reduce((s, i) => s + (i.lineTotal ?? 0), 0);
}

/** Portions used for the split. In "equal" mode everybody gets one portion of everything. */
export function effectiveShares(bill: Bill, item: BillItem): Record<string, number> {
  if (bill.splitMode === 'equal') {
    return Object.fromEntries(bill.people.map((p) => [p.id, 1]));
  }
  const out: Record<string, number> = {};
  for (const p of bill.people) {
    const v = item.shares[p.id];
    out[p.id] = typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
  }
  return out;
}

/** Allowed gap between calculated total and printed total that is treated as receipt rounding. */
export function roundingTolerance(bill: Bill): number {
  return 1 + bill.receipts.length;
}

export function statedTotal(bill: Bill): number | null {
  if (bill.receipts.length === 0) return null;
  let sum = 0;
  for (const r of bill.receipts) {
    if (r.statedTotal === null || !Number.isFinite(r.statedTotal)) return null;
    sum += r.statedTotal;
  }
  return round2(sum);
}

export function computeSplit(bill: Bill): SplitResult {
  const issues: Issue[] = [];
  const ids = bill.people.map((p) => p.id);
  const zero = () => Object.fromEntries(ids.map((id) => [id, 0])) as Record<string, number>;
  const personItems = zero();
  const personItemsByReceipt: Record<string, Record<string, number>> = {};

  if (ids.length === 0) {
    issues.push({ level: 'error', message: 'ยังไม่มีรายชื่อคนหาร' });
  }

  const items: ItemSplit[] = bill.items.map((item) => {
    const shares = effectiveShares(bill, item);
    const totalPortions = Object.values(shares).reduce((a, b) => a + b, 0);
    const perPerson = zero();
    const label = item.name || item.nameTh || item.code || 'ไม่มีชื่อ';
    if (item.lineTotal === null) {
      issues.push({ level: 'error', message: `"${label}" ยังไม่มีราคารวม`, itemId: item.id });
      return { itemId: item.id, pricePerPortion: null, totalPortions, perPerson, ok: false };
    }
    if (totalPortions === 0 || ids.length === 0) {
      if (item.lineTotal !== 0) {
        issues.push({ level: 'warning', message: `"${label}" ยังไม่ได้เลือกว่าใครหาร`, itemId: item.id });
      }
      return { itemId: item.id, pricePerPortion: null, totalPortions, perPerson, ok: item.lineTotal === 0 };
    }
    const ppp = item.lineTotal / totalPortions;
    const byReceipt = (personItemsByReceipt[item.receiptId] ??= zero());
    for (const id of ids) {
      perPerson[id] = shares[id] * ppp;
      personItems[id] += perPerson[id];
      byReceipt[id] += perPerson[id];
    }
    return { itemId: item.id, pricePerPortion: ppp, totalPortions, perPerson, ok: true };
  });

  const itemsSubtotal = bill.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0);
  const allocatedItems = Object.values(personItems).reduce((a, b) => a + b, 0);

  const charges: ChargeSplitResult[] = bill.charges.map((c) => {
    const signedAmount = chargeSign(c) * (Number.isFinite(c.amount) ? c.amount : 0);
    const perPerson = zero();
    if (ids.length === 0) return { chargeId: c.id, signedAmount, perPerson };
    let weights: Record<string, number> | null = null;
    if (c.split === 'proportional') {
      const base = c.receiptId ? personItemsByReceipt[c.receiptId] ?? zero() : personItems;
      const sum = Object.values(base).reduce((a, b) => a + b, 0);
      if (sum > 0) weights = Object.fromEntries(ids.map((id) => [id, base[id] / sum]));
      else
        issues.push({
          level: 'info',
          message: `"${c.label}" หารตามสัดส่วนไม่ได้เพราะยังไม่มีใครถูกกำหนดรายการ จึงหารเท่ากันแทน`,
        });
    }
    for (const id of ids) {
      perPerson[id] = signedAmount * (weights ? weights[id] : 1 / ids.length);
    }
    return { chargeId: c.id, signedAmount, perPerson };
  });
  const chargesTotal = charges.reduce((s, c) => s + c.signedAmount, 0);

  const computedTotal = round2(itemsSubtotal + chargesTotal);
  const stated = statedTotal(bill);
  const unallocated = round2(itemsSubtotal - allocatedItems);

  let adjustment = 0;
  if (stated !== null) {
    const gap = round2(stated - computedTotal);
    if (gap !== 0) {
      const tol = roundingTolerance(bill);
      if (bill.matchStatedTotal && Math.abs(gap) <= tol && unallocated === 0) {
        adjustment = gap;
      } else if (Math.abs(gap) > tol) {
        issues.push({
          level: 'warning',
          message: `ยอดที่คำนวณได้ (${computedTotal.toFixed(2)}) ไม่ตรงกับยอดในใบเสร็จ (${stated.toFixed(2)}) ต่างกัน ${gap.toFixed(2)} ฿ ตรวจรายการ ค่าบริการ หรือภาษีอีกครั้ง`,
        });
      }
    }
  }

  if (unallocated !== 0) {
    issues.push({
      level: 'warning',
      message: `ยังมียอด ${unallocated.toFixed(2)} ฿ ที่ไม่ได้หารให้ใคร`,
    });
  }

  const exact = ids.map((id) => {
    const c = charges.reduce((s, ch) => s + ch.perPerson[id], 0);
    return personItems[id] + c + (ids.length ? adjustment / ids.length : 0);
  });
  // Everybody together pays what was actually allocated (plus the adjustment) — rounded to satang.
  const allocatedTotal = round2(allocatedItems + chargesTotal + adjustment);
  const finals = allocateCents(exact, toCents(allocatedTotal));

  const people: PersonTotal[] = ids.map((id, idx) => ({
    personId: id,
    items: personItems[id],
    charges: charges.reduce((s, ch) => s + ch.perPerson[id], 0),
    adjustment: ids.length ? adjustment / ids.length : 0,
    total: finals[idx],
  }));

  return {
    items,
    charges,
    people,
    itemsSubtotal: round2(itemsSubtotal),
    allocatedItems,
    chargesTotal: round2(chargesTotal),
    computedTotal,
    statedTotal: stated,
    adjustment,
    grandTotal: allocatedTotal,
    billTotal: round2(itemsSubtotal + chargesTotal + adjustment),
    issues,
  };
}

/**
 * Service charge and VAT the way Thai restaurants print them:
 * SC = subtotal × rate, VAT = (subtotal + SC) × rate. Each rounded to satang.
 */
export function standardCharges(
  subtotal: number,
  serviceRate: number | null,
  vatRate: number | null,
): { service: number | null; vat: number | null } {
  const service = serviceRate ? round2((subtotal * serviceRate) / 100) : null;
  const vat = vatRate ? round2(((subtotal + (service ?? 0)) * vatRate) / 100) : null;
  return { service, vat };
}
