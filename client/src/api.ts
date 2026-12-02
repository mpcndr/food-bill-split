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

export const listBills = async () => json<BillSummary[]>(await fetch('/api/bills'));
export const getBill = async (id: string) => json<Bill>(await fetch(`/api/bills/${encodeURIComponent(id)}`));
export const saveBill = async (bill: Bill) =>
  json<Bill>(
    await fetch(`/api/bills/${encodeURIComponent(bill.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bill),
    }),
  );
export const deleteBill = async (id: string) => {
  const res = await fetch(`/api/bills/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) await json(res);
};
