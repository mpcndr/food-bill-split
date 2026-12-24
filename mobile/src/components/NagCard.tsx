/**
 * รูปทวงเงินที่ส่งหาคนที่ยังไม่โอน คนเดียว ไม่ส่งในกลุ่ม (V6NagCard ใน canvas)
 * หน้าตาเหมือนรูปส่งรายคนเดิม (หัวม่วง นังหนู QR ใหญ่ ยอดใต้ QR) แต่เป็นกระดาษใบเสร็จขอบฉีก
 * นังหนูเปลี่ยนท่าตามวันที่ค้าง: 1-2 วัน ตาแป๋ว, 3-6 วัน ชี้มา, 7 วันขึ้นไป ร้องไห้
 * วาดไว้นอกจอ แล้วถ่ายเป็นรูปด้วย react-native-view-shot
 */
import type { Ref } from 'react';
import { Image, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { formatPromptPayId, isThaiQr, promptPayPayload, setQrAmount } from '@bill/shared';
import { mascotSource } from './Companion';
import { TornEdge, Dashed } from './Receipt';
import { T } from './ui';
import { MONO } from '../fonts';
import { C, fmt, ON_DARK, R } from '../theme';
import { nagNudge, type OwedRow } from '../collect';

const WIDTH = 380;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the native view handle view-shot captures
type ViewHandle = any;

export function NagCard({
  shotRef,
  row,
  where,
  promptpay,
  qrImage,
  qrData,
  payee,
  cute = true,
}: {
  shotRef: Ref<ViewHandle>;
  row: OwedRow;
  /** ร้าน, วันที่ ของบิล */
  where: string;
  promptpay: string | null;
  qrImage?: string | null;
  qrData?: string | null;
  payee: string | null;
  /** สวิตช์ "นังหนูช่วยทวง": ปิด = ไม่มีนังหนูและคำของนังหนูในรูป */
  cute?: boolean;
}) {
  const mood = row.days >= 7 ? 'cry' : row.days >= 3 ? 'beg' : 'shy';
  const thai = !!qrData && isThaiQr(qrData);
  // QR ที่ใส่ยอดของคนนี้ไว้แล้ว: QR ธนาคารแบบไทยใส่ยอดได้, พร้อมเพย์สร้างใหม่พร้อมยอด
  const payload = qrData ? (thai ? setQrAmount(qrData, row.amount) : qrData) : promptpay ? promptPayPayload(promptpay, row.amount) : null;
  const withAmount = thai || (!qrData && !!promptpay);
  const payLine = promptpay
    ? `พร้อมเพย์${payee ? ` ${payee}` : ''} ${formatPromptPayId(promptpay)} ${withAmount ? 'สแกนจ่ายได้เลย' : 'สแกนแล้วใส่ยอดนี้'}`
    : `สแกนจ่าย${payee ? ` ให้ ${payee}` : ''} ${withAmount ? 'ได้เลย' : 'แล้วใส่ยอดนี้'}`;

  return (
    <View ref={shotRef} collapsable={false} style={{ width: WIDTH, backgroundColor: C.accentSoft, padding: 20 }}>
      {/* หัวม่วง ขอบล่างฉีก */}
      <View style={{ backgroundColor: C.strong, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14, minHeight: 128 }}>
        <View style={{ paddingRight: cute ? 110 : 0 }}>
          <T style={{ color: ON_DARK.muted, fontSize: 12, letterSpacing: 6 }}>ขอทาน</T>
          <T style={{ color: C.onStrong, fontSize: 22, fontWeight: '500' }} numberOfLines={2}>
            {row.billTitle}
          </T>
          {where ? <T style={{ color: ON_DARK.muted, fontSize: 13, fontWeight: '300' }}>{where}</T> : null}
          <View style={{ alignSelf: 'flex-start', marginTop: 8, backgroundColor: ON_DARK.line, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 2 }}>
            <T style={{ color: C.onStrong, fontSize: 13, fontWeight: '500' }}>{row.days ? `ค้าง ${row.days} วัน` : 'ส่งยอดวันนี้'}</T>
          </View>
        </View>
        {cute ? <Image source={mascotSource(mood)} resizeMode="contain" style={{ position: 'absolute', right: 10, bottom: -4, width: 112, height: 100 }} /> : null}
      </View>
      <View style={{ backgroundColor: C.surface }}>
        <TornEdge color={C.strong} />
      </View>

      {/* กระดาษ: กล่องของคนนั้น QR + ยอด */}
      <View style={{ backgroundColor: C.surface, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14 }}>
        <View style={{ backgroundColor: '#F3EEFF', borderRadius: 20, padding: 14, paddingTop: 12, alignItems: 'center', gap: 10 }}>
          <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ color: C.onStrong, fontSize: 13, fontWeight: '500' }}>{row.name.slice(0, 1)}</T>
            </View>
            <T style={{ flex: 1, fontSize: 16, fontWeight: '500' }} numberOfLines={1}>
              {row.name}
            </T>
            <View style={{ borderWidth: 2, borderColor: C.accentInk, borderRadius: 8, paddingHorizontal: 8, transform: [{ rotate: '-6deg' }] }}>
              <T style={{ color: C.accentInk, fontSize: 12, fontWeight: '500' }}>รอโอน</T>
            </View>
          </View>
          {payload ? (
            <View style={{ backgroundColor: C.surface, borderRadius: 14, padding: 8 }}>
              <QRCode value={payload} size={168} color={C.ink} backgroundColor={C.surface} />
            </View>
          ) : qrImage ? (
            <View style={{ backgroundColor: C.surface, borderRadius: 14, padding: 8 }}>
              <Image source={{ uri: qrImage }} resizeMode="contain" style={{ width: 200, height: 200 }} />
            </View>
          ) : null}
          <T style={[MONO, { fontSize: 28, fontWeight: '500' }]}>{fmt(row.amount)} ฿</T>
        </View>
        <Dashed style={{ marginTop: 12, marginBottom: 10 }} />
        {cute ? <T style={{ fontSize: 14, fontWeight: '500' }}>{nagNudge(row.days)}</T> : null}
        <T style={{ fontSize: 12, fontWeight: '300', color: C.muted }}>{payLine}</T>
      </View>
      <TornEdge color={C.surface} />
      <T style={{ textAlign: 'center', fontSize: 12, fontWeight: '300', color: C.accentInk, marginTop: 10 }}>หารบิลด้วยแอปขอทาน</T>
    </View>
  );
}
