#!/usr/bin/env node
/**
 * ให้เพื่อนลองแอปผ่าน Expo Go ด้วยคำสั่งเดียว: npm run share
 *
 * 0. เปิดฐานข้อมูล (scripts/db-up.mjs: เปิด Docker ให้เองถ้ายังไม่เปิด)
 * 1. รัน backend (server/) ที่พอร์ต 3001
 * 2. เปิดอุโมงค์ให้ backend
 *    - ตั้ง NGROK_DOMAIN=xxx.ngrok-free.dev ไว้ = ใช้ ngrok โดเมนคงที่ของเรา
 *    - ไม่ตั้ง = ใช้ cloudflared แล้วจับลิงก์ https://xxxx.trycloudflare.com
 * 3. เขียนลิงก์ลง mobile/.env (EXPO_PUBLIC_API_URL) โดยเก็บค่าอื่นในไฟล์ไว้เหมือนเดิม
 * 4. รัน Expo แบบ --tunnel ให้เพื่อนสแกน QR ได้จากคนละ Wi-Fi
 *
 * กด Ctrl+C ครั้งเดียว ปิดทั้งหมด
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mobile = path.join(root, 'mobile');
const envFile = path.join(mobile, '.env');
const PORT = process.env.PORT ?? '3001';
const KEY = 'EXPO_PUBLIC_API_URL';

const children = [];
function run(name, cmd, args, opts = {}) {
  const { explain, ...spawnOpts } = opts;
  const child = spawn(cmd, args, { shell: true, ...spawnOpts });
  children.push(child);
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`\n[${name}] หยุดทำงาน (code ${code}) ปิดทั้งหมด`);
      if (explain) console.error(explain());
      stop(code ?? 1);
    }
  });
  return child;
}

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    if (c.exitCode !== null) continue;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
    else c.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

/** ใส่ลิงก์ backend ลง .env โดยไม่แตะบรรทัดอื่น */
function withApiUrl(text, url) {
  const line = `${KEY}=${url}`;
  const re = new RegExp(`^${KEY}=.*$`, 'm');
  if (re.test(text)) return text.replace(re, line);
  return `${text}${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`;
}

