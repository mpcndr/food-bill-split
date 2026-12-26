import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { C, shadow } from '../../theme';
import { T } from './Text';

/** พื้นของทุกหน้าเต็มจอ */
export function Screen({ children, edges }: { children?: ReactNode; edges?: Edge[] }) {
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: C.bg }}>
      {children}
    </SafeAreaView>
  );
}

/** เปิดจากลิงก์ตรง ๆ ไม่มีหน้าก่อนหน้าให้กลับ: ไปหน้าแรกแทน */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function Header({ title, subtitle, back = true, right }: { title: string; subtitle?: string; back?: boolean; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      {back && (
        <Pressable accessibilityRole="button" accessibilityLabel="กลับ" onPress={goBack} style={styles.round}>
          <ChevronLeft size={22} color={C.ink} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <T style={styles.title} numberOfLines={1}>
          {title}
        </T>
        {subtitle ? <T style={styles.muted}>{subtitle}</T> : null}
      </View>
      {right}
    </View>
  );
}

/** ปุ่มที่ลอยอยู่ล่างสุดของหน้า ใส่หลายปุ่มเรียงกันได้ (ให้แต่ละปุ่ม flex: 1) */
export function BottomBar({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.bottomBar, style]}>{children}</View>;
}

/** ของที่วาดไว้นอกจอเพื่อถ่ายเป็นรูปส่ง คนใช้ไม่เห็น */
export function OffScreen({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: C.muted, fontSize: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  title: { fontSize: 22, fontWeight: '600' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center', ...shadow },
  bottomBar: { position: 'absolute', left: 16, right: 16, bottom: 24, flexDirection: 'row', gap: 10 },
});
