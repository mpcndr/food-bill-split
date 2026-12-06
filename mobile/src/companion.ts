/** น้องม่อมๆ: ระดับความรวยตามยอดโดเนทสะสม และกติกาการขอ */

export interface WealthLevel {
  name: string;
  /** ประโยค "น้อง…" เช่น "ได้ขับรถหรู" */
  does: string;
  min: number;
}

export const LEVELS: WealthLevel[] = [
  { name: 'ขอทาน', does: 'เป็นขอทานธรรมดา', min: 0 },
  { name: 'สายช้อป', does: 'ได้ไปช้อปปิ้ง', min: 20 },
  { name: 'คุณหนู', does: 'ได้เป็นคุณหนู', min: 100 },
  { name: 'รถหรู', does: 'ได้ขับรถหรู', min: 500 },
];

export function levelFor(wealth: number): WealthLevel {
  return [...LEVELS].reverse().find((l) => wealth >= l.min) ?? LEVELS[0];
}

export const DONATE_AMOUNTS = [1, 5, 10, 25, 50] as const;
/** ยอดที่เลือกไว้ให้ก่อน น้องขอไม่เกิน 10 บาท */
export const DONATE_DEFAULT = 10;

/** ไม่ขอถี่กว่า 10 นาทีครั้ง */
export const BEG_GAP_MS = 10 * 60 * 1000;
/** โดเนทแล้วเว้น 30 วัน */
export const DONATE_REST_MS = 30 * 24 * 60 * 60 * 1000;

export function canBeg(lastBeg: number, lastDonate = 0, now = Date.now()): boolean {
  return now - lastBeg >= BEG_GAP_MS && now - lastDonate >= DONATE_REST_MS;
}

export const DONATE_PROMPTPAY = process.env.EXPO_PUBLIC_DONATE_PROMPTPAY ?? '';
