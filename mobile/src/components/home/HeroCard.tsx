/**
 * การ์ดใหญ่ของหน้าแรก มี 3 สภาพ (v6): ผู้ใช้ใหม่ = กระดาษ "บิลแรกของคุณ", มีคนค้าง = ยอดรอเก็บกับวงความคืบหน้า,
 * ไม่มีใครค้าง = ยอดเดือนนี้
 */
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { splitInThb } from '../../companion';
import { MONO } from '../../fonts';
import { useStore } from '../../store';
import { C, fmt, ON_DARK, shadow } from '../../theme';
import { Dashed, ProgressRing, ReceiptCard } from '../Receipt';
import { Button, CheckDot, T } from '../ui';
import { useCollect } from './CollectContext';
import { HomeMascot } from './HomeMascot';

export function HeroCard() {
  const { bills, companion } = useStore();
  const { owed } = useCollect();
  const isNew = !Object.keys(bills).length;
  return (
    <ReceiptCard color={isNew ? C.surface : C.strong} style={[{ marginTop: companion === 'hidden' ? 0 : 30 }, isNew && shadow]} perch={<HomeMascot />}>
      {isNew ? <FirstBill /> : owed.rows.length ? <ToCollect /> : <ThisMonth />}
    </ReceiptCard>
  );
}

const FIRST_STEPS = [
  { title: 'ถ่ายใบเสร็จ', sub: 'หนูอ่านรายการกับราคาให้ บิลยาวถ่ายต่อเป็นช่วงได้' },
  { title: 'แตะว่าใครหารอะไร', sub: 'ค่าบริการ VAT ส่วนลด หารตามสัดส่วนให้เอง' },
  { title: 'ส่งยอดเข้าไลน์', sub: 'ใครยังไม่โอน หนูช่วยทวงแบบไม่ประจาน' },
];

function FirstBill() {
  const store = useStore();
  const start = (next: 'scan' | 'people') => {
    const { id } = store.createBill();
    router.push({ pathname: '/bill/[id]', params: { id } });
    router.push({ pathname: `/bill/[id]/${next}`, params: { id } });
  };
  return (
    <>
      <T style={{ fontSize: 18, fontWeight: '500', paddingRight: store.companion === 'hidden' ? 0 : 60 }}>บิลแรกของคุณ</T>
      <T style={{ fontSize: 13, fontWeight: '300', color: C.muted }}>หารแบบนี้ ไม่ต้องกดเครื่องคิดเลข</T>
      <Dashed />
      <View style={{ gap: 12 }}>
        {FIRST_STEPS.map((st, i) => (
          <View key={st.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <T style={[MONO, { width: 24, fontSize: 15, fontWeight: '500', color: C.strong }]}>{`0${i + 1}`}</T>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 15 }}>{st.title}</T>
              <T style={{ fontSize: 12, fontWeight: '300', color: C.muted }}>{st.sub}</T>
            </View>
          </View>
        ))}
      </View>
      <Dashed style={{ marginVertical: 14 }} />
      <Button label="ถ่ายใบเสร็จแรก" icon={<Camera size={20} color={C.onStrong} />} onPress={() => start('scan')} style={{ minHeight: 52 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 6 }}>
        <T style={{ fontSize: 13, fontWeight: '300', color: C.muted }}>ไม่มีใบเสร็จก็ได้ </T>
        <Pressable accessibilityRole="button" onPress={() => start('people')} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T style={{ fontSize: 13, color: C.accentInk, textDecorationLine: 'underline' }}>กรอกเอง</T>
        </Pressable>
      </View>
    </>
  );
}

/** ตัวเลขใหญ่บนการ์ดสีเข้ม */
function BigAmount({ label, amount }: { label: string; amount: number }) {
  return (
    <View style={{ flex: 1 }}>
      <T style={{ color: ON_DARK.muted, fontSize: 14 }}>{label}</T>
      <T style={{ color: C.onStrong, fontSize: 34, fontWeight: '500', fontVariant: ['tabular-nums'] }}>{fmt(amount)} ฿</T>
    </View>
  );
}

function ToCollect() {
  const { owed, owedNames } = useCollect();
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <BigAmount label="รอเก็บเงินอยู่" amount={owed.total} />
        <ProgressRing done={owed.paid} total={owed.debtors} bg={C.strong} />
      </View>
      <Dashed color={ON_DARK.line} />
      {/* รายชื่อคนค้างอยู่ใน "ใครยังไม่โอน" ข้างล่างแล้ว ตรงนี้บอกแค่จำนวน */}
      <T style={{ color: ON_DARK.muted, fontSize: 14 }}>
        {owedNames.length} คน จาก {owed.bills} บิล
      </T>
    </>
  );
}

function ThisMonth() {
  const { owed } = useCollect();
  const now = new Date();
  const bills = Object.values(useStore().bills).filter((b) => {
    const d = new Date(b.createdAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  /** บิลเงินต่างประเทศที่ยังไม่มีอัตรา ยังคิดเป็นบาทไม่ได้ */
  const inBaht = bills.filter((b) => !b.currency || b.currency.code === 'THB' || b.currency.rate > 0);
  const total = inBaht.reduce((sum, b) => sum + splitInThb(b).grandTotal, 0);
  const friends = new Set(bills.flatMap((b) => b.people.map((p) => p.name.trim()).filter(Boolean))).size;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <BigAmount label="เดือนนี้หารไป" amount={total} />
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <T style={{ color: C.onStrong, fontWeight: '500' }}>{bills.length} บิล</T>
          <T style={{ color: ON_DARK.muted, fontSize: 13 }}>{friends} คน</T>
        </View>
      </View>
      {owed.debtors > 0 ? (
        <>
          <Dashed color={ON_DARK.line} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <CheckDot size={22} color={C.ok} />
            <T style={{ color: C.onStrong, fontSize: 14, flex: 1 }}>เก็บครบทุกบิลแล้ว</T>
            <T style={{ color: ON_DARK.muted, fontSize: 13 }}>
              {owed.paid}/{owed.debtors} คน
            </T>
          </View>
        </>
      ) : null}
    </>
  );
}
