/**
 * Database commands, run from the server folder:
 *   npm run db:import    bring the old JSON files in (see importJson.ts; the server also does it on its first start)
 *   npm run db:backup    write every table to data/backups/<time>.json
 *   npm run db:clear     delete every bill and rating, after a backup and a typed yes (this computer's database only)
 *   npm run feedback     weekly stars and the latest comments
 */
import './env.ts';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { closeDb, db, describeDbError, requireSchema } from './db.ts';
import { importJson } from './importJson.ts';
import { feedbackSummary } from './feedback.ts';
import { clearBills } from './store.ts';

const TABLES = ['kt_bills', 'kt_deleted_bills', 'kt_user_names', 'kt_invites', 'kt_account_links', 'kt_profiles', 'kt_app_state', 'kt_vision_usage', 'kt_feedback', 'kt_pay_channels'];

async function backup() {
  await requireSchema();
  const dir = path.join(process.env.DATA_DIR || path.resolve(process.cwd(), 'data'), 'backups');
  await fs.mkdir(dir, { recursive: true });
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) out[t] = (await db().query(`SELECT * FROM ${t}`)).rows;
  const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  await fs.writeFile(file, JSON.stringify({ takenAt: new Date().toISOString(), tables: out }, null, 2), { mode: 0o600 });
  console.log(`สำรองแล้ว: ${file}`);
  for (const t of TABLES) console.log(`  ${t}: ${out[t]!.length} แถว`);
}

async function clear() {
  const host = new URL(process.env.DATABASE_URL || 'postgres://unset').hostname;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw new Error(`ไม่ล้างให้ เพราะฐานข้อมูลอยู่ที่ ${host} ไม่ใช่เครื่องนี้`);
  await requireSchema();
  const { rows } = await db().query<{ bills: string; feedback: string }>('SELECT (SELECT count(*) FROM kt_bills) AS bills, (SELECT count(*) FROM kt_feedback) AS feedback');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`จะลบบิล ${rows[0]!.bills} ใบ กับดาว/ความเห็น ${rows[0]!.feedback} รายการ และบิลจะหายจากมือถือทุกเครื่องที่เปิดแอปด้วย\nพิมพ์ "ล้าง" เพื่อยืนยัน: `);
  rl.close();
  if (answer.trim() !== 'ล้าง') return console.log('ยกเลิก ไม่ได้ลบอะไร');
  await backup();
  const r = await clearBills();
  console.log(`\nล้างแล้ว: บิล ${r.bills} ใบ ดาว/ความเห็น ${r.feedback} รายการ`);
}

async function main(cmd: string | undefined) {
  if (cmd === 'import') {
    const r = await importJson();
    console.log(JSON.stringify(r, null, 2));
    if (r.bills.different.length) console.log(`\nบิล ${r.bills.different.length} ใบมีในฐานข้อมูลอยู่แล้วและไม่ตรงกับไฟล์ ใช้ของในฐานข้อมูลต่อ (ไม่ได้ทับ)`);
    console.log(`\nเสร็จแล้ว ไฟล์เดิมยังอยู่ครบ สำเนาอยู่ที่ ${r.backup ?? '(ไม่มีไฟล์ให้สำรอง)'}`);
  } else if (cmd === 'backup') {
    await backup();
  } else if (cmd === 'clear') {
    await clear();
  } else if (cmd === 'feedback') {
    await requireSchema();
    const { byWeek, comments } = await feedbackSummary();
    console.log('สัปดาห์ (เริ่มจันทร์)  ให้ดาว  เฉลี่ย  1-3 ดาว  ทิปรวม (บาท)');
    for (const w of byWeek) console.log(`${w.week}            ${w.ratings.padStart(5)}  ${(w.avg ?? '-').padStart(5)}  ${w.low.padStart(7)}  ${(Number(w.tips) / 100).toFixed(2)}`);
    if (!byWeek.length) console.log('(ยังไม่มีใครให้ดาว)');
    console.log('\nความเห็นล่าสุด');
    for (const c of comments) console.log(`${c.at}  ${c.stars ? '★'.repeat(c.stars) : c.source}  ${c.comment}`);
    if (!comments.length) console.log('(ยังไม่มี)');
  } else {
    console.log('ใช้: tsx src/dbCli.ts import | backup | clear | feedback');
    process.exitCode = 1;
  }
}

try {
  await main(process.argv[2]);
} catch (err) {
  console.error(describeDbError(err));
  process.exitCode = 1;
} finally {
  await closeDb();
}
