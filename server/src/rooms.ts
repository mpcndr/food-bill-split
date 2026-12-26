/**
 * ชื่อของผู้ใช้ และรหัสเชิญเข้าบิล
 *
 * แต่ละเครื่องได้ session แบบไม่ระบุตัวตน (auth.ts) จะเข้าระบบด้วย LINE / Google / Apple หรือไม่ก็ได้ (accounts.ts)
 * แล้วตั้งชื่อเล่นให้ตัวเอง เจ้าของบิลจะได้เห็นว่าใครขอเข้าบิล
 * รหัสเชิญ 6 ตัว ใช้แทน id ยาว ๆ ของบิล คนที่ใส่รหัสได้แค่ "ขอเข้า" ต้องรอเจ้าของอนุมัติก่อนถึงจะเห็นบิล
 */
import { randomInt } from 'node:crypto';
import { db, tx } from './db.ts';

// Postgres tables user_names (user id -> nickname) and invites (code -> bill id, one code per bill).

export const NAME_MAX = 40;

/** Trimmed, single-line, 1..40 characters, or null when not usable. */
export function cleanName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.replace(/\s+/g, ' ').trim();
  return s.length >= 1 && s.length <= NAME_MAX ? s : null;
}

export async function getName(userId: string): Promise<string | null> {
  const { rows } = await db().query<{ name: string }>('SELECT name FROM kt_user_names WHERE user_id = $1', [userId]);
  return rows[0]?.name ?? null;
}

export async function setName(userId: string, name: string): Promise<void> {
  await db().query(
    `INSERT INTO kt_user_names (user_id, name) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, updated_at = now()`,
    [userId, name],
  );
}

/** After sign-in: the account takes the device's nickname if it has none. */
export async function mergeName(from: string, to: string): Promise<void> {
  await tx(async (c) => {
    const { rows } = await c.query<{ name: string }>('DELETE FROM kt_user_names WHERE user_id = $1 RETURNING name', [from]);
    const name = rows[0]?.name;
    if (name) await c.query('INSERT INTO kt_user_names (user_id, name) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING', [to, name]);
  });
}

export async function namesOf(userIds: string[]): Promise<Record<string, string | null>> {
  const { rows } = await db().query<{ user_id: string; name: string }>('SELECT user_id, name FROM kt_user_names WHERE user_id = ANY($1)', [userIds]);
  const found = new Map(rows.map((r) => [r.user_id, r.name]));
  return Object.fromEntries(userIds.map((id) => [id, found.get(id) ?? null]));
}

// No 0/O, 1/I/L: easy to read out loud and type.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

/** One code per bill; asking again gives the same code. */
export async function inviteCode(billId: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    // A new code goes in only if the bill has none and the code is free; either way, read back the bill's code.
    await db().query('INSERT INTO kt_invites (code, bill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [code, billId]);
    const { rows } = await db().query<{ code: string }>('SELECT code FROM kt_invites WHERE bill_id = $1', [billId]);
    if (rows[0]) return rows[0].code;
  }
  throw new Error('สร้างรหัสเชิญไม่สำเร็จ ลองใหม่อีกครั้ง');
}

export async function billForCode(code: string): Promise<string | null> {
  const c = code.trim().toUpperCase();
  if (!CODE_RE.test(c)) return null;
  const { rows } = await db().query<{ bill_id: string }>('SELECT bill_id FROM kt_invites WHERE code = $1', [c]);
  return rows[0]?.bill_id ?? null;
}

/** The bill's code, and every link made with it, stops working. The next invite makes a new one. */
export async function forgetBill(billId: string): Promise<void> {
  await db().query('DELETE FROM kt_invites WHERE bill_id = $1', [billId]);
}
