import { QrCode } from 'lucide-react-native';
import { useOpenBill } from '../../bill/useOpenBill';
import { fmt } from '../../theme';
import { PayCard } from '../PayCard';
import { BottomBar, Button, OffScreen, WaitNote } from '../ui';
import { useSummary } from './SummaryContext';

/** ปุ่มส่งยอดเข้าไลน์ เพื่อนยังไม่เห็นจนกว่าคนสร้างบิลจะส่งยอด */
export function SendBar() {
  const { closed, perms } = useOpenBill();
  const { canSend, sharing, needsRate, pay, send } = useSummary();
  if (closed) return null;
  if (!canSend)
    return perms ? (
      <BottomBar>
        <WaitNote text={perms.denied.sendAmounts} />
      </BottomBar>
    ) : null;
  return (
    <BottomBar>
      <Button label={sharing ? 'กำลังทำรูป…' : pay.kind ? 'ส่งยอด + QR เข้าไลน์' : 'ส่งยอดเข้าไลน์'} style={{ flex: 1 }} icon={<QrCode size={20} />} disabled={sharing || needsRate} onPress={() => send()} />
    </BottomBar>
  );
}

/** รูปที่จะส่ง วาดไว้นอกจอ */
export function SendPicture() {
  const { bill } = useOpenBill();
  const { picture, only, people, payer, payerId, pay, split, original, currency, chargesText } = useSummary();
  const rows = people.map((p) => ({ id: p.id, name: p.name, amount: p.amount, payer: p.id === payerId }));
  return (
    <OffScreen>
      <PayCard
        shotRef={picture}
        title={bill.title || bill.restaurant || 'หารบิล'}
        when={[bill.restaurant && bill.title ? bill.restaurant : '', bill.date].filter(Boolean).join(', ')}
        promptpay={pay.promptpay}
        qrImage={pay.qrImage}
        qrData={pay.qrData}
        payee={payer?.name ?? null}
        rows={only ? rows.filter((r) => r.id === only) : rows}
        single={!!only}
        total={split.grandTotal}
        charges={chargesText}
        note={currency ? `บิล ${currency.symbol}${fmt(original.grandTotal)} คิดที่ 1 ${currency.code} = ${currency.rate} ฿` : undefined}
      />
    </OffScreen>
  );
}
