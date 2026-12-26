/**
 * หน้า "ใครจ่ายเท่าไหร่": ของที่หลายส่วนในหน้าใช้ร่วมกัน (ยอดเป็นบาท คนออกเงินกับช่องทางรับเงิน และการส่งรูปยอด)
 * แต่ละส่วนเรียก useSummary() เอง ไม่ต้องส่ง props ต่อกัน
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import { chargeNote, currencyInfo, formatPromptPayId, isForeign, payerOf, personOf, roundUpForTip, toThb } from '@bill/shared';
import { Alert } from '../../alert';
import { roomsApi, type Member } from '../../api';
import { useOpenBill } from '../../bill/useOpenBill';
import { canShareImage, shareImage } from '../../shareImage';
import { notAllowed, usePayChannel, useStore } from '../../store';

/** ยอดทั้งหน้าเป็นบาท บิลเงินต่างประเทศแปลงทีละคน ตัวบิลยังเก็บสกุลเงินของใบเสร็จ */
function useAmounts() {
  const { bill, split: original, name } = useOpenBill();
  const split = useMemo(() => {
    if (!isForeign(bill.currency)) return original;
    const people = original.people.map((p) => ({ ...p, total: toThb(p.total, bill.currency) }));
    return { ...original, people, grandTotal: Math.round(people.reduce((a, p) => a + p.total, 0) * 100) / 100 };
  }, [bill, original]);
  const rounding = new Map(roundUpForTip(split, bill.tipBy ?? {}).rows.map((r) => [r.personId, r]));
  /** ยอดที่ต้องจ่ายจริงของแต่ละคน */
  const people = split.people.map((p) => {
    const tip = rounding.get(p.personId);
    return { id: p.personId, name: name(p.personId), amount: tip?.pay ?? p.total, roundedUp: tip && tip.step > 0 ? tip.tip : 0 };
  });
  const note = chargeNote(bill);
  return {
    split,
    original,
    people,
    clean: split.issues.every((i) => i.level === 'info'),
    /** บิลเงินต่างประเทศที่ยังไม่มีอัตราแลกเปลี่ยน */
    needsRate: !!bill.currency && bill.currency.code !== 'THB' && !(bill.currency.rate > 0),
    currency: isForeign(bill.currency) ? { ...currencyInfo(bill.currency.code), rate: bill.currency.rate } : null,
    chargesText: !bill.charges.length ? undefined : note.startsWith('รวม') ? `ยอดของแต่ละคน${note}` : note.replace('ยังไม่มีค่าบริการ / VAT, ', 'ยอดของแต่ละคน'),
  };
}

const NONE = { kind: null, promptpay: null, qrImage: null, qrData: null } as const;

/**
 * คนออกเงิน: เงินทุกคนโอนให้คนนี้ QR ในรูปเป็นของเขา ของเราเองใช้ที่ตั้งในเครื่อง ของเพื่อนใช้ที่เขาตั้งไว้ในแอป (เซิร์ฟเวอร์)
 * คนที่ยังไม่มีช่องทางรับเงินเป็นคนออกเงินไม่ได้
 */
function usePayer() {
  const { bill, perms, update } = useOpenBill();
  const { myName } = useStore();
  const myChannel = usePayChannel();
  /** แผ่นเลือกคนออกเงิน (V8 แบบ 3) */
  const [picking, setPicking] = useState(false);
  /** คนในบิลที่เข้าแอปแล้ว พร้อมช่องทางรับเงินที่เขาตั้งไว้ */
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => {
    let alive = true;
    roomsApi
      .members(bill.id)
      .then((m) => alive && setMembers(m))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [bill.id]);

  const payerId = payerOf(bill, perms?.userId, myName);
  const payer = bill.people.find((p) => p.id === payerId);
  const meId = personOf(bill, perms?.userId, myName);
  const userOf = (pid: string) => bill.people.find((p) => p.id === pid)?.userId;
  const channelOf = (pid: string | undefined) => {
    if (!pid) return NONE;
    if (pid === meId) return myChannel;
    const uid = userOf(pid);
    const c = uid ? members.find((m) => m.userId === uid)?.payChannel : null;
    if (!c) return NONE;
    return c.via === 'qr' && c.qrData ? { kind: 'qr' as const, promptpay: null, qrImage: null, qrData: c.qrData } : { kind: 'promptpay' as const, promptpay: c.promptpay, qrImage: null, qrData: null };
  };
  const channelText = (pid: string) => {
    const c = channelOf(pid);
    if (c.kind === 'qr') return 'QR ธนาคาร';
    if (c.promptpay) return `พร้อมเพย์ ${formatPromptPayId(c.promptpay)}`;
    return pid === meId || userOf(pid) ? 'ยังไม่ตั้งช่องทางรับเงิน' : 'ยังไม่ได้เข้าแอป';
  };
  const pickPayer = (pid: string) => {
    if (!channelOf(pid).kind) return;
    update((b) => ({ ...b, payerId: pid }));
    setPicking(false);
  };
  return {
    payerId,
    payer,
    meId,
    iPaid: !!payer && payer.id === meId,
    pay: channelOf(payer?.id),
    channelOf,
    channelText,
    canPick: !!perms?.bill.edit && !Object.keys(bill.paidAt ?? {}).length,
    picking,
    setPicking,
    pickPayer,
  };
}

