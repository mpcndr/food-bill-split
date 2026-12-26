/**
 * นังหนู companion: อยู่มุมขวาล่าง สูง 84 px เหนือปุ่มหลัก พูดผ่านบับเบิลเล็ก ๆ
 * - v5: หน้าแรก หน้าบิล และใบสรุปบิล ให้น้องเกาะขอบบนของการ์ดแทน (perch) หน้าละครั้ง
 * - บับเบิลหายเองใน 4 วินาที ยกเว้นตอนที่มีปุ่มให้ตอบ (ขอโดเนท)
 * - แตะน้องเพื่อเรียกบับเบิลกลับมา กดค้างเพื่อตั้งค่า "ให้น้องเงียบ" หรือ "ซ่อนน้อง"
 * - ท่าว่าง ๆ ใส่ชุดตามเงินของน้อง (ตั้งค่าใน WEALTH_TIERS, src/companion.ts) ส่วนอารมณ์อื่นใช้ภาพอารมณ์
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Alert } from '../alert';
import { tierFor, useWealth, WEALTH_TIERS } from '../companion';
import { useStore } from '../store';
import { C } from '../theme';
import { T } from './ui';

/**
 * ภาพของแต่ละอารมณ์ (ชุดปรับใหม่ 16 ภาพ, ไฟล์ใน assets/mascot)
 *   hero 01 เท้าคางกับโต๊ะ   idle 02 โบกมือ        peek 03 ทำงานกับโน้ตบุ๊ก (ตอนอ่านใบเสร็จ)
 *   worry 04 งง มีเครื่องหมายคำถาม   cheer 05 ชูมือดีใจ   beg 06 อุ๊ย ชี้มา (เริ่มขอโดเนท)
 *   cry 07 ร้องไห้   sob 08 งอน มีควัน   tired 09 หมดแรงนอนฟุบ (อ่านใบเสร็จไม่ออก)
 *   giveup 14 วิญญาณหลุด (ยอมแพ้)   shy 15 ตาแป๋วหัวใจดวงเดียว (ถามยอดโดเนท)
 *   touched 16 ตาแป๋วน้ำตาซึ้ง หัวใจเต็ม (ขอบคุณหลังโดเนท)
 *   ชุดตามระดับ 10 ถึง 13 อยู่ใน WEALTH_TIERS (src/companion.ts)
 */
/*
 * ท่ากวน (ชุดที่สอง): laugh หัวเราะเยาะ, tease แลบลิ้น แบร่, eyeroll มองบน, inspect แว่นขยายจับผิด,
 *   money ตาเป็นเงิน, deaf ปิดหูไม่ได้ยิน, collect ทวงหนี้ (ไว้เฟสหน้า), broke ถังแตก (โดนปฏิเสธโดเนทครบ)
 */
export type Mood = 'hero' | 'idle' | 'peek' | 'worry' | 'cheer' | 'beg' | 'cry' | 'sob' | 'tired' | 'giveup' | 'shy' | 'touched' | 'laugh' | 'tease' | 'eyeroll' | 'inspect' | 'money' | 'deaf' | 'collect' | 'broke' | 'smug' | 'wail' | 'sparkle' | 'levelup';

export const MASCOT_NAME = 'นังหนู';
const BUBBLE_MS = 4000;
/** ความสูงตัวน้องที่มุมจอ ชุดตามระดับความรวยต้องเห็นชัด */
const SIZE = 84;
/** ตำแหน่งน้องบนทุกหน้า (ให้ของที่ลอยไปหาน้อง เช่นเหรียญทิป เล็งถูกจุด) */
export const COMPANION_SIZE = SIZE;
export const COMPANION_RIGHT = 12;
export const COMPANION_BOTTOM = 96;
/** ตัวน้องตอนเกาะขอบการ์ด (v5) */
const PERCH = 64;
/** เท้าน้องจมลงในขอบการ์ดกี่ px */
const PERCH_SINK = 16;
/** บับเบิลตอนเกาะการ์ด: กว้างคงที่ (ลูก absolute ของกล่องเล็ก ๆ ไม่งั้นจะตัดบรรทัดตามความกว้างกล่องน้อง) */
const PERCH_BUBBLE = 214;

