/**
 * What OCR learns, kept as files next to the bills (DATA_DIR, default server/data):
 *   ocr-memory.json            corrected names and confirmed prices (shared/src/ocrMemory.ts)
 *   scans/<scanId>/image.png   the cleaned-up photo that was read
 *   scans/<scanId>/ocr.json    the lines OCR read, with their position in the image
 *   scans/<scanId>/confirmed.json  the items the person kept after checking (ground truth)
 * scripts/export-training.mjs turns scans with confirmed.json into Tesseract training data.
 * OCR_KEEP_SCANS=0 keeps only the memory, no photos.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { learnFromConfirmed, type ConfirmedItem, type OcrLine, type OcrMemory, type ParsedReceipt } from '@bill/shared';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const MEMORY = path.join(DATA_DIR, 'ocr-memory.json');
const SCANS = path.join(DATA_DIR, 'scans');
const KEEP_SCANS = process.env.OCR_KEEP_SCANS !== '0';

let memory: OcrMemory | null = null;
let writing: Promise<void> = Promise.resolve();

export async function getMemory(): Promise<OcrMemory> {
  if (memory) return memory;
  try {
    memory = JSON.parse(await fs.readFile(MEMORY, 'utf8')) as OcrMemory;
  } catch {
    memory = {};
  }
  return memory;
}

async function writeJson(file: string, data: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}

export async function learn(items: ConfirmedItem[]): Promise<number> {
  const next = learnFromConfirmed(await getMemory(), items);
  memory = next;
  writing = writing.then(() => writeJson(MEMORY, next));
  await writing;
  return Object.keys(next).length;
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
