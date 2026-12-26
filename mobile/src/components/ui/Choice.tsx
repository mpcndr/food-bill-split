/** ตัวเลือกทุกแบบ: สองทาง (Segmented), จำนวน (Stepper, พิมพ์ได้ NumberStepper), เปิดปิด (Switch), ชิปเลือกหนึ่ง (ChoiceChip), เครื่องหมายว่าเลือกแล้ว (CheckDot) */
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Check, Minus, Plus } from 'lucide-react-native';
import { FONT, INPUT_FONT } from '../../fonts';
import { C, R, shadow } from '../../theme';
import { T } from './Text';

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

const digits = (t: string) => t.replace(/\D/g, '').slice(0, 3);

/** จำนวนเต็ม: กด − + ทีละ 1 หรือแตะที่ตัวเลขแล้วพิมพ์เลย (แป้นตัวเลข) ลบจนว่างแล้วออกไป = ค่าน้อยสุด */
export function NumberStepper({ value, onChange, min = 1, max = 999, label, tone = C.line }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string; tone?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const set = (v: number) => {
    setDraft(null);
    onChange(Math.min(max, Math.max(min, Math.round(v))));
  };
  const type = (t: string) => {
    const clean = digits(t);
    setDraft(clean);
    // ส่งค่าทุกครั้งที่พิมพ์ กดบันทึกทั้งที่แป้นยังเปิดอยู่ก็ได้เลขล่าสุด
    onChange(Math.min(max, Math.max(min, Number(clean))));
  };
  return (
    <View style={[styles.stepper, { backgroundColor: tone }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`ลด ${label}`} disabled={value <= min} accessibilityState={{ disabled: value <= min }} onPress={() => set(value - 1)} style={[styles.stepBtn, { opacity: value <= min ? 0.25 : 1 }]}>
        <Minus size={20} color={C.ink} />
      </Pressable>
      <TextInput
        value={draft ?? String(value)}
        onChangeText={type}
        onBlur={() => setDraft(null)}
        keyboardType="number-pad"
        inputMode="numeric"
        selectTextOnFocus
        maxLength={3}
        accessibilityLabel={label}
        style={{ ...INPUT_FONT, fontFamily: FONT.medium, width: 44, minHeight: 44, padding: 0, textAlign: 'center', fontSize: 18, color: C.ink }}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={`เพิ่ม ${label}`} disabled={value >= max} accessibilityState={{ disabled: value >= max }} onPress={() => set(value + 1)} style={[styles.stepBtn, { opacity: value >= max ? 0.25 : 1 }]}>
        <Plus size={20} color={C.ink} />
      </Pressable>
    </View>
  );
}

export function Switch({ on, label, onPress, disabled = false }: { on: boolean; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? C.strong : C.dim, alignItems: on ? 'flex-end' : 'flex-start' }}
    >
      <View style={styles.knob} />
    </Pressable>
  );
}

export function ChoiceChip({ label, on, onPress, off = C.soft }: { label: string; on: boolean; onPress: () => void; /** สีพื้นตอนยังไม่เลือก */ off?: string }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on, checked: on }}
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: 'center', borderRadius: R.pill, paddingHorizontal: 16, backgroundColor: on ? C.strong : off }}
    >
      <T style={{ color: on ? C.onStrong : C.ink }}>{label}</T>
    </Pressable>
  );
}

/** วงกลมติ๊กถูก ยังไม่เลือก = วงเปล่า */
export function CheckDot({ on = true, size = 24, color = C.strong }: { on?: boolean; size?: number; color?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: on ? 0 : 2, borderColor: C.dim, backgroundColor: on ? color : C.surface, alignItems: 'center', justifyContent: 'center' }}>
      {on ? <Check size={Math.round(size * 0.6)} color={C.onStrong} strokeWidth={3} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: C.line, borderRadius: R.pill, padding: 4 },
  segItem: { flex: 1, minHeight: 40, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.surface, ...shadow },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: R.pill },
  stepBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.surface, shadowColor: C.ink, shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
});
