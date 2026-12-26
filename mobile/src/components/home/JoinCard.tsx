import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, UserPlus } from 'lucide-react-native';
import { C } from '../../theme';
import { IconTile, T } from '../ui';

/** เข้าบิลของเพื่อน: อยู่หน้าแรกเสมอ */
export function JoinCard() {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/join')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.accentSoft, borderRadius: 20, padding: 10, paddingHorizontal: 14, minHeight: 60, opacity: pressed ? 0.85 : 1 })}
    >
      <IconTile size={40} tint={C.surface}>
        <UserPlus size={20} color={C.accentInk} />
      </IconTile>
      <View style={{ flex: 1 }}>
        <T style={{ fontSize: 15 }}>เข้าบิลของเพื่อน</T>
        <T style={{ fontSize: 12, fontWeight: '300', color: C.accentInk }}>ใส่รหัส 6 ตัวที่เพื่อนส่งมา</T>
      </View>
      <ChevronRight size={18} color={C.accentInk} />
    </Pressable>
  );
}
