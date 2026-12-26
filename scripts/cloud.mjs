#!/usr/bin/env node
/**
 * Put the server on Google Cloud Run with a Neon database, so the app works with this computer off.
 *   npm run cloud:init      write server/deploy/env.cloud.yaml from server/.env (secrets are copied, never printed)
 *   npm run cloud:migrate   create or update the tables on Neon
 *   npm run cloud:copy      copy this computer's data to Neon (once, only into an empty database)
 *   npm run cloud:deploy    build and start the server, then point eas.json at it
 * Steps for the first time: README, "ขึ้นคลาวด์".
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(root, 'server/deploy/env.cloud.yaml');
const EAS = path.join(root, 'mobile/eas.json');
const SERVICE = process.env.CLOUD_SERVICE || 'khotan-api';
const REGION = process.env.CLOUD_REGION || 'asia-southeast1';
const say = (m) => console.log(`[cloud] ${m}`);
const stop = (m) => {
  console.error(`[cloud] ${m}`);
  process.exit(1);
};

const readEnv = (file) =>
  Object.fromEntries(
    (existsSync(file) ? readFileSync(file, 'utf8') : '')
      .split(/\r?\n/)
      .map((l) => /^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l))
      .filter(Boolean)
      .map((m) => [m[1], /^(['"]).*\1$/.test(m[2]) ? m[2].slice(1, -1) : m[2].replace(/\s+#.*$/, '')]),
  );

/** The file is flat: KEY: "value" with JSON strings, which YAML reads the same way. */
function readYaml() {
  if (!existsSync(FILE)) stop('ยังไม่มี server/deploy/env.cloud.yaml รัน npm run cloud:init ก่อน');
  const out = {};
  for (const l of readFileSync(FILE, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z_][A-Z0-9_]*):\s*(.*?)\s*$/.exec(l);
    if (!m) continue;
    try {
      out[m[1]] = m[2].startsWith('"') ? JSON.parse(m[2]) : m[2].replace(/^'(.*)'$/, '$1');
    } catch {
      stop(`อ่านค่า ${m[1]} ใน env.cloud.yaml ไม่ได้ เช็กเครื่องหมาย " หน้าและหลัง`);
    }
  }
  return out;
}

function setYaml(key, value) {
  const text = readFileSync(FILE, 'utf8');
  const line = `${key}: ${JSON.stringify(value)}`;
  const re = new RegExp(`^${key}:.*$`, 'm');
  writeFileSync(FILE, re.test(text) ? text.replace(re, () => line) : `${text.trimEnd()}\n${line}\n`, { mode: 0o600 });
}

function hosted() {
  const env = readYaml();
  let host = '';
  try {
    host = new URL(env.DATABASE_URL).hostname;
  } catch {
    // handled below
  }
  if (!host || /[<>]/.test(env.DATABASE_URL)) stop('ใส่ลิงก์ฐานข้อมูลจาก Neon ที่ DATABASE_URL ใน server/deploy/env.cloud.yaml ก่อน');
  if (['localhost', '127.0.0.1', '[::1]'].includes(host)) stop('DATABASE_URL ใน env.cloud.yaml ชี้มาที่คอมเครื่องนี้ ต้องเป็นลิงก์จาก Neon');
  if (!/[?&]sslmode=(require|verify-full)/.test(env.DATABASE_URL)) stop('DATABASE_URL ต้องลงท้ายด้วย ?sslmode=require');
  return env;
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', ...opts });
  if (r.error) stop(`ไม่เจอคำสั่ง ${cmd} ติดตั้งก่อน (ดู README หัวข้อ "ขึ้นคลาวด์")`);
  if (r.status !== 0) stop(`${cmd} ${args.slice(0, 3).join(' ')} ไม่สำเร็จ`);
  return r.stdout?.toString().trim() ?? '';
}
const ask = (args) => run('gcloud', args, { stdio: ['inherit', 'pipe', 'inherit'] });