/** npm run friends (--ngrok): the fixed ngrok domain from PUBLIC_URL in server/.env, so nothing to type. */
function ngrokFromServerEnv() {
  try {
    const m = /^\s*PUBLIC_URL\s*=\s*['"]?https?:\/\/([^'"\s/#]+)/m.exec(readFileSync(path.join(root, 'server', '.env'), 'utf8'));
    return m?.[1] ?? '';
  } catch {
    return '';
  }
}
const wantNgrok = process.argv.includes('--ngrok');
const NGROK_DOMAIN = (process.env.NGROK_DOMAIN || (wantNgrok ? ngrokFromServerEnv() : '')).replace(/^https?:\/\//, '').replace(/\/$/, '');
if (wantNgrok && !NGROK_DOMAIN) {
  console.error('ไม่เจอโดเมน ngrok: ใส่ PUBLIC_URL=https://xxxx.ngrok-free.dev ใน server/.env หรือรัน NGROK_DOMAIN=xxxx.ngrok-free.dev npm run share');
  process.exit(1);
}
const tool = NGROK_DOMAIN ? 'ngrok' : 'cloudflared';
const has = spawnSync(tool, ['--version'], { shell: true, stdio: 'ignore' });
if (has.status !== 0 && NGROK_DOMAIN) {
  console.error('ไม่เจอ ngrok ติดตั้งก่อนนะ: brew install ngrok แล้ว ngrok config add-authtoken <token>');
  process.exit(1);
}
if (has.status !== 0) {
  console.error('ไม่เจอ cloudflared ติดตั้งก่อนนะ');
  console.error('  Mac:     brew install cloudflared');
  console.error('  Windows: winget install --id Cloudflare.cloudflared  (แล้วปิดเปิด terminal ใหม่)');
  process.exit(1);
}

// The database first (opens Docker if needed, applies new migrations). Skipped when DATABASE_URL is elsewhere.
const db = spawnSync('node', [path.join(root, 'scripts', 'db-up.mjs')], { cwd: root, stdio: 'inherit' });
if (db.status !== 0) process.exit(db.status ?? 1);

console.log(`1/3 รัน backend ที่พอร์ต ${PORT}`);
run('backend', 'npm', ['run', 'dev', '-w', '@bill/server'], { cwd: root, stdio: 'inherit', env: { ...process.env, PORT } });

let started = false;
const start = (url) => {
  if (started) return;
  started = true;
  const base = existsSync(envFile) ? readFileSync(envFile, 'utf8') : existsSync(`${envFile}.example`) ? readFileSync(`${envFile}.example`, 'utf8') : '';
  writeFileSync(envFile, withApiUrl(base, url));
  console.log(`\nลิงก์ backend: ${url}`);
  console.log(`เขียนลง mobile/.env แล้ว (${KEY})`);
  console.log('3/3 รันแอปแบบ --tunnel ส่ง QR หรือลิงก์ exp:// ให้เพื่อนได้เลย\n');
  run('expo', 'npx', ['expo', 'start', '--tunnel', '--clear'], { cwd: mobile, stdio: 'inherit', env: { ...process.env, [KEY]: url } });
};

/** Why ngrok stopped, in Thai, from its log. */
function ngrokHint(log) {
  const code = log.match(/ERR_NGROK_\d+/)?.[0];
  const hints = {
    ERR_NGROK_334: `โดเมน ${NGROK_DOMAIN} ถูกเปิดอยู่แล้วที่อื่น (ngrok อีกหน้าต่าง หรืออีกเครื่อง) ปิดตัวนั้นก่อน: pkill ngrok แล้วรันใหม่`,
    ERR_NGROK_4018: 'ngrok ยังไม่ได้ใส่ authtoken: ngrok config add-authtoken <token จาก dashboard.ngrok.com>',
    ERR_NGROK_105: 'authtoken ของ ngrok ไม่ถูกต้อง ใส่ใหม่: ngrok config add-authtoken <token>',
    ERR_NGROK_8012: `ngrok ต่อ localhost:${PORT} ไม่ได้ หลังบ้านยังไม่ขึ้น`,
  };
  const lines = log.split('\n').filter((l) => /lvl=(eror|crit)|ERROR|err=/.test(l)).slice(-3).join('\n');
  return `${code ? `${code}: ${hints[code] ?? 'ดูรายละเอียดด้านล่าง'}\n` : ''}${lines || log.trim().split('\n').slice(-5).join('\n')}`;
}

if (NGROK_DOMAIN) {
  console.log(`2/3 เปิด ngrok ที่ ${NGROK_DOMAIN}`);
  let log = '';
  const ngrok = run('ngrok', 'ngrok', ['http', `--url=${NGROK_DOMAIN}`, `127.0.0.1:${PORT}`, '--log=stdout'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    explain: () => ngrokHint(log),
  });
  const keep = (chunk) => (log = (log + String(chunk)).slice(-4000));
  ngrok.stdout.on('data', keep);
  ngrok.stderr.on('data', keep);
  // the domain is fixed: no need to wait for a link
  setTimeout(() => start(`https://${NGROK_DOMAIN}`), 1500);
} else {
  console.log('2/3 เปิดอุโมงค์ให้ backend (รอลิงก์สักครู่)');
  const tunnel = run('cloudflared', 'cloudflared', ['tunnel', '--url', `http://localhost:${PORT}`], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  const onTunnelOutput = (chunk) => {
    const m = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m) start(m[0]);
  };
  tunnel.stdout.on('data', onTunnelOutput);
  tunnel.stderr.on('data', onTunnelOutput);
}

setTimeout(() => {
  if (!started) {
    console.error(`รอลิงก์จาก ${tool} เกิน 60 วินาที ลองเช็กเน็ตแล้วรันใหม่`);
    stop(1);
  }
}, 60_000);
