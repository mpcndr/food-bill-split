/**
 * Reading receipt photos.
 *
 * 1. prepare(): crop to the paper (no table wood grain), grayscale, stretch contrast, sharpen, resize
 * 2. read with the chosen engine:
 *    - Tesseract (tesseract.js, inside this process, free). Column layout first, a second "sparse"
 *      read when the first looks incomplete; the better parse wins.
 *    - Google Cloud Vision, when GOOGLE_VISION_API_KEY is set (OCR_PROVIDER=auto|google|tesseract).
 *      Much better at Thai; costs per image and sends the photo to Google. Falls back to Tesseract.
 * 3. parse, then apply what people taught it (ocrMemory: corrected names, confirmed prices)
 * 4. keep the scan for training (OCR_KEEP_SCANS=0 to turn off), see docs/ocr.md
 *
 * Tesseract languages: OCR_LANGS (default tha+eng). A trained model: put <name>.traineddata in
 * OCR_LANG_PATH (with tha and eng) and set OCR_LANGS=<name>+eng.
 */
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { createWorker, PSM, type Worker } from 'tesseract.js';
import {
  applyMemory,
  findPaper,
  parseReceiptText,
  receiptCheck,
  rowsFromWords,
  visionToLines,
  type OcrLine,
  type OcrWord,
  type ParsedReceipt,
  type VisionAnnotateResponse,
} from '@bill/shared';
import { getMemory, saveScan } from './ocrStore.ts';

const LANGS = process.env.OCR_LANGS || 'tha+eng';
const LANG_PATH = process.env.OCR_LANG_PATH || '';
const CACHE = process.env.OCR_CACHE_DIR || path.resolve(process.cwd(), '.ocr-cache');
const VISION_KEY = process.env.GOOGLE_VISION_API_KEY || '';
const PROVIDER = (process.env.OCR_PROVIDER || 'auto').toLowerCase();

export type OcrProvider = 'tesseract' | 'google';

export interface OcrResult {
  text: string;
  lines: OcrLine[];
  confidence: number | null;
  langs: string;
  /** Page layout the text was read with (Tesseract), or "document" (Vision). */
  mode: 'column' | 'sparse' | 'document';
  provider: OcrProvider;
  /** Paper found and the table cut off before reading */
  cropped: boolean;
  /** Id to send back with /api/ocr/feedback after the user confirms. null when scans aren't kept. */
  scanId: string | null;
}

// ── 1. Clean up the photo ───────────────────────────────────────────

export async function prepare(image: Buffer): Promise<{ image: Buffer; cropped: boolean }> {
  if (process.env.OCR_PREPROCESS === '0') return { image, cropped: false };
  try {
    // apply EXIF orientation once, so every step sees the same pixels
    const upright = await sharp(image, { failOn: 'none' }).rotate().toBuffer();
    const meta = await sharp(upright).metadata();
    const W = meta.width ?? 0;
    const H = meta.height ?? 0;
    if (!W || !H) return { image, cropped: false };

    const small = await sharp(upright).grayscale().resize({ width: 200 }).raw().toBuffer({ resolveWithObject: true });
    const rect = findPaper(new Uint8Array(small.data), small.info.width, small.info.height);
    let pipe = sharp(upright);
    if (rect) {
      const s = W / small.info.width;
      const left = Math.max(0, Math.floor(rect.x * s));
      const top = Math.max(0, Math.floor(rect.y * s));
      pipe = pipe.extract({
        left,
        top,
        width: Math.min(W - left, Math.ceil(rect.width * s)),
        height: Math.min(H - top, Math.ceil(rect.height * s)),
      });
    }
    const width = Math.round(Math.max(1200, Math.min(1800, rect ? rect.width * (W / small.info.width) : W)));
    const out = await pipe.grayscale().normalise({ lower: 1, upper: 99 }).sharpen({ sigma: 1 }).resize({ width }).png().toBuffer();
    return { image: out, cropped: !!rect };
  } catch (err) {
    console.warn('prepare: using the photo as is', err);
    return { image, cropped: false };
  }
}

// ── 2a. Tesseract ───────────────────────────────────────────────────

