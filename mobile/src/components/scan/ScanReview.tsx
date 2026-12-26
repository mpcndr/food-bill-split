import { ScrollView } from 'react-native';
import { Archive, Camera, Plus } from 'lucide-react-native';
import { currencyInfo, reviewWarnings } from '@bill/shared';
import { useOpenBill } from '../../bill/useOpenBill';
import { FEATURES } from '../../features';
import { C } from '../../theme';
import { CurrencyField } from '../CurrencyField';
import { BottomBar, Button, Card, Notice, T } from '../ui';
import { LongBill } from './LongBill';
import { useParsed, useScan } from './ScanContext';
import { ScanItemRow } from './ScanItemRow';
import { GapNotice, ReceiptTotals } from './ScanTotals';
import { UnreadLines } from './UnreadLines';

/** ขั้นตรวจ: แก้ชื่อกับราคาที่อ่านผิด แล้วเอาเข้าบิล */
export function ScanReview() {
  const parsed = useParsed();
  const { addBlank, backToPick } = useScan();
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 10 }} keyboardShouldPersistTaps="handled">
        <ReceiptCurrency />
        <LongBill />
        {/* redone on every edit: a fixed price makes the 'doesn't add up' warning go away */}
        {reviewWarnings(parsed).map((w, i) => (
          <Notice key={`${i}-${w}`} tone="pink">
            {w}
          </Notice>
        ))}
        {parsed.items.map((row) => (
          <ScanItemRow key={row.key} row={row} />
        ))}
        <Button kind="dashed" label="เพิ่มรายการที่อ่านไม่เจอ" icon={<Plus size={18} />} onPress={addBlank} />
        <Button kind="dashed" label="ถ่ายใบนี้ใหม่" icon={<Camera size={18} />} onPress={backToPick} />
        <GapNotice />
        <UnreadLines />
        <ReceiptTotals />
      </ScrollView>
      <ReviewButtons />
    </>
  );
}

function ReviewButtons() {
  const parsed = useParsed();
  const { reshoot, keepForLater, confirm } = useScan();
  return (
    <BottomBar>
      {parsed.notReceipt ? (
        <Button style={{ flex: 1 }} label="ถ่ายใบเสร็จใหม่" icon={<Camera size={20} />} onPress={reshoot} />
      ) : (
        <>
          <Button kind="secondary" style={{ width: 130 }} label="เก็บไว้ก่อน" icon={<Archive size={18} />} onPress={keepForLater} />
          <Button style={{ flex: 1 }} label="ใช้รายการนี้" onPress={confirm} disabled={!parsed.items.length} />
        </>
      )}
    </BottomBar>
  );
}

/** ใบเสร็จเงินต่างประเทศ */
function ReceiptCurrency() {
  const { bill, update } = useOpenBill();
  const { notReceipt, currency } = useParsed();
  if (notReceipt) return null;
  if (!FEATURES.foreignCurrency) return currency ? <Notice>{`ใบนี้ดูเหมือนเป็นเงิน${currencyInfo(currency).name} หนูหารตามตัวเลขในใบให้ ยังไม่แปลงเป็นบาทนะ`}</Notice> : null;
  if (!currency && !bill.currency) return null;
  return (
    <Card tone="soft" style={{ gap: 6 }}>
      {currency && currency !== (bill.currency?.code ?? 'THB') ? <T style={{ fontSize: 13, color: C.accentInk }}>ใบนี้ดูเหมือนเป็นเงิน{currencyInfo(currency).name} ใช่ไหม</T> : null}
      <CurrencyField value={bill.currency} onChange={(c) => update((b) => ({ ...b, currency: c }))} />
    </Card>
  );
}
