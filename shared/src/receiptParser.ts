/**
 * Turns raw OCR text lines into structured receipt data.
 * Rule: never invent values. Anything that cannot be read is null and listed as uncertain,
 * so the UI can highlight it for the user to fill in.
 */
import { parseNumber, round2 } from './money.ts';
import { detectCurrency } from './currency.ts';
import type { ItemField } from './types.ts';

export interface OcrLine {
  text: string;
  /** 0-100 from the OCR engine, when available. */
  confidence?: number;
  /** Where the line is in the image (pixels), when the engine gives it. */
  bbox?: { x0: number; y0: number; x1: number; y1: number };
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
  /** Price as printed for the line, before the item's own discount. */
  lineTotal: number | null;
  /** Discount printed under this item ("#Pro DISCOUNT 20% -17.80"), as a positive amount. */
  discount: number | null;
  /** Options / modifiers printed under the item ("1x แก้วน้ำแข็ง", "- Teri"). */
  options: string[];
  confidence: number | null;
  uncertain: ItemField[];
  raw: string;
  /** Name as OCR read it, when it was replaced by a learned correction (ocrMemory.ts). */
  ocrName?: string;
}

export interface ParsedReceipt {
  restaurant: string | null;
  date: string | null;
  time: string | null;
  table: string | null;
  staff: string | null;
  guests: number | null;
  /** "Items: 31" as printed — checked against the sum of quantities. */
  itemCount: number | null;
  /** Currency the receipt seems to be in (ISO code), null = baht or unknown. Ask before using. */
  currency: string | null;
  items: ParsedItem[];
  subtotal: ParsedField;
  serviceCharge: ParsedField & { rate: number | null };
  vat: ParsedField & { rate: number | null };
  /** Bill-level discount line ("Discount: -364.60"). Often just the sum of the item discounts. */
  discount: ParsedField;
  /** Rounding as printed, signed ("Rounding 0.57", "ยอดปัดเศษ -0.27"). */
  rounding: ParsedField;
  total: ParsedField;
  /** Lines that were not understood (shown to the user, nothing is silently dropped). */
  unparsed: string[];
  warnings: string[];
  /** The photo does not look like a receipt (code, a document, a menu…): no items are taken from it. */
  notReceipt: boolean;
}

/** Confidence under this marks a field as uncertain. */
export const LOW_CONFIDENCE = 70;

const emptyField = (): ParsedField => ({ value: null, raw: null, confidence: null });

// Order matters: subtotal before total, service/vat/discount before total.
const KW = {
  subtotal: /\b(sub\s*-?\s*total|subtotal|sub\s*ttl|sub\s*jumlah)\b|ยอดรวม(ก่อน|สินค้า)?|รวมเงิน|รวมค่าอาหาร|มูลค่าสินค้า|小計|小计|소계|t[ạa]m\s*t[íi]nh/i,
  service: /\b(service(\s*charge)?|svc|s\/c|caj\s*perkhidmatan|biaya\s*layanan)\b|ค่าบริการ|เซอร์วิส|サービス料|服務費|服务费|봉사료|서비스\s*요금|ph[íi]\s*d[ịi]ch\s*v[ụu]/i,
  vat: /\b(vat|tax|gst|sst|ppn|pb1|cukai|pajak|mwst)\b|ภาษี|消費税|外税|内税|税額|稅額|税额|增值税|부가세|세액|thu[ếe]/i,
  discount: /\b(discount|disc\.?|coupon|diskaun|diskon|potongan)\b|ส่วนลด|割引|値引|折扣|优惠|優惠|할인|gi[ảa]m\s*gi[áa]/i,
  // OCR often garbles ชำระ (ช่าระ, ซำระ…), so match loosely and also on สุทธิ alone.
  total: /\b(grand\s*total|net\s*total|total|amount\s*due|net|jumlah|total\s*bayar)\b|สุทธิ|ส[ุู]ทธ|รวมทั้งสิ้น|^รวมท\S*\s|[ชซ][่้]?[ำา]?ระ(เงิน)?\s|ยอดชำระ|ทั้งหมด|รวม\s*$|合計|合计|總計|总计|お会計|ご請求|합계|총액|결제\s*금액|t[ổo]ng\s*c[ộo]ng|t[ổo]ng\s*ti[ềe]n|thanh\s*to[áa]n/i,
  skip: /\b(cash|change|received|card|visa|master|credit|qr|promptpay|thank|tel|phone|tax\s*id|tid|pos|receipt\s*no|bill\s*no|invoice|cashier\s*id|member|points?|tran\s*\w{0,2}\s*id|trans(action)?\s*(id|no)|order\s*(id|no)|ref(erence)?\s*(no)?|tunai|kembali(an)?|baki|terima\s*kasih)\b|^จ[ำา]นวน\s*$|เงินสด|เงินทอน|ทอน|รับเงิน|ขอบคุณ|โทร|เลขประจำตัว|เลขที่|สมาชิก|คะแนน|www\.|\.com|お預[りか]|お釣り?|おつり|釣銭|現金|ありがとう|電話|找零|找赎|现金|現金|收款|谢谢|謝謝|받은\s*(금액|돈)|거스름돈|현금|카드|감사합니다|전화|ti[ềe]n\s*kh[áa]ch\s*đ[ưu]a|ti[ềe]n\s*th[ừu]a|ti[ềe]n\s*m[ặa]t|c[ảa]m\s*[ơo]n/i,
};

