/**
 * เก็บเงิน: บิลไหนถึงขั้นไหน ใครยังไม่โอนให้เรา และข้อความที่นังหนูใช้ทวง
 * คนออกเงินเลือกไว้ในบิล (payerId) หน้าแรกนับเฉพาะบิลที่เราเป็นคนออกเงิน
 */
import { useMemo } from 'react';
import { billProgress, formatPromptPayId, normalizePromptPayId, payerOf, personOf, type Bill, type BillProgress, type BillPermissions, type Debt } from '@bill/shared';
import { splitInThb } from './companion';
import { useStore } from './store';
import { fmt } from './theme';

export function progressOf(bill: Bill, perms: BillPermissions | undefined, myName: string): BillProgress {
  return billProgress(bill, payerOf(bill, perms?.userId, myName), splitInThb(bill));
}

export interface OwedRow extends Debt {
  billId: string;
  billTitle: string;
  /** days since the amounts were sent */
  days: number;
}

/** Everybody who still owes me, across the bills I paid for, oldest first. Only bills already sent. */
export function useOwed(): { rows: OwedRow[]; total: number; paid: number; debtors: number; bills: number } {
  const store = useStore();
  return useMemo(() => {
    const rows: OwedRow[] = [];
    let paid = 0;
    let debtors = 0;
    let bills = 0;
    for (const b of Object.values(store.bills)) {
      const perms = store.perms[b.id];
      const p = progressOf(b, perms, store.myName);
      if (!p.payerId || p.payerId !== personOf(b, perms?.userId, store.myName) || perms?.bill.collector === false) continue;
      if (p.stage !== 'collect' && p.stage !== 'done') continue;
      paid += p.paid;
      debtors += p.debtors;
      if (p.owed.length) bills++;
      const days = b.sentAt ? Math.max(0, Math.floor((Date.now() - Date.parse(b.sentAt)) / 86_400_000)) : 0;
      for (const d of p.owed) rows.push({ ...d, billId: b.id, billTitle: b.title || b.restaurant || 'บิลไม่มีชื่อ', days });
    }
    rows.sort((a, b) => b.days - a.days);
    return { rows, total: Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100, paid, debtors, bills };
  }, [store.bills, store.perms, store.myName]);
}

/** คำทวงของนังหนู แรงขึ้นตามวันที่ค้าง (ใช้ทั้งข้อความและรูปทวง) */
export function nagNudge(days: number): string {
  return days >= 7 ? 'หนูรอจนชุดขอทานเริ่มขาดแล้วน้า ฮือ' : days >= 3 ? 'ขอทวงเบา ๆ ด้วยตาแป๋ว ๆ นะคะ' : 'หนูแค่มาบอกเฉย ๆ น้า~';
}

/** นังหนูทวงแบบน่ารัก ไม่ประจาน ส่งให้คนนั้นคนเดียว */
export function nagText(row: OwedRow, payout: string, payee: string, cute = true): string {
  const pp = normalizePromptPayId(payout);
  const pay = pp ? ['', `โอนพร้อมเพย์ ${formatPromptPayId(pp)}${payee ? ` (${payee})` : ''}`] : [];
  // สวิตช์ "นังหนูช่วยทวง" ปิด: ข้อความธรรมดา ไม่มีคำของนังหนู
  if (!cute) return [`${row.name} ยอด${row.billTitle} ${fmt(row.amount)} บาท ยังไม่ได้โอน`, ...pay, '', 'จากแอปขอทาน'].join('\n');
  return [`${row.name} จ๋า ยอด${row.billTitle} ${fmt(row.amount)} บาท ยังค้างอยู่น้า`, nagNudge(row.days), ...pay, '', 'นังหนู จากแอปขอทาน'].join('\n');
}
