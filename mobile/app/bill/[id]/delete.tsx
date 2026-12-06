import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Receipt, Trash2, TriangleAlert, Users, UtensilsCrossed, Wallet } from 'lucide-react-native';
import { computeSplit } from '@bill/shared';
import { useBill, useStore } from '../../../src/store';
import { Button, T } from '../../../src/components/ui';
import { C, fmt, R } from '../../../src/theme';

/**
 * Delete a bill: shows what will be lost before anything happens.
 * Only the bill's creator gets here (the server checks again and refuses anyone else).
 */
export default function DeleteBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, perms } = useBill(id);
  const store = useStore();
  const [busy, setBusy] = useState(false);
  if (!bill) return null;

  const total = computeSplit(bill).grandTotal;
  const allowed = !!perms?.bill.delete;
  const others = Object.keys(bill.members ?? {}).length;
  const lost: [typeof Receipt, string][] = [
    [UtensilsCrossed, `${bill.items.length} รายการอาหาร`],
    [Users, `${bill.people.length} คนที่หารกัน`],
    ...(others ? ([[Users, `เพื่อน ${others} คนในห้องบิลจะไม่เห็นบิลนี้อีก`]] as [typeof Receipt, string][]) : []),
    [Receipt, `${bill.receipts.length} ใบเสร็จ และยอดของแต่ละคน`],
    [Wallet, 'สถานะใครจ่ายแล้ว / ยังไม่จ่าย'],
  ];

  const remove = async () => {
    setBusy(true);
    const ok = await store.deleteBill(bill.id);
    setBusy(false);
    if (ok) router.dismissTo('/');
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Trash2 size={22} color={C.accentInk} />
        </View>
        <T style={{ fontSize: 22, fontWeight: '600', flex: 1 }}>ลบบิลนี้?</T>
      </View>

      <View style={{ backgroundColor: C.surface, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: 16, gap: 4 }}>
        <T style={{ fontWeight: '600', fontSize: 17 }} numberOfLines={2}>{bill.title || 'บิลไม่มีชื่อ'}</T>
        <T style={{ color: C.muted, fontSize: 13 }}>{[bill.restaurant, bill.date].filter(Boolean).join(', ') || 'ไม่มีชื่อร้าน'}</T>
        <T style={{ fontSize: 26, marginTop: 6 }}>{fmt(total)}</T>
      </View>

      <View style={{ gap: 10 }}>
        <T style={{ fontWeight: '600' }}>สิ่งที่จะหายไปด้วย</T>
        {lost.map(([Icon, text]) => (
          <View key={text} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon size={18} color={C.muted} />
            <T style={{ flex: 1, fontSize: 14 }}>{text}</T>
          </View>
        ))}
      </View>

      <View style={{ backgroundColor: C.accentSoft, borderRadius: R.md, padding: 12, flexDirection: 'row', gap: 10 }}>
        <TriangleAlert size={18} color={C.accentInk} />
        <T style={{ flex: 1, color: C.accentInk, fontSize: 13 }}>
          {allowed ? 'ลบแล้วกู้คืนไม่ได้นะ ถ้ายังต้องเก็บเงินเพื่อนอยู่ ลองส่งยอดให้ครบก่อน' : perms ? 'ลบบิลได้เฉพาะคนที่สร้างบิล' : 'ยังเชื่อมต่อเซิร์ฟเวอร์ไม่ได้ สิทธิ์ลบมาจากเซิร์ฟเวอร์เท่านั้น ลองใหม่อีกครั้ง'}
        </T>
      </View>

      <View style={{ gap: 10, marginTop: 4 }}>
        <Button kind="danger" label={busy ? 'กำลังลบ…' : 'ลบบิลนี้ถาวร'} icon={<Trash2 size={18} color={C.onStrong} />} disabled={!allowed || busy} onPress={remove} />
        <Button kind="secondary" label="ไม่ลบแล้ว" onPress={() => router.back()} />
      </View>
    </ScrollView>
  );
}
