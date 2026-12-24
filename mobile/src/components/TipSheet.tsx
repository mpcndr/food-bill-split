/**
 * แผ่นจบบิล (V7TipDone ใน canvas): ให้ดาวนังหนู แล้วถามว่าจะทิปไหม แบบตอนให้ดาวคนขับ Grab
 * ขึ้นครั้งเดียวต่อบิล ตอนเปิดใบสรุปที่เก็บครบแล้ว (สวิตช์ "ขอทิปตอนจบบิล" เปิดอยู่)
 *
 *   ดาว 1-3 = มีช่องให้บอกว่าหนูพลาดตรงไหน (ไม่บังคับ)
 *   ทิป 10 / 20 / 50 / อื่น ๆ: นังหนูเปลี่ยนท่าและพูดกวน ๆ สุ่มตามยอด
 *   "ไว้คราวหน้า" 3 ครั้ง: ตาวิบวับอ้อน > ร้องไห้โฮขอ 5 บาท > ยอมแพ้ แล้วแผ่นปิดเอง ไม่มีปุ่มให้กดอีก
 *   ทิปจากคนเปิดแผ่น ไม่รวมกับค่าอาหาร โอนพร้อมเพย์ของนังหนู แล้วกด "โอนแล้ว"
 * ดาวกับความเห็นส่งไปเก็บที่เซิร์ฟเวอร์ (feedbackApi) ไม่ผูกกับรีวิวในสโตร์
 */
import { useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import Svg, { Path } from 'react-native-svg';
import { Check } from 'lucide-react-native';
import { formatPromptPayId, normalizePromptPayId, promptPayPayload } from '@bill/shared';
import { feedbackApi } from '../api';
import { useStore } from '../store';
import { DONATE_PROMPTPAY, giftMessage, useWealth } from '../companion';
import { mascotSource, type Mood } from './Companion';
import { Button, T } from './ui';
import { INPUT_FONT } from '../fonts';
import { useKeyboardLift } from '../keyboard';
import { C, fmtShort, R } from '../theme';

const LINES: Record<number, string[]> = {
  10: ['ขอบคุณค้า ได้ลูกอมมา 1 เม็ด หนูจะอมให้นานที่สุดเลย', 'หู้ย พอซื้อน้ำเปล่าได้ 1 ขวด ชีวิตหนูสดชื่นขึ้นมาทันที', '10 บาทก็คือ 10 บาท หนูไม่เลือกงาน ไม่เลือกเงินค่า~'],
  20: ['หู้ย ขอบคุณนะค้า จะเริ่มเก็บเงินซื้อบ้านก่อน แต่คงซื้อได้แค่บ้านจาจาโฮม', 'ได้ชาไข่มุกแก้วนึง หวานน้อยนะคะ ชุดขอทานเริ่มคับแล้ว', 'ขอบคุณค่า หนูจะเอาไปลงทุน ในหมูกระทะมื้อหน้า'],
  50: ['ว้าย ใจป๋า! วันนี้หนูขอข้าวมันไก่ ไข่ดาวพิเศษเลย', '50 เลยหรอ ขอเรียกว่าเสี่ยได้ไหมคะ', 'ขอบคุณค่า ออมแบบนี้อีกแค่ 99,999 ครั้ง ก็ดาวน์คอนโดได้แล้ว'],
  0: ['ใส่เท่าไหร่ก็ได้ค้า หนูไม่นับต่อหน้า แอบไปนับข้างหลัง', 'ตามสะดวกเลยค่า หนูหลับตารอ (แอบลืมตานิดนึง)'],
};
const BEG = ['', 'ไม่ให้หนูจริงหย๋อ~ หนูช่วยหารให้ตั้งนานนน นิดเดียวก็ได้น้า', 'งื้อ เตง 5 บาทได้มะ แค่ 5 บาทเอง สัญญาจะไม่ขออีก (ในบิลนี้)', 'ก็ได้เตง... ไม่ให้ก็ไม่เป็นไร บิลหน้าหนูมาขอใหม่นะ'];
const STAR_WORDS = ['แตะดาวให้หนูหน่อย', 'ฮือ ครั้งหน้าหนูจะพยายามนะ', 'โอเค หนูจะปรับปรุง', 'ขอบคุณค่า', 'ดีใจจัง~', 'ปลื้มมาก หนูจะเล่าให้แม่ฟัง'];
const START = 'ไม่ให้ก็ไม่งอนน้า หนูช่วยหารฟรีอยู่แล้ว แบมือไว้เผื่อเฉย ๆ';
const CHIPS = [10, 20, 50, 0] as const;

/** tip null = not picked; 0 = "อื่น ๆ" (amount typed in `other`) */
export function TipSheet({ billId, headline, visible, onClose }: { billId: string; headline: string; visible: boolean; onClose: () => void }) {
  const store = useStore();
  const wealth = useWealth();
  const insets = useSafeAreaInsets();
  const lift = useKeyboardLift();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [tip, setTip] = useState<number | null>(null);
  const [other, setOther] = useState('');
  const [pick, setPick] = useState(0);
  const [skip, setSkip] = useState(0);
  const [paying, setPaying] = useState<number | null>(null);
  const [thanks, setThanks] = useState<string | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (closing.current && clearTimeout(closing.current)), []);

  const otherAmount = Math.round(Number(other.replace(/[^\d.]/g, '')) * 100) / 100 || 0;
  const amount = tip === null ? 0 : tip === 0 ? otherAmount : tip;

  const send = (tipBaht: number) =>
    void feedbackApi
      .send({ source: 'tip-sheet', billId, stars: stars || null, tipSatang: tipBaht > 0 ? Math.round(tipBaht * 100) : null, comment: stars && stars <= 3 && comment.trim() ? comment.trim() : null })
      .catch(() => undefined);

  const finish = (tipBaht: number) => {
    send(tipBaht);
    store.markRated(billId, stars);
    onClose();
  };

  // "ไว้คราวหน้า" นับรวมทั้งแผ่น เลือกยอดแล้วเปลี่ยนใจก็ไม่เริ่มนับใหม่ ครบ 3 ครั้งคือจบ
  const skipNext = () => {
    if (skip >= 3) return;
    const n = skip + 1;
    setTip(null);
    setSkip(n);
    if (n === 3) {
      // นังหนูยอมแพ้ แผ่นปิดเอง ไม่มีปุ่มให้กดอีก
      closing.current = setTimeout(() => finish(0), 2200);
    }
  };

  const confirmPaid = () => {
    const paid = paying ?? 0;
    const g = giftMessage(paid, wealth, wealth + paid);
    store.addWealth(paid);
    setThanks(g.say);
    send(paid);
    store.markRated(billId, stars);
    closing.current = setTimeout(onClose, 2200);
  };

  const cta = () => {
    if (tip === null && skip === 2) return setPaying(5);
    if (amount > 0) return setPaying(amount);
    finish(0);
  };

  // what นังหนู says and how she looks
  const set = tip === null ? null : LINES[tip];
  let say = thanks ?? (tip === null && skip > 0 ? BEG[skip] : set ? set[pick % set.length] : START);
  if (paying && !thanks) say = `${fmtShort(paying)} บาทน้า สแกนแล้วกด "โอนแล้ว" เลยค่า`;
  const mood: Exclude<Mood, 'levelup'> = thanks
    ? 'cheer'
    : paying
      ? 'money'
      : tip === null
        ? skip === 0
          ? 'beg'
          : skip === 1
            ? 'sparkle'
            : 'wail'
        : tip === 10
          ? 'smug'
          : tip === 20
            ? 'cheer'
            : tip === 50
              ? 'money'
              : 'shy';
  const big = mood === 'sparkle';
  const asking = skip < 3 && !paying && !thanks;

  const pp = normalizePromptPayId(DONATE_PROMPTPAY);
  const payload = paying && pp ? promptPayPayload(pp, paying) : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => (skip >= 3 || thanks ? undefined : finish(0))}>
      <View style={{ flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' }}>
        <View
          accessibilityViewIsModal
          accessibilityLabel="ให้ดาวและทิปนังหนู"
          style={{ backgroundColor: C.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, paddingTop: 58, paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 16) + 14 + lift, alignItems: 'center' }}
        >
          <View style={{ position: 'absolute', top: 8, alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: C.dim }} />

          {/* นังหนู + คำพูด ลอยเหนือแผ่น */}
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: big ? -114 : -84, alignItems: 'center' }}>
            <View accessibilityLiveRegion="polite" style={{ position: 'absolute', bottom: big ? 160 + 6 : 124 + 6, width: 300, backgroundColor: C.surface, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, shadowColor: C.ink, shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
              <T style={{ fontSize: 14, textAlign: 'center' }}>{say}</T>
              <View style={{ position: 'absolute', left: 143, bottom: -6, width: 14, height: 14, backgroundColor: C.surface, transform: [{ rotate: '45deg' }], borderRadius: 2 }} />
            </View>
            <Image source={mascotSource(mood)} resizeMode="contain" style={big ? { width: 176, height: 160 } : { width: 124, height: 124 }} />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Check size={16} color={C.ok} strokeWidth={2.5} />
            <T style={{ fontSize: 13, fontWeight: '300', color: C.ok }}>{headline}</T>
          </View>
          <T style={{ marginTop: 6, fontSize: 22, fontWeight: '500', textAlign: 'center' }}>หนูช่วยหารบิลนี้เป็นไงบ้าง</T>

          {asking ? (
            <View style={{ alignSelf: 'stretch', alignItems: 'center' }}>
              <View accessibilityRole="radiogroup" accessibilityLabel="ให้ดาว" style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} ดาว`} accessibilityState={{ selected: stars === n }} onPress={() => setStars(n)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                    <StarIcon on={n <= stars} />
                  </Pressable>
                ))}
              </View>
              <T style={{ fontSize: 13, fontWeight: '300', color: C.muted }}>{STAR_WORDS[stars]}</T>
              {stars > 0 && stars <= 3 ? (
                <TextInput
                  value={comment}
                  onChangeText={setComment}
                  placeholder="หนูพลาดตรงไหน บอกหนูหน่อย (ไม่ต้องก็ได้)"
                  placeholderTextColor={C.muted}
                  accessibilityLabel="บอกนังหนูว่าพลาดตรงไหน"
                  maxLength={300}
                  style={{ ...INPUT_FONT, alignSelf: 'stretch', marginTop: 8, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, fontSize: 15, color: C.ink }}
                />
              ) : null}

              <View style={{ alignSelf: 'stretch', borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, marginTop: 16, marginBottom: 14 }} />

              <T style={{ alignSelf: 'stretch', fontSize: 16, fontWeight: '500' }}>ให้ทิปนังหนูไหมคะ</T>
              <T style={{ alignSelf: 'stretch', fontSize: 12, fontWeight: '300', color: C.muted }}>ไม่รวมกับค่าอาหาร ให้หรือไม่ให้ก็ได้</T>
              <View accessibilityRole="radiogroup" accessibilityLabel="ยอดทิป" style={{ alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: 10 }}>
                {CHIPS.map((v) => {
                  const on = v === tip;
                  return (
                    <Pressable
                      key={v}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      onPress={() => {
                        setTip(v);
                        setPick(Math.floor(Math.random() * LINES[v].length));
                      }}
                      style={{ flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1.5, borderColor: on ? C.strong : C.line, backgroundColor: on ? C.strong : C.surface, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <T style={{ fontSize: 15, fontWeight: '500', color: on ? C.onStrong : C.ink }}>{v ? `${v} ฿` : 'อื่น ๆ'}</T>
                    </Pressable>
                  );
                })}
              </View>
              {tip === 0 ? (
                <TextInput
                  value={other}
                  onChangeText={setOther}
                  autoFocus
                  keyboardType="decimal-pad"
                  placeholder="ใส่ยอดทิป (บาท)"
                  placeholderTextColor={C.muted}
                  accessibilityLabel="ยอดทิป"
                  style={{ ...INPUT_FONT, alignSelf: 'stretch', marginTop: 8, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, minHeight: 48, fontSize: 17, color: C.ink }}
                />
              ) : null}

              <Button
                label={tip === null ? (skip === 2 ? 'ให้ 5 ฿' : 'เสร็จแล้ว') : amount > 0 ? `ให้ทิป ${fmtShort(amount)} ฿` : tip === 0 ? 'ใส่ยอดก่อนน้า' : 'เสร็จแล้ว'}
                disabled={tip === 0 && amount <= 0}
                onPress={cta}
                style={{ alignSelf: 'stretch', marginTop: 16 }}
              />
              <Pressable accessibilityRole="button" onPress={skipNext} style={{ marginTop: 6, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}>
                <T style={{ fontSize: 14, color: C.muted }}>ไว้คราวหน้า</T>
              </Pressable>
            </View>
          ) : paying && !thanks ? (
            <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 10, marginTop: 14 }}>
              {payload ? (
                <View style={{ backgroundColor: C.surface, borderRadius: 14, padding: 8, borderWidth: 1, borderColor: C.line }}>
                  <QRCode value={payload} size={176} color={C.ink} backgroundColor={C.surface} />
                </View>
              ) : null}
              <T style={{ fontSize: 14, color: C.muted, textAlign: 'center' }}>
                {pp ? `พร้อมเพย์นังหนู ${formatPromptPayId(pp)} · ${fmtShort(paying)} ฿` : `${fmtShort(paying)} ฿ (ยังไม่ได้ตั้งพร้อมเพย์ของนังหนูในแอป)`}
              </T>
              <Button label="โอนแล้ว" onPress={confirmPaid} style={{ alignSelf: 'stretch' }} />
              <Pressable accessibilityRole="button" onPress={() => setPaying(null)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}>
                <T style={{ fontSize: 14, color: C.muted }}>กลับไปเลือกใหม่</T>
              </Pressable>
            </View>
          ) : (
            <T style={{ marginTop: 14, fontSize: 14, fontWeight: '300', color: C.muted, textAlign: 'center' }}>{thanks ? 'ขอบคุณที่ใช้บริการหนูนะค้า' : 'แล้วเจอกันบิลหน้านะ'}</T>
          )}
        </View>
      </View>
    </Modal>
  );
}

function StarIcon({ on }: { on: boolean }) {
  // gold when picked, outline when not (like the board)
  return (
    <Svg width={38} height={38} viewBox="0 0 24 24">
      <Path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill={on ? C.coin : C.surface} stroke={on ? '#E0A82E' : C.dim} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}
