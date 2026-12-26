import { cloneElement, isValidElement, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { Check, ChevronLeft, Minus, Plus, Trash2 } from 'lucide-react-native';
import { parseNumber } from '@bill/shared';
import { C, R, shadow, tintFor } from '../theme';
import { FONT, withFont, INPUT_FONT } from '../fonts';

export function T({ children, style, ...rest }: { children: ReactNode; style?: StyleProp<any>; numberOfLines?: number; ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip'; accessibilityLabel?: string }) {
  return (
    <Text style={withFont([styles.text, style])} {...rest}>
      {children}
    </Text>
  );
}

/** เปิดจากลิงก์ตรง ๆ ไม่มีหน้าก่อนหน้าให้กลับ: ไปหน้าแรกแทน */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function Header({ title, subtitle, back = true, right }: { title: string; subtitle?: string; back?: boolean; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      {back && (
        <Pressable accessibilityRole="button" accessibilityLabel="กลับ" onPress={goBack} style={styles.round}>
          <ChevronLeft size={22} color={C.ink} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <T style={styles.title} numberOfLines={1}>
          {title}
        </T>
        {subtitle ? <T style={styles.muted}>{subtitle}</T> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, tone = 'white' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'white' | 'ink' | 'pink' | 'soft' }) {
  const bg = { white: C.surface, ink: C.ink, pink: C.accentSoft, soft: C.line }[tone];
  return <View style={[styles.card, { backgroundColor: bg }, tone === 'white' && shadow, style]}>{children}</View>;
}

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

export function Segmented<V extends string>({ value, options, onChange, label }: { value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={[styles.segItem, on && styles.segOn]}>
            <T style={[{ fontSize: 14 }, on ? { fontWeight: '600' } : { color: C.muted }]}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Avatar({ name, size = 40, on = false }: { name: string; size?: number; on?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: on ? C.ink : tintFor(name), alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontWeight: '600', fontSize: size * 0.38, color: on ? C.bg : C.ink }}>{name.slice(0, 1)}</T>
    </View>
  );
}

/** รูปย่อคนซ้อนกัน เกิน max แสดงเป็น +n */
export function AvatarStack({ names, size = 22, max = 4, ring = C.surface }: { names: string[]; size?: number; max?: number; ring?: string }) {
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={names.join(', ')}>
      {shown.map((n, i) => (
        <View key={`${n}-${i}`} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: size, borderWidth: 2, borderColor: ring }}>
          <Avatar name={n} size={size} />
        </View>
      ))}
      {more > 0 ? (
        <View style={{ marginLeft: -size * 0.3, width: size + 4, height: size + 4, borderRadius: size, borderWidth: 2, borderColor: ring, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: size * 0.42, fontWeight: '600' }}>+{more}</T>
        </View>
      ) : null}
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

export function Field({ label, error, style, ...rest }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ gap: 4 }}>
      <T style={[styles.label, error ? { color: C.danger } : null]}>{label}</T>
      <TextInput
        placeholderTextColor={C.muted}
        accessibilityLabel={label}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...rest}
      />
      {error ? <T style={{ color: C.danger, fontSize: 12 }}>{error}</T> : null}
    </View>
  );
}

/** Number input that keeps empty as null and never turns blank into 0. */
export function MoneyField({ label, value, onChange, error }: { label: string; value: number | null; onChange: (v: number | null) => void; error?: string | null }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => {
    const n = text.trim() === '' ? null : parseNumber(text);
    if (n !== value) setText(value === null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Field
      label={label}
      error={error}
      value={text}
      keyboardType="decimal-pad"
      placeholder="0.00"
      style={{ fontSize: 20, textAlign: 'right' }}
      onChangeText={(t) => {
        setText(t);
        onChange(t.trim() === '' ? null : parseNumber(t));
      }}
    />
  );
}

export function Stepper({ value, onChange, step = 1, min = 0, label, tone = C.line, canAdd = true, canRemove = true }: { value: number; onChange: (v: number) => void; canAdd?: boolean; canRemove?: boolean; step?: number; min?: number; label: string; tone?: string }) {
  return (
    <View style={[styles.stepper, { backgroundColor: tone }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`ลด ${label}`} disabled={!canRemove} accessibilityState={{ disabled: !canRemove }} onPress={() => onChange(Math.max(min, +(value - step).toFixed(2)))} style={[styles.stepBtn, { opacity: canRemove ? 1 : 0.25 }]}>
        <Minus size={20} color={C.ink} />
      </Pressable>
      <T style={{ minWidth: 34, textAlign: 'center', fontSize: 18, fontWeight: '600' }}>{value}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`เพิ่ม ${label}`} disabled={!canAdd} accessibilityState={{ disabled: !canAdd }} onPress={() => onChange(+(value + step).toFixed(2))} style={[styles.stepBtn, { opacity: canAdd ? 1 : 0.25 }]}>
        <Plus size={20} color={C.ink} />
      </Pressable>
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

export const styles = StyleSheet.create({
  text: { color: C.ink, fontSize: 15 },
  muted: { color: C.muted, fontSize: 12 },
  label: { color: C.muted, fontSize: 13 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  title: { fontSize: 22, fontWeight: '600' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', ...shadow },
  card: { borderRadius: R.lg, padding: 14 },
  btn: { minHeight: 56, borderRadius: R.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  btnText: { fontSize: 15 },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.border, minHeight: 48 },
  primaryShadow: { shadowColor: C.strong, shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  iconBtn: { borderRadius: R.md, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: C.line, borderRadius: R.pill, padding: 4 },
  segItem: { flex: 1, minHeight: 40, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.surface, ...shadow },
  input: { backgroundColor: C.surface, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, minHeight: 48, fontSize: 16, color: C.ink, ...INPUT_FONT, ...shadow },
  inputError: { borderWidth: 2, borderColor: C.danger, backgroundColor: C.dangerSoft },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: R.pill },
  stepBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
