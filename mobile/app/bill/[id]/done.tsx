/**
 * ใบสรุปบิล (V5Done ใน canvas): ใบเสร็จเต็มใบของทั้งบิล ใครออกเท่าไหร่ ใครโอนเมื่อไหร่
 * เก็บครบแล้วประทับตรา "จ่ายครบ" แตะชื่อเพื่อไปใบรับเงินของคนนั้น ส่งทั้งใบเป็นรูปเข้าไลน์ได้
 * ยอดรายคนรวมกันได้รวมทั้งสิ้นพอดี ทิปนังหนูแยกไว้ท้ายใบ ไม่ปนกับค่าอาหาร
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { ChevronRight, Share2 } from 'lucide-react-native';
import { computeSplit, currencyInfo, isForeign, payerOf, receiptNo, roundUpForTip, toThb } from '@bill/shared';
import { useBill, useStore } from '../../../src/store';
import { MissingBill } from '../../../src/components/MissingBill';
import { progressOf } from '../../../src/collect';
import { tierFor, useWealth } from '../../../src/companion';
import { Avatar, Button, Header, T } from '../../../src/components/ui';
import { Companion } from '../../../src/components/Companion';
import { TipSheet } from '../../../src/components/TipSheet';
import { Dashed, ReceiptLine, TornEdge } from '../../../src/components/Receipt';
import { MONO } from '../../../src/fonts';
import { C, fmt } from '../../../src/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const short = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const day = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export default function DoneScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, perms } = useBill(id);
  const store = useStore();
  const wealth = useWealth();
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- native view handle for view-shot
  const shot = useRef<any>(null);
  const split = useMemo(() => (bill ? computeSplit(bill) : null), [bill]);
  // แผ่นให้ดาว/ทิป (V7TipDone): ขึ้นครั้งเดียวต่อบิล ตอนเก็บครบ ถ้าสวิตช์นังหนูเปิดอยู่
  const [tipOpen, setTipOpen] = useState(false);
  const fullyPaid = !!bill && progressOf(bill, perms, store.myName).stage === 'done';
  const wantsTip = fullyPaid && store.mascot.show && store.mascot.tip && store.rated?.[id] === undefined;
  useEffect(() => {
    if (!wantsTip) return;
    const t = setTimeout(() => setTipOpen(true), 700);
    return () => clearTimeout(t);
  }, [wantsTip]);
  if (!store.ready) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!bill || !split) return <MissingBill id={id} />;

  const progress = progressOf(bill, perms, store.myName);
  const done = progress.stage === 'done';
  const payerId = payerOf(bill, perms?.userId, store.myName);
  const payer = bill.people.find((p) => p.id === payerId);
  const foreign = isForeign(bill.currency);
  const cur = foreign ? currencyInfo(bill.currency!.code) : null;
  /** lines of the bill in the receipt's own currency; people pay in baht */
  const billMoney = (n: number) => (cur ? `${cur.symbol}${fmt(n)}` : fmt(n));
  const thb = (n: number) => toThb(n, bill.currency);
  const tip = roundUpForTip({ ...split, people: split.people.map((p) => ({ ...p, total: thb(p.total) })) }, bill.tipBy ?? {});
  const name = (pid: string) => bill.people.find((p) => p.id === pid)?.name ?? '';
  const lastPaid = Object.values(bill.paidAt ?? {}).sort().at(-1);
  const no = receiptNo(bill, '').replace(/-\d+$/, '');

  const share = async () => {
    if (!(await Sharing.isAvailableAsync())) return Alert.alert('แชร์รูปไม่ได้', 'เครื่องนี้ส่งรูปจากแอปไม่ได้');
    setBusy(true);
    try {
      const uri = await captureRef(shot, { format: 'png', quality: 1 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'ส่งใบสรุปบิลเข้าไลน์' });
    } catch {
      // closed the share sheet
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={done ? 'เก็บครบแล้ว' : 'ใบสรุปบิล'} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 64, paddingBottom: 140, gap: 12 }}>
        <View>
          <View ref={shot} collapsable={false} style={{ backgroundColor: C.bg }}>
            <TornEdge color={C.surface} top />
            <View style={{ backgroundColor: C.surface, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16 }}>
              <T style={{ textAlign: 'center', fontSize: 24, fontWeight: '500', letterSpacing: 8 }}>ขอทาน</T>
              <T style={{ textAlign: 'center', fontSize: 14 }}>ใบสรุปบิล</T>
              <T style={{ textAlign: 'center', fontSize: 12, color: C.muted, fontWeight: '300' }}>ไม่ใช่ใบกำกับภาษี</T>
              <Dashed />
              <ReceiptLine left={`บิล: ${bill.title || 'ไม่มีชื่อ'}`} />
              {bill.restaurant || bill.date ? <ReceiptLine left={`ร้าน: ${[bill.restaurant, bill.date.split(' ')[0]].filter(Boolean).join(', ')}`} /> : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <T style={{ flex: 1, fontSize: 14, fontWeight: '300' }}>เลขที่ {no}</T>
                {payer ? <T style={{ fontSize: 14, fontWeight: '300' }}>คนออก: {payer.name}</T> : null}
              </View>
              <Dashed />
              {split.people.map((p) => {
                const paidAt = bill.paidAt?.[p.personId];
                const sub = p.personId === payerId ? 'คนออกเงิน' : paidAt ? `โอนแล้ว ${short(paidAt)}` : p.total > 0 ? 'ยังไม่โอน' : 'ไม่มียอด';
                return (
                  <Pressable
                    key={p.personId}
                    accessibilityRole="button"
                    accessibilityLabel={`ใบรับเงินของ ${name(p.personId)} ${fmt(thb(p.total))} บาท ${sub}`}
                    onPress={() => router.push({ pathname: '/bill/[id]/receipt', params: { id: bill.id, person: p.personId } })}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5, minHeight: 48, opacity: pressed ? 0.6 : 1 })}
                  >
                    <Avatar name={name(p.personId)} size={28} />
                    <View style={{ flex: 1 }}>
                      <T style={{ fontSize: 15 }} numberOfLines={1}>
                        {name(p.personId)}
                      </T>
                      <T style={{ fontSize: 12, color: !paidAt && p.personId !== payerId && p.total > 0 ? C.accentInk : C.muted, fontWeight: '300' }}>{sub}</T>
                    </View>
                    <T style={[MONO, { fontSize: 15, fontWeight: '500' }]}>{fmt(thb(p.total))}</T>
                    <ChevronRight size={16} color={C.muted} />
                  </Pressable>
                );
              })}
              <Dashed />
              <ReceiptLine left={`ค่าอาหาร ${bill.items.length} รายการ`} right={billMoney(split.itemsSubtotal)} />
              {bill.charges.map((c) => {
                const s = split.charges.find((x) => x.chargeId === c.id);
                if (!s || Math.abs(s.signedAmount) < 0.005) return null;
                const label = c.label || (c.kind === 'service' ? 'ค่าบริการ' : c.kind === 'vat' ? 'VAT' : c.kind === 'discount' ? 'ส่วนลด' : 'อื่น ๆ');
                return <ReceiptLine key={c.id} left={`${label}${c.rate ? ` ${c.rate}%` : ''}`} right={billMoney(s.signedAmount)} />;
              })}
              {Math.abs(split.adjustment) >= 0.005 ? <ReceiptLine left="ปัดเศษตามใบเสร็จร้าน" right={billMoney(split.adjustment)} /> : null}
              <Dashed />
              <ReceiptLine left="รวมทั้งสิ้น" right={billMoney(split.grandTotal)} size={20} strong />
              {cur ? <ReceiptLine left={`คิดเป็นบาท (1 ${cur.code} = ${bill.currency!.rate} ฿)`} right={fmt(split.people.reduce((a, p) => a + thb(p.total), 0))} muted /> : null}
              <Dashed />
              <T style={{ textAlign: 'center', fontSize: 14, marginTop: 4 }}>{'หารด้วยแอปขอทาน'}</T>
              <T style={{ textAlign: 'center', fontSize: 12, color: C.muted, fontWeight: '300' }}>นังหนู, ชุด{tierFor(wealth).name}</T>

              {done ? (
                <View
                  accessibilityLabel={`ประทับตรา จ่ายครบ${lastPaid ? ` ${day(lastPaid)}` : ''}`}
                  style={{ position: 'absolute', right: 14, top: 26, width: 100, height: 100, borderRadius: 50, borderWidth: 4, borderColor: C.strong, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-12deg' }], opacity: 0.85, backgroundColor: 'rgba(255,255,255,0.4)' }}
                >
                  <View style={{ position: 'absolute', top: 3, left: 3, right: 3, bottom: 3, borderRadius: 44, borderWidth: 2, borderColor: C.strong }} />
                  <T style={{ color: C.strong, fontSize: 21, fontWeight: '500', lineHeight: 26 }}>จ่ายครบ</T>
                  {lastPaid ? <T style={[MONO, { color: C.strong, fontSize: 11 }]}>{day(lastPaid)}</T> : null}
                </View>
              ) : null}
            </View>
            <TornEdge color={C.surface} />
          </View>
          <Companion
            perch
            mood={done ? 'cheer' : 'collect'}
            say={done ? 'ครบทุกคนแล้ว เย้~' : `ยังเหลือ ${progress.owed.map((d) => d.name).join(', ') || 'บางคน'} น้า`}
            level={tierFor(wealth).name}
          />
        </View>
        <T style={{ textAlign: 'center', fontSize: 13, color: C.muted, fontWeight: '300' }}>แตะชื่อเพื่อดูใบรับเงินของแต่ละคน</T>
      </ScrollView>
      <TipSheet billId={bill.id} headline={`${bill.title || bill.restaurant || 'บิลนี้'} เก็บครบแล้ว`} visible={tipOpen} onClose={() => setTipOpen(false)} />
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24 }}>
        <Button label={busy ? 'กำลังทำรูป…' : 'ส่งใบสรุปเข้าไลน์'} icon={<Share2 size={20} color={C.onStrong} />} disabled={busy} onPress={share} />
      </View>
    </SafeAreaView>
  );
}
