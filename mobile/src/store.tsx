import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { Alert } from './alert';
import { API_CODE, CLOSED, emptyBill, refreshAutoCharges, formatDateTime, lockPermissions, ME_NAME, newPerson, normalizePromptPayId, type Bill, type BillPermissions, type DeniedAction } from '@bill/shared';
import { ApiError, authApi, billsApi, roomsApi, type Account, type PayChannelData, type SignedIn } from './api';
import { removePhoto, type ScanDraft } from './drafts';

const KEY = 'khotan:v1';

interface Persisted {
  bills: Record<string, Bill>;
  /** ยอดโดเนทสะสมให้นังหนู (บาท) — ใช้คำนวณระดับความรวย */
  wealth: number;
  /** เวลาที่น้องขอโดเนทครั้งล่าสุด (ms) */
  lastBeg: number;
  /** เวลาที่โดเนทครั้งล่าสุด (ms) โดเนทแล้วน้องจะไม่ขออีก 30 วัน */
  lastDonate: number;
  /** normal = คุยได้, quiet = ไม่พูดเองและไม่ขอโดเนท (แตะแล้วค่อยพูด), hidden = ซ่อนน้อง */
  companion: CompanionMode;
  /** ท่ากวนที่โผล่ไปแล้ววันไหน (key -> toDateString) แต่ละท่าวันละครั้ง */
  cheeky: Record<string, string>;
  /** ชื่อเล่นที่เพื่อนเห็นตอนขอเข้าบิล ('' = ยังไม่ได้ตั้ง) */
  myName: string;
  /** บัญชีที่เข้าระบบไว้ (null = ใช้แบบผูกกับเครื่อง) */
  account: Account | null;
  /** แก๊งเพื่อนที่ตั้งชื่อเก็บไว้ ใส่ทั้งแก๊งเข้าบิลได้ทีเดียว */
  gangs: Gang[];
  /** ใบเสร็จที่ถ่ายเก็บไว้ก่อน ยังไม่ได้เอาเข้าบิล */
  drafts: Record<string, ScanDraft>;
  /** พร้อมเพย์ของเราไว้รับเงินจากเพื่อน (เบอร์ / เลขบัตร) ใส่ใน QR ตอนส่งยอดเข้าไลน์ */
  payout: string;
  /** รูป QR จากแอปธนาคารที่เราเซฟไว้ ใช้แทน QR ที่แอปสร้าง (file://) */
  payQr: string | null;
  /** ข้อความใน QR ธนาคารที่อ่านได้จากรูป (null = อ่านไม่ได้ ส่งรูปเดิม) */
  payQrData: string | null;
  /** ถามช่องทางรับเงินตอนเริ่มใช้แล้ว (ใส่หรือกดข้าม) */
  payAsked: boolean;
  /** วันที่กด "ไว้ก่อน" บนการ์ดเตือนหน้าแรก (toDateString) วันนั้นไม่เตือนอีก */
  payCardSnooze: string;
  /** ช่องทางที่เลือกใช้รับเงิน (null = ยังไม่เคยเลือก: มีรูป QR ใช้รูป ไม่มีใช้พร้อมเพย์) ใช้ผ่าน usePayChannel */
  payVia: PayVia | null;
  /** เคยเห็นหน้าแนะนำครั้งแรกแล้ว */
  onboarded: boolean;
  /** ดูวิธีใช้ (tutorial) จบหรือกดข้ามแล้ว */
  tutorialSeen: boolean;
  /** สวิตช์นังหนูในแท็บฉัน (V7MeMascot) show/talk เก็บไว้ที่นี่ แล้วสรุปเป็น companion ให้ส่วนอื่นของแอปใช้ */
  mascot: MascotSettings;
  /** บิลที่ขึ้นแผ่นให้ดาว/ทิปตอนจบไปแล้ว (bill id -> ดาว, 0 = กดไว้คราวหน้าจนปิดไป) ขึ้นครั้งเดียวต่อบิล */
  rated: Record<string, number>;
  /** วันที่นังหนูถามว่าให้ทวงไหมครั้งล่าสุด (toDateString) ถามวันละครั้ง */
  nagAsked: string;
  /** กลุ่มที่ถามเรื่องแก๊งไปแล้ว (key จาก gangAsk.ts) ไม่ถามซ้ำ */
  gangAsked: string[];
  /** bills with edits the server hasn't got yet. The others are read from the server on start, never sent back */
  dirty: Record<string, true>;
  /** the server's copy each dirty bill was edited from (mergeBill keeps what others changed meanwhile) */
  bases: Record<string, Bill>;
}

export interface MascotSettings {
  /** โชว์นังหนูในแอป */
  show: boolean;
  /** ให้นังหนูพูดเอง */
  talk: boolean;
  /** ท่ากวน ๆ วันละครั้ง */
  cheeky: boolean;
  /** แผ่นให้ดาวและทิปตอนจบบิล */
  tip: boolean;
  /** ข้อความทวงใช้คำของนังหนู */
  nag: boolean;
}
export type MascotKey = keyof MascotSettings;
const MASCOT_ON: MascotSettings = { show: true, talk: true, cheeky: true, tip: true, nag: true };

/** โหมดเดิม (ปกติ / เงียบ / ซ่อน) จากสวิตช์ */
function modeOf(m: MascotSettings): CompanionMode {
  return !m.show ? 'hidden' : m.talk ? 'normal' : 'quiet';
}

