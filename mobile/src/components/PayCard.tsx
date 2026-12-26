/**
 * รูปที่ส่งเข้าไลน์: กลุ่มได้ QR อันเดียว ส่งรายคนได้ QR ที่ใส่ยอดของคนนั้น
 * หน้าตาเป็นของแอปเราเอง (หัวม่วง นังหนู ท้ายรูปบอกชื่อแอป) คนที่ได้รูปจะรู้ว่าหารมาจากไหน
 * วาดไว้นอกจอ แล้วถ่ายเป็นรูปด้วย react-native-view-shot
 */
import type { ReactNode, Ref } from 'react';
import { Image, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { QrCode } from 'lucide-react-native';
import { formatPromptPayId, isThaiQr, promptPayPayload, setQrAmount } from '@bill/shared';
import { C, fmt, ON_DARK, R, tintFor } from '../theme';
import { Avatar, T } from './ui';

export interface PayRow {
  name: string;
  amount: number;
  /** คนออกเงิน: อยู่ในรายชื่อด้วย แต่ไม่ต้องโอน */
  payer?: boolean;
}

const NUM = { fontVariant: ['tabular-nums' as const] };
const WIDTH = 380;
/**
 * แถวละกี่คนในรูปกลุ่ม นับเฉพาะคนที่ต้องจ่าย (เจ้าของแอปกำหนด 26 ธ.ค.): คนน้อยอ่านสบาย คนเยอะรูปไม่ยาว
 * แถวละ 1 คือแบบเต็ม (นังหนูตัวใหญ่ QR ใหญ่) ที่เหลือเป็นแบบกระชับ แถวละ 6 ชื่ออยู่บนยอดอยู่ล่าง
 */
type Columns = 1 | 2 | 3 | 6;
const columnsFor = (rows: PayRow[]): Columns => {
  const n = rows.filter((r) => !r.payer).length;
  return n <= 6 ? 1 : n <= 12 ? 2 : n <= 20 ? 3 : 6;
};
const CELL = { 1: '100%', 2: '49%', 3: '32.4%', 6: '15.8%' } as const;
const WIDE = 480;
const MASCOT = require('../../assets/mascot/main.png');
const APP_ICON = require('../../assets/icon.png');

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the native view handle view-shot captures
type ViewHandle = any;

/** กล่องของคนเดียว: ชื่อ, QR บนพื้นขาว (ให้สแกนติดง่าย), ยอด */
function PersonQr({ row, payload }: { row: PayRow; payload: string | null }) {
  return (
    <View style={{ width: 290, backgroundColor: tintFor(row.name), borderRadius: R.lg, padding: 12, gap: 10, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' }}>
        <Avatar name={row.name} size={28} on />
        <T style={{ fontWeight: '700', fontSize: 16, flex: 1 }} numberOfLines={1}>
          {row.name}
        </T>
      </View>
      {payload ? (
        <QrPlate>
          <QRCode value={payload} size={210} color={C.ink} backgroundColor={C.surface} />
        </QrPlate>
      ) : null}
      <T style={[{ fontSize: 28, fontWeight: '700' }, NUM]}>{fmt(row.amount)} ฿</T>
    </View>
  );
}

function QrPlate({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: C.surface, borderRadius: 16, padding: 10, borderWidth: 1, borderColor: C.line }}>{children}</View>;
}

function AmountRow({ row }: { row: PayRow }) {
  return (
    <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tintFor(row.name), borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 }}>
      <Avatar name={row.name} size={28} on />
      <T style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
        {row.name}
      </T>
      <T style={[{ fontSize: 22, fontWeight: '700' }, NUM]}>{fmt(row.amount)} ฿</T>
    </View>
  );
}

