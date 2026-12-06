/**
 * น้องขอทาน companion — อยู่มุมขวาล่างทุกหน้า พูดผ่านบับเบิล
 * ตอนนี้ตัวน้องยังเป็นกรอบ placeholder (รอภาพจากนักวาด: client/public/beggar/README.md)
 * พอได้ภาพแล้ว ใส่ <Image> แทน placeholder ใน <Body /> ได้เลย
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { C } from '../theme';
import { T } from './ui';

export type Mood = 'idle' | 'peek' | 'worry' | 'cheer' | 'beg' | 'cry' | 'sob' | 'giveup' | 'tired' | 'faint' | 'levelup';

export interface BubbleAction {
  label: string;
  onPress: () => void;
  primary?: boolean;
}

function useMoodAnimation(mood: Mood) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    const loop = (duration: number, count = -1) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: duration / 2, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]),
        { iterations: count },
      );
    const anim = {
      idle: loop(2000),
      peek: loop(2400),
      worry: loop(1200),
      cheer: loop(700, 3),
      beg: loop(1400),
      cry: loop(500),
      sob: loop(220),
      giveup: Animated.timing(v, { toValue: 1, duration: 1200, useNativeDriver: true }),
      tired: loop(2000),
      faint: loop(2400),
      levelup: Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.spring(v, { toValue: 0, friction: 3, useNativeDriver: true }),
      ]),
    }[mood];
    anim.start();
    return () => anim.stop();
  }, [mood, v]);

  switch (mood) {
    case 'cry':
    case 'sob':
      return { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] }) }] };
    case 'worry':
      return { transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '6deg'] }) }] };
    case 'cheer':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }] };
    case 'giveup':
      return { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] }) }] };
    case 'levelup':
      return { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-8deg'] }) }] };
    case 'faint':
      return { opacity: 0.7, transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-10deg'] }) }] };
    case 'tired':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) }] };
    case 'peek':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] };
    default:
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] };
  }
}

export function CompanionBody({ mood, level, size = 64 }: { mood: Mood; level?: string; size?: number }) {
  const anim = useMoodAnimation(mood);
  const dark = level === 'รถหรู';
  const pale = mood === 'tired' || mood === 'faint';
  return (
    <Animated.View
      style={[
        styles.body,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: dark ? C.ink : pale ? C.line : C.accentSoft },
        anim,
      ]}
    >
      <T style={{ fontSize: 10, color: dark ? C.bg : C.accentInk, textAlign: 'center', lineHeight: 12 }}>
        {'น้อง\n'}
        {level && level !== 'ขอทาน' ? level : 'ขอทาน'}
      </T>
    </Animated.View>
  );
}

export function Companion({
  mood = 'idle',
  say,
  level,
  bottom = 96,
  actions,
  children,
  onPress,
}: {
  mood?: Mood;
  say?: string | null;
  level?: string;
  bottom?: number;
  actions?: BubbleAction[];
  children?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill]}>
      {say ? (
        <View style={[styles.bubble, { bottom: bottom + 4 }]} accessibilityLiveRegion="polite">
          <T style={{ fontSize: 14 }}>{say}</T>
          {children}
          {actions?.length ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
              {actions.map((a) => (
                <Pressable
                  key={a.label}
                  accessibilityRole="button"
                  onPress={a.onPress}
                  style={[styles.action, { backgroundColor: a.primary ? C.strong : C.line }]}
                >
                  <T style={{ fontSize: 14, color: a.primary ? C.onStrong : C.ink }}>{a.label}</T>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="น้องขอทาน แตะเพื่อคุย" onPress={onPress} style={[styles.anchor, { bottom }]}>
        <CompanionBody mood={mood} level={level} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', right: 16 },
  body: { borderWidth: 2, borderStyle: 'dashed', borderColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  bubble: {
    position: 'absolute',
    right: 92,
    maxWidth: 240,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderBottomRightRadius: 6,
    padding: 12,
    shadowColor: C.ink,
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  action: { flex: 1, minHeight: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
