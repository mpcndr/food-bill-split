import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { APP_VERSION, API_CODE, type ApiCode, type ApiResponse, type Bill, type BillPermissions, type ConfirmedItem, type ParsedReceipt } from '@bill/shared';

/** ngrok-free shows a warning page instead of the API unless asked not to. Harmless elsewhere. */
const TUNNEL = { 'ngrok-skip-browser-warning': '1' };

/** On the web the server hands out this page itself: '' = same address (scripts/build-web.mjs). */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

/**
 * ส่งรูปใบเสร็จให้เซิร์ฟเวอร์อ่านด้วย OCR (server/src/ocr.ts)
 * ส่งเป็น base64 JSON เพราะ fetch ของ Expo ไม่รองรับ FormData แบบ { uri, name, type } ของ React Native
 */
export async function ocrReceipt(base64: string, mimeType = 'image/jpeg'): Promise<{ parsed: ParsedReceipt; scanId: string | null }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/ocr/base64`, {
      method: 'POST',
      headers: { ...TUNNEL, 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64, mimeType }),
    });
  } catch {
    throw offline();
  }
  const data = await unwrap<{ parsed: ParsedReceipt; ocr?: { scanId?: string | null } }>(res);
  return { parsed: data.parsed, scanId: data.ocr?.scanId ?? null };
}

/** After the person checked a scan: teach the server the corrected names and prices. Best effort. */
export function ocrFeedback(scanId: string | null, items: ConfirmedItem[]): Promise<unknown> {
  return call('/api/ocr/feedback', { method: 'POST', body: JSON.stringify({ scanId, items }) }).catch(() => undefined);
}

/** The server never answered, so this is the one message the app has to know by itself. */
function offline(): ApiError {
  console.warn(`ต่อเซิร์ฟเวอร์ไม่ได้: ${API_URL}`);
  return new ApiError('ต่อเซิร์ฟเวอร์ไม่ได้ เช็กเน็ตแล้วลองใหม่อีกครั้ง', 0);
}

/** Every reply is { code, message, data }: data when code is KT00000 (or KT00001), else an ApiError. */
async function unwrap<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!body || typeof body.code !== 'string') {
    // not our server's JSON (a tunnel or proxy page)
    console.warn(`${API_URL} ตอบ ${res.status} ที่ไม่ใช่ JSON`);
    throw new ApiError('เซิร์ฟเวอร์ยังไม่พร้อม รอสักครู่แล้วลองใหม่', res.status >= 500 ? res.status : 502);
  }
  if (body.code !== API_CODE.OK && body.code !== API_CODE.JOIN_PENDING) throw new ApiError(body.message, res.status, body.code, body.data);
  return body.data;
}

// ── Session + bills (the server decides every permission) ───────────

const TOKEN_KEY = 'khotan:session';
let tokenPromise: Promise<string> | null = null;

/** Signed session from the server: anonymous per device, or the account's after signing in (authApi). */
function session(): Promise<string> {
  if (!tokenPromise) {
    tokenPromise = (async () => {
      const saved = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
      if (saved) return saved;
      const res = await fetch(`${API_URL}/api/session`, { method: 'POST', headers: { ...TUNNEL, ...(Platform.OS === 'web' ? { 'X-Khotan-Web': '1' } : {}) } });
      const { token } = await unwrap<{ token: string }>(res);
      await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => undefined);
      return token;
    })();
    tokenPromise.catch(() => (tokenPromise = null));
  }
  return tokenPromise;
}

/** After sign-in: use the account's token from now on. */
async function adoptToken(token: string) {
  tokenPromise = Promise.resolve(token);
  await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => undefined);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** KT code from the server, e.g. KT40300 */
    public code?: ApiCode,
    public data?: unknown,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    const token = await session();
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...TUNNEL, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    if (e instanceof ApiError) throw e; // the session call got an answer: show what the server said
    throw offline();
  }
  if (res.status === 401) {
    tokenPromise = null;
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined);
  }
  return unwrap<T>(res);
}

export interface BillWithPerms {
  bill: Bill;
  permissions: BillPermissions;
}

export interface BillSummary {
  id: string;
  updatedAt: string;
}

export const billsApi = {
  list: () => call<BillSummary[]>('/api/bills'),
  get: (id: string) => call<BillWithPerms>(`/api/bills/${encodeURIComponent(id)}`),
  /** base = the server's copy these edits started from: the server then keeps what others changed meanwhile */
  put: (bill: Bill, base?: Bill) => call<BillWithPerms>(`/api/bills/${encodeURIComponent(bill.id)}`, { method: 'PUT', body: JSON.stringify({ ...bill, base }) }),
  remove: (id: string) => call<void>(`/api/bills/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export type Provider = 'line' | 'google' | 'apple';
export interface Account {
  provider: Provider;
  name: string | null;
  picture: string | null;
}
export interface Me {
  userId: string;
  name: string | null;
  account: Account | null;
}
export interface SignedIn {
  userId: string;
  name: string | null;
  account: Account | null;
}
/** ช่องทางรับเงินที่เก็บที่เซิร์ฟเวอร์ (server/src/payChannels.ts) คนในบิลเดียวกันเห็นของกันและกัน */
export interface PayChannelData {
  via: 'promptpay' | 'qr';
  promptpay: string | null;
  qrData: string | null;
}

