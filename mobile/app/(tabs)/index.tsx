/**
 * แท็บบิล (หน้าแรก) แต่ละส่วนอยู่ใน src/components/home
 * การ์ดใหญ่ (HeroCard) / เข้าบิลเพื่อน / ใครยังไม่โอน (OwedList) / บิลล่าสุด (RecentBills)
 * เริ่มบิลใหม่จากปุ่มกลางของแถบเมนู ตั้งค่าและเวอร์ชันอยู่แท็บฉัน
 */
import { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { BillFinish } from '../../src/components/BillFinish';
import { CollectProvider, useCollect } from '../../src/components/home/CollectContext';
import { HeroCard } from '../../src/components/home/HeroCard';
import { JoinCard } from '../../src/components/home/JoinCard';
import { NagPicture } from '../../src/components/home/NagPicture';
import { OwedList } from '../../src/components/home/OwedList';
import { PayoutReminder } from '../../src/components/home/PayoutReminder';
import { RecentBills } from '../../src/components/home/RecentBills';
import { Screen, T } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { C } from '../../src/theme';

export default function Home() {
  const { ready, tutorialSeen, myName } = useStore();
  // first open: the tutorial, once
  useEffect(() => {
    if (ready && !tutorialSeen) router.push('/tutorial');
  }, [ready, tutorialSeen]);
  if (!ready) return <Screen />;

  return (
    <CollectProvider>
      <Screen edges={['top']}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150, gap: 16 }}>
          <View>
            <T style={{ color: C.muted, fontSize: 13 }}>{myName ? `สวัสดี ${myName}` : 'ขอทาน'}</T>
            <T style={{ fontSize: 26, fontWeight: '700' }}>วันนี้หารกับใครดี</T>
          </View>
          <PayoutReminder />
          <HeroCard />
          <JoinCard />
          <OwedList />
          <RecentBills />
        </ScrollView>
        <CallMascotBack />
        <FinishedBill />
        <NagPicture />
      </Screen>
    </CollectProvider>
  );
}

/** คนสุดท้ายโอนครบจากหน้าแรก: ถามปิดจ็อบหลังการ์ด "ยกเลิก" หายไป */
function FinishedBill() {
  const { finished } = useCollect();
  return finished ? <BillFinish billId={finished} delay={4300} /> : null;
}

function CallMascotBack() {
  const { companion, setCompanion } = useStore();
  if (companion !== 'hidden') return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => setCompanion('normal')} style={{ position: 'absolute', right: 16, bottom: 16, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.accentSoft, justifyContent: 'center' }}>
      <T style={{ color: C.accentInk, fontSize: 13 }}>เรียกนังหนูกลับมา</T>
    </Pressable>
  );
}
