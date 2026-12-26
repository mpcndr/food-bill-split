import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { C, shadow } from '../../theme';
import { IconTile } from './Block';
import { T } from './Text';

interface RowProps {
  icon: ReactNode;
  tint: string;
  title: string;
  onPress: () => void;
}

/** แถวเมนูแบบการ์ดเดี่ยว: ไอคอน ชื่อ คำอธิบายใต้ชื่อ แตะแล้วไปหน้าอื่น */
export function CardRow({ icon, tint, title, sub, onPress, danger }: RowProps & { sub?: string; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ backgroundColor: C.surface, borderRadius: 20, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1 }, shadow]}>
      <IconTile size={40} tint={tint}>
        {icon}
      </IconTile>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '500', color: danger ? C.accentInk : C.ink }}>{title}</T>
        {sub ? <T style={{ color: C.muted, fontSize: 12, fontWeight: '300' }}>{sub}</T> : null}
      </View>
      <ChevronRight size={20} color={C.muted} />
    </Pressable>
  );
}

/** แถวเมนูที่เรียงต่อกันในการ์ดเดียว: ค่าปัจจุบันอยู่ขวา แถวสุดท้ายใส่ last */
export function GroupRow({ icon, tint, title, value, onPress, last }: RowProps & { value?: string; last?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 60, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.soft }}>
      <IconTile size={36} tint={tint}>
        {icon}
      </IconTile>
      <T style={{ flex: 1 }}>{title}</T>
      {value ? <T style={{ color: C.muted, fontSize: 13 }}>{value}</T> : null}
      <ChevronRight size={18} color={C.muted} />
    </Pressable>
  );
}
