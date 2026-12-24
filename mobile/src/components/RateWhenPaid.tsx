/**
 * แผ่นให้ดาว/ทิป (TipSheet): ขึ้นเองเมื่อเก็บเงินครบทุกคน ครั้งเดียวต่อบิล ถ้าสวิตช์นังหนูเปิดอยู่
 * วางไว้ในทุกหน้าที่บิลจบได้ (หน้าแรก ใครจ่ายเท่าไหร่ ใบรับเงิน ใบสรุป) ขึ้นเฉพาะหน้าที่เปิดอยู่
 */
import { useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { progressOf } from '../collect';
import { useBill, useStore } from '../store';
import { TipSheet } from './TipSheet';

export function RateWhenPaid({ billId, delay = 700 }: { billId: string; delay?: number }) {
  const { bill, perms } = useBill(billId);
  const store = useStore();
  const focused = useIsFocused();
  const [open, setOpen] = useState(false);
  const paid = !!bill && progressOf(bill, perms, store.myName).stage === 'done';
  const wants = focused && paid && store.mascot.show && store.mascot.tip && store.rated?.[billId] === undefined;
  useEffect(() => {
    if (!wants) return;
    const t = setTimeout(() => setOpen(true), delay);
    return () => clearTimeout(t);
  }, [wants, delay]);
  if (!bill) return null;
  return <TipSheet billId={billId} headline={`${bill.title || bill.restaurant || 'บิลนี้'} เก็บครบแล้ว`} visible={open} onClose={() => setOpen(false)} />;
}
