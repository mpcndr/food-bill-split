/**
 * แท็บฉัน: ของตั้งค่าทั้งหมดรวมที่เดียว (เดิมกระจายอยู่มุมบนขวาของหน้าแรก)
 * ชื่อเล่นกับเข้าระบบ / พร้อมเพย์รับเงิน / นังหนู (สวิตช์, /mascot) / แก๊งเพื่อน (/gangs) / เข้าบิลเพื่อน / วิธีใช้ / เวอร์ชัน
 * หน้าตาตาม V7Me ใน canvas
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, CircleHelp, DoorOpen, MessageCircle, Users, Wallet } from 'lucide-react-native';
import { APP_BUILT, APP_VERSION, formatPromptPayId, normalizePromptPayId } from '@bill/shared';
import { serverVersion } from '../../src/api';
import { useStore } from '../../src/store';
import { Avatar, IconTile, T } from '../../src/components/ui';
import { Companion } from '../../src/components/Companion';
import { tierFor, useWealth } from '../../src/companion';
import { BRAND, C, R, shadow, TINTS } from '../../src/theme';

const PROVIDER = { line: 'LINE', google: 'Google', apple: 'Apple' } as const;

function Row({ icon, tint, title, value, onPress, last }: { icon: ReactNode; tint: string; title: string; value?: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 60, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.soft }}>
      <IconTile size={36} tint={tint}>
        {icon}
      </IconTile>
      <T style={{ flex: 1 }}>{title}</T>
      {value ? <T style={{ color: C.muted, fontSize: 13 }}>{value}</T> : null}
      <ChevronRight size={18} color={C.muted} />
    </Pressable>
  );
}

export default function Me() {
  const store = useStore();
  const wealth = useWealth();
  const [server, setServer] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    serverVersion().then(setServer);
  }, []);
  const pp = normalizePromptPayId(store.payout);
  const gangs = store.gangs ?? [];

  const switchesOn = Object.values(store.mascot).filter(Boolean).length;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" accessibilityLabel="แก้ชื่อและเข้าระบบ" onPress={() => router.push('/profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={store.myName || '?'} size={56} />
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 22, fontWeight: '700' }}>{store.myName || 'ตั้งชื่อเล่น'}</T>
            <T style={{ color: C.muted, fontSize: 13 }}>{store.account ? `เข้าระบบด้วย ${PROVIDER[store.account.provider]} แล้ว` : 'ยังไม่เข้าระบบ บิลอยู่ในเครื่องนี้'}</T>
          </View>
          {store.account ? (
            <ChevronRight size={20} color={C.muted} />
          ) : (
            <View style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: R.pill, backgroundColor: BRAND.line, justifyContent: 'center' }}>
              <T style={{ color: BRAND.onLine, fontSize: 13, fontWeight: '700' }}>เข้าระบบ</T>
            </View>
          )}
        </Pressable>

        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg }, shadow]}>
          <Row
            icon={<Wallet size={18} color={C.ink} />}
            tint={TINTS[2]}
            title="ช่องทางรับเงิน"
            value={store.payQr ? 'QR ธนาคาร' : pp ? formatPromptPayId(pp) : 'ยังไม่ใส่'}
            onPress={() => router.push('/payout')}
          />
          <Row icon={<MessageCircle size={18} color={C.ink} />} tint={TINTS[1]} title="นังหนู" value={store.mascot.show ? `เปิดอยู่ ${switchesOn} จาก 5` : 'ซ่อนอยู่'} onPress={() => router.push('/mascot')} />
          <Row icon={<Users size={18} color={C.ink} />} tint={TINTS[0]} title="แก๊งเพื่อน" value={gangs.length ? `${gangs.length} แก๊ง` : 'ยังไม่มี'} onPress={() => router.push('/gangs')} />
          <Row icon={<DoorOpen size={18} color={C.ink} />} tint={TINTS[3]} title="เข้าบิลของเพื่อน" value="ใส่รหัส" onPress={() => router.push('/join')} />
          <Row icon={<CircleHelp size={18} color={C.ink} />} tint={TINTS[4]} title="วิธีใช้" onPress={() => router.push('/tutorial')} last />
        </View>

        <T style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>
          {`ขอทาน เวอร์ชัน ${APP_VERSION} (${APP_BUILT})`}
          {server === undefined ? '' : server === null ? '\nเซิร์ฟเวอร์ติดต่อไม่ได้' : server === APP_VERSION ? '\nเซิร์ฟเวอร์ตรงกัน' : `\nเซิร์ฟเวอร์ยังเป็น ${server} รีสตาร์ตเซิร์ฟเวอร์ด้วยนะ`}
        </T>
      </ScrollView>
      <Companion bottom={16} level={tierFor(wealth).name} mood="idle" say={null} />
    </SafeAreaView>
  );
}
