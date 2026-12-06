/**
 * วันที่ + เวลาของบิล แตะแล้วเลือกจากปฏิทินและนาฬิกา เก็บเป็นข้อความ "06/12/2026 15:18"
 * Android เลือกวันก่อนแล้วต่อด้วยเวลา ส่วน iOS เลือกทั้งสองอย่างในแผ่นเดียว
 */
import { useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarClock } from 'lucide-react-native';
import { formatDateTime, parseDateTime } from '@bill/shared';
import { C, R } from '../theme';
import { Button, T } from './ui';

export function DateTimeField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(new Date());
  const current = parseDateTime(value) ?? new Date();

  const pick = () => {
    if (disabled) return;
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        onChange: (e, d) => {
          if (e.type !== 'set' || !d) return;
          DateTimePickerAndroid.open({
            value: d,
            mode: 'time',
            is24Hour: true,
            onChange: (e2, t) => {
              if (e2.type !== 'set' || !t) return onChange(formatDateTime(d));
              onChange(formatDateTime(t));
            },
          });
        },
      });
      return;
    }
    setDraft(current);
    setOpen(true);
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`วันที่และเวลา ${value || 'ยังไม่ได้ใส่'} แตะเพื่อเลือก`}
        onPress={pick}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 10, minHeight: 44 }}
      >
        <CalendarClock size={16} color={C.muted} />
        <T style={{ color: value ? C.ink : C.muted, fontSize: 14 }}>{value || 'วันที่ เวลา'}</T>
      </Pressable>
      {Platform.OS !== 'android' && (
        <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable style={{ flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
            <Pressable style={{ backgroundColor: C.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, padding: 16, gap: 12 }}>
              <T style={{ fontSize: 18, fontWeight: '600' }}>วันที่และเวลา</T>
              <DateTimePicker value={draft} mode="datetime" display="inline" locale="th-TH" onChange={(_e, d) => d && setDraft(d)} accentColor={C.strong} />
              <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 16 }}>
                <Button kind="secondary" label="ยกเลิก" style={{ width: 110 }} onPress={() => setOpen(false)} />
                <Button
                  label="ใช้วันเวลานี้"
                  style={{ flex: 1 }}
                  onPress={() => {
                    onChange(formatDateTime(draft));
                    setOpen(false);
                  }}
                />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </>
  );
}
