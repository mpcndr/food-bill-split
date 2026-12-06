/**
 * Rebuild receipt rows from OCR lines (or words) by position.
 *
 * Tesseract often reads the price column of a receipt as a separate block, so "1 x ชาเขียว" and
 * "39.00" come back as different lines, far apart. A receipt row is everything at the same height:
 * group words whose vertical centres line up, then read each row left to right.
 */
import type { OcrLine } from './receiptParser.ts';

export interface OcrWord {
  text: string;
  confidence?: number | null;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

interface Row {
  words: OcrWord[];
  cy: number;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

export function rowsFromWords(input: OcrWord[]): OcrLine[] {
  const words = input.filter((w) => w.text.trim() !== '' && w.bbox && w.bbox.y1 > w.bbox.y0);
  if (!words.length) return [];
  // Thai marks above and below make some boxes taller: use the median height as the row height.
  const h = median(words.map((w) => w.bbox.y1 - w.bbox.y0)) || 1;
  const cy = (w: OcrWord) => (w.bbox.y0 + w.bbox.y1) / 2;

  const rows: Row[] = [];
  for (const w of [...words].sort((a, b) => cy(a) - cy(b))) {
    const c = cy(w);
    // nearest row in height, and no word already sitting at the same x (that would be the row below)
    let best: Row | null = null;
    for (const r of rows) {
      if (Math.abs(r.cy - c) > h * 0.55) continue;
      if (r.words.some((o) => Math.min(o.bbox.x1, w.bbox.x1) - Math.max(o.bbox.x0, w.bbox.x0) > (w.bbox.x1 - w.bbox.x0) * 0.5)) continue;
      if (!best || Math.abs(r.cy - c) < Math.abs(best.cy - c)) best = r;
    }
    if (best) {
      best.words.push(w);
      best.cy = best.words.reduce((s, o) => s + cy(o), 0) / best.words.length;
    } else rows.push({ words: [w], cy: c });
  }

  return rows
    .sort((a, b) => a.cy - b.cy)
    .map((r) => {
      const ws = r.words.sort((a, b) => a.bbox.x0 - b.bbox.x0);
      let text = '';
      ws.forEach((w, i) => {
        if (i > 0) {
          const gap = w.bbox.x0 - ws[i - 1].bbox.x1;
          // a wide gap is the space between the name and the price column: keep it visible
          text += gap > h * 1.5 ? '    ' : ' ';
        }
        text += w.text.trim();
      });
      const confs = ws.map((w) => w.confidence).filter((c): c is number => typeof c === 'number');
      const bbox = {
        x0: Math.min(...ws.map((w) => w.bbox.x0)),
        y0: Math.min(...ws.map((w) => w.bbox.y0)),
        x1: Math.max(...ws.map((w) => w.bbox.x1)),
        y1: Math.max(...ws.map((w) => w.bbox.y1)),
      };
      return confs.length ? { text, confidence: Math.round(confs.reduce((a, b) => a + b, 0) / confs.length), bbox } : { text, bbox };
    });
}
