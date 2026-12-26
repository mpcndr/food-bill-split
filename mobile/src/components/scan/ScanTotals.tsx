import { View } from 'react-native';
import { C, fmt } from '../../theme';
import { Card, Notice, T } from '../ui';
import { useParsed, useScan } from './ScanContext';

/** รวมรายการแล้วตรงกับยอดในใบเสร็จไหม */
export function GapNotice() {
  const { check } = useScan();
  if (!check || check.gap === null) return null;
  const { gap } = check;
  const ok = Math.abs(gap) < 0.01;
  return (
    <Notice tone={ok ? 'soft' : 'pink'} size={14}>
      {ok ? `รวม ${fmt(check.itemsNet)} ตรงกับใบเสร็จ` : gap > 0 ? `ขาดอีก ${fmt(gap)} น่าจะมีรายการที่หนูอ่านไม่เจอ` : `เกินใบเสร็จ ${fmt(-gap)} เช็กบรรทัดที่ไม่ใช่รายการ`}
    </Notice>
  );
}

/** ยอดท้ายใบที่อ่านได้ */
export function ReceiptTotals() {
  const { subtotal, serviceCharge, vat, discount, total } = useParsed();
  const rate = (r: number | null | undefined) => (r ? ` ${r}%` : '');
  const rows: [string, number | null][] = [
    ['Subtotal', subtotal.value],
    [`Service Charge${rate(serviceCharge.rate)}`, serviceCharge.value],
    [`VAT${rate(vat.rate)}`, vat.value],
    ['ส่วนลด', discount.value],
    ['ยอดสุทธิ', total.value],
  ];
  return (
    <Card tone="soft" style={{ gap: 6 }}>
      {rows.map(([label, value]) => (
        <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T style={{ color: C.muted }}>{label}</T>
          <T style={{ color: value === null ? C.accentInk : C.ink }}>{value === null ? 'ไม่พบ' : fmt(value)}</T>
        </View>
      ))}
    </Card>
  );
}
