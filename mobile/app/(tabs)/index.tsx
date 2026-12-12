/**
 * แท็บบิล (หน้าแรก)
 * - การ์ดใหญ่: ถ้ามีคนยังไม่โอน โชว์ยอดรอเก็บกับวงความคืบหน้า ไม่มีก็โชว์ยอดเดือนนี้
 * - ใครยังไม่โอน: ทุกบิลรวมกัน ให้นังหนูทวง (ส่งข้อความหาคนนั้นคนเดียว) หรือกดว่าได้รับแล้ว
 * - บิลล่าสุด: ป้ายบอกว่าบิลถึงขั้นไหน หารอยู่ / ยังไม่ส่งยอด / รอเก็บ 1/3 / เก็บครบ
 * เริ่มบิลใหม่จากปุ่มกลางของแถบเมนู ตั้งค่าและเวอร์ชันอยู่แท็บฉัน
 */
import { useEffect, useState, Fragment } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, Check, Coins, Receipt, ScanLine, Trash2, UtensilsCrossed, Wallet } from 'lucide-react-native';
import { computeSplit, currencyInfo, isForeign, type BillStage } from '@bill/shared';
import { sortedBills, useStore } from '../../src/store';
import { IconButton, IconTile, SectionTitle, T, Avatar } from '../../src/components/ui';
import { Companion, type Mood } from '../../src/components/Companion';
import { nextTier, splitInThb, tierFor, useWealth } from '../../src/companion';
import { nagText, progressOf, useOwed, type OwedRow } from '../../src/collect';
import { C, fmt, fmtShort, ON_DARK, R, shadow, TAG, TINTS } from '../../src/theme';

const STAGE_TAG: Record<BillStage, { bg: string; fg: string }> = {
  items: { bg: C.soft, fg: C.muted },
  split: { bg: C.soft, fg: C.muted },
  send: { bg: C.accentSoft, fg: C.accentInk },
  collect: { bg: TAG.collectBg, fg: TAG.collectInk },
  done: { bg: TAG.doneBg, fg: TAG.doneInk },
};

