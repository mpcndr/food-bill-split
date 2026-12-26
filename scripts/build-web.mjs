#!/usr/bin/env node
/**
 * Build the phone app as a web page into mobile/dist; the server serves it at /app and invite links (/j/...) open it.
 *   npm run build:app-web     (also runs inside the Dockerfile)
 * The address /app and "talk to the server this page came from" are set only for this build, so the phone app isn't affected.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const mobile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../mobile');
const file = path.join(mobile, 'app.json');
const original = readFileSync(file, 'utf8');
const app = JSON.parse(original);
app.expo.experiments = { ...app.expo.experiments, baseUrl: '/app' };
// written by `eas init`; only makes sense with server rendering
if (app.expo.extra?.router) delete app.expo.extra.router.asyncRoutes;

let status = 1;
try {
  writeFileSync(file, JSON.stringify(app, null, 2));
  const r = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist', '--clear'], {
    cwd: mobile,
    stdio: 'inherit',
    env: { ...process.env, EXPO_NO_DOTENV: '1', EXPO_NO_TELEMETRY: '1', EXPO_PUBLIC_API_URL: '' },
  });
  status = r.status ?? 1;
} finally {
  writeFileSync(file, original);
}
process.exit(status);
