/**
 * Bills in another currency. Every amount in the bill stays in the receipt's own currency (what is
 * printed). Only what people pay is converted to baht: the summary, the text sent to LINE and the
 * PromptPay QR. The rate is fetched by the server (GET /api/fx) and can be edited by hand.
 */
import { round2 } from './money.ts';

export interface BillCurrency {
  /** ISO 4217, e.g. "JPY" */
  code: string;
  /** Baht for 1 unit of `code`, e.g. 0.2265 for JPY */
  rate: number;
  /** Date of the rate, "2026-12-07" */
  rateDate: string;
  /** auto = fetched, manual = typed by someone (e.g. their card's rate) */
  source: 'auto' | 'manual';
}

export interface CurrencyInfo {
  code: string;
  /** Thai name as shown to users */
  name: string;
  symbol: string;
}

/** Currencies people bring back from trips, most common first. */
export const CURRENCIES: CurrencyInfo[] = [
  { code: 'THB', name: 'บาท', symbol: '฿' },
  { code: 'JPY', name: 'เยน (ญี่ปุ่น)', symbol: '¥' },
  { code: 'KRW', name: 'วอน (เกาหลี)', symbol: '₩' },
  { code: 'CNY', name: 'หยวน (จีน)', symbol: '¥' },
  { code: 'HKD', name: 'ดอลลาร์ฮ่องกง', symbol: 'HK$' },
  { code: 'TWD', name: 'ดอลลาร์ไต้หวัน', symbol: 'NT$' },
  { code: 'SGD', name: 'ดอลลาร์สิงคโปร์', symbol: 'S$' },
  { code: 'MYR', name: 'ริงกิต (มาเลเซีย)', symbol: 'RM' },
  { code: 'VND', name: 'ดอง (เวียดนาม)', symbol: '₫' },
  { code: 'IDR', name: 'รูเปียห์ (อินโดนีเซีย)', symbol: 'Rp' },
  { code: 'PHP', name: 'เปโซ (ฟิลิปปินส์)', symbol: '₱' },
  { code: 'LAK', name: 'กีบ (ลาว)', symbol: '₭' },
  { code: 'USD', name: 'ดอลลาร์สหรัฐ', symbol: '$' },
  { code: 'EUR', name: 'ยูโร', symbol: '€' },
  { code: 'GBP', name: 'ปอนด์', symbol: '£' },
  { code: 'AUD', name: 'ดอลลาร์ออสเตรเลีย', symbol: 'A$' },
  { code: 'CHF', name: 'ฟรังก์สวิส', symbol: 'CHF' },
  { code: 'INR', name: 'รูปี (อินเดีย)', symbol: '₹' },
];

export const currencyInfo = (code: string): CurrencyInfo => CURRENCIES.find((c) => c.code === code) ?? { code, name: code, symbol: code };

/** The bill's currency is not baht and has a usable rate. */
export const isForeign = (c: BillCurrency | null | undefined): c is BillCurrency => !!c && c.code !== 'THB' && c.rate > 0;

/** Amount in the bill's currency → baht (2 decimals). Baht bills pass through. */
export function toThb(amount: number, c: BillCurrency | null | undefined): number {
  return isForeign(c) ? round2(amount * c.rate) : amount;
}

/**
 * Guess the receipt's currency from its text. Returns null when it looks Thai or there is no clear
 * sign. Only a suggestion: the app asks the person before using it.
 */
export function detectCurrency(text: string): string | null {
  const t = text;
  if (/฿|บาท|\bTHB\b|ภาษีมูลค่าเพิ่ม|ใบเสร็จ/.test(t)) return null;
  const hits: [string, RegExp][] = [
    ['KRW', /₩|\bKRW\b|원|합계|부가세/],
    ['JPY', /円|\bJPY\b|合計|小計|税込|消費税|お預り|ご来店/],
    ['CNY', /\bCNY\b|\bRMB\b|元|人民币|合计|发票/],
    ['HKD', /\bHK\$|\bHKD\b|港幣/],
    ['TWD', /\bNT\$|\bTWD\b|統一發票/],
    ['SGD', /\bS\$|\bSGD\b|\bGST\b.*\b9%/],
    ['MYR', /\bRM\s?\d|\bMYR\b|\bSST\b/],
    ['VND', /₫|\bVND\b|\bđ\b|Tổng|Thành tiền/i],
    ['IDR', /\bRp\.?\s?\d|\bIDR\b|Jumlah|Kembali/],
    ['PHP', /₱|\bPHP\b/],
    ['LAK', /₭|\bLAK\b|ກີບ/],
    ['EUR', /€|\bEUR\b|MwSt|TVA\b|IVA\b/],
    ['GBP', /£|\bGBP\b/],
    ['INR', /₹|\bINR\b|\bGSTIN\b/],
    ['AUD', /\bA\$|\bAUD\b/],
    ['USD', /\bUSD\b|US\$|\bSales Tax\b/],
  ];
  for (const [code, re] of hits) if (re.test(t)) return code;
  return null;
}
