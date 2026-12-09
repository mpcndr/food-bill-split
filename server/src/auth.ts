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
  if (process.env.SESSION_SECRET) return Buffer.from(process.env.SESSION_SECRET);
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
