/**
 * The Google Sheets template "หารค่าข้าว" → sheet "หารค่าอาหาร" is the source of truth for
 * import and export. This module describes its layout and converts between it and a Bill.
 *
 * Layout (N = number of people, columns are 0-based here, letters for N = 6):
 *   row 1  A1:U1   title  "🍣  ใบเสร็จอาหารญี่ปุ่น — ร้าน SUPER  |  07/11/26  |  รวม 2 ใบเสร็จ  |  หารค่าอาหาร 6 คน"
 *   row 2  A2:H2   receipts "ใบเสร็จ 1: โต๊ะ B1  พนักงาน: Orawan  ยอด 8,307 ฿     |     ใบเสร็จ 2: ..."
 *          I2:U2   totals   "รวมค่าอาหาร: … ฿  │  Service Charge รวม: … ฿  │  VAT รวม: … ฿  │  SC+VAT ÷ 6 = … ฿/คน  │  รวมทั้งสิ้น: … ฿"
 *   row 3  hints
 *   row 4  I..N names (orange, editable), O..T =I4..=N4, U "เช็ค"
 *   row 5  section headers, row 6 column headers, row 7 blank (rows 1-7 frozen)
 *   row 8+ items: A "#1" | B รหัส | C รายการ | D คำแปล | E หมายเหตุ | F รวม(ชิ้น) |
 *          G =IF(SUM(I:N)=0,"",H/SUM(I:N)) | H ราคารวม | I..N portions (yellow) |
 *          O..T =IF(I=0,"",I*G) | U check
 *          receipts after the first start with a separator row "── ใบเสร็จที่ 2  (โต๊ะ 81) ───…"
 *   blank row, then: "ยอดค่าอาหารรวม (ตามที่กิน)" (O = SUM of item amounts, I = mirror),
 *          one row per charge (values per person, I = mirror), blank row,
 *          "💳  รวมทั้งสิ้นที่ต้องจ่าย (฿)" (O = sum of rows above), check row.
 */
import type { Bill, BillItem, Charge, Issue, Receipt } from './types.ts';
import type { CellValue, Grid } from './csv.ts';
import { computeSplit, effectiveShares, type SplitResult } from './split.ts';
import { formatMoney, formatMoneyShort, parseNumber, round2 } from './money.ts';
import { newCharge, newId, newItem, newPerson, newReceipt } from './factory.ts';

export const SHEET_NAME = 'หารค่าอาหาร';
export const FIRST_PERSON_COL = 8; // I
export const FROZEN_ROWS = 7;

export type StyleName =
  | 'title' | 'receipts' | 'totals' | 'hint' | 'hintCalc' | 'hintCheck'
  | 'nameHint' | 'nameInput' | 'nameCalc' | 'checkHead'
  | 'secHead' | 'secInput' | 'secCalc' | 'secCheck'
  | 'colHead' | 'colInput' | 'colCalc' | 'colCheck'
  | 'itemText' | 'itemNote' | 'itemQty' | 'itemMoney' | 'itemMoneyBold'
  | 'share' | 'amount' | 'check' | 'separator'
  | 'sumLabelBold' | 'sumLabel' | 'sumMirror' | 'sumAmountBold' | 'sumAmount' | 'sumBlank'
  | 'totalLabel' | 'totalAmount' | 'checkLabel' | 'checkResult';

export interface StyleDef {
  fill?: string;
  color?: string;
  bold?: boolean;
  size?: number;
  numFmt?: string;
  align?: 'left' | 'center' | 'right';
  wrap?: boolean;
}

