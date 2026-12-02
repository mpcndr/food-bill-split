/**
 * Turns raw OCR text lines into structured receipt data.
 * Rule: never invent values. Anything that cannot be read is null and listed as uncertain,
 * so the UI can highlight it for the user to fill in.
 */
import { parseNumber, round2 } from './money.ts';
import type { ItemField } from './types.ts';

export interface OcrLine {
  text: string;
  /** 0-100 from the OCR engine, when available. */
  confidence?: number;
}

export interface ParsedField {
  value: number | null;
  raw: string | null;
  confidence: number | null;
}

export interface ParsedItem {
  code: string;
  name: string;
  note: string;
  qty: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  confidence: number | null;
  uncertain: ItemField[];
  raw: string;
}

export interface ParsedReceipt {
  restaurant: string | null;
  date: string | null;
  table: string | null;
  staff: string | null;
  items: ParsedItem[];
  subtotal: ParsedField;
  serviceCharge: ParsedField & { rate: number | null };
  vat: ParsedField & { rate: number | null };
  discount: ParsedField;
  total: ParsedField;
  /** Lines that were not understood (shown to the user, nothing is silently dropped). */
  unparsed: string[];
  warnings: string[];
}

/** Confidence under this marks a field as uncertain. */
export const LOW_CONFIDENCE = 70;

const emptyField = (): ParsedField => ({ value: null, raw: null, confidence: null });

// Order matters: subtotal before total, service/vat/discount before total.
const KW = {
  subtotal: /\b(sub\s*-?\s*total|subtotal|sub\s*ttl)\b|ยอดรวม(ก่อน|สินค้า)?|รวมเงิน|รวมค่าอาหาร|มูลค่าสินค้า/i,
  service: /\b(service(\s*charge)?|svc|s\/c)\b|ค่าบริการ|เซอร์วิส/i,
  vat: /\b(vat|tax)\b|ภาษี/i,
  discount: /\b(discount|disc\.?|promotion|coupon)\b|ส่วนลด/i,
  total: /\b(grand\s*total|net\s*total|total|amount\s*due|net)\b|ยอดสุทธิ|รวมทั้งสิ้น|ยอดชำระ|ทั้งหมด|รวม\s*$/i,
  skip: /\b(cash|change|received|card|visa|master|credit|qr|promptpay|thank|tel|phone|tax\s*id|tid|pos|receipt\s*no|bill\s*no|invoice|cashier\s*id|member|points?)\b|เงินสด|เงินทอน|ทอน|รับเงิน|ขอบคุณ|โทร|เลขประจำตัว|เลขที่|สมาชิก|คะแนน|www\.|\.com/i,
};

const PRICE_AT_END = /(-?\(?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\)?|-?\(?\d+(?:\.\d{1,2})?\)?)\s*(?:฿|บาท|thb|\.-)?\s*$/i;
const DATE = /\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\b/;
const RATE = /(\d{1,2}(?:\.\d+)?)\s*%/;

/** Common OCR confusions inside numbers: O→0, l/I→1, S→5, B→8 (only when surrounded by digits). */
export function fixDigits(s: string): string {
  return s.replace(/(?<=[\d,.])[Oo](?=[\d,.]|$)|(?<=^|\s)[Oo](?=[\d,.])/g, '0')
    .replace(/(?<=[\d,.])[lI|](?=[\d,.]|$)|(?<=^|\s)[lI|](?=[\d,.]\d)/g, '1')
    .replace(/(?<=\d)[Ss](?=\d)/g, '5')
    .replace(/(?<=\d)B(?=\d)/g, '8');
}

function trailingNumber(text: string): { value: number; raw: string; rest: string } | null {
  const m = PRICE_AT_END.exec(text);
  if (!m) return null;
  const value = parseNumber(m[1]);
  if (value === null) return null;
  return { value, raw: m[1], rest: text.slice(0, m.index).trim() };
}

function clean(text: string): string {
  return text.replace(/[\t ]+/g, ' ').replace(/[.…·]{3,}/g, ' ').trim();
}

