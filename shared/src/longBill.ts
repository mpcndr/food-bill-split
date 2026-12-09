/**
 * บิลยาว: ถ่ายเป็นช่วง ๆ แล้วต่อเป็นบิลเดียว
 *
 * 1. อ่านทีละรูป (ตัวหนังสือใหญ่ OCR อ่านแม่นกว่ารูปเดียวทั้งบิล)
 * 2. หาบรรทัดที่ทับกัน: ท้ายรูปก่อน = หัวรูปถัดไป เทียบชื่อและราคาหลายบรรทัดติดกัน ไม่ใช่บรรทัดเดียว
 *    เพื่อไม่ตัดรายการที่สั่งซ้ำจริง (เช่น เป๊ปซี่ 2 แก้วแยกบรรทัด)
 * 3. ตัดของซ้ำออกแล้วต่อกัน ส่วนลดใต้รายการติดไปกับรายการเดิม
 * 4. เช็กกับยอดรวมในรูปสุดท้าย ตรงถึงสตางค์ = ครบ ไม่ตรง = บอกว่ารอยต่อไหนน่าจะหาย
 */
import { receiptCheck, type ParsedItem, type ParsedReceipt } from './receiptParser.ts';

export interface Seam {
  /** between section `after` and `after + 1` (0-based) */
  after: number;
  /** lines that were in both pictures and were taken out of the later one */
  overlap: number;
  /** no line in common: something may have fallen between the two pictures */
  gap: boolean;
  /** only one line in common: it may be a real second order, check it */
  thin: boolean;
}

export interface MergedReceipt {
  receipt: ParsedReceipt;
  /** which section (0-based) each merged item came from */
  sectionOf: number[];
  seams: Seam[];
  /** lines taken out because two pictures both had them */
  trimmed: number;
  /** the last picture has a total, so the bill is complete */
  foundTotal: boolean;
  /** baht still missing against the printed total (null when there is no total; 0 = adds up) */
  missing: number | null;
}

const norm = (s: string) => s.toLowerCase().replace(/[\s.,:;'"`~_\-–—|()[\]{}#*]+/g, '');
const same = (a: ParsedItem, b: ParsedItem) =>
  a.lineTotal !== null && a.lineTotal === b.lineTotal && (norm(a.code + a.name) === norm(b.code + b.name) || similar(norm(a.name), norm(b.name)));

/** Two OCR reads of the same printed name: allow a few wrong letters. */
function similar(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const n = Math.max(a.length, b.length);
  if (Math.abs(a.length - b.length) > Math.ceil(n * 0.25)) return false;
  // Levenshtein, small strings only
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length] / n <= 0.25;
}

/** Longest run where the end of `prev` equals the start of `next`. */
export function overlapLength(prev: ParsedItem[], next: ParsedItem[]): number {
  const max = Math.min(prev.length, next.length);
  for (let k = max; k >= 1; k--) {
    let ok = true;
    for (let i = 0; i < k && ok; i++) ok = same(prev[prev.length - k + i], next[i]);
    if (ok) return k;
  }
  return 0;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function mergeSections(sections: ParsedReceipt[]): MergedReceipt {
  if (!sections.length) throw new Error('no sections');
  const first = sections[0];
  const items: ParsedItem[] = [...first.items];
  const sectionOf: number[] = first.items.map(() => 0);
  const seams: Seam[] = [];
  let trimmed = 0;

  for (let s = 1; s < sections.length; s++) {
    const next = sections[s].items;
    const k = overlapLength(items, next);
    seams.push({ after: s - 1, overlap: k, gap: k === 0 && items.length > 0 && next.length > 0, thin: k === 1 });
    trimmed += k;
    for (const it of next.slice(k)) {
      items.push(it);
      sectionOf.push(s);
    }
  }

  // header from the first picture, totals from the last picture that has them
  const withTotal = [...sections].reverse().find((r) => r.total.value !== null) ?? sections[sections.length - 1];
  const pick = <T>(f: (r: ParsedReceipt) => T | null) => sections.map(f).find((v) => v !== null && v !== undefined) ?? null;
  const receipt: ParsedReceipt = {
    restaurant: pick((r) => r.restaurant),
    date: pick((r) => r.date),
    time: pick((r) => r.time),
    table: pick((r) => r.table),
    staff: pick((r) => r.staff),
    guests: pick((r) => r.guests),
    itemCount: withTotal.itemCount ?? pick((r) => r.itemCount),
    currency: pick((r) => r.currency),
    items,
    subtotal: withTotal.subtotal,
    serviceCharge: withTotal.serviceCharge,
    vat: withTotal.vat,
    discount: withTotal.discount,
    rounding: withTotal.rounding,
    total: withTotal.total,
    unparsed: sections.flatMap((r) => r.unparsed),
    warnings: [],
    notReceipt: sections.every((r) => r.notReceipt),
  };

  const foundTotal = sections[sections.length - 1].total.value !== null || withTotal.total.value !== null;
  const gap = receiptCheck(receipt).gap;
  const missing = gap === null ? null : round2(gap);
  if (missing !== null && Math.abs(missing) > 0.01) {
    const suspect = seams.find((x) => x.gap) ?? seams.find((x) => x.thin);
    receipt.warnings.push(
      missing > 0
        ? `ยังขาดอีก ${missing.toFixed(2)} บาท${suspect ? ` รอยต่อช่วง ${suspect.after + 1} กับ ${suspect.after + 2} น่าจะมีรายการตกหล่น` : ''}`
        : `เกินมา ${(-missing).toFixed(2)} บาท อาจมีรายการซ้ำตรงรอยต่อ`,
    );
  }
  for (const x of seams) {
    if (x.gap) receipt.warnings.push(`รอยต่อช่วง ${x.after + 1} กับ ${x.after + 2} ไม่มีบรรทัดทับกัน ถ่ายให้ติดบรรทัดท้ายของรูปก่อนมาด้วย`);
    else if (x.thin) receipt.warnings.push(`รอยต่อช่วง ${x.after + 1} กับ ${x.after + 2} ทับกันแค่บรรทัดเดียว ดูว่าไม่ได้ตัดรายการที่สั่งซ้ำจริง`);
  }
  if (receipt.itemCount !== null) {
    const qty = items.reduce((a, i) => a + (i.qty ?? 1), 0);
    if (qty !== receipt.itemCount) receipt.warnings.push(`นับได้ ${qty} ชิ้น แต่ใบเสร็จบอก ${receipt.itemCount} ชิ้น`);
  }
  return { receipt, sectionOf, seams, trimmed, foundTotal, missing };
}
