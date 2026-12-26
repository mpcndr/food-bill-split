import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { emptyBill, formatDateTime, ME_NAME, newPerson, normalizePromptPayId, type Bill } from '@bill/shared';
import { Alert } from '../alert';
import { ApiError, authApi, billsApi, roomsApi, type PayChannelData, type SignedIn } from '../api';
import { removePhoto } from '../drafts';
import { initial, MASCOT_ON, modeOf, type Persisted, type Store } from './types';
import { useBillSync } from './useBillSync';

const KEY = 'khotan:v1';

/** what goes to the server: PromptPay, or the bank QR's text; null when neither can be used by friends */
function serverChannel(s: Pick<Persisted, 'payout' | 'payQr' | 'payQrData' | 'payVia'>): PayChannelData | null {
  const promptpay = normalizePromptPayId(s.payout);
  const qrData = s.payQr && s.payQrData ? s.payQrData : null;
  if (qrData && (s.payVia !== 'promptpay' || !promptpay)) return { via: 'qr', promptpay, qrData };
  return promptpay ? { via: 'promptpay', promptpay, qrData } : null;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(initial);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  const { perms, setPerms, syncError, setSyncError, billsRef, version, dirtyRef, timers, basesRef, dropLocal, setDirty, syncNow, pull, scheduleSync, updateBill } = useBillSync(state, setState);
  const [flash, setFlashText] = useState<string | null>(null);
  const [flashMood, setFlashMood] = useState<'levelup' | 'cheer'>('cheer');
  const setFlash = useCallback((say: string | null, mood: 'levelup' | 'cheer' = 'cheer') => {
    setFlashText(say);
    setFlashMood(mood);
  }, []);
  const myNameRef = useRef('');
  myNameRef.current = state.myName;
  // ช่องทางรับเงินของเราขึ้นเซิร์ฟเวอร์ ให้คนในบิลเดียวกันเลือกเราเป็นคนออกเงินได้ และส่ง QR ของเราได้จากเครื่องเขา
  // รูป QR ที่อ่านไม่ออกส่งขึ้นไปไม่ได้ (อยู่ในเครื่องนี้เท่านั้น)
  const sentChannel = useRef<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    const channel = serverChannel(state);
    // เว็บที่เบราว์เซอร์ล้างข้อมูลไปแล้ว: ในเครื่องว่างไม่ได้แปลว่าเจ้าของลบ อย่าไปลบที่เซิร์ฟเวอร์
    if (Platform.OS === 'web' && !channel && sentChannel.current === null) return;
    const key = JSON.stringify([state.account?.provider ?? null, channel]);
    if (key === sentChannel.current) return;
    const t = setTimeout(() => {
      roomsApi
        .setPayChannel(channel)
        .then(() => (sentChannel.current = key))
        .catch(() => undefined);
    }, 800);
    return () => clearTimeout(t);
  }, [ready, state]);

  // After loading, ask the server for every bill's permissions.
  useEffect(() => {
    if (!ready) return;
    Object.keys(billsRef.current).forEach((id, i) => (dirtyRef.current[id] ? scheduleSync(id, 50 * i) : setTimeout(() => void pull(id), 50 * i)));
  }, [ready, scheduleSync, pull]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<Persisted>;
        // before the switches: take show/talk from the old mode
        const mascot = saved.mascot ?? { ...MASCOT_ON, show: saved.companion !== 'hidden', talk: saved.companion !== 'quiet' };
        // before `dirty` was kept: send everything once, like every start used to
        dirtyRef.current = saved.dirty ?? Object.fromEntries(Object.keys(saved.bills ?? {}).map((id) => [id, true as const]));
        basesRef.current = saved.bases ?? {};
        setState({ ...initial, ...saved, dirty: dirtyRef.current, bases: basesRef.current, mascot: { ...MASCOT_ON, ...mascot }, companion: modeOf({ ...MASCOT_ON, ...mascot }) });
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
    // เราอยู่ในบิลของเราเสมอ ไม่ต้องเพิ่มชื่อตัวเอง ยังไม่ได้ตั้งชื่อเล่นใช้ "ฉัน" ไปก่อน
    const mine = newPerson(myNameRef.current.trim() || ME_NAME);
    const b: Bill = { ...emptyBill(), people: [mine], payerId: mine.id, title: '', date: formatDateTime(new Date()) };
    setState((s) => ({ ...s, bills: { ...s.bills, [b.id]: b } }));
    billsRef.current = { ...billsRef.current, [b.id]: b };
    setDirty(b.id, true);
    scheduleSync(b.id, 0);
    return b;
  }, [scheduleSync, setDirty]);

  // คนสร้างบิลอยู่ในบิลของตัวเองเสมอ และชื่อเราผูกกับบัญชีเราเอง ไม่ต้องเพิ่มหรือกด "นี่คือฉัน"
  useEffect(() => {
    const me = state.myName.trim() || ME_NAME;
    for (const [id, p] of Object.entries(perms)) {
      const b = billsRef.current[id];
      if (!b || !p || b.closedAt) continue;
      const mine = b.people.find((x) => x.userId === p.userId);
      if (mine) {
        // ตั้งชื่อเล่นแล้ว: เปลี่ยนจาก "ฉัน" เป็นชื่อนั้น
        if (mine.name === ME_NAME && me !== ME_NAME && p.people[mine.id]?.edit) {
          updateBill(id, (x) => ({ ...x, people: x.people.map((y) => (y.id === mine.id ? { ...y, name: me } : y)) }));
        }
        continue;
      }
      const same = b.people.filter((x) => x.name.trim() === me);
      if (same.length === 1 && !same[0].userId && (me !== ME_NAME || p.role === 'owner') && p.people[same[0].id]?.claim) {
        updateBill(id, (x) => ({ ...x, people: x.people.map((y) => (y.id === same[0].id ? { ...y, userId: p.userId } : y)) }));
      } else if (!same.length && p.role === 'owner' && !b.items.length) {
        // บิลเก่าที่ยังไม่มีชื่อเรา เติมเฉพาะตอนยังไม่มีรายการ ยอดของบิลที่หารไปแล้วจะได้ไม่เปลี่ยน
        const person = newPerson(me);
        updateBill(id, (x) => ({ ...x, people: [person, ...x.people], payerId: x.payerId ?? person.id }));
      }
    }
  }, [perms, state.myName, updateBill]);

  const deleteBill = useCallback(async (id: string) => {
    try {
      await billsApi.remove(id);
    } catch (err) {
      // 404 = the server never had it (made offline) → only this phone has it.
      if (!(err instanceof ApiError && err.status === 404)) {
        Alert.alert('ลบไม่ได้', err instanceof Error ? err.message : String(err));
        return false;
      }
    }
    dropLocal(id);
    return true;
  }, [dropLocal]);

  const flushSync = useCallback(async () => {
    const waiting = Object.keys(timers.current);
    for (const id of waiting) clearTimeout(timers.current[id]), delete timers.current[id];
    await Promise.all(waiting.map((id) => syncNow(id)));
  }, [syncNow]);

  const signedIn = useCallback(
    async (r: SignedIn) => {
      setState((s) => ({ ...s, account: r.account, myName: r.name ?? s.myName }));
      // Bills this account has on the server (from other phones) come down; ours get fresh permissions.
      const list = await billsApi.list().catch(() => []);
      for (const { id } of list) {
        if (billsRef.current[id]) continue;
        const got = await billsApi.get(id).catch(() => null);
        if (!got || !got.permissions.role || got.permissions.role === 'pending') continue;
        version.current[id] = (version.current[id] ?? 0) + 1;
        billsRef.current = { ...billsRef.current, [id]: got.bill };
        setState((s) => ({ ...s, bills: { ...s.bills, [id]: got.bill } }));
        setPerms((p) => ({ ...p, [id]: got.permissions }));
      }
      Object.keys(billsRef.current).forEach((id, i) => (dirtyRef.current[id] ? scheduleSync(id, 50 * i) : setTimeout(() => void pull(id), 50 * i)));
    },
    [scheduleSync, pull],
  );

  // เว็บ: Safari ล้างข้อมูลของเว็บที่ไม่ได้เปิดเกิน 7 วัน เซิร์ฟเวอร์ยังจำเราได้จากคุกกี้ ดึงชื่อกับบิลกลับมาให้
  const restored = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || !ready || restored.current) return;
    restored.current = true;
    if (Object.keys(billsRef.current).length) return;
    void roomsApi
      .me()
      .then((me) => (me.name ? signedIn({ userId: me.userId, name: me.name, account: me.account }) : undefined))
      .catch(() => undefined);
  }, [ready, signedIn]);

  const signOut = useCallback(async () => {
    for (const id of Object.keys(timers.current)) clearTimeout(timers.current[id]);
    timers.current = {};
    await authApi.signOut();
    setPerms({});
    setSyncError({});
    billsRef.current = {};
    dirtyRef.current = {};
    basesRef.current = {};
    setState((s) => {
      for (const d of Object.values(s.drafts)) removePhoto(d.photo);
      return { ...s, bills: {}, dirty: {}, bases: {}, drafts: {}, account: null, myName: '' };
    });
  }, []);

  const value = useMemo<Store>(
    () => ({
      ...state,
      ready,
      perms,
      syncError,
      syncBill: (id) => void syncNow(id),
      createBill,
      updateBill,
      deleteBill,
      addWealth: (amount) => setState((s) => ({ ...s, wealth: s.wealth + amount, lastDonate: Date.now() })),
      setCompanion: (companion) =>
        setState((s) => {
          const mascot = { ...s.mascot, show: companion !== 'hidden', talk: companion === 'hidden' ? s.mascot.talk : companion === 'normal' };
          return { ...s, mascot, companion: modeOf(mascot) };
        }),
      setMascot: (key, on) =>
        setState((s) => {
          const mascot = { ...s.mascot, [key]: on };
          return { ...s, mascot, companion: modeOf(mascot) };
        }),
      markRated: (billId, stars) => setState((s) => ({ ...s, rated: { ...s.rated, [billId]: stars } })),
      markNagAsked: () => setState((s) => ({ ...s, nagAsked: new Date().toDateString() })),
      setPayout: (payout) => setState((s) => ({ ...s, payout })),
      setPayQr: (payQr, data = null) =>
        setState((s) => {
          if (s.payQr && s.payQr !== payQr) removePhoto(s.payQr);
          return { ...s, payQr, payQrData: payQr ? data : null };
        }),
      setPayVia: (payVia) => setState((s) => ({ ...s, payVia })),
      setPayAsked: () => setState((s) => ({ ...s, payAsked: true })),
      snoozePayCard: () => setState((s) => ({ ...s, payCardSnooze: new Date().toDateString() })),
      saveDraft: (d) => setState((s) => ({ ...s, drafts: { ...s.drafts, [d.id]: d } })),
      removeDraft: (id) =>
        setState((s) => {
          const d = s.drafts[id];
          if (!d) return s;
          removePhoto(d.photo);
          const { [id]: _gone, ...drafts } = s.drafts;
          return { ...s, drafts };
        }),
      flash,
      flashMood,
      setFlash,
      cheekyOk: (key) => state.companion === 'normal' && state.mascot.cheeky && state.cheeky?.[key] !== new Date().toDateString(),
      setMyName: (myName) => setState((s) => ({ ...s, myName })),
      saveGang: (gang) => setState((s) => ({ ...s, gangs: [...(s.gangs ?? []).filter((g) => g.id !== gang.id), gang] })),
      markGangAsked: (key) => setState((s) => ({ ...s, gangAsked: [...s.gangAsked.filter((k) => k !== key), key].slice(-100) })),
      removeGang: (id) => setState((s) => ({ ...s, gangs: (s.gangs ?? []).filter((g) => g.id !== id) })),
      adoptBill: (bill, permissions) => {
        version.current[bill.id] = (version.current[bill.id] ?? 0) + 1;
        setState((s) => ({ ...s, bills: { ...s.bills, [bill.id]: bill } }));
        setPerms((p) => ({ ...p, [bill.id]: permissions }));
      },
      refreshBill: pull,
      markCheeky: (key) => setState((s) => ({ ...s, cheeky: { ...s.cheeky, [key]: new Date().toDateString() } })),
      setOnboarded: () => setState((s) => ({ ...s, onboarded: true })),
      setTutorialSeen: () => setState((s) => ({ ...s, tutorialSeen: true })),
      flushSync,
      signedIn,
      unsynced: () => Object.keys(dirtyRef.current).length,
      signOut,
    }),
    [state, ready, perms, syncError, flash, flashMood, setFlash, syncNow, createBill, updateBill, deleteBill, flushSync, signedIn, signOut, pull],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside <StoreProvider>');
  return s;
}
