/** 3 สีหลัก (60 / 30 / 10) + โทนอ่อน/เข้มของสีเดิม ตาม wireframe v1 */
export const C = {
  bg: '#F7F5F2', // ขาวนวล
  ink: '#2E2A33', // เทาม่วงเข้ม
  accent: '#F28CA8', // ชมพูขนมชั้น
  surface: '#FFFFFF',
  line: '#ECE8E4',
  soft: '#F3F1EE',
  muted: '#6B6670',
  dim: '#D6D2D8',
  accentSoft: '#FCE4EB',
  accentInk: '#9E2F52',
  overlay: 'rgba(46,42,51,0.45)',
} as const;

export const R = { sm: 12, md: 18, lg: 22, xl: 28, pill: 999 } as const;

export const shadow = {
  shadowColor: '#2E2A33',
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
