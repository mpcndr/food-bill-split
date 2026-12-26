import type { Bill } from '@bill/shared';
import { db, tx } from './db.ts';

/** Saved bills, in Postgres (table bills). The whole bill is kept as one JSON document; owner_id is copied out for lookups. */

/** Bills this user can see (owner or member). Legacy bills without an owner are listed for everyone until adopted. */
export async function listBills(userId: string) {
  const { rows } = await db().query<{ data: Bill }>(
    `SELECT data FROM kt_bills
      WHERE owner_id IS NULL OR owner_id = $1 OR data -> 'members' ->> $1 = 'editor'
      ORDER BY updated_at DESC`,
    [userId],
  );
  return rows.map(({ data: b }) => ({
    id: b.id,
    title: b.title,
    restaurant: b.restaurant,
    date: b.date,
    people: b.people.length,
    items: b.items.length,
    updatedAt: b.updatedAt,
  }));
}

export async function getBill(id: string): Promise<Bill | null> {
  const { rows } = await db().query<{ data: Bill }>('SELECT data FROM kt_bills WHERE id = $1', [id]);
  return rows[0]?.data ?? null;
}

export async function saveBill(bill: Bill): Promise<Bill> {
  const saved = { ...bill, updatedAt: new Date().toISOString() };
  await db().query(
    `INSERT INTO kt_bills (id, owner_id, data, updated_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET owner_id = EXCLUDED.owner_id, data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
    [saved.id, saved.ownerId ?? null, saved, saved.updatedAt],
  );
  return saved;
}

/**
 * Change a stored bill while nobody else can: several friends open the same link at once, and phones send whole bills.
 * fn gets the bill as it is now and returns what to save, or null to leave it.
 */
export async function changeBill(id: string, fn: (now: Bill) => Bill | null): Promise<Bill | null> {
  return tx(async (c) => {
    const { rows } = await c.query<{ data: Bill }>('SELECT data FROM kt_bills WHERE id = $1 FOR UPDATE', [id]);
    const next = rows[0] && fn(rows[0].data);
    if (!next) return null;
    const saved = { ...next, updatedAt: new Date().toISOString() };
    await c.query('UPDATE kt_bills SET owner_id = $2, data = $3, updated_at = $4 WHERE id = $1', [id, saved.ownerId ?? null, saved, saved.updatedAt]);
    return saved;
  });
}

export async function deleteBill(id: string): Promise<boolean> {
  return tx(async (c) => {
    const { rowCount } = await c.query('DELETE FROM kt_bills WHERE id = $1', [id]);
    if (rowCount) await c.query('INSERT INTO kt_deleted_bills (id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
    return Boolean(rowCount);
  });
}

/**
 * Start over: remove every bill with its invite code and rating. The ids are remembered as deleted, so phones that
 * still have a copy drop it instead of sending it back. Users, names, sign-ins and the OCR memory stay.
 */
export async function clearBills(): Promise<{ bills: number; feedback: number }> {
  return tx(async (c) => {
    // no bill can be saved between remembering the ids and deleting
    await c.query('LOCK TABLE kt_bills IN EXCLUSIVE MODE');
    await c.query('INSERT INTO kt_deleted_bills (id) SELECT id FROM kt_bills ON CONFLICT DO NOTHING');
    const feedback = (await c.query('DELETE FROM kt_feedback')).rowCount ?? 0;
    await c.query('DELETE FROM kt_invites');
    const bills = (await c.query('DELETE FROM kt_bills')).rowCount ?? 0;
    return { bills, feedback };
  });
}

/** Was there a bill with this id that got deleted? Phones that still have a copy must not create it again. */
export async function wasDeleted(id: string): Promise<boolean> {
  const { rowCount } = await db().query('SELECT 1 FROM kt_deleted_bills WHERE id = $1', [id]);
  return Boolean(rowCount);
}

/**
 * After sign-in: everything the device user owned or joined now belongs to the account.
 * The account keeps the stronger role when both were in the same bill. All bills move together, or none do.
 */
export async function mergeUser(from: string, to: string): Promise<number> {
  return tx(async (c) => {
    // Any bill that mentions the device user anywhere (owner, member, createdBy, userId).
    const { rows } = await c.query<{ data: Bill }>('SELECT data FROM kt_bills WHERE strpos(data::text, $1) > 0 FOR UPDATE', [JSON.stringify(from)]);
    let moved = 0;
    for (const { data: bill } of rows) {
      if (!moveUser(bill, from, to)) continue;
      moved++;
      await c.query('UPDATE kt_bills SET owner_id = $2, data = $3 WHERE id = $1', [bill.id, bill.ownerId ?? null, bill]);
    }
    return moved;
  });
}

/** Change from → to inside one bill. Returns whether anything changed. */
function moveUser(bill: Bill, from: string, to: string): boolean {
  let changed = false;
  if (bill.ownerId === from) {
    bill.ownerId = to;
    changed = true;
  }
  const members = bill.members;
  if (members && from in members) {
    const role = members[from]!;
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
  return changed;
}
