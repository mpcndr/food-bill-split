/**
 * รูปที่ส่งเข้าไลน์: ยอดของแต่ละคน + QR พร้อมเพย์ที่ใส่ยอดไว้แล้ว เพื่อนสแกนจากแอปธนาคารได้เลย
 * หน้าตาเป็นของแอปเราเอง (หัวม่วง น้องมอมๆ ท้ายรูปบอกชื่อแอป) คนที่ได้รูปจะรู้ว่าหารมาจากไหน
 * วาดไว้นอกจอ แล้วถ่ายเป็นรูปด้วย react-native-view-shot
 */
import type { Ref } from 'react';
import { Image, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { QrCode } from 'lucide-react-native';
import { formatPromptPayId, promptPayPayload } from '@bill/shared';
import { C, fmt, ON_DARK, R, tintFor } from '../theme';
import { Avatar, T } from './ui';

export interface PayRow {
  name: string;
  amount: number;
}

const NUM = { fontVariant: ['tabular-nums' as const] };
const WIDTH = 380;
const MASCOT = require('../../assets/mascot/main.png');
const APP_ICON = require('../../assets/icon.png');

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the native view handle view-shot captures
type ViewHandle = any;

/** กล่องของแต่ละคน: ชื่อ, QR บนพื้นขาว (ให้สแกนติดง่าย), ยอด */
function PersonQr({ row, payload, big }: { row: PayRow; payload: string | null; big: boolean }) {
  const qr = big ? 210 : 120;
  return (
    <View style={{ width: big ? 280 : 157, backgroundColor: tintFor(row.name), borderRadius: R.lg, padding: 10, gap: 8, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'stretch' }}>
        <Avatar name={row.name} size={26} on />
        <T style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
          {row.name}
        </T>
      </View>
      {payload ? (
        <View style={{ backgroundColor: C.surface, borderRadius: 14, padding: 8 }}>
          <QRCode value={payload} size={qr} color={C.ink} backgroundColor={C.surface} />
        </View>
      ) : null}
      <T style={[{ fontSize: big ? 26 : 19, fontWeight: '700' }, NUM]}>{fmt(row.amount)} ฿</T>
    </View>
  );
}

/**
 * promptpay: QR made per person with their amount in it.
 * qrImage: the payee's own QR saved from their bank app (no amount): one big QR, amounts listed.
 */
export function PayCard({ shotRef, title, when, promptpay, qrImage, payee, rows, total }: { shotRef: Ref<ViewHandle>; title: string; when: string; promptpay: string | null; qrImage?: string | null; payee: string | null; rows: PayRow[]; total: number }) {
  const big = rows.length === 1;
  return (
    <View ref={shotRef} collapsable={false} style={{ width: WIDTH, backgroundColor: C.accentSoft, padding: 12 }}>
      <View style={{ backgroundColor: C.surface, borderRadius: R.xl, overflow: 'hidden' }}>
        {/* หัวรูป */}
        <View style={{ backgroundColor: C.strong, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={{ color: ON_DARK.muted, fontSize: 12, fontWeight: '700', letterSpacing: 3 }}>ขอทาน</T>
            <T style={{ color: C.onStrong, fontSize: 21, fontWeight: '700' }} numberOfLines={2}>
              {title}
            </T>
            {when ? <T style={{ color: ON_DARK.muted, fontSize: 12 }}>{when}</T> : null}
            <View style={{ alignSelf: 'flex-start', marginTop: 6, backgroundColor: ON_DARK.line, borderRadius: R.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
              <T style={[{ color: C.onStrong, fontSize: 13, fontWeight: '600' }, NUM]}>ทั้งบิล {fmt(total)} ฿</T>
            </View>
          </View>
          <Image source={MASCOT} resizeMode="contain" style={{ width: 104, height: 90, marginBottom: -14 }} />
        </View>

        {/* QR */}
        <View style={{ padding: 16, gap: 12 }}>
          {qrImage ? (
            <>
              <T style={{ textAlign: 'center', fontSize: 13, color: C.muted }}>สแกนจ่าย{payee ? ` ให้ ${payee}` : ''} แล้วใส่ยอดของตัวเอง</T>
              <View style={{ backgroundColor: C.bg, borderRadius: R.lg, padding: 10 }}>
                <Image source={{ uri: qrImage }} resizeMode="contain" style={{ width: '100%', height: 290, borderRadius: 12 }} />
              </View>
              <View style={{ gap: 6 }}>
                {rows.map((r) => (
                  <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tintFor(r.name), borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 }}>
                    <Avatar name={r.name} size={26} on />
                    <T style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
                      {r.name}
                    </T>
                    <T style={[{ fontSize: 17, fontWeight: '700' }, NUM]}>{fmt(r.amount)} ฿</T>
                  </View>
                ))}
              </View>
            </>
          ) : promptpay ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <QrCode size={16} color={C.accentInk} />
                <T style={{ fontSize: 13, color: C.muted }}>
                  พร้อมเพย์{payee ? ` ${payee}` : ''} {formatPromptPayId(promptpay)}
                </T>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: big ? 'center' : 'space-between', rowGap: 12 }}>
                {rows.map((r) => (
                  <PersonQr key={r.name} row={r} payload={promptPayPayload(promptpay, r.amount)} big={big} />
                ))}
              </View>
              <T style={{ textAlign: 'center', color: C.muted, fontSize: 12 }}>QR ใส่ยอดไว้แล้ว เปิดแอปธนาคาร สแกน กดจ่ายได้เลย</T>
            </>
          ) : null}
        </View>

        {/* ท้ายรูป: บอกว่าหารด้วยแอปอะไร */}
        <View style={{ backgroundColor: C.bg, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={APP_ICON} style={{ width: 34, height: 34, borderRadius: 9 }} />
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700', fontSize: 14 }}>หารบิลด้วยแอปขอทาน</T>
            <T style={{ color: C.muted, fontSize: 12 }}>ถ่ายใบเสร็จ แล้วน้องมอมๆ หารให้</T>
          </View>
        </View>
      </View>
    </View>
  );
}
