/**
 * น้องมอมๆ companion: อยู่มุมขวาล่างทุกหน้า สูง 84 px เหนือปุ่มหลัก พูดผ่านบับเบิลเล็ก ๆ
 * - บับเบิลหายเองใน 4 วินาที ยกเว้นตอนที่มีปุ่มให้ตอบ (ขอโดเนท)
 * - แตะน้องเพื่อเรียกบับเบิลกลับมา กดค้างเพื่อตั้งค่า "ให้น้องเงียบ" หรือ "ซ่อนน้อง"
 * - ท่าว่าง ๆ ใช้ชุดตามระดับความรวย ส่วนอารมณ์อื่นใช้ภาพอารมณ์ของน้อง
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Animated, Easing, Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { LEVELS, levelFor } from '../companion';
import { useStore } from '../store';
import { C } from '../theme';
import { T } from './ui';

export type Mood = 'hero' | 'idle' | 'peek' | 'worry' | 'cheer' | 'beg' | 'cry' | 'sob' | 'giveup' | 'levelup';

export const MASCOT_NAME = 'น้องมอมๆ';
const BUBBLE_MS = 4000;
/** ความสูงตัวน้องที่มุมจอ ชุดตามระดับความรวยต้องเห็นชัด */
const SIZE = 84;
/** ตำแหน่งน้องบนทุกหน้า (ให้ของที่ลอยไปหาน้อง เช่นเหรียญทิป เล็งถูกจุด) */
export const COMPANION_SIZE = SIZE;
export const COMPANION_RIGHT = 12;
export const COMPANION_BOTTOM = 96;

const MOOD_IMG: Record<Exclude<Mood, 'levelup'>, ImageSourcePropType> = {
  hero: require('../../assets/mascot/main.png'),
  idle: require('../../assets/mascot/idle.png'),
  peek: require('../../assets/mascot/peek.png'),
  worry: require('../../assets/mascot/worry.png'),
  cheer: require('../../assets/mascot/cheer.png'),
  beg: require('../../assets/mascot/beg.png'),
  cry: require('../../assets/mascot/cry.png'),
  sob: require('../../assets/mascot/sob.png'),
  giveup: require('../../assets/mascot/giveup.png'),
};

/** ชุดตามระดับ เรียงตาม LEVELS ใน companion.ts */
const LEVEL_IMG: ImageSourcePropType[] = [
  require('../../assets/mascot/level-1.png'),
  require('../../assets/mascot/level-2.png'),
  require('../../assets/mascot/level-3.png'),
  require('../../assets/mascot/level-4.png'),
];

/** ภาพอารมณ์ของน้อง (ไม่มีชุดตามระดับ) ใช้ในหน้าที่ไม่ใช่ตัวน้องมุมจอ เช่น วิธีใช้ */
export const mascotSource = (mood: Exclude<Mood, 'levelup'>): ImageSourcePropType => MOOD_IMG[mood];

/** ภาพที่ใช้: ตอนว่าง ๆ ถ้ารวยแล้วจะใส่ชุดตามระดับ ตอนเลื่อนระดับโชว์ชุดใหม่ */
function imageFor(mood: Mood, level?: string): ImageSourcePropType {
  const i = Math.max(0, LEVELS.findIndex((l) => l.name === level));
  if (mood === 'levelup' || (mood === 'idle' && i > 0)) return LEVEL_IMG[i];
  return MOOD_IMG[mood];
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
      hero: loop(2400),
      idle: loop(2000),
      peek: Animated.timing(v, { toValue: 1, duration: 500, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      worry: loop(1200),
      cheer: loop(700, 3),
      beg: loop(1400),
      cry: loop(500),
      sob: loop(260),
      giveup: Animated.timing(v, { toValue: 1, duration: 1200, useNativeDriver: true }),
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
      return { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-2, 2] }) }] };
    case 'worry':
      return { transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] }) }] };
    case 'cheer':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -12] }) }] };
    case 'beg':
      return { transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] }) }] };
    case 'giveup':
      return { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) }] };
    case 'levelup':
      return { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-6deg'] }) }] };
    case 'peek':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] };
    default:
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }] };
  }
}

/** ตัวน้อง (ไม่มีบับเบิล) size คือความสูงเป็น px ภาพกว้างกว่าสูงเล็กน้อย */
export function CompanionBody({ mood, level, size = 64 }: { mood: Mood; level?: string; size?: number }) {
  const anim = useMoodAnimation(mood);
  const { wealth } = useStore();
  level ??= levelFor(wealth).name;
  return (
    <Animated.View style={[{ width: size * 1.3, height: size }, anim]}>
      <Image source={imageFor(mood, level)} resizeMode="contain" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

/** น้องในหน้า (ไม่ลอย): ตัวน้องไม่มีพื้นหลัง คำพูดอยู่ในบับเบิลข้าง ๆ */
export function CompanionNote({ mood, say, tone }: { mood: Mood; say: string; tone?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <CompanionBody mood={mood} size={72} />
      <View style={[styles.note]}>
        <T style={{ fontSize: 13, color: tone ?? C.ink }}>{say}</T>
      </View>
    </View>
  );
}

export interface BubbleAction {
  label: string;
  onPress: () => void;
  primary?: boolean;
}

export function Companion({
  mood = 'idle',
  say,
  level,
  bottom = COMPANION_BOTTOM,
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
  const store = useStore();
  const asking = !!actions?.length || !!children;
  const [open, setOpen] = useState(true);

  // เปิดบับเบิลใหม่ทุกครั้งที่น้องพูดเรื่องใหม่ แล้วปิดเองใน 4 วินาที (ยกเว้นตอนรอคำตอบ)
  useEffect(() => {
    setOpen(store.companion === 'normal' || asking);
    if (asking || !say) return;
    const t = setTimeout(() => setOpen(false), BUBBLE_MS);
    return () => clearTimeout(t);
  }, [say, asking, store.companion]);

  if (store.companion === 'hidden') return null;

  const settings = () =>
    Alert.alert(MASCOT_NAME, 'อยากให้น้องทำตัวยังไงดี', [
      { text: 'คุยได้ตามปกติ', onPress: () => store.setCompanion('normal') },
      { text: 'ให้น้องเงียบ', onPress: () => store.setCompanion('quiet') },
      { text: 'ซ่อนน้อง', style: 'destructive', onPress: () => store.setCompanion('hidden') },
      { text: 'ปิด', style: 'cancel' },
    ]);

  const tap = () => {
    if (say && !open) setOpen(true);
    else onPress?.();
  };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {say && open ? (
        <View style={[styles.bubble, { bottom: bottom + 4, right: 16 + SIZE * 1.3 }]} accessibilityLiveRegion="polite">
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${MASCOT_NAME} แตะเพื่อคุย กดค้างเพื่อตั้งค่า`}
        onPress={tap}
        onLongPress={settings}
        style={[styles.anchor, { bottom }]}
      >
        <CompanionBody mood={mood} level={level} size={SIZE} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', right: COMPANION_RIGHT },
  note: { flex: 1, backgroundColor: C.surface, borderRadius: 16, borderBottomLeftRadius: 6, paddingHorizontal: 12, paddingVertical: 10 },
  bubble: {
    position: 'absolute',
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