export default function Home() {
  const store = useStore();
  const bills = sortedBills(store.bills);
  const wealth = useWealth();
  const level = tierFor(wealth).name;
  const owed = useOwed();
  const [react, setReact] = useState<{ say: string; mood: Mood } | null>(null);
  /** just marked as paid: the card stays a moment with only "ยกเลิก", then leaves the list */
  const [justPaid, setJustPaid] = useState<OwedRow | null>(null);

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

  if (!store.ready) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} />;

  const flashBack = (say: string, mood: Mood) => {
    setReact({ say, mood });
    setTimeout(() => setReact(null), 3500);
  };
  const nag = async (row: OwedRow) => {
    const res = await Share.share({ message: nagText(row, store.payout, store.myName) }).catch(() => null);
    if (res && res.action !== Share.dismissedAction) flashBack(`ไปทวง${row.name}ให้แล้วน้า~\nแบบน่ารัก ๆ ไม่ประจาน`, 'collect');
  };
  const markPaid = (row: OwedRow) => {
    store.updateBill(row.billId, (b) => ({ ...b, paidAt: { ...(b.paidAt ?? {}), [row.personId]: new Date().toISOString() } }));
    setJustPaid(row);
    setTimeout(() => setJustPaid((j) => (j === row ? null : j)), 4000);
    flashBack(`${row.name} โอนแล้ว เย้~\nเหลือเก็บอีก ${Math.max(0, owed.rows.length - 1)} คน`, 'cheer');
  };
  const undoPaid = (row: OwedRow) => {
    store.updateBill(row.billId, (b) => {
      const { [row.personId]: _gone, ...rest } = b.paidAt ?? {};
      return { ...b, paidAt: rest };
    });
    setJustPaid(null);
    setReact(null);
  };

  // ภาพรวมเดือนนี้ เมื่อไม่มีใครค้าง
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
  const collectedShare = owed.debtors ? owed.paid / owed.debtors : 0;

  const owedNames = [...new Set(owed.rows.map((r) => r.name))];
  const say = store.flash ?? (owed.rows.length ? `${owedNames.slice(0, 2).join('กับ')}${owedNames.length > 2 ? ` และอีก ${owedNames.length - 2} คน` : ''} ยังไม่โอนน้า\nให้หนูไปทวงไหม~` : bills.length ? 'วันนี้กินอะไรมา~ กดปุ่มกล้องตรงกลางได้เลย' : 'กดปุ่มกล้องตรงกลาง ถ่ายใบเสร็จแรกกัน~');

  const tagFor = (stage: BillStage, paid: number, debtors: number) =>
    stage === 'items' ? 'ยังไม่มีรายการ' : stage === 'split' ? 'หารอยู่' : stage === 'send' ? 'ยังไม่ส่งยอด' : stage === 'collect' ? (debtors ? `รอเก็บ ${paid}/${debtors}` : 'ส่งแล้ว') : 'เก็บครบ';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150, gap: 16 }}>
        <View>
          <T style={{ color: C.muted, fontSize: 13 }}>{store.myName ? `สวัสดี ${store.myName}` : 'ขอทาน'}</T>
          <T style={{ fontSize: 26, fontWeight: '700' }}>วันนี้หารกับใครดี</T>
        </View>

        {owed.rows.length ? (
          <View style={{ backgroundColor: C.strong, borderRadius: R.xl, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ flex: 1 }}>
              <T style={{ color: ON_DARK.muted, fontSize: 13 }}>รอเก็บเงินอยู่</T>
              <T style={{ color: C.onStrong, fontSize: 30, fontWeight: '700' }}>{fmt(owed.total)} ฿</T>
              <T style={{ color: ON_DARK.muted, fontSize: 13 }}>
                {owedNames.length} คน จาก {owed.bills} บิล
              </T>
            </View>
            {/* collected so far, as a ring: paid / everyone who owed */}
            <View accessibilityLabel={`เก็บแล้ว ${owed.paid} จาก ${owed.debtors} คน`} style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: ON_DARK.track, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${Math.round(collectedShare * 100)}%`, backgroundColor: C.coin }} />
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.strong, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ color: C.onStrong, fontSize: 13, fontWeight: '600' }}>
                  {owed.paid}/{owed.debtors}
                </T>
              </View>
            </View>
          </View>
        ) : (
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
                <T style={{ color: C.onStrong, fontSize: 13, flex: 1 }}>นังหนู ชุด{tier.name}</T>
                <T style={{ color: ON_DARK.muted, fontSize: 12 }}>{next ? `อีก ${fmtShort(Math.ceil((next.min - wealth) * 100) / 100)} ฿ ได้ชุด${next.name}` : 'ชุดสุดท้ายแล้ว'}</T>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: ON_DARK.track, overflow: 'hidden' }}>
                <View style={{ width: `${Math.max(4, progress * 100)}%`, height: 8, borderRadius: 4, backgroundColor: C.coin }} />
              </View>
            </View>
          </View>
        )}

        {(owed.rows.length > 0 || justPaid) && (
          <View style={{ gap: 8 }}>
            <SectionTitle icon={<Wallet size={16} color={C.accentInk} />} title="ใครยังไม่โอน" right={`${owed.rows.length} รายการ`} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4, paddingRight: 8 }}>
              {justPaid ? (
                <View key="just-paid" style={{ width: 168, backgroundColor: C.accentSoft, borderRadius: R.lg, padding: 12, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar name={justPaid.name} size={30} />
                    <T style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
                      {justPaid.name}
                    </T>
                  </View>
                  <T style={{ fontSize: 20, fontWeight: '600', color: C.muted, textDecorationLine: 'line-through' }}>{fmt(justPaid.amount)} ฿</T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Check size={14} color={C.ok} />
                    <T style={{ color: C.ok, fontSize: 12, fontWeight: '600' }}>ได้รับแล้ว</T>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`ยกเลิก ยังไม่ได้รับจาก ${justPaid.name}`} onPress={() => undoPaid(justPaid)} style={{ minHeight: 36, borderRadius: R.pill, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ fontSize: 13 }}>ยกเลิก</T>
                  </Pressable>
                </View>
              ) : null}
              {owed.rows.map((r) => (
                <View key={`${r.billId}-${r.personId}`} style={[{ width: 168, backgroundColor: C.surface, borderRadius: R.lg, padding: 12, gap: 6 }, shadow]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar name={r.name} size={30} />
                    <T style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
                      {r.name}
                    </T>
                  </View>
                  <T style={{ fontSize: 20, fontWeight: '600' }}>{fmt(r.amount)} ฿</T>
                  <T style={{ color: C.muted, fontSize: 12 }} numberOfLines={1}>
                    {r.billTitle}, {r.days ? `${r.days} วันแล้ว` : 'วันนี้'}
                  </T>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`ให้นังหนูทวง ${r.name}`} onPress={() => void nag(r)} style={{ flex: 1, minHeight: 36, borderRadius: R.pill, backgroundColor: C.soft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                      <Bell size={14} color={C.ink} />
                      <T style={{ fontSize: 13 }}>ทวง</T>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`ได้รับเงินจาก ${r.name} แล้ว`} onPress={() => markPaid(r)} style={{ flex: 1, minHeight: 36, borderRadius: R.pill, backgroundColor: C.accentSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                      <Check size={14} color={C.accentInk} />
                      <T style={{ fontSize: 13, color: C.accentInk }}>ได้แล้ว</T>
                    </Pressable>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        <SectionTitle icon={<Receipt size={16} color={C.accentInk} />} title="บิลล่าสุด" right={bills.length ? `${bills.length} บิล` : undefined} />
        {!bills.length ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/start')} style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.border, borderRadius: R.lg, padding: 20, alignItems: 'center', gap: 10 }}>
            <IconTile size={52} tint={TINTS[0]}>
              <ScanLine size={24} color={C.ink} />
            </IconTile>
            <T style={{ color: C.muted, textAlign: 'center' }}>ยังไม่มีบิล กดปุ่มกล้องตรงกลางเพื่อเริ่มบิลแรก</T>
          </Pressable>
        ) : null}
        {bills.map((b, i) => {
          const s = computeSplit(b);
          const p = progressOf(b, store.perms[b.id], store.myName);
          const tag = STAGE_TAG[p.stage];
          const canDelete = !!store.perms[b.id]?.bill.delete;
          const openDelete = () => router.push({ pathname: '/bill/[id]/delete', params: { id: b.id } });
          return (
            <Fragment key={b.id}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/bill/[id]', params: { id: b.id } })}
                onLongPress={() => (canDelete ? openDelete() : undefined)}
                style={[{ backgroundColor: C.surface, borderRadius: 20, paddingLeft: 12, paddingRight: 6, minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow]}
              >
                <IconTile size={48} tint={TINTS[i % TINTS.length]}>
                  <UtensilsCrossed size={22} color={C.ink} />
                </IconTile>
                <View style={{ flex: 1, gap: 4, paddingVertical: 10 }}>
                  <T style={{ fontWeight: '600' }} numberOfLines={1}>
                    {b.title || b.restaurant || 'บิลไม่มีชื่อ'}
                  </T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ backgroundColor: tag.bg, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 1 }}>
                      <T style={{ color: tag.fg, fontSize: 12, fontWeight: '600' }}>{tagFor(p.stage, p.paid, p.debtors)}</T>
                    </View>
                    <T style={{ color: C.muted, fontSize: 12, flex: 1 }} numberOfLines={1}>
                      {b.date ? b.date.split(' ')[0] : ''}
                    </T>
                  </View>
                </View>
                <T style={{ fontWeight: '700' }}>{isForeign(b.currency) ? `${currencyInfo(b.currency.code).symbol}${fmt(s.billTotal)}` : fmt(s.billTotal)}</T>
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
        <Pressable accessibilityRole="button" onPress={() => store.setCompanion('normal')} style={{ position: 'absolute', right: 16, bottom: 16, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.accentSoft, justifyContent: 'center' }}>
          <T style={{ color: C.accentInk, fontSize: 13 }}>เรียกนังหนูกลับมา</T>
        </Pressable>
      ) : null}
      <Companion bottom={16} level={level} mood={react ? react.mood : store.flash ? store.flashMood : owed.rows.length ? 'collect' : 'idle'} say={react ? react.say : say} />
    </SafeAreaView>
  );
}
