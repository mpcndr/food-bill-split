#!/usr/bin/env node
/**
 * Make sure the local database is up before the server starts (runs first in npm run dev, or npm run db:up):
 *   1. Docker not running? On a Mac, open Docker Desktop and wait for it.
 *   2. Start Postgres from docker-compose.yml and wait until it is healthy.
 *   3. Apply any new migration files (dbmate; only the ones not applied yet).
 * Does nothing when server/.env points DATABASE_URL somewhere else (Neon, another machine).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const say = (msg) => console.log(`[db] ${msg}`);

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const text = readFileSync(path.join(root, 'server/.env'), 'utf8');
    const m = /^\s*(?:export\s+)?DATABASE_URL\s*=\s*['"]?([^'"\s#]+)/m.exec(text);
    return m?.[1] ?? '';
  } catch {
    return '';
  }
}

function usesLocalDocker(url) {
  try {
    const u = new URL(url);
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname) && u.port === '5435';
  } catch {
    return false;
  }
}

const dockerUp = () => spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function run(args) {
  const r = spawnSync('docker', args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`[db] docker ${args.join(' ')} ไม่สำเร็จ`);
    process.exit(r.status ?? 1);
  }
}

const url = databaseUrl();
if (!usesLocalDocker(url)) {
  say('DATABASE_URL ไม่ได้ชี้ไปที่ Postgres ใน Docker บนเครื่องนี้ (localhost:5435) ข้ามการเปิดฐานข้อมูล');
  process.exit(0);
}

if (spawnSync('docker', ['--version'], { stdio: 'ignore' }).error) {
  console.error('[db] ไม่เจอคำสั่ง docker ติดตั้ง Docker Desktop ก่อน: https://www.docker.com/products/docker-desktop/');
  process.exit(1);
}

if (!dockerUp()) {
  if (process.platform === 'darwin') {
    say('Docker ยังไม่เปิด กำลังเปิด Docker Desktop ให้...');
    try {
      execFileSync('open', ['-g', '-a', 'Docker']);
    } catch {
      console.error('[db] เปิด Docker Desktop ไม่ได้ เปิดเองจาก Applications แล้วลองใหม่');
      process.exit(1);
    }
  } else {
    say('Docker ยังไม่เปิด รอให้เปิดอยู่...');
  }
  const until = Date.now() + 120_000;
  while (!dockerUp()) {
    if (Date.now() > until) {
      console.error('[db] รอ Docker 2 นาทีแล้วยังไม่พร้อม เปิด Docker Desktop ดูว่าติดอะไรอยู่ (เช่น ต้องกดยอมรับเงื่อนไขครั้งแรก)');
      process.exit(1);
    }
    await sleep(2000);
  }
  say('Docker พร้อมแล้ว');
}

run(['compose', 'up', '-d', '--wait', 'db']);
// Only applies files that haven't run yet; prints nothing new when the tables are up to date.
run(['compose', 'run', '--rm', 'migrate', 'up']);
say('ฐานข้อมูลพร้อม (localhost:5435)');
