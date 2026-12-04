import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, PanResponder, Pressable, StyleSheet, View, type LayoutRectangle } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RotateCw, X } from 'lucide-react-native';
import { clampRect, containBox, ocrWidth, shownRectToPhoto, type Rect } from '../cropMath';
import { C, R } from '../theme';
import { Button, T } from './ui';
import type { Captured } from './ReceiptCamera';

export interface Picked {
  uri: string;
  width: number;
  height: number;
}

type Handle = 'tl' | 'tr' | 'bl' | 'br' | 'move';
const HANDLE = 44;

/**
 * A photo from the library has no guide frame, so the user frames the receipt here:
 * drag the corners (or the whole frame), rotate a sideways photo, then the photo is cropped and
 * resized exactly like a camera shot before OCR.
 */
export function ReceiptCropper({ photo: initial, onDone, onCancel }: { photo: Picked; onDone: (c: Captured) => void; onCancel: () => void }) {
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState(initial);
  const [area, setArea] = useState<LayoutRectangle | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rectRef = useRef<Rect | null>(null);
  rectRef.current = rect;

  const shown = area ? containBox(area, photo) : null;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  // Start with the whole photo minus a small margin: most library photos are already framed.
  if (shown && !rect) {
    const m = 0.03;
    setRect({ x: shown.width * m, y: shown.height * m, width: shown.width * (1 - 2 * m), height: shown.height * (1 - 2 * m) });
  }

  const responders = useMemo(() => {
    const make = (h: Handle) => {
      let start: Rect | null = null;
      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          start = rectRef.current;
        },
        onPanResponderMove: (_e, g) => {
          const s = start;
          const bounds = shownRef.current;
          if (!s || !bounds) return;
          let r: Rect;
          if (h === 'move') r = { ...s, x: s.x + g.dx, y: s.y + g.dy };
          else {
            const left = h === 'tl' || h === 'bl' ? s.x + g.dx : s.x;
            const top = h === 'tl' || h === 'tr' ? s.y + g.dy : s.y;
            const right = h === 'tr' || h === 'br' ? s.x + s.width + g.dx : s.x + s.width;
            const bottom = h === 'bl' || h === 'br' ? s.y + s.height + g.dy : s.y + s.height;
            const l = Math.max(0, left);
            const t = Math.max(0, top);
            r = { x: l, y: t, width: Math.min(bounds.width, right) - l, height: Math.min(bounds.height, bottom) - t };
          }
          setRect(clampRect(r, bounds));
        },
      });
    };
    return { tl: make('tl'), tr: make('tr'), bl: make('bl'), br: make('br'), move: make('move') };
  }, []);

  const rotate = async () => {
    setBusy(true);
    try {
      const ctx = ImageManipulator.manipulate(photo.uri);
      ctx.rotate(90);
      const img = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.95 });
      setPhoto({ uri: img.uri, width: img.width, height: img.height });
      setRect(null); // re-fit to the rotated photo
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const done = async () => {
    if (!rect || !shown) return;
    setBusy(true);
    setError(null);
    try {
      const crop = shownRectToPhoto(rect, shown.scale, photo);
      const ctx = ImageManipulator.manipulate(photo.uri);
      ctx.crop({ originX: crop.x, originY: crop.y, width: crop.width, height: crop.height });
      ctx.resize({ width: ocrWidth(crop.width) });
      const saved = await (await ctx.renderAsync()).saveAsync({ base64: true, compress: 0.85, format: SaveFormat.JPEG });
      if (!saved.base64) throw new Error('อ่านไฟล์รูปไม่ได้ ลองเลือกใหม่อีกครั้ง');
      onDone({ base64: saved.base64, uri: saved.uri });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const corner = (h: Exclude<Handle, 'move'>, pos: object, border: object) => (
    <View {...responders[h].panHandlers} style={[styles.handle, pos]} accessibilityLabel="ลากมุมกรอบ">
      <View style={[styles.cornerMark, border]} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="ยกเลิก" onPress={onCancel} style={styles.roundBtn}>
          <X size={22} color={C.surface} />
        </Pressable>
        <View style={styles.hint}>
          <T style={{ color: C.surface, fontSize: 13, textAlign: 'center' }} numberOfLines={2}>
            {error ?? 'ลากมุมกรอบให้พอดีใบเสร็จ ตั้งแต่หัวจนถึงยอดรวม'}
          </T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="หมุนรูป" onPress={rotate} disabled={busy} style={styles.roundBtn}>
          <RotateCw size={22} color={C.surface} />
        </Pressable>
      </View>

      <View style={{ flex: 1, margin: 16 }} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        {shown && (
          <View style={{ position: 'absolute', left: shown.x, top: shown.y, width: shown.width, height: shown.height }}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', height: '100%' }} resizeMode="stretch" />
            {rect && (
              <>
                <View pointerEvents="none" style={[styles.shade, { left: 0, right: 0, top: 0, height: rect.y }]} />
                <View pointerEvents="none" style={[styles.shade, { left: 0, right: 0, top: rect.y + rect.height, bottom: 0 }]} />
                <View pointerEvents="none" style={[styles.shade, { left: 0, width: rect.x, top: rect.y, height: rect.height }]} />
                <View pointerEvents="none" style={[styles.shade, { left: rect.x + rect.width, right: 0, top: rect.y, height: rect.height }]} />
                <View {...responders.move.panHandlers} style={[styles.frame, { left: rect.x, top: rect.y, width: rect.width, height: rect.height }]} accessibilityLabel="ลากเพื่อย้ายกรอบ" />
                {corner('tl', { left: rect.x - HANDLE / 2, top: rect.y - HANDLE / 2 }, { borderTopWidth: 4, borderLeftWidth: 4, top: HANDLE / 2, left: HANDLE / 2 })}
                {corner('tr', { left: rect.x + rect.width - HANDLE / 2, top: rect.y - HANDLE / 2 }, { borderTopWidth: 4, borderRightWidth: 4, top: HANDLE / 2, right: HANDLE / 2 })}
                {corner('bl', { left: rect.x - HANDLE / 2, top: rect.y + rect.height - HANDLE / 2 }, { borderBottomWidth: 4, borderLeftWidth: 4, bottom: HANDLE / 2, left: HANDLE / 2 })}
                {corner('br', { left: rect.x + rect.width - HANDLE / 2, top: rect.y + rect.height - HANDLE / 2 }, { borderBottomWidth: 4, borderRightWidth: 4, bottom: HANDLE / 2, right: HANDLE / 2 })}
              </>
            )}
          </View>
        )}
        {busy && <ActivityIndicator size="large" color={C.accent} style={StyleSheet.absoluteFill} />}
      </View>

      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: R.md, padding: 10, gap: 2 }}>
          <T style={{ color: C.surface, fontSize: 12 }}>• เอาแค่ใบเสร็จ ตัดโต๊ะ เมนู และมือออก</T>
          <T style={{ color: C.surface, fontSize: 12 }}>• รูปตะแคงอยู่ กดหมุนให้ตัวหนังสือตั้งตรงก่อน</T>
          <T style={{ color: C.surface, fontSize: 12 }}>• รูปถ่ายจากจอคอมหรือรูปเบลอ หนูอาจอ่านพลาดเยอะ</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="secondary" style={{ width: 120 }} label="เลือกใหม่" onPress={onCancel} disabled={busy} />
          <Button style={{ flex: 1 }} label="ใช้กรอบนี้" onPress={done} disabled={busy || !rect} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 10 },
  hint: { flex: 1, borderRadius: R.pill, paddingHorizontal: 14, paddingVertical: 9, minHeight: 40, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' },
  roundBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  shade: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.55)' },
  frame: { position: 'absolute', borderWidth: 1.5, borderColor: C.accent },
  handle: { position: 'absolute', width: HANDLE, height: HANDLE },
  cornerMark: { position: 'absolute', width: 26, height: 26, borderColor: C.accent, marginLeft: -2, marginTop: -2 },
});
