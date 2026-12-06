/**
 * Built-in OCR using Tesseract (tesseract.js, runs inside this Node process — no external OCR site).
 * Languages default to Thai + English; set OCR_LANGS=tha+eng+jpn to also read Japanese menus.
 * The first run downloads the trained language data once and caches it in OCR_CACHE_DIR.
 */
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createWorker, PSM, type Worker } from 'tesseract.js';
import { rowsFromWords, type OcrLine, type OcrWord } from '@bill/shared';

const LANGS = process.env.OCR_LANGS || 'tha+eng';
const CACHE = process.env.OCR_CACHE_DIR || path.resolve(process.cwd(), '.ocr-cache');

let workerPromise: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    mkdirSync(CACHE, { recursive: true });
    workerPromise = (async () => {
      const worker = await createWorker(LANGS, 1, { cachePath: CACHE });
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_COLUMN,
        preserve_interword_spaces: '1',
      });
      return worker;
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

export interface OcrResult {
  text: string;
  lines: OcrLine[];
  confidence: number | null;
  langs: string;
}

interface TLine {
  text: string;
  confidence: number;
  bbox?: OcrWord['bbox'];
}
interface TBlock {
  paragraphs?: { lines?: TLine[] }[];
}

/** One image at a time: a single Tesseract worker is not safe for parallel jobs. */
export function recognize(image: Buffer): Promise<OcrResult> {
  const job = queue.then(async () => {
    const worker = await getWorker();
    const { data } = await worker.recognize(image, {}, { text: true, blocks: true });
    const blocks = (data as unknown as { blocks?: TBlock[] | null }).blocks ?? [];
    const tLines = blocks.flatMap((b) => (b.paragraphs ?? []).flatMap((p) => p.lines ?? []));
    // Tesseract sometimes puts the price column in its own block, separating "1 x ชาเขียว" from
    // its "39.00". Put Tesseract's lines that sit at the same height back into one row. Whole lines,
    // not single words: Thai words come back in tiny pieces with their vowel marks split off.
    const units = tLines
      .filter((l) => l.bbox)
      .map((l) => ({ text: l.text.replace(/\n$/, ''), confidence: Math.round(l.confidence), bbox: l.bbox! }));
    let lines: OcrLine[] =
      units.length === tLines.length && units.length
        ? rowsFromWords(units)
        : tLines.map((l) => ({ text: l.text.replace(/\n$/, ''), confidence: Math.round(l.confidence) }));
    if (!lines.length) {
      lines = (data.text ?? '').split(/\r?\n/).map((text) => ({ text }));
    }
    lines = lines.filter((l) => l.text.trim() !== '');
    if (process.env.OCR_DEBUG !== '0') {
      // Last OCR text, for checking what Tesseract actually read (send this file when a receipt parses badly).
      writeFileSync(path.join(CACHE, 'last-ocr.txt'), lines.map((l) => `${l.confidence ?? ''}\t${l.text}`).join('\n'));
    }
    return {
      text: data.text ?? '',
      lines,
      confidence: typeof data.confidence === 'number' ? Math.round(data.confidence) : null,
      langs: LANGS,
    };
  });
  queue = job.catch(() => undefined);
  return job;
}

export async function shutdownOcr() {
  if (workerPromise) {
    const w = await workerPromise.catch(() => null);
    await w?.terminate();
    workerPromise = null;
  }
}
