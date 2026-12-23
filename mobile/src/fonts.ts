/**
 * ฟอนต์ v5: Kanit ทั้งแอป (300 ข้อความรอง, 400 ชื่อรายการ, 500 หัวข้อและตัวเลขเงิน)
 * ตัวเลขในใบเสร็จใช้ IBM Plex Mono (ไม่มีตัวไทย ใช้กับตัวเลขอย่างเดียว)
 *
 * Kanit แยกไฟล์ตามน้ำหนัก บน Android ถ้าส่ง fontWeight ไปพร้อมฟอนต์ที่โหลดเอง ระบบจะทำตัวหนาปลอมทับ
 * withFont จึงเลือกไฟล์จาก fontWeight แล้วตัด fontWeight ทิ้ง 600 กับ 700 ของเดิมกลายเป็น 500 (หนาสุดของ v5)
 */
import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

export const FONT = {
  light: 'Kanit-Light',
  regular: 'Kanit-Regular',
  medium: 'Kanit-Medium',
  mono: 'PlexMono-Regular',
  monoMedium: 'PlexMono-Medium',
} as const;

export const FONT_FILES = {
  [FONT.light]: require('../assets/fonts/Kanit_300Light.ttf'),
  [FONT.regular]: require('../assets/fonts/Kanit_400Regular.ttf'),
  [FONT.medium]: require('../assets/fonts/Kanit_500Medium.ttf'),
  [FONT.mono]: require('../assets/fonts/IBMPlexMono_400Regular.ttf'),
  [FONT.monoMedium]: require('../assets/fonts/IBMPlexMono_500Medium.ttf'),
};

/** ตัวเลขเงินในใบเสร็จ: Plex Mono หลักตรงกัน */
export const MONO: TextStyle = { fontFamily: FONT.mono, fontVariant: ['tabular-nums'] };

const heavy = (w: TextStyle['fontWeight']) => w === 'bold' || (typeof w === 'string' ? Number(w) >= 500 : typeof w === 'number' && w >= 500);
const light = (w: TextStyle['fontWeight']) => (typeof w === 'string' ? Number(w) > 0 && Number(w) <= 300 : typeof w === 'number' && w <= 300);

export function withFont(style: StyleProp<TextStyle>): TextStyle {
  const { fontWeight, ...s } = StyleSheet.flatten(style) ?? {};
  if (s.fontFamily === FONT.mono || s.fontFamily === FONT.monoMedium) {
    return { ...s, fontFamily: heavy(fontWeight) ? FONT.monoMedium : FONT.mono };
  }
  // ฟอนต์อื่นที่ตั้งมาเอง ไม่ยุ่ง
  if (s.fontFamily && !Object.values(FONT).includes(s.fontFamily as never)) return { ...s, fontWeight };
  return { ...s, fontFamily: heavy(fontWeight) ? FONT.medium : light(fontWeight) ? FONT.light : FONT.regular };
}
