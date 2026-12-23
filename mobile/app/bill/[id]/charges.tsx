import { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Plus, Trash2 } from 'lucide-react-native';
import { computeSplit, newCharge, parseNumber, receiptSubtotal, standardCharges, type Charge, type ChargeSplit } from '@bill/shared';
import { notAllowed, useBill } from '../../../src/store';
import { Button, Card, Header, IconButton, Segmented, T } from '../../../src/components/ui';
import { Companion } from '../../../src/components/Companion';
import { C, fmt, R } from '../../../src/theme';
import { FONT } from '../../../src/fonts';

function RateBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.soft, borderRadius: 16, padding: 10 }}>
      <T style={{ color: C.muted, fontSize: 12 }}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" accessibilityLabel={`${label} เปอร์เซ็นต์`} style={{ fontFamily: FONT.regular, fontSize: 24, color: C.ink, minWidth: 50, padding: 0 }} />
        <T>%</T>
      </View>
    </View>
  );
}

export default function ChargesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const [sc, setSc] = useState('10');
  const [vat, setVat] = useState('7');
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  if (!bill || !split) return null;

  const patch = (cid: string, p: Partial<Charge>) => update((b) => ({ ...b, charges: b.charges.map((c) => (c.id === cid ? { ...c, ...p } : c)) }));

  const autoCalc = () =>
    update((b) => {
      const kept = b.charges.filter((c) => c.kind !== 'service' && c.kind !== 'vat');
      const scRate = parseNumber(sc);
      const vatRate = parseNumber(vat);
      const added: Charge[] = [];
      for (const r of [...b.receipts].sort((x, y) => x.no - y.no)) {
        const sub = receiptSubtotal(b, r.id);
        if (!sub) continue;
        const { service, vat: v } = standardCharges(sub, scRate, vatRate);
        if (service !== null) added.push(newCharge({ kind: 'service', amount: service, rate: scRate, receiptId: r.id }));
        if (v !== null) added.push(newCharge({ kind: 'vat', amount: v, rate: vatRate, receiptId: r.id }));
      }
      return { ...b, charges: [...added, ...kept] };
    });

  const label = (c: Charge) =>
    c.kind === 'service' ? `Service Charge${c.rate ? ` ${c.rate}%` : ''}` : c.kind === 'vat' ? `VAT${c.rate ? ` ${c.rate}%` : ''}` : c.label;

  const hasStd = bill.charges.some((c) => c.kind === 'service' || c.kind === 'vat');
  const say = !bill.items.length
    ? 'ใส่รายการอาหารก่อน แล้วหนูคิด SC / VAT ให้'
    : split.statedTotal !== null && split.adjustment === 0 && Math.abs(split.computedTotal - split.statedTotal) < 0.005
      ? 'หนูเช็กแล้ว ตรงกับใบเสร็จเป๊ะ~'
      : hasStd
        ? 'คิดให้แล้วน้า ถ้าใบเสร็จไม่มี SC ก็ลบออกได้'
        : 'ใบเสร็จมี SC หรือ VAT ไหม? กด “คำนวณ” ได้เลย';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="ค่าบริการ / ภาษี" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 12 }}>
          <T style={{ fontWeight: '600' }}>คิดให้อัตโนมัติ</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <RateBox label="Service Charge" value={sc} onChange={setSc} />
            <RateBox label="VAT" value={vat} onChange={setVat} />
          </View>
          <T style={{ color: C.muted, fontSize: 12 }}>VAT คิดจาก ค่าอาหาร + SC แยกตามใบเสร็จ เหมือนในใบเสร็จร้าน</T>
          <Button kind="ink" label="คำนวณ" style={{ minHeight: 48 }} onPress={autoCalc} />
        </Card>

        {bill.charges.map((c) => (
          <Card key={c.id} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T style={{ flex: 1, fontWeight: '600' }}>{label(c)}</T>
              <TextInput
                defaultValue={String(c.amount)}
                onEndEditing={(e) => patch(c.id, { amount: parseNumber(e.nativeEvent.text) ?? 0 })}
                keyboardType="decimal-pad"
                accessibilityLabel={`จำนวนเงิน ${label(c)}`}
                style={{ fontFamily: FONT.regular, fontSize: 18, color: C.ink, textAlign: 'right', minWidth: 90, backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}
              />
              {perms?.charges[c.id]?.delete && <IconButton label={`ลบ ${label(c)}`} bg={C.soft} size={40} onPress={() => update((b) => ({ ...b, charges: b.charges.filter((x) => x.id !== c.id) }))}>
                <Trash2 size={18} color={C.accentInk} />
              </IconButton>}
            </View>
            {c.kind === 'discount' && <T style={{ color: C.muted, fontSize: 12 }}>หักออกจากยอด</T>}
            <Segmented<ChargeSplit>
              label={`วิธีหาร ${label(c)}`}
              value={c.split}
              onChange={(v) => patch(c.id, { split: v })}
              options={[
                { value: 'equal', label: 'เท่ากันทุกคน' },
                { value: 'proportional', label: 'ตามที่กิน' },
              ]}
            />
          </Card>
        ))}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="dashed" style={{ flex: 1 }} label="ส่วนลด" icon={<Plus size={18} color={C.ink} />} onPress={() => (perms?.create.charge ? update((b) => ({ ...b, charges: [...b.charges, newCharge({ kind: 'discount' })] })) : notAllowed(perms, 'เพิ่มค่าใช้จ่าย (เฉพาะเจ้าของบิล)'))} />
          <Button kind="dashed" style={{ flex: 1 }} label="ค่าอื่น ๆ" icon={<Plus size={18} color={C.ink} />} onPress={() => (perms?.create.charge ? update((b) => ({ ...b, charges: [...b.charges, newCharge({ kind: 'other' })] })) : notAllowed(perms, 'เพิ่มค่าใช้จ่าย (เฉพาะเจ้าของบิล)'))} />
        </View>

        <View style={{ backgroundColor: C.line, borderRadius: R.lg, padding: 16, gap: 6 }}>
          {[
            ['ค่าอาหาร', fmt(split.itemsSubtotal)],
            ['ค่าบริการ / ภาษี / ส่วนลด', fmt(split.chargesTotal)],
            ...(split.adjustment ? [['ปัดให้ตรงใบเสร็จ', fmt(split.adjustment)]] : []),
          ].map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T style={{ color: C.muted }}>{k}</T>
              <T>{v}</T>
            </View>
          ))}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T style={{ fontWeight: '700' }}>รวมทั้งบิล</T>
            <T style={{ fontWeight: '700' }}>{fmt(split.billTotal)}</T>
          </View>
        </View>
      </ScrollView>
      <Companion bottom={24} mood={say.includes('เป๊ะ') ? 'cheer' : 'idle'} say={say} />
    </SafeAreaView>
  );
}