const MOOD_IMG: Record<Exclude<Mood, 'levelup'>, ImageSourcePropType> = {
  hero: require('../../assets/mascot/main.png'),
  idle: require('../../assets/mascot/idle.png'),
  peek: require('../../assets/mascot/peek.png'),
  worry: require('../../assets/mascot/worry.png'),
  cheer: require('../../assets/mascot/cheer.png'),
  beg: require('../../assets/mascot/beg.png'),
  cry: require('../../assets/mascot/cry.png'),
  sob: require('../../assets/mascot/sob.png'),
  tired: require('../../assets/mascot/tired.png'),
  giveup: require('../../assets/mascot/giveup.png'),
  shy: require('../../assets/mascot/shy.png'),
  touched: require('../../assets/mascot/touched.png'),
  laugh: require('../../assets/mascot/laugh.png'),
  tease: require('../../assets/mascot/tease.png'),
  eyeroll: require('../../assets/mascot/eyeroll.png'),
  inspect: require('../../assets/mascot/inspect.png'),
  money: require('../../assets/mascot/money.png'),
  deaf: require('../../assets/mascot/deaf.png'),
  collect: require('../../assets/mascot/collect.png'),
  broke: require('../../assets/mascot/broke.png'),
  // ชุดลาเวนเดอร์ 17-19 (ธ.ค. 2026): ยิ้มกวน, เอาแขนปิดตาร้องไห้โฮ, ตาวิบวับอ้อน (แผ่นทิปตอนจบบิล)
  smug: require('../../assets/mascot/smug.png'),
  wail: require('../../assets/mascot/sob-hard.png'),
  sparkle: require('../../assets/mascot/sparkle.png'),
};


/** ภาพอารมณ์ของน้อง (ไม่มีชุดตามระดับ) ใช้ในหน้าที่ไม่ใช่ตัวน้องมุมจอ เช่น วิธีใช้ */
export const mascotSource = (mood: Exclude<Mood, 'levelup'>): ImageSourcePropType => MOOD_IMG[mood];

