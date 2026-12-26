import { progressOf } from '../collect';
import { useStore } from '../store';
import { useOpenBill } from './useOpenBill';

/** บิลถึงขั้นไหนแล้ว และเราปิดจ็อบได้หรือยัง */
export function useBillProgress() {
  const { bill, perms, closed } = useOpenBill();
  const { myName } = useStore();
  const progress = progressOf(bill, perms, myName);
  return { progress, canClose: progress.stage === 'done' && !closed && !!perms?.bill.collector };
}
