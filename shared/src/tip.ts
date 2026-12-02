/**
 * "ปัดเศษให้น้องขอทาน" — ปัดยอดของแต่ละคนขึ้นเป็นทีละ 1 / 5 / 10 บาท
 * ส่วนต่างคือเงินโดเนท เช่น 2,998.70 → 3,000 = น้องขอทานได้ 1.30 บาท
 * ไม่กระทบยอดที่ export ลงชีต (ชีตยังเป็นยอดจริงตามใบเสร็จ)
 */
import type { SplitResult } from './split.ts';
import { toCents } from './money.ts';

export const TIP_STEPS = [1, 5, 10] as const;
export const DEFAULT_TIP_STEP = 10;

export interface TipRow {
  personId: string;
  /** Exact share (already satang-rounded). */
  exact: number;
  /** What the person actually transfers. */
  pay: number;
  /** pay - exact, goes to น้องขอทาน. */
  tip: number;
}

export interface TipResult {
  step: number;
  rows: TipRow[];
  totalTip: number;
  totalPay: number;
}

/** step <= 0 turns rounding off (tip = 0 for everyone). */
export function roundUpForTip(split: SplitResult, step: number): TipResult {
  const unit = step > 0 ? Math.round(step * 100) : 0;
  let totalTip = 0;
  let totalPay = 0;
  const rows = split.people.map((p) => {
    const cents = toCents(p.total);
    const payCents = unit && cents > 0 ? Math.ceil(cents / unit) * unit : cents;
    totalTip += payCents - cents;
    totalPay += payCents;
    return { personId: p.personId, exact: cents / 100, pay: payCents / 100, tip: (payCents - cents) / 100 };
  });
  return { step: unit ? step : 0, rows, totalTip: totalTip / 100, totalPay: totalPay / 100 };
}
