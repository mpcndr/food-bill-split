/**
 * What OCR learns:
 *   Postgres app_state 'ocr_memory'  corrected names and confirmed prices (shared/src/ocrMemory.ts)
 * and as files in DATA_DIR (default server/data):
 *   scans/<scanId>/image.png   the cleaned-up photo that was read
 *   scans/<scanId>/ocr.json    the lines OCR read, with their position in the image
 *   scans/<scanId>/confirmed.json  the items the person kept after checking (ground truth)
 * scripts/export-training.mjs turns scans with confirmed.json into Tesseract training data.
 * OCR_KEEP_SCANS=0 keeps only the memory, no photos.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { db, tx } from './db.ts';
import { learnFromConfirmed, type ConfirmedItem, type OcrLine, type OcrMemory, type ParsedReceipt } from '@bill/shared';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const SCANS = path.join(DATA_DIR, 'scans');
const KEEP_SCANS = process.env.OCR_KEEP_SCANS !== '0';

const KEY = 'ocr_memory';

export async function getMemory(): Promise<OcrMemory> {
  const { rows } = await db().query<{ value: OcrMemory }>('SELECT value FROM kt_app_state WHERE key = $1', [KEY]);
  return rows[0]?.value ?? {};
}

async function writeJson(file: string, data: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}

export async function learn(items: ConfirmedItem[]): Promise<number> {
  return tx(async (c) => {
    // Lock the row so two people confirming at once both get learned.
    await c.query(`INSERT INTO kt_app_state (key, value) VALUES ($1, '{}') ON CONFLICT (key) DO NOTHING`, [KEY]);
    const { rows } = await c.query<{ value: OcrMemory }>('SELECT value FROM kt_app_state WHERE key = $1 FOR UPDATE', [KEY]);
    const next = learnFromConfirmed(rows[0]?.value ?? {}, items);
    await c.query('UPDATE kt_app_state SET value = $2, updated_at = now() WHERE key = $1', [KEY, next]);
    return Object.keys(next).length;
  });
}

const SCAN_ID = /^s_[0-9a-f-]{36}$/;

export async function saveScan(image: Buffer, lines: OcrLine[], parsed: ParsedReceipt, provider: string): Promise<string | null> {
  if (!KEEP_SCANS) return null;
  const id = `s_${randomUUID()}`;
  const dir = path.join(SCANS, id);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'image.png'), image);
  await writeJson(path.join(dir, 'ocr.json'), { createdAt: new Date().toISOString(), provider, lines, items: parsed.items });
  return id;
}

/** The person checked the scan: these are the right items. Returns false for an unknown scan id. */
export async function saveConfirmed(scanId: string | null, items: ConfirmedItem[]): Promise<boolean> {
  if (!scanId || !KEEP_SCANS) return false;
  if (!SCAN_ID.test(scanId)) return false;
  const dir = path.join(SCANS, scanId);
  try {
    await fs.access(dir);
  } catch {
    return false;
  }
  await writeJson(path.join(dir, 'confirmed.json'), { confirmedAt: new Date().toISOString(), items });
  return true;
}