function init() {
  if (existsSync(FILE)) stop('มี server/deploy/env.cloud.yaml อยู่แล้ว ไม่เขียนทับ');
  const env = readEnv(path.join(root, 'server/.env'));
  // Phones keep the token this secret signed. A new secret would sign everyone out and lose their bills.
  let secret = env.SESSION_SECRET || '';
  const file = path.join(root, 'server', env.DATA_DIR || 'data', 'session-secret');
  if (!secret && existsSync(file)) secret = `hex:${readFileSync(file, 'utf8').trim()}`;
  if (!secret) stop('ไม่เจอ server/data/session-secret รัน npm run dev สักครั้งก่อน');
  const values = {
    DATABASE_URL: 'postgresql://<user>:<password>@<host>.neon.tech/<db>?sslmode=require',
    SESSION_SECRET: secret,
    PUBLIC_URL: '',
    LINE_CHANNEL_ID: env.LINE_CHANNEL_ID || '',
    LINE_CHANNEL_SECRET: env.LINE_CHANNEL_SECRET || '',
    GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID || '',
    GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET || '',
    GOOGLE_VISION_CREDENTIALS: 'metadata',
    OCR_VISION_MONTHLY_LIMIT: env.OCR_VISION_MONTHLY_LIMIT || '950',
    ...Object.fromEntries(['OCR_LANGS', 'OCR_LANG_PATH', 'APPLE_AUDIENCES'].filter((k) => env[k]).map((k) => [k, env[k]])),
    OCR_KEEP_SCANS: '0',
    OCR_DEBUG: '0',
    OCR_FALLBACK_LANGS: '',
  };
  const body = Object.entries(values).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n');
  writeFileSync(FILE, `# ค่าของเซิร์ฟเวอร์บนคลาวด์ มีรหัสลับ ห้ามส่งให้ใครและห้าม commit (.gitignore กันไว้แล้ว)\n${body}\n`, { mode: 0o600, flag: 'wx' });
  say('เขียน server/deploy/env.cloud.yaml แล้ว เหลือใส่ DATABASE_URL จาก Neon (แบบ Direct connection)');
}

function migrate() {
  const env = hosted();
  // The connection string goes through the environment, not the command line, where other programs could read it.
  run('docker', ['compose', 'run', '--rm', '--no-deps', '-e', 'DATABASE_URL', 'migrate', '--no-dump-schema', 'migrate'], {
    env: { ...process.env, DATABASE_URL: env.DATABASE_URL },
  });
  say('ตารางบน Neon พร้อมแล้ว');
}

function copy() {
  const env = hosted();
  say('ปิด npm run dev / npm run friends ก่อน จะได้ไม่มีบิลใหม่เข้ามาระหว่างคัดลอก');
  run('npm', ['run', 'cloud:copy', '-w', '@bill/server'], { env: { ...process.env, CLOUD_DATABASE_URL: env.DATABASE_URL } });
}

async function deploy() {
  const env = hosted();
  if (!env.SESSION_SECRET) stop('ไม่มี SESSION_SECRET ใน env.cloud.yaml');
  const project = process.env.CLOUD_PROJECT || ask(['config', 'get-value', 'project']);
  if (!project || project === '(unset)') stop('ยังไม่ได้เลือกโปรเจกต์ รัน gcloud config set project <PROJECT_ID>');
  const where = ['--project', project, '--region', REGION];
  say(`โปรเจกต์ ${project} บริการ ${SERVICE} (${REGION})`);
  run('gcloud', ['services', 'enable', 'run.googleapis.com', 'cloudbuild.googleapis.com', 'artifactregistry.googleapis.com', 'vision.googleapis.com', '--project', project]);
  // One instance at most: sign-in in progress and the request limits live in memory, and it caps the bill.
  run('gcloud', ['run', 'deploy', SERVICE, '--source', '.', ...where, '--allow-unauthenticated', '--min-instances', '0', '--max-instances', '1', '--cpu', '1', '--memory', '1Gi', '--timeout', '120', '--env-vars-file', FILE]);
  const url = ask(['run', 'services', 'describe', SERVICE, ...where, '--format', 'value(status.url)']);
  if (!/^https:\/\/\S+$/.test(url)) stop('หาที่อยู่ของเซิร์ฟเวอร์ไม่เจอ');
  if (env.PUBLIC_URL !== url && !process.env.CLOUD_KEEP_URL) {
    setYaml('PUBLIC_URL', url);
    run('gcloud', ['run', 'services', 'update', SERVICE, ...where, '--update-env-vars', `PUBLIC_URL=${url}`]);
  }
  const health = await fetch(`${url}/api/health`).then((r) => r.json()).catch(() => null);
  if (health?.code !== 'KT00000') stop(`ขึ้นแล้วแต่ ${url}/api/health ยังไม่ตอบ ดู log: gcloud run services logs read ${SERVICE} --region ${REGION}`);
  const eas = readFileSync(EAS, 'utf8');
  const next = eas.replace(/("EXPO_PUBLIC_API_URL":\s*)"[^"]*"/g, (_, k) => `${k}"${url}"`);
  if (next !== eas) writeFileSync(EAS, next);
  say(`ใช้ได้แล้ว: ${url} (เวอร์ชัน ${health.data.version})`);
  say('eas.json ชี้มาที่นี่แล้ว build แอปใหม่: cd mobile && eas build -p android --profile friends');
  if (env.LINE_CHANNEL_ID) say(`เพิ่ม Callback URL ของ LINE: ${url}/auth/line/callback`);
  if (env.GOOGLE_CLIENT_ID) say(`เพิ่ม Redirect URI ของ Google: ${url}/auth/google/callback`);
}

const commands = { init, migrate, copy, deploy };
const cmd = commands[process.argv[2]];
if (!cmd) stop('ใช้: npm run cloud:init | cloud:migrate | cloud:copy | cloud:deploy');
await cmd();