/** Header / footer lines that hold no money: branch, tax id, address, guests, invoice no. */
const INFO = /tax\s*[i1l]d|เลขประจำตัวผู้เสียภาษี|\bbranch\b|สาขา|\bguests?\b|ลูกค้า|ท่าน\b|\binvoice\b|ใบเสร็จ|ใบกำกับ|ซอย|ถนน|แขวง|ตำบล|อำเภอ|จังหวัด|กรุงเทพ|\b\d{5}\s*$/i;
/** Amounts the tax is worked out on — informational, not charges. */
const TAXABLE = /ที่มีภาษี|ก่อนภาษี|ที่คำนวณภาษี|ไม่มีภาษี|ยกเว้นภาษี|taxable|before\s*(tax|vat)|excl(uding)?\s*(tax|vat)/i;
const ROUNDING = /\bround(ing)?\b|ปัดเศษ/i;
const AFTER_ROUNDING = /หลังปัดเศษ|after\s*round/i;
const ITEM_COUNT = /^(?:items?|qty|จ[ำา]นวนรายการ|จ[ำา]นวน)\s*[:：]?\s*(\d+)\s*$/i;
const NOTE_LINE = /^(?:โน้ต|โน๊ต|โนต|note|หมายเหตุ|remark)\s*[:：]\s*(.*)$/i;
/** Add-ons printed under an item whose dash OCR lost: "เพิ่มอโวคาโด้", "ไม่ใส่ผัก". */
const ADDON_LINE = /^(?:เ[พหฟ]ิ[่้]?ม|ไม่ใส่|ไม่เอา|แยก|extra|add|no)\s*\S/i;
const OPTION_LINE = /^(?:[-+*>•~]\s*|(?:\d{1,2}|[Il|d])\s*[xX×]\s+)/;
const CATEGORY = /^(เครื่องดื่ม|อาหาร|ของหวาน|ของทานเล่น|drinks?|beverages?|foods?|desserts?)$/i;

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

/** A line that reads like words, not OCR noise: a Thai run, a Latin word of 4+ letters, or "(…)". */
function looksLikeWords(text: string): boolean {
  if (text.length > 40) return false;
  const thai = (text.match(/[\u0E01-\u0E2E\u0E30-\u0E33\u0E40-\u0E44]/g) ?? []).length;
  return thai >= 3 || /[A-Za-z]{4,}/.test(text) || /^\(.+\)$/.test(text);
}

/** Short junk the photo's edge leaves before a quantity, an option dash or a note ("SS 2 (1032) …", "ถา 1 …"). */
function stripEdgeJunk(text: string): string {
  const m = /^((?:[^\s\d]{1,2}\s+|[^\s\d]*[^\p{L}\p{M}\s\d][^\s\d]*\s+){1,3})(?=\d{1,3}\s+\S|[-~•]\s|\((?:\d|[A-Z])|(?:โน้ต|โน๊ต|โนต|note)\s*[:：])/iu.exec(text);
  return m ? text.slice(m[1].length) : text;
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

function clean(text: string): string {
  return text
    .replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))
    // foreign receipts: "¥1,200", "₩12,000", "1,200円", "12,000원", "RM 12.50", "S$8.90"
    .replace(/(?:[¥￥₩€£₫₱₭₹\\]|(?:HK|NT|S|A|US)?\$|\bRM|\bRp\.?)\s?(?=\d)/g, '')
    .replace(/(\d)\s?(?:円|원|元|đ|₫)(?=\s|$)/g, '$1')
    .replace(/[\t ]+/g, ' ')
    .replace(/[.…·]{3,}/g, ' ')
    // a space before the decimal point ("682 .00", "89 ,00")
    .replace(/(\d) ([.,]\d{2})(?=\s|$|\])/g, '$1$2')
    // "179,00" — OCR read the decimal point as a comma (thousands groups have 3 digits, so they are safe)
    .replace(/(\d),(\d{2})(?=\s|$)/g, '$1.$2')
    .trim()
    // junk from the photo's edge after the price ("89.00 j", "-9.80 bral")
    .replace(/(\d[.,]\d{2})(?:\s+(?!-?\d+[.,]\d{2}$)[^\s\d]{1,4}){1,3}$/u, '$1')
    // decimal point read as a space at the end of the line ("256 00", "-19 80")
    .replace(/(\d{2,}) (\d{2})$/, '$1.$2');
}

/** force: the user says this is a receipt, skip the "not a receipt" check. */
/**
 * OCR junk in front of a line: "= 1 x โชยุราเมง", "= | ข้าวคัตสึด้ง", "#8 1 x คู่หู", ": |แคชเชียร์".
 * A stray number before "1 x" goes too ("#8 1 x" → "1 x").
 */
/**
 * Rows rebuilt from a sparse read keep wide gaps between chunks. A short chunk of specks in front of
 * "1 x" or after the price is noise: "ona    1x ชาเขียว    39.00    pees". Runs on the raw line,
 * before clean() closes the gaps.
 */
function dropJunkChunks(raw: string): string {
  return raw
    .replace(/^\s*\S{1,4}\s{3,}(?=(?:\d{1,2}|[Il|])?\s*[xX×]\s)/, '')
    // "re    ps    : เหิ่มอโวคาโต้": Latin specks in front of a Thai line
    .replace(/^\s*(?:[A-Za-z]{1,3}\s{3,})+(?=[^A-Za-z]*[\u0E00-\u0E7F])/, '')
    .replace(/(\d[.,]\s?\d{2}\]?|\d)\s{3,}[^\s\d]{1,6}\s*$/, '$1');
}

