/** ของที่แอปจำไว้ในเครื่อง (Persisted) และคำสั่งที่หน้าต่าง ๆ เรียกใช้ได้ (Store) */
import type { Bill, BillPermissions } from '@bill/shared';
import type { Account, SignedIn } from '../api';
import type { ScanDraft } from '../drafts';

export interface Persisted {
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
export const MASCOT_ON: MascotSettings = { show: true, talk: true, cheeky: true, tip: true, nag: true };

/** โหมดเดิม (ปกติ / เงียบ / ซ่อน) จากสวิตช์ */
export function modeOf(m: MascotSettings): CompanionMode {
  return !m.show ? 'hidden' : m.talk ? 'normal' : 'quiet';
}

export type CompanionMode = 'normal' | 'quiet' | 'hidden';

export type PayVia = 'promptpay' | 'qr';

export interface Gang {
  id: string;
  name: string;
  members: string[];
}

export const initial: Persisted = { bases: {}, bills: {}, wealth: 0, lastBeg: 0, lastDonate: 0, companion: 'normal', drafts: {}, payout: '', payQr: null, payQrData: null, onboarded: false, tutorialSeen: false, cheeky: {}, myName: '', account: null, gangs: [], mascot: MASCOT_ON, rated: {}, nagAsked: '', gangAsked: [], payVia: null, dirty: {}, payAsked: false, payCardSnooze: '' };

export interface Store extends Persisted {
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
