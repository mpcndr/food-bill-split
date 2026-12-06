import { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, Plus } from 'lucide-react-native';
import { computeSplit } from '@bill/shared';
import { sortedBills, useStore } from '../src/store';
import { Button, Pill, T } from '../src/components/ui';
import { SwipeRow } from '../src/components/SwipeRow';
import { Companion } from '../src/components/Companion';
import { levelFor } from '../src/companion';
import { C, fmt, shadow } from '../src/theme';

export default function Home() {
  const store = useStore();
  const bills = sortedBills(store.bills);
  const level = levelFor(store.wealth).name;
  // ข้อความขอบคุณหลังโดเนท พูดครั้งเดียวแล้วลบ
  useEffect(() => {
    if (!store.flash) return;
    const t = setTimeout(() => store.setFlash(null), 6000);
    return () => clearTimeout(t);
  }, [store.flash]);

  // first open: the tutorial, once
  useEffect(() => {
    if (store.ready && !store.tutorialSeen) router.push('/tutorial');
  }, [store.ready, store.tutorialSeen]);

  const newBill = (then?: 'scan') => {
    const b = store.createBill();
    store.setOnboarded();
    router.push({ pathname: '/bill/[id]', params: { id: b.id } });
    if (then === 'scan') router.push({ pathname: '/bill/[id]/scan', params: { id: b.id } });
  };

  if (!store.ready) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <T style={{ fontSize: 26, fontWeight: '700' }}>วันนี้หารกับใครดี</T>
          <Pressable accessibilityRole="button" onPress={() => router.push('/tutorial')} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}>
            <T style={{ color: C.accentInk, fontSize: 14 }}>วิธีใช้</T>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button style={{ flex: 1 }} label="สแกนใบเสร็จ" icon={<Camera size={20} />} onPress={() => newBill('scan')} />
          <Button kind="secondary" style={{ width: 130 }} label="กรอกเอง" icon={<Plus size={20} />} onPress={() => newBill()} />
        </View>
        {!bills.length ? <T style={{ color: C.muted, textAlign: 'center', marginTop: 24 }}>ยังไม่มีบิล ถ่ายใบเสร็จแรกได้เลย</T> : null}

        {bills.length > 0 && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <T style={{ fontWeight: '600' }}>บิลล่าสุด</T>
            {bills.some((b) => store.perms[b.id]?.bill.delete) && <T style={{ color: C.muted, fontSize: 12 }}>ปัดซ้ายเพื่อลบ</T>}
          </View>
        )}
        {bills.map((b) => {
          const s = computeSplit(b);
          const unassigned = s.issues.filter((i) => i.itemId).length;
          const canDelete = !!store.perms[b.id]?.bill.delete;
          const openDelete = () => router.push({ pathname: '/bill/[id]/delete', params: { id: b.id } });
          return (
            <SwipeRow key={b.id} enabled={canDelete} onDelete={openDelete} label="ลบบิล">
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/bill/[id]', params: { id: b.id } })}
              onLongPress={() => (canDelete ? openDelete() : undefined)}
              accessibilityHint={canDelete ? 'ปัดไปทางซ้ายเพื่อลบบิล' : undefined}
              style={[{ backgroundColor: C.surface, borderRadius: 20, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, shadow]}
            >
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '600' }} numberOfLines={1}>
                  {b.title || 'บิลไม่มีชื่อ'}
                </T>
                <T style={{ color: C.muted, fontSize: 12 }}>
                  {[b.restaurant, b.date, `${b.people.length} คน`].filter(Boolean).join(', ')}
                </T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <T style={{ fontWeight: '600' }}>{fmt(s.grandTotal)}</T>
                {unassigned ? <Pill tone="pink" label={`เหลือ ${unassigned} รายการ`} /> : b.items.length ? <Pill check label="หารครบ" /> : null}
                {Object.values(store.drafts).some((d) => d.billId === b.id) ? <Pill tone="white" label={`เก็บไว้ ${Object.values(store.drafts).filter((d) => d.billId === b.id).length} ใบ`} /> : null}
              </View>
            </Pressable>
            </SwipeRow>
          );
        })}
      </ScrollView>
      {store.companion === 'hidden' ? (
        <Pressable accessibilityRole="button" onPress={() => store.setCompanion('normal')} style={{ position: 'absolute', right: 16, bottom: 24, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.accentSoft, justifyContent: 'center' }}>
          <T style={{ color: C.accentInk, fontSize: 13 }}>เรียกน้องมอมๆ กลับมา</T>
        </Pressable>
      ) : null}
      <Companion bottom={24} level={level} mood={store.flash ? 'cheer' : 'idle'} say={store.flash ?? 'วันนี้กินอะไรมา~ สแกนใบเสร็จให้หนูดูหน่อย'} />
    </SafeAreaView>
  );
}
