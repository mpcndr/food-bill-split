/**
 * แท็บบิล (หน้าแรก)
 * - การ์ดใหญ่ (v6): ผู้ใช้ใหม่ = กระดาษ "บิลแรกของคุณ" 3 ขั้น + ปุ่มถ่ายใบเสร็จแรก, มีคนค้าง = ยอดรอเก็บกับวงความคืบหน้า,
 *   ไม่มีใครค้าง = ยอดเดือนนี้ + เก็บครบทุกบิลแล้ว
 * - ทวง: ส่งข้อความหาคนนั้นคนเดียว แล้วต่อด้วยรูปทวง (QR ใส่ยอดไว้แล้ว) ถ้ามีพร้อมเพย์
 * - ใครยังไม่โอน: ทุกบิลรวมกัน ให้นังหนูทวง (ส่งข้อความหาคนนั้นคนเดียว) หรือกดว่าได้รับแล้ว
 * - บิลล่าสุด: ป้ายบอกว่าบิลถึงขั้นไหน หารอยู่ / ยังไม่ส่งยอด / รอเก็บ 1/3 / เก็บครบ
 * เริ่มบิลใหม่จากปุ่มกลางของแถบเมนู ตั้งค่าและเวอร์ชันอยู่แท็บฉัน
 */
import { useEffect, useRef, useState, Fragment } from 'react';
import { Alert, Image, Pressable, ScrollView, Share, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bell, Camera, Check, ChevronRight, Receipt, UserPlus, Wallet } from 'lucide-react-native';
import { computeSplit, currencyInfo, isForeign, type BillStage } from '@bill/shared';
import { sortedBills, usePayChannel, useStore } from '../../src/store';
import { Button, IconTile, SectionTitle, T, Avatar } from '../../src/components/ui';
import { NagCard } from '../../src/components/NagCard';
import { BillFinish } from '../../src/components/BillFinish';
import { MONO } from '../../src/fonts';
import { Companion, mascotSource, type Mood } from '../../src/components/Companion';
import { Dashed, ProgressRing, ReceiptCard } from '../../src/components/Receipt';
import { splitInThb, tierFor, useWealth } from '../../src/companion';
import { nagText, progressOf, useOwed, type OwedRow } from '../../src/collect';
import { C, fmt, ON_DARK, R, shadow, TAG, TINTS } from '../../src/theme';

/** สามขั้นบนกระดาษ "บิลแรกของคุณ" ของผู้ใช้ใหม่ */
const FIRST_STEPS = [
  { title: 'ถ่ายใบเสร็จ', sub: 'หนูอ่านรายการกับราคาให้ บิลยาวถ่ายต่อเป็นช่วงได้' },
  { title: 'แตะว่าใครหารอะไร', sub: 'ค่าบริการ VAT ส่วนลด หารตามสัดส่วนให้เอง' },
  { title: 'ส่งยอดเข้าไลน์', sub: 'ใครยังไม่โอน หนูช่วยทวงแบบไม่ประจาน' },
];

const STAGE_TAG: Record<BillStage, { bg: string; fg: string }> = {
  items: { bg: C.soft, fg: C.muted },
  split: { bg: C.soft, fg: C.muted },
  send: { bg: C.accentSoft, fg: C.accentInk },
  collect: { bg: TAG.collectBg, fg: TAG.collectInk },
  done: { bg: TAG.doneBg, fg: TAG.doneInk },
};

