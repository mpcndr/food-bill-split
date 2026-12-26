/** Settings the hosted server depends on. No database needed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { rateLimit } from '../src/limit.ts';

const authUrl = new URL('../src/auth.ts', import.meta.url).href;
function token(env: Record<string, string>) {
  const code = `const a = await import(${JSON.stringify(authUrl)}); console.log(a.sessionFor('u_1').token)`;
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
}

test('a hex: secret signs the same tokens as the session-secret file it came from', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'khotan-secret-'));
  const local = token({ DATA_DIR: dir }).stdout.trim();
  const hex = readFileSync(path.join(dir, 'session-secret'), 'utf8').trim();
  assert.match(local, /^u_1\../);
  assert.equal(token({ SESSION_SECRET: `hex:${hex}`, K_SERVICE: 'x' }).stdout.trim(), local);
  const plain = randomBytes(20).toString('hex');
  assert.equal(token({ SESSION_SECRET: plain }).stdout.trim(), `u_1.${createHmac('sha256', plain).update('u_1').digest('base64url')}`);
});

test('no made-up secret in the cloud, and no short one', () => {
  assert.notEqual(token({ K_SERVICE: 'x' }).status, 0);
  assert.notEqual(token({ SESSION_SECRET: 'hex:abcd' }).status, 0);
});

test('rate limit: per address, with our reply shape', () => {
  const limit = rateLimit(2, 60_000, 'ช้าลงหน่อย');
  const hit = (ip: string) => {
    let status = 200;
    let body: { code?: string; message?: string } = {};
    const res = { setHeader() {}, status(s: number) { status = s; return this; }, json(b: object) { body = b; return this; } };
    limit({ ip } as never, res as never, (() => undefined) as never);
    return { status, ...body };
  };
  assert.equal(hit('a').status, 200);
  assert.equal(hit('a').status, 200);
  assert.deepEqual({ ...hit('a'), data: undefined }, { status: 429, code: 'KT42900', message: 'ช้าลงหน่อย', data: undefined });
  assert.equal(hit('b').status, 200);
});
