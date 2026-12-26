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

interface Unit extends Omit<OcrWord, 'bbox'> {
  /** corners of each word, in reading order: top left, top right, bottom right, bottom left */
  at: Vertex[][];
}

/**
 * ถ่ายเอียงแค่ 2 องศา ราคาที่อยู่ขวาสุดของใบจะสูงหรือต่ำกว่าชื่อเกินหนึ่งบรรทัด แล้วไปเข้าคู่กับรายการข้าง ๆ
 * หามุมเอียงจากตัวหนังสือเอง (Vision บอกมุมของทุกคำตามแนวอ่าน) แล้วหมุนตำแหน่งกลับให้ตรงก่อนจับแถว
 */
function tilt(units: Unit[]): (v: Vertex[]) => Vertex[] {
  const along = units.flatMap(({ at }) => {
    const [a, b] = [at[0]?.[0], at[at.length - 1]?.[1]];
    const [dx, dy] = [(b?.x ?? 0) - (a?.x ?? 0), (b?.y ?? 0) - (a?.y ?? 0)];
    const len = Math.hypot(dx, dy);
    return len > 0 ? [{ dx, dy, len }] : [];
  });
  if (!along.length) return (v) => v;
  // rough direction first (a photo can be on its side), then the median around it, long lines counting more
  const main = Math.atan2(along.reduce((s, l) => s + l.dy, 0), along.reduce((s, l) => s + l.dx, 0));
  const off = along
    .map(({ dx, dy, len }) => ({ a: Math.atan2(dy * Math.cos(main) - dx * Math.sin(main), dx * Math.cos(main) + dy * Math.sin(main)), len }))
    .sort((x, y) => x.a - y.a);
  const half = off.reduce((s, l) => s + l.len, 0) / 2;
  let seen = 0;
  const angle = main + off.find((l) => (seen += l.len) >= half)!.a;
  if (Math.abs(angle) < 0.003) return (v) => v; // straight enough: under 0.2 degrees
  const all = units.flatMap((u) => u.at.flat());
  const cx = all.reduce((s, p) => s + (p.x ?? 0), 0) / all.length;
  const cy = all.reduce((s, p) => s + (p.y ?? 0), 0) / all.length;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return (v) => v.map((p) => ({ x: cx + ((p.x ?? 0) - cx) * cos + ((p.y ?? 0) - cy) * sin, y: cy - ((p.x ?? 0) - cx) * sin + ((p.y ?? 0) - cy) * cos }));
}

export function visionToLines(res: VisionAnnotateResponse): OcrLine[] {
  const r = res.responses?.[0];
  if (r?.error) throw new Error(r.error.message ?? 'Vision error');
  const units: Unit[] = [];
  for (const page of r?.fullTextAnnotation?.pages ?? []) {
    for (const block of page.blocks ?? []) {
      for (const para of block.paragraphs ?? []) {
        let text = '';
        let at: Vertex[][] = [];
        const confs: number[] = [];
        const flush = () => {
          if (text.trim() && at.length) {
            const c = confs.length ? Math.round((confs.reduce((a, x) => a + x, 0) / confs.length) * 100) : null;
            units.push({ text: text.trim(), confidence: c, at });
          }
          text = '';
          at = [];
          confs.length = 0;
        };
        for (const word of para.words ?? []) {
          if (word.boundingBox?.vertices?.length) at.push(word.boundingBox.vertices);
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
  const turn = tilt(units);
  return rowsFromWords(units.map(({ text, confidence, at }) => ({ text, confidence, bbox: box(turn(at.flat())) })));
}