export default function Home() {
  const store = useStore();
  const pay = usePayChannel();
  /** the bill whose last person was just marked as paid: ask for stars once the undo card is gone */
  const [finished, setFinished] = useState<string | null>(null);
  const bills = sortedBills(store.bills);
  const wealth = useWealth();
  const level = tierFor(wealth).name;
  const owed = useOwed();
  const [react, setReact] = useState<{ say: string; mood: Mood } | null>(null);
  /** just marked as paid: the card stays a moment with only "ยกเลิก", then leaves the list */
  const [justPaid, setJustPaid] = useState<OwedRow | null>(null);
  /** the nag picture being made (drawn off screen) */
  const [nagRow, setNagRow] = useState<OwedRow | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- native view handle for view-shot
  const nagShot = useRef<any>(null);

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

  const startBill = (how: 'camera' | 'manual') => {
    const b = store.createBill();
    router.push({ pathname: '/bill/[id]', params: { id: b.id } });
    if (how === 'camera') router.push({ pathname: '/bill/[id]/scan', params: { id: b.id } });
    else router.push({ pathname: '/bill/[id]/people', params: { id: b.id } });
  };
  const flashBack = (say: string, mood: Mood) => {
    setReact({ say, mood });
    setTimeout(() => setReact(null), 3500);
  };
  const nag = async (row: OwedRow) => {
    const res = await Share.share({ message: nagText(row, pay.promptpay ?? '', store.myName, store.mascot.nag) }).catch(() => null);
    if (!res || res.action === Share.dismissedAction) return;
    flashBack(`ไปทวง${row.name}ให้แล้วน้า~\nแบบน่ารัก ๆ ไม่ประจาน`, 'collect');
    // ต่อด้วยรูปทวง (QR ใส่ยอดของคนนั้น) ถ้ามีพร้อมเพย์หรือ QR ธนาคาร
    if (!pay.kind) return;
    Alert.alert('ส่งรูปทวงต่อไหม', `รูปมี QR ใส่ยอด ${fmt(row.amount)} บาทไว้แล้ว ${row.name}สแกนจ่ายได้เลย`, [
      { text: 'ไม่ต้อง', style: 'cancel' },
      { text: 'ส่งรูป', onPress: () => void nagPicture(row) },
    ]);
  };
  const nagPicture = async (row: OwedRow) => {
    if (!(await Sharing.isAvailableAsync())) return;
    setNagRow(row);
    try {
      // let the picture render for this person before taking it
      await new Promise((r) => setTimeout(r, 150));
      const uri = await captureRef(nagShot, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: `ส่งรูปทวงให้ ${row.name}` });
    } catch {
      Alert.alert('ทำรูปไม่ได้', 'ข้อความทวงส่งไปแล้ว ลองส่งรูปใหม่อีกทีนะ');
    } finally {
      setNagRow(null);
    }
  };
  const markPaid = (row: OwedRow) => {
    store.updateBill(row.billId, (b) => ({ ...b, paidAt: { ...(b.paidAt ?? {}), [row.personId]: new Date().toISOString() } }));
    setJustPaid(row);
    setTimeout(() => setJustPaid((j) => (j === row ? null : j)), 4000);
    if (!owed.rows.some((r) => r !== row && r.billId === row.billId)) setFinished(row.billId);
    const left = owed.rows.length - 1;
    flashBack(left > 0 ? `${row.name} โอนแล้ว เย้~\nเหลือเก็บอีก ${left} คน` : `${row.name} โอนแล้ว ครบทุกคนแล้ว~\nพี่ไม่ต้องตามใครแล้วนะ`, 'cheer');
  };
  const undoPaid = (row: OwedRow) => {
    store.updateBill(row.billId, (b) => {
      const { [row.personId]: _gone, ...rest } = b.paidAt ?? {};
      return { ...b, paidAt: rest };
    });
    setFinished(null);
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

  const owedNames = [...new Set(owed.rows.map((r) => r.name))];
  const allCollected = !owed.rows.length && owed.debtors > 0;
  const say =
    store.flash ??
    (owed.rows.length
      ? `${owedNames.slice(0, 2).join('กับ')}${owedNames.length > 2 ? ` และอีก ${owedNames.length - 2} คน` : ''} ยังไม่โอนน้า\n${store.nagAsked === now.toDateString() ? 'อยากทวงเมื่อไหร่บอกหนูน้า' : 'ให้หนูไปทวงไหม~'}`
      : !bills.length
        ? 'ยังไม่มีบิลเลย~ ถ่ายใบเสร็จแรกให้หนูดูหน่อย'
        : allCollected
          ? 'ไม่มีใครค้างเลย เก่งมาก~ วันนี้ไปไหนกันดี'
          : 'วันนี้มีอะไรให้หารไหม~ กดปุ่มกล้องตรงกลางได้เลย');

  // ค้างเกิน 3 วัน: นังหนูอาสาทวงคนที่ค้างนานสุดให้ วันละครั้ง
  const oldest = owed.rows[0];
  const askNag = !react && !store.flash && store.mascot.nag && store.companion === 'normal' && oldest && oldest.days >= 3 && store.nagAsked !== now.toDateString() ? oldest : null;
  const nagActions = askNag
    ? [
        { label: 'ไว้ก่อน', onPress: store.markNagAsked },
        {
          label: 'ทวงเลย',
          primary: true,
          onPress: () => {
            store.markNagAsked();
            void nag(askNag);
          },
        },
      ]
    : undefined;

  const mascot = <Companion perch actions={nagActions} level={level} mood={react ? react.mood : store.flash ? store.flashMood : owed.rows.length ? 'collect' : allCollected ? 'cheer' : 'idle'} say={react ? react.say : askNag ? `${askNag.name} ค้างมา ${askNag.days} วันแล้ว\nให้หนูทวงให้ไหม พี่ไม่ต้องพูดเอง` : say} />;

  const tagFor = (stage: BillStage, paid: number, debtors: number, closed: boolean) =>
    stage === 'items' ? 'ยังไม่มีรายการ' : stage === 'split' ? 'หารอยู่' : stage === 'send' ? 'ยังไม่ส่งยอด' : stage === 'collect' ? (debtors ? `รอเก็บ ${paid}/${debtors}` : 'ส่งแล้ว') : closed ? 'ปิดจ็อบ' : 'รอปิดจ็อบ';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150, gap: 16 }}>
        <View>
          <T style={{ color: C.muted, fontSize: 13 }}>{store.myName ? `สวัสดี ${store.myName}` : 'ขอทาน'}</T>
          <T style={{ fontSize: 26, fontWeight: '700' }}>วันนี้หารกับใครดี</T>
        </View>

        {/* V8 แบบ 2: ยังไม่มีช่องทางรับเงิน เตือนจนกว่าจะใส่ "ไว้ก่อน" แล้ววันนี้ไม่เตือนอีก */}
        {store.tutorialSeen && !pay.kind && store.payCardSnooze !== new Date().toDateString() ? (
          <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1.5, borderColor: C.accentSoft }, shadow]}>
            {store.companion !== 'hidden' ? <Image source={mascotSource('beg')} resizeMode="contain" accessible={false} style={{ width: 64, height: 60 }} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontSize: 15, fontWeight: '500' }}>ใส่ช่องทางรับเงินก่อนน้า</T>
              <T style={{ fontSize: 12, color: C.muted }}>ไม่งั้นพี่เป็นคนออกเงินในบิลไม่ได้ เพื่อนไม่รู้จะโอนไปไหน</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <Pressable accessibilityRole="button" onPress={() => router.push('/payout')} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: C.strong, justifyContent: 'center' }}>
                  <T style={{ color: C.onStrong, fontSize: 14, fontWeight: '500' }}>ใส่เลย</T>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={store.snoozePayCard} style={{ minHeight: 40, paddingHorizontal: 10, justifyContent: 'center' }}>
                  <T style={{ color: C.muted, fontSize: 13 }}>ไว้ก่อน</T>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}

        {/* v6: หน้าแรกมี 3 สภาพ ผู้ใช้ใหม่ = กระดาษ "บิลแรกของคุณ", มีคนค้าง = ยอดรอเก็บ, ไม่มีใครค้าง = ยอดเดือนนี้ */}
        {!bills.length ? (
          <>
            <ReceiptCard color={C.surface} style={[{ marginTop: store.companion === 'hidden' ? 0 : 30 }, shadow]} perch={mascot}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingRight: store.companion === 'hidden' ? 0 : 60 }}>
                <T style={{ fontSize: 18, fontWeight: '500' }}>บิลแรกของคุณ</T>
              </View>
              <T style={{ fontSize: 13, fontWeight: '300', color: C.muted }}>หารแบบนี้ ไม่ต้องกดเครื่องคิดเลข</T>
              <Dashed />
              <View style={{ gap: 12 }}>
                {FIRST_STEPS.map((st, i) => (
                  <View key={st.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                    <T style={[MONO, { width: 24, fontSize: 15, fontWeight: '500', color: C.strong }]}>{`0${i + 1}`}</T>
                    <View style={{ flex: 1 }}>
                      <T style={{ fontSize: 15 }}>{st.title}</T>
                      <T style={{ fontSize: 12, fontWeight: '300', color: C.muted }}>{st.sub}</T>
                    </View>
                  </View>
                ))}
              </View>
              <Dashed style={{ marginVertical: 14 }} />
              <Button label="ถ่ายใบเสร็จแรก" icon={<Camera size={20} color={C.onStrong} />} onPress={() => startBill('camera')} style={{ minHeight: 52 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 6 }}>
                <T style={{ fontSize: 13, fontWeight: '300', color: C.muted }}>ไม่มีใบเสร็จก็ได้ </T>
                <Pressable accessibilityRole="button" onPress={() => startBill('manual')} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <T style={{ fontSize: 13, color: C.accentInk, textDecorationLine: 'underline' }}>กรอกเอง</T>
                </Pressable>
              </View>
            </ReceiptCard>
          </>
        ) : (
          <ReceiptCard color={C.strong} style={{ marginTop: store.companion === 'hidden' ? 0 : 30 }} perch={mascot}>
            {owed.rows.length ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ color: ON_DARK.muted, fontSize: 14 }}>รอเก็บเงินอยู่</T>
                    <T style={{ color: C.onStrong, fontSize: 34, fontWeight: '500', fontVariant: ['tabular-nums'] }}>{fmt(owed.total)} ฿</T>
                  </View>
                  <ProgressRing done={owed.paid} total={owed.debtors} bg={C.strong} />
                </View>
                <Dashed color={ON_DARK.line} />
                {/* รายชื่อคนค้างอยู่ในการ์ด "ใครยังไม่โอน" ข้างล่างแล้ว ตรงนี้บอกแค่จำนวน */}
                <T style={{ color: ON_DARK.muted, fontSize: 14 }}>
                  {owedNames.length} คน จาก {owed.bills} บิล
                </T>
              </>
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ color: ON_DARK.muted, fontSize: 14 }}>เดือนนี้หารไป</T>
                    <T style={{ color: C.onStrong, fontSize: 34, fontWeight: '500', fontVariant: ['tabular-nums'] }}>{fmt(monthTotal)} ฿</T>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <T style={{ color: C.onStrong, fontWeight: '500' }}>{thisMonth.length} บิล</T>
                    <T style={{ color: ON_DARK.muted, fontSize: 13 }}>{friends} คน</T>
                  </View>
                </View>
                {owed.debtors > 0 ? (
                  <>
                    <Dashed color={ON_DARK.line} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}>
                        <Check size={13} color={C.onStrong} strokeWidth={3} />
                      </View>
                      <T style={{ color: C.onStrong, fontSize: 14, flex: 1 }}>เก็บครบทุกบิลแล้ว</T>
                      <T style={{ color: ON_DARK.muted, fontSize: 13 }}>
                        {owed.paid}/{owed.debtors} คน
                      </T>
                    </View>
                  </>
                ) : null}
              </>
            )}
          </ReceiptCard>
        )}

        {/* เข้าบิลของเพื่อน: อยู่หน้าแรกเสมอ */}
        <Pressable accessibilityRole="button" onPress={() => router.push('/join')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.accentSoft, borderRadius: 20, padding: 10, paddingHorizontal: 14, minHeight: 60, opacity: pressed ? 0.85 : 1 })}>
          <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
            <UserPlus size={20} color={C.accentInk} />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 15 }}>เข้าบิลของเพื่อน</T>
            <T style={{ fontSize: 12, fontWeight: '300', color: C.accentInk }}>ใส่รหัส 6 ตัวที่เพื่อนส่งมา</T>
          </View>
          <ChevronRight size={18} color={C.accentInk} />
        </Pressable>
        {(owed.rows.length > 0 || justPaid) && (
          <View style={{ gap: 8 }}>
            <SectionTitle icon={<Wallet size={16} color={C.accentInk} />} title="ใครยังไม่โอน" right={`${owedNames.length} คน`} />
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

        {bills.length ? <SectionTitle icon={<Receipt size={16} color={C.accentInk} />} title="บิลล่าสุด" right={`${bills.length} บิล`} /> : null}
        {bills.map((b, i) => {
          const s = computeSplit(b);
          const p = progressOf(b, store.perms[b.id], store.myName);
          const tag = STAGE_TAG[p.stage === 'done' && !b.closedAt ? 'collect' : p.stage];
          const canDelete = !!store.perms[b.id]?.bill.delete;
          const openDelete = () => router.push({ pathname: '/bill/[id]/delete', params: { id: b.id } });
          return (
            <Fragment key={b.id}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/bill/[id]', params: { id: b.id } })}
                onLongPress={() => (canDelete ? openDelete() : undefined)}
                accessibilityHint={canDelete ? 'กดค้างเพื่อลบบิล' : undefined}
                accessibilityActions={canDelete ? [{ name: 'delete', label: 'ลบบิล' }] : undefined}
                onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'delete' ? openDelete() : undefined)}
                style={[{ backgroundColor: C.surface, borderRadius: 20, paddingLeft: 12, paddingRight: 16, minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12 }, shadow]}
              >
                <IconTile size={48} tint={TINTS[i % TINTS.length]}>
                  <Receipt size={22} color={C.ink} />
                </IconTile>
                <View style={{ flex: 1, gap: 4, paddingVertical: 10 }}>
                  <T style={{ fontWeight: '600' }} numberOfLines={1}>
                    {b.title || b.restaurant || 'บิลไม่มีชื่อ'}
                  </T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ backgroundColor: tag.bg, borderRadius: R.pill, paddingHorizontal: 8, paddingVertical: 1 }}>
                      <T style={{ color: tag.fg, fontSize: 12, fontWeight: '600' }}>{tagFor(p.stage, p.paid, p.debtors, !!b.closedAt)}</T>
                    </View>
                    <T style={{ color: C.muted, fontSize: 12, flex: 1 }} numberOfLines={1}>
                      {b.date ? b.date.split(' ')[0] : ''}
                    </T>
                  </View>
                </View>
                <T style={{ fontWeight: '700' }}>{isForeign(b.currency) ? `${currencyInfo(b.currency.code).symbol}${fmt(s.billTotal)}` : fmt(s.billTotal)}</T>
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

      {finished ? <BillFinish billId={finished} delay={4300} /> : null}

      {/* รูปทวงที่จะส่ง วาดไว้นอกจอ */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }}>
        {nagRow ? (
          <NagCard
            shotRef={nagShot}
            row={nagRow}
            where={(() => {
              const b = store.bills[nagRow.billId];
              return b ? [b.restaurant, b.date.split(' ')[0]].filter(Boolean).join(', ') : '';
            })()}
            promptpay={pay.promptpay}
            qrImage={pay.qrImage}
            qrData={pay.qrData}
            payee={store.myName || null}
            cute={store.mascot.nag}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}
