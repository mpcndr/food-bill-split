import { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, ChevronRight, Plus } from 'lucide-react-native';
import { computeSplit } from '@bill/shared';
import { sortedBills, useStore } from '../src/store';
import { Button, Card, Pill, T } from '../src/components/ui';
import { SwipeRow } from '../src/components/SwipeRow';
import { Companion, CompanionBody } from '../src/components/Companion';
import { levelFor } from '../src/companion';
import { C, fmt, R, shadow } from '../src/theme';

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

  const newBill = (then?: 'scan') => {
    const b = store.createBill();
    store.setOnboarded();
    router.push({ pathname: '/bill/[id]', params: { id: b.id } });
    if (then === 'scan') router.push({ pathname: '/bill/[id]/scan', params: { id: b.id } });
  };

  if (!store.ready) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} />;

  if (!bills.length && !store.onboarded) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }}>
          <View>
            <T style={{ color: C.muted, fontSize: 13 }}>ยินดีต้อนรับ~</T>
            <T style={{ fontSize: 26, fontWeight: '700' }}>หารค่าข้าว ไม่ต้องคิดเลข</T>
          </View>
          <Card style={{ alignItems: 'center', gap: 10, padding: 20 }}>
            <CompanionBody mood="hero" size={120} />
            <T style={{ fontSize: 18, fontWeight: '600' }}>หนูชื่อ “มอมๆ” ค่ะ</T>
            <T style={{ color: C.muted, textAlign: 'center' }}>ถ่ายรูปใบเสร็จมา เดี๋ยวหนูอ่านให้ แล้วช่วยหารให้ทุกคนจ่ายเท่าที่กินจริง</T>
          </Card>
          {['ใส่ชื่อเพื่อนที่มากินด้วยกัน', 'สแกนใบเสร็จ หรือกรอกรายการเอง', 'แตะว่าใครกินอะไร แล้วส่งยอดเข้าไลน์'].map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: C.surface, borderRadius: R.md, padding: 12 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ fontWeight: '700' }}>{i + 1}</T>
              </View>
              <T>{s}</T>
            </View>
          ))}
          <View style={{ flex: 1 }} />
          <Button label="เริ่มบิลแรก" onPress={() => newBill()} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 16 }}>
        <View>
          <T style={{ color: C.muted, fontSize: 13 }}>สวัสดีจ้า~</T>
          <T style={{ fontSize: 26, fontWeight: '700' }}>วันนี้หารกับใครดี</T>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => newBill()}
          style={({ pressed }) => [{ backgroundColor: C.accent, borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: pressed ? 0.85 : 1 }]}
        >
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Plus size={22} color={C.ink} />
              <T style={{ fontSize: 20, fontWeight: '600' }}>บิลใหม่</T>
            </View>
            <T style={{ fontSize: 13 }}>ใส่ชื่อเพื่อน แล้วกรอกรายการเอง</T>
          </View>
          <ChevronRight size={26} color={C.ink} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => newBill('scan')}
          style={({ pressed }) => [{ backgroundColor: C.surface, borderRadius: R.lg, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center', opacity: pressed ? 0.85 : 1 }, shadow]}
        >
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Camera size={20} color={C.bg} />
          </View>
          <View>
            <T style={{ fontWeight: '600' }}>สแกนใบเสร็จ</T>
            <T style={{ color: C.muted, fontSize: 12 }}>ถ่ายรูป ระบบอ่านให้</T>
          </View>
        </Pressable>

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
