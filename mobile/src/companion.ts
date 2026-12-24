/**
 * นังหนู: ชุดตาม "เงินของน้อง" กติกาการขอโดเนท และคำขอบคุณ
 * ตัวเลข ชื่อ รูป และคำพูดทั้งหมดอยู่ในไฟล์นี้ที่เดียว ทั้งแอปอ่านจากตรงนี้
 */
import { useEffect, useMemo, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { computeSplit, isForeign, roundUpForTip, toThb, type Bill } from '@bill/shared';
import { useStore } from './store';

// ─── ชุดของน้อง ──────────────────────────────────────────────────────────────
//
// เงินของน้อง = โดเนทสะสมทั้งหมด + ทิปจากการปัดเศษในบิลที่ยังเก็บอยู่ (ถ้า COUNT_TIPS เป็น true)
// ทิปนับจากบิลจริงทุกครั้ง: ยกเลิกทิปหรือลบบิล เงินส่วนนั้นก็หายไปด้วย กดเปิดปิดเล่นไม่ได้เงินเพิ่ม
//
//   เงินของน้อง     ชุด        รูป
//   0 บาทขึ้นไป     ขอทาน      level-1.png  เสื้อยืดหัวใจ
//   20 บาทขึ้นไป    สายช้อป    level-2.png  หมวก ถุงช้อปปิ้ง
//   100 บาทขึ้นไป   คุณหนู     level-3.png
//   500 บาทขึ้นไป   รถหรู      level-4.png  มงกุฎ ขับรถ
//   1,000 บาทขึ้นไป เสี่ยสาว   level-5.png  สูทม่วง แว่นดำ ทองแท่ง
//   2,000 บาทขึ้นไป เจ้าแม่    level-6.png  บัลลังก์กองเหรียญ ปืนยิงแบงก์
//
// ท่าว่าง ๆ ใส่ชุดตามระดับเสมอ ส่วนตอนดีใจ ร้องไห้ ขอเงิน ใช้ภาพอารมณ์ (ไม่มีชุด)

export interface WealthTier {
  name: string;
  /** ต่อท้าย "หนู…" เช่น "ได้ขับรถหรู" */
  does: string;
  /** เงินของน้องขั้นต่ำ (บาท) */
  min: number;
  image: ImageSourcePropType;
}

export const WEALTH_TIERS: WealthTier[] = [
  { name: 'ขอทาน', does: 'เป็นขอทานธรรมดา', min: 0, image: require('../assets/mascot/level-1.png') },
  { name: 'สายช้อป', does: 'ได้ไปช้อปปิ้ง', min: 20, image: require('../assets/mascot/level-2.png') },
  { name: 'คุณหนู', does: 'ได้เป็นคุณหนู', min: 100, image: require('../assets/mascot/level-3.png') },
  { name: 'รถหรู', does: 'ได้ขับรถหรู', min: 500, image: require('../assets/mascot/level-4.png') },
  { name: 'เสี่ยสาว', does: 'ได้เป็นเสี่ยสาว', min: 1000, image: require('../assets/mascot/level-5.png') },
  { name: 'เจ้าแม่', does: 'ได้เป็นเจ้าแม่', min: 2000, image: require('../assets/mascot/level-6.png') },
];

/** นับทิปจากการปัดเศษในบิลเก่าด้วยไหม (เลิกให้ปัดเศษแล้ว นับไว้ให้คนที่ได้ชุดไปแล้วไม่เสียชุด) */
export const COUNT_TIPS = true;

// ─── คำขอบคุณตามยอดที่ได้ครั้งนั้น (โดเนทหรือทิป) ─────────────────────────────
// เลือกแถวสุดท้ายที่ยอดถึง min แล้วต่อท้ายด้วยความคืบหน้าไปชุดถัดไป

export const GIFT_REACTIONS: { min: number; say: string }[] = [
  { min: 0, say: 'ขอบคุณน้าา' },
  { min: 5, say: 'ว้าว ขอบคุณมากเลย' },
  { min: 25, say: 'ใจดีที่สุดในโลก!' },
  { min: 100, say: 'ป๋ามากกก หนูจะตั้งใจทำงานนะคะ' },
];

// ─── โดเนท ───────────────────────────────────────────────────────────────────

export const DONATE_AMOUNTS = [1, 5, 10, 25, 50] as const;
/** ยอดที่เลือกไว้ให้ก่อน น้องขอไม่เกิน 10 บาท */
export const DONATE_DEFAULT = 10;
/** ไม่ขอถี่กว่า 10 นาทีครั้ง */
export const BEG_GAP_MS = 10 * 60 * 1000;
/** โดเนทแล้วเว้น 30 วัน */
export const DONATE_REST_MS = 30 * 24 * 60 * 60 * 1000;
export const DONATE_PROMPTPAY = process.env.EXPO_PUBLIC_DONATE_PROMPTPAY ?? '';

// ─────────────────────────────────────────────────────────────────────────────

/** @deprecated ชื่อเดิม ใช้ WEALTH_TIERS */
export const LEVELS = WEALTH_TIERS;
export type WealthLevel = WealthTier;

export function tierFor(wealth: number): WealthTier {
  return [...WEALTH_TIERS].reverse().find((l) => wealth >= l.min) ?? WEALTH_TIERS[0];
}
/** @deprecated ใช้ tierFor */
export const levelFor = tierFor;

export function nextTier(wealth: number): WealthTier | null {
  return WEALTH_TIERS.find((l) => l.min > wealth) ?? null;
}

export function canBeg(lastBeg: number, lastDonate = 0, now = Date.now()): boolean {
  return now - lastBeg >= BEG_GAP_MS && now - lastDonate >= DONATE_REST_MS;
}

const baht = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');

/** ยอดของแต่ละคนเป็นบาท (บิลต่างประเทศแปลงตามอัตราของบิล) แบบเดียวกับหน้าสรุป */
export function splitInThb(bill: Bill) {
  const split = computeSplit(bill);
  if (!isForeign(bill.currency)) return split;
  const people = split.people.map((p) => ({ ...p, total: toThb(p.total, bill.currency) }));
  return { ...split, people, grandTotal: Math.round(people.reduce((a, p) => a + p.total, 0) * 100) / 100 };
}

/** ทิปจากการปัดเศษในทุกบิล (บาท) */
export function tipsFromBills(bills: Record<string, Bill>): number {
  let sum = 0;
  for (const b of Object.values(bills)) {
    if (!b.tipBy || !Object.keys(b.tipBy).length) continue;
    if (b.currency && b.currency.code !== 'THB' && !(b.currency.rate > 0)) continue;
    sum += roundUpForTip(splitInThb(b), b.tipBy).totalTip;
  }
  return Math.round(sum * 100) / 100;
}

export function wealthOf(donated: number, bills: Record<string, Bill>): number {
  return donated + (COUNT_TIPS ? tipsFromBills(bills) : 0);
}

/** เงินของน้องตอนนี้ */
export function useWealth(): number {
  const { wealth, bills } = useStore();
  return useMemo(() => wealthOf(wealth, bills), [wealth, bills]);
}

/**
 * คำพูดตอนได้เงิน: คำขอบคุณตามยอด แล้วต่อด้วย "ได้ชุดใหม่" หรือ "อีกเท่าไหร่ถึงชุดถัดไป"
 * before/after คือเงินของน้องก่อนและหลังได้ยอดนี้
 */
export function giftMessage(amount: number, before: number, after: number): { say: string; levelUp: boolean; tier: WealthTier } {
  const reaction = [...GIFT_REACTIONS].reverse().find((r) => amount >= r.min) ?? GIFT_REACTIONS[0];
  const tier = tierFor(after);
  const levelUp = tier.name !== tierFor(before).name;
  if (levelUp) return { say: `${reaction.say}\nเย้! ตอนนี้หนู${tier.does}แล้ว`, levelUp, tier };
  const next = nextTier(after);
  const progress = next ? `อีก ${baht(next.min - after)} บาท หนูจะ${next.does}` : 'หนูรวยสุด ๆ แล้ว';
  return { say: `${reaction.say}\n${progress}`, levelUp, tier };
}

// ─── ท่ากวน ───────────────────────────────────────────────────────────────────
// กวนแบบน่ารัก: แต่ละท่าโผล่วันละครั้ง เฉพาะโหมด "คุยได้ตามปกติ" ไม่ใส่ในรูปหรือข้อความที่ส่งเข้าไลน์
// และไม่โผล่ตอนกำลังสแกน กำลังจ่าย หรือแอปมีปัญหา

/** Show a cheeky pose on this screen? Decided once per visit, then remembered for today. */
export function useCheeky(key: string, want: boolean): boolean {
  const store = useStore();
  const [granted] = useState(() => store.cheekyOk(key));
  const show = granted && want && store.companion === 'normal';
  useEffect(() => {
    if (show) store.markCheeky(key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, key]);
  return show;
}

const opened = new Map<string, number>();
/** How many times this screen was opened for this bill since the app started. */
export function countOpen(key: string): number {
  const n = (opened.get(key) ?? 0) + 1;
  opened.set(key, n);
  return n;
}
