import { Alert, Pressable, ScrollView, View } from 'react-native';
import { maxPieces, sharedEqually, stepPieces } from '@bill/shared';
import { Check, Pencil } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { notAllowed, useBill } from '../../../src/store';
import { Avatar, Button, DeleteButton, IconButton, Stepper, T } from '../../../src/components/ui';
import { C, fmt, R, shadow } from '../../../src/theme';

export default function ShareSheet() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const { bill, update, perms } = useBill(id);
  const item = bill?.items.find((i) => i.id === itemId);
  if (!bill || !item) return null;

  const p = perms?.items[item.id];
  const closed = !!bill.closedAt;
  const remove = () =>
    Alert.alert('ลบรายการนี้?', item.name || item.nameTh, [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ลบ',
        style: 'destructive',
        onPress: () => {
          update((b) => ({ ...b, items: b.items.filter((i) => i.id !== item.id) }));
          router.back();
        },
      },
    ]);
  const setShares = (shares: Record<string, number>) =>
    !p?.share ? notAllowed(perms, 'editShare') : update((b) => ({ ...b, items: b.items.map((i) => (i.id === item.id ? { ...i, shares } : i)) }));
  const total = bill.people.reduce((s, p) => s + (item.shares[p.id] ?? 0), 0);
  const ppp = total && item.lineTotal !== null ? item.lineTotal / total : 0;
  const max = maxPieces(item.qty);
  const equal = sharedEqually(item.shares);
  const eaters = bill.people.filter((p) => (item.shares[p.id] ?? 0) > 0).length;
  /** ใต้ราคา: บอกว่าหารกี่คน หรือชิ้นละเท่าไหร่ ไม่โชว์ "ส่วนละ" ที่แพงกว่าราคาจาน */
  const each = !total || item.lineTotal === null ? '' : total === item.qty && max > 1 ? `ชิ้นละ ${fmt(ppp)} ฿` : equal ? `หาร ${eaters} คน คนละ ${fmt(item.lineTotal / eaters)} ฿` : `หาร ${eaters} คน`;
  /** หลายชิ้น: เหลือหรือครบแล้ว */
  const note =
    closed || max === 1 || !total
      ? ''
      : total > max
        ? `มี ${max} ชิ้น กิน ${eaters} คน แบ่งเท่ากัน`
        : total < max
          ? `ลงไป ${total} จาก ${max} ชิ้น ถ้าไม่ใส่เพิ่ม จะหารทั้งหมดตามนี้`
          : eaters < bill.people.length || !equal
            ? `ครบ ${max} ชิ้นแล้ว${bill.people.some((p) => stepPieces(item.shares, p.id, 1, item.qty)) ? ' กด + ให้อีกคน = แบ่งกันคนละครึ่งชิ้น' : ''}`
            : '';

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 18, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {/* ชื่อยาวย่อตรงกลาง เห็นทั้งต้นและท้าย ชื่อเต็มดูได้ตอนกดแก้ */}
            <T style={{ fontSize: 22, fontWeight: '600', flexShrink: 1 }} numberOfLines={1} ellipsizeMode="middle" accessibilityLabel={item.name || item.nameTh}>
              {item.name || item.nameTh}
            </T>
            {p?.edit && !closed ? (
              <IconButton label="แก้รายการ" size={32} bg={C.line} onPress={() => router.replace({ pathname: '/bill/[id]/item', params: { id: bill.id, itemId: item.id } })}>
                <Pencil size={15} color={C.ink} />
              </IconButton>
            ) : null}
          </View>
          <T style={{ color: C.muted, fontSize: 13 }} numberOfLines={1} ellipsizeMode="middle">{[item.nameTh && item.name ? item.nameTh : '', item.qty !== null ? `${item.qty} ชิ้น` : ''].filter(Boolean).join(', ')}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T style={{ fontSize: 22 }}>{item.lineTotal === null ? '?' : `${fmt(item.lineTotal)} ฿`}</T>
          {each ? <T style={{ color: C.muted, fontSize: 12 }}>{each}</T> : null}
        </View>
      </View>
      {closed ? null : <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button kind="secondary" style={{ minHeight: 40, backgroundColor: C.accentSoft }} label="หารเท่ากันทุกคน" onPress={() => setShares(Object.fromEntries(bill.people.map((p) => [p.id, 1])))} />
        <Button kind="secondary" style={{ minHeight: 40 }} label="ล้าง" onPress={() => setShares({})} />
      </View>}
      {bill.people.map((p) => {
        const n = item.shares[p.id] ?? 0;
        const more = stepPieces(item.shares, p.id, 1, item.qty);
        const less = stepPieces(item.shares, p.id, -1, item.qty);
        const row = [{ flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 60, backgroundColor: C.surface, borderRadius: R.md, padding: 8, paddingLeft: 10 }, shadow];
        const who = (
          <>
            <Avatar name={p.name} size={36} />
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '600' }}>{p.name}</T>
              <T style={{ color: C.muted, fontSize: 12 }}>{n ? `${fmt(n * ppp)} ฿` : 'ไม่ได้กิน'}</T>
            </View>
          </>
        );
        // จานเดียว: แตะทั้งแถวว่ากินหรือไม่กิน ไม่มีตัวเลขให้กด
        if (max === 1 && !closed) {
          return (
            <Pressable key={p.id} accessibilityRole="checkbox" accessibilityLabel={p.name} accessibilityState={{ checked: n > 0 }} onPress={() => setShares((n ? less : more) ?? item.shares)} style={row}>
              {who}
              <View style={{ width: 28, height: 28, borderRadius: 14, marginRight: 8, alignItems: 'center', justifyContent: 'center', borderWidth: n ? 0 : 2, borderColor: C.border, backgroundColor: n ? C.strong : 'transparent' }}>
                {n ? <Check size={18} color="#fff" strokeWidth={3} /> : null}
              </View>
            </Pressable>
          );
        }
        return (
          <View key={p.id} style={row}>
            {who}
            {closed ? (
              <T style={{ color: C.muted, paddingRight: 8 }}>{n && !equal ? (max > 1 ? `${n} ชิ้น` : `${n} ส่วน`) : ''}</T>
            ) : (
              <Stepper label={p.name} value={n} canAdd={!!more} canRemove={!!less} tone={n ? C.accentSoft : C.soft} onChange={(v) => setShares((v > n ? more : less) ?? item.shares)} />
            )}
          </View>
        );
      })}
      {note ? <T style={{ color: C.muted, fontSize: 13 }}>{note}</T> : null}
      {!total && !closed ? <T style={{ color: C.danger, fontSize: 13 }}>ยังไม่มีใครกินจานนี้</T> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={closed ? 'ปิด' : 'เรียบร้อย'} style={{ flex: 1 }} onPress={() => router.back()} />
        {p?.delete && !closed ? <DeleteButton label="ลบรายการ" onPress={remove} /> : null}
      </View>
    </ScrollView>
  );
}
