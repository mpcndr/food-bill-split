/**
 * ชิ้นส่วนใบเสร็จของ v5: ขอบกระดาษฉีก เส้นประ บรรทัดใบเสร็จ และวงความคืบหน้า
 * การ์ดยอดบนหน้าแรก/หน้าบิล และใบสรุปบิล ใช้ชุดเดียวกัน
 */
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { MONO } from '../fonts';
import { C } from '../theme';
import { T } from './ui';

// ฟันเลื่อยเหมือนใน canvas: กว้าง 14 สูง 9 ยืดให้เต็มความกว้างการ์ด
const TEETH = (() => {
  const pts = ['0,0'];
  for (let x = 0; x <= 400; x += 14) pts.push(`${x},0`, `${x + 7},9`);
  pts.push('400,0');
  return pts.join(' ');
})();

/** ขอบฉีก: ใต้การ์ด (ค่าเริ่มต้น) หรือ top เพื่อกลับหัวไว้บนกระดาษ */
export function TornEdge({ color, top = false }: { color: string; top?: boolean }) {
  return (
    <Svg width="100%" height={9} viewBox="0 0 358 9" preserveAspectRatio="none" style={top ? { transform: [{ rotate: '180deg' }] } : undefined}>
      <Polygon points={TEETH} fill={color} />
    </Svg>
  );
}

/** การ์ดยอดแบบใบเสร็จ: มุมบนโค้ง ขอบล่างฉีก ลูก ๆ ที่ลอยออกนอกการ์ด (นังหนู) ไม่ถูกตัด */
export function ReceiptCard({ color, children, style, perch }: { color: string; children: ReactNode; style?: StyleProp<ViewStyle>; perch?: ReactNode }) {
  return (
    <View style={style}>
      <View style={{ backgroundColor: color, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14 }}>{children}</View>
      <TornEdge color={color} />
      {perch}
    </View>
  );
}

/** เส้นประ วาดด้วย svg (เส้นขอบประด้านเดียวบน iOS จะออกมาเป็นเส้นทึบ) */
export function Dashed({ color = C.line, style, width = 1.5 }: { color?: string; style?: StyleProp<ViewStyle>; width?: number }) {
  return (
    <View style={[{ height: width, marginVertical: 10 }, style]}>
      <Svg width="100%" height={width}>
        <Line x1="0" y1={width / 2} x2="100%" y2={width / 2} stroke={color} strokeWidth={width} strokeDasharray="5 4" />
      </Svg>
    </View>
  );
}

/** บรรทัดใบเสร็จ: คำอธิบาย Kanit บาง ตัวเลข Plex Mono */
export function ReceiptLine({ left, right, size = 14, strong, muted }: { left: string; right?: string; size?: number; strong?: boolean; muted?: boolean }) {
  const color = muted ? C.muted : C.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
      <T style={{ flex: 1, fontSize: size, color, fontWeight: strong ? '500' : '300' }}>{left}</T>
      {right !== undefined ? <T style={[MONO, { fontSize: size, color, fontWeight: strong ? '500' : '400' }]}>{right}</T> : null}
    </View>
  );
}

/** วงความคืบหน้า: ทองคือเก็บได้แล้ว */
export function ProgressRing({ done, total, bg, size = 64 }: { done: number; total: number; bg: string; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const share = total ? Math.min(1, done / total) : 0;
  return (
    <View accessibilityLabel={`เก็บแล้ว ${done} จาก ${total} คน`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.22)" strokeWidth={stroke} fill={bg} />
        {share > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.coin} strokeWidth={stroke} fill="none" strokeDasharray={`${len * share} ${len}`} /> : null}
      </Svg>
      <T style={{ color: C.onStrong, fontSize: 14, fontWeight: '500' }}>
        {done}/{total}
      </T>
    </View>
  );
}

/** ตราปั๊มวงกลม: "จ่ายครบ" บนใบสรุปบิล และ "ปิดจ็อบ" บนการ์ดรวมทั้งบิล */
export function Stamp({ label, date, color, bg, size = 100, tilt = -12, style }: { label: string; date?: string; color: string; bg?: string; size?: number; tilt?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      accessible
      accessibilityLabel={`ประทับตรา ${label}${date ? ` ${date}` : ''}`}
      style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: size * 0.04, borderColor: color, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${tilt}deg` }] }, style]}
    >
      <View style={{ position: 'absolute', top: 3, left: 3, right: 3, bottom: 3, borderRadius: size / 2, borderWidth: size * 0.02, borderColor: color }} />
      <T style={{ color, fontSize: size * 0.21, fontWeight: '500', lineHeight: size * 0.27 }}>{label}</T>
      {date ? <T style={[MONO, { color, fontSize: size * 0.11 }]}>{date}</T> : null}
    </View>
  );
}
