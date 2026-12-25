/**
 * Access token for Google Cloud Vision without any Google package. GOOGLE_VISION_CREDENTIALS is one of:
 *  - the path of a service-account JSON key (relative to server/): sign a short JWT, trade it for an access token
 *  - "adc": your own sign-in from `gcloud auth application-default login` on this computer (for organizations that
 *    block key files): trade its refresh token for an access token, billed to its quota project
 *  - "metadata": running on Google Cloud (Cloud Run): Google hands the service's own token to it, no key anywhere
 * Tokens last an hour; reused until 5 minutes before they run out.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Creds =
  | { type: 'metadata' }
  | { type: 'service_account'; client_email: string; private_key: string; token_uri?: string }
  | { type: 'authorized_user'; client_id: string; client_secret: string; refresh_token: string; quota_project_id?: string };

const SETTING = process.env.GOOGLE_VISION_CREDENTIALS || '';
let creds: Creds | null | undefined;
let cached: { token: string; until: number } | null = null;

/** Where gcloud keeps the sign-in from `gcloud auth application-default login`. */
function adcPath(): string {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const base = process.platform === 'win32' ? process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming') : path.join(os.homedir(), '.config');
  return path.join(base, 'gcloud', 'application_default_credentials.json');
}

function loadCreds(): Creds | null {
  if (creds !== undefined) return creds;
  creds = null;
  if (!SETTING) return null;
  if (SETTING.toLowerCase() === 'metadata') return (creds = { type: 'metadata' });
  const file = SETTING.toLowerCase() === 'adc' ? adcPath() : path.resolve(process.cwd(), SETTING);
  try {
    const json = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string | undefined>;
    if (json.type === 'service_account' && json.client_email && json.private_key) {
      creds = { type: 'service_account', client_email: json.client_email, private_key: json.private_key, token_uri: json.token_uri };
    } else if (json.type === 'authorized_user' && json.client_id && json.client_secret && json.refresh_token) {
      creds = {
        type: 'authorized_user',
        client_id: json.client_id,
        client_secret: json.client_secret,
        refresh_token: json.refresh_token,
        quota_project_id: json.quota_project_id || process.env.GOOGLE_VISION_PROJECT,
      };
    } else throw new Error(`unsupported credentials type ${json.type ?? '?'}`);
  } catch (err) {
    console.warn(`GOOGLE_VISION_CREDENTIALS (${file}) unreadable:`, err instanceof Error ? err.message : err);
  }
  return creds;
}

export const hasServiceAccount = () => loadCreds() !== null;

/** Extra headers Vision needs: user sign-ins must say which project pays. */
export function visionHeaders(): Record<string, string> {
  const c = loadCreds();
  return c?.type === 'authorized_user' && c.quota_project_id ? { 'x-goog-user-project': c.quota_project_id } : {};
}

async function tokenRequest(url: string, body: Record<string, string> | null): Promise<string> {
  const res = await fetch(url, {
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) }
      : { headers: { 'Metadata-Flavor': 'Google' } }),
    signal: AbortSignal.timeout(10000),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string };
  if (!res.ok || !json.access_token) throw new Error(`Google token: ${json.error_description ?? json.error ?? res.status}`);
  cached = { token: json.access_token, until: Date.now() + ((json.expires_in ?? 3600) - 300) * 1000 };
  return cached.token;
}

export async function visionAccessToken(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  const sa = loadCreds();
  if (!sa) throw new Error('no Google credentials');
  if (sa.type === 'metadata') {
    return tokenRequest('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', null);
  }
  if (sa.type === 'authorized_user') {
    return tokenRequest('https://oauth2.googleapis.com/token', {
      grant_type: 'refresh_token',
      client_id: sa.client_id,
      client_secret: sa.client_secret,
      refresh_token: sa.refresh_token,
    });
  }
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-vision',
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
  return tokenRequest(tokenUri, { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` });
}
