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
import { computeSplit, formatDateTime, isForeign, personReceipt, roundUpForTip, toThb } from '@bill/shared';
import { notAllowed, useBill } from '../../../src/store';
import { tierFor, useWealth } from '../../../src/companion';
import { Button, Header, T } from '../../../src/components/ui';
import { C, fmt, R } from '../../../src/theme';

const MONO = { fontFamily: 'Courier', fontVariant: ['tabular-nums' as const] };

function Line({ left, right, bold, muted, size = 14 }: { left: string; right?: string; bold?: boolean; muted?: boolean; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <T style={[MONO, { flex: 1, fontSize: size, fontWeight: bold ? '700' : '400', color: muted ? C.muted : C.ink }]}>{left}</T>
      {right !== undefined ? <T style={[MONO, { fontSize: size, fontWeight: bold ? '700' : '400', color: muted ? C.muted : C.ink }]}>{right}</T> : null}
    </View>
  );
}
const Dash = () => <View style={{ borderBottomWidth: 1, borderStyle: 'dashed', borderColor: C.border, marginVertical: 8 }} />;

export default function ReceiptScreen() {
  const { id, person } = useLocalSearchParams<{ id: string; person: string }>();
  const { bill, update, perms } = useBill(id);
  const wealth = useWealth();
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
  const payer = bill.people.find((p) => p.userId && p.userId === perms?.userId);
  const canMark = !!perms?.bill.edit;

  const setPaid = (paid: boolean) => {
    if (!canMark) return notAllowed(perms, 'ยืนยันว่าได้รับเงินได้เฉพาะคนออกเงิน');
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
        <View ref={shot} collapsable={false} style={{ backgroundColor: C.surface, borderRadius: R.md, padding: 18 }}>
          <T style={{ textAlign: 'center', fontSize: 26, fontWeight: '700', letterSpacing: 6 }}>ขอทาน</T>
          <T style={{ textAlign: 'center', fontSize: 15 }}>ใบรับเงิน (ส่วนของ {r.name})</T>
          <T style={{ textAlign: 'center', fontSize: 12, color: C.muted }}>ไม่ใช่ใบกำกับภาษี</T>
          <Dash />
          <Line left={`บิล: ${bill.title || 'ไม่มีชื่อ'}`} />
          {bill.restaurant || bill.date ? <Line left={`ร้าน: ${[bill.restaurant, bill.date].filter(Boolean).join(', ')}`} /> : null}
          <Line left={`เลขที่ ${r.no}`} right={payer ? `คนออก: ${payer.name}` : undefined} />
          <Dash />
          {r.items.map((l, i) => (
            <Line key={`${i}-${l.label}`} left={`${l.qty ? `${l.qty}x`.padEnd(5) : ''}${l.label}`} right={fmt(l.amount)} />
          ))}
          <Dash />
          <Line left={`รวมค่าอาหาร ${r.items.length} รายการ`} right={fmt(r.food)} />
          {r.charges.map((l, i) => (
            <Line key={`c${i}-${l.label}`} left={l.label} right={fmt(l.amount)} />
          ))}
          {Math.abs(r.adjustment) >= 0.005 ? <Line left="ปัดเศษตามใบเสร็จร้าน" right={fmt(r.adjustment)} /> : null}
          <Line left="ส่วนของคุณ" right={fmt(r.share)} bold />
          {r.tip > 0 ? <Line left="ทิปนังหนู (ปัดเศษ)" right={fmt(r.tip)} /> : null}
          <Dash />
          <Line left="รวมทั้งสิ้น" right={fmt(r.total)} bold size={20} />
          <Dash />
          {paidWhen ? <Line left={`คนออกเงินยืนยันว่าได้รับแล้ว ${paidWhen}`} /> : <Line left="ยังไม่ได้ยืนยันว่าได้รับเงิน" muted />}
          <View style={{ height: 12 }} />
          <T style={{ textAlign: 'center', fontSize: 14 }}>{r.tip > 0 ? `ขอบคุณที่ปัดเศษให้หนูน้า ${fmt(r.tip)} บาท` : 'หารด้วยแอปขอทาน'}</T>
          <T style={{ textAlign: 'center', fontSize: 12, color: C.muted }}>นังหนู, ชุด{tierFor(wealth).name}</T>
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
        ) : null}
      </ScrollView>
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 24 }}>
        <Button kind={canMark && !r.paidAt ? 'secondary' : 'primary'} label={busy ? 'กำลังทำรูป…' : 'ส่งใบรับเงิน'} icon={<Share2 size={20} color={canMark && !r.paidAt ? C.ink : C.onStrong} />} disabled={busy} onPress={share} />
      </View>
    </SafeAreaView>
  );
}