/** ภาพที่ใช้: ตอนว่าง ๆ ถ้ารวยแล้วจะใส่ชุดตามระดับ ตอนเลื่อนระดับโชว์ชุดใหม่ */
function imageFor(mood: Mood, level?: string): ImageSourcePropType {
  // ชุดกับรูปของแต่ละระดับตั้งไว้ใน WEALTH_TIERS (src/companion.ts)
  const tier = WEALTH_TIERS.find((l) => l.name === level) ?? WEALTH_TIERS[0];
  if (mood === 'levelup' || mood === 'idle') return tier.image;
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
      tired: Animated.timing(v, { toValue: 1, duration: 1200, useNativeDriver: true }),
      giveup: loop(3000),
      shy: loop(1600),
      touched: loop(900, 3),
      laugh: loop(220, 8),
      tease: loop(600, 3),
      eyeroll: Animated.timing(v, { toValue: 1, duration: 900, useNativeDriver: true }),
      inspect: loop(1400),
      money: loop(350, 6),
      deaf: loop(1000),
      collect: loop(700, 3),
      broke: Animated.timing(v, { toValue: 1, duration: 1200, useNativeDriver: true }),
      smug: loop(1600),
      wail: loop(300),
      sparkle: loop(1200, 3),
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
    case 'tired':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) }] };
    case 'giveup':
      return { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) }] };
    case 'shy':
      return { transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '2deg'] }) }] };
    case 'touched':
      return { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] };
    case 'laugh':
    case 'money':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] };
    case 'tease':
    case 'deaf':
      return { transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] }) }] };
    case 'inspect':
      return { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] }) }] };
    case 'collect':
      return { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] };
    case 'eyeroll':
    case 'broke':
      return { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) }] };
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
  const wealth = useWealth();
  level ??= tierFor(wealth).name;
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
  perch = false,
}: {
  mood?: Mood;
  say?: string | null;
  level?: string;
  bottom?: number;
  actions?: BubbleAction[];
  children?: ReactNode;
  onPress?: () => void;
  /** v5: เกาะขอบบนของการ์ด (วางเป็นลูกของการ์ด เลื่อนไปกับหน้า) แทนการลอยมุมจอ */
  perch?: boolean;
}) {
  const store = useStore();
  const asking = !!actions?.length || !!children;
  const [open, setOpen] = useState(true);
  /** a short reaction to a settings change; shown over whatever the screen says */
  const [reaction, setReaction] = useState<{ mood: Mood; say: string } | null>(null);

  // เปิดบับเบิลใหม่ทุกครั้งที่น้องพูดเรื่องใหม่ แล้วปิดเองใน 4 วินาที (ยกเว้นตอนรอคำตอบ)
  useEffect(() => {
    setOpen(store.companion === 'normal' || asking);
    if (asking || !say) return;
    const t = setTimeout(() => setOpen(false), BUBBLE_MS);
    return () => clearTimeout(t);
  }, [say, asking, store.companion]);

  if (store.companion === 'hidden') return null;

  /** a last word before going quiet or hiding, then the change */
  const react = (m: Mood, line: string, then: () => void) => {
    setReaction({ mood: m, say: line });
    setOpen(true);
    setTimeout(() => {
      setReaction(null);
      then();
    }, 2200);
  };

  const settings = () =>
    Alert.alert(MASCOT_NAME, 'อยากให้นังหนูทำตัวยังไงดี', [
      { text: 'คุยได้ตามปกติ', onPress: () => store.setCompanion('normal') },
      { text: 'ให้นังหนูเงียบ', onPress: () => react('deaf', 'ลา ลา ลา~ ไม่ได้ยิน ไม่ได้ยิน', () => store.setCompanion('quiet')) },
      { text: 'ซ่อนนังหนู', style: 'destructive', onPress: () => react('giveup', 'วิญญาณหลุด… ไปก่อนนะ', () => store.setCompanion('hidden')) },
      { text: 'ปิด', style: 'cancel' },
    ]);

  const tap = () => {
    if (say && !open) setOpen(true);
    else onPress?.();
  };

  const shownSay = reaction ? reaction.say : say;
  const shownMood = reaction ? reaction.mood : mood;
  const shownActions = reaction ? undefined : actions;

  const bubble =
    shownSay && open ? (
      <View style={[styles.bubble, perch ? { bottom: PERCH * 0.2, right: PERCH * 1.25, width: PERCH_BUBBLE } : { bottom: bottom + 4, right: 16 + SIZE * 1.3 }]} accessibilityLiveRegion="polite">
        <T style={{ fontSize: 14 }}>{shownSay}</T>
        {reaction ? null : children}
        {shownActions?.length ? (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
            {shownActions.map((a) => (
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
    ) : null;

  const body = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${MASCOT_NAME} แตะเพื่อคุย กดค้างเพื่อตั้งค่า`}
      onPress={tap}
      onLongPress={settings}
      style={perch ? undefined : [styles.anchor, { bottom }]}
    >
      <CompanionBody mood={shownMood} level={level} size={perch ? PERCH : SIZE} />
    </Pressable>
  );

  if (perch) {
    // เท้าน้องจมลงในการ์ดนิดเดียว ไม่ทับตัวเลขหรือป้ายมุมขวาบนของการ์ด
    return (
      <View pointerEvents="box-none" style={styles.perch}>
        {bubble}
        {body}
      </View>
    );
  }

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {bubble}
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', right: COMPANION_RIGHT },
  perch: { position: 'absolute', right: 6, top: -(PERCH - PERCH_SINK), zIndex: 2 },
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
