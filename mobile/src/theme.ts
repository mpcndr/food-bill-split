/**
 * ธีม A ลาเวนเดอร์ดิจิทัล — ทันสมัย + มินิมอล (เลือกเมื่อ 6 ธ.ค. 2026, ดู wireframe หน้า "ธีมสีขอทาน")
 * พื้นขาวหมอก + สีเข้มม่วงกลางคืน (แทนดำ) + ลาเวนเดอร์ 2 ระดับ
 * - accent (อ่อน): พื้นป้าย เหรียญ น้องขอทาน กรอบกล้อง — ตัวหนังสือบนนี้ใช้ ink เสมอ
 * - strong (เข้ม): ของที่กดได้ ปุ่มหลัก สวิตช์ ตัวเลือกที่เลือกอยู่ — ตัวหนังสือบนนี้ใช้ onStrong (ขาว)
 * contrast: ink/bg 14.4:1, ขาว/strong 6.4:1, accentInk/accentSoft 7.5:1, muted/bg 6.1:1
 */
export const C = {
  bg: '#F4F3F7', // ขาวหมอกม่วง
  ink: '#241E3A', // ม่วงกลางคืน
  accent: '#CDBFFB', // ลาเวนเดอร์
  strong: '#5B45D9', // ม่วงไวโอเล็ต
  onStrong: '#FFFFFF',
  surface: '#FFFFFF',
  line: '#E3E0EB',
  soft: '#EEECF3',
  muted: '#5E596E',
  dim: '#D3CFDD',
  accentSoft: '#EEE9FE',
  accentInk: '#4936A6',
  overlay: 'rgba(36,30,58,0.45)',
  /** ช่องที่ต้องใส่แต่ยังไม่ใส่ หรือใส่ผิด (แดง เกิน 5:1 บนพื้นขาวและพื้น dangerSoft) */
  danger: '#C4283C',
  dangerSoft: '#FDEEF0',
  /** ติ๊กถูก ยอดตรง (เขียว 4.6:1 บนพื้นขาว) */
  ok: '#1E8A5A',
  /** เขียวบนการ์ดสีเข้ม (ok มืดไปบนพื้น ink) */
  okOnInk: '#5FD08A',
  /** เหรียญทิปที่ลอยไปหาน้อง: ทองบนพื้นอะไรก็เห็น ไอคอนในเหรียญใช้ coinInk (6.9:1) */
  coin: '#F5C04A',
  coinInk: '#6B4300',
  border: '#C4BFD0', // เส้นประ / เส้นขอบที่ต้องเห็นชัดกว่า line
} as const;

/** สีบนหน้ากล้องและหน้าตัดรูป: พื้นดำโปร่งให้รูปเด่น ไม่ขึ้นกับธีม */
export const CAM = {
  bg: '#000000',
  shade: 'rgba(0,0,0,0.55)', // มืดนอกกรอบ
  chip: 'rgba(0,0,0,0.6)', // ป้ายคำแนะนำ
  button: 'rgba(0,0,0,0.45)', // ปุ่มกลมบนกล้อง
  glass: 'rgba(255,255,255,0.25)', // วงปุ่มชัตเตอร์
  glassSoft: 'rgba(255,255,255,0.15)',
  panel: 'rgba(255,255,255,0.1)',
  label: 'rgba(255,255,255,0.75)',
  /** บิลยาว: แถบบรรทัดที่ต้องทับกับรูปก่อน (ชมพูโปร่ง ตัวหนังสือ ink) */
  overlap: 'rgba(255,214,228,0.9)',
} as const;

/**
 * พื้นสีอ่อนสำหรับไอคอนบิล หัวข้อ และรูปย่อคน สลับกันให้หน้าไม่จืด
 * ตัวหนังสือและไอคอนบนสีพวกนี้ใช้ ink เสมอ (เกิน 11:1 ทุกสี)
 */
export const TINTS = ['#E6DFFF', '#FFE1EA', '#D9F2E6', '#FFEFC7', '#DCEBFF', '#F3E3FF'] as const;

/** สีพื้นประจำชื่อ ชื่อเดิมได้สีเดิมทุกหน้า */
export function tintFor(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return TINTS[Math.abs(h) % TINTS.length];
}

/** บนการ์ดสีเข้ม (strong / ink): ตัวหนังสือรองกับรางของแถบความคืบหน้า */
export const ON_DARK = { muted: 'rgba(255,255,255,0.78)', track: 'rgba(255,255,255,0.22)', line: 'rgba(255,255,255,0.18)' } as const;

export const R = { sm: 12, md: 18, lg: 22, xl: 28, pill: 999 } as const;

export const shadow = {
  shadowColor: '#241E3A',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
} as const;

export function fmt(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtShort(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/**
 * ปุ่มเข้าสู่ระบบ ใช้สีตามแบรนด์ของแต่ละเจ้า (ข้อกำหนดของ LINE และ Google) ไม่ขึ้นกับธีม
 * Apple ใช้ปุ่มของระบบ (AppleAuthenticationButton) ไม่มีสีตรงนี้
 */
export const BRAND = {
  line: '#06C755',
  onLine: '#FFFFFF',
  google: '#FFFFFF',
  onGoogle: '#1F1F1F',
  googleBorder: '#747775',
} as const;

/** ป้ายสถานะบิล: รอเก็บเงิน (ทอง) กับเก็บครบ (เขียว) ตัวหนังสือเข้มบนพื้นอ่อน เกิน 7:1 */
export const TAG = { collectBg: '#FFEFC7', collectInk: '#6B4300', doneBg: '#D9F2E6', doneInk: '#145C3C' } as const;
