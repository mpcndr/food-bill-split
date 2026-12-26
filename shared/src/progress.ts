/**
 * Where a bill is in its life: ใส่รายการ → แบ่งกัน → ส่งยอด → เก็บเงิน, and who still owes the person
 * who paid. Used by the bill's step bar and by the home screen's "ใครยังไม่โอน".
 *
 * Money is tracked only when we know who paid (the payer: the person the owner marked as "นี่คือฉัน",
 * or named like them). Without a payer the bill can still be split and sent, it just has nobody to collect for.
 */
import type { Bill } from './types.ts';
import { computeSplit, type SplitResult } from './split.ts';
import { roundUpForTip } from './tip.ts';

export type BillStage = 'items' | 'split' | 'send' | 'collect' | 'done';

export interface Debt {
  personId: string;
  name: string;
  /** what they transfer, tip for นังหนู included */
  amount: number;
}

export interface BillProgress {
  steps: { items: boolean; split: boolean; sent: boolean; collected: boolean };
  /** the first step not done yet ('done' when all four are) */
  stage: BillStage;
  payerId: string | null;
  /** people who still have to transfer to the payer */
  owed: Debt[];
  /** of the people who owe the payer, how many have paid */
  paid: number;
  debtors: number;
}

/** What the bill's creator is called until they set a nickname (then the app renames them). */
export const ME_NAME = 'ฉัน';

/** The person this user is in the bill: claimed by them, else the one with their nickname. */
export function personOf(bill: Bill, userId: string | null | undefined, myName?: string | null): string | null {
  const claimed = userId ? bill.people.find((p) => p.userId === userId) : undefined;
  if (claimed) return claimed.id;
  const name = myName?.trim() || ME_NAME;
  const named = bill.people.filter((p) => p.name.trim() === name && !p.userId);
  return named.length === 1 ? named[0].id : null;
}

/** The person who paid: chosen in the bill, else (older bills) the owner. The same for everybody who looks at the bill. */
export function payerOf(bill: Bill, userId?: string | null, myName?: string | null): string | null {
  if (bill.payerId && bill.people.some((p) => p.id === bill.payerId)) return bill.payerId;
  if (bill.ownerId && bill.ownerId !== userId) return personOf(bill, bill.ownerId);
  return personOf(bill, userId, myName);
}

/** `split` may be given already converted to baht (foreign bills), else it is computed here. */
export function billProgress(bill: Bill, payerId: string | null, split: SplitResult = computeSplit(bill)): BillProgress {
  const items = bill.people.length > 0 && bill.items.length > 0;
  const splitDone = items && split.items.every((i) => i.ok) && !split.issues.some((i) => i.level === 'error');
  const pay = new Map(roundUpForTip(split, bill.tipBy ?? {}).rows.map((r) => [r.personId, r.pay]));
  const debtorList = payerId ? split.people.filter((p) => p.personId !== payerId && p.total > 0) : [];
  const owed = debtorList
    .filter((p) => !bill.paidAt?.[p.personId])
    .map((p) => ({ personId: p.personId, name: bill.people.find((x) => x.id === p.personId)?.name ?? '', amount: pay.get(p.personId) ?? p.total }));
  const collected = !!bill.closedAt || (splitDone && debtorList.length > 0 && owed.length === 0);
  // everybody paid: the amounts obviously reached them, even if nobody pressed send
  const sent = !!bill.sentAt || collected;
  const stage: BillStage = bill.closedAt ? 'done' : !items ? 'items' : !splitDone ? 'split' : !sent ? 'send' : !collected ? 'collect' : 'done';
  return { steps: { items, split: splitDone, sent, collected }, stage, payerId, owed: splitDone ? owed : [], paid: debtorList.length - owed.length, debtors: debtorList.length };
}
