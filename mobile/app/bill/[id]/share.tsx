import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useBill } from '../../../src/store';
import { Avatar, Button, Stepper, T } from '../../../src/components/ui';
import { CompanionBody } from '../../../src/components/Companion';
import { C, fmt, R, shadow } from '../../../src/theme';

export default function ShareSheet() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const { bill, update } = useBill(id);
  const item = bill?.items.find((i) => i.id === itemId);
  if (!bill || !item) return null;

  const setShares = (shares: Record<string, number>) =>
    update((b) => ({ ...b, items: b.items.map((i) => (i.id === item.id ? { ...i, shares } : i)) }));
  const total = bill.people.reduce((s, p) => s + (item.shares[p.id] ?? 0), 0);
  const ppp = total && item.lineTotal !== null ? item.lineTotal / total : 0;
  const over = item.qty !== null && total > item.qty;

  const say = !total
    ? 'ยังไม่มีใครกินเลย ใครกินบ้างคะ~'
    : over
      ? `รวม ${total} ส่วน เกินจำนวนจริง (${item.qty} ชิ้น) ใครแอบกินเพิ่ม?`
      : `รวม ${total} ส่วน · หารให้แล้วน้า`;

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 18, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 22, fontWeight: '600' }} numberOfLines={2}>
            {item.name || item.nameTh}
          </T>
          <T style={{ color: C.muted, fontSize: 13 }}>{[item.nameTh && item.name ? item.nameTh : '', item.qty !== null ? `${item.qty} ชิ้น` : ''].filter(Boolean).join(' · ')}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T style={{ fontSize: 22 }}>{item.lineTotal === null ? '?' : `${fmt(item.lineTotal)} ฿`}</T>
          <T style={{ color: C.muted, fontSize: 12 }}>ส่วนละ {total ? fmt(ppp) : '–'} ฿</T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button kind="secondary" style={{ minHeight: 40, backgroundColor: C.accentSoft }} label="ทุกคนคนละ 1" onPress={() => setShares(Object.fromEntries(bill.people.map((p) => [p.id, 1])))} />
        <Button kind="secondary" style={{ minHeight: 40 }} label="ล้าง" onPress={() => setShares({})} />
      </View>
      {bill.people.map((p) => {
        const n = item.shares[p.id] ?? 0;
        return (
          <View key={p.id} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: R.md, padding: 8, paddingLeft: 10 }, shadow]}>
            <Avatar name={p.name} size={36} />
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '600' }}>{p.name}</T>
              <T style={{ color: C.muted, fontSize: 12 }}>{n ? `${fmt(n * ppp)} ฿` : 'ไม่ได้กิน'}</T>
            </View>
            <Stepper label={p.name} value={n} step={0.5} tone={n ? C.accentSoft : C.soft} onChange={(v) => setShares({ ...item.shares, [p.id]: v })} />
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderRadius: R.md, padding: 10 }}>
        <CompanionBody mood={!total || over ? 'worry' : 'cheer'} size={44} />
        <T style={{ flex: 1, fontSize: 13, color: !total || over ? C.accentInk : C.ink }}>{say}</T>
      </View>
      <Button label="เรียบร้อย" onPress={() => router.back()} />
    </ScrollView>
  );
}
