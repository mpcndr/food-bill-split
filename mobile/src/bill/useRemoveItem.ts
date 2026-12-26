import type { BillItem } from '@bill/shared';
import { confirmAction } from '../confirm';
import { useOpenBill } from './useOpenBill';

/** ถามก่อนแล้วลบรายการออกจากบิล ใช้ทั้งหน้าบิล หน้าใครหาร และหน้าแก้รายการ */
export function useRemoveItem() {
  const { update } = useOpenBill();
  return (item: BillItem, after?: () => void) =>
    confirmAction('ลบรายการนี้?', item.name || item.nameTh || 'ไม่มีชื่อ', 'ลบ', () => {
      update((b) => ({ ...b, items: b.items.filter((i) => i.id !== item.id) }));
      after?.();
    });
}
