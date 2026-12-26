/**
 * สองเครื่องแก้บิลเดียวกันพร้อมกัน: รวมให้ครบทั้งสองฝั่ง ไม่ใช่ใครส่งทีหลังชนะทั้งบิล
 *
 * แอปส่งทั้งบิลทุกครั้ง เพื่อน 5 คนกดเลือกจานของตัวเองพร้อมกัน บิลที่ส่งทีหลังเลยเคยทับคนก่อนหน้าหายหมด
 * ตอนนี้แอปส่ง base (บิลจากเซิร์ฟเวอร์ก่อนเริ่มแก้) มาด้วย เอาเฉพาะสิ่งที่เครื่องนี้เปลี่ยนจริง ไปวางบนบิลล่าสุด
 * สิทธิ์ยังตรวจจากผลที่รวมแล้วเหมือนเดิม (authorizeChange) base ที่ผู้ใช้ส่งมาจึงใช้ข้ามสิทธิ์ไม่ได้
 */
import { refreshAutoCharges } from './charges.ts';
import { sameData } from './permissions.ts';
import { fitPieces } from './portions.ts';
import type { Bill, BillItem } from './types.ts';

type Obj = Record<string, unknown>;

/** what this phone changed wins; what it left alone stays as the server has it */
const pick = <T>(base: T, mine: T, now: T): T => (sameData(base ?? null, mine ?? null) ? now : mine);

function mergeKeys<T extends object>(base: T | undefined, mine: T | undefined, now: T | undefined): T {
  const [b, m, n] = [base ?? {}, mine ?? {}, now ?? {}] as Obj[];
  const out: Obj = {};
  for (const k of new Set([...Object.keys(n), ...Object.keys(m)])) {
    const v = pick(b[k], m[k], n[k]);
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function mergeList<T extends { id: string }>(base: T[], mine: T[], now: T[], one: (b: T | undefined, m: T, n: T) => T): T[] {
  const inBase = new Map(base.map((x) => [x.id, x]));
  const inMine = new Map(mine.map((x) => [x.id, x]));
  const inNow = new Set(now.map((x) => x.id));
  const kept = now.flatMap((n) => {
    const m = inMine.get(n.id);
    if (m) return [one(inBase.get(n.id), m, n)];
    return inBase.has(n.id) ? [] : [n]; // deleted here / added by somebody else since
  });
  // not on the server: ours is new, unless we had it from the server before (then somebody deleted it)
  return [...kept, ...mine.filter((m) => !inNow.has(m.id) && !inBase.has(m.id))];
}

function mergeItem(base: BillItem | undefined, mine: BillItem, now: BillItem): BillItem {
  const out = mergeKeys(base, mine, now);
  const eaten = (i?: BillItem) => Object.fromEntries(Object.entries(i?.shares ?? {}).filter(([, n]) => n > 0));
  const shares = mergeKeys<Record<string, number>>(eaten(base), eaten(mine), eaten(now));
  // Two people can each take the last piece at the same time: together that is more than there is, so they share.
  const both = !sameData(shares, eaten(mine)) && !sameData(shares, eaten(now));
  return { ...out, shares: both ? fitPieces(shares, out.qty) : shares };
}

/** `base` = the server's bill this phone started from, `mine` = what it has now, `now` = what the server has now. */
export function mergeBill(base: Bill, mine: Bill, now: Bill): Bill {
  const merged: Bill = {
    ...mergeKeys(base, mine, now),
    people: mergeList(base.people, mine.people, now.people, mergeKeys),
    receipts: mergeList(base.receipts, mine.receipts, now.receipts, mergeKeys),
    items: mergeList(base.items, mine.items, now.items, mergeItem),
    charges: mergeList(base.charges, mine.charges, now.charges, mergeKeys),
    ownerId: now.ownerId,
    members: now.members,
    createdAt: now.createdAt,
  };
  if (base.paidAt || mine.paidAt || now.paidAt) merged.paidAt = mergeKeys(base.paidAt, mine.paidAt, now.paidAt);
  if (base.tipBy || mine.tipBy || now.tipBy) merged.tipBy = mergeKeys(base.tipBy, mine.tipBy, now.tipBy);
  // a share of somebody taken out of the bill meanwhile would be paid by nobody
  const here = new Set(merged.people.map((p) => p.id));
  merged.items = merged.items.map((i) => ({ ...i, shares: Object.fromEntries(Object.entries(i.shares).filter(([id]) => here.has(id))) }));
  // every item needs its receipt, also when somebody removed that receipt meanwhile
  const have = new Set(merged.receipts.map((r) => r.id));
  for (const r of mine.receipts) if (!have.has(r.id) && merged.items.some((i) => i.receiptId === r.id)) merged.receipts.push(r);
  return refreshAutoCharges(merged);
}