/** ส่งครั้งเดียวจบ: รูปเดียวมีทั้งยอดของทุกคน (หรือของคนเดียว) และ QR */
function useSend({ payer, pay, iPaid, setPicking }: ReturnType<typeof usePayer>) {
  const { bill, split, perms, update, name } = useOpenBill();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- native view handle for view-shot
  const picture = useRef<any>(null);
  const [sharing, setSharing] = useState(false);
  /** picture for one person only (share from their card) */
  const [only, setOnly] = useState<string | null>(null);

  const markSent = () => {
    // the group got the amounts: the bill moves on to collecting, and friends may send them on too
    if (perms?.role === 'owner' && !bill.sentAt) update((b) => ({ ...b, sentAt: new Date().toISOString() }));
  };

  const sharePicture = async (onlyId: string | null) => {
    if (!(await canShareImage())) return Alert.alert('แชร์รูปไม่ได้', 'เครื่องนี้ส่งรูปจากแอปไม่ได้');
    setSharing(true);
    setOnly(onlyId);
    try {
      // let the picture re-render for one person before taking it
      await new Promise((r) => setTimeout(r, 120));
      await shareImage(picture, onlyId ? `ส่งยอดให้ ${name(onlyId)}` : 'ส่งยอดเข้าไลน์กลุ่ม');
      if (!onlyId) markSent();
    } catch {
      Alert.alert('ทำรูปไม่ได้', 'ลองกดส่งใหม่อีกครั้งนะ');
    } finally {
      setSharing(false);
      setOnly(null);
    }
  };

  const checkPayer = (onlyId: string | null) => {
    if (!payer) return setPicking(true);
    if (pay.kind) return void sharePicture(onlyId);
    // คนออกเงินต้องมีช่องทางรับเงิน เพื่อนจะได้รู้ว่าโอนไปไหน
    Alert.alert(`${payer.name} ยังไม่มีช่องทางรับเงิน`, iPaid ? 'ใส่พร้อมเพย์หรือแนบรูป QR ก่อนนะ' : 'เลือกคนออกเงินที่ตั้งช่องทางรับเงินแล้ว', [
      iPaid ? { text: 'ใส่เลย', onPress: () => router.push('/payout') } : { text: 'เลือกใหม่', onPress: () => setPicking(true) },
      { text: 'ยกเลิก', style: 'cancel' },
    ]);
  };

  const send = (onlyId: string | null = null) => {
    if (!perms?.bill.send) return notAllowed(perms, 'sendAmounts');
    // รายการที่ยังไม่มีคนหาร: ถามก่อนส่งยอดให้เพื่อน
    const left = bill.splitMode === 'by-item' ? split.items.filter((i) => !i.ok && i.totalPortions === 0).length : 0;
    if (!left) return checkPayer(onlyId);
    Alert.alert(`ยังมี ${left} รายการไม่มีคนหาร`, 'ถ้าส่งตอนนี้ ยอดของแต่ละคนอาจไม่ครบ', [
      { text: 'กลับไปเลือก', style: 'cancel', onPress: () => router.back() },
      { text: 'ส่งเลย', onPress: () => checkPayer(onlyId) },
    ]);
  };

  return { picture, sharing, only, send, canSend: !!perms?.bill.send };
}

function useSummaryValue() {
  const amounts = useAmounts();
  const payer = usePayer();
  return { ...amounts, ...payer, ...useSend(payer) };
}

const Ctx = createContext<ReturnType<typeof useSummaryValue> | null>(null);

export function SummaryProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useSummaryValue()}>{children}</Ctx.Provider>;
}

export function useSummary() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSummary must be used inside <SummaryProvider>');
  return v;
}
