/**
 * Sign-in with LINE, Google or Apple, on top of the anonymous device sessions in auth.ts.
 *
 * An account is just a user id that a provider identity ("line:<sub>") points to. The first time someone signs in,
 * the identity is linked to the user id of the device they are on, so their bills and nickname stay theirs.
 * Signing in on another device that already had its own bills moves those bills to the account (mergeUser).
 *
 * LINE and Google: the server does the whole OAuth code flow (PKCE + state) and only the server holds the secrets.
 * The app opens /auth/:provider/start in a browser; the callback ends at the app's return URL with a one-time code.
 * That code is bound to the device session that started the sign-in and lives 2 minutes, so a code caught by
 * another app on the phone is useless without that device's token.
 *
 * Apple: the app signs in natively (expo-apple-authentication) and sends the identity token; the server checks its
 * RS256 signature against Apple's published keys, the issuer, the audience (APPLE_AUDIENCES) and expiry.
 */
import { createHash, createPublicKey, randomBytes, verify as verifySig, type JsonWebKey } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type Provider = 'line' | 'google' | 'apple';
export const PROVIDERS: Provider[] = ['line', 'google', 'apple'];

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'accounts.json');

const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const LINE_ID = process.env.LINE_CHANNEL_ID || '';
const LINE_SECRET = process.env.LINE_CHANNEL_SECRET || '';
const GOOGLE_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
/** Expo Go signs in as host.exp.Exponent; a store build as the app's bundle id. */
const APPLE_AUDIENCES = (process.env.APPLE_AUDIENCES || 'host.exp.Exponent,com.mpcndr.khotan')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export interface Profile {
  provider: Provider;
  name: string | null;
  picture: string | null;
}

interface Accounts {
  /** "line:<sub>" -> user id */
  links: Record<string, string>;
  /** user id -> how they signed in last */
  profiles: Record<string, Profile>;
}

let cache: Accounts | null = null;
let writing: Promise<void> = Promise.resolve();

async function load(): Promise<Accounts> {
  if (cache) return cache;
  try {
    cache = { links: {}, profiles: {}, ...(JSON.parse(await fs.readFile(FILE, 'utf8')) as Partial<Accounts>) };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    cache = { links: {}, profiles: {} };
  }
  return cache;
}

function persist(data: Accounts): Promise<void> {
  writing = writing.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, FILE);
  });
  return writing;
}

/** Which buttons the app may show. Apple needs no server keys. */
export function enabledProviders(): Record<Provider, boolean> {
  return {
    line: Boolean(PUBLIC_URL && LINE_ID && LINE_SECRET),
    google: Boolean(PUBLIC_URL && GOOGLE_ID && GOOGLE_SECRET),
    apple: APPLE_AUDIENCES.length > 0,
  };
}

export async function profileOf(userId: string): Promise<Profile | null> {
  return (await load()).profiles[userId] ?? null;
}

export interface Identity {
  provider: Provider;
  sub: string;
  name: string | null;
  picture: string | null;
}

/**
 * Link or find the account for this identity. Returns the account's user id and the device user id whose bills
 * must move to it (null when the device already is the account).
 */
export async function signIn(identity: Identity, deviceUserId: string): Promise<{ userId: string; mergeFrom: string | null }> {
  const data = await load();
  const key = `${identity.provider}:${identity.sub}`;
  const existing = data.links[key];
  // A device already signed in to another account keeps that account's bills; the new identity starts from this device.
  const userId = existing ?? deviceUserId;
  if (!existing) data.links[key] = userId;
  const before = data.profiles[userId];
  data.profiles[userId] = {
    provider: identity.provider,
    name: identity.name ?? before?.name ?? null,
    picture: identity.picture ?? before?.picture ?? null,
  };
  await persist(data);
  const deviceIsAccount = Object.values(data.links).includes(deviceUserId) && deviceUserId !== userId;
  // Never fold one signed-in account into another: only an anonymous device's bills move.
  return { userId, mergeFrom: userId !== deviceUserId && !deviceIsAccount ? deviceUserId : null };
}

// ── LINE / Google code flow ──────────────────────────────────────────

interface Pending {
  provider: Provider;
  deviceUserId: string;
  returnUrl: string;
  verifier: string;
  expires: number;
}
interface Finished {
  deviceUserId: string;
  identity: Identity;
  expires: number;
}

const states = new Map<string, Pending>();
const codes = new Map<string, Finished>();
const TTL_START = 10 * 60_000;
const TTL_CODE = 2 * 60_000;

function sweep() {
  const now = Date.now();
  for (const [k, v] of states) if (v.expires < now) states.delete(k);
  for (const [k, v] of codes) if (v.expires < now) codes.delete(k);
}

const b64url = (b: Buffer) => b.toString('base64url');
const callbackUrl = (p: Provider) => `${PUBLIC_URL}/auth/${p}/callback`;

/** Only back into the app: Expo Go (exp://, exps://) or the app's own scheme. */
export function isAppReturnUrl(url: string): boolean {
  return /^(exps?|khotan):\/\/[^\s]*$/i.test(url) && url.length < 500;
}

