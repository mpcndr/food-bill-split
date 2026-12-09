import { useEffect, useState, Fragment } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, CircleHelp, Coins, DoorOpen, Pencil, Receipt, Trash2, UtensilsCrossed } from 'lucide-react-native';
import { APP_VERSION, computeSplit, currencyInfo, isForeign } from '@bill/shared';
import { serverVersion } from '../src/api';
import { sortedBills, useStore } from '../src/store';
import { Avatar, IconButton, IconTile, SectionTitle, T } from '../src/components/ui';
import { Companion } from '../src/components/Companion';
import { nextTier, splitInThb, tierFor, useWealth } from '../src/companion';
import { C, fmt, fmtShort, ON_DARK, R, shadow, TINTS } from '../src/theme';

export default function Home() {
  const store = useStore();
  const bills = sortedBills(store.bills);
  const wealth = useWealth();
  const level = tierFor(wealth).name;
  const [server, setServer] = useState<string | null>(null);
  useEffect(() => {
    serverVersion().then(setServer);
  }, []);
  // ข้อความขอบคุณหลังโดเนท พูดครั้งเดียวแล้วลบ ถ้าได้ชุดใหม่ ใส่ชุดใหม่โชว์ไปพร้อมกัน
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

  // ภาพรวมเดือนนี้ (แค่แสดงผล ไม่มีปุ่มพาไปไหน)
  const now = new Date();
  const thisMonth = bills.filter((b) => {
    const d = new Date(b.createdAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const monthTotal = thisMonth.reduce((a, b) => a + (b.currency && b.currency.code !== 'THB' && !(b.currency.rate > 0) ? 0 : splitInThb(b).grandTotal), 0);
  const friends = new Set(thisMonth.flatMap((b) => b.people.map((p) => p.name.trim()).filter(Boolean))).size;
  const tier = tierFor(wealth);
  const next = nextTier(wealth);
  const progress = next ? Math.min(1, (wealth - tier.min) / (next.min - tier.min)) : 1;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <T style={{ color: C.muted, fontSize: 13 }}>ขอทาน</T>
              {/* เวอร์ชันโชว์ไว้ตรงนี้ให้เห็นทันทีหลังรีโหลด ถ้าเซิร์ฟเวอร์ยังเป็นเลขเก่า บอกด้วย */}
              <View style={{ backgroundColor: C.accentSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 }}>
                <T style={{ color: C.accentInk, fontSize: 12, fontWeight: '600' }}>v{APP_VERSION}</T>
              </View>
              {server && server !== APP_VERSION ? (
                <T style={{ color: C.accentInk, fontSize: 12 }}>เซิร์ฟเวอร์ยังเป็น v{server}</T>
              ) : null}
            </View>
            <T style={{ fontSize: 26, fontWeight: '700' }}>วันนี้หารกับใครดี</T>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton label="เข้าบิลของเพื่อน" onPress={() => router.push('/join')}>
              <DoorOpen size={22} color={C.ink} />
            </IconButton>
            <IconButton label="วิธีใช้" onPress={() => router.push('/tutorial')}>
              <CircleHelp size={22} color={C.ink} />
            </IconButton>
            <Pressable accessibilityRole="button" accessibilityLabel={store.myName ? `ชื่อของคุณ ${store.myName} แตะเพื่อแก้` : 'ตั้งชื่อของคุณ'} onPress={() => router.push('/profile')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Avatar name={store.myName || '?'} size={36} />
            </Pressable>
          </View>
        </View>

        <View style={{ backgroundColor: C.strong, borderRadius: R.xl, padding: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T style={{ color: ON_DARK.muted, fontSize: 13 }}>เดือนนี้หารไป</T>
              <T style={{ color: C.onStrong, fontSize: 30, fontWeight: '700' }}>{fmt(monthTotal)} ฿</T>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <T style={{ color: C.onStrong, fontWeight: '600' }}>{thisMonth.length} บิล</T>
              <T style={{ color: ON_DARK.muted, fontSize: 13 }}>{friends} คน</T>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: ON_DARK.line }} />
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Coins size={16} color={C.coin} />
              <T style={{ color: C.onStrong, fontSize: 13, flex: 1 }}>
                นังหนู ชุด{tier.name}
              </T>
              <T style={{ color: ON_DARK.muted, fontSize: 12 }}>{next ? `อีก ${fmtShort(Math.ceil((next.min - wealth) * 100) / 100)} ฿ ได้ชุด${next.name}` : 'ชุดสุดท้ายแล้ว'}</T>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: ON_DARK.track, overflow: 'hidden' }} accessibilityLabel={`ความคืบหน้าไปชุดถัดไป ${Math.round(progress * 100)} เปอร์เซ็นต์`}>
              <View style={{ width: `${Math.max(4, progress * 100)}%`, height: 8, borderRadius: 4, backgroundColor: C.coin }} />
            </View>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable accessibilityRole="button" onPress={() => newBill('scan')} style={{ flex: 1.4, backgroundColor: C.ink, borderRadius: R.lg, padding: 16, minHeight: 112, justifyContent: 'space-between' }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: ON_DARK.line, alignItems: 'center', justifyContent: 'center' }}>
              <Camera size={22} color={C.onStrong} />
            </View>
            <T style={{ color: C.onStrong, fontWeight: '700', fontSize: 16 }}>สแกนใบเสร็จ</T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => newBill()} style={[{ flex: 1, backgroundColor: C.surface, borderRadius: R.lg, padding: 16, minHeight: 112, justifyContent: 'space-between' }, shadow]}>
            <IconTile size={44} tint={TINTS[3]}>
              <Pencil size={20} color={C.ink} />
            </IconTile>
            <T style={{ fontWeight: '700', fontSize: 16 }}>กรอกเอง</T>
          </Pressable>
        </View>

        <SectionTitle icon={<Receipt size={16} color={C.accentInk} />} title="บิลล่าสุด" right={bills.length ? `${bills.length} บิล` : undefined} />
        {!bills.length ? (
          <View style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.border, borderRadius: R.lg, padding: 20, alignItems: 'center', gap: 10 }}>
            <IconTile size={52} tint={TINTS[0]}>
              <Receipt size={24} color={C.ink} />
            </IconTile>
            <T style={{ color: C.muted, textAlign: 'center' }}>ยังไม่มีบิล ถ่ายใบเสร็จแรกได้เลย</T>
          </View>
        ) : null}
        {bills.map((b, i) => {
          const s = computeSplit(b);
          const canDelete = !!store.perms[b.id]?.bill.delete;
          const openDelete = () => router.push({ pathname: '/bill/[id]/delete', params: { id: b.id } });
          return (
            <Fragment key={b.id}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/bill/[id]', params: { id: b.id } })}
              onLongPress={() => (canDelete ? openDelete() : undefined)}
              style={[{ backgroundColor: C.surface, borderRadius: 20, paddingLeft: 12, paddingRight: 6, height: 76, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow]}
            >
              <IconTile size={48} tint={TINTS[i % TINTS.length]}>
                <UtensilsCrossed size={22} color={C.ink} />
              </IconTile>
              <View style={{ flex: 1, gap: 4 }}>
                <T style={{ fontWeight: '600' }} numberOfLines={1}>
                  {b.title || b.restaurant || 'บิลไม่มีชื่อ'}
                </T>
                <T style={{ color: C.muted, fontSize: 12 }} numberOfLines={1}>
                  {b.date || 'ยังไม่ใส่วันที่'}
                </T>
              </View>
              <T style={{ fontWeight: '700' }}>{isForeign(b.currency) ? `${currencyInfo(b.currency.code).symbol}${fmt(s.grandTotal)}` : fmt(s.grandTotal)}</T>
              {canDelete ? (
                <IconButton label={`ลบบิล ${b.title || ''}`} onPress={openDelete} size={40} bg={C.surface}>
                  <Trash2 size={18} color={C.muted} />
                </IconButton>
              ) : (
                <View style={{ width: 40 }} />
              )}
            </Pressable>
            </Fragment>
          );
        })}
      </ScrollView>
      {store.companion === 'hidden' ? (
        <Pressable accessibilityRole="button" onPress={() => store.setCompanion('normal')} style={{ position: 'absolute', right: 16, bottom: 24, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.accentSoft, justifyContent: 'center' }}>
          <T style={{ color: C.accentInk, fontSize: 13 }}>เรียกนังหนูกลับมา</T>
        </Pressable>
      ) : null}
      <Companion bottom={24} level={level} mood={store.flash ? store.flashMood : 'idle'} say={store.flash ?? 'วันนี้กินอะไรมา~ สแกนใบเสร็จให้หนูดูหน่อย'} />
    </SafeAreaView>
  );
}
