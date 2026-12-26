/**
 * ใบรับเงินรายคน (แบบ P4 ใน canvas) ตอนนี้ยังไม่ตรวจสลิป: คนออกเงินกด "ได้รับเงินแล้ว" เอง
 * แล้วส่งใบรับเงินเป็นรูปให้เพื่อนเก็บไว้
 */
import { useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { CircleCheck, Share2, Undo2 } from 'lucide-react-native';
import { computeSplit, formatDateTime, isForeign, payerOf, personReceipt, roundUpForTip, toThb } from '@bill/shared';
import { notAllowed, useBill, useStore } from '../../../src/store';
import { BillFinish } from '../../../src/components/BillFinish';
import { tierFor, useWealth } from '../../../src/companion';
import { Button, Header, T } from '../../../src/components/ui';
import { Dashed, ReceiptLine, TornEdge } from '../../../src/components/Receipt';
import { C, fmt } from '../../../src/theme';

// v5: เข้าชุดกับใบสรุปบิล คำอธิบายเป็น Kanit ตัวเลขเป็น IBM Plex Mono (เดิมทั้งบรรทัดเป็น Courier)
const Line = ({ left, right, bold, muted, size = 14 }: { left: string; right?: string; bold?: boolean; muted?: boolean; size?: number }) => (
  <ReceiptLine left={left} right={right} strong={bold} muted={muted} size={size} />
);
const Dash = () => <Dashed style={{ marginVertical: 8 }} />;

export default function ReceiptScreen() {
  const { id, person } = useLocalSearchParams<{ id: string; person: string }>();
  const { bill, update, perms } = useBill(id);
  const wealth = useWealth();
  const store = useStore();
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- native view handle for view-shot
  const shot = useRef<any>(null);
  const split = useMemo(() => {
    if (!bill) return null;
    const s = computeSplit(bill);
    if (!isForeign(bill.currency)) return s;
    const people = s.people.map((p) => ({ ...p, total: toThb(p.total, bill.currency) }));
    return { ...s, people };
  }, [bill]);
  if (!bill || !split || !person) return null;

  const tip = roundUpForTip(split, bill.tipBy ?? {}).rows.find((r) => r.personId === person) ?? null;
  const r = personReceipt(bill, split, person, tip);
  const payerId = payerOf(bill, perms?.userId, store.myName);
  const payer = bill.people.find((p) => p.id === payerId);
  const canMark = !!perms?.bill.collector && !bill.closedAt && person !== payerId;

  const setPaid = (paid: boolean) => {
    if (!canMark) return notAllowed(perms, 'markPaid');
    update((b) => {
      const next = { ...(b.paidAt ?? {}) };
      if (paid) next[person] = new Date().toISOString();
      else delete next[person];
      return { ...b, paidAt: next };
    });
  };

  const share = async () => {
    if (!(await Sharing.isAvailableAsync())) return Alert.alert('แชร์รูปไม่ได้', 'เครื่องนี้ส่งรูปจากแอปไม่ได้');
    setBusy(true);
    try {
      const uri = await captureRef(shot, { format: 'png', quality: 1 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `ใบรับเงินของ ${r.name}` });
    } catch {
      // closed the share sheet
    } finally {
      setBusy(false);
    }
  };

  const paidWhen = r.paidAt ? formatDateTime(new Date(r.paidAt)) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={`ใบรับเงินของ ${r.name}`} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 14 }}>
        <View ref={shot} collapsable={false} style={{ backgroundColor: C.bg }}>
        <TornEdge color={C.surface} top />
        <View style={{ backgroundColor: C.surface, paddingHorizontal: 18, paddingVertical: 16 }}>
          <T style={{ textAlign: 'center', fontSize: 24, fontWeight: '500', letterSpacing: 8 }}>ขอทาน</T>
          <T style={{ textAlign: 'center', fontSize: 15 }}>ใบรับเงิน (ส่วนของ {r.name})</T>
          <T style={{ textAlign: 'center', fontSize: 12, color: C.muted }}>ไม่ใช่ใบกำกับภาษี</T>
          <Dash />
          <Line left={`บิล: ${bill.title || 'ไม่มีชื่อ'}`} />
          {bill.restaurant || bill.date ? <Line left={`${bill.restaurant ? 'ที่' : 'วันที่'}: ${[bill.restaurant, bill.date].filter(Boolean).join(', ')}`} /> : null}
          <Line left={`เลขที่ ${r.no}`} right={payer ? `คนออก: ${payer.name}` : undefined} />
          <Dash />
          {r.items.map((l, i) => (
            <Line key={`${i}-${l.label}`} left={`${l.qty ? `${l.qty}x`.padEnd(5) : ''}${l.label}`} right={fmt(l.amount)} />
          ))}
          <Dash />
          <Line left={`รวม ${r.items.length} รายการ`} right={fmt(r.food)} />
          {r.charges.map((l, i) => (
            <Line key={`c${i}-${l.label}`} left={l.label} right={fmt(l.amount)} />
          ))}
          {Math.abs(r.adjustment) >= 0.005 ? <Line left="ปัดเศษตามใบเสร็จ" right={fmt(r.adjustment)} /> : null}
          <Line left="ส่วนของคุณ" right={fmt(r.share)} bold />
          {r.tip > 0 ? <Line left="ปัดเศษเพิ่ม" right={fmt(r.tip)} /> : null}
          <Dash />
          <Line left="รวมทั้งสิ้น" right={fmt(r.total)} bold size={20} />
          <Dash />
          {paidWhen ? <Line left={`คนออกเงินยืนยันว่าได้รับแล้ว ${paidWhen}`} /> : <Line left="ยังไม่ได้ยืนยันว่าได้รับเงิน" muted />}
          <View style={{ height: 12 }} />
          <T style={{ textAlign: 'center', fontSize: 14 }}>{'หารด้วยแอปขอทาน'}</T>
          <T style={{ textAlign: 'center', fontSize: 12, color: C.muted }}>นังหนู, ชุด{tierFor(wealth).name}</T>
        </View>
        <TornEdge color={C.surface} />
        </View>

        {canMark ? (
          r.paidAt ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CircleCheck size={22} color={C.surface} fill={C.ok} />
              <T style={{ flex: 1 }}>ได้รับเงินแล้ว {paidWhen}</T>
              <Button kind="secondary" label="ยกเลิก" icon={<Undo2 size={16} color={C.ink} />} onPress={() => setPaid(false)} />
            </View>
          ) : (
            <Button label={`ได้รับเงินจาก ${r.name} แล้ว`} icon={<CircleCheck size={20} color={C.onStrong} />} onPress={() => setPaid(true)} />
          )
        ) : !r.paidAt && payer && person !== payerId && !perms?.bill.collector ? (
          <T style={{ textAlign: 'center', color: C.muted, fontSize: 13 }}>{`รอ ${payer.name} ยืนยันว่าเงินเข้าแล้ว`}</T>
        ) : null}
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24 }}>
        <Button kind={canMark && !r.paidAt ? 'secondary' : 'primary'} label={busy ? 'กำลังทำรูป…' : 'ส่งใบรับเงิน'} icon={<Share2 size={20} color={canMark && !r.paidAt ? C.ink : C.onStrong} />} disabled={busy} onPress={share} />
      </View>
      <BillFinish billId={bill.id} />
    </SafeAreaView>
  );
}
