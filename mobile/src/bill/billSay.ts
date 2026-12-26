import type { Bill, BillProgress, SplitResult } from '@bill/shared';
import type { Mood } from '../components/Companion';

/** บิลที่หารตามรายการ รายการไหนยังหารไม่ได้ (ไม่มีคนหารหรือไม่มีราคา) */
export const unassignedItems = (bill: Bill, split: SplitResult) => bill.items.filter((i) => split.items.some((s) => s.itemId === i.id && !s.ok));

export const matchesReceipt = (split: SplitResult) => split.statedTotal !== null && Math.abs(split.grandTotal - split.statedTotal) < 0.005;

/** นังหนูพูดอะไรบนหน้าบิล ตามว่าบิลถึงขั้นไหน */
export function billSay(bill: Bill, split: SplitResult, progress: BillProgress, opts: { inspect: boolean; canClose: boolean; canSend: boolean }): { mood: Mood; say: string } {
  const [first] = unassignedItems(bill, split);
  if (bill.people.length < 2) return { mood: 'idle', say: 'เริ่มจากใส่ชื่อเพื่อนก่อนน้า แล้วค่อยเอาใบเสร็จมาให้หนูดู~' };
  if (!bill.items.length) return { mood: 'idle', say: 'สแกนใบเสร็จหรือกรอกรายการได้เลย หนูรออยู่~' };
  if (first && bill.splitMode === 'by-item') {
    return opts.inspect
      ? { mood: 'inspect', say: `${first.name || 'รายการนี้'} ใครแอบหนีไม่ยอมหาร ฮึ\nแตะเพื่อเลือกคนหารได้เลย` }
      : { mood: 'worry', say: `${first.name || 'รายการหนึ่ง'} ยังไม่มีคนหารนะ แตะเพื่อเลือกได้เลย` };
  }
  if (progress.stage === 'done') {
    const say = bill.closedAt ? 'บิลนี้จบสวย~' : opts.canClose ? 'เก็บครบทุกคนแล้ว เย้~\nเงินเข้าครบก็กดปิดจ็อบได้เลย' : 'ทุกคนโอนครบแล้ว รอคนออกเงินปิดจ็อบน้า';
    return { mood: 'cheer', say };
  }
  if (progress.stage === 'collect') {
    const names = progress.owed.map((d) => d.name).join(', ');
    return { mood: 'collect', say: names ? `${names} ยังไม่โอนน้า\nให้หนูไปทวงจากหน้าแรกได้` : 'ส่งยอดแล้ว รอเพื่อนโอนน้า~' };
  }
  if (matchesReceipt(split)) return { mood: 'cheer', say: opts.canSend ? 'ตรงเป๊ะ! เหลือส่งยอดเข้าไลน์อีกขั้นเดียว' : 'ตรงเป๊ะ! รอคนสร้างบิลส่งยอดน้า' };
  return { mood: 'idle', say: bill.splitMode === 'equal' ? 'หารเท่ากันง่ายสุด! แต่คนใช้น้อยอาจไม่แฮปปี้นะ~' : 'หารครบแล้ว ดูยอดได้เลย~' };
}
