/**
 * ช่องทางรับเงินของแต่ละคน (kt_pay_channels): พร้อมเพย์ หรือข้อความใน QR จากแอปธนาคาร
 * คนที่มีเท่านั้นที่เป็นคนออกเงินในบิลได้ คนในบิลเดียวกันเห็นของกันและกันผ่าน /api/bills/:id/members
 * รูป QR ที่อ่านไม่ออกเก็บอยู่ในมือถือเจ้าของอย่างเดียว ส่งขึ้นมาไม่ได้ จึงไม่นับเป็นช่องทางที่เพื่อนใช้ได้
 */
import { normalizePromptPayId } from '@bill/shared';
import { db, tx } from './db.ts';

export interface PayChannel {
  via: 'promptpay' | 'qr';
  promptpay: string | null;
  qrData: string | null;
}

/** Check what the app sent. null body = remove. Returns the clean channel, null to remove, or a Thai message. */
export function parsePayChannel(body: unknown): PayChannel | null | string {
  if (body === null) return null;
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.via !== 'promptpay' && b.via !== 'qr') return 'via ต้องเป็น promptpay หรือ qr';
  const promptpay = typeof b.promptpay === 'string' && b.promptpay.trim() ? normalizePromptPayId(b.promptpay) : null;
  if (typeof b.promptpay === 'string' && b.promptpay.trim() && !promptpay) return 'พร้อมเพย์ต้องเป็นเบอร์ 10 หลัก หรือเลขบัตร 13 หลัก';
  const qrData = typeof b.qrData === 'string' && b.qrData.trim() ? b.qrData.trim() : null;
  if (qrData && qrData.length > 1024) return 'QR ยาวเกินไป';
  if (b.via === 'promptpay' && !promptpay) return 'ใส่พร้อมเพย์ด้วย';
  if (b.via === 'qr' && !qrData) return 'ใส่ QR ด้วย';
  return { via: b.via, promptpay, qrData };
}

export async function setPayChannel(userId: string, ch: PayChannel | null): Promise<void> {
  if (!ch) {
    await db().query('DELETE FROM kt_pay_channels WHERE user_id = $1', [userId]);
    return;
  }
  await db().query(
    `INSERT INTO kt_pay_channels (user_id, via, promptpay, qr_data) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE SET via = EXCLUDED.via, promptpay = EXCLUDED.promptpay, qr_data = EXCLUDED.qr_data, updated_at = now()`,
    [userId, ch.via, ch.promptpay, ch.qrData],
  );
}

export async function payChannelsOf(userIds: string[]): Promise<Record<string, PayChannel>> {
  if (!userIds.length) return {};
  const { rows } = await db().query<{ user_id: string; via: 'promptpay' | 'qr'; promptpay: string | null; qr_data: string | null }>(
    'SELECT user_id, via, promptpay, qr_data FROM kt_pay_channels WHERE user_id = ANY($1)',
    [userIds],
  );
  return Object.fromEntries(rows.map((r) => [r.user_id, { via: r.via, promptpay: r.promptpay, qrData: r.qr_data }]));
}

/** After sign-in: the account takes the device's channel if it has none. */
export async function mergePayChannel(from: string, to: string): Promise<void> {
  await tx(async (c) => {
    const { rows } = await c.query('DELETE FROM kt_pay_channels WHERE user_id = $1 RETURNING via, promptpay, qr_data', [from]);
    const r = rows[0] as { via: string; promptpay: string | null; qr_data: string | null } | undefined;
    if (r) await c.query('INSERT INTO kt_pay_channels (user_id, via, promptpay, qr_data) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO NOTHING', [to, r.via, r.promptpay, r.qr_data]);
  });
}