let workerPromise: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    mkdirSync(CACHE, { recursive: true });
    workerPromise = (async () => {
      const worker = await createWorker(LANGS, 1, LANG_PATH ? { cachePath: CACHE, langPath: LANG_PATH, gzip: false } : { cachePath: CACHE });
      await worker.setParameters({ preserve_interword_spaces: '1' });
      return worker;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

interface TLine {
  text: string;
  confidence: number;
  bbox?: OcrWord['bbox'];
}
interface TBlock {
  paragraphs?: { lines?: TLine[] }[];
}

function writeDebug(name: string, lines: OcrLine[]) {
  if (process.env.OCR_DEBUG === '0') return;
  try {
    mkdirSync(CACHE, { recursive: true });
    // what the engine actually read, for checking (send these files when a receipt parses badly)
    writeFileSync(path.join(CACHE, name), lines.map((l) => `${l.confidence ?? ''}\t${l.text}`).join('\n'));
  } catch {
    // debugging only
  }
}

/**
 * One image at a time: a single Tesseract worker is not safe for parallel jobs.
 * "column" reads the receipt as one column; "sparse" finds text anywhere, which catches the "1 x"
 * and price columns and "รวมทั้งสิ้น      682.00" lines that "column" drops on some photos.
 */
export function recognize(image: Buffer, mode: 'column' | 'sparse' = 'column'): Promise<Omit<OcrResult, 'cropped' | 'scanId'>> {
  const job = queue.then(async () => {
    const worker = await getWorker();
    await worker.setParameters({ tessedit_pageseg_mode: mode === 'sparse' ? PSM.SPARSE_TEXT : PSM.SINGLE_COLUMN });
    const { data } = await worker.recognize(image, {}, { text: true, blocks: true });
    const blocks = (data as unknown as { blocks?: TBlock[] | null }).blocks ?? [];
    const tLines = blocks.flatMap((b) => (b.paragraphs ?? []).flatMap((p) => p.lines ?? []));
    // Lines at the same height go back into one row (a price column read as its own block).
    // Whole lines, not words: Thai words come back in tiny pieces with their vowel marks split off.
    const units = tLines.filter((l) => l.bbox).map((l) => ({ text: l.text.replace(/\n$/, ''), confidence: Math.round(l.confidence), bbox: l.bbox! }));
    let lines: OcrLine[] =
      units.length && units.length === tLines.length
        ? rowsFromWords(units)
        : tLines.map((l) => ({ text: l.text.replace(/\n$/, ''), confidence: Math.round(l.confidence) }));
    if (!lines.length) lines = (data.text ?? '').split(/\r?\n/).map((text) => ({ text }));
    lines = lines.filter((l) => l.text.trim() !== '');
    writeDebug(`last-ocr${mode === 'sparse' ? '-sparse' : ''}.txt`, lines);
    return {
      text: data.text ?? '',
      lines,
      confidence: typeof data.confidence === 'number' ? Math.round(data.confidence) : null,
      langs: LANGS,
      mode,
      provider: 'tesseract' as const,
    };
  });
  queue = job.catch(() => undefined);
  return job;
}

// ── 2b. Google Cloud Vision ─────────────────────────────────────────

async function recognizeVision(image: Buffer): Promise<Omit<OcrResult, 'cropped' | 'scanId'>> {
  const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(VISION_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requests: [{ image: { content: image.toString('base64') }, features: [{ type: 'DOCUMENT_TEXT_DETECTION' }], imageContext: { languageHints: ['th', 'en'] } }],
    }),
    signal: AbortSignal.timeout(20000),
  });
  const body = (await res.json().catch(() => ({}))) as VisionAnnotateResponse & { error?: { message?: string } };
  if (!res.ok) throw new Error(body.error?.message ?? `Vision ${res.status}`);
  const lines = visionToLines(body);
  writeDebug('last-ocr-vision.txt', lines);
  const confs = lines.map((l) => l.confidence).filter((c): c is number => typeof c === 'number');
  return {
    text: lines.map((l) => l.text).join('\n'),
    lines,
    confidence: confs.length ? Math.round(confs.reduce((a, b) => a + b, 0) / confs.length) : null,
    langs: 'th+en',
    mode: 'document',
    provider: 'google',
  };
}

export function activeProvider(): OcrProvider {
  if (PROVIDER === 'tesseract') return 'tesseract';
  return VISION_KEY ? 'google' : 'tesseract';
}

// ── 3. Read a receipt ───────────────────────────────────────────────

/** How good a parse is: priced items, and whether they add up to the receipt's total. */
function score(r: ParsedReceipt): number {
  if (r.notReceipt) return -1;
  const priced = r.items.filter((i) => (i.lineTotal ?? 0) > 0).length;
  const adds = r.total.value !== null && Math.abs(receiptCheck(r).gap ?? 1) < 0.01 ? 5 : 0;
  return priced + adds;
}

const complete = (r: ParsedReceipt) =>
  !r.notReceipt && r.total.value !== null && r.items.every((i) => i.lineTotal) && Math.abs(receiptCheck(r).gap ?? 1) < 0.01;

async function readWithTesseract(image: Buffer) {
  const first = await recognize(image, 'column');
  const firstParsed = parseReceiptText(first.lines);
  if (complete(firstParsed)) return { ocr: first, parsed: firstParsed };
  const second = await recognize(image, 'sparse');
  const secondParsed = parseReceiptText(second.lines);
  return score(secondParsed) > score(firstParsed) ? { ocr: second, parsed: secondParsed } : { ocr: first, parsed: firstParsed };
}

export async function readReceipt(photo: Buffer): Promise<{ ocr: OcrResult; parsed: ParsedReceipt }> {
  const { image, cropped } = await prepare(photo);
  let result: { ocr: Omit<OcrResult, 'cropped' | 'scanId'>; parsed: ParsedReceipt } | null = null;
  if (activeProvider() === 'google') {
    try {
      const ocr = await recognizeVision(image);
      result = { ocr, parsed: parseReceiptText(ocr.lines) };
    } catch (err) {
      console.warn('Google Vision failed, using Tesseract:', err instanceof Error ? err.message : err);
    }
  }
  result ??= await readWithTesseract(image);
  const parsed = applyMemory(result.parsed, await getMemory());
  const scanId = await saveScan(image, result.ocr.lines, parsed, result.ocr.provider).catch(() => null);
  return { ocr: { ...result.ocr, cropped, scanId }, parsed };
}

export async function shutdownOcr() {
  if (workerPromise) {
    const w = await workerPromise.catch(() => null);
    await w?.terminate();
    workerPromise = null;
  }
}
