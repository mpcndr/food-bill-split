/** ใครจ่ายเท่าไหร่: ยอดของแต่ละคน เลือกคนออกเงิน แล้วส่งยอดเป็นรูปเข้าไลน์ แต่ละส่วนอยู่ใน src/components/summary */
import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useBillPolling } from '../../../src/bill/useBillPolling';
import { BillFinish } from '../../../src/components/BillFinish';
import { PayerRow } from '../../../src/components/summary/PayerRow';
import { PayerSheet } from '../../../src/components/summary/PayerSheet';
import { PeopleGrid } from '../../../src/components/summary/PeopleGrid';
import { SendBar, SendPicture } from '../../../src/components/summary/SendBar';
import { SummaryProvider } from '../../../src/components/summary/SummaryContext';
import { SummaryMascot } from '../../../src/components/summary/SummaryMascot';
import { SummaryTop } from '../../../src/components/summary/SummaryTop';
import { Header, Screen } from '../../../src/components/ui';
import { useBill } from '../../../src/store';

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // เพื่อนเปิดค้างไว้: พอคนสร้างบิลส่งยอด ปุ่มส่งขึ้นเอง
  useBillPolling(id);
  if (!useBill(id).bill) return null;
  return (
    <SummaryProvider>
      <Screen>
        <Header title="ใครจ่ายเท่าไหร่" />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 260, gap: 12 }}>
          <SummaryTop />
          <PayerRow />
          <PeopleGrid />
        </ScrollView>
        <SummaryMascot />
        <BillFinish billId={id} />
        <PayerSheet />
        <SendBar />
        <SendPicture />
      </Screen>
    </SummaryProvider>
  );
}
