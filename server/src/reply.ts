/** Every JSON reply goes through here: { code, message, data } (see shared/src/apiResponse.ts). */
import type { Response } from 'express';
import { API_CODE, type ApiCode } from '@bill/shared';

export function ok<T>(res: Response, data: T, opts: { status?: number; code?: ApiCode; message?: string } = {}): void {
  res.status(opts.status ?? 200).json({ code: opts.code ?? API_CODE.OK, message: opts.message ?? 'ok', data });
}

export function fail(res: Response, status: number, code: ApiCode, message: string, data: unknown = null): void {
  res.status(status).json({ code, message, data });
}
