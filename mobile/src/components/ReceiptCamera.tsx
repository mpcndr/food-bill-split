import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View, type LayoutRectangle } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Accelerometer } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleHelp, Flashlight, FlashlightOff, Image as ImageIcon, X } from 'lucide-react-native';
import { frameToPhotoRect, ocrWidth } from '../cropMath';
import { C, CAM, R } from '../theme';
import { Button, T } from './ui';

export interface Captured {
  base64: string;
  uri: string;
}

const TIPS_KEY = 'khotan:cameraTips';

/** How to shoot a receipt so OCR can read it — shown before the first shot and from the ? button. */
const TIPS = [
  ['วางบนพื้นเรียบสีเข้ม', 'ใบเสร็จสีขาวบนโต๊ะสีเข้ม หนูหาขอบได้ง่าย'],
  ['ถ่ายตรงจากด้านบน', 'มือถือขนานกับใบเสร็จ ไม่เอียง ไม่ให้กระดาษโค้ง'],
  ['ให้ใบเสร็จเต็มกรอบ', 'ทั้งใบอยู่ในกรอบ เห็นหัวบิล ยอดรวมท้ายใบ และราคาฝั่งขวาครบ'],
  ['แสงพอ ไม่มีเงา', 'เลี่ยงเงามือและแสงสะท้อน มืดไปกดไฟฉายได้'],
  ['ถ่ายใบจริง ไม่ถ่ายจากจอ', 'รูปจากจอคอมมีเส้นและแสงจอ อ่านพลาดง่าย'],
] as const;

type Hint = { text: string; ready: boolean };

/**
 * Live hints from the accelerometer, like a face scan:
 * a phone that is flat (receipt on a table) or upright (receipt held up) is fine;
 * half-tilted makes the text slanted. Shaking blurs the photo.
 */
