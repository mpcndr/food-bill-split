import { Pressable } from 'react-native';
import { ChevronRight, UserPlus } from 'lucide-react-native';
import { useBillNav } from '../../bill/useBillNav';
import { C, R } from '../../theme';
import { T } from '../ui';

export function WaitingBanner({ count }: { count: number }) {
  const { invite } = useBillNav();
  if (!count) return null;
  return (
    <Pressable accessibilityRole="button" onPress={invite} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.accentSoft, borderRadius: R.md, padding: 12 }}>
      <UserPlus size={18} color={C.accentInk} />
      <T style={{ flex: 1, color: C.accentInk, fontSize: 14 }}>มีเพื่อนขอเข้าบิล {count} คน แตะเพื่ออนุมัติ</T>
      <ChevronRight size={18} color={C.accentInk} />
    </Pressable>
  );
}
