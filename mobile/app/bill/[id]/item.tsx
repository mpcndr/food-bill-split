import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { newItem, type BillItem } from '@bill/shared';
import { notAllowed, useBill } from '../../../src/store';
import { Avatar, Button, Field, IconButton, MoneyField, Stepper, T } from '../../../src/components/ui';
import { CompanionNote, type Mood } from '../../../src/components/Companion';
import { C, R } from '../../../src/theme';

export default function ItemSheet() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId?: string }>();
  const { bill, update, perms } = useBill(id);
  const existing = bill?.items.find((i) => i.id === itemId);
  const [name, setName] = useState(existing?.name ?? '');
  const [nameTh, setNameTh] = useState(existing?.nameTh ?? '');
  const [qty, setQty] = useState(existing?.qty ?? 1);
  const [price, setPrice] = useState<number | null>(existing?.lineTotal ?? null);
  const [who, setWho] = useState<string[]>(existing ? Object.keys(existing.shares).filter((k) => (existing.shares[k] ?? 0) > 0) : []);
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState(0);
  if (!bill) return null;

  const receiptId = existing?.receiptId ?? bill.receipts[bill.receipts.length - 1].id;
  const valid = (name.trim() !== '' || nameTh.trim() !== '') && price !== null && price > 0;
  const showError = tried && !valid;

  const save = (more: boolean) => {
    if (!valid) return setTried(true);
    if (existing ? !perms?.items[existing.id]?.edit : !perms?.create.item) return notAllowed(perms, existing ? 'แก้รายการนี้ (แก้ได้เฉพาะคนที่เพิ่ม)' : 'เพิ่มรายการในบิลนี้');
    const shares = Object.fromEntries(
      who.map((pid) => [pid, existing && (existing.shares[pid] ?? 0) > 0 ? existing.shares[pid] : 1]),
    );
    const patch: Partial<BillItem> = { name: name.trim(), nameTh: nameTh.trim(), qty, lineTotal: price, shares };
    update((b) => {
      if (existing) {
        return {
          ...b,
          items: b.items.map((i) => {
            if (i.id !== existing.id) return i;
            const next = { ...i, ...patch };
            delete next.uncertain;
            return next;
          }),
        };
      }
      return { ...b, items: [...b.items, newItem(receiptId, patch)] };
    });
    if (more && !existing) {
      setName('');
      setNameTh('');
      setQty(1);
      setPrice(null);
      setWho([]);
      setTried(false);
      setSaved((n) => n + 1);
    } else router.back();
  };

  const remove = () =>
    Alert.alert('ลบรายการนี้?', existing?.name ?? '', [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ลบ',
        style: 'destructive',
        onPress: () => {
          update((b) => ({ ...b, items: b.items.filter((i) => i.id !== existing?.id) }));
          router.back();
        },
      },
    ]);

  let mood: Mood = 'idle';
  let say = 'ใส่ชื่อกับราคาก็พอ ที่เหลือหนูจัดการ';
  if (showError) {
    mood = 'worry';
    say = price === null || price <= 0 ? 'ราคาเท่าไหร่อะ หนูหารไม่ถูก~' : 'ตั้งชื่อรายการก่อนน้า';
  } else if (saved) {
    mood = 'cheer';
    say = `บันทึกแล้ว ${saved} รายการ เก่งมาก!`;
  } else if (valid) say = who.length ? `${who.length} คนกินนะ เดี๋ยวหนูหารให้` : 'ดูน่าอร่อยจัง~';

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 18, gap: 12 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T style={{ fontSize: 22, fontWeight: '600' }}>{existing ? 'แก้รายการ' : 'เพิ่มรายการ'}</T>
        {existing && perms?.items[existing.id]?.delete ? (
          <IconButton label="ลบรายการ" onPress={remove} bg={C.line}>
            <Trash2 size={20} color={C.accentInk} />
          </IconButton>
        ) : null}
      </View>
      <Field label="ชื่อรายการ" value={name} onChangeText={setName} placeholder="เช่น ข้าวผัดกุ้ง" error={showError && !name.trim() && !nameTh.trim() ? 'ใส่ชื่อรายการ' : null} />
      <Field label="คำแปล (ไม่ใส่ก็ได้)" value={nameTh} onChangeText={setNameTh} placeholder="เช่น แซลมอนย่าง" />
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <View style={{ gap: 4 }}>
          <T style={{ color: C.muted, fontSize: 12 }}>จำนวน</T>
          <Stepper label="จำนวน" value={qty} onChange={(v) => setQty(Math.max(1, v))} min={1} tone={C.surface} />
        </View>
        <View style={{ flex: 1 }}>
          <MoneyField label="ราคารวม (บาท)" value={price} onChange={setPrice} error={showError && (price === null || price <= 0) ? 'ใส่ราคาก่อนน้า ไม่งั้นหารไม่ได้' : null} />
        </View>
      </View>
      {bill.people.length > 0 && (
        <View style={{ gap: 6 }}>
          <T style={{ color: C.muted, fontSize: 12 }}>ใครกิน (ใส่ทีหลังก็ได้)</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {bill.people.map((p) => {
              const on = who.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={p.name}
                  onPress={() => setWho((w) => (on ? w.filter((x) => x !== p.id) : [...w, p.id]))}
                  style={{ alignItems: 'center', gap: 2 }}
                >
                  <Avatar name={p.name} size={48} on={on} />
                  <T style={{ fontSize: 11 }}>{p.name}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      <CompanionNote mood={mood} say={say} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!existing && <Button kind="secondary" label="+ เพิ่มอีก" style={{ width: 120 }} onPress={() => save(true)} />}
        <Button label="บันทึก" style={{ flex: 1 }} onPress={() => save(false)} />
      </View>
      {existing ? (
        <Button
          kind="secondary"
          label="ลบรายการนี้"
          icon={<Trash2 size={18} />}
          onPress={perms?.items[existing.id]?.delete ? remove : () => notAllowed(perms, 'ลบรายการนี้ (ลบได้เฉพาะคนที่เพิ่ม)')}
        />
      ) : null}
    </ScrollView>
  );
}
