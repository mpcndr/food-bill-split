import type { Bill } from '@bill/shared';

const isStr = (v: unknown): v is string => typeof v === 'string';
const isNumOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v));

/** Shape check for bills coming from the browser. Returns a list of problems (empty = ok). */
export function validateBill(input: unknown): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') return ['bill must be an object'];
  const b = input as Partial<Bill>;
  if (!isStr(b.id) || !b.id) errors.push('id is required');
  if (!isStr(b.title)) errors.push('title must be a string');
  // Duplicate ids would let one object hide another during the permission check.
  for (const key of ['people', 'receipts', 'items', 'charges'] as const) {
    const list = b[key];
    if (Array.isArray(list) && new Set(list.map((x) => x?.id)).size !== list.length) errors.push(`${key}[] ids must be unique`);
  }
  if (!Array.isArray(b.people)) errors.push('people must be an array');
  else if (b.people.some((p) => !p || !isStr(p.id) || !isStr(p.name))) errors.push('people[] needs id and name');
  if (!Array.isArray(b.receipts)) errors.push('receipts must be an array');
  else if (b.receipts.some((r) => !r || !isStr(r.id) || typeof r.no !== 'number' || !isNumOrNull(r.statedTotal)))
    errors.push('receipts[] needs id, no and statedTotal');
  if (!Array.isArray(b.items)) errors.push('items must be an array');
  else {
    const receiptIds = new Set((b.receipts ?? []).map((r) => r.id));
    b.items.forEach((i, idx) => {
      if (!i || !isStr(i.id) || !isStr(i.name)) errors.push(`items[${idx}] needs id and name`);
      else {
        if (!receiptIds.has(i.receiptId)) errors.push(`items[${idx}] has an unknown receipt`);
        if (!isNumOrNull(i.qty) || !isNumOrNull(i.lineTotal)) errors.push(`items[${idx}] qty/lineTotal must be numbers or null`);
        if (!i.shares || typeof i.shares !== 'object') errors.push(`items[${idx}].shares must be an object`);
        else if (Object.values(i.shares).some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0))
          errors.push(`items[${idx}].shares must be numbers ≥ 0`);
      }
    });
  }
  if (!Array.isArray(b.charges)) errors.push('charges must be an array');
  else if (
    b.charges.some(
      (c) =>
        !c ||
        !['service', 'vat', 'discount', 'other'].includes(c.kind) ||
        typeof c.amount !== 'number' ||
        !Number.isFinite(c.amount) ||
        !['equal', 'proportional'].includes(c.split),
    )
  )
    errors.push('charges[] need kind, amount and split');
  if (b.splitMode !== 'by-item' && b.splitMode !== 'equal') errors.push('splitMode must be by-item or equal');
  return errors;
}
