import { useLocalSearchParams } from 'expo-router';
import { computeSplit, type Bill, type SplitResult } from '@bill/shared';
import { useBill } from '../store';

const splits = new WeakMap<Bill, SplitResult>();

/** ผลหารของบิล จำไว้ต่อบิลหนึ่งฉบับ หลาย component เรียกพร้อมกันก็คิดครั้งเดียว */
export function splitOf(bill: Bill): SplitResult {
  const known = splits.get(bill);
  if (known) return known;
  const split = computeSplit(bill);
  splits.set(bill, split);
  return split;
}

/**
 * บิลของหน้าที่เปิดอยู่ (จาก /bill/[id]) component ย่อยในหน้าบิลเรียกเองได้เลย ไม่ต้องรับ bill, perms, update ต่อกันมา
 * ใช้ได้เฉพาะข้างในหน้าที่เช็กแล้วว่ามีบิล (หน้าแม่คืน MissingBill หรือ null ไปก่อนถ้าไม่มี)
 */
export function useOpenBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, ...rest } = useBill(id);
  if (!bill) throw new Error('useOpenBill: no bill, the page must check first');
  const name = (personId: string) => bill.people.find((p) => p.id === personId)?.name ?? '';
  return { ...rest, bill, split: splitOf(bill), closed: !!bill.closedAt, name };
}
