import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardLift } from '../../keyboard';
import { C, R } from '../../theme';

/**
 * แผ่นที่เลื่อนขึ้นจากล่างจอ: พื้นมืด มุมโค้ง เว้นขอบล่างของเครื่อง และยกตามคีย์บอร์ดให้เอง
 * tapOutside = แตะพื้นมืดแล้วปิด, handle = ขีดเล็กบนหัวแผ่น, bottom = เว้นเพิ่มจากขอบล่าง
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  label,
  tapOutside = false,
  handle = false,
  bottom = 8,
  animation = 'slide',
  style,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  label?: string;
  tapOutside?: boolean;
  handle?: boolean;
  bottom?: number;
  animation?: 'slide' | 'fade';
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const lift = useKeyboardLift();
  return (
    <Modal visible={visible} transparent animationType={animation} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' }}>
        {tapOutside ? <Pressable accessibilityLabel="ปิด" onPress={onClose} style={StyleSheet.absoluteFill} /> : null}
        <View accessibilityViewIsModal accessibilityLabel={label} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + bottom + lift }, style]}>
          {handle ? <View style={styles.handle} /> : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: C.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, paddingHorizontal: 20, paddingTop: 24 },
  handle: { position: 'absolute', top: 8, alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.dim },
});
