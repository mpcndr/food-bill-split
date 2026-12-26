import { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Alert } from '../../../src/alert';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fitPieces, newItem, type BillItem } from '@bill/shared';
import { notAllowed, useBill } from '../../../src/store';
import { Avatar, Button, Field, DeleteButton, MoneyField, Stepper, T } from '../../../src/components/ui';
import { C, R } from '../../../src/theme';

export default function ItemSheet() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId?: string }>();
  const { bill, update, perms } = useBill(id);
  const existing = bill?.items.find((i) => i.id === itemId);
  const [name, setName] = useState(existing?.name ?? '');
  const [nameTh, setNameTh] = useState(existing?.nameTh ?? '');
  const [qty, setQty] = useState(existing?.qty ?? 1);
  const [price, setPrice] = useState<number | null>(existing?.lineTotal ?? null);
  /** ใครหารอยู่ตอนเปิดหน้านี้ */
  const [whoBefore] = useState<string[]>(existing ? Object.keys(existing.shares).filter((k) => (existing.shares[k] ?? 0) > 0) : []);
  const [who, setWho] = useState(whoBefore);
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState(0);
  // แผ่นสูงพอดีกับของข้างใน ปุ่มบันทึกจะได้ไม่ตกขอบจอ (ขึ้นทีละ 5% และไม่หดกลับ แผ่นจะได้ไม่ขยับไปมา)
  const { height: screen } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [detent, setDetent] = useState<number | null>(null);
  const fit = (content: number) => {
    const need = Math.ceil(((content + insets.bottom) / (screen - insets.top - 10)) * 20) / 20;
    setDetent((d) => Math.max(d ?? 0.5, Math.min(0.95, need)));
  };
  if (!bill) return null;

  const receiptId = existing?.receiptId ?? bill.receipts[bill.receipts.length - 1].id;
  const valid = (name.trim() !== '' || nameTh.trim() !== '') && price !== null && price > 0;
  const showError = tried && !valid;

  const save = (more: boolean) => {
    if (!valid) return setTried(true);
    if (existing ? !perms?.items[existing.id]?.edit : !perms?.create.item) return notAllowed(perms, existing ? 'editItem' : 'addItem');
    const patch: Partial<BillItem> = { name: name.trim(), nameTh: nameTh.trim(), qty, lineTotal: price };
    const added = who.filter((x) => !whoBefore.includes(x));
    const removed = whoBefore.filter((x) => !who.includes(x));
    /** เปลี่ยนเฉพาะคนที่แตะในหน้านี้ เพื่อนที่เลือกเองระหว่างที่หน้านี้เปิดอยู่จะได้ไม่หาย */
    const sharesOf = (now: BillItem['shares'], oldQty: number | null) => {
      const next = { ...now, ...Object.fromEntries(added.map((x) => [x, now[x] || 1])) };
      for (const x of removed) delete next[x];
      return added.length || qty !== oldQty ? fitPieces(next, qty) : next;
    };
    update((b) => {
      if (existing) {
        return {
          ...b,
          items: b.items.map((i) => {
            if (i.id !== existing.id) return i;
            const next = { ...i, ...patch, shares: sharesOf(i.shares, i.qty) };
            delete next.uncertain;
            return next;
          }),
        };
      }
      return { ...b, items: [...b.items, newItem(receiptId, { ...patch, shares: sharesOf({}, null) })] };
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

  return (
    <ScrollView
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ padding: 18, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      onContentSizeChange={(_w, h) => fit(h)}
    >
      {detent ? <Stack.Screen options={{ sheetAllowedDetents: [detent, 1] }} /> : null}
      <T style={{ fontSize: 22, fontWeight: '600' }}>{existing ? 'แก้รายการ' : 'เพิ่มรายการ'}</T>
      <Field label="ชื่อรายการ" value={name} onChangeText={setName} placeholder="เช่น ข้าวผัด, ค่าห้อง, ค่าแท็กซี่" error={showError && !name.trim() && !nameTh.trim() ? 'ใส่ชื่อรายการ' : null} />
      <Field label="คำแปล (ไม่ใส่ก็ได้)" value={nameTh} onChangeText={setNameTh} placeholder="เช่น ค่าจอดรถ" />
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
          <T style={{ color: C.muted, fontSize: 12 }}>ใครหาร (ใส่ทีหลังก็ได้)</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {bill.people.map((p) => {
              const on = who.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={p.name}
                  onPress={() => setWho((w) => (w.includes(p.id) ? w.filter((x) => x !== p.id) : [...w, p.id]))}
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
      {/* นังหนูอยู่บนหน้าบิลข้างหลังแล้ว ในแผ่นไม่ต้องมีอีกตัว */}
      {saved ? <T style={{ color: C.ok, fontSize: 13 }}>{`บันทึกแล้ว ${saved} รายการ`}</T> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!existing && <Button kind="secondary" label="+ เพิ่มอีก" style={{ width: 120 }} onPress={() => save(true)} />}
        <Button label="บันทึก" style={{ flex: 1 }} onPress={() => save(false)} />
        {existing && perms?.items[existing.id]?.delete ? <DeleteButton label="ลบรายการ" onPress={remove} /> : null}
      </View>
    </ScrollView>
  );
}
