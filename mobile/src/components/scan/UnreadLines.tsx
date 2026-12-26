import { View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { C } from '../../theme';
import { Button, Card, IconButton, T } from '../ui';
import { useParsed, useScan } from './ScanContext';

/** บรรทัดที่อ่านไม่ออก: แตะ + เพื่อเอาเป็นรายการ หรือถ้าหนูคิดว่าไม่ใช่ใบเสร็จ ให้คนใช้ยืนยันได้ */
export function UnreadLines() {
  const { notReceipt, unparsed } = useParsed();
  const { addFromLine, readAnyway } = useScan();
  if (notReceipt) {
    return (
      <Card tone="soft" style={{ gap: 8 }}>
        <T style={{ color: C.muted, fontSize: 13 }}>{unparsed.length ? `หนูอ่านได้ ${unparsed.length} บรรทัด แต่ไม่เจอราคาหรือยอดรวม` : 'หนูอ่านตัวหนังสือในรูปไม่ได้เลย'}</T>
        {unparsed.slice(0, 12).map((line, i) => (
          <T key={`${i}-${line}`} style={{ color: C.ink, fontSize: 13 }} numberOfLines={1}>
            {line}
          </T>
        ))}
        {unparsed.length ? <Button kind="secondary" label="นี่คือใบเสร็จนะ อ่านต่อ" onPress={readAnyway} /> : null}
      </Card>
    );
  }
  if (!unparsed.length) return null;
  return (
    <Card tone="soft" style={{ gap: 6 }}>
      <T style={{ color: C.muted, fontSize: 13 }}>บรรทัดที่หนูอ่านไม่ออก แตะ + ถ้าเป็นรายการในบิล</T>
      {unparsed.map((line, i) => (
        <View key={`${i}-${line}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T style={{ flex: 1, color: C.ink, fontSize: 13 }} numberOfLines={2}>
            {line}
          </T>
          <IconButton label="เพิ่มเป็นรายการ" size={32} onPress={() => addFromLine(line)}>
            <Plus size={16} color={C.ink} />
          </IconButton>
        </View>
      ))}
    </Card>
  );
}