export type CompanionMode = 'normal' | 'quiet' | 'hidden';

export type PayVia = 'promptpay' | 'qr';

export interface Gang {
  id: string;
  name: string;
  members: string[];
}

const initial: Persisted = { bases: {}, bills: {}, wealth: 0, lastBeg: 0, lastDonate: 0, companion: 'normal', drafts: {}, payout: '', payQr: null, payQrData: null, onboarded: false, tutorialSeen: false, cheeky: {}, myName: '', account: null, gangs: [], mascot: MASCOT_ON, rated: {}, nagAsked: '', gangAsked: [], payVia: null, dirty: {}, payAsked: false, payCardSnooze: '' };

interface Store extends Persisted {
  ready: boolean;
  /** Permissions sent by the server for each bill. Never computed on the phone — missing = not allowed yet. */
  perms: Record<string, BillPermissions | undefined>;
  /** Last sync problem per bill (offline, forbidden…) */
  syncError: Record<string, string | undefined>;
  syncBill: (id: string) => void;
  createBill: () => Bill;
  updateBill: (id: string, fn: (b: Bill) => Bill) => void;
  /** Asks the server; removes the bill only when the server allows it. */
  deleteBill: (id: string) => Promise<boolean>;
  addWealth: (amount: number) => void;
  setCompanion: (mode: CompanionMode) => void;
  /** เปิด/ปิดสวิตช์นังหนูหนึ่งตัว */
  setMascot: (key: MascotKey, on: boolean) => void;
  /** แผ่นจบบิลขึ้นแล้ว: stars 1-5 หรือ 0 = ข้าม */
  markRated: (billId: string, stars: number) => void;
  /** ตอบนังหนูแล้วว่าจะให้ทวงไหม วันนี้ไม่ถามอีก */
  markNagAsked: () => void;
  setPayout: (id: string) => void;
  setPayQr: (uri: string | null, data?: string | null) => void;
  setPayVia: (via: PayVia) => void;
  setPayAsked: () => void;
  snoozePayCard: () => void;
  saveDraft: (d: ScanDraft) => void;
  removeDraft: (id: string) => void;
  /** น้องพูดครั้งเดียวที่หน้าแรก (เช่น ขอบคุณหลังโดเนท) ไม่เก็บลงเครื่อง */
  flash: string | null;
  /** ท่าตอนพูดข้อความนั้น: 'levelup' = ใส่ชุดใหม่ให้เห็น (ไม่ใส่ = ดีใจ) */
  flashMood: 'levelup' | 'cheer';
  setFlash: (say: string | null, mood?: 'levelup' | 'cheer') => void;
  /** ท่ากวนนี้โผล่ได้ไหม: โหมดคุยได้ปกติ และวันนี้ยังไม่โผล่ */
  cheekyOk: (key: string) => boolean;
  markCheeky: (key: string) => void;
  setMyName: (name: string) => void;
  /** add or replace a gang (same id = replace) */
  saveGang: (gang: Gang) => void;
  removeGang: (id: string) => void;
  markGangAsked: (key: string) => void;
  /** a bill someone shared with us (after the owner approved) */
  adoptBill: (bill: Bill, permissions: BillPermissions) => void;
  /** take the server's copy of a shared bill, unless we have edits not sent yet */
  refreshBill: (id: string) => Promise<void>;
  setOnboarded: () => void;
  setTutorialSeen: () => void;
  /** send edits still waiting, so the server has them before the device's bills move to an account */
  flushSync: () => Promise<void>;
  /** after authApi said yes: remember the account and bring its bills onto this phone */
  signedIn: (r: SignedIn) => Promise<void>;
  /** bills with edits the server hasn't got yet (signing out would lose them) */
  unsynced: () => number;
  /** forget the account and its bills on this phone; they stay in the account */
  signOut: () => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(initial);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  const [perms, setPerms] = useState<Store['perms']>({});
  const [syncError, setSyncError] = useState<Store['syncError']>({});
  const [flash, setFlashText] = useState<string | null>(null);
  const [flashMood, setFlashMood] = useState<'levelup' | 'cheer'>('cheer');
  const setFlash = useCallback((say: string | null, mood: 'levelup' | 'cheer' = 'cheer') => {
    setFlashText(say);
    setFlashMood(mood);
  }, []);
  const billsRef = useRef<Record<string, Bill>>({});
  billsRef.current = state.bills;
  const myNameRef = useRef('');
  myNameRef.current = state.myName;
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
  }, [setBase]);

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
  }, [goneFromServer, setBase, setDirty]);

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
    [goneFromServer, syncNow],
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
  }, [scheduleSync, setBase, setDirty]);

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

/** ช่องทางรับเงินที่ใช้จริงตอนนี้: ตามที่เลือกไว้ ถ้าช่องที่เลือกยังไม่ได้ใส่ข้อมูล ใช้อีกช่องที่มี */
/** what goes to the server: PromptPay, or the bank QR's text; null when neither can be used by friends */
function serverChannel(s: Pick<Persisted, 'payout' | 'payQr' | 'payQrData' | 'payVia'>): PayChannelData | null {
  const promptpay = normalizePromptPayId(s.payout);
  const qrData = s.payQr && s.payQrData ? s.payQrData : null;
  if (qrData && (s.payVia !== 'promptpay' || !promptpay)) return { via: 'qr', promptpay, qrData };
  return promptpay ? { via: 'promptpay', promptpay, qrData } : null;
}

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