const MONEY = '#,##0.00';
/** Colours taken from the template (effectiveFormat of the reference sheet). */
export const STYLES: Record<StyleName, StyleDef> = {
  title: { fill: '1A3A5C', color: 'FFFFFF', bold: true, size: 14 },
  receipts: { fill: 'D6E4F7', color: '1A3A5C' },
  totals: { fill: 'FFF0CD', color: '7B3F00' },
  hint: { fill: 'FFF3CC', color: '5C3D00' },
  hintCalc: { fill: 'EBF3E8', color: '375623' },
  hintCheck: { fill: 'F2F2F2' },
  nameHint: { fill: 'F2F2F2', color: '808080' },
  nameInput: { fill: 'FCE4D6', color: '7B3F00', bold: true, align: 'center' },
  nameCalc: { fill: 'C6EFCE', color: '375623', bold: true, align: 'center' },
  checkHead: { fill: 'D9B3FF', color: '4B0082', bold: true, align: 'center' },
  secHead: { fill: '2E75B6', color: 'FFFFFF', bold: true },
  secInput: { fill: 'D6A500', color: 'FFFFFF', bold: true, align: 'center' },
  secCalc: { fill: '375623', color: 'FFFFFF', bold: true, align: 'center' },
  secCheck: { fill: '7030A0', color: 'FFFFFF', bold: true, align: 'center' },
  colHead: { fill: '2E75B6', color: 'FFFFFF', bold: true, align: 'center', wrap: true },
  colInput: { fill: 'B8860B', color: 'FFFFFF', bold: true, align: 'center', wrap: true },
  colCalc: { fill: '2E7D32', color: 'FFFFFF', bold: true, align: 'center', wrap: true },
  colCheck: { fill: '6A0DAD', color: 'FFFFFF', bold: true, align: 'center', wrap: true },
  itemText: { fill: 'DEEAF1' },
  itemNote: { fill: 'DEEAF1', color: '595959' },
  itemQty: { fill: 'DEEAF1', bold: true, align: 'center' },
  itemMoney: { fill: 'DEEAF1', numFmt: MONEY },
  itemMoneyBold: { fill: 'DEEAF1', bold: true, numFmt: MONEY },
  share: { fill: 'FFEB9C', align: 'center' },
  amount: { fill: 'EBF3E8', numFmt: MONEY },
  check: { fill: 'F5F5F5', align: 'center' },
  separator: { fill: '2E75B6', color: 'FFFFFF', bold: true },
  sumLabelBold: { fill: 'FFF2CC', color: '5C3D00', bold: true },
  sumLabel: { fill: 'FFF2CC', color: '5C3D00' },
  sumMirror: { fill: 'FFF2CC', numFmt: MONEY },
  sumAmountBold: { fill: 'FFF2CC', color: '5C3D00', bold: true, numFmt: MONEY },
  sumAmount: { fill: 'FFF2CC', color: '5C3D00', numFmt: MONEY },
  sumBlank: { fill: 'FFF2CC' },
  totalLabel: { fill: '1A3A5C', color: 'FFFFFF', bold: true, size: 12 },
  totalAmount: { fill: '1A3A5C', color: 'FFD700', bold: true, numFmt: MONEY },
  checkLabel: { fill: 'F2F2F2', color: '808080' },
  checkResult: { fill: 'F2F2F2', color: '1A3A5C', bold: true },
};

export interface CellSpec {
  /** Value (for formulas: the computed result, so CSV export and cached values are right). */
  v: CellValue;
  f?: string;
  s?: StyleName;
}