export function parseReceiptText(input: string | OcrLine[]): ParsedReceipt {
  const lines: OcrLine[] =
    typeof input === 'string' ? input.split(/\r?\n/).map((text) => ({ text })) : input;

  const out: ParsedReceipt = {
    restaurant: null,
    date: null,
    table: null,
    staff: null,
    items: [],
    subtotal: emptyField(),
    serviceCharge: { ...emptyField(), rate: null },
    vat: { ...emptyField(), rate: null },
    discount: emptyField(),
    total: emptyField(),
    unparsed: [],
    warnings: [],
  };

  let seenItem = false;
  let reachedTotals = false;

  for (const line of lines) {
    const text = clean(fixDigits(line.text ?? ''));
    if (!text) continue;
    const conf = typeof line.confidence === 'number' ? line.confidence : null;

    // Metadata that can appear anywhere.
    const table = /(?:table|tbl|โต๊ะ)\s*(?:no\.?)?\s*[:#]?\s*([A-Za-z0-9-]+)/i.exec(text);
    if (table && !out.table) out.table = table[1];
    const staff = /(?:staff|server|waiter|waitress|cashier|พนักงาน)\s*[:：]?\s*([^\s:].*)$/i.exec(text);
    if (staff && !out.staff) out.staff = staff[1].replace(/\s{2,}.*/, '').trim();
    const date = DATE.exec(text);
    if (date && !out.date) out.date = date[1];
    if (table || staff || (date && !trailingNumberLooksLikePrice(text))) continue;

    const num = trailingNumber(text);

    const setField = (f: ParsedField) => {
      if (f.value !== null) return; // keep the first one found
      f.value = num ? Math.abs(num.value) : null;
      f.raw = text;
      f.confidence = conf;
    };

    if (KW.subtotal.test(text)) {
      setField(out.subtotal);
      reachedTotals = true;
      continue;
    }
    if (KW.service.test(text)) {
      setField(out.serviceCharge);
      const rate = RATE.exec(text);
      if (rate && out.serviceCharge.rate === null) out.serviceCharge.rate = Number(rate[1]);
      reachedTotals = true;
      continue;
    }
    if (KW.vat.test(text)) {
      if (/incl|รวมภาษี|included/i.test(text) && !num) continue;
      setField(out.vat);
      const rate = RATE.exec(text);
      if (rate && out.vat.rate === null) out.vat.rate = Number(rate[1]);
      reachedTotals = true;
      continue;
    }
    if (KW.discount.test(text)) {
      setField(out.discount);
      reachedTotals = true;
      continue;
    }
    if (KW.total.test(text) && num) {
      // The last "total" wins only if none found yet (grand total is usually first after subtotal).
      setField(out.total);
      reachedTotals = true;
      continue;
    }
    if (KW.skip.test(text)) continue;

    // Option / modifier lines ("- Teri", "+ เพิ่มชีส") without a price belong to the previous item.
    if (/^[-+*>•]/.test(text) && seenItem && (!num || num.value === 0)) {
      const prev = out.items[out.items.length - 1];
      const note = text.replace(/^[-+*>•]\s*/, '').replace(PRICE_AT_END, '').trim();
      prev.note = prev.note ? `${prev.note}, ${note}` : note;
      continue;
    }

    if (num && !reachedTotals) {
      const item = parseItem(num.rest, num.value, conf, line.text);
      if (item) {
        out.items.push(item);
        seenItem = true;
        continue;
      }
    }

    if (!seenItem && !num && !out.restaurant && /\p{L}{3,}/u.test(text)) {
      out.restaurant = text;
      continue;
    }
    out.unparsed.push(line.text.trim());
  }

  validate(out);
  return out;
}

function trailingNumberLooksLikePrice(text: string): boolean {
  const n = trailingNumber(text);
  return !!n && /\./.test(n.raw) && !DATE.test(n.raw);
}

function parseItem(rest: string, lineTotal: number, conf: number | null, raw: string): ParsedItem | null {
  let body = rest;
  let qty: number | null = null;
  let unitPrice: number | null = null;
  let code = '';

  // "... 2 x 88.00" or "... 2 @ 88.00" before the line total
  const qtyAt = /(\d+(?:\.\d+)?)\s*[xX×@]\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/.exec(body);
  if (qtyAt) {
    qty = parseNumber(qtyAt[1]);
    unitPrice = parseNumber(qtyAt[2]);
    body = body.slice(0, qtyAt.index).trim();
  } else {
    // "... 2 88.00 176.00": unit price then total
    const unit = /\s(\d[\d,]*\.\d{2})\s*$/.exec(body);
    if (unit) {
      unitPrice = parseNumber(unit[1]);
      body = body.slice(0, unit.index).trim();
    }
    // trailing small integer = quantity ("Corn Bata 1 128.00")
    const tq = /\s(\d{1,2})\s*$/.exec(body);
    if (tq) {
      qty = Number(tq[1]);
      body = body.slice(0, tq.index).trim();
    }
  }

  // Leading "2x", "2 x" or "2 " = quantity; leading code like "A88" or "1041" = item code.
  const lead = /^(\d{1,2})\s*[xX×]\s+/.exec(body);
  if (lead && qty === null) {
    qty = Number(lead[1]);
    body = body.slice(lead[0].length);
  }
  const codeM = /^([A-Za-z]{1,2}\d{1,4}|\d{3,6})\s+(?=\S)/.exec(body);
  if (codeM) {
    code = codeM[1];
    body = body.slice(codeM[0].length);
  }
  const leadQty = /^(\d{1,2})\s+(?=\D)/.exec(body);
  if (leadQty && qty === null) {
    qty = Number(leadQty[1]);
    body = body.slice(leadQty[0].length);
  }

  const name = body.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N})]+$/gu, '').trim();
  if (!name || !/\p{L}/u.test(name)) return null;

  const uncertain: ItemField[] = [];
  if (qty === null) uncertain.push('qty');
  if (conf !== null && conf < LOW_CONFIDENCE) uncertain.push('name', 'lineTotal');
  if (qty !== null && unitPrice !== null && Math.abs(round2(qty * unitPrice) - lineTotal) > 0.01) {
    if (!uncertain.includes('lineTotal')) uncertain.push('lineTotal');
    if (!uncertain.includes('qty')) uncertain.push('qty');
  }
  if (lineTotal < 0 && !uncertain.includes('lineTotal')) uncertain.push('lineTotal');

  return { code, name, note: '', qty, unitPrice, lineTotal, confidence: conf, uncertain, raw: raw.trim() };
}

