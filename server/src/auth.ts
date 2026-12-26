/**
 * Device sessions. Every device starts anonymous; signing in (accounts.ts) swaps its token for the account's.
 * POST /api/session issues a random user id and a token signed with a server secret (HMAC-SHA256).
 * Every bill request must carry `Authorization: Bearer <token>`; the user id comes only from a token
 * the server signed — never from the request body, a header the client chose, or the bill itself.
 */
import { API_CODE } from '@bill/shared';
import { fail } from './reply.ts';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');

function loadSecret(): Buffer {
  const given = process.env.SESSION_SECRET;
  // "hex:<...>": the bytes of an existing session-secret file, so tokens already on phones keep working (npm run cloud:init)
  if (given?.startsWith('hex:')) {
    const secret = Buffer.from(given.slice(4), 'hex');
    if (secret.length < 32) throw new Error('SESSION_SECRET แบบ hex: ต้องยาวอย่างน้อย 32 ไบต์');
    return secret;
  }
  if (given) return Buffer.from(given);
  // On Cloud Run (K_SERVICE) files disappear with the instance: a secret made up here would sign everyone out each time.
  if (process.env.K_SERVICE) throw new Error('ต้องตั้ง SESSION_SECRET บนคลาวด์');
  const file = path.join(DATA_DIR, 'session-secret');
  try {
    return Buffer.from(readFileSync(file, 'utf8').trim(), 'hex');
  } catch {
    const secret = randomBytes(32);
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(file, secret.toString('hex'), { mode: 0o600 });
    return secret;
  }
}

const SECRET = loadSecret();
/** Our signature under a text. Start the text with what it is for, so one can never stand in for another. */
export const signText = (text: string) => createHmac('sha256', SECRET).update(text).digest('base64url');
const sign = (userId: string) => createHmac('sha256', SECRET).update(userId).digest('base64url');

export function issueSession(): { userId: string; token: string } {
  return sessionFor(`u_${randomUUID()}`);
}

/** A token for a known user id (after sign-in picked the account). */
export function sessionFor(userId: string): { userId: string; token: string } {
  return { userId, token: `${userId}.${sign(userId)}` };
}

export function verifyToken(token: string | undefined): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const userId = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(userId));
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
}

/**
 * The web version keeps its token in localStorage, which Safari empties after 7 days without a visit. This cookie, readable
 * only by the server, gives the same person back. The phone app doesn't use it (it has its own storage and sign-out).
 */
const COOKIE = 'khotan_session';
export function webSession(req: Request, res: Response): { userId: string; token: string } {
  const old = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.get('cookie') ?? '')?.[1];
  const userId = verifyToken(old && decodeURIComponent(old));
  const session = userId ? sessionFor(userId) : issueSession();
  res.cookie(COOKIE, session.token, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api/session', maxAge: 365 * 86_400_000 });
  return session;
}

declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
  }
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  const m = /^Bearer\s+(.+)$/i.exec(req.get('authorization') ?? '');
  const userId = verifyToken(m?.[1]);
  if (!userId) return fail(res, 401, API_CODE.UNAUTHORIZED, 'ต้องเข้าสู่ระบบก่อน (session ไม่ถูกต้อง)');
  req.userId = userId;
  next();
}
