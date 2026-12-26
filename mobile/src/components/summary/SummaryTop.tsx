import { View } from 'react-native';
import { useOpenBill } from '../../bill/useOpenBill';
import { C, fmt, R } from '../../theme';
import { Card, Notice, Pill, T } from '../ui';
import { useSummary } from './SummaryContext';

/** ยอดรวม ป้ายว่าตรงกับใบเสร็จไหม และเรื่องที่ต้องดูก่อนส่งยอด */
export function SummaryTop() {
  const { bill } = useOpenBill();
  const { split, original, clean, needsRate, currency } = useSummary();
  return (
    <>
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
        <Notice tone="pink">บิลนี้เป็นเงินต่างประเทศ ใส่อัตราแลกเปลี่ยนในหน้าบิลก่อน หนูถึงคิดเป็นบาทได้</Notice>
      ) : currency ? (
        <Notice>{`บิลเป็นเงิน${currency.name} ${currency.symbol}${fmt(original.grandTotal)} คิดเป็นบาทที่ 1 ${currency.code} = ${currency.rate} ฿`}</Notice>
      ) : null}
      {split.issues
        .filter((i) => i.level !== 'info')
        .map((i, k) => (
          <Notice key={k} tone="pink">
            {i.message}
          </Notice>
        ))}
    </>
  );
}
