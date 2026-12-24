/**
 * Bring the old JSON files (server/data/*.json, from before Postgres) into the database. Nothing is deleted:
 *   1. the files are copied to data/backup-json-<time>/ first
 *   2. rows that are already in the database are left alone (the database wins), so running it again is safe
 *   3. every bill is read back and compared with the file
 *   4. data/imported-to-db.json records what came in, so the server doesn't import again on its own
 *
 * The server runs this by itself on the first start with an empty database. By hand: npm run db:import (dbCli.ts)
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Bill } from '@bill/shared';
import { db, requireSchema, tx } from './db.ts';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const MARKER = path.join(DATA_DIR, 'imported-to-db.json');
const FILES = ['bills.json', 'rooms.json', 'accounts.json', 'ocr-memory.json', 'vision-usage.json'] as const;

async function readJson<T>(name: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(DATA_DIR, name), 'utf8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error(`อ่าน ${name} ไม่ได้: ${err instanceof Error ? err.message : err}`);
  }
}

export interface ImportReport {
  backup: string | null;
  bills: { inFile: number; added: number; alreadyThere: number; different: string[] };
  names: { inFile: number; added: number };
  invites: { inFile: number; added: number };
  accountLinks: { inFile: number; added: number };
  profiles: { inFile: number; added: number };
  ocrMemory: { entries: number; added: boolean };
  visionUsage: { month: string; count: number } | null;
}

export async function importJson(): Promise<ImportReport> {
  await requireSchema();

  const bills = (await readJson<Record<string, Bill>>('bills.json')) ?? {};
  const rooms = (await readJson<{ names?: Record<string, string>; invites?: Record<string, string> }>('rooms.json')) ?? {};
  const accounts =
    (await readJson<{ links?: Record<string, string>; profiles?: Record<string, { provider: string; name: string | null; picture: string | null }> }>(
      'accounts.json',
    )) ?? {};
  const memory = await readJson<Record<string, unknown>>('ocr-memory.json');
  const usage = await readJson<{ month: string; count: number }>('vision-usage.json');

  // 1. Copy the files somewhere safe before touching anything.
  let backup: string | null = null;
  const present: string[] = [];
  for (const f of FILES) if (await fs.access(path.join(DATA_DIR, f)).then(() => true, () => false)) present.push(f);
  if (present.length) {
    backup = path.join(DATA_DIR, `backup-json-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    await fs.mkdir(backup, { recursive: true });
    for (const f of present) await fs.copyFile(path.join(DATA_DIR, f), path.join(backup, f));
  }

  const report: ImportReport = {
    backup,
    bills: { inFile: Object.keys(bills).length, added: 0, alreadyThere: 0, different: [] },
    names: { inFile: Object.keys(rooms.names ?? {}).length, added: 0 },
    invites: { inFile: Object.keys(rooms.invites ?? {}).length, added: 0 },
    accountLinks: { inFile: Object.keys(accounts.links ?? {}).length, added: 0 },
    profiles: { inFile: Object.keys(accounts.profiles ?? {}).length, added: 0 },
    ocrMemory: { entries: Object.keys(memory ?? {}).length, added: false },
    visionUsage: usage,
  };

  // 2. Everything in one transaction: it all comes in, or nothing does.
  await tx(async (c) => {
    const add = async (sql: string, params: unknown[]) => ((await c.query(sql, params)).rowCount ?? 0) > 0;

    for (const [id, bill] of Object.entries(bills)) {
      const updatedAt = bill.updatedAt && !Number.isNaN(Date.parse(bill.updatedAt)) ? bill.updatedAt : new Date().toISOString();
      const added = await add(
        'INSERT INTO kt_bills (id, owner_id, data, updated_at) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
        [id, bill.ownerId ?? null, bill, updatedAt],
      );
      if (added) report.bills.added++;
      else report.bills.alreadyThere++;
    }
    for (const [userId, name] of Object.entries(rooms.names ?? {})) {
      if (await add('INSERT INTO kt_user_names (user_id, name) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING', [userId, name])) report.names.added++;
    }
    for (const [code, billId] of Object.entries(rooms.invites ?? {})) {
      if (await add('INSERT INTO kt_invites (code, bill_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [code, billId])) report.invites.added++;
    }
    for (const [identity, userId] of Object.entries(accounts.links ?? {})) {
      if (await add('INSERT INTO kt_account_links (identity, user_id) VALUES ($1, $2) ON CONFLICT (identity) DO NOTHING', [identity, userId])) {
        report.accountLinks.added++;
      }
    }
    for (const [userId, p] of Object.entries(accounts.profiles ?? {})) {
      const added = await add(
        'INSERT INTO kt_profiles (user_id, provider, name, picture) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id) DO NOTHING',
        [userId, p.provider, p.name ?? null, p.picture ?? null],
      );
      if (added) report.profiles.added++;
    }
    if (memory) {
      report.ocrMemory.added = await add(`INSERT INTO kt_app_state (key, value) VALUES ('ocr_memory', $1) ON CONFLICT (key) DO NOTHING`, [memory]);
    }
    if (usage?.month) {
      // Keep the higher count so the free-tier cap never goes backwards.
      await c.query(
        'INSERT INTO kt_vision_usage (month, count) VALUES ($1, $2) ON CONFLICT (month) DO UPDATE SET count = GREATEST(kt_vision_usage.count, EXCLUDED.count)',
        [usage.month, usage.count],
      );
    }
  });

  // 3. Read every bill back. A bill that was already in the database and differs from the file is listed, not changed.
  const { rows } = await db().query<{ id: string; data: Bill }>('SELECT id, data FROM kt_bills WHERE id = ANY($1)', [Object.keys(bills)]);
  const inDb = new Map(rows.map((r) => [r.id, r.data]));
  const missing = Object.keys(bills).filter((id) => !inDb.has(id));
  if (missing.length) throw new Error(`บิลเข้าไม่ครบ หายไป ${missing.length} ใบ: ${missing.join(', ')}`);
  for (const [id, bill] of Object.entries(bills)) if (!isDeepStrictEqual(inDb.get(id), bill)) report.bills.different.push(id);

  // 4. Remember that this folder has been imported.
  await fs.writeFile(MARKER, JSON.stringify({ importedAt: new Date().toISOString(), ...report }, null, 2));
  return report;
}

/** On start: import once, only when the database has no bills yet and the JSON files have never been imported. */
export async function importJsonIfFirstRun(): Promise<void> {
  if (await fs.access(MARKER).then(() => true, () => false)) return;
  const hasFiles = await fs.access(path.join(DATA_DIR, 'bills.json')).then(() => true, () => false);
  if (!hasFiles) return;
  const { rows } = await db().query<{ n: string }>('SELECT count(*) AS n FROM kt_bills');
  if (Number(rows[0]!.n) > 0) {
    console.warn(
      `[db] ฐานข้อมูลมีบิลอยู่แล้ว เลยไม่นำเข้าจาก ${DATA_DIR}/bills.json เอง ถ้าต้องการให้รัน npm run db:import -w @bill/server`,
    );
    return;
  }
  const r = await importJson();
  console.log(
    `[db] ย้ายข้อมูลเดิมเข้าฐานข้อมูลแล้ว: บิล ${r.bills.added}/${r.bills.inFile}, ชื่อ ${r.names.added}, รหัสเชิญ ${r.invites.added}, บัญชี ${r.accountLinks.added} ` +
      `ไฟล์เดิมสำรองไว้ที่ ${r.backup}`,
  );
}
