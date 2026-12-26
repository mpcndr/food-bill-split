import type { ReactNode } from 'react';
import { Text, type StyleProp } from 'react-native';
import { withFont } from '../../fonts';
import { C } from '../../theme';

/** ตัวหนังสือทุกตัวในแอปใช้อันนี้ (ฟอนต์ Kanit เลือกตามความหนาให้เอง) */
export function T({ children, style, ...rest }: { children: ReactNode; style?: StyleProp<any>; numberOfLines?: number; ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip'; accessibilityLabel?: string }) {
  return (
    <Text style={withFont([BASE, style])} {...rest}>
      {children}
    </Text>
  );
}

const BASE = { color: C.ink, fontSize: 15 };