function stripLeadJunk(text: string): string {
  // also a speck or two in front of the symbols: "e= | ข้าว", "me — 1 x ชาเขียว"
  const m = /^(?:[A-Za-z]{1,2}\s*(?=[=|:#;~*—]))?(?:[=|:#;~*—]+\s*)+/.exec(text);
  if (!m) return text;
  let rest = text.slice(m[0].length);
  rest = rest.replace(/^\d{1,2}\s+(?=\d{1,2}\s*[xX×]\s)/, '');
  return /^[\p{L}\d(]/u.test(rest) ? rest : text;
}

export function parseReceiptText(input: string | OcrLine[], opts: { force?: boolean } = {}): ParsedReceipt {
  const given: OcrLine[] =
    typeof input === 'string' ? input.split(/\r?\n/).map((text) => ({ text })) : input;
  // Vietnam, Indonesia and parts of Europe group thousands with a dot ("125.000", "1.250.000") and
  // print no satang. When the whole receipt reads that way, the dots are thousands separators.
  const DOT_GROUPS = /(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d.,])/g;
  const dotGroups = given.reduce((n, l) => n + ((l.text ?? '').match(DOT_GROUPS)?.length ?? 0), 0);
  const twoDecimals = given.reduce((n, l) => n + ((l.text ?? '').match(/\d[.,]\d{2}(?![\d])/g)?.length ?? 0), 0);
  const lines: OcrLine[] =
    dotGroups >= 2 && twoDecimals === 0
      ? given.map((l) => ({ ...l, text: (l.text ?? '').replace(DOT_GROUPS, (m) => m.replace(/\./g, ',')) }))
      : given;

  const out = emptyReceipt();

  let seenItem = false;
  let reachedTotals = false;
  const decimalPrices = lines.reduce((n, l) => n + (clean(l.text ?? '').match(/\d\.\d{2}(?=\s|$)/g)?.length ?? 0), 0);
  const receiptHasDecimals = decimalPrices >= 3;
  /** ใบที่พิมพ์จำนวนไว้หน้าชื่อทุกบรรทัด ("1 ชาเขียว 39.00") เลขหน้าเชื่อได้ว่าเป็นจำนวน */
  const leadQtyLines = lines.filter((l) => /^\d{1,2}\s+.*\p{L}.*\d\.\d{2}$/u.test(clean(l.text ?? ''))).length;

  // Receipts that print every item as "1 x ชื่อ 39.00": then a "1 x" line is never an option.
  const QTY_X = /^(?:\d{1,2}|[Il|])?\s*[xX×]\s+/;
  const xFormat =
    lines.filter((l) => {
      const t = stripLeadJunk(clean(fixDigits(dropJunkChunks(l.text ?? ''))));
      // option lines like "1x แก้วน้ำแข็ง 0.00" cost nothing; real items have a price
      return QTY_X.test(t) && (trailingNumber(t)?.value ?? 0) > 0;
    }).length >= 3;
  // On such a receipt everything above the first "1 x" line is the header (shop name, branch, tax ID),
  // never an item: "ปตท, พระราม 2" is a branch, not a dish priced 2 baht.
  const firstX = xFormat ? lines.findIndex((l) => QTY_X.test(stripLeadJunk(stripEdgeJunk(clean(fixDigits(dropJunkChunks(l.text ?? ''))))))) : -1;
  // Also the shop block at the top: everything down to the last "TAX INVOICE / TAX ID / POS ID /
  // ใบกำกับภาษี" line, as long as no priced line came before it.
  const firstPriced = lines.findIndex((l) => /\d[.,]\d{2}\s*$/.test(clean(fixDigits(dropJunkChunks(l.text ?? '')))));
  let headerEnd = -1;
  lines.slice(0, 14).forEach((l, i) => {
    if ((firstPriced === -1 || i < firstPriced) && /tax\s*(?:invoice|[i1l]d)|pos\s*id|ใบกำกับภาษี|เลขประจำตัวผู้เสียภาษี/i.test(l.text ?? '')) headerEnd = i;
  });
  const headerCut = headerEnd >= 0 ? headerEnd + 1 : Math.max(firstX, 0);

  for (const [lineNo, line] of lines.entries()) {
    const text = stripLeadJunk(stripEdgeJunk(clean(fixDigits(dropJunkChunks(line.text ?? '')))));
    if (!text) continue;
    const conf = typeof line.confidence === 'number' ? line.confidence : null;

    // Metadata that can appear anywhere.
    const table = /(?:table|tbl|โต๊ะ|โต๊ะ)\s*(?:no\.?)?\s*[:#]?\s*\+?([A-Za-z0-9-]+)/i.exec(text);
    if (table && !out.table) out.table = table[1];
    const staff = /(?:staff|server|waiter|waitress|cashier|พนักงาน)\s*[:：]?\s*([^\s:].*)$/i.exec(text);
    if (staff && !out.staff) out.staff = staff[1].replace(/\s{2,}.*/, '').trim();
    const date = DATE.exec(text);
    if (date && !out.date) {
      out.date = date[1];
      const at = /^\s+(\d{1,2}[:.]\d{2})(?!\d)/.exec(text.slice(date.index + date[0].length));
      if (at && !out.time) out.time = at[1].replace('.', ':');
    }
    const time = /(?:time|เวลา)\s*[:：]?\s*(\d{1,2}[:.]\d{2})/i.exec(text);
    if (time && !out.time) out.time = time[1].replace('.', ':');
    const guests = /(?:guests?|ลูกค้า.*?)\s*[:：]?\s*(\d{1,3})\s*(?:ท่าน|$)/i.exec(text);
    if (guests && out.guests === null && /guest|ท่าน/i.test(text)) out.guests = Number(guests[1]) || null;
    if (table || staff || (date && !trailingNumberLooksLikePrice(text))) continue;
    if (lineNo < headerCut) {
      out.unparsed.push(line.text.trim());
      continue;
    }
    const count = ITEM_COUNT.exec(text);
    if (count && seenItem) {
      out.itemCount = Number(count[1]);
      continue;
    }
    if (INFO.test(text) && !(seenItem && !reachedTotals && /\d\.\d{2}\s*$/.test(text))) {
      out.unparsed.push(line.text.trim());
      continue;
    }

    const num = trailingNumber(text);
    const prev = out.items[out.items.length - 1];

    // ── Lines that belong to the item above them ──────────────────
    const totalsWord = TAXABLE.test(text) || ROUNDING.test(text) || KW.subtotal.test(text) || KW.service.test(text) || KW.vat.test(text) || KW.total.test(text);
    if (totalsWord && !num && seenItem) {
      reachedTotals = true;
      out.unparsed.push(line.text.trim());
      continue;
    }
    if (prev && !reachedTotals) {
      // "#Pro DISCOUNT 20% -17.80": the item's own discount
      if (num && KW.discount.test(text)) {
        const amount = Math.abs(num.value);
        const rate = RATE.exec(text);
        const base = prev.lineTotal ?? 0;
        const byRate = rate ? round2((base * Number(rate[1])) / 100) : null;
        if (prev.discount === null && base > 0) {
          if (byRate !== null && Math.abs(byRate - amount) <= 0.05) prev.discount = amount;
          else if (byRate === null && (num.value < 0 || /^[#*-]/.test(text)) && amount <= base) prev.discount = amount;
          else if (byRate !== null) {
            // amount misread: the printed rate still tells us the discount, flagged for review
            prev.discount = byRate;
            if (!prev.uncertain.includes('lineTotal')) prev.uncertain.push('lineTotal');
            out.warnings.push(`ส่วนลดของ "${prev.name}" อ่านไม่ชัด คิดจาก ${rate![1]}% = ${byRate.toFixed(2)} กรุณาตรวจสอบ`);
          }
          if (prev.discount !== null) continue;
        }
      }
      const note = NOTE_LINE.exec(text);
      if (note) {
        prev.note = prev.note ? `${prev.note}, ${note[1].trim()}` : note[1].trim();
        continue;
      }
      // "1x แก้วน้ำแข็ง 0.00", "- Teri", "- 3L (Tower) Asahi 1,576.00"
      // When the items themselves are printed "1 x ชาเขียว 39.00", the next "1 x …" line is another item, not an option.
      const isItemX = QTY_X.test(text) && (xFormat || QTY_X.test(stripLeadJunk(prev.raw.trim())));
      if ((OPTION_LINE.test(text) && !isItemX) || (!num && ADDON_LINE.test(text) && prev.lineTotal !== null)) {
        const label = text.replace(OPTION_LINE, '').replace(PRICE_AT_END, '').trim();
        if (label && /\p{L}/u.test(label)) prev.options.push(label);
        if (num && num.value > 0 && (!receiptHasDecimals || /\d[.,]\d{2}\s*$/.test(text))) {
          // A set item prints 0.00 on its own line and the price on the option line.
          prev.lineTotal = round2((prev.lineTotal ?? 0) + num.value);
          prev.uncertain = prev.uncertain.filter((f) => f !== 'lineTotal');
          if (prev.qty) prev.unitPrice = round2(prev.lineTotal / prev.qty);
        }
        continue;
      }
      // A price alone on the next line ("119.00" under "1 เอ็นไก่เอวี")
      if (num && prev.lineTotal === null && !/\p{L}/u.test(text.replace(PRICE_AT_END, '')) && num.value > 0) {
        prev.lineTotal = num.value;
        prev.uncertain = prev.uncertain.filter((f) => f !== 'lineTotal');
        if (prev.qty && prev.qty <= 99) prev.unitPrice = round2(num.value / prev.qty);
        continue;
      }
      // A long name wrapped onto the next line ("ผัดเนย", "(355 ml)", "Karaage")
      if (!num && looksLikeWords(text) && !CATEGORY.test(text) && !KW.skip.test(text) && !/^\d{1,3}\s+\S/.test(text) && !/\d/.test(text.replace(/\([^)]*\)/g, ''))) {
        prev.name = prev.name ? `${prev.name} ${text}` : text;
        continue;
      }
    }

    const setField = (f: ParsedField) => {
      if (f.value !== null) return; // keep the first one found
      f.value = num ? Math.abs(num.value) : null;
      f.raw = text;
      f.confidence = conf;
    };
    // The last total line is what is paid ("มูลค่าสุทธิ 8,307.27" … "รวมทั้งสิ้น 8,307.00").
    const setTotal = () => {
      if (!num) return;
      out.total = { value: Math.abs(num.value), raw: text, confidence: conf };
      reachedTotals = true;
    };

    if (TAXABLE.test(text)) {
      reachedTotals = true;
      continue;
    }
    if (AFTER_ROUNDING.test(text) && num) {
      setTotal();
      continue;
    }
    if (ROUNDING.test(text) && num) {
      if (out.rounding.value === null) out.rounding = { value: num.value, raw: text, confidence: conf };
      reachedTotals = true;
      continue;
    }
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
      setTotal();
      continue;
    }
    if (KW.skip.test(text)) continue;


    // On a "1 x" receipt with satang prices, a dish line has "1 x" or a "39.00" price: "go 7" is noise
    if (num && !reachedTotals && xFormat && receiptHasDecimals && !QTY_X.test(text) && !/\d[.,]\d{2}\s*$/.test(text)) {
      out.unparsed.push(line.text.trim());
      continue;
    }
    if (num && !reachedTotals) {
      const item = parseItemLine(text, conf, line.text, receiptHasDecimals, leadQtyLines >= 3);
      const grossSoFar = out.items.reduce((sum, i) => sum + (i.lineTotal ?? 0), 0);
      if (item && !item.name && item.lineTotal !== null && out.items.length >= 5 && item.lineTotal >= grossSoFar * 0.5) {
        // a bare amount this large is a total whose label was lost, not a dish
        out.unparsed.push(line.text.trim());
        continue;
      }
      if (item) {
        out.items.push(item);
        seenItem = true;
        continue;
      }
    }

    // "1 (1041) Corn Bata" with its price on the next line
    const pending = !num && !reachedTotals ? /^(\d{1,2})\s+(?=.*\p{L})(.+)$/u.exec(text) : null;
    if (pending && !/[|;]|\s\d+\s/.test(pending[2])) {
      const item = parseItemLine(`${text} 0.00`, conf, line.text, receiptHasDecimals, leadQtyLines >= 3);
      if (item) {
        item.raw = line.text.trim();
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
  // a "1 x" receipt whose "1 x" OCR lost on one line: that line is 1 too, flagged
  if (xFormat) for (const it of out.items) if (it.qty === null && it.lineTotal !== null) {
    it.qty = 1;
    it.unitPrice = it.lineTotal;
    if (!it.uncertain.includes('qty')) it.uncertain.push('qty');
  }
  recoverTotal(out);
  fillFromTotal(out);
  repairDigitByTotal(out);
  if (!opts.force && !looksLikeReceipt(out, lines)) return notAReceipt(out, lines);
  out.currency = detectCurrency(lines.map((l) => l.text ?? '').join('\n'));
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

/** หน่วยที่ตามหลังตัวเลขในชื่อ: "633 ml", "600 g" เลขข้างหน้าเป็นขนาด ไม่ใช่จำนวน */
const SIZE_UNIT = '(?:ml|cc|cl|l|g|gm|kg|oz|cm|inch|มล|ซีซี|ลิตร|กรัม|ก\\.|กก|ซม|นิ้ว)(?![\\p{L}\\p{M}])';
const SIZE_FIRST = new RegExp(`^\\d+\\s*${SIZE_UNIT}`, 'iu');
const SIZE_IN_NAME = new RegExp(`\\d+\\s*${SIZE_UNIT}`, 'giu');
/** ไม่มีใครสั่งเมนูเดียวเกินนี้ในบรรทัดเดียว เลขที่ใหญ่กว่านี้คือชื่อเมนู ขนาด หรือราคา */
const MAX_QTY = 99;

/**
 * ตัวเลขท้ายชื่อเมนู ("Beer Chang 620", "Set 88") ติดมากับคอลัมน์ตัวเลข ทำให้เคยกลายเป็นจำนวน 620
 * เลขตัวแรกเป็นของชื่อ เมื่อเป็นจำนวนหรือราคาต่อชิ้นไม่ได้ (คูณหรือหารกับตัวที่เหลือแล้วไม่ลงตัวเลย)
 */
function firstBelongsToName(nums: NumToken[], anyDecimals: boolean): boolean {
  const [a, b, c] = nums;
  if (nums.length < 2 || a.hasDecimals || !Number.isInteger(a.value)) return false;
  // a bare "1500" on a receipt with satang may be 15.00 with its point lost
  const readings = (n: NumToken) => (!n.hasDecimals && anyDecimals && n.value >= 100 ? [n.value, n.value / 100] : [n.value]);
  if (nums.length === 3) {
    if (readings(a).some((x) => readings(b).some((y) => readings(c).some((z) => near(x * y, z))))) return false;
    if (a.value > MAX_QTY) return true;
    // "Beer 62 1 150.00": the real quantity is the smaller number right before the price
    return !b.hasDecimals && b.value > 0 && b.value < a.value && c.value > a.value;
  }
  if (a.value <= MAX_QTY || !b.hasDecimals) return false;
  return !readings(a).some((unit) => {
    const q = b.value / unit;
    return q >= 0.999 && q <= MAX_QTY && Math.abs(q - Math.round(q)) < 0.001;
  });
}

/**
 * Read one item line. Receipts print "name [qty] [unit price] total"; OCR sometimes drops the
 * decimal point ("1500" for 15.00) or misreads the last number. Values that could not be
 * cross-checked are flagged as uncertain so the user reviews them — nothing is silently assumed.
 */
function parseItemLine(text: string, conf: number | null, raw: string, receiptHasDecimals = false, receiptHasLeadQty = false): ParsedItem | null {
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
    if (/^[\p{L}]$/u.test(last) && /[\u0E00-\u0E7F]/.test(nameTokens.slice(0, -1).join(''))) {
      nameTokens.pop();
      continue;
    }
    // "x2", "2x" right before the price
    const times = /^(?:[xX×](\d{1,2})|(\d{1,2})[xX×])$/.exec(last);
    if (times && nums.length === 1) {
      nums.unshift({ value: Number(times[1] ?? times[2]), hasDecimals: false });
      nameTokens.pop();
      break;
    }
    if (/\d/.test(last) && /\p{L}/u.test(last) && !/^\d+(ml|g|kg|l|oz|pcs?|ชิ้น|ขวด|แก้ว)$/iu.test(last)) {
      nameTokens.pop();
      uncertain.add('lineTotal');
      continue;
    }
    // ...unless the line already starts with its quantity: "1 x แซลมอนซูชิ 2 คำ 69.00" keeps the 2 in the name
    if (!/^(?:\d{1,2}|[Il|])?\s*[xX×]\s+\S/.test(split.name) && nums.length < 3 && /^\d{1,2}$/.test(last) && nameTokens.length > 1 && !/\d/.test(nameTokens[nameTokens.length - 2])) {
      nums.unshift({ value: Number(last), hasDecimals: false });
      nameTokens.pop();
    }
    break;
  }
  /** numbers that turned out to be part of the name, so they are not a sign of a misread */
  const inName: string[] = [];
  if (nameTokens.some((t) => /\p{L}/u.test(t)) && firstBelongsToName(nums, receiptHasDecimals || nums.some((n) => n.hasDecimals))) {
    const word = String(nums.shift()!.value);
    nameTokens.push(word);
    inName.push(word);
  }
  const rawName = nameTokens.join(' ');

  let qty: number | null = null;
  let unit: NumToken | null = null;
  let total: NumToken = nums[nums.length - 1];
  if (nums.length === 3) {
    // "บุฟเฟ่ต์ 699 4 2796.00": some receipts print the price before the quantity
    const [a, b] = nums;
    const priceFirst = a.value > MAX_QTY && !b.hasDecimals && b.value <= MAX_QTY;
    qty = (priceFirst ? b : a).value;
    unit = priceFirst ? a : b;
  } else if (nums.length === 2) {
    // "ชุดเล็ก 89 89.00": the price printed twice, not 89 of them
    if (!nums[0].hasDecimals && nums[0].value > 0 && nums[0].value <= MAX_QTY && !(nums[0].value > 1 && near(nums[0].value, total.value))) qty = nums[0].value;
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
  // "1 x ชาเขียว"; OCR often turns the 1 into "l" or "|" or drops it ("x โชยุราเมง"): read as 1, flagged
  const lead = /^(\d{1,2}|[Il|])?\s*[xX×]\s+(?=\S)/.exec(body);
  if (lead && (lead[1] || /^\p{L}/u.test(body.slice(lead[0].length)))) {
    const guessed = !lead[1] || !/\d/.test(lead[1]);
    if (qty === null) {
      qty = guessed ? 1 : Number(lead[1]);
      if (guessed) uncertain.add('qty');
    }
    body = body.slice(lead[0].length);
  }
  // Quantity printed first: "1 A20 : แตงกวารสเผ็ด", "7 88 Pro Salmon", "398 (55)Special menu"
  const leadQty = !lead && !SIZE_FIRST.test(body) ? /^(\d{1,2}|\d{3}(?=\s*\())\s+(?=\S)/.exec(body) : null;
  if (leadQty && /\p{L}/u.test(body.slice(leadQty[0].length))) {
    const q = Number(leadQty[1]);
    const clean = lineTotal === null || near(round2(lineTotal / q) * q, lineTotal);
    if (qty === null && q > 1 && !clean && !receiptHasLeadQty) {
      // "7 Up 30.00": 30 baht doesn't split into 7, so the number is part of the name
      uncertain.add('qty');
    } else {
      if (qty !== null && qty !== q && nums.length === 2) {
        // "1 Set 88 199.00": the quantity is printed in front, the 88 belongs to the name
        body += ` ${qty}`;
        inName.push(String(qty));
        qty = q;
        unitPrice = null;
      } else if (qty === null) qty = q;
      else if (qty !== q) uncertain.add('qty');
      body = body.slice(leadQty[0].length);
    }
  }
  // Menu codes: "A20 :", "AG10 :", "(1041)", "(55)Special", "1041 Corn Bata"
  const codeM = SIZE_FIRST.test(body) || /^100\s*plus/i.test(body) ? null : /^(?:\((\d{1,6}|[A-Za-z]{1,2}\d{1,4})\)\s*|([A-Za-z]{1,2}\d{1,4}|\d{3,6})\s*[:：]?\s+)(?=\S)/.exec(body);
  if (codeM) {
    code = codeM[1] ?? codeM[2];
    body = body.slice(codeM[0].length);
  }
  if (qty !== null && qty > MAX_QTY) {
    // e.g. "398 (55)Special menu 398.00": the POS printed the price in the quantity column
    qty = lineTotal !== null && near(qty, lineTotal) ? 1 : null;
    unitPrice = qty ? lineTotal : null;
    uncertain.add('qty');
  } else if (qty && unitPrice === null && lineTotal !== null) {
    unitPrice = round2(lineTotal / qty);
  }
  const qtyAt = /\s(\d+)\s*[xX×@]\s*$/.exec(body);
  if (qtyAt && Number(qtyAt[1]) > MAX_QTY) {
    body = body.replace(/\s*[xX×@]\s*$/, ''); // "Singha 630 x 1 150.00": 630 is the size
    inName.push(qtyAt[1]);
  } else if (qtyAt) {
    if (qty === null) qty = Number(qtyAt[1]);
    else if (qty !== Number(qtyAt[1])) uncertain.add('qty');
    body = body.slice(0, qtyAt.index);
  }
  const name = body.replace(/^[^\p{L}\p{N}(]+|[^\p{L}\p{M}\p{N})]+$/gu, '').trim();
  if (!name || !/\p{L}/u.test(name)) {
    // The name was lost but real prices were read ("69.00 69.00"): keep the line, the user names it.
    if (!receiptHasDecimals || !nums.some((n) => n.hasDecimals) || !lineTotal) return null;
    uncertain.add('name');
    return { code, name: '', note: '', qty, unitPrice, lineTotal, discount: null, options: [], confidence: conf, uncertain: [...uncertain], raw: raw.trim() };
  }

  if (qty === null) uncertain.add('qty');
  // Stray numbers or junk left in the name usually mean the line was misread.
  const rest = inName.reduce((s, n) => s.replace(n, ''), name).replace(SIZE_IN_NAME, '');
  if (/(^|\s)\d{3,}(\s|$)/.test(rest) || /[|{}[\]<>]/.test(name)) {
    uncertain.add('name');
    uncertain.add('lineTotal');
  }
  if (conf !== null && conf < LOW_CONFIDENCE) {
    uncertain.add('name');
    uncertain.add('lineTotal');
  }

  return { code, name, note: '', qty, unitPrice, lineTotal, discount: null, options: [], confidence: conf, uncertain: [...uncertain], raw: raw.trim() };
}

/** No total keyword found? If the last "item" equals the sum of the others, it is the total line. */
/**
 * With a trusted receipt total, a single unreadable line can be derived as "total − everything else".
 * It stays flagged as uncertain and a warning says where the number came from.
 */
/** Digits OCR mixes up on thermal paper. */
const LOOKALIKE: Record<string, string[]> = { '3': ['5', '8'], '5': ['3', '6'], '6': ['5', '8'], '8': ['3', '6', '0'], '0': ['8'], '1': ['7'], '7': ['1'] };

/**
 * The items add up to more or less than the printed total, and exactly one price becomes right by
 * changing a single look-alike digit (59.00 → 39.00): use that, but flag it for the user to check.
 * Only prices OCR read with low confidence are candidates, and never when more than one would fit.
 */
function repairDigitByTotal(out: ParsedReceipt): void {
  if (out.total.value === null || !out.items.length) return;
  const gap = receiptCheck(out).gap;
  if (gap === null || Math.abs(gap) < 0.01) return;
  const fixes: { item: ParsedItem; value: number }[] = [];
  for (const item of out.items) {
    // only a price OCR itself was unsure about (thermal print, low contrast): never a confident one
    if (item.lineTotal === null || item.confidence === null || item.confidence >= 60) continue;
    const digits = item.lineTotal.toFixed(2);
    for (let i = 0; i < digits.length; i++) {
      for (const alt of LOOKALIKE[digits[i]] ?? []) {
        const value = Number(digits.slice(0, i) + alt + digits.slice(i + 1));
        // gap = total - items: the new price must close it exactly
        if (value > 0 && Math.abs(item.lineTotal + gap - value) < 0.01) fixes.push({ item, value });
      }
    }
  }
  if (fixes.length !== 1) return;
  const { item, value } = fixes[0];
  out.warnings.push(`ราคา "${item.name || item.raw}" อ่านได้ ${item.lineTotal!.toFixed(2)} หนูแก้เป็น ${value.toFixed(2)} ให้ตรงกับยอดรวม ช่วยดูใบจริงอีกที`);
  item.lineTotal = value;
  if (item.qty) item.unitPrice = round2(value / item.qty);
  if (!item.uncertain.includes('lineTotal')) item.uncertain.push('lineTotal');
}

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
  r.warnings.push(`ราคา "${item.name}" อ่านไม่ชัด คำนวณจากยอดสุทธิ ${rest.toFixed(2)} กรุณาตรวจสอบ`);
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

/** Words printed on receipts and almost nowhere else. */
const RECEIPT_WORDS =
  /tax\s*invoice|receipt|vat\s*incl|sub\s*-?\s*total|grand\s*total|cashier|change\s*due|ใบเสร็จ|ใบกำกับภาษี|รวมทั้งสิ้น|ยอดรวม|ยอดสุทธิ|รวมเงิน|รับเงิน|เงินทอน|แคชเชียร์|ภาษีมูลค่าเพิ่ม|ค่าบริการ|ขอบคุณที่ใช้บริการ|領収書|領収証|レシート|合計|小計|お釣り|영수증|합계|소계|발행|收据|发票|發票|合计|小计|h[óo]a\s*đ[ơo]n|t[ổo]ng\s*c[ộo]ng|struk|resit|kembalian/gi;

/** Source code, markup, config: braces, semicolons, keywords, operators. */
const CODE_LINE =
  /[{};]\s*$|^\s*(import|export|const|let|var|function|def|class|return|if|else|for|while|public|private|static|async|await|from|package|interface|type|#include|#define)\b|=>|===?|!==?|&&|\|\||\+=|<\/?[a-z][\w-]*[ >]|^\s*(\/\/|\/\*|\*|#)\s|\w\(.*\)\s*;?\s*$|\w+\.\w+\(/;

/**
 * Is this a receipt at all? It must carry money: a total, a subtotal, or several prices with satang.
 * Text that reads like code is never a receipt, whatever numbers it holds.
 */
function looksLikeReceipt(r: ParsedReceipt, lines: OcrLine[]): boolean {
  const texts = lines.map((l) => (l.text ?? '').trim()).filter(Boolean);
  if (!texts.length) return false;
  // Words only receipts print ("TAX INVOICE", "RECEIPT", "รวมทั้งสิ้น", "เงินทอน"…). Two or more = a receipt,
  // even when OCR lost the prices: better to show the unread lines than to say "not a receipt".
  const marks = new Set(texts.flatMap((t) => (t.match(RECEIPT_WORDS) ?? []).map((w) => w.toLowerCase().replace(/\s+/g, ''))));
  const code = texts.filter((t) => CODE_LINE.test(t)).length;
  // Code is never a receipt, even code about receipts. OCR noise on a real receipt can look like a few code
  // lines ("||", "==="), so with receipt words present it takes much more code to say no.
  if (code >= 3 && code / texts.length >= (marks.size >= 2 ? 0.4 : 0.2)) return false;
  if (marks.size >= 2) return true;
  const decimals = texts.filter((t) => /\d[.,]\d{2}(?:\s|$)/.test(clean(t))).length;
  const hasTotal = (r.total.value ?? 0) > 0 || (r.subtotal.value ?? 0) > 0;
  if (hasTotal && r.items.length > 0) return true;
  return decimals >= 3 && r.items.length >= 2;
}

function emptyReceipt(): ParsedReceipt {
  return {
    notReceipt: false,
    restaurant: null,
    date: null,
    time: null,
    table: null,
    staff: null,
    guests: null,
    itemCount: null,
    currency: null,
    items: [],
    subtotal: emptyField(),
    serviceCharge: { ...emptyField(), rate: null },
    vat: { ...emptyField(), rate: null },
    discount: emptyField(),
    rounding: emptyField(),
    total: emptyField(),
    unparsed: [],
    warnings: [],
  };
}

function notAReceipt(r: ParsedReceipt, lines: OcrLine[]): ParsedReceipt {
  const empty = emptyReceipt();
  return {
    ...empty,
    notReceipt: true,
    items: [],
    unparsed: lines.map((l) => (l.text ?? '').trim()).filter(Boolean),
    warnings: ['รูปนี้ไม่เหมือนใบเสร็จ ไม่พบราคาหรือยอดรวม หนูเลยไม่เพิ่มรายการให้ ลองถ่ายใบเสร็จใหม่อีกครั้ง'],
  };
}

export interface ReceiptCheck {
  /** Sum of item lines as printed */
  itemsGross: number;
  /** Sum of item lines after their own discounts */
  itemsNet: number;
  itemDiscounts: number;
  /** Bill-level discount that is not just the item discounts added up */
  extraDiscount: number;
  /** What the items should add up to (net), worked back from the printed total; null without a total */
  expectedNet: number | null;
  /** expectedNet − itemsNet: positive = something is missing */
  gap: number | null;
}

/** One place for the arithmetic of a receipt, used by the parser's warnings and by the review screen. */
export function receiptCheck(r: ParsedReceipt): ReceiptCheck {
  const itemsGross = round2(r.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0));
  const itemDiscounts = round2(r.items.reduce((s, i) => s + (i.discount ?? 0), 0));
  const itemsNet = round2(itemsGross - itemDiscounts);
  const billDiscount = r.discount.value ?? 0;
  // "Discount: -364.60" under the subtotal is usually the item discounts added up: count it once.
  const extraDiscount = itemDiscounts > 0 && Math.abs(billDiscount - itemDiscounts) <= 0.05 ? 0 : billDiscount;
  let expectedNet: number | null = null;
  if (r.total.value !== null) {
    expectedNet = round2(
      r.total.value - (r.serviceCharge.value ?? 0) - (r.vat.value ?? 0) - (r.rounding.value ?? 0) + extraDiscount,
    );
    // VAT already included in the prices: the total does not add it on top.
    if (r.vat.value !== null && Math.abs(expectedNet - itemsNet) > 1.5 && Math.abs(expectedNet + r.vat.value - itemsNet) <= 1.5) {
      expectedNet = round2(expectedNet + r.vat.value);
    }
  }
  return { itemsGross, itemsNet, itemDiscounts, extraDiscount, expectedNet, gap: expectedNet === null ? null : round2(expectedNet - itemsNet) };
}

/**
 * The arithmetic checks (items vs subtotal, piece count, total vs items + charges). They depend on the
 * items, so the review screen calls this again after every edit instead of showing what was true when
 * the photo was read.
 */
export function totalsWarnings(r: ParsedReceipt): string[] {
  const out: string[] = [];
  const c = receiptCheck(r);
  if (!r.items.length) out.push('อ่านรายการไม่พบ กรุณาเพิ่มรายการเอง');
  if (r.subtotal.value !== null && Math.abs(c.itemsGross - r.subtotal.value) > 0.01 && Math.abs(c.itemsNet - r.subtotal.value) > 0.01) {
    out.push(
      `ผลรวมรายการที่อ่านได้ (${c.itemsGross.toFixed(2)}) ไม่ตรงกับยอดรวมในใบเสร็จ (${r.subtotal.value.toFixed(2)}) อาจมีรายการที่อ่านผิดหรือตกหล่น`,
    );
  }
  if (r.itemCount !== null && r.items.every((i) => i.qty !== null && !i.uncertain.includes('qty'))) {
    const qtySum = r.items.reduce((s, i) => s + (i.qty ?? 0), 0);
    if (qtySum !== r.itemCount) out.push(`ใบเสร็จบอก ${r.itemCount} ชิ้น แต่อ่านได้ ${qtySum} ชิ้น อาจมีรายการตกหล่น`);
  }
  if (r.total.value === null) out.push('ไม่พบยอดสุทธิ (Total) กรุณาตรวจสอบหรือกรอกเอง');
  else if (c.gap !== null && Math.abs(c.gap) > 1.5) {
    out.push(
      `ยอดสุทธิ ${r.total.value.toFixed(2)} ไม่ตรงกับ รายการ + ค่าบริการ + ภาษี - ส่วนลด (${round2(r.total.value - c.gap).toFixed(2)}) ตรวจสอบตัวเลขที่ไฮไลต์`,
    );
  }
  return out;
}

/**
 * Warnings to show while the person edits the read receipt: what the reader noticed in the photo
 * (unclear discounts, corrected prices) plus the arithmetic checks redone on the items as they are now.
 */
const TOTALS_WARNING = /^(อ่านรายการไม่พบ|ผลรวมรายการที่อ่านได้ \(|ใบเสร็จบอก \d+ ชิ้น|ไม่พบยอดสุทธิ|ยอดสุทธิ [\d.,]+ ไม่ตรงกับ)/;
export function reviewWarnings(r: ParsedReceipt): string[] {
  return [...r.warnings.filter((w) => !TOTALS_WARNING.test(w)), ...totalsWarnings(r)].filter((w, i, a) => a.indexOf(w) === i);
}

function validate(r: ParsedReceipt) {
  r.warnings.push(...totalsWarnings(r));
}
