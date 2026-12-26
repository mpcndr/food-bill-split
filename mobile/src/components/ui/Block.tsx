/** กล่องและหัวข้อ: Card, Notice, SectionTitle, IconTile, Pill */
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Check } from 'lucide-react-native';
import { C, R, shadow } from '../../theme';
import { T } from './Text';

export function Card({ children, style, tone = 'white' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'white' | 'ink' | 'pink' | 'soft' }) {
  const bg = { white: C.surface, ink: C.ink, pink: C.accentSoft, soft: C.line }[tone];
  return <View style={[{ borderRadius: R.lg, padding: 14 }, { backgroundColor: bg }, tone === 'white' && shadow, style]}>{children}</View>;
}

/** กล่องข้อความสั้น ๆ ในหน้า: pink = ต้องดู, soft = บอกให้รู้ */
export function Notice({ children, tone = 'soft', color, size = 13 }: { children: ReactNode; tone?: 'pink' | 'soft'; color?: string; size?: number }) {
  return (
    <View style={{ backgroundColor: tone === 'pink' ? C.accentSoft : C.soft, borderRadius: R.md, padding: 10 }}>
      <T style={{ fontSize: size, color: color ?? (tone === 'pink' ? C.accentInk : C.ink) }}>{children}</T>
    </View>
  );
}

/** แทนปุ่มล่างจอ เมื่อยังกดไม่ได้เพราะต้องรอคนอื่นก่อน */
export function WaitNote({ text }: { text: string }) {
  return (
    <View style={{ flex: 1, minHeight: 56, borderRadius: R.lg, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}>
      <T style={{ fontSize: 14, color: C.muted, textAlign: 'center' }}>{text}</T>
    </View>
  );
}

/** กล่องไอคอนพื้นสีอ่อน ใช้หน้ารายการและหัวข้อ */
export function IconTile({ children, tint = C.accentSoft, size = 40 }: { children: ReactNode; tint?: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}

/** หัวข้อส่วน: ไอคอนเล็ก ชื่อ และข้อความด้านขวา */
export function SectionTitle({ icon, title, right }: { icon?: ReactNode; title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 }}>
      {icon ? <IconTile size={28}>{icon}</IconTile> : null}
      <T style={{ fontWeight: '700', fontSize: 16, flex: 1 }}>{title}</T>
      {typeof right === 'string' ? <T style={{ color: C.muted, fontSize: 12 }}>{right}</T> : right}
    </View>
  );
}

export function Pill({ label, tone = 'soft', check = false }: { label: string; tone?: 'soft' | 'pink' | 'white'; check?: boolean }) {
  const bg = { soft: C.line, pink: C.accentSoft, white: C.surface }[tone];
  const fg = tone === 'pink' ? C.accentInk : C.ink;
  return (
    <View style={{ backgroundColor: bg, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {check ? <Check size={14} color={C.ok} strokeWidth={3} /> : null}
      <T style={{ fontSize: 12, fontWeight: '600', color: fg }}>{label}</T>
    </View>
  );
}
