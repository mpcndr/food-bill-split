import type { Bill, Charge } from './types.ts';
import type { ParsedReceipt } from './receiptParser.ts';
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

  const items = parsed.items.map((p) =>
    newItem(receipt.id, {
      code: p.code,
      name: p.name,
      note: p.note,
      qty: p.qty,
      lineTotal: p.lineTotal,
      ...(p.uncertain.length ? { uncertain: [...p.uncertain] } : {}),
    }),
  );

  const charges: Charge[] = [];
  if (parsed.serviceCharge.value !== null)
    charges.push(newCharge({ kind: 'service', amount: parsed.serviceCharge.value, rate: parsed.serviceCharge.rate, receiptId: receipt.id }));
  if (parsed.vat.value !== null)
    charges.push(newCharge({ kind: 'vat', amount: parsed.vat.value, rate: parsed.vat.rate, receiptId: receipt.id }));
  if (parsed.discount.value !== null)
    charges.push(newCharge({ kind: 'discount', amount: parsed.discount.value, receiptId: receipt.id }));

  return {
    ...bill,
    restaurant: bill.restaurant || parsed.restaurant || '',
    date: bill.date || parsed.date || '',
    receipts,
    items: [...bill.items, ...items],
    charges: [...bill.charges, ...charges],
    updatedAt: new Date().toISOString(),
  };
}
