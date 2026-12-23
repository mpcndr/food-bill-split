import { useMemo, useRef, useState } from 'react';
import { Alert, Image, Keyboard, Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { captureRef } from 'react-native-view-shot';
import { scanFromURLAsync } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, CircleCheck, Coins, ImagePlus, ReceiptText, MessageSquareText, QrCode, Share2, X } from 'lucide-react-native';
import { computeSplit, currencyInfo, formatPromptPayId, isForeign, isThaiQr, normalizePromptPayId, payerOf, roundUpForTip, toThb } from '@bill/shared';
import { notAllowed, useBill, useStore } from '../../../src/store';
import { Avatar, Button, Card, Header, IconButton, Pill, T } from '../../../src/components/ui';
import { savePayQr } from '../../../src/drafts';
import { Companion, COMPANION_BOTTOM, type BubbleAction, type Mood } from '../../../src/components/Companion';
import { PayCard } from '../../../src/components/PayCard';
import { CoinFlow, type CoinShot } from '../../../src/components/CoinFlow';
import { canBeg, countOpen, DONATE_AMOUNTS, DONATE_DEFAULT, DONATE_PROMPTPAY, giftMessage, tierFor, useCheeky, useWealth } from '../../../src/companion';
import { useKeyboardLift } from '../../../src/keyboard';
import { C, fmt, fmtShort, R, shadow } from '../../../src/theme';
import { FONT } from '../../../src/fonts';

/** ทิปน้อง: แต่ละคนเลือกเอง ปัดยอดขึ้นเป็นหลักสิบ ส่วนที่เกินคือทิป */
const TIP_STEP = 10;

