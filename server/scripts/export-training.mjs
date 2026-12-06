#!/usr/bin/env node
/**
 * Turn checked scans into Tesseract training data (tesstrain "ground truth" format):
 *   <out>/<scan>_<n>.png      one receipt line, cut from the cleaned-up photo
 *   <out>/<scan>_<n>.gt.txt   what that line really says (from the items the person confirmed)
 *
 *   npm run train:export -w @bill/server [-- <outDir>]      (default: server/data/training/ground-truth)
 *
 * Only lines we are sure about: the OCR line is found, the misread name is in it, and the line has no
 * extra junk chunks. See docs/ocr.md for training and using the model.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const SCANS = path.join(DATA_DIR, 'scans');
const OUT = path.resolve(process.argv[2] || path.join(DATA_DIR, 'training', 'ground-truth'));

const PRICE = /(\d{1,3}(?:,\d{3})*|\d+)\s?[.,]\s?\d{2}(?!.*\d)/;

/** The line as it should have been read: misread name → kept name, misread price → kept price. */
export function groundTruth(raw, ocrName, item) {
  const text = raw.trim();
  if (!ocrName || !text.includes(ocrName)) return null;
  // more than one wide gap = junk chunks around the line: not safe to label
  if ((text.match(/\s{3,}/g) ?? []).length > 1) return null;
  let gt = text.replace(ocrName, item.name);
  if (item.lineTotal !== null && item.lineTotal !== undefined) {
    if (!PRICE.test(gt)) return null;
    gt = gt.replace(PRICE, item.lineTotal.toFixed(2));
  }
  return gt.replace(/\s+/g, ' ').trim();
}

async function main() {
  let dirs = [];
  try {
    dirs = await fs.readdir(SCANS);
  } catch {
    console.error(`ยังไม่มีรูปที่เก็บไว้ (${SCANS}) สแกนแล้วกด "ใช้รายการนี้" ในแอปก่อน`);
    process.exit(1);
  }
  await fs.mkdir(OUT, { recursive: true });
  let lines = 0;
  let scans = 0;
  for (const id of dirs) {
    const dir = path.join(SCANS, id);
    const read = async (f) => JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
    let ocr, confirmed;
    try {
      [ocr, confirmed] = await Promise.all([read('ocr.json'), read('confirmed.json')]);
    } catch {
      continue; // not checked yet
    }
    const image = sharp(path.join(dir, 'image.png'));
    const { width, height } = await image.metadata();
    let n = 0;
    for (const item of confirmed.items) {
      // the parsed item OCR produced for this name, then the OCR line it came from
      const parsed = ocr.items.find((p) => (p.ocrName ?? p.name) === item.ocrName);
      if (!parsed) continue;
      const line = ocr.lines.find((l) => l.bbox && l.text.trim() === parsed.raw.trim());
      if (!line) continue;
      const gt = groundTruth(line.text, item.ocrName, item);
      if (!gt) continue;
      const pad = 6;
      const left = Math.max(0, Math.floor(line.bbox.x0 - pad));
      const top = Math.max(0, Math.floor(line.bbox.y0 - pad));
      const box = {
        left,
        top,
        width: Math.min(width - left, Math.ceil(line.bbox.x1 - line.bbox.x0 + pad * 2)),
        height: Math.min(height - top, Math.ceil(line.bbox.y1 - line.bbox.y0 + pad * 2)),
      };
      if (box.width < 10 || box.height < 8) continue;
      const name = `${id}_${String(++n).padStart(3, '0')}`;
      await sharp(path.join(dir, 'image.png')).extract(box).png().toFile(path.join(OUT, `${name}.png`));
      await fs.writeFile(path.join(OUT, `${name}.gt.txt`), `${gt}\n`);
      lines++;
    }
    if (n) scans++;
  }
  console.log(`ได้ ${lines} บรรทัด จาก ${scans} ใบ → ${OUT}`);
  if (lines < 500) console.log('ควรมีอย่างน้อยหลักร้อยถึงพันบรรทัดก่อนเทรน (docs/ocr.md)');
}

if (import.meta.url === `file://${process.argv[1]}`) main();
