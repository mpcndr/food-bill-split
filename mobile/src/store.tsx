import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyBill, type Bill } from '@bill/shared';

const KEY = 'khotan:v1';

interface Persisted {
  bills: Record<string, Bill>;
  /** ยอดโดเนทสะสมให้น้องขอทาน (บาท) — ใช้คำนวณระดับความรวย */
  wealth: number;
  /** เวลาที่น้องขอโดเนทครั้งล่าสุด (ms) */
  lastBeg: number;
  /** เคยเห็นหน้าแนะนำครั้งแรกแล้ว */
  onboarded: boolean;
}

const initial: Persisted = { bills: {}, wealth: 0, lastBeg: 0, onboarded: false };

interface Store extends Persisted {
  ready: boolean;
  createBill: () => Bill;
  updateBill: (id: string, fn: (b: Bill) => Bill) => void;
  deleteBill: (id: string) => void;
  addWealth: (amount: number) => void;
  markBeg: () => void;
  setOnboarded: () => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(initial);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) setState({ ...initial, ...(JSON.parse(raw) as Partial<Persisted>) });
      })
      .catch(() => undefined)
      .finally(() => {
        loaded.current = true;
        setReady(true);
      });
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
  }, [state]);

  const createBill = useCallback(() => {
    const b: Bill = { ...emptyBill(), people: [], title: '' };
    setState((s) => ({ ...s, bills: { ...s.bills, [b.id]: b } }));
    return b;
  }, []);

  const updateBill = useCallback((id: string, fn: (b: Bill) => Bill) => {
    setState((s) => {
      const cur = s.bills[id];
      if (!cur) return s;
      return { ...s, bills: { ...s.bills, [id]: { ...fn(cur), updatedAt: new Date().toISOString() } } };
    });
  }, []);

  const deleteBill = useCallback((id: string) => {
    setState((s) => {
      const { [id]: _gone, ...rest } = s.bills;
      return { ...s, bills: rest };
    });
  }, []);

  const value = useMemo<Store>(
    () => ({
      ...state,
      ready,
      createBill,
      updateBill,
      deleteBill,
      addWealth: (amount) => setState((s) => ({ ...s, wealth: s.wealth + amount })),
      markBeg: () => setState((s) => ({ ...s, lastBeg: Date.now() })),
      setOnboarded: () => setState((s) => ({ ...s, onboarded: true })),
    }),
    [state, ready, createBill, updateBill, deleteBill],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside <StoreProvider>');
  return s;
}

/** The bill with this id and an updater bound to it. */
export function useBill(id: string | undefined) {
  const store = useStore();
  const bill = id ? store.bills[id] : undefined;
  const update = useCallback((fn: (b: Bill) => Bill) => id && store.updateBill(id, fn), [id, store]);
  return { bill, update };
}

export function sortedBills(bills: Record<string, Bill>): Bill[] {
  return Object.values(bills).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
