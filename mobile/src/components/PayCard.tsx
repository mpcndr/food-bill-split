/**
 * รูปที่ส่งเข้าไลน์: ยอดของแต่ละคน + QR พร้อมเพย์ที่ใส่ยอดไว้แล้ว เพื่อนสแกนจากแอปธนาคารได้เลย
 * วาดไว้นอกจอ แล้วถ่ายเป็นรูปด้วย react-native-view-shot
 */
import type { Ref } from 'react';
import { Image, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { formatPromptPayId, promptPayPayload } from '@bill/shared';
import { C, fmt } from '../theme';
import { T } from './ui';

export interface PayRow {
  name: string;
  amount: number;
}

const RECEIPT_FONT = { fontVariant: ['tabular-nums' as const] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the native view handle view-shot captures
type ViewHandle = any;

/**
 * promptpay: QR made per person with their amount in it.
 * qrImage: the payee's own QR saved from their bank app (no amount): one big QR, amounts listed.
 */
export function PayCard({ shotRef, title, when, promptpay, qrImage, payee, rows, total }: { shotRef: Ref<ViewHandle>; title: string; when: string; promptpay: string | null; qrImage?: string | null; payee: string | null; rows: PayRow[]; total: number }) {
    return (
      <View ref={shotRef} collapsable={false} style={{ width: 380, backgroundColor: C.surface, padding: 22, gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <T style={{ fontSize: 13, letterSpacing: 4, fontWeight: '700' }}>ขอทาน</T>
          <T style={{ fontSize: 20, fontWeight: '700', textAlign: 'center' }}>{title}</T>
          {when ? <T style={{ color: C.muted, fontSize: 13 }}>{when}</T> : null}
          <T style={[{ fontSize: 13 }, RECEIPT_FONT]}>ทั้งบิล {fmt(total)} ฿</T>
        </View>
        <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.border }} />
        {qrImage ? (
          <>
            <T style={{ textAlign: 'center', fontSize: 13 }}>สแกนจ่าย{payee ? ` ให้ ${payee}` : ''} แล้วใส่ยอดของตัวเอง</T>
            <Image source={{ uri: qrImage }} resizeMode="contain" style={{ width: '100%', height: 300, borderRadius: 12 }} />
            <View style={{ gap: 6 }}>
              {rows.map((r) => (
                <View key={r.name} style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: C.bg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <T style={{ fontWeight: '600' }}>{r.name}</T>
                  <T style={[{ fontSize: 17, fontWeight: '700' }, RECEIPT_FONT]}>{fmt(r.amount)} ฿</T>
                </View>
              ))}
            </View>
          </>
        ) : promptpay ? (
          <>
            <T style={{ textAlign: 'center', fontSize: 13 }}>
              สแกนจ่ายพร้อมเพย์{payee ? ` ให้ ${payee}` : ''} {formatPromptPayId(promptpay)}
            </T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: rows.length === 1 ? 'center' : 'space-between', rowGap: 14 }}>
              {rows.map((r) => {
                const payload = promptPayPayload(promptpay, r.amount);
                const big = rows.length === 1;
                return (
                  <View key={r.name} style={{ width: big ? 260 : 160, alignItems: 'center', gap: 6, backgroundColor: C.bg, borderRadius: 16, padding: 10 }}>
                    <T style={{ fontWeight: '600' }} numberOfLines={1}>
                      {r.name}
                    </T>
                    {payload ? <QRCode value={payload} size={big ? 220 : 128} color={C.ink} backgroundColor={C.bg} /> : null}
                    <T style={[{ fontSize: big ? 24 : 18, fontWeight: '700' }, RECEIPT_FONT]}>{fmt(r.amount)} ฿</T>
                  </View>
                );
              })}
            </View>
            <T style={{ textAlign: 'center', color: C.muted, fontSize: 11 }}>QR ใส่ยอดไว้แล้ว เปิดแอปธนาคาร สแกน กดจ่ายได้เลย</T>
          </>
        ) : null}
      </View>
    );
}
