/**
 * ร่างใบเสร็จ: ถ่ายเก็บไว้ก่อน ยังไม่ต้องตรวจหรือแก้ เก็บรูปไว้ในเครื่อง (ไม่ต้องต่อเซิร์ฟเวอร์)
 * และเก็บผลที่อ่านได้ไว้ด้วยถ้าอ่านเสร็จแล้ว กลับมาเปิดจากหน้าบิลได้ทีหลัง
 */
import { Directory, File, Paths } from 'expo-file-system';
import type { ParsedReceipt } from '@bill/shared';

export interface ScanDraft {
  id: string;
  billId: string;
  createdAt: number;
  /** รูปในเครื่อง (file://) */
  photo: string;
  /** ผลที่อ่านได้และที่แก้ไว้แล้ว ยังไม่ได้อ่าน = null */
  review: ParsedReceipt | null;
  /** id ของการอ่านบนเซิร์ฟเวอร์ ใช้ส่งรายการที่ยืนยันแล้วกลับไปสอน OCR */
  scanId?: string | null;
}

function folder(): Directory {
  const dir = new Directory(Paths.document, 'receipt-drafts');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** เขียนรูปลงเครื่อง คืนที่อยู่ไฟล์ */
export function savePhoto(id: string, base64: string): string {
  const file = new File(folder(), `${id}.jpg`);
  if (file.exists) file.delete();
  file.create();
  file.write(base64, { encoding: 'base64' });
  return file.uri;
}

/** รูป QR รับเงินจากแอปธนาคารของเรา (ไม่มียอดในตัว) เก็บไว้ในเครื่อง */
export function savePayQr(base64: string): string {
  const file = new File(folder(), `pay-qr-${Date.now().toString(36)}.jpg`);
  file.create();
  file.write(base64, { encoding: 'base64' });
  return file.uri;
}

export async function readPhoto(uri: string): Promise<string> {
  return new File(uri).base64();
}

export function removePhoto(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // already gone
  }
}

export const newDraftId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
