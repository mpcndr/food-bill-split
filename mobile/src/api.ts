import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CODE, type ApiCode, type ApiResponse, type Bill, type BillPermissions, type ConfirmedItem, type ParsedReceipt } from '@bill/shared';

/** ngrok-free shows a warning page instead of the API unless asked not to. Harmless elsewhere. */
const TUNNEL = { 'ngrok-skip-browser-warning': '1' };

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
    throw new Error(`ต่อเซิร์ฟเวอร์ไม่ได้ (${API_URL}) เช็กว่า server กับ ngrok/cloudflared ยังรันอยู่`);
  }
  const data = await unwrap<{ parsed: ParsedReceipt; ocr?: { scanId?: string | null } }>(res);
  return { parsed: data.parsed, scanId: data.ocr?.scanId ?? null };
}

/** After the person checked a scan: teach the server the corrected names and prices. Best effort. */
export function ocrFeedback(scanId: string | null, items: ConfirmedItem[]): Promise<unknown> {
  return call('/api/ocr/feedback', { method: 'POST', body: JSON.stringify({ scanId, items }) }).catch(() => undefined);
}

/** Every reply is { code, message, data }: data when code is KT00000 (or KT00001), else an ApiError. */
async function unwrap<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!body || typeof body.code !== 'string') throw new ApiError(`เซิร์ฟเวอร์ตอบ ${res.status}`, res.status);
  if (body.code !== API_CODE.OK && body.code !== API_CODE.JOIN_PENDING) throw new ApiError(body.message, res.status, body.code, body.data);
  return body.data;
}

// ── Session + bills (the server decides every permission) ───────────

const TOKEN_KEY = 'khotan:session';
let tokenPromise: Promise<string> | null = null;

/** Anonymous signed session from the server (until the login page exists). */
function session(): Promise<string> {
  if (!tokenPromise) {
    tokenPromise = (async () => {
      const saved = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
      if (saved) return saved;
      const res = await fetch(`${API_URL}/api/session`, { method: 'POST', headers: TUNNEL });
      const { token } = await unwrap<{ token: string }>(res);
      await AsyncStorage.setItem(TOKEN_KEY, token).catch(() => undefined);
      return token;
    })();
    tokenPromise.catch(() => (tokenPromise = null));
  }
  return tokenPromise;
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
  } catch {
    throw new ApiError(`ต่อเซิร์ฟเวอร์ไม่ได้ (${API_URL})`, 0);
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

export const billsApi = {
  get: (id: string) => call<BillWithPerms>(`/api/bills/${encodeURIComponent(id)}`),
  put: (bill: Bill) => call<BillWithPerms>(`/api/bills/${encodeURIComponent(bill.id)}`, { method: 'PUT', body: JSON.stringify(bill) }),
  remove: (id: string) => call<void>(`/api/bills/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

/** Baht for 1 unit of a currency (server asks a free rate service). Throws ApiError when it can't. */
export async function fetchRate(code: string): Promise<{ code: string; rate: number; rateDate: string; source: string }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/fx?from=${encodeURIComponent(code)}`, { headers: TUNNEL });
  } catch {
    throw new ApiError(`ต่อเซิร์ฟเวอร์ไม่ได้ (${API_URL})`, 0);
  }
  return unwrap(res);
}
