/**
 * ค่าบริการ / VAT / ส่วนลด แบบที่ผู้ใช้เห็นในแผ่นเดียว (V8 แบบ C):
 *   - ใส่เป็น %  -> ยอดคิดจากค่าอาหารของแต่ละใบเสร็จ และคิดใหม่เองเมื่อรายการเปลี่ยน (charge.auto)
 *       SC = ค่าอาหาร × %, VAT = (ค่าอาหาร + SC) × % แบบเดียวกับที่ร้านในไทยพิมพ์ (standardCharges)
 *   - ใส่เป็นบาท -> ใช้ยอดนั้นตรง ๆ ไม่คิดใหม่ (ร้านปัดเศษไม่เหมือนกัน หรือคิดเป็นยอดตายตัว)
 *   - ที่ดึงจากใบเสร็จ (OCR) ไม่มี auto: ยอดตามที่ใบเสร็จพิมพ์ ไม่คิดใหม่
 */
import { newCharge } from './factory.ts';
import { round2 } from './money.ts';
import { receiptSubtotal, standardCharges } from './split.ts';
import type { Bill, Charge } from './types.ts';

export type StdKind = 'service' | 'vat';
export type LineKind = StdKind | 'discount';

export interface ChargeLine {
  on: boolean;
  /** the % when every charge of this kind has the same one, else null */
  rate: number | null;
  amount: number;
  /** amount follows the % (คิดใหม่เมื่อรายการเปลี่ยน) */
  auto: boolean;
}

function line(bill: Bill, kind: LineKind): ChargeLine {
  const list = bill.charges.filter((c) => c.kind === kind);
  const rates = new Set(list.map((c) => c.rate ?? null));
  const rate = rates.size === 1 ? [...rates][0]! : null;
  return { on: list.length > 0, rate, amount: round2(list.reduce((s, c) => s + (Number.isFinite(c.amount) ? c.amount : 0), 0)), auto: list.length > 0 && list.every((c) => c.auto) };
}

export function chargeLines(bill: Bill): { service: ChargeLine; vat: ChargeLine; discount: ChargeLine; other: Charge[] } {
  return { service: line(bill, 'service'), vat: line(bill, 'vat'), discount: line(bill, 'discount'), other: bill.charges.filter((c) => c.kind === 'other') };
}