function validate(r: ParsedReceipt) {
  const itemsSum = round2(r.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0));
  if (!r.items.length) r.warnings.push('อ่านรายการอาหารไม่พบ — กรุณาเพิ่มรายการเอง');
  if (r.subtotal.value !== null && Math.abs(itemsSum - r.subtotal.value) > 0.01) {
    r.warnings.push(
      `ผลรวมรายการที่อ่านได้ (${itemsSum.toFixed(2)}) ไม่ตรงกับยอดรวมในใบเสร็จ (${r.subtotal.value.toFixed(2)}) — อาจมีรายการที่อ่านผิดหรือตกหล่น`,
    );
  }
  if (r.total.value === null) r.warnings.push('ไม่พบยอดสุทธิ (Total) — กรุณาตรวจสอบหรือกรอกเอง');
  else {
    const base = r.subtotal.value ?? itemsSum;
    const expect = round2(base + (r.serviceCharge.value ?? 0) + (r.vat.value ?? 0) - (r.discount.value ?? 0));
    if (Math.abs(expect - r.total.value) > 1.5 && !(r.vat.value !== null && Math.abs(expect - r.vat.value - r.total.value) <= 1.5)) {
      r.warnings.push(
        `ยอดสุทธิ ${r.total.value.toFixed(2)} ไม่ตรงกับ รายการ + ค่าบริการ + ภาษี - ส่วนลด (${expect.toFixed(2)}) — ตรวจสอบตัวเลขที่ไฮไลต์`,
      );
    }
  }
}
