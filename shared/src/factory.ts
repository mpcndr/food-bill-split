import type { Bill, BillItem, Charge, Person, Receipt } from './types.ts';

let counter = 0;
export function newId(prefix = 'id'): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

export function newPerson(name: string): Person {
  return { id: newId('p'), name };
}

export function newReceipt(no: number, init: Partial<Receipt> = {}): Receipt {
  return { id: newId('r'), no, table: '', staff: '', statedTotal: null, ...init };
}

export function newItem(receiptId: string, init: Partial<BillItem> = {}): BillItem {
  return {
    id: newId('i'),
    receiptId,
    code: '',
    name: '',
    nameTh: '',
    note: '',
    qty: null,
    lineTotal: null,
    shares: {},
    ...init,
  };
}

export function newCharge(init: Partial<Charge> & Pick<Charge, 'kind'>): Charge {
  const labels: Record<Charge['kind'], string> = {
    service: 'Service Charge',
    vat: 'ภาษีมูลค่าเพิ่ม',
    discount: 'ส่วนลด',
    other: 'ค่าใช้จ่ายอื่น',
  };
  return {
    id: newId('c'),
    label: labels[init.kind],
    amount: 0,
    rate: null,
    split: 'equal',
    receiptId: null,
    ...init,
  };
}

export function emptyBill(): Bill {
  const now = new Date().toISOString();
  const r = newReceipt(1);
  return {
    id: newId('b'),
    title: 'หารค่าอาหาร',
    restaurant: '',
    date: '',
    people: [newPerson('คนที่ 1'), newPerson('คนที่ 2')],
    receipts: [r],
    items: [],
    charges: [],
    splitMode: 'by-item',
    matchStatedTotal: true,
    tipStep: 10,
    createdAt: now,
    updatedAt: now,
  };
}
