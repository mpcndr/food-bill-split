/**
 * Access token for Google Cloud Vision from a service-account key file (no Google package needed).
 * Set GOOGLE_VISION_CREDENTIALS to the JSON key's path (relative to server/). The server signs a short JWT with the
 * key, trades it for a 1-hour access token, and reuses that token until 5 minutes before it runs out.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

const FILE = process.env.GOOGLE_VISION_CREDENTIALS || '';
let account: ServiceAccount | null | undefined;
let cached: { token: string; until: number } | null = null;

function loadAccount(): ServiceAccount | null {
  if (account !== undefined) return account;
  account = null;
  if (!FILE) return null;
  try {
    const json = JSON.parse(readFileSync(path.resolve(process.cwd(), FILE), 'utf8')) as Partial<ServiceAccount> & { type?: string };
    if (json.type !== 'service_account' || !json.client_email || !json.private_key) throw new Error('not a service account key');
    account = { client_email: json.client_email, private_key: json.private_key, token_uri: json.token_uri };
  } catch (err) {
    console.warn(`GOOGLE_VISION_CREDENTIALS (${FILE}) unreadable:`, err instanceof Error ? err.message : err);
  }
  return account;
}

export const hasServiceAccount = () => loadAccount() !== null;

export async function visionAccessToken(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  const sa = loadAccount();
  if (!sa) throw new Error('no service account');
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
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(10000),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !body.access_token) throw new Error(`Google token: ${body.error_description ?? res.status}`);
  cached = { token: body.access_token, until: Date.now() + ((body.expires_in ?? 3600) - 300) * 1000 };
  return cached.token;
}
