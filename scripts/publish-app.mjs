#!/usr/bin/env node
/**
 * npm run app:publish: put the app on Expo's servers (EAS Update), so Expo Go on an iPhone opens it with this
 * computer off and without a paid Apple account. Needs the hosted server first (npm run cloud:deploy).
 * First time: cd mobile && npm install && npx eas-cli@latest login && npx eas-cli@latest init
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../mobile');
const CHANNEL = 'go';
const say = (m) => console.log(`[app] ${m}`);
const stop = (m) => {
  console.error(`[app] ${m}`);
  process.exit(1);
};
const json = (f) => JSON.parse(readFileSync(path.join(mobile, f), 'utf8'));

const api = json('eas.json').build.friends.env.EXPO_PUBLIC_API_URL;
if (!/^https:\/\//.test(api) || /ngrok|trycloudflare|localhost/.test(api)) stop('แอปยังชี้มาที่คอมเครื่องนี้อยู่ รัน npm run cloud:deploy ให้เสร็จก่อน');

const app = json('app.json');
const id = app.expo.extra?.eas?.projectId;
if (!id) stop('ยังไม่ได้ผูกกับบัญชี Expo รันครั้งเดียว: cd mobile && npx eas-cli@latest login && npx eas-cli@latest init');
if (!existsSync(path.join(mobile, 'node_modules/expo-updates'))) stop('รัน cd mobile && npm install ก่อน (มีแพ็กเกจใหม่ expo-updates)');
const url = `https://u.expo.dev/${id}`;
if (app.expo.updates?.url !== url) {
  app.expo.updates = { ...app.expo.updates, url };
  writeFileSync(path.join(mobile, 'app.json'), `${JSON.stringify(app, null, 2)}\n`);
}

// The settings are baked in now. mobile/.env may still hold the ngrok address, so the hosted one goes on top.
const env = { ...process.env };
const dotenv = path.join(mobile, '.env');
for (const l of existsSync(dotenv) ? readFileSync(dotenv, 'utf8').split(/\r?\n/) : []) {
  const m = /^\s*(EXPO_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);
  if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
}
env.EXPO_PUBLIC_API_URL = api;

const { APP_VERSION } = await import('../shared/src/version.ts');
const r = spawnSync('npx', ['--yes', 'eas-cli@latest', 'update', '--channel', CHANNEL, '--platform', 'ios', '--environment', 'preview', '--clear-cache', '--message', `v${APP_VERSION}`], { cwd: mobile, stdio: 'inherit', env });
if (r.error || r.status !== 0) stop('ส่งแอปขึ้น Expo ไม่สำเร็จ ดูข้อความข้างบน');

const sdk = `exposdk:${json('node_modules/expo/package.json').version.split('.')[0]}.0.0`;
say(`เสร็จแล้ว (${APP_VERSION}) เข้าระบบใน Expo Go ด้วยบัญชี Expo เดียวกัน แล้วเปิดลิงก์นี้บน iPhone ลิงก์เดิมใช้ได้ตลอด:`);
console.log(`\n  exp://u.expo.dev/${id}?runtime-version=${encodeURIComponent(sdk)}&channel-name=${CHANNEL}\n`);