/** แถวชื่อในรูปกลุ่ม: บางกว่าแบบคนเดียว คนเยอะรูปจะได้ไม่ยาวเกิน */
function GroupRow({ row, columns }: { row: PayRow; columns: Columns }) {
  if (columns === 6) {
    const whole = fmt(row.amount).endsWith('.00');
    return (
      <View style={{ width: CELL[6], alignItems: 'center', backgroundColor: tintFor(row.name), borderRadius: 10, paddingHorizontal: 3, paddingVertical: 4 }}>
        <T style={{ fontSize: 13 }} numberOfLines={1}>
          {row.payer ? `★ ${row.name}` : row.name}
        </T>
        <T style={[{ fontSize: whole ? 16 : 14, lineHeight: 22, fontWeight: '500' }, NUM]} numberOfLines={1}>
          {whole ? fmt(row.amount).replace(/\.00$/, '') : fmt(row.amount)}
        </T>
      </View>
    );
  }
  if (columns > 1) {
    return (
      <View style={{ width: CELL[columns], flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: tintFor(row.name), borderRadius: 10, paddingHorizontal: columns === 3 ? 8 : 10, minHeight: 32 }}>
        <T style={{ fontSize: 14, fontWeight: '500', flex: 1 }} numberOfLines={1}>
          {row.payer ? `★ ${row.name}` : row.name}
        </T>
        <T style={[{ fontSize: 14, fontWeight: '500' }, NUM]}>{fmt(row.amount)}</T>
      </View>
    );
  }
  return (
    <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tintFor(row.name), borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
      <Avatar name={row.name} size={24} on />
      <T style={{ fontWeight: '500', flex: 1 }} numberOfLines={1}>
        {row.name}
      </T>
      {row.payer ? <T style={{ fontSize: 12 }}>คนออกเงิน</T> : null}
      <T style={[{ fontSize: 17, fontWeight: '500' }, NUM]}>{fmt(row.amount)} ฿</T>
    </View>
  );
}

function PayeeLine({ promptpay, payee }: { promptpay: string | null; payee: string | null }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      <QrCode size={16} color={C.accentInk} />
      <T style={{ fontSize: 13, color: C.muted }}>
        {promptpay ? `พร้อมเพย์${payee ? ` ${payee}` : ''} ${formatPromptPayId(promptpay)}` : `จ่ายให้${payee ? ` ${payee}` : 'คนออกเงิน'}`}
      </T>
    </View>
  );
}

function Caption({ children }: { children: string }) {
  return <T style={{ textAlign: 'center', color: C.muted, fontSize: 12 }}>{children}</T>;
}

/**
 * single: that person's picture (QR with their amount, or the bank QR plus their amount).
 * otherwise the whole group: everybody's amount and one QR without an amount, all in one picture, so it is sent once.
 * One QR only: a bank app reading a saved picture takes only one. No payment channel yet = amounts without a QR.
 */
