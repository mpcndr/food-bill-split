import { cloneElement, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { C, R } from '../../theme';
import { T } from './Text';

type BtnKind = 'primary' | 'secondary' | 'ink' | 'dashed' | 'danger';

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  icon,
  style,
}: {
  label: string;
  onPress?: () => void;
  kind?: BtnKind;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = disabled ? C.line : { primary: C.strong, secondary: C.line, ink: C.ink, dashed: 'transparent', danger: C.accentInk }[kind];
  const fg = disabled ? C.muted : kind === 'ink' ? C.bg : kind === 'primary' || kind === 'danger' ? C.onStrong : C.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: pressed ? 0.85 : 1 },
        kind === 'dashed' && styles.dashed,
        kind === 'primary' && !disabled && styles.primaryShadow,
        style,
      ]}
    >
      {isValidElement<{ color?: string }>(icon) ? cloneElement(icon, { color: fg }) : icon}
      <T style={[styles.btnText, { color: fg }, kind === 'primary' && { fontSize: 17, fontWeight: '600' }]}>{label}</T>
    </Pressable>
  );
}

export function IconButton({ label, onPress, children, size = 44, bg = C.surface }: { label: string; onPress?: () => void; children: ReactNode; size?: number; bg?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, { width: size, height: size, backgroundColor: bg, opacity: pressed ? 0.7 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** ถังขยะไอคอนอย่างเดียว อยู่ขวาสุดของแถวปุ่มล่าง ข้างปุ่มหลัก */
export function DeleteButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.btn, { width: 56, paddingHorizontal: 0, backgroundColor: C.dangerSoft, opacity: pressed ? 0.7 : 1 }]}>
      <Trash2 size={22} color={C.danger} />
    </Pressable>
  );
}

/** ปุ่มที่เป็นแค่ข้อความ สำหรับทางเลือกรอง เช่น "ไว้คราวหน้า" "ข้ามไปก่อน" */
export function TextButton({ label, onPress, size = 14, color = C.muted, style }: { label: string; onPress: () => void; size?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[{ minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, style]}>
      <T style={{ fontSize: size, color }}>{label}</T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 56, borderRadius: R.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  btnText: { fontSize: 15 },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.border, minHeight: 48 },
  primaryShadow: { shadowColor: C.strong, shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  iconBtn: { borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
});
