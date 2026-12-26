/**
 * ลิงก์ชวนเข้าบิล (/j/<key>): เพื่อนเปิดในเบราว์เซอร์ ใส่ชื่อ แล้วเข้าบิลได้เลย ไม่ต้องรออนุมัติ
 *
 * key = รหัสเชิญ 6 ตัว + ลายเซ็นของเซิร์ฟเวอร์ 16 ตัว เดาไม่ได้ คนที่รู้แค่รหัส 6 ตัวจึงยังต้องรออนุมัติเหมือนเดิม
 * ลิงก์ผูกกับรหัส: เจ้าของเอาใครออกจากบิล รหัสถูกทิ้ง ลิงก์เก่าใช้ไม่ได้ทันที (คนที่ถูกเอาออกกลับเข้ามาเองไม่ได้)
 */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { ME_NAME, type Bill, type Person } from '@bill/shared';
import { signText } from './auth.ts';
import { billForCode, inviteCode } from './rooms.ts';

export const KEY_RE = /^[A-Z2-9]{6}[A-Za-z0-9_-]{16}$/;

const signature = (code: string, billId: string) => signText(`join-link:${code}:${billId}`).slice(0, 16);

export async function linkKey(billId: string): Promise<string> {
  const code = await inviteCode(billId);
  return code + signature(code, billId);
}

export async function billForKey(key: string): Promise<string | null> {
  if (!KEY_RE.test(key)) return null;
  const code = key.slice(0, 6);
  const billId = await billForCode(code);
  if (!billId) return null;
  return timingSafeEqual(Buffer.from(key.slice(6)), Buffer.from(signature(code, billId))) ? billId : null;
}

/** Names nobody has taken yet: a friend taps theirs instead of typing it. */
export const freeNames = (bill: Bill) => bill.people.filter((p) => !p.userId && p.name.trim() && p.name.trim() !== ME_NAME).map((p) => p.name.trim());

/**
 * Put this user in the bill under the name they typed. A name that is already on the bill and free becomes theirs,
 * otherwise they are added. Returns a Thai message when the name belongs to somebody else.
 */
export function admit(bill: Bill, userId: string, name: string): Bill | string {
  const members = bill.ownerId === userId ? bill.members : { ...(bill.members ?? {}), [userId]: 'editor' as const };
  const joined = { ...bill, members };
  // A closed bill is only looked at. Someone who is already a person here keeps that place.
  if (bill.closedAt || bill.people.some((p) => p.userId === userId)) return joined;
  const same = (p: Person) => p.name.trim().toLowerCase() === name.toLowerCase();
  const free = bill.people.find((p) => same(p) && !p.userId);
  if (free) return { ...joined, people: bill.people.map((p) => (p === free ? { ...p, userId } : p)) };
  if (bill.people.some(same)) return `มีคนชื่อ ${name} อยู่ในบิลแล้ว ใส่ชื่ออื่นนะ`;
  // In an equal split one more person changes everybody's amount: not after the amounts were sent or paid.
  if (bill.splitMode === 'equal' && (bill.sentAt || Object.keys(bill.paidAt ?? {}).length)) return joined;
  return { ...joined, people: [...bill.people, { id: `p-${randomUUID().slice(0, 13)}`, name, createdBy: userId, userId }] };
}

/** The page behind /j/<key>: a title and picture for the LINE preview, then straight on to the app. */
export function linkPage(key: string, base: string): string {
  const to = `/app/join?k=${key}`;
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<title>มาหารบิลกัน | ขอทาน</title>
<meta property="og:title" content="มาหารบิลกัน">
<meta property="og:description" content="แตะแล้วใส่ชื่อ เข้าบิลได้เลย ไม่ต้องลงแอป">
<meta property="og:image" content="${base}/app/share.png">
<meta http-equiv="refresh" content="0;url=${to}">
<script>location.replace(${JSON.stringify(to)})</script>
</head>
<body style="background:#F4F3F7"><a href="${to}">เข้าบิล</a></body>
</html>`;
}
