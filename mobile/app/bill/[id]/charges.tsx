/**
 * ค่าบริการ / VAT / ส่วนลด (V8 แบบ C): แผ่นที่เปิดจากบรรทัด "รวม ... แล้ว" บนการ์ดยอดในหน้าบิล
 * แต่ละบรรทัดมีสวิตช์ และแก้ได้ 2 ทาง: ใส่ % (ยอดคิดจากค่าอาหาร และคิดใหม่เองเมื่อรายการเปลี่ยน)
 * หรือใส่เป็นบาท (ใช้ยอดนั้นตรง ๆ) บิลที่สแกนใช้ยอดที่ใบเสร็จพิมพ์ ไม่คิดใหม่ (shared/src/charges.ts)
 */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { chargeLines, computeSplit, parseNumber, setChargeAmount, setChargeRate, type Bill, type LineKind } from '@bill/shared';
import { notAllowed, useBill } from '../../../src/store';
import { Button, IconButton, T } from '../../../src/components/ui';
import { INPUT_FONT, MONO } from '../../../src/fonts';
import { C, fmt, R } from '../../../src/theme';

const TITLE: Record<LineKind, string> = { service: 'ค่าบริการ', vat: 'VAT', discount: 'ส่วนลด' };
const DEFAULT_RATE = { service: 10, vat: 7 } as const;

function Toggle({ on, label, onPress, disabled }: { on: boolean; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? C.strong : C.dim, alignItems: on ? 'flex-end' : 'flex-start', opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.surface }} />
    </Pressable>
  );
}

/** a number box that saves when you leave it; shows the saved value again when the bill changes */
function NumberBox({ value, unit, label, onSave, editable }: { value: string; unit: string; label: string; onSave: (n: number | null) => void; editable: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <View style={{ flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: C.soft, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}>
      <TextInput
        value={draft ?? value}
        onChangeText={setDraft}
        onFocus={() => setDraft(value)}
        onEndEditing={() => {
          if (draft !== null && draft !== value) onSave(parseNumber(draft));
          setDraft(null);
        }}
        editable={editable}
        keyboardType="decimal-pad"
        selectTextOnFocus
        accessibilityLabel={label}
        style={[{ ...INPUT_FONT, flex: 1, fontSize: 17, color: C.ink, padding: 0, minHeight: 44 }, MONO]}
      />
      <T style={{ color: C.muted }}>{unit}</T>
    </View>
  );
}

export default function ChargesSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  if (!bill || !split) return null;

  const lines = chargeLines(bill);
  const canEdit = !!perms?.bill.edit && !!perms?.create.charge && !bill.closedAt;
  const change = (fn: (b: Bill) => Bill) => (canEdit ? update(fn) : notAllowed(perms, 'addCharge'));
  const stated = bill.receipts.reduce<number | null>((s, r) => (r.statedTotal === null ? s : (s ?? 0) + r.statedTotal), null);
  const fromReceipt = stated !== null && (lines.service.on || lines.vat.on) && !(lines.service.auto || lines.vat.auto);
  const matches = stated !== null && Math.abs(split.billTotal - stated) < 0.005;

  const row = (kind: LineKind, last = false) => {
    const l = lines[kind];
    const toggle = () =>
      change((b) => (kind === 'discount' ? setChargeAmount(b, 'discount', l.on ? null : 0) : setChargeRate(b, kind, l.on ? null : DEFAULT_RATE[kind])));
    return (
      <View key={kind} style={{ paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.soft, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
          <View>
            <T>{TITLE[kind]}</T>
            {l.on && kind !== 'discount' ? <T style={[{ fontSize: 12, color: C.muted }, MONO]}>{fmt(l.amount)}</T> : null}
          </View>
          <Toggle on={l.on} label={TITLE[kind]} onPress={toggle} disabled={!canEdit} />
        </View>
        {l.on ? (
          kind === 'discount' ? (
            <NumberBox value={l.amount ? String(l.amount) : ''} unit="฿" label="ส่วนลด บาท" editable={canEdit} onSave={(n) => change((b) => setChargeAmount(b, 'discount', n ?? 0))} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <NumberBox value={l.rate !== null ? String(l.rate) : ''} unit="%" label={`${TITLE[kind]} เปอร์เซ็นต์`} editable={canEdit} onSave={(n) => n !== null && change((b) => setChargeRate(b, kind, n))} />
              <T style={{ color: C.muted, fontSize: 12 }}>หรือ</T>
              <View style={{ flex: 1.3 }}>
                <NumberBox value={l.amount.toFixed(2)} unit="฿" label={`${TITLE[kind]} บาท`} editable={canEdit} onSave={(n) => n !== null && change((b) => setChargeAmount(b, kind, n))} />
              </View>
            </View>
          )
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView style={{ backgroundColor: C.surface }} contentContainerStyle={{ padding: 20, paddingTop: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <T style={{ fontSize: 20, fontWeight: '500' }}>ค่าบริการ / VAT / ส่วนลด</T>
      {stated !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, marginBottom: 4, flexWrap: 'wrap' }}>
          {fromReceipt ? (
            <View style={{ backgroundColor: '#D9F2E6', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
              <T style={{ fontSize: 12, color: C.ok, fontWeight: '500' }}>ดึงจากใบเสร็จแล้ว</T>
            </View>
          ) : null}
          <T style={{ fontSize: 12, color: matches ? C.muted : C.danger }}>{matches ? `ตรงกับยอดท้ายใบ ${fmt(stated)}` : `ใบเสร็จเขียน ${fmt(stated)} ตอนนี้ได้ ${fmt(split.billTotal)}`}</T>
        </View>
      ) : (
        <T style={{ fontSize: 13, color: C.muted, marginTop: 4, marginBottom: 4 }}>ดูท้ายใบเสร็จ แล้วเปิดให้ตรง</T>
      )}

      {row('service')}
      {row('vat')}
      {row('discount', !lines.other.length)}
      {lines.other.map((c, i) => (
        <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderBottomWidth: i === lines.other.length - 1 ? 0 : 1, borderBottomColor: C.soft }}>
          <T style={{ flex: 1 }}>{c.label}</T>
          <T style={MONO}>{fmt(c.amount)}</T>
          {perms?.charges[c.id]?.delete ? (
            <IconButton label={`ลบ ${c.label}`} bg={C.soft} size={40} onPress={() => update((b) => ({ ...b, charges: b.charges.filter((x) => x.id !== c.id) }))}>
              <Trash2 size={18} color={C.accentInk} />
            </IconButton>
          ) : null}
        </View>
      ))}

      <T style={{ fontSize: 11, color: C.muted, marginTop: 8 }}>แก้ % แล้วยอดคิดใหม่จากค่าอาหาร แก้เป็นบาทได้ถ้าใบเสร็จปัดเศษไม่เหมือนกัน</T>
      <View style={{ backgroundColor: C.bg, borderRadius: R.md, padding: 12, marginTop: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
        <T style={{ fontWeight: '500' }}>รวมทั้งบิล</T>
        <T style={[{ fontWeight: '500' }, MONO]}>{fmt(split.billTotal)}</T>
      </View>
      <Button label="เรียบร้อย" style={{ marginTop: 14 }} onPress={() => router.back()} />
    </ScrollView>
  );
}
