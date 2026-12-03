import type { ParsedReceipt } from '@bill/shared';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

/** ส่งรูปใบเสร็จให้เซิร์ฟเวอร์อ่านด้วย OCR (server/src/ocr.ts) */
export async function ocrReceipt(uri: string, mimeType = 'image/jpeg'): Promise<ParsedReceipt> {
  const fd = new FormData();
  // React Native's FormData accepts { uri, name, type } objects for files.
  fd.append('image', { uri, name: 'receipt.jpg', type: mimeType } as unknown as Blob);
  const res = await fetch(`${API_URL}/api/ocr`, { method: 'POST', body: fd });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `เซิร์ฟเวอร์ตอบ ${res.status}`);
  return (body as { parsed: ParsedReceipt }).parsed;
}
