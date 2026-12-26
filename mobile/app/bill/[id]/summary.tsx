import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronRight, CircleCheck, HandCoins, QrCode, Share2, Wallet } from 'lucide-react-native';
import { chargeNote, computeSplit, currencyInfo, formatPromptPayId, isForeign, payerOf, personOf, roundUpForTip, toThb } from '@bill/shared';
import { notAllowed, useBill, usePayChannel, useStore } from '../../../src/store';
import { roomsApi, type Member } from '../../../src/api';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  /** แผ่นเลือกคนออกเงิน (V8 แบบ 3) */
  const [picking, setPicking] = useState(false);
  const insets = useSafeAreaInsets();
  /** คนในบิลที่เข้าแอปแล้ว พร้อมช่องทางรับเงินที่เขาตั้งไว้ (จากเซิร์ฟเวอร์) */
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    roomsApi
      .members(id)
      .then((m) => alive && setMembers(m))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id]);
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
    Alert.alert(`ยังมี ${uneaten} รายการไม่มีคนหาร`, 'ถ้าส่งตอนนี้ ยอดของแต่ละคนอาจไม่ครบ', [
      { text: 'กลับไปเลือก', style: 'cancel', onPress: () => router.back() },
      { text: 'ส่งเลย', onPress: send },
    ]);
  };

  const markSent = () => {
    // the group got the amounts: the bill moves on to collecting (owner or payer)
    if ((perms?.role === 'owner' || perms?.bill.collector) && !bill.sentAt) update((b) => ({ ...b, sentAt: new Date().toISOString() }));
  };

  // เงินทุกคนโอนให้คนออกเงิน: QR ในรูปเป็นของคนออกเงิน ของเราเองใช้ที่ตั้งในเครื่อง ของเพื่อนใช้ที่เขาตั้งไว้ในแอป (เซิร์ฟเวอร์)
  // คนที่ยังไม่มีช่องทางรับเงินเป็นคนออกเงินไม่ได้
  const payerId = payerOf(bill, perms?.userId, store.myName);
  const payer = bill.people.find((p) => p.id === payerId);
  const meId = personOf(bill, perms?.userId, store.myName);
  const iPaid = !!payer && payer.id === meId;
  const closed = !!bill.closedAt;
  const NONE = { kind: null, promptpay: null, qrImage: null, qrData: null } as const;
  const channelOf = (pid: string | null | undefined) => {
    if (!pid) return NONE;
    if (pid === meId) return channel;
    const uid = bill.people.find((p) => p.id === pid)?.userId;
    const c = uid ? members.find((m) => m.userId === uid)?.payChannel : null;
    if (!c) return NONE;
    return c.via === 'qr' && c.qrData ? { kind: 'qr' as const, promptpay: null, qrImage: null, qrData: c.qrData } : { kind: 'promptpay' as const, promptpay: c.promptpay, qrImage: null, qrData: null };
  };
  const channelText = (pid: string) => {
    const c = channelOf(pid);
    if (c.kind === 'qr') return 'QR ธนาคาร';
    if (c.promptpay) return `พร้อมเพย์ ${formatPromptPayId(c.promptpay)}`;
    if (pid === meId) return 'ยังไม่ตั้งช่องทางรับเงิน';
    return bill.people.find((p) => p.id === pid)?.userId ? 'ยังไม่ตั้งช่องทางรับเงิน' : 'ยังไม่ได้เข้าแอป';
  };
  const pay = channelOf(payer?.id);
  const cn = chargeNote(bill);
  const chargesText = !bill.charges.length ? undefined : cn.startsWith('รวม') ? `ยอดของแต่ละคน${cn}` : cn.replace('ยังไม่มีค่าบริการ / VAT · ', 'ยอดของแต่ละคน');
  const canPick = !!perms?.bill.edit && !Object.keys(bill.paidAt ?? {}).length;
  const pickPayer = (pid: string) => {
    if (!channelOf(pid).kind) return;
    update((b) => ({ ...b, payerId: pid }));
    setPicking(false);
  };
  const payRows = split.people.map((p) => ({ id: p.personId, name: name(p.personId), amount: tipById.get(p.personId)?.pay ?? p.total, payer: p.personId === payerId }));

  /** ส่งครั้งเดียวจบ: รูปเดียวมีทั้งยอดของทุกคน (หรือของคนเดียว) และ QR */
  const send = async (onlyId: string | null = null) => {
    if (!payer) {
      setPicking(true);
      return;
    }
    if (!pay.kind) {
      // คนออกเงินต้องมีช่องทางรับเงิน เพื่อนจะได้รู้ว่าโอนไปไหน
      Alert.alert(`${payer.name} ยังไม่มีช่องทางรับเงิน`, iPaid ? 'ใส่พร้อมเพย์หรือแนบรูป QR ก่อนนะ' : 'เลือกคนออกเงินที่ตั้งช่องทางรับเงินแล้ว', [
        iPaid ? { text: 'ใส่เลย', onPress: () => router.push('/payout') } : { text: 'เลือกใหม่', onPress: () => setPicking(true) },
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
            <T style={{ color: C.bg, opacity: 0.8, fontSize: 12 }}>รวมทั้งบิล {bill.people.length} คน</T>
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

        {/* V8 แบบ 3: คนออกเงินแถวเดียว แตะแล้วเปิดแผ่นเลือก */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`คนออกเงิน ${payer ? `${payer.name} ${channelText(payer.id)}` : 'ยังไม่ได้เลือก'}${canPick ? ' แตะเพื่อเปลี่ยน' : ''}`}
          disabled={!canPick}
          onPress={() => setPicking(true)}
          style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: R.md, paddingHorizontal: 14, minHeight: 60, borderWidth: payer && pay.kind ? 0 : 1.5, borderColor: C.danger }, shadow]}
        >
          {payer ? <Avatar name={payer.name} size={34} /> : <HandCoins size={20} color={C.danger} />}
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 12, color: C.muted }}>คนออกเงิน</T>
            <T style={{ fontWeight: '500', color: payer && pay.kind ? C.ink : C.danger }} numberOfLines={1}>
              {payer ? `${payer.name}${iPaid ? ' (ฉัน)' : ''} · ${channelText(payer.id)}` : 'ใครออกเงินไปก่อน?'}
            </T>
          </View>
          {canPick ? (
            <>
              <T style={{ color: C.muted, fontSize: 13 }}>{payer ? 'เปลี่ยน' : 'เลือก'}</T>
              <ChevronRight size={16} color={C.muted} />
            </>
          ) : null}
        </Pressable>
        {iPaid && !closed ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/payout')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 }}>
            <Wallet size={14} color={C.accentInk} />
            <T style={{ color: C.accentInk, fontSize: 13 }}>{pay.kind ? 'เปลี่ยนช่องทางรับเงินของฉัน' : 'ใส่ช่องทางรับเงินของฉัน'}</T>
          </Pressable>
        ) : null}
        {chargesText ? <T style={{ fontSize: 12, color: C.muted, textAlign: 'right' }}>{chargesText}</T> : null}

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

      <Modal visible={picking} transparent animationType="slide" onRequestClose={() => setPicking(false)}>
        <Pressable accessibilityLabel="ปิด" onPress={() => setPicking(false)} style={{ flex: 1, backgroundColor: C.overlay }} />
        <View accessibilityViewIsModal style={{ backgroundColor: C.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, paddingHorizontal: 20, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: C.dim, alignSelf: 'center', marginBottom: 14 }} />
          <T style={{ fontSize: 20, fontWeight: '500' }}>ใครออกเงินไปก่อน</T>
          <T style={{ fontSize: 13, color: C.muted, marginBottom: 6 }}>เพื่อนจะโอนให้คนนี้ เลือกได้เฉพาะคนที่ตั้งช่องทางรับเงินแล้ว</T>
          <ScrollView style={{ maxHeight: 420 }}>
            {bill.people.map((p, i) => {
              const ok = !!channelOf(p.id).kind;
              const on = p.id === payerId;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, disabled: !ok }}
                  accessibilityLabel={`${p.name} ${channelText(p.id)}`}
                  disabled={!ok}
                  onPress={() => pickPayer(p.id)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, opacity: ok ? 1 : 0.5, borderBottomWidth: i === bill.people.length - 1 ? 0 : 1, borderBottomColor: C.soft }}
                >
                  <Avatar name={p.name} size={34} />
                  <View style={{ flex: 1 }}>
                    <T>{`${p.name}${p.id === meId ? ' (ฉัน)' : ''}`}</T>
                    <T style={{ fontSize: 12, color: C.muted }}>{channelText(p.id)}</T>
                  </View>
                  {on && ok ? (
                    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.strong, alignItems: 'center', justifyContent: 'center' }}>
                      <Check size={14} color={C.onStrong} strokeWidth={3} />
                    </View>
                  ) : !ok ? (
                    p.id === meId ? (
                      <Pressable accessibilityRole="button" onPress={() => (setPicking(false), router.push('/payout'))} hitSlop={8}>
                        <T style={{ fontSize: 13, color: C.accentInk }}>ใส่เลย</T>
                      </Pressable>
                    ) : (
                      <T style={{ fontSize: 12, color: C.muted }}>เลือกไม่ได้</T>
                    )
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <T style={{ fontSize: 12, color: C.muted, marginTop: 10 }}>คนที่เลือกไม่ได้ ชวนเขาเข้าแอปแล้วใส่ช่องทางรับเงินที่ ฉัน {'>'} ช่องทางรับเงิน</T>
        </View>
      </Modal>

      {closed ? null : (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 }}>
          <Button label={sharing ? 'กำลังทำรูป…' : pay.kind ? 'ส่งยอด + QR เข้าไลน์' : 'ส่งยอดเข้าไลน์'} style={{ flex: 1 }} icon={<QrCode size={20} />} disabled={sharing || needsRate} onPress={() => beforeSend(() => void send())} />
        </View>
      )}

      {/* รูปที่จะส่ง วาดไว้นอกจอ */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }}>
        <PayCard
          shotRef={card}
          title={bill.title || bill.restaurant || 'หารบิล'}
          when={[bill.restaurant && bill.title ? bill.restaurant : '', bill.date].filter(Boolean).join(', ')}
          promptpay={pay.promptpay}
          qrImage={pay.qrImage}
          qrData={pay.qrData}
          payee={payer?.name ?? null}
          rows={only ? payRows.filter((r) => r.id === only) : payRows}
          single={!!only}
          total={split.grandTotal}
          charges={chargesText}
          note={cur && original && bill.currency ? `บิล ${cur.symbol}${fmt(original.grandTotal)} คิดที่ 1 ${cur.code} = ${bill.currency.rate} ฿` : undefined}
        />
      </View>
    </SafeAreaView>
  );
}
