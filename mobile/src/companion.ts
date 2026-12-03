/** น้องขอทาน: ระดับความรวยตามยอดโดเนทสะสม และกติกาการขอ */

export interface WealthLevel {
  name: string;
  /** ประโยค "น้อง…" เช่น "ได้ขับรถหรู" */
  does: string;
  min: number;
}

export const LEVELS: WealthLevel[] = [
  { name: 'ขอทาน', does: 'ได้กินข้าว', min: 0 },
  { name: 'สายช้อป', does: 'ได้ไปช้อปปิ้ง', min: 20 },
  { name: 'คุณหนู', does: 'ได้เป็นคุณหนู', min: 100 },
  { name: 'รถหรู', does: 'ได้ขับรถหรู', min: 500 },
];

export function levelFor(wealth: number): WealthLevel {
  return [...LEVELS].reverse().find((l) => wealth >= l.min) ?? LEVELS[0];
}

export const DONATE_AMOUNTS = [1, 5, 10, 25, 50] as const;

/** ไม่ขอถี่กว่า 10 นาทีครั้ง */
export const BEG_GAP_MS = 10 * 60 * 1000;

export function canBeg(lastBeg: number, now = Date.now()): boolean {
  return now - lastBeg >= BEG_GAP_MS;
}

export const DONATE_PROMPTPAY = process.env.EXPO_PUBLIC_DONATE_PROMPTPAY ?? '';