/** Make the provider URL for a device session. Returns null when the provider isn't set up. */
export function startUrl(provider: 'line' | 'google', deviceUserId: string, returnUrl: string): string | null {
  if (!enabledProviders()[provider]) return null;
  sweep();
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  states.set(state, { provider, deviceUserId, returnUrl, verifier, expires: Date.now() + TTL_START });
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: provider === 'line' ? LINE_ID : GOOGLE_ID,
    redirect_uri: callbackUrl(provider),
    state,
    scope: 'openid profile',
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  if (provider === 'google') q.set('prompt', 'select_account');
  return provider === 'line'
    ? `https://access.line.me/oauth2/v2.1/authorize?${q}`
    : `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const part = jwt.split('.')[1];
  if (!part) throw new Error('bad id_token');
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

async function postForm(url: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status} ${str(json.error_description) ?? str(json.error) ?? ''}`.trim());
  return json;
}

/**
 * Finish the provider's redirect. Returns where to send the browser: the app's return URL with ?code= or ?error=.
 * Throws only when the state is unknown (then there is no safe place to send them).
 */
export async function handleCallback(provider: 'line' | 'google', query: Record<string, unknown>): Promise<string> {
  sweep();
  const state = str(query.state);
  const pending = state ? states.get(state) : undefined;
  if (!state || !pending || pending.provider !== provider) throw new Error('unknown state');
  states.delete(state);
  const back = (params: Record<string, string>) =>
    `${pending.returnUrl}${pending.returnUrl.includes('?') ? '&' : '?'}${new URLSearchParams(params)}`;

  const code = str(query.code);
  if (!code) return back({ error: str(query.error) === 'access_denied' ? 'cancelled' : 'failed' });

  try {
    let identity: Identity;
    if (provider === 'line') {
      const tok = await postForm('https://api.line.me/oauth2/v2.1/token', {
        grant_type: 'authorization_code',
        code,
        redirect_uri: callbackUrl('line'),
        client_id: LINE_ID,
        client_secret: LINE_SECRET,
        code_verifier: pending.verifier,
      });
      // LINE checks the signature, audience and expiry for us.
      const v = await postForm('https://api.line.me/oauth2/v2.1/verify', { id_token: String(tok.id_token ?? ''), client_id: LINE_ID });
      const sub = str(v.sub);
      if (!sub) throw new Error('LINE: no user id');
      identity = { provider, sub, name: str(v.name), picture: str(v.picture) };
    } else {
      const tok = await postForm('https://oauth2.googleapis.com/token', {
        grant_type: 'authorization_code',
        code,
        redirect_uri: callbackUrl('google'),
        client_id: GOOGLE_ID,
        client_secret: GOOGLE_SECRET,
        code_verifier: pending.verifier,
      });
      // Straight from Google's token endpoint over TLS, so the token can be read without checking its signature
      // (OpenID Connect Core 3.1.3.7). Still check who it was issued to.
      const p = decodeJwtPayload(String(tok.id_token ?? ''));
      const sub = str(p.sub);
      if (!sub || p.aud !== GOOGLE_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(String(p.iss))) {
        throw new Error('Google: id_token not for this app');
      }
      identity = { provider, sub, name: str(p.name), picture: str(p.picture) };
    }
    const once = b64url(randomBytes(24));
    codes.set(once, { deviceUserId: pending.deviceUserId, identity, expires: Date.now() + TTL_CODE });
    return back({ code: once });
  } catch (err) {
    console.error(`[auth] ${provider} sign-in failed:`, err instanceof Error ? err.message : err);
    return back({ error: 'failed' });
  }
}

/** Trade the one-time code for the identity. Only the device session that started the sign-in can. */
export function redeemCode(code: string, deviceUserId: string): Identity | null {
  sweep();
  const found = codes.get(code);
  if (!found || found.deviceUserId !== deviceUserId) return null;
  codes.delete(code);
  return found.identity;
}

// ── Apple (native sign-in, token checked here) ───────────────────────

let appleKeys: { keys: (JsonWebKey & { kid?: string })[]; at: number } | null = null;

async function appleKey(kid: string): Promise<JsonWebKey | null> {
  const fresh = appleKeys && Date.now() - appleKeys.at < 60 * 60_000;
  if (!fresh || !appleKeys!.keys.some((k) => k.kid === kid)) {
    const res = await fetch('https://appleid.apple.com/auth/keys');
    if (!res.ok) throw new Error(`Apple keys ${res.status}`);
    appleKeys = { keys: ((await res.json()) as { keys: (JsonWebKey & { kid?: string })[] }).keys, at: Date.now() };
  }
  return appleKeys!.keys.find((k) => k.kid === kid) ?? null;
}

/** Check an Apple identity token. Returns the identity, or null when anything about it is wrong. */
export async function verifyAppleToken(token: string, name: string | null): Promise<Identity | null> {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8')) as { alg?: string; kid?: string };
  if (header.alg !== 'RS256' || !header.kid) return null;
  const jwk = await appleKey(header.kid);
  if (!jwk) return null;
  const good = verifySig('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'));
  if (!good) return null;
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as Record<string, unknown>;
  const sub = str(payload.sub);
  const aud = String(payload.aud ?? '');
  if (!sub || payload.iss !== 'https://appleid.apple.com' || !APPLE_AUDIENCES.includes(aud)) return null;
  if (typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now()) return null;
  // Apple gives the name only the first time, and only to the app (not in the token).
  return { provider: 'apple', sub, name, picture: null };
}
