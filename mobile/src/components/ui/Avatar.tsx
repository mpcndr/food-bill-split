import { View } from 'react-native';
import { C, tintFor } from '../../theme';
import { T } from './Text';

export function Avatar({ name, size = 40, on = false }: { name: string; size?: number; on?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: on ? C.ink : tintFor(name), alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontWeight: '600', fontSize: size * 0.38, color: on ? C.bg : C.ink }}>{name.slice(0, 1)}</T>
    </View>
  );
}

/** รูปย่อคนซ้อนกัน เกิน max แสดงเป็น +n */
export function AvatarStack({ names, size = 22, max = 4, ring = C.surface }: { names: string[]; size?: number; max?: number; ring?: string }) {
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={names.join(', ')}>
      {shown.map((n, i) => (
        <View key={`${n}-${i}`} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: size, borderWidth: 2, borderColor: ring }}>
          <Avatar name={n} size={size} />
        </View>
      ))}
      {more > 0 ? (
        <View style={{ marginLeft: -size * 0.3, width: size + 4, height: size + 4, borderRadius: size, borderWidth: 2, borderColor: ring, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: size * 0.42, fontWeight: '600' }}>+{more}</T>
        </View>
      ) : null}
    </View>
  );
}
