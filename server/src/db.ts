/**
 * Postgres: every piece of app data lives here (bills, names, invite codes, accounts, OCR memory, Vision usage, feedback).
 * Set DATABASE_URL in server/.env, e.g. the Docker database from make db-up, or a Neon connection string.
 *
 * Only photos kept to train OCR (data/scans, off in the cloud) and the session secret stay as files.
 * Tables: server/db/migrations (dbmate, make migrate). Every table starts with kt_.
 * The first start also brings in the old JSON files once (importJson.ts).
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DATABASE_URL = process.env.DATABASE_URL || '';

let pool: pg.Pool | null = null;

/** DATABASE_SSL=1 / 0 decides. Otherwise: no TLS for a database on this computer, TLS for anything else. */
function wantsTls(url: string): boolean {
  const forced = process.env.DATABASE_SSL;
  if (forced === '1' || forced === '0') return forced === '1';
  if (/sslmode=disable/.test(url)) return false;
  try {
    const u = new URL(url);
    const host = u.hostname || u.searchParams.get('host') || '';
    return !(host === '' || host.startsWith('/') || ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host));
  } catch {
    return false;
  }
}

export function db(): pg.Pool {
  if (!DATABASE_URL) {
    throw new Error(
      'ยังไม่ได้ตั้ง DATABASE_URL ใน server/.env (เช่น DATABASE_URL=postgres://khotan:khotan@localhost:5435/khotan?sslmode=disable) ดูวิธีตั้งใน server/.env.example',
    );
  }
  if (!pool) {
    // Hosted Postgres (Supabase, Neon) wants TLS; a database on this computer doesn't.
    pool = new pg.Pool({ connectionString: DATABASE_URL, max: 10, ssl: wantsTls(DATABASE_URL) ? { rejectUnauthorized: false } : undefined });
    pool.on('error', (err) => console.error('[db] idle connection failed:', err.message));
  }
  return pool;
}

/** Run fn in one transaction: all of it is saved, or none of it. */
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db().connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (err) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    c.release();
  }
}

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../db/migrations');

let ready: Promise<void> | null = null;

/**
 * The tables come from the SQL files in server/db/migrations, applied with dbmate (make migrate), like planvel-api.
 * The server never changes tables itself: on start it checks that every file has been applied and stops if not.
 */
export function requireSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const files = (await fs.readdir(MIGRATIONS)).filter((f) => /^\d+_.+\.sql$/.test(f));
      const wanted = files.map((f) => f.split('_')[0]!);
      let applied = new Set<string>();
      try {
        const { rows } = await db().query<{ version: string }>('SELECT version FROM schema_migrations');
        applied = new Set(rows.map((r) => r.version));
      } catch (err) {
        if ((err as { code?: string }).code !== '42P01') throw err; // 42P01: no schema_migrations table yet
      }
      const pending = files.filter((_, i) => !applied.has(wanted[i]!));
      if (pending.length) {
        throw new Error(`ยังไม่ได้สร้าง/อัปเดตตาราง (${pending.join(', ')}) รัน make migrate ที่โฟลเดอร์โปรเจกต์ก่อน`);
      }
    })();
    ready.catch(() => (ready = null));
  }
  return ready;
}

/** A readable Thai reason for a failed connection. pg throws an AggregateError with an empty message when localhost refuses. */
export function describeDbError(err: unknown): string {
  const e = err as { message?: string; code?: string; errors?: { code?: string; message?: string }[] };
  const code = e?.code ?? e?.errors?.[0]?.code;
  const where = (() => {
    try {
      const u = new URL(process.env.DATABASE_URL || '');
      return `${u.hostname}:${u.port || 5432}`;
    } catch {
      return 'DATABASE_URL';
    }
  })();
  if (code === 'ECONNREFUSED') return `ต่อ Postgres ที่ ${where} ไม่ติด (ยังไม่ได้เปิด) เปิด Docker Desktop แล้วรัน make db-up`;
  if (code === 'ENOTFOUND') return `หาเครื่อง ${where} ไม่เจอ เช็ก DATABASE_URL ใน server/.env`;
  if (code === '28P01') return 'รหัสผ่านฐานข้อมูลไม่ถูก เช็ก DATABASE_URL ใน server/.env';
  if (code === '3D000') return `ยังไม่มีฐานข้อมูลนี้ที่ ${where} รัน make migrate (dbmate จะสร้างให้)`;
  const msg = e?.message || e?.errors?.map((x) => x.message).filter(Boolean).join('; ') || String(err);
  return code ? `${msg} (${code})` : msg;
}

export async function closeDb(): Promise<void> {
  if (pool) await pool.end().catch(() => undefined);
  pool = null;
}
