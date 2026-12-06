import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { Coins } from 'lucide-react-native';
import { C } from '../theme';
import { COMPANION_BOTTOM, COMPANION_RIGHT, COMPANION_SIZE } from './Companion';

export type CoinShot = { key: number; x: number; y: number };

const COIN = 30;
const COUNT = 3;

/**
 * เหรียญลอยจากปุ่มที่กดไปหาน้องมอมๆ ตอนมีคนทิป
 * x, y เป็นพิกัดบนจอ (pageX/pageY ของการแตะ) วางทับทั้งหน้าแบบเดียวกับ Companion
 */
export function CoinFlow({ shot, bottom = COMPANION_BOTTOM, onDone }: { shot: CoinShot | null; bottom?: number; onDone?: () => void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- RN 0.88 View ref typing
  const box = useRef<any>(null);
  const [frame, setFrame] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const progress = useRef([...Array(COUNT)].map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!shot || !frame) return;
    let stop = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (stop) return;
      if (reduce) return onDone?.();
      progress.forEach((p) => p.setValue(0));
      Animated.stagger(
        110,
        progress.map((p) => Animated.timing(p, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })),
      ).start(() => onDone?.());
    });
    return () => {
      stop = true;
    };
  }, [shot?.key, frame]);

  const measure = () =>
    box.current?.measureInWindow((x: number, y: number, w: number, h: number) => setFrame((f) => (f && f.x === x && f.y === y && f.w === w && f.h === h ? f : { x, y, w, h })));

  let coins = null;
  if (shot && frame) {
    const x0 = shot.x - frame.x - COIN / 2;
    const y0 = shot.y - frame.y - COIN / 2;
    const x1 = frame.w - COMPANION_RIGHT - COMPANION_SIZE / 2 - COIN / 2;
    const y1 = frame.h - bottom - COMPANION_SIZE / 2 - COIN / 2;
    const top = Math.min(y0, y1) - 70;
    coins = progress.map((p, i) => (
      <Animated.View
        key={`${shot.key}-${i}`}
        style={[
          styles.coin,
          {
            opacity: p.interpolate({ inputRange: [0, 0.08, 0.85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [x0 + (i - 1) * 8, x1] }) },
              { translateY: p.interpolate({ inputRange: [0, 0.45, 1], outputRange: [y0, top - i * 12, y1] }) },
              { scale: p.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.7, 1.1, 0.55] }) },
            ],
          },
        ]}
      >
        <Coins size={18} color={C.coinInk} strokeWidth={2.2} />
      </Animated.View>
    ));
  }

  return (
    <View ref={box} onLayout={measure} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {coins}
    </View>
  );
}

const styles = StyleSheet.create({
  coin: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: COIN,
    height: COIN,
    borderRadius: COIN / 2,
    backgroundColor: C.coin,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
