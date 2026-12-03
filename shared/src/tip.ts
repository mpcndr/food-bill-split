/**
 * "ปัดเศษให้น้องขอทาน" — แต่ละคนเลือกเองว่าจะปัดยอดของตัวเองขึ้นทีละ 1 / 5 / 10 บาทหรือไม่ (ไม่บังคับ)
 * ส่วนต่างคือเงินโดเนท เช่น 2,998.70 → 3,000 = น้องขอทานได้ 1.30 บาท
 * ไม่กระทบยอดที่ export ลงชีต (ชีตยังเป็นยอดจริงตามใบเสร็จ)
 */
import type { SplitResult } from './split.ts';
import { toCents } from './money.ts';

export const TIP_STEPS = [1, 5, 10] as const;
export const DEFAULT_TIP_STEP = 10;

export interface TipRow {
  personId: string;
  /** This person's step (0 = not rounding). */
  step: number;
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

/**
 * `step` is either one step for everybody or each person's own choice (personId -> step).
 * A step <= 0 or missing means that person does not round up.
 */
export function roundUpForTip(split: SplitResult, step: number | Record<string, number | undefined>): TipResult {
  let totalTip = 0;
  let totalPay = 0;
  let anyStep = 0;
  const rows = split.people.map((p) => {
    const s = typeof step === 'number' ? step : step[p.personId] ?? 0;
    const unit = s > 0 ? Math.round(s * 100) : 0;
    if (unit) anyStep = s;
    const cents = toCents(p.total);
    const payCents = unit && cents > 0 ? Math.ceil(cents / unit) * unit : cents;
    totalTip += payCents - cents;
    totalPay += payCents;
    return { personId: p.personId, step: unit ? s : 0, exact: cents / 100, pay: payCents / 100, tip: (payCents - cents) / 100 };
  });
  return { step: typeof step === 'number' ? (step > 0 ? step : 0) : anyStep, rows, totalTip: totalTip / 100, totalPay: totalPay / 100 };
}
