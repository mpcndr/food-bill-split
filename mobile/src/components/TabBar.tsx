/**
 * แถบเมนูล่าง 3 ช่อง: บิล | ปุ่มกลมใหญ่ตรงกลาง (เริ่มบิล) | ฉัน
 * ปุ่มกลางไม่ใช่แท็บ: เปิดแผ่นเริ่มบิล (ถ่ายใบเสร็จ เลือกรูป กรอกเอง เข้าบิลเพื่อน)
 * แถบโชว์เฉพาะหน้าหลักสองหน้า พอเข้าไปในบิลแถบหาย จะได้มีที่ให้ปุ่มของบิล
 */
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { House, ScanLine, UserRound } from 'lucide-react-native';
import { T } from './ui';
import { C } from '../theme';

/** height of the bar above the home indicator; นังหนู sits just above it */
export const TAB_BAR_HEIGHT = 64;

const TABS: Record<string, { label: string; Icon: typeof House }> = {
  index: { label: 'บิล', Icon: House },
  me: { label: 'ฉัน', Icon: UserRound },
};

interface Props {
  state: { index: number; routes: { key: string; name: string }[] };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- react-navigation's navigate is overloaded
  navigation: { navigate: (...args: any[]) => void };
}

export function TabBar({ state, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const tab = (name: string) => {
    const r = state.routes.find((x) => x.name === name);
    if (!r) return null;
    const on = state.routes[state.index]?.name === name;
    const { label, Icon } = TABS[name];
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        onPress={() => navigation.navigate(name)}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: TAB_BAR_HEIGHT }}
      >
        <Icon size={24} color={on ? C.strong : C.muted} strokeWidth={on ? 2.4 : 2} />
        <T style={{ fontSize: 12, color: on ? C.strong : C.muted, fontWeight: on ? '600' : '400' }}>{label}</T>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line, paddingBottom: insets.bottom }}>
      {tab('index')}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="เริ่มบิลใหม่"
          onPress={() => router.push('/start')}
          style={({ pressed }) => ({
            marginTop: -26,
            width: 66,
            height: 66,
            borderRadius: 33,
            backgroundColor: C.strong,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 6,
            borderColor: C.bg,
            transform: [{ scale: pressed ? 0.94 : 1 }],
            shadowColor: C.strong,
            shadowOpacity: 0.35,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          })}
        >
          <ScanLine size={28} color={C.onStrong} />
        </Pressable>
      </View>
      {tab('me')}
    </View>
  );
}
