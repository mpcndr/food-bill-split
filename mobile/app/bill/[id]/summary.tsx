import { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, CircleCheck, HandCoins, QrCode, Share2, Wallet } from 'lucide-react-native';
import { computeSplit, currencyInfo, formatPromptPayId, isForeign, payerOf, personOf, roundUpForTip, toThb } from '@bill/shared';
import { notAllowed, useBill, usePayChannel, useStore } from '../../../src/store';
import { Avatar, Button, Card, Header, IconButton, Pill, T } from '../../../src/components/ui';
import { Companion, COMPANION_BOTTOM, type Mood } from '../../../src/components/Companion';
import { PayCard } from '../../../src/components/PayCard';
import { BillFinish } from '../../../src/components/BillFinish';
import { countOpen, tierFor, useCheeky, useWealth } from '../../../src/companion';
import { C, fmt, R, shadow } from '../../../src/theme';

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  const wealth = useWealth();
  const [sharing, setSharing] = useState(false);
  const channel = usePayChannel();
  /** เปิดรายชื่อให้เลือกคนออกเงิน */
  const [picking, setPicking] = useState(false);
  /** picture for one person only (share from their card) */
  const [only, setOnly] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- native view handle for view-shot
  const card = useRef<any>(null);
  // In baht: a foreign-currency bill is converted per person here, so tips, the LINE text and the
  // PromptPay QR all work in baht. The bill itself keeps the receipt's currency.
  const original = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  const split = useMemo(() => {
    if (!bill || !original || !isForeign(bill.currency)) return original;
    const people = original.people.map((p) => ({ ...p, total: toThb(p.total, bill.currency) }));
    return { ...original, people, grandTotal: Math.round(people.reduce((a, p) => a + p.total, 0) * 100) / 100 };
  }, [bill, original]);
  // cheeky poses (once a day each): totals that don't add up, or opening the same summary again and again
  const addsUp = !!split && split.issues.every((i) => i.level === 'info');
  const opens = useMemo(() => countOpen(`summary:${id}`), [id]);
  const laugh = useCheeky('laugh', !!split && !addsUp);
  const eyeroll = useCheeky('eyeroll', !!split && addsUp && opens >= 3);
  if (!bill || !split) return null;

  const needsRate = !!bill.currency && bill.currency.code !== 'THB' && !(bill.currency.rate > 0);
  const cur = isForeign(bill.currency) ? currencyInfo(bill.currency.code) : null;
  const tip = roundUpForTip(split, bill.tipBy ?? {});
  const tipById = new Map(tip.rows.map((r) => [r.personId, r]));
  const name = (pid: string) => bill.people.find((p) => p.id === pid)?.name ?? '';
  const level = tierFor(wealth);
  const clean = split.issues.every((i) => i.level === 'info');

  /** "นี่คือฉัน" — the server checks it is really you and that you haven't picked someone else. */
  const claim = (pid: string) =>
    perms?.people[pid]?.claim ? update((b) => ({ ...b, people: b.people.map((p) => (p.id === pid ? { ...p, userId: perms.userId } : p)) })) : notAllowed(perms, 'claim');

  /**
   * เลิกให้ปัดเศษเป็นทิปแล้ว (เงินไปค้างที่คนออกเงิน ไม่ถึงนังหนู) บิลเก่าที่ปัดไว้ยังคิดยอดเดิม
   * เพราะส่งยอดให้เพื่อนไปแล้ว เจ้าตัวเอาออกเองได้
   */
  const dropRounding = (pid: string) =>
    update((b) => ({ ...b, tipBy: Object.fromEntries(Object.entries(b.tipBy ?? {}).filter(([k]) => k !== pid)) }));

  /** จานที่ยังไม่มีคนกิน: ถามก่อนส่งยอดให้เพื่อน */
  const uneaten = bill.splitMode === 'by-item' ? (original?.items.filter((i) => !i.ok && i.totalPortions === 0).length ?? 0) : 0;
  const beforeSend = (send: () => void) => {
    if (!uneaten) return send();
    Alert.alert(`ยังมี ${uneaten} จานไม่มีคนกิน`, 'ถ้าส่งตอนนี้ ยอดของแต่ละคนอาจไม่ครบ', [
      { text: 'กลับไปเลือก', style: 'cancel', onPress: () => router.back() },
      { text: 'ส่งเลย', onPress: send },
    ]);
  };

  const markSent = () => {
    // the group got the amounts: the bill moves on to collecting (owner or payer)
    if ((perms?.role === 'owner' || perms?.bill.collector) && !bill.sentAt) update((b) => ({ ...b, sentAt: new Date().toISOString() }));
  };

  // เงินทุกคนโอนให้คนออกเงิน QR ในรูปเป็นของเครื่องนี้ จึงใส่เฉพาะเมื่อเราเป็นคนออกเงิน
  const payerId = payerOf(bill, perms?.userId, store.myName);
  const payer = bill.people.find((p) => p.id === payerId);
  const iPaid = !!payer && payer.id === personOf(bill, perms?.userId, store.myName);
  const closed = !!bill.closedAt;
  const pay = iPaid ? channel : { kind: null, promptpay: null, qrImage: null, qrData: null };
  const canPick = !!perms?.bill.edit && !Object.keys(bill.paidAt ?? {}).length;
  const pickPayer = (pid: string) => {
    update((b) => ({ ...b, payerId: pid }));
    setPicking(false);
  };
  const payRows = split.people.map((p) => ({ id: p.personId, name: name(p.personId), amount: tipById.get(p.personId)?.pay ?? p.total, payer: p.personId === payerId }));

  /** ส่งครั้งเดียวจบ: รูปเดียวมีทั้งยอดของทุกคน (หรือของคนเดียว) และ QR */
  const send = async (onlyId: string | null = null) => {
    if (!payer) {
      setPicking(true);
      return Alert.alert('ใครออกเงินไปก่อน', 'เลือกก่อนนะ เพื่อนจะได้รู้ว่าต้องโอนให้ใคร');
    }
    if (iPaid && !pay.kind) {
      Alert.alert('ยังไม่ได้ใส่ช่องทางรับเงิน', 'ใส่แล้วเพื่อนสแกนจ่ายจากรูปได้เลย', [
        { text: 'ใส่เลย', onPress: () => router.push('/payout') },
        { text: 'ส่งแบบไม่มี QR', onPress: () => void sharePicture(onlyId) },
        { text: 'ยกเลิก', style: 'cancel' },
      ]);
      return;
    }
    await sharePicture(onlyId);
  };

  const sharePicture = async (onlyId: string | null) => {
    if (!(await Sharing.isAvailableAsync())) return Alert.alert('แชร์รูปไม่ได้', 'เครื่องนี้ส่งรูปจากแอปไม่ได้');
    setSharing(true);
    setOnly(onlyId);
    try {
      // let the picture re-render for one person before taking it
      await new Promise((r) => setTimeout(r, 120));
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: onlyId ? `ส่งยอดให้ ${name(onlyId)}` : 'ส่งยอดเข้าไลน์กลุ่ม' });
      if (!onlyId) markSent();
    } catch {
      Alert.alert('ทำรูปไม่ได้', 'ลองกดส่งใหม่อีกครั้งนะ');
    } finally {
      setSharing(false);
      setOnly(null);
    }
  };

  const payLabel = pay.kind === 'qr' ? 'รับเงินเข้า QR ธนาคาร' : pay.promptpay ? `รับเงินเข้าพร้อมเพย์ ${formatPromptPayId(pay.promptpay)}` : 'ยังไม่ได้ใส่ช่องทางรับเงิน';
  const mood: Mood = laugh ? 'laugh' : eyeroll ? 'eyeroll' : 'cheer';
  const say = !clean
    ? laugh
      ? 'คิกคิก ยอดไม่ตรงอ่ะ ใครพิมพ์เนี่ย~\nลองดูจุดที่หนูทำสีไว้น้า'
      : 'ยังมีจุดที่ต้องดูนิดนึงน้า'
    : eyeroll
      ? 'เปิดดูอีกแล้ว…\nยอดเท่าเดิมแหละค่ะคุณ'
      : 'ยอดตรงเป๊ะ! ส่งให้เพื่อนได้เลยน้า';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="ใครจ่ายเท่าไหร่" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 260, gap: 12 }}>
        <Card tone="ink" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <T style={{ color: C.bg, opacity: 0.8, fontSize: 12 }}>ค่าอาหารทั้งบิล {bill.people.length} คน</T>
            <T style={{ color: C.bg, fontSize: 26, fontWeight: '600' }}>{fmt(split.grandTotal)} ฿</T>
          </View>
          {clean ? (
            <View style={{ backgroundColor: C.ok, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
                <T style={{ color: C.onStrong, fontSize: 12, fontWeight: '700' }}>ตรงกับใบเสร็จ</T>
              </View>
          ) : (
            <Pill label="ต้องตรวจ" tone="pink" />
          )}
        </Card>

        {needsRate ? (
          <View style={{ backgroundColor: C.accentSoft, borderRadius: R.md, padding: 10 }}>
            <T style={{ color: C.accentInk, fontSize: 13 }}>บิลนี้เป็นเงินต่างประเทศ ใส่อัตราแลกเปลี่ยนในหน้าบิลก่อน หนูถึงคิดเป็นบาทได้</T>
          </View>
        ) : cur && original ? (
          <View style={{ backgroundColor: C.soft, borderRadius: R.md, padding: 10 }}>
            <T style={{ fontSize: 13 }}>
              บิลเป็นเงิน{cur.name} {cur.symbol}
              {fmt(original.grandTotal)} คิดเป็นบาทที่ 1 {cur.code} = {bill.currency!.rate} ฿
            </T>
          </View>
        ) : null}

        {!clean &&
          split.issues
            .filter((i) => i.level !== 'info')
            .map((i, k) => (
              <View key={k} style={{ backgroundColor: C.accentSoft, borderRadius: R.md, padding: 10 }}>
                <T style={{ color: C.accentInk, fontSize: 13 }}>{i.message}</T>
              </View>
            ))}

        <View style={[{ backgroundColor: C.surface, borderRadius: R.md, paddingHorizontal: 14, borderWidth: payer ? 0 : 1.5, borderColor: C.danger }, shadow]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`คนออกเงิน ${payer?.name ?? 'ยังไม่ได้เลือก'}`} disabled={!canPick} onPress={() => setPicking((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 }}>
            <HandCoins size={18} color={C.accentInk} />
            <T style={{ flex: 1, fontSize: 14 }} numberOfLines={1}>
              {payer ? `คนออกเงิน ${payer.name}${iPaid ? ' (ฉัน)' : ''}` : 'ใครออกเงินไปก่อน?'}
            </T>
            {canPick ? <ChevronDown size={18} color={C.accentInk} /> : null}
          </Pressable>
          {canPick && (picking || !payer) ? (
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 14 }}>
              {bill.people.map((p) => {
                const on = p.id === payerId;
                return (
                  <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => pickPayer(p.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, borderRadius: R.pill, paddingLeft: 5, paddingRight: 12, backgroundColor: on ? C.strong : C.soft }}>
                    <Avatar name={p.name} size={30} />
                    <T style={{ fontSize: 14, color: on ? C.onStrong : C.ink }}>{p.name}</T>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {payer && !iPaid && !closed ? (
            <T style={{ fontSize: 12, color: C.muted, paddingBottom: 12 }}>
              {perms?.bill.collector
                ? `${payer.name} ยังไม่ได้เข้าบิลในแอป คุณยืนยันเงินแทนไปก่อนได้`
                : `${payer.name} เป็นคนยืนยันว่าเงินเข้า และส่งรูปที่มี QR ได้จากเครื่องของเขา`}
            </T>
          ) : null}
        </View>

        {iPaid && !closed ? <Pressable
          accessibilityRole="button"
          accessibilityLabel={`ช่องทางรับเงิน ${payLabel} แตะเพื่อเปลี่ยน`}
          onPress={() => router.push('/payout')}
          style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: R.md, paddingHorizontal: 14, minHeight: 52 }, shadow]}
        >
          <Wallet size={18} color={C.accentInk} />
          <T style={{ flex: 1, fontSize: 14 }} numberOfLines={1}>
            {payLabel}
          </T>
          <T style={{ color: C.accentInk, fontSize: 14 }}>{pay.kind ? 'เปลี่ยน' : 'ใส่เลย'}</T>
        </Pressable> : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {split.people.map((p) => {
            const t = tipById.get(p.personId)!;
            const on = t.step > 0;
            return (
              <Pressable
                key={p.personId}
                accessibilityRole="button"
                accessibilityLabel={`ใบรับเงินของ ${name(p.personId)}${bill.paidAt?.[p.personId] ? ' ได้รับเงินแล้ว' : ''}`}
                onPress={() => router.push({ pathname: '/bill/[id]/receipt', params: { id: bill.id, person: p.personId } })}
                style={({ pressed }) => [{ width: '48%', backgroundColor: C.surface, borderRadius: R.lg, padding: 12, gap: 4, opacity: pressed ? 0.7 : 1 }, shadow]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 }}>
                  <View>
                    <Avatar name={name(p.personId)} size={30} />
                    {bill.paidAt?.[p.personId] ? (
                      <View style={{ position: 'absolute', right: -4, bottom: -4 }}>
                        <CircleCheck size={16} color={C.surface} fill={C.ok} />
                      </View>
                    ) : null}
                  </View>
                  <T style={{ fontWeight: '600', flex: 1 }} numberOfLines={1}>
                    {name(p.personId)}
                  </T>
                  {p.personId !== payerId && !closed ? (
                    <IconButton label={`ส่งยอดกับ QR ให้ ${name(p.personId)}`} onPress={() => beforeSend(() => void send(p.personId))} size={34} bg={C.soft}>
                      <Share2 size={16} color={C.ink} />
                    </IconButton>
                  ) : null}
                </View>
                <T style={{ fontSize: 22, fontWeight: '600' }}>{fmt(on ? t.pay : p.total)} ฿</T>
                {perms?.people[p.personId]?.claim ? (
                  <Pressable accessibilityRole="button" onPress={() => claim(p.personId)} style={{ marginTop: 4, minHeight: 34, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ fontSize: 12 }}>นี่คือฉัน</T>
                  </Pressable>
                ) : null}
                {on && t.tip > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 34 }}>
                    <T style={{ flex: 1, fontSize: 12, color: C.muted }}>{`รวมปัดเศษ ${fmt(t.tip)}`}</T>
                    {perms?.people[p.personId]?.tip ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`เอาปัดเศษของ ${name(p.personId)} ออก`} hitSlop={8} onPress={() => dropRounding(p.personId)} style={{ minHeight: 34, justifyContent: 'center' }}>
                        <T style={{ fontSize: 12, color: C.accentInk }}>เอาออก</T>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Companion bottom={COMPANION_BOTTOM} mood={mood} say={say} level={level.name} />
      <BillFinish billId={bill.id} />

      {closed ? null : (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 }}>
          <Button label={sharing ? 'กำลังทำรูป…' : pay.kind ? 'ส่งยอด + QR เข้าไลน์' : 'ส่งยอดเข้าไลน์'} style={{ flex: 1 }} icon={<QrCode size={20} />} disabled={sharing || needsRate} onPress={() => beforeSend(() => void send())} />
        </View>
      )}

      {/* รูปที่จะส่ง วาดไว้นอกจอ */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }}>
        <PayCard
          shotRef={card}
          title={bill.title || bill.restaurant || 'หารค่าอาหาร'}
          when={[bill.restaurant && bill.title ? bill.restaurant : '', bill.date].filter(Boolean).join(', ')}
          promptpay={pay.promptpay}
          qrImage={pay.qrImage}
          qrData={pay.qrData}
          payee={payer?.name ?? null}
          rows={only ? payRows.filter((r) => r.id === only) : payRows}
          single={!!only}
          total={split.grandTotal}
          note={cur && original && bill.currency ? `บิล ${cur.symbol}${fmt(original.grandTotal)} คิดที่ 1 ${cur.code} = ${bill.currency.rate} ฿` : undefined}
        />
      </View>
    </SafeAreaView>
  );
}
