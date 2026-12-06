/**
 * Built-in OCR using Tesseract (tesseract.js, runs inside this Node process — no external OCR site).
 * Languages default to Thai + English; set OCR_LANGS=tha+eng+jpn to also read Japanese menus.
 * The first run downloads the trained language data once and caches it in OCR_CACHE_DIR.
 */
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createWorker, PSM, type Worker } from 'tesseract.js';
import { parseReceiptText, receiptCheck, rowsFromWords, type OcrLine, type OcrWord, type ParsedReceipt } from '@bill/shared';

const LANGS = process.env.OCR_LANGS || 'tha+eng';
const CACHE = process.env.OCR_CACHE_DIR || path.resolve(process.cwd(), '.ocr-cache');

let workerPromise: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    mkdirSync(CACHE, { recursive: true });
    workerPromise = (async () => {
      const worker = await createWorker(LANGS, 1, { cachePath: CACHE });
      await worker.setParameters({ preserve_interword_spaces: '1' });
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
  /** Page layout mode the text was read with. */
  mode: 'column' | 'sparse';
}

interface TLine {
  text: string;
  confidence: number;
  bbox?: OcrWord['bbox'];
}
interface TBlock {
  paragraphs?: { lines?: TLine[] }[];
}

/**
 * One image at a time: a single Tesseract worker is not safe for parallel jobs.
 * mode "column" reads the receipt as one column of text; "sparse" finds text anywhere on the image,
 * which catches what "column" drops on some photos: the "1 x" at the left, the price column at the
 * right and lines like "รวมทั้งสิ้น      682.00" whose two halves sit far apart.
 */
export function recognize(image: Buffer, mode: OcrResult['mode'] = 'column'): Promise<OcrResult> {
  const job = queue.then(async () => {
    const worker = await getWorker();
    await worker.setParameters({ tessedit_pageseg_mode: mode === 'sparse' ? PSM.SPARSE_TEXT : PSM.SINGLE_COLUMN });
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
      writeFileSync(path.join(CACHE, `last-ocr${mode === 'sparse' ? '-sparse' : ''}.txt`), lines.map((l) => `${l.confidence ?? ''}\t${l.text}`).join('\n'));
    }
    return {
      text: data.text ?? '',
      lines,
      confidence: typeof data.confidence === 'number' ? Math.round(data.confidence) : null,
      langs: LANGS,
      mode,
    };
  });
  queue = job.catch(() => undefined);
  return job;
}

/** How good a read is: priced items, and whether they add up to the receipt's total. */
function score(r: ParsedReceipt): number {
  if (r.notReceipt) return -1;
  const priced = r.items.filter((i) => (i.lineTotal ?? 0) > 0).length;
  const adds = r.total.value !== null && Math.abs(receiptCheck(r).gap ?? 1) < 0.01 ? 5 : 0;
  return priced + adds;
}

/**
 * Read a receipt photo: the column layout first, and when that looks incomplete (no total, items
 * missing their prices, or a sum that doesn't match) a second sparse read; the better one wins.
 */
export async function readReceipt(image: Buffer): Promise<{ ocr: OcrResult; parsed: ParsedReceipt }> {
  const first = await recognize(image, 'column');
  const firstParsed = parseReceiptText(first.lines);
  const unpriced = firstParsed.items.filter((i) => !i.lineTotal).length;
  const good = !firstParsed.notReceipt && firstParsed.total.value !== null && unpriced === 0 && Math.abs(receiptCheck(firstParsed).gap ?? 1) < 0.01;
  if (good) return { ocr: first, parsed: firstParsed };
  const second = await recognize(image, 'sparse');
  const secondParsed = parseReceiptText(second.lines);
  return score(secondParsed) > score(firstParsed) ? { ocr: second, parsed: secondParsed } : { ocr: first, parsed: firstParsed };
}

export async function shutdownOcr() {
  if (workerPromise) {
    const w = await workerPromise.catch(() => null);
    await w?.terminate();
    workerPromise = null;
  }
}
