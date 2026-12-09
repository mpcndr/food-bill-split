/**
 * ชื่อของผู้ใช้ และรหัสเชิญเข้าบิล
 *
 * แต่ละเครื่องได้ session แบบไม่ระบุตัวตน (auth.ts) จะเข้าระบบด้วย LINE / Google / Apple หรือไม่ก็ได้ (accounts.ts)
 * แล้วตั้งชื่อเล่นให้ตัวเอง เจ้าของบิลจะได้เห็นว่าใครขอเข้าบิล
 * รหัสเชิญ 6 ตัว ใช้แทน id ยาว ๆ ของบิล คนที่ใส่รหัสได้แค่ "ขอเข้า" ต้องรอเจ้าของอนุมัติก่อนถึงจะเห็นบิล
 */
import { promises as fs } from 'node:fs';
import { randomInt } from 'node:crypto';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'rooms.json');

interface Rooms {
  names: Record<string, string>;
  /** code -> bill id */
  invites: Record<string, string>;
}

let cache: Rooms | null = null;
let writing: Promise<void> = Promise.resolve();

async function load(): Promise<Rooms> {
  if (cache) return cache;
  try {
    cache = { names: {}, invites: {}, ...(JSON.parse(await fs.readFile(FILE, 'utf8')) as Partial<Rooms>) };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    cache = { names: {}, invites: {} };
  }
  return cache;
}

function persist(data: Rooms): Promise<void> {
  writing = writing.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, FILE);
  });
  return writing;
}

export const NAME_MAX = 40;

/** Trimmed, single-line, 1..40 characters, or null when not usable. */
export function cleanName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.replace(/\s+/g, ' ').trim();
  return s.length >= 1 && s.length <= NAME_MAX ? s : null;
}

export async function getName(userId: string): Promise<string | null> {
  return (await load()).names[userId] ?? null;
}

export async function setName(userId: string, name: string): Promise<void> {
  const data = await load();
  data.names[userId] = name;
  await persist(data);
}

/** After sign-in: the account takes the device's nickname if it has none. */
export async function mergeName(from: string, to: string): Promise<void> {
  const data = await load();
  if (!data.names[to] && data.names[from]) data.names[to] = data.names[from];
  delete data.names[from];
  await persist(data);
}

export async function namesOf(userIds: string[]): Promise<Record<string, string | null>> {
  const data = await load();
  return Object.fromEntries(userIds.map((id) => [id, data.names[id] ?? null]));
}

// No 0/O, 1/I/L: easy to read out loud and type.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

/** One code per bill; asking again gives the same code. */
export async function inviteCode(billId: string): Promise<string> {
  const data = await load();
  const existing = Object.entries(data.invites).find(([, id]) => id === billId)?.[0];
  if (existing) return existing;
  let code = '';
  do code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  while (data.invites[code]);
  data.invites[code] = billId;
  await persist(data);
  return code;
}

export async function billForCode(code: string): Promise<string | null> {
  const c = code.trim().toUpperCase();
  if (!CODE_RE.test(c)) return null;
  return (await load()).invites[c] ?? null;
}

export async function forgetBill(billId: string): Promise<void> {
  const data = await load();
  const codes = Object.entries(data.invites).filter(([, id]) => id === billId).map(([c]) => c);
  if (!codes.length) return;
  for (const c of codes) delete data.invites[c];
  await persist(data);
}
