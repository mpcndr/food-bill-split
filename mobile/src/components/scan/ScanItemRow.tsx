import { TextInput, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { INPUT_FONT } from '../../fonts';
import { C, fmt, R, shadow } from '../../theme';
import { IconButton, T } from '../ui';
import { useScan, type ScanRow } from './ScanContext';

const input = { ...INPUT_FONT, color: C.ink, fontSize: 15, padding: 6, borderRadius: 8 };

/** รายการที่อ่านได้หนึ่งบรรทัด แก้ชื่อกับราคาได้ ช่องสีชมพู = หนูอ่านไม่ชัด */
export function ScanItemRow({ row }: { row: ScanRow }) {
  const { sections, patchItem, typePrice, removeItem } = useScan();
  const unsureName = row.uncertain.includes('name');
  const unsurePrice = row.uncertain.includes('lineTotal') || row.lineTotal === null;
  return (
    <View style={[{ backgroundColor: C.surface, borderRadius: R.md, padding: 10, flexDirection: 'row', gap: 8, alignItems: 'center' }, shadow]}>
      <View style={{ flex: 1 }}>
        {sections > 1 && row.section ? <T style={{ fontSize: 11, color: C.muted, paddingHorizontal: 6 }}>ช่วง {row.section}</T> : null}
        <TextInput
          value={row.name}
          placeholder="อ่านชื่อไม่ออก ใส่ชื่อ"
          placeholderTextColor={C.accentInk}
          onChangeText={(t) => patchItem(row.key, { name: t, learned: false }, 'name')}
          accessibilityLabel="ชื่อรายการ"
          style={{ ...input, backgroundColor: unsureName ? C.accentSoft : 'transparent' }}
        />
      </View>
      <TextInput
        value={row.priceText}
        placeholder="?"
        keyboardType="decimal-pad"
        onChangeText={(t) => typePrice(row.key, t)}
        accessibilityLabel="ราคารวม"
        style={{ ...input, width: 90, textAlign: 'right', backgroundColor: unsurePrice ? C.accentSoft : C.soft }}
      />
      <IconButton label={`ลบ ${row.name || 'รายการนี้'}`} onPress={() => removeItem(row.key)} size={36} bg="transparent">
        <Trash2 size={18} color={C.muted} />
      </IconButton>
      {row.discount ? <T style={{ position: 'absolute', right: 12, bottom: 0, fontSize: 11, color: C.muted }}>ลด {fmt(row.discount)}</T> : null}
    </View>
  );
}
