/** ร่างใบเสร็จบนเว็บ: ไม่มีไฟล์ในเครื่อง เก็บรูปเป็น data URL ไปกับข้อมูลอื่นของแอป (ดู drafts.ts) */
export type { ScanDraft } from './drafts';

const jpeg = (base64: string) => (base64.startsWith('data:') ? base64 : `data:image/jpeg;base64,${base64}`);
export const savePhoto = (_id: string, base64: string): string => jpeg(base64);
export const savePayQr = (base64: string): string => jpeg(base64);
export const readPhoto = async (uri: string): Promise<string> => uri.slice(uri.indexOf(',') + 1);
export const removePhoto = (_uri: string): void => undefined;
export const newDraftId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
