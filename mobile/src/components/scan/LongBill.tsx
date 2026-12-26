import { View } from 'react-native';
import { ScanLine } from 'lucide-react-native';
import { C, R } from '../../theme';
import { Button, Card, T } from '../ui';
import { useParsed, useScan } from './ScanContext';

/** บิลยาวหลายรูป: ชวนถ่ายช่วงต่อไปเมื่อยังไม่เจอยอดรวม และบอกว่ารอยต่อเรียบร้อยไหม */
export function LongBill() {
  const parsed = useParsed();
  const { sections, seams, trimmed, nextSection } = useScan();
  const unfinished = !parsed.notReceipt && parsed.items.length > 0 && parsed.total.value === null;
  return (
    <>
      {unfinished ? (
        <Card tone="soft" style={{ gap: 8 }}>
          <T style={{ fontWeight: '600' }}>ยังไม่เจอยอดรวมท้ายบิล บิลน่าจะยาวต่ออีก</T>
          <T style={{ color: C.muted, fontSize: 13 }}>เลื่อนลงไปถ่ายช่วงต่อไป ให้ 2-3 บรรทัดสุดท้ายของรูปนี้ติดมาด้วย หนูจะต่อให้เองและตัดบรรทัดที่ซ้ำออก</T>
          <Button label={`ถ่ายช่วงที่ ${sections + 1}`} icon={<ScanLine size={20} />} onPress={nextSection} />
        </Card>
      ) : null}
      {sections > 1 ? (
        <View style={{ backgroundColor: C.soft, borderRadius: R.md, padding: 10, gap: 4 }}>
          <T style={{ fontSize: 13 }}>
            รวม {sections} ช่วง{trimmed ? ` ตัดบรรทัดที่ซ้ำตรงรอยต่อออก ${trimmed} บรรทัด` : ''}
          </T>
          {seams
            .filter((x) => x.gap || x.thin)
            .map((x) => (
              <T key={x.after} style={{ fontSize: 13, color: C.accentInk }}>
                {`รอยต่อช่วง ${x.after + 1} กับ ${x.after + 2} ${x.gap ? 'ไม่มีบรรทัดทับกัน น่าจะมีรายการตกหล่นตรงนั้น ถ่ายช่วงนั้นใหม่ หรือเพิ่มรายการที่หายเอง' : 'ทับกันแค่บรรทัดเดียว ดูว่าไม่ได้ตัดรายการที่สั่งซ้ำจริง'}`}
              </T>
            ))}
        </View>
      ) : null}
    </>
  );
}
