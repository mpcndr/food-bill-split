/**
 * ตั้งค่านังหนู (V7MeMascot ใน canvas): สวิตช์ 5 ตัว ปิดอะไรไป ยอดเงิน ใบรับเงิน และการทวงยังทำงานเหมือนเดิม
 * ปิด "โชว์นังหนูในแอป" แล้วสวิตช์อื่นเทาไปหมด (ค่าที่ตั้งไว้ยังจำอยู่ เปิดกลับมาได้เหมือนเดิม)
 */
import { Image, ScrollView, View } from 'react-native';
import { useStore, type MascotKey } from '../src/store';
import { nextTier, tierFor, useWealth } from '../src/companion';
import { Header, Screen, Switch, T } from '../src/components/ui';
import { C, R, shadow } from '../src/theme';

const ROWS: { key: MascotKey; title: string }[] = [
  { key: 'show', title: 'โชว์นังหนูในแอป' },
  { key: 'talk', title: 'ให้นังหนูพูด' },
  { key: 'cheeky', title: 'ท่ากวน ๆ' },
  { key: 'tip', title: 'ขอทิปตอนจบบิล' },
  { key: 'nag', title: 'นังหนูช่วยทวง' },
];

export default function MascotSettings() {
  const store = useStore();
  const wealth = useWealth();
  const tier = tierFor(wealth);
  const next = nextTier(wealth);
  const m = store.mascot;

  return (
    <Screen>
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
              <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 56, borderBottomWidth: i === ROWS.length - 1 ? 0 : 1, borderBottomColor: C.soft, opacity: disabled ? 0.45 : 1 }}>
                <T style={{ flex: 1 }}>{r.title}</T>
                <Switch on={on} disabled={disabled} label={r.title} onPress={() => store.setMascot(r.key, !m[r.key])} />
              </View>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}
