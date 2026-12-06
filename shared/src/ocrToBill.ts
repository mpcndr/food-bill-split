import { joinDateTime } from './datetime.ts';
import type { Bill, Charge } from './types.ts';
import { receiptCheck, type ParsedReceipt } from './receiptParser.ts';
import { round2 } from './money.ts';
import { newCharge, newItem, newReceipt } from './factory.ts';

/**
 * Add a reviewed OCR result to a bill as a new receipt.
 * Only values that were actually read are copied; missing ones stay null/empty and keep
 * their "uncertain" flag so the editor keeps highlighting them.
 */
export function addParsedReceipt(bill: Bill, parsed: ParsedReceipt): Bill {
  const isBlankFirst =
    bill.receipts.length === 1 && !bill.items.some((i) => i.receiptId === bill.receipts[0].id) &&
    !bill.charges.some((c) => c.receiptId === bill.receipts[0].id);
  const no = isBlankFirst ? bill.receipts[0].no : Math.max(0, ...bill.receipts.map((r) => r.no)) + 1;
  const receipt = newReceipt(no, {
    table: parsed.table ?? '',
    staff: parsed.staff ?? '',
    statedTotal: parsed.total.value,
  });
  const receipts = isBlankFirst ? [receipt] : [...bill.receipts, receipt];

  // An item's own discount comes off its price, so only the people who ate it get it.
  const items = parsed.items.map((p) =>
    newItem(receipt.id, {
      code: p.code,
      name: p.name,
      note: [
        ...p.options,
        p.note,
        p.discount ? `ส่วนลด ${p.discount.toFixed(2)} (ราคาเต็ม ${(p.lineTotal ?? 0).toFixed(2)})` : '',
      ].filter(Boolean).join(', '),
      qty: p.qty,
      lineTotal: p.lineTotal === null ? null : round2(p.lineTotal - (p.discount ?? 0)),
      ...(p.uncertain.length ? { uncertain: [...p.uncertain] } : {}),
    }),
  );

  const charges: Charge[] = [];
  if (parsed.serviceCharge.value !== null)
    charges.push(newCharge({ kind: 'service', amount: parsed.serviceCharge.value, rate: parsed.serviceCharge.rate, receiptId: receipt.id }));
  if (parsed.vat.value !== null)
    charges.push(newCharge({ kind: 'vat', amount: parsed.vat.value, rate: parsed.vat.rate, receiptId: receipt.id }));
  // A bill-level discount that only adds up the item discounts is already in the item prices.
  const extra = receiptCheck(parsed).extraDiscount;
  if (extra > 0) charges.push(newCharge({ kind: 'discount', amount: extra, receiptId: receipt.id }));
  // Rounding needs no charge: the receipt's stated total is matched when the bill is split.

  return {
    ...bill,
    restaurant: bill.restaurant || parsed.restaurant || '',
    // The receipt's date and time win over the default "now" of a bill that has nothing in it yet.
    date: (bill.items.length === 0 ? joinDateTime(parsed.date, parsed.time) : '') || bill.date || joinDateTime(parsed.date, parsed.time),
    receipts,
    items: [...bill.items, ...items],
    charges: [...bill.charges, ...charges],
    updatedAt: new Date().toISOString(),
  };
}
