/**
 * บิลในเครื่องกับบนเซิร์ฟเวอร์ให้ตรงกัน
 * - แก้บิล (updateBill) เห็นผลทันที แล้วส่งขึ้นเซิร์ฟเวอร์ทีหลังครึ่งวินาที ส่งทีละคำขอต่อบิล
 * - ส่ง base ไปด้วย เซิร์ฟเวอร์รวมกับที่เพื่อนแก้พร้อมกันได้ (shared/src/merge.ts)
 * - pull ดึงของล่าสุดมา ยกเว้นตอนที่ยังมีของเราค้างส่ง
 */
import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { API_CODE, CLOSED, refreshAutoCharges, type Bill } from '@bill/shared';
import { Alert } from '../alert';
import { ApiError, billsApi } from '../api';
import { removePhoto } from '../drafts';
import type { Persisted, Store } from './types';

export function useBillSync(state: Persisted, setState: Dispatch<SetStateAction<Persisted>>) {
  const [perms, setPerms] = useState<Store['perms']>({});
  const [syncError, setSyncError] = useState<Store['syncError']>({});
  const billsRef = useRef<Record<string, Bill>>({});
  billsRef.current = state.bills;
  /** Local edit counter per bill: a server reply only replaces the bill if nothing changed since it was sent. */
  const version = useRef<Record<string, number>>({});
  const dirtyRef = useRef<Record<string, true>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const basesRef = useRef<Record<string, Bill>>({});
  /** One request per bill at a time: two at once can arrive in the wrong order, and the older one would win. */
  const sending = useRef<Record<string, Promise<void> | undefined>>({});
  const again = useRef<Record<string, boolean>>({});

  const setBase = useCallback((id: string, base: Bill | null) => {
    if (!base && !basesRef.current[id]) return;
    const { [id]: _was, ...rest } = basesRef.current;
    const bases = base ? { ...rest, [id]: base } : rest;
    basesRef.current = bases;
    setState((s) => ({ ...s, bases }));
  }, []);

  /** Take a bill off this phone, with its drafts. */
  const dropLocal = useCallback((id: string) => {
    clearTimeout(timers.current[id]);
    delete timers.current[id];
    const { [id]: _bill, ...left } = billsRef.current;
    billsRef.current = left;
    setSyncError((e) => ({ ...e, [id]: undefined }));
    const { [id]: _d, ...dirty } = dirtyRef.current;
    dirtyRef.current = dirty;
    setBase(id, null);
    setState((s) => {
      const { [id]: _gone, ...rest } = s.bills;
      // its drafts go too
      const drafts = Object.fromEntries(Object.entries(s.drafts).filter(([, d]) => d.billId !== id));
      for (const d of Object.values(s.drafts)) if (d.billId === id) removePhoto(d.photo);
      return { ...s, bills: rest, drafts, dirty };
    });
  }, [setBase, setState]);

  /** The server says the bill was deleted (by its owner, maybe on another phone): remove our copy and say so. */
  const goneFromServer = useCallback(
    (id: string, err: unknown): boolean => {
      if (!(err instanceof ApiError && err.code === API_CODE.BILL_DELETED)) return false;
      const mine = billsRef.current[id];
      if (mine) {
        dropLocal(id);
        Alert.alert(mine.title || mine.restaurant || 'บิลไม่มีชื่อ', err.message);
      }
      return true;
    },
    [dropLocal],
  );

  const setDirty = useCallback((id: string, on: boolean) => {
    if (!!dirtyRef.current[id] === on) return;
    const { [id]: _was, ...rest } = dirtyRef.current;
    dirtyRef.current = on ? { ...rest, [id]: true } : rest;
    const dirty = dirtyRef.current;
    setState((s) => ({ ...s, dirty }));
  }, []);

  const sendOnce = useCallback(async (id: string) => {
    const local = billsRef.current[id];
    if (!local) return;
    const sent = version.current[id] ?? 0;
    try {
      const res = await billsApi.put(local, basesRef.current[id]);
      setPerms((p) => ({ ...p, [id]: res.permissions }));
      setSyncError((e) => ({ ...e, [id]: undefined }));
      if ((version.current[id] ?? 0) === sent) {
        setDirty(id, false);
        setBase(id, null);
        if (billsRef.current[id]) billsRef.current = { ...billsRef.current, [id]: res.bill };
        setState((s) => (s.bills[id] ? { ...s, bills: { ...s.bills, [id]: res.bill } } : s));
      } else setBase(id, local); // edited while sending: the next edits started from what was just sent
    } catch (err) {
      if (goneFromServer(id, err)) return;
      const msg = err instanceof Error ? err.message : String(err);
      setSyncError((e) => ({ ...e, [id]: msg }));
      if (err instanceof ApiError && err.status === 403) {
        // Not allowed: go back to the server's copy and its permissions.
        Alert.alert('ทำไม่ได้นะ', msg);
        const fresh = await billsApi.get(id).catch(() => null);
        if (fresh) {
          version.current[id] = (version.current[id] ?? 0) + 1;
          setDirty(id, false);
          setBase(id, null);
          setState((s) => ({ ...s, bills: { ...s.bills, [id]: fresh.bill } }));
          setPerms((p) => ({ ...p, [id]: fresh.permissions }));
        }
      }
    }
  }, [goneFromServer, setBase, setDirty, setState]);

  const syncNow = useCallback((id: string): Promise<void> => {
    const now = sending.current[id];
    if (now) {
      again.current[id] = true;
      return now;
    }
    const run = (async () => {
      do {
        again.current[id] = false;
        await sendOnce(id);
      } while (again.current[id]);
    })().finally(() => delete sending.current[id]);
    sending.current[id] = run;
    return run;
  }, [sendOnce]);

  /** Take the server's copy and permissions, unless this phone has edits to send first. */
  const pull = useCallback(
    async (id: string) => {
      if (timers.current[id]) return;
      // an edit that didn't get through (no signal): try again instead of waiting for the next edit
      if (dirtyRef.current[id]) return syncNow(id);
      const seen = version.current[id] ?? 0;
      try {
        const fresh = await billsApi.get(id);
        if ((version.current[id] ?? 0) !== seen) return;
        if (billsRef.current[id]) billsRef.current = { ...billsRef.current, [id]: fresh.bill };
        setState((s) => (s.bills[id] ? { ...s, bills: { ...s.bills, [id]: fresh.bill } } : s));
        setPerms((p) => ({ ...p, [id]: fresh.permissions }));
        setSyncError((e) => ({ ...e, [id]: undefined }));
      } catch (err) {
        if (goneFromServer(id, err)) return;
        // the server never had it: send ours
        if (err instanceof ApiError && err.code === API_CODE.NOT_FOUND) return syncNow(id);
        setSyncError((e) => ({ ...e, [id]: err instanceof Error ? err.message : String(err) }));
      }
    },
    [goneFromServer, setState, syncNow],
  );

  const scheduleSync = useCallback(
    (id: string, delay = 500) => {
      clearTimeout(timers.current[id]);
      timers.current[id] = setTimeout(() => {
        delete timers.current[id];
        void syncNow(id);
      }, delay);
    },
    [syncNow],
  );

  const updateBill = useCallback((id: string, fn: (b: Bill) => Bill) => {
    // before setState: its updater already writes billsRef, and closing the bill is itself an update that must be sent
    if (billsRef.current[id]?.closedAt) return Alert.alert('ทำไม่ได้นะ', CLOSED);
    if (!dirtyRef.current[id] && billsRef.current[id]) setBase(id, billsRef.current[id]);
    setState((s) => {
      const cur = s.bills[id];
      if (!cur || cur.closedAt) return s;
      // ค่าบริการ / VAT ที่ใส่เป็น % คิดใหม่ตามค่าอาหาร (charges.ts)
      const next = { ...refreshAutoCharges(fn(cur)), updatedAt: new Date().toISOString() };
      billsRef.current = { ...billsRef.current, [id]: next };
      return { ...s, bills: { ...s.bills, [id]: next } };
    });
    version.current[id] = (version.current[id] ?? 0) + 1;
    setDirty(id, true);
    scheduleSync(id);
  }, [scheduleSync, setBase, setDirty, setState]);

  return { perms, setPerms, syncError, setSyncError, billsRef, version, dirtyRef, timers, basesRef, dropLocal, setDirty, syncNow, pull, scheduleSync, updateBill };
}
