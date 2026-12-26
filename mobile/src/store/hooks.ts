import { useCallback } from 'react';
import { lockPermissions, normalizePromptPayId, type Bill, type BillPermissions, type DeniedAction } from '@bill/shared';
import { Alert } from '../alert';
import { useStore } from './StoreProvider';
import type { PayVia } from './types';

/** ช่องทางรับเงินที่ใช้จริงตอนนี้: ตามที่เลือกไว้ ถ้าช่องที่เลือกยังไม่ได้ใส่ข้อมูล ใช้อีกช่องที่มี */
export function usePayChannel(): { kind: PayVia | null; promptpay: string | null; qrImage: string | null; qrData: string | null } {
  const { payout, payQr, payQrData, payVia } = useStore();
  const promptpay = normalizePromptPayId(payout);
  const kind: PayVia | null = payQr && (payVia !== 'promptpay' || !promptpay) ? 'qr' : promptpay ? 'promptpay' : null;
  return { kind, promptpay: kind === 'promptpay' ? promptpay : null, qrImage: kind === 'qr' ? payQr : null, qrData: kind === 'qr' ? payQrData : null };
}

/** The bill with this id and an updater bound to it. */
export function useBill(id: string | undefined) {
  const store = useStore();
  const bill = id ? store.bills[id] : undefined;
  const update = useCallback((fn: (b: Bill) => Bill) => id && store.updateBill(id, fn), [id, store]);
  const given = id ? store.perms[id] : undefined;
  // ปิดบิลแล้วล็อกทันที ไม่ต้องรอเซิร์ฟเวอร์ตอบ
  const perms = given && bill?.closedAt ? lockPermissions(given) : given;
  return { bill, update, perms, syncError: id ? store.syncError[id] : undefined };
}

export function sortedBills(bills: Record<string, Bill>): Bill[] {
  return Object.values(bills).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Shown when the server has not (yet) granted an action. The words come from the server (DENIED in shared/src/permissions.ts). */
export function notAllowed(perms: BillPermissions | undefined, what: DeniedAction) {
  Alert.alert('ทำไม่ได้นะ', perms ? (perms.denied?.[what] ?? 'คุณไม่มีสิทธิ์ทำสิ่งนี้') : 'ยังเชื่อมต่อเซิร์ฟเวอร์ไม่ได้ สิทธิ์มาจากเซิร์ฟเวอร์เท่านั้น ลองใหม่อีกครั้ง');
}
