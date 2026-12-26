import { useState } from 'react';
import { Lock, ReceiptText } from 'lucide-react-native';
import { useBillNav } from '../../bill/useBillNav';
import { useBillProgress } from '../../bill/useBillProgress';
import { useOpenBill } from '../../bill/useOpenBill';
import { C } from '../../theme';
import { BillFinish } from '../BillFinish';
import { BottomBar, Button } from '../ui';

/** ปุ่มขั้นต่อไปของบิล และแผ่นถามปิดจ็อบ */
export function BillFooter() {
  const { bill } = useOpenBill();
  const { progress, canClose } = useBillProgress();
  const { go } = useBillNav();
  const [askClose, setAskClose] = useState(false);
  const ready = bill.people.length > 1 && bill.items.length > 0;
  return (
    <>
      <BottomBar>
        {progress.stage === 'done' ? (
          <>
            <Button kind={canClose ? 'secondary' : 'primary'} style={{ flex: 1 }} label="ดูใบสรุปบิล" icon={<ReceiptText size={20} color={C.onStrong} />} onPress={() => go('done')} />
            {canClose ? <Button style={{ flex: 1 }} label="ปิดจ็อบ" icon={<Lock size={18} color={C.onStrong} />} onPress={() => setAskClose(true)} /> : null}
          </>
        ) : (
          <Button style={{ flex: 1 }} label={ready ? 'ดูว่าใครจ่ายเท่าไหร่' : 'ใส่คนกับรายการก่อน'} disabled={!ready} onPress={() => go('summary')} />
        )}
      </BottomBar>
      <BillFinish billId={bill.id} ask={askClose} onAsked={() => setAskClose(false)} />
    </>
  );
}