const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0+$/, '')}%`;

/** บรรทัดเดียวบนการ์ดยอด: "รวมค่าบริการ 10% + VAT 7% แล้ว" */
export function chargeNote(bill: Bill): string {
  const { service, vat, discount, other } = chargeLines(bill);
  const parts: string[] = [];
  if (service.on) parts.push(`ค่าบริการ${service.rate ? ` ${pct(service.rate)}` : ''}`);
  if (vat.on) parts.push(`VAT${vat.rate ? ` ${pct(vat.rate)}` : ''}`);
  if (other.length) parts.push('ค่าอื่น ๆ');
  const joined = parts.join(' + ');
  const plus = parts.length ? `รวม${/^[A-Za-z]/.test(joined) ? ' ' : ''}${joined} แล้ว` : 'ยังไม่มีค่าบริการ / VAT';
  return discount.on && discount.amount > 0 ? `${plus} · หักส่วนลด ${discount.amount.toFixed(2)}` : plus;
}

type Spec = { kind: 'off' } | { kind: 'rate'; rate: number } | { kind: 'keep' };

/** receipts in order; a bill with no receipt yet counts its items as one */
function receiptIds(bill: Bill): (string | null)[] {
  const ids = [...bill.receipts].sort((a, b) => a.no - b.no).map((r) => r.id);
  return ids.length ? ids : [null];
}

/** Rebuild service and VAT: 'rate' charges are made again per receipt, 'keep' ones stay as they are. */
function rebuild(bill: Bill, sc: Spec, vat: Spec): Bill {
  const kept = bill.charges.filter((c) => (c.kind === 'service' ? sc.kind === 'keep' : c.kind === 'vat' ? vat.kind === 'keep' : true));
  const ids = receiptIds(bill);
  const made: Charge[] = [];
  // keep the id of the charge it replaces: a new id would be a delete + create, which only the creator may do
  const reuse = (c: Charge): Charge => {
    const was = bill.charges.find((x) => x.kind === c.kind && x.receiptId === c.receiptId && !made.some((m) => m.id === x.id));
    return was ? { ...c, id: was.id, split: was.split, ...(was.createdBy ? { createdBy: was.createdBy } : {}) } : c;
  };
  for (const rid of ids) {
    const sub = receiptSubtotal(bill, rid);
    // no food yet: keep the first receipt's line at 0 so the switch stays on, it fills in when items come
    if (!(sub > 0) && rid !== ids[0]) continue;
    const mine = (kind: StdKind) =>
      bill.charges.filter((c) => c.kind === kind && (c.receiptId === rid || (c.receiptId === null && rid === ids[0]))).reduce((s, c) => s + c.amount, 0);
    const { service } = standardCharges(sub, sc.kind === 'rate' ? sc.rate : null, null);
    const scAmount = sc.kind === 'rate' ? (service ?? 0) : sc.kind === 'keep' ? mine('service') : 0;
    if (sc.kind === 'rate' && service !== null) made.push(reuse(newCharge({ kind: 'service', amount: service, rate: sc.rate, receiptId: rid, auto: true })));
    if (vat.kind === 'rate') made.push(reuse(newCharge({ kind: 'vat', amount: round2(((sub + scAmount) * vat.rate) / 100), rate: vat.rate, receiptId: rid, auto: true })));
  }
  const order = (c: Charge) => ({ service: 0, vat: 1, discount: 2, other: 3 })[c.kind];
  return { ...bill, charges: [...made, ...kept].sort((a, b) => order(a) - order(b)) };
}

function specOf(l: ChargeLine): Spec {
  if (!l.on) return { kind: 'off' };
  return l.auto && l.rate !== null ? { kind: 'rate', rate: l.rate } : { kind: 'keep' };
}

/** ใส่ % (null = ปิด). VAT ที่ใส่เป็น % คิดใหม่ตาม SC ด้วย */
export function setChargeRate(bill: Bill, kind: StdKind, rate: number | null): Bill {
  const lines = chargeLines(bill);
  const next: Spec = rate === null || !(rate >= 0) ? { kind: 'off' } : { kind: 'rate', rate: round2(rate) };
  return kind === 'service' ? rebuild(bill, next, specOf(lines.vat)) : rebuild(bill, specOf(lines.service), next);
}

/** ใส่ยอดเป็นบาท (null = ปิด). ยอดนี้ไม่คิดใหม่เองอีก */
export function setChargeAmount(bill: Bill, kind: LineKind, amount: number | null): Bill {
  const base = receiptSubtotal(bill, null);
  const ids = receiptIds(bill);
  const rest = bill.charges.filter((c) => c.kind !== kind);
  if (amount === null || !Number.isFinite(amount) || amount < 0) return refreshAutoCharges({ ...bill, charges: rest });
  const rate = kind !== 'discount' && base > 0 ? round2((amount / (kind === 'vat' ? base + line(bill, 'service').amount : base)) * 100) : null;
  const was = bill.charges.find((c) => c.kind === kind);
  const made = newCharge({ kind, amount: round2(amount), rate, receiptId: ids.length === 1 ? ids[0]! : null, auto: false });
  const one = was ? { ...made, id: was.id, split: was.split, ...(was.createdBy ? { createdBy: was.createdBy } : {}) } : made;
  return refreshAutoCharges({ ...bill, charges: [...rest, one] });
}

/** After items change: charges set as % follow the new food total. Returns the same bill when nothing moves. */
export function refreshAutoCharges(bill: Bill): Bill {
  if (!bill.charges.some((c) => c.auto)) return bill;
  const lines = chargeLines(bill);
  const next = rebuild(bill, specOf(lines.service), specOf(lines.vat));
  const sig = (b: Bill) => JSON.stringify(b.charges.filter((c) => c.auto).map((c) => [c.kind, c.receiptId, c.amount, c.rate]));
  return sig(next) === sig(bill) ? bill : next;
}
