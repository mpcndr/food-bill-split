/** การ์ดยอดรวมของหน้าบิล: ใบเสร็จสีเข้มขอบฉีก นังหนูนั่งบนขอบบน มียอด ค่าบริการ และคนในบิล */
import { Pressable, View } from 'react-native';
import { ChevronRight, Users } from 'lucide-react-native';
import { chargeNote, currencyInfo, formatDateTime, isForeign, toThb } from '@bill/shared';
import { billSay, matchesReceipt, unassignedItems } from '../../bill/billSay';
import { useBillNav } from '../../bill/useBillNav';
import { useBillProgress } from '../../bill/useBillProgress';
import { useOpenBill } from '../../bill/useOpenBill';
import { tierFor, useCheeky, useWealth } from '../../companion';
import { useStore } from '../../store';
import { C, fmt, ON_DARK } from '../../theme';
import { Companion } from '../Companion';
import { Dashed, ReceiptCard, Stamp } from '../Receipt';
import { AvatarStack, T } from '../ui';

export function TotalCard() {
  const { bill, closed } = useOpenBill();
  const { companion } = useStore();
  return (
    <ReceiptCard color={C.ink} style={{ marginTop: companion === 'hidden' ? 0 : 30 }} perch={<BillMascot />}>
      {closed ? <Stamp label="ปิดจ็อบ" date={formatDateTime(new Date(bill.closedAt!)).split(' ')[0]} color={C.okOnInk} bg={C.ink} size={86} style={{ position: 'absolute', right: 14, top: 24, zIndex: 1 }} /> : null}
      <Amounts />
      <Dashed color={ON_DARK.line} />
      <ChargesLine />
      <Dashed color={ON_DARK.line} />
      <PeopleLine />
    </ReceiptCard>
  );
}

function BillMascot() {
  const { bill, split, perms } = useOpenBill();
  const { progress, canClose } = useBillProgress();
  const wealth = useWealth();
  // cheeky pose: an item nobody shares yet (once a day)
  const inspect = useCheeky('inspect', bill.splitMode === 'by-item' && unassignedItems(bill, split).length > 0);
  const { mood, say } = billSay(bill, split, progress, { inspect, canClose, canSend: !!perms?.bill.send });
  return <Companion perch mood={mood} say={say} level={tierFor(wealth).name} />;
}

function Amounts() {
  const { bill, split } = useOpenBill();
  /** amounts in the receipt's own currency */
  const money = (n: number) => (isForeign(bill.currency) ? `${currencyInfo(bill.currency.code).symbol}${fmt(n)}` : `${fmt(n)} ฿`);
  return (
    <>
      <T style={{ color: ON_DARK.muted, fontSize: 14 }}>รวมทั้งบิล</T>
      {/* the whole bill, even while some items have nobody on them yet */}
      <T style={{ color: C.onStrong, fontSize: 34, fontWeight: '500', fontVariant: ['tabular-nums'] }}>{money(split.billTotal)}</T>
      {isForeign(bill.currency) ? <T style={{ color: ON_DARK.muted, fontSize: 13 }}>ประมาณ {fmt(toThb(split.billTotal, bill.currency))} ฿</T> : null}
      {Math.abs(split.billTotal - split.grandTotal) >= 0.005 ? <T style={{ color: ON_DARK.muted, fontSize: 13 }}>หารแล้ว {money(split.grandTotal)}</T> : null}
      {/* ตรงกับใบเสร็จ: นังหนูบอกเอง ไม่มีป้าย; ไม่ตรงต้องเห็นเสมอ แม้ซ่อนนังหนู */}
      {split.statedTotal !== null && !matchesReceipt(split) ? <T style={{ color: C.coin, fontSize: 13 }}>ใบเสร็จเขียน {money(split.statedTotal)} ยังไม่ตรง</T> : null}
    </>
  );
}

/** V8 แบบ C: ค่าบริการ / VAT บรรทัดเดียว แตะเพื่อดูหรือแก้ในแผ่น */
function ChargesLine() {
  const { bill, closed } = useOpenBill();
  const { go } = useBillNav();
  const note = chargeNote(bill);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${note} แตะเพื่อดูหรือแก้`}
      disabled={closed}
      onPress={() => go('charges')}
      hitSlop={6}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 36 }}
    >
      <T style={{ color: ON_DARK.muted, fontSize: 13, flex: 1 }} numberOfLines={2}>
        {note}
      </T>
      {closed ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <T style={{ color: C.onStrong, fontSize: 13, fontWeight: '500' }}>{bill.charges.length ? 'ดู / แก้' : 'เพิ่ม'}</T>
          <ChevronRight size={14} color={C.onStrong} />
        </View>
      )}
    </Pressable>
  );
}

/** who is in this bill: faces, +n past five, tap to see or change */
function PeopleLine() {
  const { bill, closed } = useOpenBill();
  const { go } = useBillNav();
  const names = bill.people.map((p) => p.name);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`คนในบิล ${names.join(', ')} ${closed ? '' : 'แตะเพื่อแก้'}`} disabled={closed} onPress={() => go('people')} hitSlop={8}>
        {names.length ? (
          <AvatarStack names={names} size={26} max={5} ring={C.ink} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Users size={14} color={ON_DARK.muted} />
            <T style={{ color: ON_DARK.muted, fontSize: 13 }}>ยังไม่มีคน</T>
          </View>
        )}
      </Pressable>
      <T style={{ color: ON_DARK.muted, fontSize: 13 }}>
        {names.length ? `${names.length} คน, ` : ''}
        {bill.items.length} รายการ
      </T>
    </View>
  );
}
