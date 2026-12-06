#!/usr/bin/env node
/**
 * ให้เพื่อนลองแอปผ่าน Expo Go ด้วยคำสั่งเดียว: npm run share
 *
 * 1. รัน backend (server/) ที่พอร์ต 3001
 * 2. เปิดอุโมงค์ cloudflared ให้ backend แล้วจับลิงก์ https://xxxx.trycloudflare.com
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
  const child = spawn(cmd, args, { shell: true, ...opts });
  children.push(child);
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`\n[${name}] หยุดทำงาน (code ${code}) ปิดทั้งหมด`);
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

const has = spawnSync('cloudflared', ['--version'], { shell: true, stdio: 'ignore' });
if (has.status !== 0) {
  console.error('ไม่เจอ cloudflared ติดตั้งก่อนนะ');
  console.error('  Mac:     brew install cloudflared');
  console.error('  Windows: winget install --id Cloudflare.cloudflared  (แล้วปิดเปิด terminal ใหม่)');
  process.exit(1);
}

console.log(`1/3 รัน backend ที่พอร์ต ${PORT}`);
run('backend', 'npm', ['run', 'dev', '-w', '@bill/server'], { cwd: root, stdio: 'inherit', env: { ...process.env, PORT } });

console.log('2/3 เปิดอุโมงค์ให้ backend (รอลิงก์สักครู่)');
const tunnel = run('cloudflared', 'cloudflared', ['tunnel', '--url', `http://localhost:${PORT}`], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });

let started = false;
const onTunnelOutput = (chunk) => {
  const m = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
  if (!m || started) return;
  started = true;
  const url = m[0];
  const base = existsSync(envFile) ? readFileSync(envFile, 'utf8') : existsSync(`${envFile}.example`) ? readFileSync(`${envFile}.example`, 'utf8') : '';
  writeFileSync(envFile, withApiUrl(base, url));
  console.log(`\nลิงก์ backend: ${url}`);
  console.log(`เขียนลง mobile/.env แล้ว (${KEY})`);
  console.log('3/3 รันแอปแบบ --tunnel ส่ง QR หรือลิงก์ exp:// ให้เพื่อนได้เลย\n');
  run('expo', 'npx', ['expo', 'start', '--tunnel', '--clear'], { cwd: mobile, stdio: 'inherit', env: { ...process.env, [KEY]: url } });
};
tunnel.stdout.on('data', onTunnelOutput);
tunnel.stderr.on('data', onTunnelOutput);

setTimeout(() => {
  if (!started) {
    console.error('รอลิงก์จาก cloudflared เกิน 60 วินาที ลองเช็กเน็ตแล้วรันใหม่');
    stop(1);
  }
}, 60_000);