export interface Merge {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface SheetSpec {
  name: string;
  rows: (CellSpec | null)[][];
  merges: Merge[];
  /** Column widths in pixels (as in Google Sheets). */
  colWidths: number[];
  /** Row heights in pixels, by 0-based row index. */
  rowHeights: Record<number, number>;
  frozenRows: number;
}

export function colLetter(c: number): string {
  let s = '';
  let n = c + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function layout(n: number) {
  const name0 = FIRST_PERSON_COL;
  const amt0 = FIRST_PERSON_COL + n;
  const check = FIRST_PERSON_COL + 2 * n;
  return { n, name0, amt0, check, last: check };
}

function chargeGroupKey(c: Charge): string {
  return c.kind === 'other' ? `other:${c.label}:${c.split}` : `${c.kind}:${c.split}`;
}

const SHORT: Record<Charge['kind'], string> = { service: 'SC', vat: 'VAT', discount: 'ส่วนลด', other: '' };

interface ChargeGroup {
  key: string;
  kind: Charge['kind'];
  label: string;
  split: Charge['split'];
  amount: number; // signed
  perPerson: number[]; // rounded to satang, signed
}

function groupCharges(bill: Bill, split: SplitResult): ChargeGroup[] {
  const groups = new Map<string, ChargeGroup>();
  bill.charges.forEach((c, idx) => {
    const res = split.charges[idx];
    const key = chargeGroupKey(c);
    let g = groups.get(key);
    if (!g) {
      let label = c.label;
      if (c.kind === 'service') label = 'Service Charge';
      if (c.kind === 'vat') {
        const rates = new Set(bill.charges.filter((x) => x.kind === 'vat').map((x) => x.rate ?? null));
        const rate = rates.size === 1 ? [...rates][0] : null;
        label = rate ? `ภาษีมูลค่าเพิ่ม ${rate}%` : 'ภาษีมูลค่าเพิ่ม';
      }
      if (c.kind === 'discount') label = 'ส่วนลด';
      g = { key, kind: c.kind, label, split: c.split, amount: 0, perPerson: bill.people.map(() => 0) };
      groups.set(key, g);
    }
    g.amount += res.signedAmount;
    bill.people.forEach((p, i) => (g!.perPerson[i] += res.perPerson[p.id]));
  });
  for (const g of groups.values()) {
    g.amount = round2(g.amount);
    g.perPerson = g.perPerson.map(round2);
  }
  return [...groups.values()];
}

function chargeRowLabel(g: ChargeGroup, n: number): string {
  const total = formatMoney(Math.abs(g.amount));
  if (g.split === 'equal') {
    const per = formatMoney(Math.abs(g.amount) / n);
    return `${g.label} รวม ${total} ฿  ÷  ${n} คน  =  ${per} ฿ / คน  (หารเท่ากัน)`;
  }
  return `${g.label} รวม ${total} ฿  (หารตามสัดส่วนที่กิน)`;
}

export function titleText(bill: Bill): string {
  const head = bill.restaurant ? `${bill.title} — ร้าน ${bill.restaurant}` : bill.title;
  const parts = [head];
  if (bill.date) parts.push(bill.date);
  parts.push(`รวม ${bill.receipts.length} ใบเสร็จ`, `หารค่าอาหาร ${bill.people.length} คน`);
  return parts.join('  |  ');
}

export function receiptsText(bill: Bill): string {
  return sortedReceipts(bill)
    .map((r) => {
      let s = `ใบเสร็จ ${r.no}:`;
      if (r.table) s += ` โต๊ะ ${r.table}`;
      if (r.staff) s += `  พนักงาน: ${r.staff}`;
      if (r.statedTotal !== null) s += `  ยอด ${formatMoneyShort(r.statedTotal)} ฿`;
      return s;
    })
    .join('     |     ');
}

function sortedReceipts(bill: Bill): Receipt[] {
  return [...bill.receipts].sort((a, b) => a.no - b.no);
}

/** Build the export sheet in the template layout. */
export function buildTemplateSheet(bill: Bill, split: SplitResult = computeSplit(bill)): SheetSpec {
  const n = bill.people.length;
  if (n < 1) throw new Error('ต้องมีอย่างน้อย 1 คนก่อน export');
  const L = layout(n);
  const rows: (CellSpec | null)[][] = [];
  const merges: Merge[] = [];
  const set = (r: number, c: number, cell: CellSpec) => {
    while (rows.length <= r) rows.push([]);
    const row = rows[r];
    while (row.length <= L.last) row.push(null);
    row[c] = cell;
  };
  const fill = (r: number, c1: number, c2: number, s: StyleName) => {
    for (let c = c1; c <= c2; c++) set(r, c, { v: null, s });
  };
  const merge = (r: number, c1: number, c2: number) => {
    if (c2 > c1) merges.push({ r1: r, c1, r2: r, c2 });
  };
  const nameL = (i: number) => colLetter(L.name0 + i);
  const amtL = (i: number) => colLetter(L.amt0 + i);
  const firstName = nameL(0);
  const lastName = nameL(n - 1);
  const firstAmt = amtL(0);
  const lastAmt = amtL(n - 1);

  const groups = groupCharges(bill, split);

  // Row 1 — title
  fill(0, 0, L.last, 'title');
  set(0, 0, { v: titleText(bill), s: 'title' });
  merge(0, 0, L.last);

  // Row 2 — receipts / totals
  fill(1, 0, 7, 'receipts');
  set(1, 0, { v: receiptsText(bill), s: 'receipts' });
  merge(1, 0, 7);
  const totalsParts = [`รวมค่าอาหาร: ${formatMoney(split.itemsSubtotal)} ฿`];
  for (const g of groups) {
    const name = g.kind === 'vat' ? 'VAT' : g.kind === 'discount' ? 'ส่วนลด' : g.label;
    totalsParts.push(`${name} รวม: ${formatMoney(Math.abs(g.amount))} ฿`);
  }
  if (groups.length && groups.every((g) => g.split === 'equal')) {
    const abbrev = groups.map((g) => SHORT[g.kind] || g.label).join('+');
    const per = groups.reduce((s, g) => s + g.amount, 0) / n;
    totalsParts.push(`${abbrev} ÷ ${n} = ${formatMoney(per)} ฿/คน`);
  }
  totalsParts.push(`รวมทั้งสิ้น: ${formatMoneyShort(split.grandTotal)} ฿`);
  fill(1, 8, L.last, 'totals');
  set(1, 8, { v: totalsParts.join('  │  '), s: 'totals' });
  merge(1, 8, L.last);

  // Row 3 — hints
  fill(2, 0, 7, 'hint');
  set(2, 0, { v: '📋  กรอกจำนวนที่แต่ละคนกิน/ดื่มในช่องสีเหลือง  (0 = ไม่ได้กิน)', s: 'hint' });
  merge(2, 0, 7);
  fill(2, L.name0, L.amt0 - 1, 'hint');
  set(2, L.name0, { v: '✏️  แก้ชื่อได้ที่ row 4 ด้านล่าง', s: 'hint' });
  merge(2, L.name0, L.amt0 - 1);
  fill(2, L.amt0, L.check - 1, 'hintCalc');
  set(2, L.amt0, { v: '💰  คำนวณอัตโนมัติ — ไม่ต้องกรอก', s: 'hintCalc' });
  merge(2, L.amt0, L.check - 1);
  set(2, L.check, { v: null, s: 'hintCheck' });

  // Row 4 — names
  fill(3, 0, 7, 'nameHint');
  set(3, 0, { v: '  ← แก้ชื่อคนได้ที่ช่องสีส้มด้านขวา', s: 'nameHint' });
  merge(3, 0, 7);
  bill.people.forEach((p, i) => {
    set(3, L.name0 + i, { v: p.name, s: 'nameInput' });
    set(3, L.amt0 + i, { v: p.name, f: `${nameL(i)}4`, s: 'nameCalc' });
  });
  set(3, L.check, { v: 'เช็ค', s: 'checkHead' });

  // Row 5 — section headers
  fill(4, 0, 7, 'secHead');
  set(4, 0, { v: 'รายละเอียดรายการ', s: 'secHead' });
  merge(4, 0, 7);
  fill(4, L.name0, L.amt0 - 1, 'secInput');
  set(4, L.name0, { v: '◀  จำนวนที่กิน (ชิ้น / แก้ว)  ▶  กรอกที่นี่', s: 'secInput' });
  merge(4, L.name0, L.amt0 - 1);
  fill(4, L.amt0, L.check - 1, 'secCalc');
  set(4, L.amt0, { v: 'ยอดเงินที่ต้องจ่ายต่อรายการ (฿)  — อัตโนมัติ', s: 'secCalc' });
  merge(4, L.amt0, L.check - 1);
  set(4, L.check, { v: '✔', s: 'secCheck' });

  // Row 6 — column headers
  const heads = ['ใบ', 'รหัส', 'รายการ (ญี่ปุ่น)', 'คำแปล (ไทย)', 'ตัวเลือก / หมายเหตุ', 'รวม\n(ชิ้น)', 'ราคา /\nหน่วย', 'ราคา\nรวม ฿'];
  heads.forEach((h, c) => set(5, c, { v: h, s: 'colHead' }));
  for (let i = 0; i < n; i++) {
    set(5, L.name0 + i, { v: null, s: 'colInput' });
    set(5, L.amt0 + i, { v: null, s: 'colCalc' });
  }
  set(5, L.check, { v: 'ผลรวม\n= รวม?', s: 'colCheck' });

  // Row 7 — blank
  set(6, 0, { v: null });

  // Items
  let r = FROZEN_ROWS; // 0-based index 7 → sheet row 8
  const firstItemRow = r + 1;
  const splitById = new Map(split.items.map((s) => [s.itemId, s]));
  sortedReceipts(bill).forEach((receipt, idx) => {
    if (idx > 0) {
      const label = `── ใบเสร็จที่ ${receipt.no}${receipt.table ? `  (โต๊ะ ${receipt.table})` : ''} `;
      fill(r, 0, L.last, 'separator');
      set(r, 0, { v: label.padEnd(130, '─'), s: 'separator' });
      merge(r, 0, L.last);
      r++;
    }
    for (const item of bill.items.filter((i) => i.receiptId === receipt.id)) {
      writeItemRow(r, item, receipt);
      r++;
    }
  });
  const lastItemRow = Math.max(firstItemRow, r); // 1-based row of the last item

  function writeItemRow(row: number, item: BillItem, receipt: Receipt) {
    const R = row + 1;
    const sp = splitById.get(item.id);
    const shares = effectiveShares(bill, item);
    set(row, 0, { v: `#${receipt.no}`, s: 'itemText' });
    set(row, 1, { v: item.code, s: 'itemText' });
    set(row, 2, { v: item.name, s: 'itemText' });
    set(row, 3, { v: item.nameTh, s: 'itemText' });
    set(row, 4, { v: item.note, s: 'itemNote' });
    set(row, 5, { v: item.qty, s: 'itemQty' });
    set(row, 6, {
      v: sp?.pricePerPortion ?? '',
      f: `IF(SUM(${firstName}${R}:${lastName}${R})=0,"",H${R}/SUM(${firstName}${R}:${lastName}${R}))`,
      s: 'itemMoney',
    });
    set(row, 7, { v: item.lineTotal, s: 'itemMoneyBold' });
    bill.people.forEach((p, i) => {
      const portions = shares[p.id] ?? 0;
      set(row, L.name0 + i, { v: portions, s: 'share' });
      set(row, L.amt0 + i, {
        v: portions && sp?.pricePerPortion != null ? portions * sp.pricePerPortion : '',
        f: `IF(${nameL(i)}${R}=0,"",${nameL(i)}${R}*G${R})`,
        s: 'amount',
      });
    });
    set(row, L.check, {
      v: sp?.ok && item.lineTotal !== null ? '/' : 'X',
      f: `IF(ROUND(SUM(${firstAmt}${R}:${lastAmt}${R}),2)=ROUND(H${R},2),"/","X")`,
      s: 'check',
    });
  }

  // Summary
  r++; // blank row
  const sumRow = r + 1;
  const personItems = split.people.map((p) => p.items);
  fill(r, 0, L.last, 'sumBlank');
  set(r, 0, { v: 'ยอดค่าอาหารรวม (ตามที่กิน)', s: 'sumLabelBold' });
  merge(r, 0, 7);
  bill.people.forEach((_, i) => {
    set(r, L.name0 + i, { v: personItems[i], f: `${amtL(i)}${sumRow}`, s: 'sumMirror' });
    set(r, L.amt0 + i, { v: personItems[i], f: `SUM(${amtL(i)}${firstItemRow}:${amtL(i)}${lastItemRow})`, s: 'sumAmountBold' });
  });
  r++;

  const extraRows: number[] = [];
  const writeValueRow = (label: string, values: number[]) => {
    const R = r + 1;
    fill(r, 0, L.last, 'sumBlank');
    set(r, 0, { v: label, s: 'sumLabel' });
    merge(r, 0, 7);
    values.forEach((v, i) => {
      set(r, L.name0 + i, { v, f: `${amtL(i)}${R}`, s: 'sumMirror' });
      set(r, L.amt0 + i, { v, s: 'sumAmount' });
    });
    extraRows.push(R);
    r++;
  };
  for (const g of groups) writeValueRow(chargeRowLabel(g, n), g.perPerson);

  // Whatever is left between the rounded rows and each person's final amount
  // (receipt rounding + satang rounding) goes to an explicit adjustment row.
  const adjust = split.people.map((p, i) => {
    const shown = personItems[i] + groups.reduce((s, g) => s + g.perPerson[i], 0);
    return round2(p.total - shown);
  });
  if (adjust.some((a) => a !== 0)) {
    const label =
      split.adjustment !== 0
        ? `ปัดเศษให้ตรงยอดใบเสร็จ ${formatMoney(split.adjustment)} ฿  ÷  ${n} คน  (หารเท่ากัน)`
        : 'ปัดเศษสตางค์ให้ผลรวมตรงยอด';
    writeValueRow(label, adjust);
  }

  r++; // blank row
  const totalRow = r + 1;
  fill(r, 0, L.last, 'totalLabel');
  set(r, 0, { v: '💳  รวมทั้งสิ้นที่ต้องจ่าย (฿)', s: 'totalLabel' });
  merge(r, 0, 7);
  bill.people.forEach((_, i) => {
    const col = amtL(i);
    const f = [sumRow, ...extraRows].map((x) => `${col}${x}`).join('+');
    const total = split.people[i].total;
    set(r, L.name0 + i, { v: total, f: `${col}${totalRow}`, s: 'totalAmount' });
    set(r, L.amt0 + i, { v: total, f, s: 'totalAmount' });
  });
  set(r, L.check, { v: null, s: 'totalLabel' });
  r++;

  const target = split.statedTotal ?? split.grandTotal;
  fill(r, 0, 7, 'checkLabel');
  set(r, 0, { v: `ผลรวม ${n} คน ควรเท่ากับ ${formatMoney(target)} ฿  (เช็คว่ากรอกครบ)`, s: 'checkLabel' });
  merge(r, 0, 7);
  const sumTotals = bill.people.map((_, i) => `${amtL(i)}${totalRow}`).join('+');
  const ok = Math.abs(split.grandTotal - target) < 2;
  fill(r, L.amt0, L.check - 1, 'checkResult');
  set(r, L.amt0, {
    v: ok ? '✅ ผลรวมถูกต้อง' : '⚠️ ยังกรอกไม่ครบ',
    f: `IF(ABS((${sumTotals})-${target})<2,"✅ ผลรวมถูกต้อง","⚠️ ยังกรอกไม่ครบ")`,
    s: 'checkResult',
  });
  merge(r, L.amt0, L.check - 1);

  const colWidths = [39, 55, 207, 223, 135, 47, 79, 65];
  for (let i = 0; i < n; i++) colWidths.push(68);
  for (let i = 0; i < n; i++) colWidths.push(62);
  colWidths.push(67);

  return {
    name: SHEET_NAME,
    rows,
    merges,
    colWidths,
    rowHeights: { 0: 45, 1: 22, 2: 22, 3: 37, 4: 29, 5: 40, 6: 19, [totalRow - 1]: 48 },
    frozenRows: FROZEN_ROWS,
  };
}

/** Values-only grid of the template (for CSV export). */
export function sheetToGrid(spec: SheetSpec): Grid {
  return spec.rows.map((row) =>
    row.map((cell) => {
      if (!cell || cell.v === null || cell.v === undefined) return null;
      if (typeof cell.v === 'number') {
        const s = STYLES[cell.s ?? 'itemText'];
        return s?.numFmt ? formatMoney(cell.v) : cell.v;
      }
      return cell.v;
    }),
  );
}

// ───────────────────────────── Import ─────────────────────────────

export interface ImportResult {
  bill: Bill;
  issues: Issue[];
  /** Per-person totals found in the file (row "รวมทั้งสิ้นที่ต้องจ่าย"), for comparison. */
  fileTotals: Record<string, number> | null;
}

const str = (v: CellValue | undefined): string => (v === null || v === undefined ? '' : String(v).trim());

function parseTitle(text: string, bill: Bill) {
  const parts = text.split('|').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return;
  const head = parts[0];
  const m = /^(.*?)\s*[—–-]\s*ร้าน\s*(.+)$/.exec(head);
  if (m) {
    bill.title = m[1].trim();
    bill.restaurant = m[2].trim();
  } else bill.title = head;
  const date = parts.slice(1).find((p) => /\d/.test(p) && !/ใบเสร็จ|คน/.test(p));
  if (date) bill.date = date;
}

function parseReceiptsLine(text: string): Receipt[] {
  const out: Receipt[] = [];
  for (const seg of text.split('|')) {
    const no = /ใบเสร็จ\s*(\d+)/.exec(seg);
    if (!no) continue;
    const table = /โต๊ะ\s*([^\s|]+)/.exec(seg);
    const staff = /พนักงาน\s*:?\s*(.+?)(?=\s{2,}|\s+ยอด|$)/.exec(seg);
    const total = /ยอด\s*([\d,]+(?:\.\d+)?)/.exec(seg);
    out.push(
      newReceipt(Number(no[1]), {
        table: table ? table[1] : '',
        staff: staff ? staff[1].trim() : '',
        statedTotal: total ? parseNumber(total[1]) : null,
      }),
    );
  }
  return out;
}

export function importTemplateGrid(grid: Grid): ImportResult {
  const issues: Issue[] = [];
  const now = new Date().toISOString();
  const bill: Bill = {
    id: newId('b'),
    title: 'หารค่าอาหาร',
    restaurant: '',
    date: '',
    people: [],
    receipts: [],
    items: [],
    charges: [],
    splitMode: 'by-item',
    matchStatedTotal: true,
    createdAt: now,
    updatedAt: now,
  };
  const cell = (r: number, c: number) => (grid[r] ? grid[r][c] : null);

  const header = grid.findIndex((row) => str(row?.[0]) === 'ใบ' && str(row?.[1]).includes('รหัส'));
  if (header < 0) {
    issues.push({ level: 'error', message: 'ไม่พบหัวตาราง (แถวที่มี "ใบ" และ "รหัส") — ไฟล์ไม่ตรงกับ template' });
    return { bill, issues, fileTotals: null };
  }

  // People: the row above the header that has "เช็ค" in the check column.
  let n = 0;
  let namesRow = -1;
  for (let r = 0; r < header && n === 0; r++) {
    const row = grid[r] ?? [];
    for (let c = FIRST_PERSON_COL + 2; c < row.length; c++) {
      if (str(row[c]) === 'เช็ค' && (c - FIRST_PERSON_COL) % 2 === 0) {
        n = (c - FIRST_PERSON_COL) / 2;
        namesRow = r;
        break;
      }
    }
  }
  if (n === 0) {
    namesRow = Math.max(0, header - 2);
    const row = grid[namesRow] ?? [];
    const names: string[] = [];
    for (let c = FIRST_PERSON_COL; c < row.length && str(row[c]); c++) names.push(str(row[c]));
    const half = names.length / 2;
    n = names.length % 2 === 0 && names.slice(0, half).join('|') === names.slice(half).join('|') ? half : names.length;
    issues.push({ level: 'warning', message: 'ไม่พบคอลัมน์ "เช็ค" — เดาจำนวนคนจากแถวรายชื่อ กรุณาตรวจสอบ', row: namesRow + 1 });
  }
  if (n === 0) {
    issues.push({ level: 'error', message: 'ไม่พบรายชื่อคนหาร (คอลัมน์ I เป็นต้นไป)' });
    return { bill, issues, fileTotals: null };
  }
  const L = layout(n);
  for (let i = 0; i < n; i++) {
    let name = str(cell(namesRow, L.name0 + i));
    if (!name) {
      name = `คนที่ ${i + 1}`;
      issues.push({ level: 'warning', message: `ช่องชื่อคนที่ ${i + 1} ว่าง ตั้งชื่อชั่วคราวเป็น "${name}"`, row: namesRow + 1 });
    }
    bill.people.push(newPerson(name));
  }

  parseTitle(str(cell(0, 0)), bill);
  bill.receipts = parseReceiptsLine(str(cell(1, 0)));

  const receiptByNo = new Map(bill.receipts.map((r) => [r.no, r]));
  const ensureReceipt = (no: number, table = ''): Receipt => {
    let rc = receiptByNo.get(no);
    if (!rc) {
      rc = newReceipt(no, { table });
      bill.receipts.push(rc);
      receiptByNo.set(no, rc);
    } else if (table && !rc.table) rc.table = table;
    return rc;
  };

  // Items
  let currentNo = 1;
  let r = header + 1;
  const isSummary = (t: string) => /^ยอดค่าอาหารรวม|รวมทั้งสิ้น/.test(t);
  for (; r < grid.length; r++) {
    const a = str(cell(r, 0));
    if (isSummary(a)) break;
    const sep = /ใบเสร็จที่\s*(\d+)/.exec(a);
    if (a.startsWith('──') || sep) {
      if (sep) {
        currentNo = Number(sep[1]);
        const t = /โต๊ะ\s*([^\s)]+)/.exec(a);
        ensureReceipt(currentNo, t ? t[1] : '');
      }
      continue;
    }
    const cols = [1, 2, 3, 4, 5, 7].map((c) => str(cell(r, c)));
    if (!a && cols.every((x) => !x)) continue;

    const m = /^#?\s*(\d+)$/.exec(a);
    if (m) currentNo = Number(m[1]);
    else issues.push({ level: 'info', message: `แถว ${r + 1}: ไม่มีเลขใบเสร็จ ใช้ใบที่ ${currentNo}`, row: r + 1 });
    const receipt = ensureReceipt(currentNo);

    const uncertain: BillItem['uncertain'] = [];
    const rawQty = str(cell(r, 5));
    const qty = parseNumber(cell(r, 5));
    if (rawQty && qty === null) issues.push({ level: 'warning', message: `แถว ${r + 1}: จำนวน "${rawQty}" อ่านไม่ได้`, row: r + 1 });
    if (qty === null) uncertain.push('qty');
    const rawTotal = str(cell(r, 7));
    const lineTotal = parseNumber(cell(r, 7));
    if (lineTotal === null) {
      uncertain.push('lineTotal');
      issues.push({
        level: 'error',
        message: rawTotal ? `แถว ${r + 1}: ราคารวม "${rawTotal}" อ่านไม่ได้` : `แถว ${r + 1}: ไม่มีราคารวม (คอลัมน์ H)`,
        row: r + 1,
      });
    }
    const name = str(cell(r, 2));
    if (!name && !str(cell(r, 3))) {
      uncertain.push('name');
      issues.push({ level: 'warning', message: `แถว ${r + 1}: ไม่มีชื่อรายการ`, row: r + 1 });
    }
    const shares: Record<string, number> = {};
    bill.people.forEach((p, i) => {
      const raw = cell(r, L.name0 + i);
      if (str(raw) === '') return;
      const v = parseNumber(raw);
      if (v === null || v < 0) {
        issues.push({ level: 'warning', message: `แถว ${r + 1}: จำนวนที่ ${p.name} กิน "${str(raw)}" ไม่ถูกต้อง ตั้งเป็น 0`, row: r + 1 });
      } else if (v > 0) shares[p.id] = v;
    });
    const item = newItem(receipt.id, {
      code: str(cell(r, 1)),
      name,
      nameTh: str(cell(r, 3)),
      note: str(cell(r, 4)),
      qty,
      lineTotal,
      shares,
    });
    if (uncertain.length) item.uncertain = uncertain;
    bill.items.push(item);
  }
  if (!bill.items.length) issues.push({ level: 'warning', message: 'ไม่พบรายการอาหารในไฟล์' });
  if (!bill.receipts.length) bill.receipts.push(newReceipt(1));
  bill.receipts.sort((x, y) => x.no - y.no);

  // Summary block
  let fileTotals: Record<string, number> | null = null;
  let expected: number | null = null;
  for (; r < grid.length; r++) {
    const a = str(cell(r, 0));
    if (!a) continue;
    const values = bill.people.map((_, i) => parseNumber(cell(r, L.amt0 + i)));
    if (/^ยอดค่าอาหารรวม/.test(a) || /ปัดเศษ|ปรับให้ตรง/.test(a)) continue;
    if (/รวมทั้งสิ้น/.test(a)) {
      if (values.every((v) => v !== null)) {
        fileTotals = Object.fromEntries(bill.people.map((p, i) => [p.id, values[i] as number]));
      }
      continue;
    }
    const exp = /ควรเท่ากับ\s*([\d,]+(?:\.\d+)?)/.exec(a);
    if (exp) {
      expected = parseNumber(exp[1]);
      continue;
    }
    let kind: Charge['kind'] = 'other';
    if (/service|ค่าบริการ|^s\/?c\b/i.test(a)) kind = 'service';
    else if (/ภาษี|vat/i.test(a)) kind = 'vat';
    else if (/ส่วนลด|discount/i.test(a)) kind = 'discount';
    const fromLabel = /รวม\s*([\d,]+(?:\.\d+)?)\s*฿/.exec(a);
    const nums = values.filter((v): v is number => v !== null);
    if (!fromLabel && !nums.length) {
      issues.push({ level: 'info', message: `แถว ${r + 1}: ข้ามแถว "${a}" (ไม่มีตัวเลข)`, row: r + 1 });
      continue;
    }
    const amount = fromLabel ? (parseNumber(fromLabel[1]) as number) : Math.abs(round2(nums.reduce((s, v) => s + v, 0)));
    let split: Charge['split'];
    if (/หารเท่ากัน/.test(a)) split = 'equal';
    else if (/สัดส่วน/.test(a)) split = 'proportional';
    else split = nums.length && nums.every((v) => Math.abs(v - nums[0]) < 0.011) ? 'equal' : 'proportional';
    const rate = /(\d+(?:\.\d+)?)\s*%/.exec(a);
    const label = kind === 'other' ? a.split(/\s+รวม\s/)[0].trim() || a : undefined;
    bill.charges.push(
      newCharge({ kind, amount, split, rate: rate ? Number(rate[1]) : null, ...(label ? { label } : {}) }),
    );
  }

  if (bill.receipts.every((x) => x.statedTotal === null) && expected !== null && bill.receipts.length === 1) {
    bill.receipts[0].statedTotal = expected;
  }
  if (bill.receipts.some((x) => x.statedTotal === null)) {
    issues.push({ level: 'info', message: 'ไม่พบยอดรวมที่พิมพ์ในใบเสร็จบางใบ — ใส่เองได้เพื่อใช้ตรวจยอด' });
  }

  // Cross-check with the totals stored in the file.
  if (fileTotals) {
    const split = computeSplit(bill);
    for (const p of split.people) {
      const mine = round2(p.items + p.charges);
      const theirs = fileTotals[p.personId];
      if (Math.abs(mine - theirs) > 0.05) {
        const name = bill.people.find((x) => x.id === p.personId)?.name;
        issues.push({
          level: 'warning',
          message: `ยอดของ ${name} ในไฟล์ (${formatMoney(theirs)}) ต่างจากที่คำนวณใหม่ (${formatMoney(mine)})`,
        });
      }
    }
  }

  return { bill, issues, fileTotals };
}
