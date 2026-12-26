// Core data model shared by the client and the server.
import type { BillCurrency } from './currency.ts';
// Money is stored in baht as plain numbers; all rounding happens in money.ts.

/**
 * Who created an object. Set by the server only — values sent by a client are ignored.
 * Deleting an object is allowed only for its creator (see permissions.ts).
 */
export interface Owned {
  createdBy?: string;
}

export interface Person extends Owned {
  id: string;
  name: string;
  /** The app user this person is ("นี่คือฉัน"). Set through the claim action, checked by the server. */
  userId?: string;
}

export interface Receipt extends Owned {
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

export interface BillItem extends Owned {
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

export interface Charge extends Owned {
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
  /** Entered as a % in the app: the amount follows the food total when items change (charges.ts). Not set = the amount is final (from the receipt, or typed in baht). */
  auto?: boolean;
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
  /** Receipt currency and its rate to baht. Missing = baht. */
  currency?: BillCurrency | null;
  /** ปัดเศษให้น้องขอทาน — แต่ละคนเลือกเอง: personId -> ปัดขึ้นทีละกี่บาท (1/5/10). ไม่มี = ไม่ปัด. */
  tipBy?: Record<string, number>;
  /** คนออกเงินยืนยันว่าได้รับเงินแล้ว: personId -> ISO time. Only the payer (collectorOf in permissions.ts). */
  paidAt?: Record<string, string>;
  /** When the owner first sent the amounts to the group (ส่งยอด). Owner only. */
  sentAt?: string;
  /** The person who paid the restaurant (personId). Everybody else transfers to them. Chosen by the owner. */
  payerId?: string | null;
  /** The payer confirmed all the money arrived: the bill is finished and read-only, for good. */
  closedAt?: string;
  /** Creator of the bill. Set by the server. */
  ownerId?: string;
  /** Other users in the bill room and their role. Changed by the owner only. */
  members?: Record<string, MemberRole>;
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

/** 'pending' = asked to join, not approved yet: sees nothing. */
export type MemberRole = 'editor' | 'pending';
