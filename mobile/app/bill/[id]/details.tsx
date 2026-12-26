/**
 * รายละเอียดบิล (เปิดจากปุ่มดินสอบนหัวบิล): ของที่แก้นาน ๆ ครั้ง ย้ายออกจากหน้าบิล
 * ให้หน้าบิลเหลือแบบ V5Bill คือ ขั้นตอน ยอดรวม รายการ แล้วปุ่มขั้นต่อไป
 * ในนี้มี ชื่อบิล ร้าน วันที่ สกุลเงิน วิธีหาร ค่าบริการ คนในบิล ชวนเพื่อน และลบบิล
 */
import type { ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, Percent, Store, Trash2, UserPlus, Users } from 'lucide-react-native';
import { isForeign, type SplitMode } from '@bill/shared';
import { useBill, useStore } from '../../../src/store';
import { Card, IconTile, Segmented, T } from '../../../src/components/ui';
import { DateTimeField } from '../../../src/components/DateTimeField';
import { CurrencyField } from '../../../src/components/CurrencyField';
import { FEATURES } from '../../../src/features';
import { C, shadow, TINTS } from '../../../src/theme';
import { FONT, INPUT_FONT } from '../../../src/fonts';

function Row({ icon, tint, title, sub, onPress, danger }: { icon: ReactNode; tint: string; title: string; sub?: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ backgroundColor: C.surface, borderRadius: 20, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1 }, shadow]}>
      <IconTile size={40} tint={tint}>
        {icon}
      </IconTile>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '500', color: danger ? C.accentInk : C.ink }}>{title}</T>
        {sub ? <T style={{ color: C.muted, fontSize: 12, fontWeight: '300' }}>{sub}</T> : null}
      </View>
      <ChevronRight size={20} color={C.muted} />
    </Pressable>
  );
}

export default function BillDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bill, update, perms } = useBill(id);
  const store = useStore();
  if (!bill) return null;

  const go = (screen: 'people' | 'charges' | 'invite' | 'delete') => {
    router.back();
    // ปิดแผ่นนี้ก่อน แล้วค่อยเปิดหน้าถัดไปจากหน้าบิล
    setTimeout(() => router.push({ pathname: `/bill/[id]/${screen}`, params: { id: bill.id } }), 250);
  };
  const invite = () => (store.myName ? go('invite') : (router.back(), setTimeout(() => router.push({ pathname: '/profile', params: { then: `/bill/${bill.id}/invite` } }), 250)));
  const chargeText = bill.charges.length
    ? bill.charges.map((c) => `${c.kind === 'service' ? 'SC' : c.kind === 'vat' ? 'VAT' : c.label}${c.rate ? ` ${c.rate}%` : ''}`).join(', ')
    : 'ไม่มี';

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 24, paddingBottom: 48, gap: 12 }} keyboardShouldPersistTaps="handled">
      <T style={{ fontSize: 20, fontWeight: '500' }}>รายละเอียดบิล</T>

      <Card style={{ gap: 8 }}>
        <TextInput
          value={bill.title}
          onChangeText={(t) => update((b) => ({ ...b, title: t }))}
          placeholder="ชื่อบิล เช่น ชาบูวันศุกร์"
          placeholderTextColor={C.muted}
          accessibilityLabel="ชื่อบิล"
          style={{ fontSize: 20, fontFamily: FONT.medium, color: C.ink, paddingVertical: 4 }}
        />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <IconTile size={40} tint={TINTS[1]}>
            <Store size={18} color={C.ink} />
          </IconTile>
          <TextInput value={bill.restaurant} onChangeText={(t) => update((b) => ({ ...b, restaurant: t }))} placeholder="ร้าน / สถานที่" placeholderTextColor={C.muted} accessibilityLabel="ร้านหรือสถานที่" style={{ ...INPUT_FONT, flex: 1, backgroundColor: C.soft, borderRadius: 12, padding: 10, color: C.ink }} />
        </View>
        <DateTimeField value={bill.date} onChange={(v) => update((b) => ({ ...b, date: v }))} />
        {FEATURES.foreignCurrency || isForeign(bill.currency) ? <CurrencyField value={bill.currency} onChange={(c) => update((b) => ({ ...b, currency: c }))} /> : null}
      </Card>

      <Segmented<SplitMode>
        label="วิธีหาร"
        value={bill.splitMode}
        onChange={(v) => update((b) => ({ ...b, splitMode: v }))}
        options={[
          { value: 'by-item', label: 'หารตามรายการ' },
          { value: 'equal', label: 'หารเท่ากัน' },
        ]}
      />

      <Row icon={<Users size={18} color={C.ink} />} tint={TINTS[0]} title="ใครมาบ้าง" sub={bill.people.length ? bill.people.map((p) => p.name).join(', ') : 'ยังไม่มีคน'} onPress={() => go('people')} />
      <Row icon={<Percent size={18} color={C.ink} />} tint={TINTS[3]} title="ค่าบริการ / ภาษี / ส่วนลด" sub={chargeText} onPress={() => go('charges')} />
      {perms?.bill.manageMembers ? <Row icon={<UserPlus size={18} color={C.ink} />} tint={TINTS[2]} title="ชวนเพื่อนเข้าบิล" sub="ส่งลิงก์ เพื่อนใส่ชื่อแล้วเข้ามาเลือกเองได้" onPress={invite} /> : null}
      {perms?.bill.delete ? (
        <View style={{ marginTop: 8 }}>
          <Row icon={<Trash2 size={18} color={C.accentInk} />} tint={C.accentSoft} title="ลบบิลนี้" onPress={() => go('delete')} danger />
        </View>
      ) : null}
    </ScrollView>
  );
}
