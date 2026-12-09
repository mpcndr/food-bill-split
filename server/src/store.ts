import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Bill } from '@bill/shared';

/** Tiny JSON-file store for saved bills. Swap for a database when needed. */
const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'bills.json');

let cache: Record<string, Bill> | null = null;
let writing: Promise<void> = Promise.resolve();

async function load(): Promise<Record<string, Bill>> {
  if (cache) return cache;
  try {
    cache = JSON.parse(await fs.readFile(FILE, 'utf8')) as Record<string, Bill>;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    cache = {};
  }
  return cache;
}

function persist(data: Record<string, Bill>): Promise<void> {
  writing = writing.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, FILE);
  });
  return writing;
}

/** Bills this user can see (owner or member). Legacy bills without an owner are listed for everyone until adopted. */
export async function listBills(userId: string) {
  const data = await load();
  return Object.values(data)
    .filter((b) => !b.ownerId || b.ownerId === userId || b.members?.[userId] === 'editor')
    .map((b) => ({
      id: b.id,
      title: b.title,
      restaurant: b.restaurant,
      date: b.date,
      people: b.people.length,
      items: b.items.length,
      updatedAt: b.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getBill(id: string): Promise<Bill | null> {
  return (await load())[id] ?? null;
}

export async function saveBill(bill: Bill): Promise<Bill> {
  const data = await load();
  const saved = { ...bill, updatedAt: new Date().toISOString() };
  data[bill.id] = saved;
  await persist(data);
  return saved;
}

export async function deleteBill(id: string): Promise<boolean> {
  const data = await load();
  if (!data[id]) return false;
  delete data[id];
  await persist(data);
  return true;
}

/**
 * After sign-in: everything the device user owned or joined now belongs to the account.
 * The account keeps the stronger role when both were in the same bill.
 */
export async function mergeUser(from: string, to: string): Promise<number> {
  const data = await load();
  let moved = 0;
  for (const bill of Object.values(data)) {
    let changed = false;
    if (bill.ownerId === from) {
      bill.ownerId = to;
      changed = true;
    }
    const members = bill.members;
    if (members && from in members) {
      const role = members[from];
      delete members[from];
      if (bill.ownerId !== to && !(to in members && members[to] === 'editor')) members[to] = role;
      changed = true;
    }
    if (bill.ownerId === to && members && to in members) delete members[to];
    for (const list of [bill.people, bill.receipts, bill.items, bill.charges] as { createdBy?: string; userId?: string }[][]) {
      for (const o of list ?? []) {
        if (o.createdBy === from) (o.createdBy = to), (changed = true);
        if (o.userId === from) (o.userId = to), (changed = true);
      }
    }
    if (changed) moved++;
  }
  if (moved) await persist(data);
  return moved;
}