type Phase = 'cheer' | 'idle' | 'beg' | 'cry' | 'sob' | 'giveup' | 'pick' | 'thanks';

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  const wealth = useWealth();
  const [phase, setPhase] = useState<Phase>('cheer');
  const [amount, setAmount] = useState<number>(DONATE_DEFAULT);
  const [custom, setCustom] = useState<string | null>(null);
  const [leveled, setLeveled] = useState(false);
  /** คำขอบคุณหลังโดเนท คิดตอนกดโอนแล้ว (ก่อนเงินของน้องเปลี่ยน) */
  const [donateSay, setDonateSay] = useState('');
  // typing a donation amount: lift นังหนู and her bubble above the keyboard
  const keyboardLift = useKeyboardLift();
  const [sharing, setSharing] = useState(false);
  const [editPay, setEditPay] = useState(false);
  /** เหรียญที่กำลังลอยไปหาน้อง และคำขอบคุณสั้น ๆ หลังเหรียญถึง */
  const [coinShot, setCoinShot] = useState<CoinShot | null>(null);
  const [thank, setThank] = useState<{ say: string; mood: Mood } | null>(null);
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
    perms?.people[pid]?.claim ? update((b) => ({ ...b, people: b.people.map((p) => (p.id === pid ? { ...p, userId: perms.userId } : p)) })) : notAllowed(perms, 'เลือกคนนี้');

  const toggleTip = (pid: string, at?: { x: number; y: number }) => {
    if (!perms?.people[pid]?.tip) return notAllowed(perms, 'ทิปแทนคนอื่นไม่ได้ เจ้าตัวต้องกดเอง');
    const t = tipById.get(pid);
    const p = split.people.find((x) => x.personId === pid);
    // turning it on: coins fly from the button to นังหนู, who thanks them when they land
    if (at && t && p && t.step === 0) {
      const gain = Math.ceil(p.total / TIP_STEP) * TIP_STEP - p.total;
      setThank(null);
      setCoinShot({ key: Date.now(), ...at });
      const g = giftMessage(gain, wealth, wealth + gain);
      setTimeout(
        () =>
          setThank(
            gain > 0.004
              ? { say: `${name(pid)} ทิปมา ${fmt(gain)} บาท\n${g.say}`, mood: g.levelUp ? 'levelup' : 'money' }
              : { say: `ยอดลงตัวพอดี\nขอบคุณ${name(pid)}นะคะ`, mood: 'cheer' },
          ),
        900,
      );
      setTimeout(() => setThank(null), 3600);
    } else if (t && t.step > 0 && store.cheekyOk('tease')) {
      // took the tip back: a little tease, once a day
      store.markCheeky('tease');
      setThank({ say: 'อ้าว ปัดแล้วถอนเหรอ แบร่~', mood: 'tease' });
      setTimeout(() => setThank(null), 3000);
    }
    update((b) => {
      const next = { ...(b.tipBy ?? {}) };
      if (next[pid]) delete next[pid];
      else next[pid] = TIP_STEP;
      return { ...b, tipBy: next };
    });
  };

  const shareText = async (after = true) => {
    // LINE shows plain text: one person per line, the amount first so it lines up, PromptPay at the end
    const rows = split.people.map((p) => {
      const t = tipById.get(p.personId)!;
      const paid = me?.id === p.personId ? '  (คนออกเงิน)' : '';
      return t.tip > 0
        ? `${name(p.personId)}  ${fmt(t.pay)} ฿  (ทิปนังหนู ${fmt(t.tip)})${paid}`
        : `${name(p.personId)}  ${fmt(p.total)} ฿${paid}`;
    });
    const lines = [
      bill.title || bill.restaurant || 'หารค่าอาหาร',
      ...(bill.title && bill.restaurant ? [bill.restaurant] : []),
      ...(bill.date ? [bill.date] : []),
      '',
      ...rows,
      '',
      `รวมทั้งบิล ${fmt(split.grandTotal)} ฿ (${bill.people.length} คน)`,
      ...(cur && original && bill.currency ? [`บิล ${cur.symbol}${fmt(original.grandTotal)} คิดที่ 1 ${cur.code} = ${bill.currency.rate} ฿`] : []),
      ...(promptpay ? ['', `โอนพร้อมเพย์ ${formatPromptPayId(promptpay)}${me ? ` (${me.name})` : ''}`] : []),
      '',
      'หารด้วยแอปขอทาน',
    ];
    const res = await Share.share({ message: lines.join('\n') }).catch(() => null);
    if (after) afterShare();
    return !!res && res.action !== Share.dismissedAction;
  };

  const afterShare = () => {
    // the group got the amounts: the bill moves on to collecting (owner's bill only)
    if (perms?.role === 'owner' && !bill.sentAt) update((b) => ({ ...b, sentAt: new Date().toISOString() }));
    if (store.companion === 'normal' && canBeg(store.lastBeg, store.lastDonate)) {
      store.markBeg();
      setPhase('beg');
    }
  };

  // คนที่ออกเงินไปก่อน = คนที่กด "นี่คือฉัน" บนเครื่องนี้ ไม่ต้องมี QR ของตัวเอง
  const payerId = payerOf(bill, perms?.userId, store.myName);
  const me = bill.people.find((p) => p.id === payerId);
  const promptpay = normalizePromptPayId(store.payout);
  const payRows = split.people.filter((p) => p.personId !== me?.id && p.total > 0).map((p) => ({ id: p.personId, name: name(p.personId), amount: tipById.get(p.personId)?.pay ?? p.total }));

  /** Make the picture (everyone, or one person) and open the share sheet (LINE etc.). */
  const shareQr = async (onlyId: string | null = null) => {
    if (!promptpay && !store.payQr) {
      Alert.alert('ใส่พร้อมเพย์ก่อนน้า', 'ใส่เบอร์หรือเลขบัตรที่ผูกพร้อมเพย์ไว้ หรือใช้รูป QR จากแอปธนาคาร', [
        { text: 'ส่งเป็นข้อความแทน', onPress: () => void shareText() },
        { text: 'โอเค', style: 'cancel' },
      ]);
      return;
    }
    if (!(await Sharing.isAvailableAsync())) return shareText();
    if (!onlyId) {
      // group: the amounts first as a text message, then one QR picture right under it
      await shareText(false);
      Alert.alert('ส่งรายชื่อกับยอดแล้ว', 'ต่อด้วยรูป QR ให้เพื่อนสแกนจ่าย', [
        { text: 'ส่งรูป QR', onPress: () => void sharePicture(null) },
        { text: 'ไม่ต้อง', style: 'cancel', onPress: afterShare },
      ]);
      return;
    }
    await sharePicture(onlyId);
  };

  const sharePicture = async (onlyId: string | null) => {
    setSharing(true);
    setOnly(onlyId);
    try {
      // let the picture re-render for one person before taking it
      await new Promise((r) => setTimeout(r, 120));
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: onlyId ? `ส่งยอดให้ ${name(onlyId)}` : 'ส่งยอดเข้าไลน์กลุ่ม' });
      if (!onlyId) afterShare();
    } catch {
      Alert.alert('สร้างรูป QR ไม่ได้', 'ลองส่งเป็นข้อความแทนนะ', [{ text: 'ส่งเป็นข้อความ', onPress: () => void shareText() }, { text: 'ปิด', style: 'cancel' }]);
    } finally {
      setSharing(false);
      setOnly(null);
    }
  };

  /** The payee's own QR, saved from their bank app. */
  const pickBankQr = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, base64: true });
    const a = res.canceled ? null : res.assets?.[0];
    if (!a?.base64) return;
    const uri = savePayQr(a.base64);
    // read the QR in the picture, so the picture we send has a clean QR (and amounts, for a Thai QR)
    let data: string | null = null;
    try {
      const found = await scanFromURLAsync(uri, ['qr']);
      data = found[0]?.data ?? null;
    } catch {
      data = null;
    }
    store.setPayQr(uri, data);
    if (!data) Alert.alert('หา QR ในรูปไม่เจอ', 'หนูจะส่งรูปนี้ไปทั้งรูปแทน ถ้าอยากได้ QR คม ๆ ลองใช้รูปที่เห็น QR ชัด ไม่โดนตัด');
  };

  const confirmDonate = () => {
    Keyboard.dismiss();
    if (!amount) return;
    const g = giftMessage(amount, wealth, wealth + amount);
    store.addWealth(amount);
    const up = g.levelUp;
    setLeveled(up);
    setDonateSay(g.say);
    setPhase('thanks');
    // โชว์ขอบคุณ (หรือชุดใหม่) แป๊บนึง แล้วพากลับหน้าแรก ซึ่งน้องใส่ชุดใหม่พูดต่อ
    setTimeout(() => {
      store.setFlash(`${g.say}\nขอบคุณที่ใช้บริการหนูนะค้า`, up ? 'levelup' : 'cheer');
      router.dismissAll();
    }, up ? 2600 : 1800);
  };

  const next = tierFor(wealth + amount);
  const flow: Record<Phase, { mood: Mood; say: string | null; actions?: BubbleAction[] }> = {
    cheer: {
      mood: laugh ? 'laugh' : eyeroll ? 'eyeroll' : 'cheer',
      // the tip invite lives in นังหนู's bubble now, not in a card of its own
      say: !clean
        ? laugh
          ? 'คิกคิก ยอดไม่ตรงอ่ะ ใครพิมพ์เนี่ย~\nลองดูจุดที่หนูทำสีไว้น้า'
          : 'ยังมีจุดที่ต้องดูนิดนึงน้า'
        : eyeroll
          ? 'เปิดดูอีกแล้ว…\nยอดเท่าเดิมแหละค่ะคุณ'
        : tip.totalTip > 0
          ? `ยอดตรงเป๊ะ! ได้ทิป ${fmt(tip.totalTip)} บาทแล้ว\nขอบคุณน้าา`
          : 'ยอดตรงเป๊ะ! ใครอยากทิปหนู\nกดปัดเศษในการ์ดตัวเองได้นะ',
    },
    idle: { mood: 'idle', say: null },
    beg: {
      mood: 'beg',
      say: 'ส่งยอดให้แล้วน้า~\nขอโดเนทหน่อยได้ไหมคะ',
      actions: [
        { label: 'ได้สิ', primary: true, onPress: () => setPhase('pick') },
        { label: 'ไม่', onPress: () => setPhase('cry') },
      ],
    },
    cry: {
      mood: 'cry',
      say: 'ฮือออ… ไม่ให้จริง ๆ เหรอ\nหนูให้ใช้ฟรีนะ',
      actions: [
        { label: 'ให้ก็ได้', primary: true, onPress: () => setPhase('pick') },
        { label: 'ไม่', onPress: () => setPhase('sob') },
      ],
    },
    sob: {
      mood: 'sob',
      say: 'แง้~~ ใจร้ายยย\nสร้อยทองยังผ่อนไม่หมดเลย…',
      actions: [
        { label: 'ใจอ่อนแล้ว', primary: true, onPress: () => setPhase('pick') },
        { label: 'ไม่ก็คือไม่', onPress: () => setPhase('giveup') },
      ],
    },
    giveup: { mood: 'broke', say: 'ก็ได้ค่ะ… หนูถังแตกต่อไป\nไว้ครั้งหน้านะ' },
    pick: {
      mood: 'shy',
      say: 'ให้หนูเท่าไหร่ดีคะ~',
      actions: [
        { label: 'โอนแล้ว', primary: true, onPress: confirmDonate },
        { label: 'ไว้ก่อน', onPress: () => (Keyboard.dismiss(), setPhase('giveup')) },
      ],
    },
    thanks: {
      mood: leveled ? 'levelup' : 'touched',
      say: donateSay || `ขอบคุณ ${fmtShort(amount)} บาทน้าา`,
    },
  };
  const f = flow[phase];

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

        {promptpay && !editPay ? (
          <Pressable accessibilityRole="button" accessibilityLabel="แก้พร้อมเพย์ที่รับเงิน" onPress={() => setEditPay(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, minHeight: 44 }}>
            <T style={{ flex: 1, fontSize: 14 }}>
              รับเงินเข้าพร้อมเพย์ <T style={{ fontWeight: '600', fontSize: 14 }}>{formatPromptPayId(promptpay)}</T>
            </T>
            <T style={{ color: C.accentInk, fontSize: 14 }}>แก้</T>
          </Pressable>

        ) : (
          <Card style={{ gap: 6 }}>
            <T style={{ fontWeight: '600' }}>รับเงินเข้าพร้อมเพย์ของฉัน</T>
            <TextInput
              value={store.payout}
              onChangeText={(t) => store.setPayout(t.replace(/[^\d-]/g, ''))}
              onBlur={() => promptpay && setEditPay(false)}
              keyboardType="number-pad"
              placeholder="เบอร์มือถือ หรือเลขบัตรประชาชน"
              placeholderTextColor={C.muted}
              accessibilityLabel="พร้อมเพย์สำหรับรับเงิน"
              style={{ fontFamily: FONT.regular, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, fontSize: 16, color: C.ink }}
            />
            {store.payout && !promptpay ? <T style={{ color: C.accentInk, fontSize: 12 }}>ใส่เบอร์ 10 หลัก หรือเลขบัตร 13 หลัก</T> : null}
          </Card>
        )}
        {store.payQr ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
            {store.payQrData ? (
              <View style={{ backgroundColor: C.surface, borderRadius: 8, padding: 3 }}>
                <QRCode value={store.payQrData} size={38} color={C.ink} backgroundColor={C.surface} />
              </View>
            ) : (
              <Image source={{ uri: store.payQr }} style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: C.soft }} />
            )}
            <T style={{ flex: 1, fontSize: 14 }}>
              {!store.payQrData ? 'ส่งรูป QR จากแอปธนาคารทั้งรูป' : isThaiQr(store.payQrData) ? 'ใช้ QR ธนาคาร ใส่ยอดให้แต่ละคนได้' : 'ใช้ QR ธนาคาร'}
            </T>
            <Pressable accessibilityRole="button" onPress={pickBankQr} style={{ minHeight: 44, justifyContent: 'center' }}>
              <T style={{ color: C.accentInk, fontSize: 14 }}>เปลี่ยน</T>
            </Pressable>
            <IconButton label="เลิกใช้รูป QR นี้" onPress={() => store.setPayQr(null)} size={36} bg="transparent">
              <X size={18} color={C.muted} />
            </IconButton>
          </View>
        ) : (
          <Pressable accessibilityRole="button" onPress={pickBankQr} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, minHeight: 40 }}>
            <ImagePlus size={18} color={C.accentInk} />
            <T style={{ color: C.accentInk, fontSize: 14 }}>ใช้รูป QR จากแอปธนาคารแทน</T>
          </Pressable>
        )}


        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {split.people.map((p) => {
            const t = tipById.get(p.personId)!;
            const on = t.step > 0;
            const rounded = Math.ceil(p.total / TIP_STEP) * TIP_STEP;
            return (
              <View key={p.personId} style={[{ width: '48%', backgroundColor: C.surface, borderRadius: R.lg, padding: 12, gap: 4 }, shadow]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`ใบรับเงินของ ${name(p.personId)}${bill.paidAt?.[p.personId] ? ' ได้รับเงินแล้ว' : ''}`}
                    onPress={() => router.push({ pathname: '/bill/[id]/receipt', params: { id: bill.id, person: p.personId } })}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 }}
                  >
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
                    <ReceiptText size={16} color={C.muted} />
                  </Pressable>
                  {p.personId !== me?.id && (promptpay || store.payQr) ? (
                    <IconButton label={`ส่งยอดกับ QR ให้ ${name(p.personId)}`} onPress={() => shareQr(p.personId)} size={34} bg={C.soft}>
                      <Share2 size={16} color={C.ink} />
                    </IconButton>
                  ) : null}
                </View>
                <T style={{ fontSize: 22, fontWeight: '600' }}>{on ? fmtShort(t.pay) : fmt(p.total)} ฿</T>
                {!perms?.people[p.personId]?.tip ? (
                  perms?.people[p.personId]?.claim ? (
                    <Pressable accessibilityRole="button" onPress={() => claim(p.personId)} style={{ marginTop: 4, minHeight: 34, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                      <T style={{ fontSize: 12 }}>นี่คือฉัน</T>
                    </Pressable>
                  ) : (
                    <View style={{ marginTop: 4, minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                      {on && t.tip > 0 ? <Coins size={14} color={C.muted} /> : null}
                      <T style={{ fontSize: 12, color: C.muted }}>{on ? (t.tip > 0 ? `ทิปนังหนู ${fmt(t.tip)}` : 'ยอดลงตัวพอดี') : 'เจ้าตัวเลือกทิปเอง'}</T>
                    </View>
                  )
                ) : (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${name(p.personId)} ทิปนังหนู ปัดเป็น ${fmtShort(rounded)}`}
                  onPress={(e) => toggleTip(p.personId, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
                  style={{ marginTop: 4, minHeight: 34, borderRadius: R.pill, backgroundColor: on ? C.strong : C.soft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                >
                  {on ? t.tip > 0 ? <Coins size={14} color={C.onStrong} /> : <Check size={14} color={C.onStrong} /> : null}
                  <T style={{ fontSize: 12, color: on ? C.onStrong : C.ink }}>{on ? (t.tip > 0 ? `ทิปนังหนู ${fmt(t.tip)}` : 'ยอดลงตัวพอดี') : `ปัดเป็น ${fmtShort(rounded)}`}</T>
                </Pressable>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <Companion
        bottom={keyboardLift ? keyboardLift + 12 : COMPANION_BOTTOM}
        mood={thank ? thank.mood : f.mood}
        say={thank ? thank.say : f.say}
        level={level.name}
        actions={thank ? undefined : f.actions}
        onPress={() => setPhase((p) => (p === 'idle' || p === 'cheer' || p === 'giveup' || p === 'thanks' ? 'beg' : 'idle'))}
      >
        {!thank && phase === 'pick' ? (
          <View style={{ gap: 6, marginTop: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
              {DONATE_AMOUNTS.map((v) => (
                <Pressable
                  key={v}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: custom === null && amount === v }}
                  onPress={() => {
                    setCustom(null);
                    setAmount(v);
                  }}
                  style={{ width: '31%', minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: custom === null && amount === v ? C.strong : C.line }}
                >
                  <T style={{ fontSize: 13, color: custom === null && amount === v ? C.onStrong : C.ink }}>{v} ฿</T>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: custom !== null }}
                onPress={() => {
                  setCustom('');
                  setAmount(0);
                }}
                style={{ width: '31%', minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: custom !== null ? C.strong : C.line }}
              >
                <T style={{ fontSize: 13, color: custom !== null ? C.onStrong : C.ink }}>กำหนดเอง</T>
              </Pressable>
            </View>
            {custom !== null && (
              <TextInput
                value={custom}
                onChangeText={(t) => {
                  const v = t.replace(/[^0-9.]/g, '');
                  setCustom(v);
                  const n = Number(v);
                  setAmount(Number.isFinite(n) && n > 0 ? n : 0);
                }}
                keyboardType="decimal-pad"
                placeholder="เช่น 99"
                accessibilityLabel="ยอดที่อยากให้"
                style={{ fontFamily: FONT.regular, backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, fontSize: 18, color: C.ink }}
              />
            )}
            <T style={{ color: C.muted, fontSize: 11 }}>
              {!amount
                ? 'ใส่ยอดที่อยากให้ก่อนน้า'
                : next.name !== level.name
                  ? `${fmtShort(amount)} ฿ → นังหนู${next.does}!`
                  : `${fmtShort(amount)} ฿, โอนพร้อมเพย์${DONATE_PROMPTPAY ? ` ${DONATE_PROMPTPAY}` : ''} แล้วกด “โอนแล้ว”`}
            </T>
          </View>
        ) : null}
      </Companion>
      <CoinFlow shot={coinShot} onDone={() => setCoinShot(null)} />

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 }}>
        <Button kind="secondary" label="ข้อความ" style={{ width: 120 }} icon={<MessageSquareText size={18} />} disabled={needsRate} onPress={() => void shareText()} />
        <Button label={sharing ? 'กำลังทำรูป…' : 'ส่งยอด + QR'} style={{ flex: 1 }} icon={<QrCode size={20} />} disabled={sharing || needsRate} onPress={() => shareQr()} />
      </View>

      {/* รูปที่จะส่ง วาดไว้นอกจอ */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }}>
        {promptpay || store.payQr ? (
          <PayCard
            shotRef={card}
            title={bill.title || bill.restaurant || 'หารค่าอาหาร'}
            when={[bill.restaurant && bill.title ? bill.restaurant : '', bill.date].filter(Boolean).join(', ')}
            promptpay={promptpay}
            qrImage={store.payQr}
            qrData={store.payQrData}
            payee={me?.name ?? null}
            rows={only ? payRows.filter((r) => r.id === only) : payRows}
            total={split.grandTotal}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}
