/**
 * Google Cloud Vision (DOCUMENT_TEXT_DETECTION) → OCR lines for the receipt parser.
 * Vision gives words made of symbols, each symbol saying whether a space or a line break follows.
 * Lines are rebuilt from those breaks, then rows from positions (ocrRows.ts) so a price column that
 * Vision read as a separate block lands back on its item's row.
 */
import type { OcrLine } from './receiptParser.ts';
import { rowsFromWords, type OcrWord } from './ocrRows.ts';

interface Vertex {
  x?: number;
  y?: number;
}
interface VSymbol {
  text?: string;
  property?: { detectedBreak?: { type?: string } };
}
interface VWord {
  symbols?: VSymbol[];
  boundingBox?: { vertices?: Vertex[] };
  confidence?: number;
}
export interface VisionAnnotateResponse {
  responses?: {
    error?: { message?: string };
    fullTextAnnotation?: { pages?: { blocks?: { paragraphs?: { words?: VWord[] }[] }[] }[] };
  }[];
}

const box = (v: Vertex[] = []) => {
  const xs = v.map((p) => p.x ?? 0);
  const ys = v.map((p) => p.y ?? 0);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};

export function visionToLines(res: VisionAnnotateResponse): OcrLine[] {
  const r = res.responses?.[0];
  if (r?.error) throw new Error(r.error.message ?? 'Vision error');
  const units: OcrWord[] = [];
  for (const page of r?.fullTextAnnotation?.pages ?? []) {
    for (const block of page.blocks ?? []) {
      for (const para of block.paragraphs ?? []) {
        let text = '';
        let b: OcrWord['bbox'] | null = null;
        const confs: number[] = [];
        const flush = () => {
          if (text.trim() && b) {
            const c = confs.length ? Math.round((confs.reduce((a, x) => a + x, 0) / confs.length) * 100) : null;
            units.push({ text: text.trim(), confidence: c, bbox: b });
          }
          text = '';
          b = null;
          confs.length = 0;
        };
        for (const word of para.words ?? []) {
          const wb = box(word.boundingBox?.vertices);
          b = b ? { x0: Math.min(b.x0, wb.x0), y0: Math.min(b.y0, wb.y0), x1: Math.max(b.x1, wb.x1), y1: Math.max(b.y1, wb.y1) } : wb;
          if (typeof word.confidence === 'number') confs.push(word.confidence);
          let endOfLine = false;
          for (const sym of word.symbols ?? []) {
            text += sym.text ?? '';
            const brk = sym.property?.detectedBreak?.type;
            if (brk === 'SPACE' || brk === 'SURE_SPACE') text += ' ';
            if (brk === 'EOL_SURE_SPACE' || brk === 'LINE_BREAK') endOfLine = true;
          }
          if (endOfLine) flush();
        }
        flush();
      }
    }
  }
  return rowsFromWords(units);
}
