import { usePayChannel, useStore } from '../../store';
import { NagCard } from '../NagCard';
import { OffScreen } from '../ui';
import { useCollect } from './CollectContext';

/** รูปทวงที่จะส่ง วาดไว้นอกจอ */
export function NagPicture() {
  const store = useStore();
  const pay = usePayChannel();
  const { nagRow, nagShot } = useCollect();
  if (!nagRow) return null;
  const bill = store.bills[nagRow.billId];
  return (
    <OffScreen>
      <NagCard
        shotRef={nagShot}
        row={nagRow}
        where={bill ? [bill.restaurant, bill.date.split(' ')[0]].filter(Boolean).join(', ') : ''}
        promptpay={pay.promptpay}
        qrImage={pay.qrImage}
        qrData={pay.qrData}
        payee={store.myName || null}
        cute={store.mascot.nag}
      />
    </OffScreen>
  );
}
