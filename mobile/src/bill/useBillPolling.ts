import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { roomsApi } from '../api';
import { useBill, useStore } from '../store';

/** ระหว่างเปิดหน้าบิลที่มีเพื่อนอยู่ด้วย ดึงของล่าสุดทุก 10 วินาที คืนจำนวนเพื่อนที่รอเจ้าของอนุมัติ */
export function useBillPolling(id: string): number {
  const { bill, perms } = useBill(id);
  const { refreshBill } = useStore();
  const [waiting, setWaiting] = useState(0);
  const shared = !!bill && Object.keys(bill.members ?? {}).length > 0;
  const owner = !!perms?.bill.manageMembers;
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      const check = () => {
        if (AppState.currentState !== 'active') return;
        // เพื่อนเข้าบิลเองจากลิงก์ หรือเลือกว่าหารอะไร ให้เห็นโดยไม่ต้องออกแล้วเข้าใหม่
        if (shared) void refreshBill(id);
        if (!owner) return;
        roomsApi
          .members(id)
          .then((m) => {
            setWaiting(m.filter((x) => x.role === 'pending').length);
            if (!shared && m.length > 1) void refreshBill(id);
          })
          .catch(() => undefined);
      };
      check();
      if (!shared && !owner) return;
      const t = setInterval(check, 10000);
      return () => clearInterval(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, shared, owner]),
  );
  return waiting;
}
