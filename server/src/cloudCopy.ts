/**
 * npm run cloud:copy: copy everything from this computer's database to the hosted one, once.
 * From: DATABASE_URL in server/.env. To: CLOUD_DATABASE_URL (scripts/cloud.mjs reads it from server/deploy/env.cloud.yaml).
 * Only reads the source. Stops if the target already has bills, names or ratings, so it can never overwrite anything.
 */
import './env.ts';
import pg from 'pg';

/** Same list as the backup in dbCli.ts. */
export const TABLES = ['kt_bills', 'kt_deleted_bills', 'kt_user_names', 'kt_invites', 'kt_account_links', 'kt_profiles', 'kt_app_state', 'kt_vision_usage', 'kt_feedback', 'kt_pay_channels'];

const versions = async (c: pg.Client) => (await c.query<{ version: string }>('SELECT version FROM schema_migrations ORDER BY version')).rows.map((r) => r.version).join(',');

export async function copyDatabase(fromUrl: string, toUrl: string): Promise<Record<string, number>> {
  if (!fromUrl || !toUrl) throw new Error('ต้องมีทั้งฐานข้อมูลต้นทางและปลายทาง');
  const place = (u: string) => `${new URL(u).host}${new URL(u).pathname}`;
  if (place(fromUrl) === place(toUrl)) throw new Error('ต้นทางกับปลายทางเป็นฐานข้อมูลเดียวกัน');
  const from = new pg.Client({ connectionString: fromUrl });
  const to = new pg.Client({ connectionString: toUrl });
  try {
    await from.connect();
    await to.connect();
    if ((await versions(from)) !== (await versions(to))) throw new Error('ตารางสองฝั่งไม่ตรงรุ่นกัน รัน npm run db:up กับ npm run cloud:migrate ก่อน');
    // One moment in time for every table, and all or nothing on the other side.
    await from.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await to.query('BEGIN');
    await to.query(`LOCK TABLE ${TABLES.join(', ')} IN EXCLUSIVE MODE`);
    const counts: Record<string, number> = {};
    for (const t of TABLES) {
      if ((await to.query(`SELECT 1 FROM ${t} LIMIT 1`)).rowCount) throw new Error(`ปลายทางมีข้อมูลใน ${t} อยู่แล้ว เลยไม่คัดลอกทับ`);
      const { rows } = await from.query<{ data: string; n: number }>(`SELECT coalesce(jsonb_agg(to_jsonb(x)), '[]')::text AS data, count(*)::int AS n FROM ${t} x`);
      const done = await to.query(`INSERT INTO ${t} SELECT * FROM jsonb_populate_recordset(NULL::${t}, $1::jsonb)`, [rows[0]!.data]);
      if (done.rowCount !== rows[0]!.n) throw new Error(`${t} คัดลอกได้ ${done.rowCount} จาก ${rows[0]!.n} แถว`);
      counts[t] = rows[0]!.n;
    }
    await to.query(`SELECT setval(pg_get_serial_sequence('kt_feedback', 'id'), coalesce(max(id), 1), max(id) IS NOT NULL) FROM kt_feedback`);
    await to.query('COMMIT');
    return counts;
  } finally {
    // An unfinished transaction is rolled back when the connection closes.
    await from.end().catch(() => undefined);
    await to.end().catch(() => undefined);
  }
}

if (process.argv[1]?.endsWith('cloudCopy.ts')) {
  try {
    const counts = await copyDatabase(process.env.DATABASE_URL ?? '', process.env.CLOUD_DATABASE_URL ?? '');
    for (const [t, n] of Object.entries(counts)) console.log(`  ${t}: ${n} แถว`);
    console.log('คัดลอกขึ้นคลาวด์ครบแล้ว ข้อมูลในคอมยังอยู่เหมือนเดิม');
  } catch (err) {
    console.error(`คัดลอกไม่สำเร็จ ปลายทางไม่ถูกแก้: ${err instanceof Error ? err.message || String((err as { code?: string }).code) : err}`);
    process.exitCode = 1;
  }
}