export function PayCard({ shotRef, title, when, promptpay, qrImage, qrData, payee, rows, single, total, note, charges }: { shotRef: Ref<ViewHandle>; title: string; when: string; promptpay: string | null; qrImage?: string | null; qrData?: string | null; payee: string | null; rows: PayRow[]; single: boolean; total: number; note?: string; /** "รวมค่าบริการ 10% + VAT 7% แล้ว" */ charges?: string }) {
  // bank QR read from the picture: drawn again so it is sharp; a Thai QR can carry each person's amount
  const thai = !!qrData && isThaiQr(qrData);
  const bankFor = (amount: number | null) => (qrData ? (thai ? setQrAmount(qrData, amount) : qrData) : null);
  const personal = single ? rows[0] : null;
  const columns = columnsFor(rows);
  if (!personal && columns > 1) {
    // แถวสุดท้ายไม่เต็ม: เติมช่องว่าง ชื่อจะได้ไม่กระจายไปสุดขอบ
    const blanks = (columns - (rows.length % columns)) % columns;
    const hasQr = !!(qrData || qrImage || promptpay);
    return (
      <View ref={shotRef} collapsable={false} style={{ width: columns > 2 ? WIDE : WIDTH, backgroundColor: C.accentSoft, padding: 10 }}>
        <View style={{ backgroundColor: C.surface, borderRadius: R.lg, overflow: 'hidden' }}>
          <View style={{ backgroundColor: C.strong, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T style={{ color: C.onStrong, fontSize: 18, fontWeight: '700' }} numberOfLines={1}>
                {title}
              </T>
              <T style={{ color: ON_DARK.muted, fontSize: 12 }}>{[when, `${rows.length} คน`].filter(Boolean).join(' · ')}</T>
            </View>
            <T style={[{ color: C.onStrong, fontSize: 20, fontWeight: '600' }, NUM]}>{fmt(total)} ฿</T>
          </View>

          <View style={{ padding: 12, gap: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 5 }}>
              {rows.map((r, i) => (
                <GroupRow key={`${i}-${r.name}`} row={r} columns={columns} />
              ))}
              {Array.from({ length: blanks }, (_, i) => (
                <View key={`blank${i}`} style={{ width: CELL[columns] }} />
              ))}
            </View>
            {charges ? <Caption>{charges}</Caption> : null}
            {note ? <Caption>{note}</Caption> : null}

            {hasQr ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12 }}>
                {qrData || promptpay ? (
                  <QRCode value={(qrData ? (bankFor(null) ?? qrData) : promptPayPayload(promptpay!)) ?? ''} size={150} color={C.ink} backgroundColor={C.surface} />
                ) : (
                  // รูปจากแอปธนาคารทั้งใบ มีขอบกับตัวหนังสือของธนาคารติดมาด้วย ย่อมากกว่านี้จะสแกนยาก
                  <Image source={{ uri: qrImage! }} resizeMode="contain" style={{ width: 200, height: 200 }} />
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <T style={{ fontSize: 12, color: C.muted }}>โอนให้</T>
                  <T style={{ fontSize: 18, fontWeight: '500' }} numberOfLines={1}>{`★ ${payee ?? 'คนออกเงิน'}`}</T>
                  {!qrData && !qrImage && promptpay ? <T style={[{ fontSize: 14 }, NUM]}>{`พร้อมเพย์\n${formatPromptPayId(promptpay)}`}</T> : null}
                  <T style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>สแกนแล้วใส่ยอดของตัวเอง</T>
                </View>
              </View>
            ) : payee ? (
              <Caption>{`โอนให้ ★ ${payee}`}</Caption>
            ) : null}
          </View>

          <View style={{ backgroundColor: C.bg, paddingHorizontal: 12, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Image source={APP_ICON} style={{ width: 20, height: 20, borderRadius: 6 }} />
            <T style={{ color: C.muted, fontSize: 12 }}>หารบิลด้วยแอปขอทาน</T>
          </View>
        </View>
      </View>
    );
  }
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

        {/* QR: กลุ่มได้ QR อันเดียว (ยอดของทุกคนอยู่เหนือ QR) ส่งรายคนได้ QR ที่ใส่ยอดของคนนั้น */}
        <View style={{ padding: 16, gap: 12, alignItems: 'center' }}>
          {personal ? (
            qrData ? (
              <>
                <PersonQr row={personal} payload={bankFor(personal.amount)} />
                <Caption>{thai ? 'QR ใส่ยอดไว้แล้ว เปิดแอปธนาคาร สแกน กดจ่ายได้เลย' : `สแกนจ่าย${payee ? ` ให้ ${payee}` : ''} แล้วใส่ยอดนี้`}</Caption>
              </>
            ) : qrImage ? (
              <>
                <QrPlate>
                  <Image source={{ uri: qrImage }} resizeMode="contain" style={{ width: 240, height: 240 }} />
                </QrPlate>
                <AmountRow row={personal} />
                <Caption>{`สแกนจ่าย${payee ? ` ให้ ${payee}` : ''} แล้วใส่ยอดนี้`}</Caption>
              </>
            ) : promptpay ? (
              <>
                <PersonQr row={personal} payload={promptPayPayload(promptpay, personal.amount)} />
                <Caption>QR ใส่ยอดไว้แล้ว เปิดแอปธนาคาร สแกน กดจ่ายได้เลย</Caption>
              </>
            ) : (
              <AmountRow row={personal} />
            )
          ) : (
            <View style={{ alignSelf: 'stretch', gap: 6 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 }}>
                {rows.map((r, i) => (
                  <GroupRow key={`${i}-${r.name}`} row={r} columns={1} />
                ))}
              </View>
              {!qrData && !qrImage && !promptpay && payee ? <Caption>{`โอนให้ ${payee}`}</Caption> : null}
              {charges ? <Caption>{charges}</Caption> : null}
              {note ? <Caption>{note}</Caption> : null}
            </View>
          )}
          {!personal && (qrData || qrImage || promptpay) ? (
            <>
              <PayeeLine promptpay={qrData || qrImage ? null : promptpay} payee={payee} />
              <QrPlate>
                {qrData ? (
                  <QRCode value={bankFor(null) ?? qrData} size={220} color={C.ink} backgroundColor={C.surface} />
                ) : qrImage ? (
                  <Image source={{ uri: qrImage }} resizeMode="contain" style={{ width: 240, height: 240 }} />
                ) : (
                  <QRCode value={promptPayPayload(promptpay!) ?? ''} size={220} color={C.ink} backgroundColor={C.surface} />
                )}
              </QrPlate>
              <Caption>สแกนแล้วใส่ยอดของตัวเองตามรายชื่อด้านบน</Caption>
            </>
          ) : null}
        </View>

        {/* ท้ายรูป: บอกว่าหารด้วยแอปอะไร */}
        <View style={{ backgroundColor: C.bg, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={APP_ICON} style={{ width: 34, height: 34, borderRadius: 9 }} />
          <View style={{ flex: 1 }}>
            <T style={{ fontWeight: '700', fontSize: 14 }}>หารบิลด้วยแอปขอทาน</T>
            <T style={{ color: C.muted, fontSize: 12 }}>ถ่ายใบเสร็จ แล้วนังหนูหารให้</T>
          </View>
        </View>
      </View>
    </View>
  );
}
