/**
 * What the app has learned from people fixing OCR results.
 *
 * Every time someone confirms a scanned receipt, each item gives a pair: what OCR read ("ขําเขียวเย็น")
 * and what the person kept ("ชาเขียวเย็น", 39.00). Later scans use it:
 * - a name OCR misreads the same way again is replaced by the corrected one
 * - a price one look-alike digit away from the confirmed price (89 vs 99) is fixed, flagged and explained
 * Nothing is replaced silently: changed fields stay highlighted for review.
 */
import type { ParsedItem, ParsedReceipt } from './receiptParser.ts';

export interface LearnedName {
  /** What the person kept */
  name: string;
  /** Unit price confirmed with this name, when known */
  price: number | null;
  /** How many confirmations agree */
  count: number;
  updatedAt: string;
}

/** key (normalised OCR text, and normalised corrected name) → what to show */
export type OcrMemory = Record<string, LearnedName>;

export interface ConfirmedItem {
  /** Name as OCR read it (ParsedItem.name before editing) */
  ocrName: string;
  /** Name after the person checked it */
  name: string;
  qty: number | null;
  lineTotal: number | null;
}

/** Same text however OCR spaced or punctuated it: "ชาเขียว (รีฟิล)" = "ชาเขียว(รีฟิล)". */
export function memoryKey(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/ํา/g, 'ำ') // "ขํา" (nikhahit + aa) is how OCR writes "ขำ"
    .replace(/[\s()[\]{}\-_.,:;'"`|=~*#@!?]+/g, '');
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

const similarity = (a: string, b: string) => 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);

/** Add one confirmed receipt to the memory. Returns a new object. */
export function learnFromConfirmed(memory: OcrMemory, items: ConfirmedItem[], now = new Date().toISOString()): OcrMemory {
  const next = { ...memory };
  for (const it of items) {
    const name = it.name.trim();
    if (!name || name.length < 2) continue;
    const price = it.qty && it.lineTotal ? Math.round((it.lineTotal / it.qty) * 100) / 100 : null;
    // confirmations count per dish, whichever misread they came from
    const before = Object.values(next).filter((e) => e.name === name);
    const count = Math.max(0, ...before.map((e) => e.count)) + 1;
    const keptPrice = price ?? before.find((e) => e.price !== null)?.price ?? null;
    // remember under both the misread text and the right name, so a later misread close to either is found
    const keys = new Set([memoryKey(it.ocrName), memoryKey(name)]);
    for (const [k, e] of Object.entries(next)) if (e.name === name) keys.add(k);
    for (const key of keys) {
      if (key.length < 3) continue;
      next[key] = { name, price: keptPrice, count, updatedAt: now };
    }
  }
  return next;
}

/** Best entry for this OCR text: exact key, or one clearly closest above 80% alike. */
export function recall(memory: OcrMemory, ocrName: string): LearnedName | null {
  const key = memoryKey(ocrName);
  if (key.length < 3) return null;
  if (memory[key]) return memory[key];
  const scored = Object.entries(memory)
    .filter(([k]) => Math.abs(k.length - key.length) <= Math.max(3, key.length * 0.3))
    .map(([k, e]) => ({ e, s: similarity(k, key) }))
    .sort((x, y) => y.s - x.s);
  const best = scored[0];
  // a different dish almost as close = not sure which one it is
  const second = scored.find((x) => x.e.name !== best?.e.name)?.s ?? 0;
  if (!best || best.s < 0.8 || best.s - second < 0.05) return null;
  return best.e;
}

const LOOKALIKE: Record<string, string> = { '3': '58', '5': '36', '6': '58', '8': '3609', '9': '8', '0': '8', '1': '7', '7': '1' };

/** a and b differ in exactly one digit that OCR commonly confuses (89.00 vs 99.00). */
export function oneLookalikeAway(a: number, b: number): boolean {
  const x = a.toFixed(2);
  const y = b.toFixed(2);
  if (x.length !== y.length) return false;
  let diffs = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] === y[i]) continue;
    if (++diffs > 1 || !(LOOKALIKE[x[i]] ?? '').includes(y[i])) return false;
  }
  return diffs === 1;
}

/** Use what was learned on a freshly parsed receipt. Returns a new object; never touches a non-receipt. */
export function applyMemory(parsed: ParsedReceipt, memory: OcrMemory): ParsedReceipt {
  if (parsed.notReceipt || !Object.keys(memory).length) return parsed;
  const warnings = [...parsed.warnings];
  const items = parsed.items.map((item): ParsedItem => {
    const hit = item.name ? recall(memory, item.name) : null;
    if (!hit) return item;
    const next: ParsedItem = { ...item, uncertain: [...item.uncertain] };
    if (hit.name !== item.name) {
      next.ocrName = item.name;
      next.name = hit.name;
      // a name confirmed more than once is trusted; a first-time guess stays highlighted
      if (hit.count >= 2) next.uncertain = next.uncertain.filter((f) => f !== 'name');
      else if (!next.uncertain.includes('name')) next.uncertain.push('name');
    }
    const qty = next.qty ?? 1;
    if (hit.price && next.lineTotal !== null && Math.abs(next.lineTotal - hit.price * qty) >= 0.01 && oneLookalikeAway(next.lineTotal, hit.price * qty)) {
      warnings.push(`ราคา "${hit.name}" อ่านได้ ${next.lineTotal.toFixed(2)} แต่ที่เคยยืนยันไว้คือ ${(hit.price * qty).toFixed(2)} หนูใช้ราคาที่เคยยืนยันนะ ช่วยดูใบจริงอีกที`);
      next.lineTotal = Math.round(hit.price * qty * 100) / 100;
      next.unitPrice = hit.price;
      if (!next.uncertain.includes('lineTotal')) next.uncertain.push('lineTotal');
    }
    return next;
  });
  return { ...parsed, items, warnings };
}
