import { useMemo, useRef, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { C } from '../theme';
import { T } from './ui';

const ACTION = 84;
/** Only one row stays open at a time: opening another closes this one. */
let closeOpenRow: (() => void) | null = null;

/**
 * Swipe a row to the left to reveal a delete button (like Mail / LINE).
 * Built on React Native's PanResponder, so it needs no gesture library.
 * Screen readers get the same action through accessibilityActions.
 */
export function SwipeRow({
  children,
  onDelete,
  enabled = true,
  label = 'ลบ',
  radius = 20,
}: {
  children: ReactNode;
  onDelete: () => void;
  enabled?: boolean;
  label?: string;
  radius?: number;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const isOpen = useRef(false);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const close = useRef(() => {
    isOpen.current = false;
    Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
  }).current;
  const open = () => {
    if (closeOpenRow && closeOpenRow !== close) closeOpenRow();
    closeOpenRow = close;
    isOpen.current = true;
    Animated.spring(x, { toValue: -ACTION, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
  };

  const pan = useMemo(() => {
    let base = 0;
    return PanResponder.create({
      // Only a clearly sideways drag: vertical scrolling and taps stay with the list and the row.
      onMoveShouldSetPanResponderCapture: (_e, g) => enabledRef.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => {
        base = isOpen.current ? -ACTION : 0;
      },
      onPanResponderMove: (_e, g) => x.setValue(Math.min(0, Math.max(-ACTION * 1.4, base + g.dx))),
      onPanResponderRelease: (_e, g) => (base + g.dx < -ACTION / 2 || g.vx < -0.5 ? open() : close()),
      onPanResponderTerminate: () => (isOpen.current ? open() : close()),
      onPanResponderTerminationRequest: () => false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = () => {
    close();
    onDelete();
  };

  if (!enabled) return <>{children}</>;

  return (
    <View
      accessible={false}
      accessibilityActions={[{ name: 'delete', label }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete()}
    >
      <View style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: ACTION, alignItems: 'flex-end', justifyContent: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={remove}
          style={{ width: ACTION - 10, height: '100%', borderRadius: radius, backgroundColor: C.accentInk, alignItems: 'center', justifyContent: 'center', gap: 2 }}
        >
          <Trash2 size={20} color={C.surface} />
          <T style={{ color: C.surface, fontSize: 12 }}>{label}</T>
        </Pressable>
      </View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}
