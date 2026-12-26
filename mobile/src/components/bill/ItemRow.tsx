import { Pressable, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import type { BillItem } from '@bill/shared';
import { useBillNav } from '../../bill/useBillNav';
import { useOpenBill } from '../../bill/useOpenBill';
import { useRemoveItem } from '../../bill/useRemoveItem';
import { C, fmt, shadow, TINTS } from '../../theme';
import { IconButton, IconTile, T } from '../ui';

/** รายการหนึ่งบรรทัดในหน้าบิล: จำนวน ชื่อ คำแปลและหมายเหตุ ใครหาร ราคา กดค้างเพื่อแก้ */
export function ItemRow({ item, index }: { item: BillItem; index: number }) {
  const { bill, split, perms, closed, name } = useOpenBill();
  const { go } = useBillNav();
  const removeItem = useRemoveItem();
  const byItem = bill.splitMode === 'by-item';
  const bad = !split.items.find((s) => s.itemId === item.id)?.ok;
  const canDelete = !!perms?.items[item.id]?.delete;

  const who = Object.keys(item.shares)
    .filter((pid) => item.shares[pid] > 0)
    .map(name)
    .filter(Boolean);
  const sharedBy = item.lineTotal === null ? 'ยังไม่มีราคา แตะเพื่อใส่' : !byItem ? 'ทุกคนหารเท่ากัน' : who.length ? who.join(', ') : 'ยังไม่มีคนหาร แตะเพื่อเลือก';
  /** ใต้ชื่อ: คำแปล และตัวเลือกจากใบเสร็จ */
  const detail = [item.name ? item.nameTh : '', item.note].filter(Boolean).join(', ');

  const open = () => go(closed || (item.lineTotal !== null && byItem) ? 'share' : 'item', { itemId: item.id });
  const edit = () => (closed ? undefined : go('item', { itemId: item.id }));

  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      onLongPress={edit}
      style={[{ backgroundColor: bad && byItem ? C.accentSoft : C.surface, borderRadius: 20, paddingLeft: 10, paddingRight: canDelete ? 4 : 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}
    >
      <IconTile size={40} tint={bad && byItem ? C.surface : TINTS[index % TINTS.length]}>
        <T style={{ fontWeight: '700', fontSize: 13 }}>{item.qty === null ? '?' : `${item.qty}x`}</T>
      </IconTile>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }} numberOfLines={1}>
          {item.name || item.nameTh || 'ไม่มีชื่อ'}
        </T>
        {detail ? (
          <T style={{ fontSize: 13, color: C.muted }} numberOfLines={2}>
            {detail}
          </T>
        ) : null}
        <T style={{ fontSize: 12, color: bad ? C.accentInk : C.muted }} numberOfLines={2}>
          {sharedBy}
        </T>
      </View>
      <T style={{ fontSize: 17 }}>{item.lineTotal === null ? '?' : fmt(item.lineTotal)}</T>
      {canDelete ? (
        <IconButton label={`ลบ ${item.name || 'รายการนี้'}`} onPress={() => removeItem(item)} size={36} bg="transparent">
          <Trash2 size={18} color={C.muted} />
        </IconButton>
      ) : null}
    </Pressable>
  );
}
