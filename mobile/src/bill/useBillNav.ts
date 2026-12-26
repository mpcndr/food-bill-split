import { router, useLocalSearchParams } from 'expo-router';
import { useStore } from '../store';

export type BillPage = 'people' | 'item' | 'share' | 'summary' | 'done' | 'scan' | 'invite' | 'details' | 'charges' | 'delete' | 'receipt';

/** ไปหน้าอื่นของบิลเดียวกัน */
export function useBillNav() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { myName } = useStore();
  const go = (page: BillPage, params: Record<string, string> = {}) => router.push({ pathname: `/bill/[id]/${page}`, params: { id, ...params } });
  /** ชวนเพื่อนต้องมีชื่อเราก่อน ยังไม่ตั้งไปตั้งแล้วค่อยกลับมา */
  const invite = () => (myName ? go('invite') : router.push({ pathname: '/profile', params: { then: `/bill/${id}/invite` } }));
  return { go, invite };
}
