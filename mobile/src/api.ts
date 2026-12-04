import type { ParsedReceipt } from '@bill/shared';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

/**
 * ส่งรูปใบเสร็จให้เซิร์ฟเวอร์อ่านด้วย OCR (server/src/ocr.ts)
 * ส่งเป็น base64 JSON เพราะ fetch ของ Expo ไม่รองรับ FormData แบบ { uri, name, type } ของ React Native
 */
export async function ocrReceipt(base64: string, mimeType = 'image/jpeg'): Promise<ParsedReceipt> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/ocr/base64`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64, mimeType }),
    });
  } catch {
    throw new Error(`ต่อเซิร์ฟเวอร์ไม่ได้ (${API_URL}) — เช็กว่า server รันอยู่ และมือถืออยู่ Wi-Fi เดียวกับคอม`);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `เซิร์ฟเวอร์ตอบ ${res.status}`);
  return (body as { parsed: ParsedReceipt }).parsed;
}
