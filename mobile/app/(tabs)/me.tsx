/**
 * แท็บฉัน: ของตั้งค่าทั้งหมดรวมที่เดียว (เดิมกระจายอยู่มุมบนขวาของหน้าแรก)
 * ชื่อเล่นกับเข้าระบบ / พร้อมเพย์รับเงิน / แก๊งเพื่อน / เข้าบิลเพื่อน / นังหนูคุยได้ไหม / วิธีใช้ / เวอร์ชัน
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, CircleHelp, DoorOpen, MessageCircle, Users, Wallet, X } from 'lucide-react-native';
import { APP_BUILT, APP_VERSION, formatPromptPayId, normalizePromptPayId } from '@bill/shared';
import { serverVersion } from '../../src/api';
import { useStore, type CompanionMode } from '../../src/store';
import { Avatar, IconTile, SectionTitle, T } from '../../src/components/ui';
import { Companion } from '../../src/components/Companion';
import { tierFor, useWealth } from '../../src/companion';
import { BRAND, C, R, shadow, TINTS } from '../../src/theme';
import { FONT } from '../../src/fonts';

const MODE: Record<CompanionMode, string> = { normal: 'คุยได้ตามปกติ', quiet: 'เงียบ', hidden: 'ซ่อนอยู่' };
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
  const [editPay, setEditPay] = useState(false);
  const [server, setServer] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    serverVersion().then(setServer);
  }, []);
  const pp = normalizePromptPayId(store.payout);
  const gangs = store.gangs ?? [];

  const companionMenu = () =>
    Alert.alert('นังหนู', 'อยากให้นังหนูทำตัวยังไงดี', [
      { text: 'คุยได้ตามปกติ', onPress: () => store.setCompanion('normal') },
      { text: 'ให้นังหนูเงียบ', onPress: () => store.setCompanion('quiet') },
      { text: 'ซ่อนนังหนู', style: 'destructive', onPress: () => store.setCompanion('hidden') },
      { text: 'ปิด', style: 'cancel' },
    ]);
  const askRemoveGang = (id: string, name: string) =>
    Alert.alert(`ลบแก๊ง ${name}?`, 'แค่ลบชื่อแก๊ง บิลเก่าไม่เปลี่ยน', [
      { text: 'ยกเลิก', style: 'cancel' },
      { text: 'ลบแก๊ง', style: 'destructive', onPress: () => store.removeGang(id) },
    ]);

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
          {editPay ? (
            <View style={{ padding: 14, gap: 6, borderBottomWidth: 1, borderBottomColor: C.soft }}>
              <T style={{ fontWeight: '600' }}>พร้อมเพย์รับเงิน</T>
              <TextInput
                value={store.payout}
                onChangeText={(t) => store.setPayout(t.replace(/[^\d-]/g, ''))}
                onBlur={() => setEditPay(false)}
                autoFocus
                keyboardType="number-pad"
                placeholder="เบอร์มือถือ หรือเลขบัตรประชาชน"
                placeholderTextColor={C.muted}
                accessibilityLabel="พร้อมเพย์สำหรับรับเงิน"
                style={{ fontFamily: FONT.regular, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, fontSize: 16, color: C.ink }}
              />
              {store.payout && !pp ? <T style={{ color: C.accentInk, fontSize: 12 }}>ใส่เบอร์ 10 หลัก หรือเลขบัตร 13 หลัก</T> : null}
            </View>
          ) : (
            <Row icon={<Wallet size={18} color={C.ink} />} tint={TINTS[2]} title="พร้อมเพย์รับเงิน" value={pp ? formatPromptPayId(pp) : 'ยังไม่ใส่'} onPress={() => setEditPay(true)} />
          )}
          <Row icon={<DoorOpen size={18} color={C.ink} />} tint={TINTS[3]} title="เข้าบิลของเพื่อน" value="ใส่รหัส" onPress={() => router.push('/join')} />
          <Row icon={<MessageCircle size={18} color={C.ink} />} tint={TINTS[1]} title="นังหนู" value={`${MODE[store.companion]}, ชุด${tierFor(wealth).name}`} onPress={companionMenu} />
          <Row icon={<CircleHelp size={18} color={C.ink} />} tint={TINTS[0]} title="วิธีใช้" onPress={() => router.push('/tutorial')} last />
        </View>

        <View style={{ gap: 8 }}>
          <SectionTitle icon={<Users size={16} color={C.accentInk} />} title="แก๊งเพื่อน" right={gangs.length ? `${gangs.length} แก๊ง` : undefined} />
          {gangs.length ? (
            gangs.map((g) => (
              <View key={g.id} style={[{ backgroundColor: C.surface, borderRadius: R.md, padding: 12, gap: 6 }, shadow]}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <T style={{ fontWeight: '600', flex: 1 }}>{g.name}</T>
                  <Pressable accessibilityRole="button" accessibilityLabel={`ลบแก๊ง ${g.name}`} onPress={() => askRemoveGang(g.id, g.name)} hitSlop={8} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                    <X size={18} color={C.muted} />
                  </Pressable>
                </View>
                <T style={{ color: C.muted, fontSize: 13 }}>{g.members.join(', ')}</T>
              </View>
            ))
          ) : (
            <T style={{ color: C.muted, fontSize: 13 }}>ตอนใส่คนในบิล กด "เก็บเป็นแก๊ง" ครั้งหน้าแตะทีเดียวได้ทั้งแก๊ง</T>
          )}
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
