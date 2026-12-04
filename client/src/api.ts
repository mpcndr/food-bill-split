import type { Bill, ImportResult, OcrLine, ParsedReceipt } from '@bill/shared';

export interface OcrResponse {
  ocr: { text: string; lines: OcrLine[]; confidence: number | null; langs: string };
  parsed: ParsedReceipt;
}

export interface BillSummary {
  id: string;
  title: string;
  restaurant: string;
  date: string;
  people: number;
  items: number;
  updatedAt: string;
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error + (body.details ? `: ${body.details.join(', ')}` : '');
    } catch {
      /* not json */
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export async function ocrImage(image: Blob): Promise<OcrResponse> {
  const fd = new FormData();
  fd.append('image', image, 'receipt.png');
  return json(await fetch('/api/ocr', { method: 'POST', body: fd }));
}

export async function parseText(text: string): Promise<{ parsed: ParsedReceipt }> {
  return json(
    await fetch('/api/ocr/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    }),
  );
}

export async function importFile(file: File): Promise<ImportResult> {
  const fd = new FormData();
  fd.append('file', file, file.name);
  return json(await fetch('/api/import', { method: 'POST', body: fd }));
}

export async function exportBill(bill: Bill, format: 'xlsx' | 'csv'): Promise<void> {
  const res = await fetch(`/api/export?format=${format}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bill }),
  });
  if (!res.ok) await json(res);
  const blob = await res.blob();
  const name = [bill.title, bill.restaurant, bill.date].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g, '-') || 'bill';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Anonymous session from the server; the server signs it and decides all permissions. */
let sessionPromise: Promise<string> | null = null;
function session(): Promise<string> {
  if (!sessionPromise) {
    const saved = localStorage.getItem('khotan:token');
    sessionPromise = saved
      ? Promise.resolve(saved)
      : fetch('/api/session', { method: 'POST' })
          .then((r) => json<{ token: string }>(r))
          .then(({ token }) => {
            localStorage.setItem('khotan:token', token);
            return token;
          });
    sessionPromise.catch(() => (sessionPromise = null));
  }
  return sessionPromise;
}
async function authed(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await session();
  const res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
  if (res.status === 401) {
    localStorage.removeItem('khotan:token');
    sessionPromise = null;
  }
  return res;
}

export const listBills = async () => json<BillSummary[]>(await authed('/api/bills'));
export const getBill = async (id: string) => (await json<{ bill: Bill }>(await authed(`/api/bills/${encodeURIComponent(id)}`))).bill;
export const saveBill = async (bill: Bill) =>
  (
    await json<{ bill: Bill }>(
      await authed(`/api/bills/${encodeURIComponent(bill.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bill),
      }),
    )
  ).bill;
export const deleteBill = async (id: string) => {
  const res = await authed(`/api/bills/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) await json(res);
};
