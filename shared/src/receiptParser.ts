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
  // OCR often garbles ชำระ (ช่าระ, ซำระ…), so match loosely and also on สุทธิ alone.
  total: /\b(grand\s*total|net\s*total|total|amount\s*due|net)\b|สุทธิ|ส[ุู]ทธ|รวมทั้งสิ้น|[ชซ][่้]?[ำา]?ระ(เงิน)?\s|ยอดชำระ|ทั้งหมด|รวม\s*$/i,
  skip: /\b(cash|change|received|card|visa|master|credit|qr|promptpay|thank|tel|phone|tax\s*id|tid|pos|receipt\s*no|bill\s*no|invoice|cashier\s*id|member|points?|tran\s*\w{0,2}\s*id|trans(action)?\s*(id|no)|order\s*(id|no)|ref(erence)?\s*(no)?)\b|เงินสด|เงินทอน|ทอน|รับเงิน|ขอบคุณ|โทร|เลขประจำตัว|เลขที่|สมาชิก|คะแนน|www\.|\.com/i,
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

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

function clean(text: string): string {
  return text
    .replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))
    .replace(/[\t ]+/g, ' ')
    .replace(/[.…·]{3,}/g, ' ')
    // "179,00" — OCR read the decimal point as a comma (thousands groups have 3 digits, so they are safe)
    .replace(/(\d),(\d{2})(?=\s|$)/g, '$1.$2')
    .trim();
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
  const decimalPrices = lines.reduce((n, l) => n + (clean(l.text ?? '').match(/\d\.\d{2}(?=\s|$)/g)?.length ?? 0), 0);
  const receiptHasDecimals = decimalPrices >= 3;

  for (const line of lines) {
    const text = clean(fixDigits(line.text ?? ''));
    if (!text) continue;
    const conf = typeof line.confidence === 'number' ? line.confidence : null;

    // Metadata that can appear anywhere.
    const table = /(?:table|tbl|โต๊ะ|โต๊ะ)\s*(?:no\.?)?\s*[:#]?\s*\+?([A-Za-z0-9-]+)/i.exec(text);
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
      const item = parseItemLine(text, conf, line.text, receiptHasDecimals);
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

  // A line with no quantity and no readable price is not an item (menu bars, headers…): show it as unread text.
  out.items = out.items.filter((i) => {
    if (i.qty === null && i.lineTotal === null) {
      out.unparsed.push(i.raw);
      return false;
    }
    return true;
  });
  recoverTotal(out);
  fillFromTotal(out);
  validate(out);
  return out;
}

function trailingNumberLooksLikePrice(text: string): boolean {
  const n = trailingNumber(text);
  return !!n && /\./.test(n.raw) && !DATE.test(n.raw);
}

interface NumToken {
  value: number;
  hasDecimals: boolean;
}

const NUM_TOKEN = /^-?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?$/;

/** Split "LEO 3 ขวด 1 179.00 179.00" into the name and the numbers at the end of the line. */
function splitTrailingNumbers(text: string): { name: string; nums: NumToken[] } {
  const tokens = text.split(' ');
  const nums: NumToken[] = [];
  let i = tokens.length - 1;
  for (; i >= 0; i--) {
    const t = tokens[i].replace(/^฿|฿$|\.-$/g, '');
    if (!NUM_TOKEN.test(t)) break;
    nums.unshift({ value: Number(t.replace(/,/g, '')), hasDecimals: t.includes('.') });
  }
  // Keep at most qty / unit price / line total; anything before belongs to the name ("LEO 3 ขวด").
  while (nums.length > 3) {
    i++;
    nums.shift();
  }
  return { name: tokens.slice(0, i + 1).join(' '), nums };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.011;

/**
 * Read one item line. Receipts print "name [qty] [unit price] total"; OCR sometimes drops the
 * decimal point ("1500" for 15.00) or misreads the last number. Values that could not be
 * cross-checked are flagged as uncertain so the user reviews them — nothing is silently assumed.
 */
function parseItemLine(text: string, conf: number | null, raw: string, receiptHasDecimals = false): ParsedItem | null {
  const split = splitTrailingNumbers(text);
  const nums = split.nums;
  if (!nums.length) return null;
  // Prices on this receipt carry decimals: a line of bare integers ("cht 0 03 3 31 1") is not an order line.
  // Unless the name reads like a real word (the numbers may just have lost their decimal point).
  if (receiptHasDecimals && !nums.some((n) => n.hasDecimals)) {
    const thai = (split.name.match(/[\u0E01-\u0E2E\u0E30-\u0E33\u0E40-\u0E44]/g) ?? []).length;
    if (thai < 2 && !/[A-Za-z]{4,}/.test(split.name)) return null;
  }
  const uncertain = new Set<ItemField>();

  // Junk the OCR left between the name and the numbers ("น้าแข็ง 2 ไ1500 30.00"):
  // drop letter+digit mixes, and use a lone small number right before the prices as the quantity.
  const nameTokens = split.name.split(' ');
  while (nameTokens.length > 1) {
    const last = nameTokens[nameTokens.length - 1];
    // stray separators or a price from a neighbouring column ("เอ็นไก่ทอด | 99.00 59.00")
    if (/^[|¦:;,.\-_=~]+$/.test(last) || /^\d[\d,.]*[.,]\d{2}$/.test(last)) {
      nameTokens.pop();
      uncertain.add('lineTotal');
      continue;
    }
    // a stray single letter left by the qty column ("แซลมอนซาซิมิ L", "สลัดกุ้งทอด/ลวก ก")
    if (/^[\p{L}]$/u.test(last) && nameTokens.slice(0, -1).join('').length >= 2) {
      nameTokens.pop();
      continue;
    }
    if (/\d/.test(last) && /\p{L}/u.test(last) && !/^\d+(ml|g|kg|l|oz|pcs?|ชิ้น|ขวด|แก้ว)$/iu.test(last)) {
      nameTokens.pop();
      uncertain.add('lineTotal');
      continue;
    }
    if (nums.length < 3 && /^\d{1,2}$/.test(last) && nameTokens.length > 1 && !/\d/.test(nameTokens[nameTokens.length - 2])) {
      nums.unshift({ value: Number(last), hasDecimals: false });
      nameTokens.pop();
    }
    break;
  }
  const rawName = nameTokens.join(' ');

  let qty: number | null = null;
  let unit: NumToken | null = null;
  let total: NumToken = nums[nums.length - 1];
  if (nums.length === 3) {
    qty = nums[0].value;
    unit = nums[1];
  } else if (nums.length === 2) {
    if (!nums[0].hasDecimals && nums[0].value > 0 && nums[0].value <= 99) qty = nums[0].value;
    else unit = nums[0];
  }

  // Long integers without decimals are IDs / phone numbers, not prices.
  if (!total.hasDecimals && total.value >= 100000) return null;

  let lineTotal: number | null = total.value;
  let unitPrice: number | null = unit ? unit.value : null;
  // Prices on this receipt normally carry 2 decimals: a bare "1500" is then probably 15.00.
  const anyDecimals = receiptHasDecimals || nums.some((n) => n.hasDecimals);
  if (qty !== null && unit) {
    const fixU = !unit.hasDecimals && anyDecimals && unit.value >= 100 ? unit.value / 100 : unit.value;
    const fixT = !total.hasDecimals && anyDecimals && total.value >= 100 ? total.value / 100 : total.value;
    if (total.value === 0) {
      // Total unreadable: leave it empty for the user (or the receipt total) to fill in.
      unitPrice = fixU || null;
      lineTotal = null;
    } else if (near(qty * unit.value, total.value)) {
      // consistent as printed
    } else if (near(qty * fixU, total.value)) {
      unitPrice = fixU;
    } else if (near(qty * unit.value, fixT) || near(qty * fixU, fixT)) {
      unitPrice = near(qty * unit.value, fixT) ? unit.value : fixU;
      lineTotal = fixT;
      uncertain.add('lineTotal');
    } else {
      // The numbers disagree. Offer qty × unit price as a suggestion and let the user confirm.
      unitPrice = fixU;
      lineTotal = Math.round(qty * fixU * 100) / 100;
      uncertain.add('lineTotal');
      uncertain.add('qty');
    }
  } else if (unit && !total.hasDecimals && unit.hasDecimals && anyDecimals && total.value >= 100 && !near(unit.value, total.value)) {
    lineTotal = total.value / 100;
    uncertain.add('lineTotal');
  } else if (unit && !unit.hasDecimals && anyDecimals && near(unit.value / 100, total.value)) {
    unitPrice = unit.value / 100; // "1500 15.00" = 15.00 with its decimal point lost
    qty = 1;
  } else if (unit && unit.value > 0 && !near(unit.value, total.value)) {
    const q = total.value / unit.value;
    if (Number.isInteger(Math.round(q * 1000) / 1000) && q >= 1 && q <= 99) qty = Math.round(q);
  } else if (unit && near(unit.value, total.value)) {
    qty = 1;
  }
  if (!lineTotal || lineTotal <= 0) {
    lineTotal = null;
    uncertain.add('lineTotal');
  }

  let body = rawName.trim();
  let code = '';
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
  const qtyAt = /\s(\d+)\s*[xX×@]\s*$/.exec(body);
  if (qtyAt) {
    if (qty === null) qty = Number(qtyAt[1]);
    else if (qty !== Number(qtyAt[1])) uncertain.add('qty');
    body = body.slice(0, qtyAt.index);
  }
  const name = body.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N})]+$/gu, '').trim();
  if (!name || !/\p{L}/u.test(name)) {
    // The name was lost but real prices were read ("69.00 69.00"): keep the line, the user names it.
    if (!receiptHasDecimals || !nums.some((n) => n.hasDecimals) || !lineTotal) return null;
    uncertain.add('name');
    return { code, name: '', note: '', qty, unitPrice, lineTotal, confidence: conf, uncertain: [...uncertain], raw: raw.trim() };
  }

  if (qty === null) uncertain.add('qty');
  // Stray numbers or junk left in the name usually mean the line was misread.
  if (/(^|\s)\d{3,}(\s|$)/.test(name) || /[|{}[\]<>]/.test(name)) {
    uncertain.add('name');
    uncertain.add('lineTotal');
  }
  if (conf !== null && conf < LOW_CONFIDENCE) {
    uncertain.add('name');
    uncertain.add('lineTotal');
  }

  return { code, name, note: '', qty, unitPrice, lineTotal, confidence: conf, uncertain: [...uncertain], raw: raw.trim() };
}

