/**
 * At most `max` requests per address in `windowMs`. Reading a photo costs money (Google Vision) and CPU, and the
 * address of a hosted server is open to everyone. Counted in memory: enough for the single instance we run.
 */
import type { NextFunction, Request, Response } from 'express';
import { API_CODE } from '@bill/shared';
import { fail } from './reply.ts';

export function rateLimit(max: number, windowMs: number, message: string) {
  const seen = new Map<string, { count: number; until: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (seen.size > 5000) for (const [k, v] of seen) if (v.until < now) seen.delete(k);
    const key = req.ip ?? '?';
    let s = seen.get(key);
    if (!s || s.until < now) seen.set(key, (s = { count: 0, until: now + windowMs }));
    if (++s.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((s.until - now) / 1000)));
      return fail(res, 429, API_CODE.TOO_MANY, message);
    }
    next();
  };
}
