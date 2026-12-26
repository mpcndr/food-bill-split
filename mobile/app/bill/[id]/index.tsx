/** หน้าบิล: ขั้นตอน ยอดรวม รายการ แล้วปุ่มขั้นต่อไป แต่ละส่วนอยู่ใน src/components/bill และดึงบิลเองด้วย useOpenBill */
import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Pencil, Plus } from 'lucide-react-native';
import { useBillNav } from '../../../src/bill/useBillNav';
import { useBillPolling } from '../../../src/bill/useBillPolling';
import { useBillProgress } from '../../../src/bill/useBillProgress';
import { useOpenBill } from '../../../src/bill/useOpenBill';
import { BillFooter } from '../../../src/components/bill/BillFooter';
import { DraftReceipts } from '../../../src/components/bill/DraftReceipts';
import { ItemList } from '../../../src/components/bill/ItemList';
import { SyncNotice } from '../../../src/components/bill/SyncNotice';
import { TotalCard } from '../../../src/components/bill/TotalCard';
import { WaitingBanner } from '../../../src/components/bill/WaitingBanner';
import { BillSteps } from '../../../src/components/BillSteps';
import { MissingBill } from '../../../src/components/MissingBill';
import { Button, Header, IconButton, Screen } from '../../../src/components/ui';
import { useBill, useStore } from '../../../src/store';
import { C } from '../../../src/theme';

export default function BillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill } = useBill(id);
  const { ready } = useStore();
  if (!ready) return <Screen />;
  return bill ? <OpenBill /> : <MissingBill id={id} />;
}

function OpenBill() {
  const { bill, closed } = useOpenBill();
  const { progress } = useBillProgress();
  const { go } = useBillNav();
  const waiting = useBillPolling(bill.id);
  return (
    <Screen>
      <Header
        title={bill.title || 'บิลใหม่'}
        subtitle={bill.date ? bill.date.split(' ')[0] : bill.restaurant || undefined}
        right={
          closed ? undefined : (
            <IconButton label="รายละเอียดบิล แก้ชื่อ สถานที่ วันที่ วิธีหาร ค่าบริการ" onPress={() => go('details')}>
              <Pencil size={20} color={C.ink} />
            </IconButton>
          )
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200, gap: 14 }} keyboardShouldPersistTaps="handled">
        <BillSteps progress={progress} />
        <SyncNotice />
        <TotalCard />
        <WaitingBanner count={waiting} />
        {bill.people.length < 2 && !closed ? <Button kind="dashed" label="เพิ่มเพื่อนที่มาด้วย" icon={<Plus size={20} color={C.ink} />} onPress={() => go('people')} /> : null}
        <DraftReceipts />
        <ItemList />
      </ScrollView>
      <BillFooter />
    </Screen>
  );
}
