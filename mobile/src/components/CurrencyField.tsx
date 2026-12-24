/**
 * สกุลเงินของบิล: บาทเป็นค่าเริ่มต้น เลือกสกุลอื่นแล้วหนูดึงอัตราแลกเปลี่ยนให้ แก้เป็นเรตบัตรเองได้
 * ราคาในบิลเก็บเป็นเงินตามใบเสร็จ แปลงเป็นบาทตอนสรุปยอด ส่งไลน์ และทำ QR พร้อมเพย์
 */
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { CURRENCIES, currencyInfo, parseNumber, type BillCurrency } from '@bill/shared';
import { fetchRate } from '../api';
import { C, R } from '../theme';
import { T } from './ui';
import { FONT, INPUT_FONT } from '../fonts';

export function CurrencyField({ value, onChange, disabled }: { value: BillCurrency | null | undefined; onChange: (c: BillCurrency | null) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateText, setRateText] = useState<string | null>(null);
  const code = value?.code ?? 'THB';
  const info = currencyInfo(code);

  const pick = async (next: string) => {
    setOpen(false);
    setError(null);
    setRateText(null);
    if (next === 'THB') return onChange(null);
    setLoading(true);
    try {
      const r = await fetchRate(next);
      onChange({ code: next, rate: r.rate, rateDate: r.rateDate, source: 'auto' });
    } catch (e) {
      // keep the currency; the rate has to be typed
      onChange({ code: next, rate: 0, rateDate: new Date().toISOString().slice(0, 10), source: 'manual' });
      setError(e instanceof Error ? e.message : 'ดึงอัตราไม่ได้ ใส่เองได้เลย');
    } finally {
      setLoading(false);
    }
  };

  const typeRate = (t: string) => {
    setRateText(t);
    const n = parseNumber(t);
    if (value && n !== null && n > 0) onChange({ ...value, rate: n, source: 'manual', rateDate: new Date().toISOString().slice(0, 10) });
  };

  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`สกุลเงินของใบเสร็จ ${info.name} แตะเพื่อเปลี่ยน`}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 10, minHeight: 44 }}
      >
        <T style={{ fontSize: 14, color: C.muted }}>เงิน</T>
        <T style={{ fontSize: 14, flex: 1 }}>
          {info.symbol} {info.name}
        </T>
        {loading ? <ActivityIndicator size="small" color={C.strong} /> : <ChevronDown size={16} color={C.muted} />}
      </Pressable>
      {value && value.code !== 'THB' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T style={{ fontSize: 13, color: C.muted }}>1 {info.symbol} =</T>
          <TextInput
            value={rateText ?? (value.rate ? String(value.rate) : '')}
            onChangeText={typeRate}
            keyboardType="decimal-pad"
            placeholder="ใส่อัตรา"
            placeholderTextColor={C.accentInk}
            accessibilityLabel="อัตราแลกเปลี่ยนเป็นบาท"
            style={{ ...INPUT_FONT, minWidth: 90, backgroundColor: value.rate ? C.soft : C.accentSoft, borderRadius: 10, paddingHorizontal: 8, minHeight: 36, color: C.ink, fontSize: 14 }}
          />
          <T style={{ fontSize: 13, color: C.muted, flex: 1 }} numberOfLines={2}>
            ฿ {value.source === 'auto' ? `อัตรากลาง ${value.rateDate}` : 'อัตราที่ใส่เอง'}
          </T>
        </View>
      ) : null}
      {error ? <T style={{ fontSize: 12, color: C.accentInk }}>{error}</T> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
          <Pressable style={{ backgroundColor: C.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, padding: 16, maxHeight: '75%' }}>
            <T style={{ fontSize: 18, fontWeight: '600', marginBottom: 4 }}>ใบเสร็จนี้เป็นเงินอะไร</T>
            <T style={{ fontSize: 13, color: C.muted, marginBottom: 8 }}>ราคาในบิลใช้ตามใบเสร็จ ตอนสรุปยอดหนูแปลงเป็นบาทให้</T>
            <ScrollView>
              {CURRENCIES.map((c) => (
                <Pressable
                  key={c.code}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: c.code === code }}
                  onPress={() => pick(c.code)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderBottomWidth: 1, borderColor: C.line }}
                >
                  <T style={{ width: 44, fontSize: 15, color: C.muted }}>{c.symbol}</T>
                  <T style={{ flex: 1, fontSize: 15 }}>{c.name}</T>
                  <T style={{ fontSize: 12, color: C.muted }}>{c.code}</T>
                  {c.code === code ? <Check size={18} color={C.strong} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