export interface Member {
  userId: string;
  role: 'owner' | 'editor' | 'pending';
  name: string | null;
  me: boolean;
  /** null = ยังไม่ตั้ง จึงเป็นคนออกเงินไม่ได้ */
  payChannel?: PayChannelData | null;
}
export interface LinkInfo {
  billId: string;
  title: string;
  people: number;
  names: string[];
  /** already in this bill */
  member: boolean;
  /** the name this user gave before */
  name: string | null;
}
export type JoinResult = { status: 'pending'; billId: string } | ({ status: 'member'; billId: string } & BillWithPerms);

/** ชื่อเล่นของเรา กับห้องบิล: รหัสเชิญ ขอเข้า และเจ้าของบิลอนุมัติ */
export const roomsApi = {
  me: () => call<Me>('/api/me'),
  setName: (name: string) => call<Me>('/api/me', { method: 'PUT', body: JSON.stringify({ name }) }),
  invite: (billId: string) => call<{ code: string; link?: string }>(`/api/bills/${encodeURIComponent(billId)}/invite`, { method: 'POST' }),
  join: (code: string) => call<JoinResult>(`/api/join/${encodeURIComponent(code.trim().toUpperCase())}`, { method: 'POST' }),
  /** what an invite link opens: the bill's name and the names nobody has taken */
  link: (key: string) => call<LinkInfo>(`/api/link/${encodeURIComponent(key)}`),
  /** join with an invite link: only a name, no waiting for approval */
  joinLink: (key: string, name: string) => call<{ billId: string } & BillWithPerms>(`/api/link/${encodeURIComponent(key)}`, { method: 'POST', body: JSON.stringify({ name }) }),
  members: (billId: string) => call<Member[]>(`/api/bills/${encodeURIComponent(billId)}/members`),
  setPayChannel: (channel: PayChannelData | null) => call<{ channel: PayChannelData | null }>('/api/me/pay-channel', { method: 'PUT', body: JSON.stringify({ channel }) }),
  setRole: (billId: string, userId: string, role: 'editor' | null) =>
    call<BillWithPerms>(`/api/bills/${encodeURIComponent(billId)}/members/${encodeURIComponent(userId)}`, { method: 'PUT', body: JSON.stringify({ role }) }),
};

/** Baht for 1 unit of a currency (server asks a free rate service). Throws ApiError when it can't. */
export async function fetchRate(code: string): Promise<{ code: string; rate: number; rateDate: string; source: string }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/fx?from=${encodeURIComponent(code)}`, { headers: TUNNEL });
  } catch {
    throw offline();
  }
  return unwrap(res);
}

/**
 * เข้าสู่ระบบด้วย LINE / Google (เซิร์ฟเวอร์ทำ OAuth ให้ทั้งหมด) หรือ Apple (ในเครื่อง แล้วให้เซิร์ฟเวอร์ตรวจ)
 * สำเร็จแล้วเครื่องนี้ใช้ token ของบัญชีแทน token เดิมของเครื่อง บิลเดิมของเครื่องย้ายเข้าบัญชีให้ที่เซิร์ฟเวอร์
 */
/** เวอร์ชันของเซิร์ฟเวอร์ ไว้เทียบกับของแอป (null = ติดต่อไม่ได้) */
export async function serverVersion(): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/api/health`, { headers: TUNNEL });
    const d = await unwrap<{ version?: string }>(res);
    return d.version ?? null;
  } catch {
    return null;
  }
}

export const authApi = {
  providers: async (): Promise<Record<Provider, boolean>> => {
    const res = await fetch(`${API_URL}/api/auth/providers`, { headers: TUNNEL });
    return unwrap(res);
  },
  start: (provider: 'line' | 'google', returnUrl: string) =>
    call<{ url: string }>('/api/auth/start', { method: 'POST', body: JSON.stringify({ provider, returnUrl }) }),
  finish: async (code: string): Promise<SignedIn> => {
    const r = await call<SignedIn & { token: string }>('/api/auth/finish', { method: 'POST', body: JSON.stringify({ code }) });
    await adoptToken(r.token);
    return { userId: r.userId, name: r.name, account: r.account };
  },
  apple: async (identityToken: string, name: string | null): Promise<SignedIn> => {
    const r = await call<SignedIn & { token: string }>('/api/auth/apple', { method: 'POST', body: JSON.stringify({ identityToken, name }) });
    await adoptToken(r.token);
    return { userId: r.userId, name: r.name, account: r.account };
  },
  /** Forget the account's token; the next call gets a fresh anonymous device session. */
  signOut: async () => {
    tokenPromise = null;
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => undefined);
  },
};

/**
 * ดาวกับความเห็นถึงนังหนู (server/src/feedback.ts)
 * tip-sheet: แผ่นตอนจบบิล ให้ดาวบิลเดิมซ้ำจะทับของเก่า / me: "ส่งความเห็นถึงนังหนู" ในหน้าฉัน
 */
export interface FeedbackInput {
  source: 'tip-sheet' | 'me';
  billId?: string | null;
  stars?: number | null;
  /** ทิปเป็นสตางค์ (1 บาท = 100) */
  tipSatang?: number | null;
  comment?: string | null;
}

export const feedbackApi = {
  send: (f: FeedbackInput) =>
    call<{ id: string }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify({ ...f, appVersion: APP_VERSION, platform: Platform.OS }),
    }),
};
