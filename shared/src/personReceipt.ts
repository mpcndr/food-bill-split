/**
 * ใบรับเงินรายคน: ส่วนของคนหนึ่งในบิล แยกเป็นรายการที่กิน ค่าบริการ/ภาษี/ส่วนลดที่หารมา
 * ปัดเศษตามใบเสร็จร้าน ส่วนของคุณ ทิป และยอดที่โอนจริง ทุกบรรทัดบวกกันได้ยอดสุดท้ายพอดี
 */
import type { Bill } from './types.ts';
import type { SplitResult } from './split.ts';
import type { TipRow } from './tip.ts';

export interface ReceiptLine {
  label: string;
  /** "1", "1/3" (shared with 3 portions), "2" */
  qty: string;
  amount: number;
}

export interface PersonReceipt {
  personId: string;
  name: string;
  no: string;
  items: ReceiptLine[];
  food: number;
  charges: ReceiptLine[];
  /** spread of the gap to the printed total (ปัดเศษตามใบเสร็จร้าน) */
  adjustment: number;
  /** ส่วนของคุณ */
  share: number;
  tip: number;
  /** what they transfer */
  total: number;
  paidAt: string | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function fraction(mine: number, all: number, qty: number | null): string {
  if (!all) return '';
  if (mine === all) return String(qty ?? mine);
  // same portions as the item has pieces: plain count (ate 1 of 3 skewers)
  if (qty !== null && all === qty) return String(mine);
  return `${mine}/${all}`;
}

/** Receipt number: short bill id + person position, stable for the same bill and person. */
export function receiptNo(bill: Bill, personId: string): string {
  const i = bill.people.findIndex((p) => p.id === personId) + 1;
  const d = (bill.date.match(/\d+/g) ?? []).slice(0, 3).map((x) => x.slice(-2).padStart(2, '0')).join('');
  return `KT-${d || bill.id.slice(0, 6).toUpperCase()}-${String(i).padStart(2, '0')}`;
}

export function personReceipt(bill: Bill, split: SplitResult, personId: string, tip?: TipRow | null): PersonReceipt {
  const person = bill.people.find((p) => p.id === personId);
  const totals = split.people.find((p) => p.personId === personId);
  const items: ReceiptLine[] = [];
  for (const it of bill.items) {
    const s = split.items.find((x) => x.itemId === it.id);
    const amount = s?.perPerson[personId] ?? 0;
    if (!amount) continue;
    items.push({ label: it.nameTh || it.name || 'รายการ', qty: fraction(it.shares[personId] ?? 0, s?.totalPortions ?? 0, it.qty), amount: r2(amount) });
  }
  const charges: ReceiptLine[] = [];
  for (const c of bill.charges) {
    const s = split.charges.find((x) => x.chargeId === c.id);
    const amount = s?.perPerson[personId] ?? 0;
    if (!amount) continue;
    charges.push({ label: c.label || (c.kind === 'service' ? 'ค่าบริการ' : c.kind === 'vat' ? 'VAT' : c.kind === 'discount' ? 'ส่วนลด' : 'อื่น ๆ'), qty: '', amount: r2(amount) });
  }
  const share = totals?.total ?? 0;
  const food = r2(items.reduce((a, l) => a + l.amount, 0));
  const chargeSum = r2(charges.reduce((a, l) => a + l.amount, 0));
  // whatever satang the per-line rounding left goes into the adjustment line, so the lines add up exactly
  const adjustment = r2(share - food - chargeSum);
  const t = tip?.tip ?? 0;
  return {
    personId,
    name: person?.name ?? '',
    no: receiptNo(bill, personId),
    items,
    food,
    charges,
    adjustment,
    share,
    tip: r2(t),
    total: r2(share + t),
    paidAt: bill.paidAt?.[personId] ?? null,
  };
}
