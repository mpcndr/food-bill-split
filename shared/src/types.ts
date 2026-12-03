// Core data model shared by the client and the server.
// Money is stored in baht as plain numbers; all rounding happens in money.ts.

export interface Person {
  id: string;
  name: string;
}

export interface Receipt {
  id: string;
  /** Receipt number as shown in the sheet column "ใบ" (#1, #2, ...). */
  no: number;
  table: string;
  staff: string;
  /** Total printed on the receipt. null = unknown (never guessed). */
  statedTotal: number | null;
}

/** Fields that OCR/import could not read with confidence. Shown highlighted in the UI. */
export type ItemField = 'code' | 'name' | 'qty' | 'lineTotal';

export interface BillItem {
  id: string;
  receiptId: string;
  /** Column B "รหัส" */
  code: string;
  /** Column C "รายการ" (name as printed on the receipt) */
  name: string;
  /** Column D "คำแปล (ไทย)" */
  nameTh: string;
  /** Column E "ตัวเลือก / หมายเหตุ" */
  note: string;
  /** Column F "รวม (ชิ้น)". null = unknown. */
  qty: number | null;
  /** Column H "ราคารวม ฿". null = unknown. */
  lineTotal: number | null;
  /** Portions eaten per person (columns I..N). personId -> portions; 0 / missing = did not eat. */
  shares: Record<string, number>;
  /** Fields that still need a human check. */
  uncertain?: ItemField[];
}

export type ChargeKind = 'service' | 'vat' | 'discount' | 'other';
export type ChargeSplit = 'equal' | 'proportional';

export interface Charge {
  id: string;
  kind: ChargeKind;
  label: string;
  /** Always entered as a positive number. Discounts are subtracted. */
  amount: number;
  /** Percentage used to compute it (e.g. 10 for SC 10%), informational only. */
  rate?: number | null;
  split: ChargeSplit;
  /** Receipt the charge belongs to (null = whole bill). */
  receiptId: string | null;
}

export type SplitMode = 'by-item' | 'equal';

export interface Bill {
  id: string;
  title: string;
  restaurant: string;
  date: string;
  people: Person[];
  receipts: Receipt[];
  items: BillItem[];
  charges: Charge[];
  splitMode: SplitMode;
  /** Spread the small gap between the calculated total and the printed receipt total. */
  matchStatedTotal: boolean;
  /** ปัดเศษให้น้องขอทาน — แต่ละคนเลือกเอง: personId -> ปัดขึ้นทีละกี่บาท (1/5/10). ไม่มี = ไม่ปัด. */
  tipBy?: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface Issue {
  level: 'error' | 'warning' | 'info';
  message: string;
  /** Spreadsheet row (1-based) or item id the issue refers to, when known. */
  row?: number;
  itemId?: string;
}
