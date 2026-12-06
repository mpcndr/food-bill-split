/**
 * รูปที่ส่งเข้าไลน์: ยอดของแต่ละคน + QR พร้อมเพย์ที่ใส่ยอดไว้แล้ว เพื่อนสแกนจากแอปธนาคารได้เลย
 * วาดไว้นอกจอ แล้วถ่ายเป็นรูปด้วย react-native-view-shot
 */
import type { Ref } from 'react';
import { View } from 'react-native';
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

export function PayCard({ shotRef, title, when, promptpay, payee, rows, total }: { shotRef: Ref<ViewHandle>; title: string; when: string; promptpay: string; payee: string | null; rows: PayRow[]; total: number }) {
    return (
      <View ref={shotRef} collapsable={false} style={{ width: 380, backgroundColor: C.surface, padding: 22, gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <T style={{ fontSize: 13, letterSpacing: 4, fontWeight: '700' }}>ขอทาน</T>
          <T style={{ fontSize: 20, fontWeight: '700', textAlign: 'center' }}>{title}</T>
          {when ? <T style={{ color: C.muted, fontSize: 13 }}>{when}</T> : null}
          <T style={[{ fontSize: 13 }, RECEIPT_FONT]}>ทั้งบิล {fmt(total)} ฿</T>
        </View>
        <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.border }} />
        <T style={{ textAlign: 'center', fontSize: 13 }}>
          สแกนจ่ายพร้อมเพย์{payee ? ` ให้ ${payee}` : ''} {formatPromptPayId(promptpay)}
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
          {rows.map((r) => {
            const payload = promptPayPayload(promptpay, r.amount);
            return (
              <View key={r.name} style={{ width: 160, alignItems: 'center', gap: 6, backgroundColor: C.bg, borderRadius: 16, padding: 10 }}>
                <T style={{ fontWeight: '600' }} numberOfLines={1}>
                  {r.name}
                </T>
                {payload ? <QRCode value={payload} size={128} color={C.ink} backgroundColor={C.bg} /> : null}
                <T style={[{ fontSize: 18, fontWeight: '700' }, RECEIPT_FONT]}>{fmt(r.amount)} ฿</T>
              </View>
            );
          })}
        </View>
        <T style={{ textAlign: 'center', color: C.muted, fontSize: 11 }}>QR ใส่ยอดของแต่ละคนไว้แล้ว เปิดแอปธนาคาร สแกน กดจ่ายได้เลย</T>
      </View>
    );
}
