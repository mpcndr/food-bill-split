import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Camera, List, Pencil, Plus } from 'lucide-react-native';
import { unassignedItems } from '../../bill/billSay';
import { useBillNav } from '../../bill/useBillNav';
import { useOpenBill } from '../../bill/useOpenBill';
import { C, R, shadow } from '../../theme';
import { Button, SectionTitle, T } from '../ui';
import { ItemRow } from './ItemRow';

/** รายการที่โชว์ก่อนกด "ดูทั้งหมด" */
const PREVIEW = 3;

/** รายการในบิล โชว์แค่ไม่กี่อันแรก เว้นแต่กด "ดูทั้งหมด" หรือยังมีรายการที่ต้องเลือกคนหาร */
export function ItemList() {
  const { bill, split, closed } = useOpenBill();
  const { go } = useBillNav();
  const [showAll, setShowAll] = useState(false);
  const todo = bill.splitMode === 'by-item' ? unassignedItems(bill, split).length : 0;
  const allShown = showAll || todo > 0 || bill.items.length <= PREVIEW;
  const shown = allShown ? bill.items : bill.items.slice(0, PREVIEW);

  const right = todo ? (
    <T style={{ color: C.accentInk, fontSize: 12 }}>ยังไม่มีคนหาร {todo}</T>
  ) : bill.items.length > PREVIEW ? (
    <Pressable accessibilityRole="button" onPress={() => setShowAll((v) => !v)} hitSlop={10} style={{ minHeight: 32, justifyContent: 'center' }}>
      <T style={{ color: C.accentInk, fontSize: 13 }}>{showAll ? 'ย่อ' : 'ดูทั้งหมด'}</T>
    </Pressable>
  ) : undefined;

  return (
    <View style={{ gap: 8 }}>
      <SectionTitle icon={<List size={16} color={C.accentInk} />} title={`รายการ ${bill.items.length}`} right={right} />
      {bill.items.length ? shown.map((item, i) => <ItemRow key={item.id} item={item} index={i} />) : <FirstItem />}
      {bill.items.length > 0 && allShown && !closed ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="dashed" style={{ flex: 1 }} label="เพิ่มรายการ" icon={<Plus size={18} color={C.ink} />} onPress={() => go('item')} />
          <Button kind="dashed" style={{ flex: 1 }} label="สแกนเพิ่ม" icon={<Camera size={18} color={C.ink} />} onPress={() => go('scan')} />
        </View>
      ) : null}
    </View>
  );
}

/** บิลที่ยังไม่มีรายการ: สองปุ่มใหญ่ */
function FirstItem() {
  const { go } = useBillNav();
  const box = { flex: 1, borderRadius: R.lg, padding: 16, minHeight: 110, justifyContent: 'space-between' } as const;
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Pressable accessibilityRole="button" onPress={() => go('scan')} style={[box, { backgroundColor: C.ink }]}>
        <Camera size={24} color={C.bg} />
        <T style={{ color: C.bg, fontWeight: '600' }}>สแกนใบเสร็จ</T>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => go('item')} style={[box, { backgroundColor: C.surface }, shadow]}>
        <Pencil size={24} color={C.ink} />
        <T style={{ fontWeight: '600' }}>กรอกเอง</T>
      </Pressable>
    </View>
  );
}