/** No total keyword found? If the last "item" equals the sum of the others, it is the total line. */
/**
 * With a trusted receipt total, a single unreadable line can be derived as "total − everything else".
 * It stays flagged as uncertain and a warning says where the number came from.
 */
function fillFromTotal(r: ParsedReceipt) {
  if (r.total.value === null || r.subtotal.value !== null) return;
  if (r.serviceCharge.value || r.vat.value || r.discount.value) return;
  // Only lines that look like an order line (quantity printed) may be filled — never a header or menu text.
  const unsure = r.items.filter((i) => i.lineTotal === null);
  if (unsure.length !== 1 || unsure[0].qty === null) return;
  const item = unsure[0];
  const others = r.items.filter((i) => i !== item).reduce((s, i) => s + (i.lineTotal ?? 0), 0);
  const rest = Math.round((r.total.value - others) * 100) / 100;
  if (rest <= 0) return;
  item.lineTotal = rest;
  if (item.qty && item.qty > 0) item.unitPrice = Math.round((rest / item.qty) * 100) / 100;
  if (!item.uncertain.includes('lineTotal')) item.uncertain.push('lineTotal');
  r.warnings.push(`ราคา "${item.name}" อ่านไม่ชัด — คำนวณจากยอดสุทธิ ${rest.toFixed(2)} กรุณาตรวจสอบ`);
}

function recoverTotal(r: ParsedReceipt) {
  if (r.total.value !== null || r.items.length < 3) return;
  const last = r.items[r.items.length - 1];
  if (last.lineTotal === null) return;
  const rest = r.items.slice(0, -1).reduce((s, i) => s + (i.lineTotal ?? 0), 0);
  if (Math.abs(rest - last.lineTotal) <= 1) {
    r.items.pop();
    r.total = { value: last.lineTotal, raw: last.raw, confidence: last.confidence };
  }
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
