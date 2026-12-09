/**
 * Reads server/.env into process.env. Import this first: other modules read process.env when they load.
 * Own small parser (not process.loadEnvFile) so it works on any Node version, and it says what it did,
 * because a silently skipped .env looks exactly like "the setting isn't there".
 * Values already set in the shell win over the file. A missing file is fine: everything has a default.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const file = path.resolve(process.cwd(), '.env');
try {
  const text = readFileSync(file, 'utf8').replace(/^﻿/, '');
  const names: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let value = m[2]!.trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    if (process.env[m[1]!] === undefined) process.env[m[1]!] = value;
    names.push(m[1]!);
  }
  // names only, never values (they include secrets)
  console.log(`env: อ่าน ${file} แล้ว ${names.length} ค่า${names.length ? ` (${names.join(', ')})` : ''}`);
} catch (err) {
  if ((err as NodeJS.ErrnoException).code === 'ENOENT') console.log(`env: ไม่มีไฟล์ ${file} ใช้ค่าเริ่มต้นทั้งหมด`);
  else console.warn(`env: อ่าน ${file} ไม่ได้:`, err instanceof Error ? err.message : err);
}

export {};
