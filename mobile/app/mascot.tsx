/**
 * ตั้งค่านังหนู (V7MeMascot ใน canvas): สวิตช์ 5 ตัว ปิดอะไรไป ยอดเงิน ใบรับเงิน และการทวงยังทำงานเหมือนเดิม
 * ปิด "โชว์นังหนูในแอป" แล้วสวิตช์อื่นเทาไปหมด (ค่าที่ตั้งไว้ยังจำอยู่ เปิดกลับมาได้เหมือนเดิม)
 */
import { Image, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore, type MascotKey } from '../src/store';
import { nextTier, tierFor, useWealth } from '../src/companion';
import { Header, T } from '../src/components/ui';
import { C, R, shadow } from '../src/theme';

const ROWS: { key: MascotKey; title: string; sub: string }[] = [
  { key: 'show', title: 'โชว์นังหนูในแอป', sub: 'ปิดแล้วนังหนูหายจากทุกหน้า' },
  { key: 'talk', title: 'ให้นังหนูพูด', sub: 'คำพูดบนการ์ด บอกว่าต้องทำอะไรต่อ' },
  { key: 'cheeky', title: 'ท่ากวน ๆ', sub: 'หัวเราะเยาะ มองบน แลบลิ้น วันละครั้ง' },
  { key: 'tip', title: 'ขอทิปตอนจบบิล', sub: 'แผ่นให้ดาวกับทิป ตอนเก็บเงินครบ' },
  { key: 'nag', title: 'นังหนูช่วยทวง', sub: 'ข้อความทวงใช้คำของนังหนู ปิด = ข้อความธรรมดา' },
];

function Switch({ on, disabled, label, onPress }: { on: boolean; disabled: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? C.strong : C.dim, alignItems: on ? 'flex-end' : 'flex-start' }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.surface, shadowColor: C.ink, shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 }} />
    </Pressable>
  );
}

export default function MascotSettings() {
  const store = useStore();
  const wealth = useWealth();
  const tier = tierFor(wealth);
  const next = nextTier(wealth);
  const m = store.mascot;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="นังหนู" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 12, gap: 14 }}>
        <View style={{ backgroundColor: C.accentSoft, borderRadius: R.lg, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: m.show ? 1 : 0.45 }}>
          <Image source={tier.image} resizeMode="contain" accessibilityLabel={`นังหนูชุด${tier.name}`} style={{ width: 92, height: 80 }} />
          <View style={{ flex: 1, gap: 4 }}>
            <T style={{ fontSize: 16, fontWeight: '500' }}>{`ชุด${tier.name}`}</T>
            <T style={{ fontSize: 12, fontWeight: '300', color: C.muted }}>
              {next ? `อีก ${Math.ceil(next.min - wealth)} บาท หนู${next.does} ทิปหนูเยอะ ๆ น้า` : 'รวยสุดแล้วค่า หนูอยากพูดว่า "รวยไม่ไหวแล้ว~" ทุกวัน'}
            </T>
          </View>
        </View>

        <View style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }, shadow]}>
          {ROWS.map((r, i) => {
            const disabled = r.key !== 'show' && !m.show;
            const on = m[r.key] && !disabled;
            return (
              <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 68, borderBottomWidth: i === ROWS.length - 1 ? 0 : 1, borderBottomColor: C.soft, opacity: disabled ? 0.45 : 1 }}>
                <View style={{ flex: 1 }}>
                  <T>{r.title}</T>
                  <T style={{ fontSize: 12, fontWeight: '300', color: C.muted }}>{r.sub}</T>
                </View>
                <Switch on={on} disabled={disabled} label={r.title} onPress={() => store.setMascot(r.key, !m[r.key])} />
              </View>
            );
          })}
        </View>
        <T style={{ fontSize: 12, fontWeight: '300', color: C.muted, textAlign: 'center', paddingHorizontal: 12 }}>
          ปิดอะไรไป ยอดเงิน ใบรับเงิน และการทวงยังทำงานเหมือนเดิม แค่นังหนูไม่ออกมาพูด
        </T>
      </ScrollView>
    </SafeAreaView>
  );
}
