#!/usr/bin/env node
// Bump the shared version (patch +1) and stamp the time in Bangkok. Run before each commit: npm run bump
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../shared/src/version.ts', import.meta.url);
const src = readFileSync(file, 'utf8');
const m = /APP_VERSION = '(\d+)\.(\d+)\.(\d+)'/.exec(src);
if (!m) throw new Error('APP_VERSION not found');
const next = `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
const bkk = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
writeFileSync(
  file,
  src.replace(/APP_VERSION = '[^']*'/, `APP_VERSION = '${next}'`).replace(/APP_BUILT = '[^']*'/, `APP_BUILT = '${bkk}'`),
);
console.log(`version ${next} (${bkk})`);