function useSteadiness(active: boolean): Hint {
  const [hint, setHint] = useState<Hint>({ text: 'ให้ใบเสร็จเต็มกรอบ ไม่ตัดหัว-ท้าย', ready: true });
  useEffect(() => {
    if (!active) return;
    let sub: { remove: () => void } | null = null;
    let last: number[] = [];
    let cancelled = false;
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || cancelled) return;
        Accelerometer.setUpdateInterval(150);
        sub = Accelerometer.addListener(({ x, y, z }) => {
          const g = Math.sqrt(x * x + y * y + z * z) || 1;
          // 0° = lying flat, 90° = standing upright
          const tilt = (Math.acos(Math.min(1, Math.abs(z) / g)) * 180) / Math.PI;
          last = [...last.slice(-5), g];
          const shake = last.length > 3 ? Math.max(...last) - Math.min(...last) : 0;
          if (shake > 0.08) setHint({ text: 'ถือนิ่ง ๆ แป๊บนึงน้า', ready: false });
          else if (tilt > 20 && tilt < 65) setHint({ text: 'มือถือเอียงอยู่ ถือให้ขนานกับใบเสร็จ', ready: false });
          else setHint({ text: 'ดีมาก! ให้ใบเสร็จเต็มกรอบแล้วกดถ่ายเลย', ready: true });
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [active]);
  return hint;
}

/**
 * section: long bill, next part. `overlap` are the last lines of the previous picture: they show in a pink band
 * at the top of the frame, so the person lines the paper up with a few lines in both pictures.
 */
export function ReceiptCamera({ onCapture, onLibrary, onCancel, section }: { onCapture: (c: Captured) => void; onLibrary: () => void; onCancel: () => void; section?: { n: number; overlap: string[] } }) {
  const [permission, requestPermission] = useCameraPermissions();
  const insets = useSafeAreaInsets();
  const cam = useRef<CameraView>(null);
  const [view, setView] = useState<LayoutRectangle | null>(null);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tips, setTips] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hint = useSteadiness(!!permission?.granted && !tips);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AsyncStorage.getItem(TIPS_KEY)
      .then((v) => !v && setTips(true))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  // A tall receipt-shaped frame in the middle of the preview.
  const frame = view
    ? (() => {
        const top = insets.top + 64;
        const bottom = insets.bottom + 150;
        const height = view.height - top - bottom;
        const width = Math.min(view.width * 0.9, height * 0.75);
        return { x: (view.width - width) / 2, y: top, width, height };
      })()
    : null;

  const closeTips = () => {
    setTips(false);
    AsyncStorage.setItem(TIPS_KEY, '1').catch(() => undefined);
  };

  const shoot = async () => {
    if (!cam.current || !view || !frame || busy) return;
    setBusy(true);
    setError(null);
    try {
      const photo = await cam.current.takePictureAsync({ quality: 0.9 });
      if (!photo) throw new Error('ถ่ายไม่สำเร็จ ลองอีกครั้ง');
      // Crop to the guide frame: background (table, menu, hands) only confuses the OCR.
      const ctx = ImageManipulator.manipulate(photo.uri);
      let size = { width: photo.width, height: photo.height };
      if (photo.width > photo.height && view.height > view.width) {
        ctx.rotate(90);
        size = { width: photo.height, height: photo.width };
      }
      // Cut only above and below the frame. Never the sides: prices sit at the right edge of the
      // paper and a wide receipt easily pokes out of the frame (that is how prices went missing).
      const inFrame = frameToPhotoRect(view, frame, size);
      const crop = { x: 0, y: inFrame.y, width: size.width, height: inFrame.height };
      ctx.crop({ originX: crop.x, originY: crop.y, width: crop.width, height: crop.height });
      ctx.resize({ width: ocrWidth(crop.width) });
      const image = await ctx.renderAsync();
      const saved = await image.saveAsync({ base64: true, compress: 0.85, format: SaveFormat.JPEG });
      if (!saved.base64) throw new Error('อ่านไฟล์รูปไม่ได้ ลองถ่ายใหม่อีกครั้ง');
      onCapture({ base64: saved.base64, uri: saved.uri });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!permission) return <View style={[styles.fill, { backgroundColor: C.ink }]} />;
  if (!permission.granted) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: C.bg, padding: 24, gap: 14 }]}>
        <T style={{ fontSize: 18, fontWeight: '600', textAlign: 'center' }}>ขอใช้กล้องถ่ายใบเสร็จหน่อยน้า</T>
        <T style={{ color: C.muted, textAlign: 'center' }}>รูปใช้อ่านรายการในใบเสร็จเท่านั้น</T>
        <Button label="อนุญาตใช้กล้อง" onPress={() => requestPermission()} />
        <Button kind="secondary" label="เลือกจากคลังรูปแทน" onPress={onLibrary} />
        <Button kind="secondary" label="ยกเลิก" onPress={onCancel} />
      </View>
    );
  }

  const frameColor = hint.ready ? C.accent : C.surface;
  const corner = (pos: object) => <View style={[styles.corner, { borderColor: frameColor }, pos]} />;

  return (
    <View style={[styles.fill, { backgroundColor: CAM.bg }]} onLayout={(e) => setView(e.nativeEvent.layout)}>
      <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} />

      {frame && (
        <>
          {/* dim everything outside the frame */}
          <View style={[styles.shade, { top: 0, left: 0, right: 0, height: frame.y }]} />
          <View style={[styles.shade, { top: frame.y + frame.height, left: 0, right: 0, bottom: 0 }]} />
          <View style={[styles.shade, { top: frame.y, left: 0, width: frame.x, height: frame.height }]} />
          <View style={[styles.shade, { top: frame.y, left: frame.x + frame.width, right: 0, height: frame.height }]} />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: frame.x,
              top: frame.y,
              width: frame.width,
              height: frame.height,
              opacity: hint.ready ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
            }}
          >
            {corner({ top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 })}
            {corner({ top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 })}
            {corner({ bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 })}
            {corner({ bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 })}
            {section ? (
              <View style={{ flex: 1 }}>
                <View style={{ backgroundColor: CAM.overlap, borderRadius: 10, margin: 8, padding: 8, gap: 2 }}>
                  <T style={{ color: C.ink, fontSize: 12, fontWeight: '600' }}>ให้บรรทัดพวกนี้ทับกับรูปก่อน</T>
                  {section.overlap.map((l, i) => (
                    <T key={`${i}-${l}`} style={{ color: C.ink, fontSize: 12 }} numberOfLines={1}>
                      {l}
                    </T>
                  ))}
                </View>
                <View style={{ flex: 1 }} />
                <T style={{ color: CAM.label, fontSize: 13, textAlign: 'center', marginBottom: 6 }}>ช่วงที่ {section.n}</T>
              </View>
            ) : (
              <View style={[styles.center, { flex: 1 }]}>
                <T style={{ color: CAM.label, fontSize: 13 }}>หัวใบเสร็จ ↑</T>
                <View style={{ flex: 1 }} />
                <T style={{ color: CAM.label, fontSize: 13 }}>ยอดรวมท้ายใบ ↓</T>
              </View>
            )}
          </Animated.View>
        </>
      )}

      {/* top bar: close, hint, help */}
      <View style={[styles.topBar, { top: insets.top + 10 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="ปิดกล้อง" onPress={onCancel} style={styles.roundBtn}>
          <X size={22} color={C.surface} />
        </Pressable>
        <View style={[styles.hint, { backgroundColor: hint.ready ? C.accent : CAM.chip }]} accessibilityLiveRegion="polite">
          <T style={{ color: hint.ready ? C.ink : C.surface, fontSize: 13, textAlign: 'center' }} numberOfLines={2}>
            {error ?? hint.text}
          </T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="วิธีถ่ายให้อ่านแม่น" onPress={() => setTips(true)} style={styles.roundBtn}>
          <CircleHelp size={22} color={C.surface} />
        </Pressable>
      </View>

      {/* bottom bar: gallery, shutter, torch */}
      <View style={[styles.bottomBar, { bottom: insets.bottom + 28 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="เลือกจากคลังรูป" onPress={onLibrary} style={styles.roundBtn}>
          <ImageIcon size={22} color={C.surface} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ถ่ายใบเสร็จ"
          disabled={busy}
          onPress={shoot}
          style={({ pressed }) => [styles.shutter, { borderColor: frameColor, opacity: pressed ? 0.7 : 1 }]}
        >
          {busy ? <ActivityIndicator color={C.ink} /> : <View style={[styles.shutterIn, { backgroundColor: hint.ready ? C.accent : C.surface }]} />}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={torch ? 'ปิดไฟฉาย' : 'เปิดไฟฉาย'} onPress={() => setTorch((t) => !t)} style={styles.roundBtn}>
          {torch ? <Flashlight size={22} color={C.accent} /> : <FlashlightOff size={22} color={C.surface} />}
        </Pressable>
      </View>

      {tips && (
        <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: C.overlay, padding: 20 }]}>
          <View style={{ backgroundColor: C.surface, borderRadius: R.xl, padding: 20, gap: 12, width: '100%' }}>
            <T style={{ fontSize: 20, fontWeight: '600' }}>ถ่ายแบบนี้ หนูอ่านแม่นสุด</T>
            {TIPS.map(([title, body], i) => (
              <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[styles.num, { backgroundColor: C.accentSoft }]}>
                  <T style={{ color: C.accentInk, fontWeight: '600' }}>{i + 1}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '600' }}>{title}</T>
                  <T style={{ color: C.muted, fontSize: 13 }}>{body}</T>
                </View>
              </View>
            ))}
            <Button label="เข้าใจแล้ว เริ่มถ่าย" onPress={closeTips} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  shade: { position: 'absolute', backgroundColor: CAM.shade },
  corner: { position: 'absolute', width: 34, height: 34 },
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  hint: { flex: 1, borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 9, minHeight: 40, justifyContent: 'center' },
  bottomBar: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  roundBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: CAM.button, alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: CAM.glass },
  shutterIn: { width: 60, height: 60, borderRadius: 30 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
