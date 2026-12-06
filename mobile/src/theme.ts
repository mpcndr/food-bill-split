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
} as const;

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
