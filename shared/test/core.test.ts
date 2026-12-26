import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  allocateCents,
  buildTemplateSheet,
  computeSplit,
  emptyBill,
  importTemplateGrid,
  newItem,
  parseCsv,
  parseNumber,
  parseReceiptText,
  roundUpForTip,
  sheetToGrid,
  standardCharges,
  toCsv,
} from '../src/index.ts';

const fixture = readFileSync(fileURLToPath(new URL('./fixtures/template.csv', import.meta.url)), 'utf8');

test('parseNumber', () => {
  assert.equal(parseNumber('1,576.00'), 1576);
  assert.equal(parseNumber('฿ 128'), 128);
  assert.equal(parseNumber('(30.00)'), -30);
  assert.equal(parseNumber('1,234,567.5'), 1234567.5);
  assert.equal(parseNumber('abc'), null);
  assert.equal(parseNumber(''), null);
});

test('allocateCents keeps the exact total', () => {
  const out = allocateCents([10 / 3, 10 / 3, 10 / 3], 1000);
  assert.deepEqual(out, [3.34, 3.33, 3.33]);
  assert.equal(Math.round(out.reduce((a, b) => a + b, 0) * 100), 1000);
});

test('imports the reference Google Sheet (CSV download)', () => {
  const { bill, issues, fileTotals } = importTemplateGrid(parseCsv(fixture));
  assert.deepEqual(bill.people.map((p) => p.name), ['ฝ้าย', 'ปราง', 'พอใจ', 'เน็ก', 'บีม', 'เวฟ']);
  assert.equal(bill.restaurant, 'SUPER');
  assert.equal(bill.date, '07/11/26');
  assert.equal(bill.receipts.length, 2);
  assert.deepEqual(
    bill.receipts.map((r) => [r.no, r.table, r.staff, r.statedTotal]),
    [
      [1, 'B1', 'Orawan', 8307],
      [2, '81', 'ขวัญเรือน', 357],
    ],
  );
  assert.equal(bill.items.length, 32);
  assert.equal(bill.items.filter((i) => i.receiptId === bill.receipts[1].id).length, 3);
  const sc = bill.charges.find((c) => c.kind === 'service')!;
  const vat = bill.charges.find((c) => c.kind === 'vat')!;
  assert.equal(sc.amount, 736.2);
  assert.equal(vat.amount, 566.88);
  assert.equal(vat.rate, 7);
  assert.equal(sc.split, 'equal');
  assert.ok(fileTotals);
  assert.deepEqual(issues.filter((i) => i.level !== 'info'), []);

  const split = computeSplit(bill);
  assert.equal(split.itemsSubtotal, 7362);
  assert.equal(split.computedTotal, 8665.08);
  // printed receipts total 8,664 → -1.08 rounding spread over 6 people
  assert.equal(split.statedTotal, 8664);
  assert.equal(split.adjustment, -1.08);
  const sum = split.people.reduce((s, p) => s + p.total, 0);
  assert.equal(Math.round(sum * 100), 866400);
  // matches the sheet's own numbers (before the rounding adjustment)
  const byName = Object.fromEntries(
    split.people.map((p) => [bill.people.find((x) => x.id === p.personId)!.name, Math.round((p.items + p.charges) * 100) / 100]),
  );
  assert.deepEqual(byName, { ฝ้าย: 948.65, ปราง: 908.48, พอใจ: 1543.81, เน็ก: 1320.85, บีม: 1704.81, เวฟ: 2238.48 });
});

test('export → CSV → import round trip keeps the data', () => {
  const { bill } = importTemplateGrid(parseCsv(fixture));
  const spec = buildTemplateSheet(bill);
  const grid = sheetToGrid(spec);
  // layout checks against the template
  assert.equal(grid[3][8], 'ฝ้าย');
  assert.equal(grid[3][20], 'เช็ค');
  assert.equal(grid[5][0], 'ใบ');
  assert.equal(grid[7][0], '#1');
  assert.equal(grid[7][2], 'Corn Bata');
  assert.ok(String(grid[36][0]).startsWith('── ใบเสร็จที่ 2  (โต๊ะ 81)'));
  const g8 = spec.rows[7][6]!;
  assert.equal(g8.f, 'IF(SUM(I8:N8)=0,"",H8/SUM(I8:N8))');
  assert.equal(spec.rows[7][14]!.f, 'IF(I8=0,"",I8*G8)');
  assert.equal(spec.rows[41][14]!.f, 'SUM(O8:O40)');

  const again = importTemplateGrid(parseCsv(toCsv(grid)));
  assert.equal(again.bill.items.length, bill.items.length);
  assert.deepEqual(again.bill.people.map((p) => p.name), bill.people.map((p) => p.name));
  assert.deepEqual(
    again.bill.charges.map((c) => [c.kind, c.amount, c.split]),
    bill.charges.map((c) => [c.kind, c.amount, c.split]),
  );
  const a = computeSplit(again.bill).people.map((p) => p.total);
  const b = computeSplit(bill).people.map((p) => p.total);
  assert.deepEqual(a, b);
});

test('equal split and proportional charges', () => {
  const bill = emptyBill();
  const [p1, p2] = bill.people;
  const r = bill.receipts[0].id;
  bill.items.push(newItem(r, { name: 'A', qty: 1, lineTotal: 300, shares: { [p1.id]: 1 } }));
  bill.items.push(newItem(r, { name: 'B', qty: 1, lineTotal: 100, shares: { [p2.id]: 1 } }));
  bill.charges.push({ id: 'c', kind: 'service', label: 'SC', amount: 40, rate: 10, split: 'proportional', receiptId: null });
  bill.charges.push({ id: 'd', kind: 'discount', label: 'ส่วนลด', amount: 20, rate: null, split: 'equal', receiptId: null });
  let s = computeSplit(bill);
  assert.deepEqual(s.people.map((p) => p.total), [320, 100]);
  bill.splitMode = 'equal';
  s = computeSplit(bill);
  assert.deepEqual(s.people.map((p) => p.total), [210, 210]);
});

test('unassigned items are reported, not hidden', () => {
  const bill = emptyBill();
  bill.items.push(newItem(bill.receipts[0].id, { name: 'X', lineTotal: 50 }));
  const s = computeSplit(bill);
  assert.ok(s.issues.some((i) => i.message.includes('ยังไม่ได้เลือกว่าใครหาร')));
  assert.equal(s.grandTotal, 0);
});

test('standard SC + VAT like the template', () => {
  assert.deepEqual(standardCharges(7058, 10, 7), { service: 705.8, vat: 543.47 });
  assert.deepEqual(standardCharges(304, 10, 7), { service: 30.4, vat: 23.41 });
});

test('receipt OCR text parser', () => {
  const text = `SUPER IZAKAYA
Table: B1      Staff: Orawan
07/11/26 20:15
1041 Corn Bata 1 128.00
A88 Asahi Draft 3L Tower 2 1,576.00
2002 Tori Kawa 2 36.00
- Teri
Edamame 68.00
Sub Total 1,808.00
Service Charge 10% 180.80
VAT 7% 139.22
Total 2,128.02
Cash 2,200.00
Change 71.98`;
  const r = parseReceiptText(text);
  assert.equal(r.table, 'B1');
  assert.equal(r.staff, 'Orawan');
  assert.equal(r.date, '07/11/26');
  assert.equal(r.restaurant, 'SUPER IZAKAYA');
  assert.equal(r.items.length, 4);
  assert.deepEqual(
    r.items.map((i) => [i.code, i.name, i.qty, i.lineTotal, i.options.join(', ')]),
    [
      ['1041', 'Corn Bata', 1, 128, ''],
      ['A88', 'Asahi Draft 3L Tower', 2, 1576, ''],
      ['2002', 'Tori Kawa', 2, 36, 'Teri'],
      ['', 'Edamame', null, 68, ''],
    ],
  );
  // quantity not printed → left empty and flagged, not assumed
  assert.deepEqual(r.items[3].uncertain, ['qty']);
  assert.equal(r.subtotal.value, 1808);
  assert.equal(r.serviceCharge.value, 180.8);
  assert.equal(r.serviceCharge.rate, 10);
  assert.equal(r.vat.value, 139.22);
  assert.equal(r.total.value, 2128.02);
  assert.deepEqual(r.warnings, []);
});

test('Thai receipt lines and OCR digit fixes', () => {
  const r = parseReceiptText(`ร้านข้าวมันไก่
โต๊ะ 5
ข้าวมันไก่ 2 x 50.00 100.00
น้ำเปล่า 1O.00
ส่วนลด 10.00
รวมทั้งสิ้น 100.00`);
  assert.equal(r.table, '5');
  assert.deepEqual(r.items.map((i) => [i.name, i.qty, i.unitPrice, i.lineTotal]), [
    ['ข้าวมันไก่', 2, 50, 100],
    ['น้ำเปล่า', null, null, 10],
  ]);
  assert.equal(r.discount.value, 10);
  assert.equal(r.total.value, 100);
});

test('round up for น้องขอทาน', () => {
  const bill = emptyBill();
  const [p1, p2] = bill.people;
  bill.items.push(newItem(bill.receipts[0].id, { name: 'A', lineTotal: 2998.7, shares: { [p1.id]: 1 } }));
  bill.items.push(newItem(bill.receipts[0].id, { name: 'B', lineTotal: 500, shares: { [p2.id]: 1 } }));
  const split = computeSplit(bill);
  const t10 = roundUpForTip(split, 10);
  assert.deepEqual(t10.rows.map((r) => [r.pay, r.tip]), [[3000, 1.3], [500, 0]]);
  assert.equal(t10.totalTip, 1.3);
  assert.deepEqual(roundUpForTip(split, 1).rows.map((r) => r.pay), [2999, 500]);
  assert.deepEqual(roundUpForTip(split, 5).rows.map((r) => r.pay), [3000, 500]);
  assert.equal(roundUpForTip(split, 0).totalTip, 0);
  // each person decides for themselves
  const own = roundUpForTip(split, { [p1.id]: 10 });
  assert.deepEqual(own.rows.map((r) => [r.pay, r.tip, r.step]), [[3000, 1.3, 10], [500, 0, 0]]);
  assert.equal(roundUpForTip(split, {}).totalTip, 0);
});

test('real Thai receipt photo (BKRENTGROUP) — OCR text from tesseract tha+eng', () => {
  const text = readFileSync(new URL('./fixtures/receipt-bkrent.txt', import.meta.url), 'utf8');
  const r = parseReceiptText(text);
  assert.equal(r.total.value, 1300);
  assert.equal(r.table, '05');
  assert.equal(r.items.length, 15);
  const sum = r.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0);
  assert.equal(Math.round(sum * 100) / 100, 1300);
  // header / ID / "ยอดชำระสุทธิ" lines must not become items
  assert.ok(!r.items.some((i) => /1000011|สุทธิ|โต๊ะ/.test(i.name)));
  const leo3 = r.items.find((i) => i.name === 'LEO 3 ขวด');
  assert.equal(leo3?.lineTotal, 179);
  // the unreadable ice line is derived from the total, but stays flagged for the user
  const ice = r.items.find((i) => i.name.startsWith('น้าแข็ง'));
  assert.equal(ice?.lineTotal, 30);
  assert.ok(ice?.uncertain.includes('lineTotal'));
});

test('screen-photo junk is not filled from the total', () => {
  const r = parseReceiptText(`Profiles Tab Window Help 0
coke 1 15.00 15.00
LEO 1 69.00 69.00
เอ็นไก่ทอด | 99.00 1 59.00 59.00
ต้มปลาคัง | 200,.00 1 200.00 200.00
ยอดชำระสุทธิ 403.00`);
  assert.ok(!r.items.some((i) => /Profiles/.test(i.name)));
  assert.ok(r.unparsed.some((l) => /Profiles/.test(l)));
  const chicken = r.items.find((i) => i.name.startsWith('เอ็นไก่ทอด'));
  assert.equal(chicken?.name, 'เอ็นไก่ทอด');
  assert.equal(chicken?.lineTotal, 59);
  assert.equal(r.total.value, 403);
  assert.ok(r.items.some((i) => i.name === 'ต้มปลาคัง'));
  // 60 baht is missing — reported, not invented
  assert.ok(r.warnings.some((w) => w.includes('ไม่ตรง')));
});

test('permission matrix: only the creator can delete, server stamps createdBy', async () => {
  const { authorizeChange, permissionsFor, setMemberRole, emptyBill } = await import('../src/index.ts');
  const A = 'user-a';
  const B = 'user-b';
  const draft = { ...emptyBill(), people: [{ id: 'p1', name: 'เอ', userId: A }, { id: 'p2', name: 'บี', userId: B }] };
  draft.items = [{ id: 'i1', receiptId: draft.receipts[0].id, code: '', name: 'ข้าว', nameTh: '', note: '', qty: 1, lineTotal: 50, shares: { p1: 1 }, createdBy: B }];
  // create: owner = A, createdBy from the client is ignored, claiming someone else is dropped
  let { bill, violations } = authorizeChange(null, draft, A);
  assert.equal(violations.length, 0);
  assert.equal(bill.ownerId, A);
  assert.equal(bill.items[0].createdBy, A);
  assert.equal(bill.people[1].userId, undefined);

  // B is not a member yet → cannot change anything
  assert.ok(authorizeChange(bill, { ...bill, title: 'x' }, B).violations.length);
  bill = setMemberRole(bill, A, B, 'editor').bill;
  assert.ok(setMemberRole(bill, B, A, 'pending').violations.length, 'only the owner manages members');

  // B adds an item → stamped as B's
  const r1 = authorizeChange(bill, { ...bill, items: [...bill.items, { ...bill.items[0], id: 'i2', name: 'น้ำ', createdBy: A }] }, B);
  assert.equal(r1.violations.length, 0);
  bill = r1.bill;
  assert.equal(bill.items[1].createdBy, B);

  // B cannot delete or edit A's item; A cannot delete B's item; each can delete their own
  assert.ok(authorizeChange(bill, { ...bill, items: [bill.items[1]] }, B).violations.some((v) => v.action === 'delete'));
  assert.ok(authorizeChange(bill, { ...bill, items: [{ ...bill.items[0], lineTotal: 1 }, bill.items[1]] }, B).violations.length);
  assert.ok(authorizeChange(bill, { ...bill, items: [bill.items[0]] }, A).violations.some((v) => v.action === 'delete'));
  assert.equal(authorizeChange(bill, { ...bill, items: [bill.items[0]] }, B).violations.length, 0);
  assert.equal(authorizeChange(bill, { ...bill, items: [bill.items[1]] }, A).violations.length, 0);

  // bill delete / edit: owner only
  assert.equal(permissionsFor(bill, A).bill.delete, true);
  assert.equal(permissionsFor(bill, B).bill.delete, false);
  assert.equal(permissionsFor(bill, B).items.i1.delete, false);
  assert.equal(permissionsFor(bill, B).items.i2.delete, true);
  assert.equal(permissionsFor(bill, 'stranger').role, null);

  // tip: only the person themselves; B claims p2 then sets own tip, cannot set A's
  bill = authorizeChange(bill, { ...bill, people: bill.people.map((p) => (p.id === 'p2' ? { ...p, userId: B } : p)) }, B).bill;
  assert.equal(bill.people[1].userId, B);
  assert.equal(authorizeChange(bill, { ...bill, tipBy: { p2: 10 } }, B).violations.length, 0);
  assert.ok(authorizeChange(bill, { ...bill, tipBy: { p1: 10 } }, B).violations.length);
  assert.ok(authorizeChange(bill, { ...bill, tipBy: { p2: 10 } }, A).violations.length);
  // a pending member (asked to join, not approved) sees nothing and changes nothing
  const C = 'user-c';
  let withViewer = setMemberRole(bill, A, C, 'pending').bill;
  withViewer = { ...withViewer, people: [...withViewer.people, { id: 'p3', name: 'ซี', createdBy: A }] };
  assert.equal(permissionsFor(withViewer, C).bill.view, false);
  assert.equal(permissionsFor(withViewer, C).people.p3.claim, false);
  assert.ok(authorizeChange(withViewer, { ...withViewer, people: withViewer.people.map((p) => (p.id === 'p3' ? { ...p, userId: C } : p)) }, C).violations.length);
  assert.ok(authorizeChange(withViewer, { ...withViewer, title: 'x' }, C).violations.length);
  assert.equal(permissionsFor(setMemberRole(withViewer, A, C, 'editor').bill, C).people.p3.claim, true);
  // nobody can take over someone else's person
  assert.ok(authorizeChange(bill, { ...bill, people: bill.people.map((p) => ({ ...p, userId: A })) }, A).violations.length);
});

test('receipt photographed on a screen: drink names lost, prices kept for the user to name', () => {
  const lines = readFileSync(new URL('./fixtures/receipt-bkrent-screen.tsv', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => {
      const [c, ...t] = l.split('\t');
      return { text: t.join('\t'), confidence: c ? Number(c) : undefined };
    });
  const r = parseReceiptText(lines);
  assert.equal(r.total.value, 1300);
  assert.equal(r.items.length, 15);
  assert.equal(Math.round(r.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0) * 100) / 100, 1300);
  const nameless = r.items.filter((i) => !i.name);
  assert.equal(nameless.length, 5);
  assert.ok(nameless.every((i) => i.uncertain.includes('name')));
  assert.equal(nameless[0].unitPrice, 15);
  assert.ok(r.items.some((i) => i.name === 'แซลมอนซาซิมิ'));
  assert.ok(r.unparsed.includes('cht 0 03 3 31 1'));
  assert.deepEqual(r.warnings, []);
});

test('AV Izakaya: qty first, menu codes, per-item discounts, wrapped names, rounding', async () => {
  const { receiptCheck, addParsedReceipt, emptyBill, computeSplit } = await import('../src/index.ts');
  const r = parseReceiptText(readFileSync(new URL('./fixtures/receipt-av-izakaya.txt', import.meta.url), 'utf8'));
  assert.deepEqual(r.warnings, []);
  assert.equal(r.items.length, 24);
  assert.equal(r.itemCount, 31);
  assert.equal(r.items.reduce((s, i) => s + (i.qty ?? 0), 0), 31);
  assert.deepEqual([r.table, r.date, r.time, r.guests], ['D4', '12/09/2026', '23:21', 7]);
  assert.deepEqual([r.subtotal.value, r.discount.value, r.serviceCharge.value, r.serviceCharge.rate, r.rounding.value, r.total.value], [3215, 364.6, 228.03, 8, 0.57, 3079]);
  const first = r.items[0];
  assert.deepEqual([first.qty, first.code, first.name, first.lineTotal, first.discount], [1, 'A20', 'แตงกวารสเผ็ด', 89, 17.8]);
  assert.equal(r.items[1].name, 'ข้าวโพดเบคอน ผัดเนย');
  assert.equal(r.items.find((i) => i.name === 'เอ็นไก่เอวี')?.lineTotal, 119);
  assert.ok(r.items.some((i) => i.name === 'Promotion : อูนางิทามา โกะดง' && i.discount === null));
  assert.deepEqual(r.items[11].options, ['แก้วน้ำแข็ง']);
  const c = receiptCheck(r);
  assert.deepEqual([c.itemDiscounts, c.extraDiscount, c.gap], [364.6, 0, 0]);
  // into a bill: discounts sit on the items, nothing counted twice, total matches the receipt
  let bill = addParsedReceipt({ ...emptyBill(), people: [{ id: 'p1', name: 'เอ' }] }, r);
  bill = { ...bill, items: bill.items.map((i) => ({ ...i, shares: { p1: 1 } })) };
  assert.ok(!bill.charges.some((x) => x.kind === 'discount'));
  assert.equal(computeSplit(bill).grandTotal, 3079);
});

test('Super Izakaya: set items priced on the option line, notes, taxable lines, last total wins', async () => {
  const { receiptCheck } = await import('../src/index.ts');
  const r = parseReceiptText(readFileSync(new URL('./fixtures/receipt-super.txt', import.meta.url), 'utf8'));
  assert.deepEqual(r.warnings, []);
  assert.equal(r.items.length, 29);
  assert.deepEqual([r.subtotal.value, r.serviceCharge.value, r.serviceCharge.rate, r.vat.value, r.vat.rate, r.rounding.value, r.total.value], [7058, 705.8, 10, 543.47, 7, -0.27, 8307]);
  assert.deepEqual([r.table, r.staff, r.date, r.time], ['B1', 'Orawan', '07/11/26', '23:06']);
  const corn = r.items[0];
  assert.deepEqual([corn.qty, corn.code, corn.name, corn.lineTotal], [1, '1041', 'Corn Bata', 128]);
  const tower = r.items[1];
  assert.deepEqual([tower.qty, tower.code, tower.lineTotal, tower.options], [2, 'A88', 1576, ['3L (Tower) Asahi']]);
  assert.equal(r.items[8].note, 'kyoho');
  const special = r.items.find((i) => i.name === 'Special menu');
  assert.ok(special?.uncertain.includes('qty'), 'qty 398 is printed in the wrong column: flagged, not trusted');
  assert.equal(receiptCheck(r).gap, 0);
});

test('real noisy OCR of the same receipts: money still adds up where it was read', () => {
  const av = parseReceiptText(readFileSync(new URL('./fixtures/receipt-av-izakaya.ocr.txt', import.meta.url), 'utf8'));
  assert.equal(av.subtotal.value, 3215);
  assert.equal(Math.round(av.items.reduce((s, i) => s + (i.lineTotal ?? 0), 0) * 100) / 100, 3215);
  assert.equal(Math.round(av.items.reduce((s, i) => s + (i.discount ?? 0), 0) * 100) / 100, 364.6);
  const sp = parseReceiptText(readFileSync(new URL('./fixtures/receipt-super.ocr.txt', import.meta.url), 'utf8'));
  assert.ok(sp.items.find((i) => i.name === 'Special menu')?.uncertain.includes('qty'));
  assert.ok(sp.items.every((i) => (i.lineTotal ?? 0) < 2000), 'totals with lost labels are not dishes');
});

test('not a receipt: code, config and prose give no items', () => {
  const samples = [
    `import { useState } from 'react';
export function Price({ value }: { value: number }) {
  const [qty, setQty] = useState(1);
  const total = value * qty;
  return <Text style={{ fontSize: 16, padding: 12 }}>{total.toFixed(2)}</Text>;
}
const TAX = 0.07;
const prices = [120.00, 89.50, 45.25];`,
    `def split(total, people):
    share = total / len(people)  # 1200.00
    for p in people:
        print(p, round(share, 2))
    return share
items = 3
price = 99.00`,
    `.card {
  padding: 16px;
  margin-top: 24;
  border-radius: 12;
  z-index: 100;
}`,
    `บทที่ 2 การแบ่งค่าอาหาร 12
หน้า 45
ผู้เข้าร่วม 30 คน ใช้เวลา 2 ชั่วโมง`,
  ];
  for (const text of samples) {
    const r = parseReceiptText(text);
    assert.equal(r.notReceipt, true, text.slice(0, 30));
    assert.equal(r.items.length, 0);
    assert.equal(r.total.value, null);
    assert.ok(r.unparsed.length > 0, 'the text is still shown, nothing is lost');
  }
  // a real receipt with code-looking bits (prices with satang + total) is still a receipt
  assert.equal(parseReceiptText('ข้าวผัด 1 60.00 60.00\nน้ำ 1 15.00 15.00\nรวม 75.00').notReceipt, false);
});

test('AK Sushi: every item printed "1 x name price" is its own item, not an option of the first', async () => {
  const { receiptCheck } = await import('../src/index.ts');
  const clean = readFileSync(new URL('./fixtures/receipt-aksushi.txt', import.meta.url), 'utf8');
  // OCR noise: 1 read as "l", the "1" lost entirely, a comma decimal
  const noisy = clean.replace('1 x ชาเขียวร้อน', 'l x ชาเขียวร้อน').replace('1 x โชยุ', 'x โชยุ').replace('179.00', '179,00');
  for (const text of [clean, noisy]) {
    const r = parseReceiptText(text);
    assert.equal(r.notReceipt, false);
    assert.deepEqual(
      r.items.map((i) => [i.qty, i.name.replace(/\s+/g, ''), i.lineTotal]),
      [
        [1, 'ชาเขียวเย็น(รีฟิล)', 39],
        [1, 'ชาเขียวร้อน(รีฟิล)', 39],
        [1, 'ข้าวคัตสึด้ง(เดี่ยว)', 179],
        [1, 'โชยุราเมง', 99],
        [1, 'คู่หูแซลมอนซูชิ2คำ', 69],
        [1, 'หาโก้กุ้งหวานอาเจนติน่า', 99],
        [1, 'หาโก้สไปซี่แซลมอน', 158],
      ],
    );
    assert.deepEqual(r.items[6].options, ['เพิ่มอโวคาโด้']);
    assert.equal(r.total.value, 682);
    assert.equal(receiptCheck(r).gap, 0);
  }
  // a guessed quantity is flagged for review
  const n = parseReceiptText(noisy);
  assert.ok(n.items[3].uncertain.includes('qty'));
});

test('receipt words keep a badly read receipt from being called "not a receipt"', () => {
  // OCR lost every price, but the paper clearly says it is a receipt
  const r = parseReceiptText(`TAX INVOICE(ABB.)/RECEIPT
(VAT INCLUDED)
แคชเชียร์ : มาย
1 x ชาเขียวเย็น
รวมทั้งสิ้น
เงินทอน`);
  assert.equal(r.notReceipt, false);
  // code that talks about receipts is still not a receipt
  const code = parseReceiptText(`export function receiptCheck(r: ParsedReceipt) {
  const total = r.total.value ?? 0;
  if (total === 0) return null; // รวมทั้งสิ้น
  const subtotal = items.reduce((a, b) => a + b.price, 0);
  return { total, subtotal, receipt: true };
}`);
  assert.equal(code.notReceipt, true);
});

test('PromptPay QR payload', async () => {
  const { promptPayPayload, crc16, normalizePromptPayId, formatPromptPayId } = await import('../src/index.ts');
  assert.equal(crc16('123456789'), '29B1');
  assert.equal(normalizePromptPayId('081-234-5678'), '0812345678');
  assert.equal(normalizePromptPayId('12345'), null);
  assert.equal(formatPromptPayId('0812345678'), '081-234-5678');
  const p = promptPayPayload('081-234-5678', 245.5)!;
  assert.ok(p.startsWith('000201010212'));
  assert.ok(p.includes('0016A000000677010111' + '01130066812345678'));
  assert.ok(p.includes('5303764') && p.includes('5406245.50') && p.includes('5802TH'));
  assert.equal(p.slice(-4), crc16(p.slice(0, -4)));
  const id = promptPayPayload('1234567890123')!;
  assert.ok(id.startsWith('000201010211') && id.includes('02131234567890123') && !id.includes('54'+'0'));
  assert.equal(promptPayPayload('abc', 10), null);
});

test('bill date-time', async () => {
  const { parseDateTime, formatDateTime, joinDateTime } = await import('../src/index.ts');
  assert.equal(formatDateTime(parseDateTime('06/12/2026 15:18')!), '06/12/2026 15:18');
  assert.equal(formatDateTime(parseDateTime('6.12.2569 9:05')!), '06/12/2026 09:05');
  assert.equal(formatDateTime(parseDateTime('06-12-69')!), '06/12/2026 00:00');
  assert.equal(parseDateTime('31/02/2026'), null);
  assert.equal(joinDateTime('06/12/2026', '15:18'), '06/12/2026 15:18');
  assert.equal(joinDateTime('06/12/2026', null), '06/12/2026');
  assert.equal(joinDateTime('06/12/2026 15:18'), '06/12/2026 15:18');
  assert.equal(joinDateTime(null, '15:18'), '');
});

test('AK Sushi real OCR: junk before "1 x", add-on without its dash, misread item count', async () => {
  const { receiptCheck } = await import('../src/index.ts');
  const r = parseReceiptText(readFileSync(new URL('./fixtures/receipt-aksushi.ocr.txt', import.meta.url), 'utf8'));
  assert.equal(r.notReceipt, false);
  assert.deepEqual(r.items.map((i) => i.lineTotal), [39, 39, 179, 99, 69, 99, 158]);
  assert.equal(r.items[4].name.startsWith('คู่ห'), true); // "#8 1 x คู่ห…" lost its junk
  assert.deepEqual(r.items[6].options, ['เพิ่มอโวคาโต้']);
  assert.equal(r.itemCount, 7);
  assert.equal(r.date, '06/12/2026');
  assert.equal(r.time, '15:18');
  assert.equal(receiptCheck(r).gap, 0);
});

test('OCR rows: a price column read as its own block goes back on its row', async () => {
  const { rowsFromWords } = await import('../src/index.ts');
  const w = (text: string, x0: number, y0: number, x1: number, y1 = y0 + 30) => ({ text, confidence: 80, bbox: { x0, y0, x1, y1 } });
  // Tesseract order: all names first, then the price column
  const rows = rowsFromWords([
    w('1', 20, 100, 35), w('x', 45, 102, 60), w('ชาเขียวเย็น(รีฟิล)', 70, 96, 400, 136),
    w('1', 20, 150, 35), w('x', 45, 152, 60), w('ข้าวคัตสึด้ง', 70, 147, 330, 186),
    w('39.00', 900, 104, 1000), // slightly lower, as on a tilted photo
    w('179.00', 880, 146, 1000),
  ]);
  assert.deepEqual(rows.map((r) => r.text), ['1 x ชาเขียวเย็น(รีฟิล)    39.00', '1 x ข้าวคัตสึด้ง    179.00']);
  const r = parseReceiptText(rows, { force: true });
  assert.deepEqual(r.items.map((i) => [i.qty, i.lineTotal]), [[1, 39], [1, 179]]);
});

test('OCR rows from whole Tesseract lines: Thai text stays whole, the price line joins its row', async () => {
  const { rowsFromWords } = await import('../src/index.ts');
  const l = (text: string, x0: number, y0: number, x1: number, y1: number) => ({ text, confidence: 70, bbox: { x0, y0, x1, y1 } });
  const rows = rowsFromWords([
    l('ลูกค้า : โต๊ะ 2', 40, 20, 420, 70),
    l('1 x ชาเขียวเย็น(รีฟิล)', 40, 100, 560, 150), // tall: vowel marks above
    l('1 x ชาเขียวร้อน (รีฟิล)', 40, 165, 580, 212),
    l('39.00', 1000, 110, 1150, 145),
    l('39.00', 1000, 172, 1150, 206),
  ]);
  assert.deepEqual(rows.map((r) => r.text), ['ลูกค้า : โต๊ะ 2', '1 x ชาเขียวเย็น(รีฟิล)    39.00', '1 x ชาเขียวร้อน (รีฟิล)    39.00']);
});

test('AK Sushi sparse read: junk chunks around rows rebuilt by position', async () => {
  const { receiptCheck } = await import('../src/index.ts');
  const r = parseReceiptText(readFileSync(new URL('./fixtures/receipt-aksushi.sparse.txt', import.meta.url), 'utf8'));
  assert.equal(r.notReceipt, false);
  assert.deepEqual(r.items.map((i) => [i.qty, i.lineTotal]), [[1, 39], [1, 39], [1, 179], [1, 99], [1, 69], [1, 99], [1, 158]]);
  assert.deepEqual(r.items[6].options, ['เพิมอโวคาโต้']);
  assert.equal(r.total.value, 682);
  assert.equal(r.itemCount, 7);
  assert.equal(receiptCheck(r).gap, 0);
});

test('AK Sushi real sparse read (with OCR confidence): 7 items, add-on, 59→39 repaired by the total and flagged', async () => {
  const { receiptCheck } = await import('../src/index.ts');
  const lines = readFileSync(new URL('./fixtures/receipt-aksushi.sparse-real.tsv', import.meta.url), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [conf, ...rest] = l.split('\t');
      return { text: rest.join('\t'), confidence: Number(conf) };
    });
  const r = parseReceiptText(lines);
  assert.deepEqual(r.items.map((i) => i.lineTotal), [39, 39, 179, 99, 69, 99, 158]);
  assert.ok(r.items[0].uncertain.includes('lineTotal'));
  assert.ok(r.warnings.some((w) => w.includes('59.00') && w.includes('39.00')));
  assert.deepEqual(r.items[6].options, ['เหิ่มอโวคาโต้']);
  assert.equal(r.total.value, 682);
  assert.equal(receiptCheck(r).gap, 0);
});

test('AK Sushi column read #2: spaced decimals, "รวมทึ้งสิ้น", junk before rows, "2 คำ" stays in the name', () => {
  const lines = readFileSync(new URL('./fixtures/receipt-aksushi.column2.tsv', import.meta.url), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [conf, ...rest] = l.split('\t');
      return { text: rest.join('\t'), confidence: Number(conf) };
    });
  const r = parseReceiptText(lines);
  // OCR printed 99.00 as "89 ,00" with high confidence: kept as read, and the gap tells the user
  assert.deepEqual(r.items.map((i) => [i.qty, i.lineTotal]), [[1, 39], [1, 39], [1, 179], [1, 99], [1, 69], [1, 89], [1, 158]]);
  assert.ok(r.items[2].uncertain.includes('qty'));
  assert.ok(r.items[4].name.includes('2'));
  assert.deepEqual(r.items[6].options, ['เพิ่มอโวคาโต้']);
  assert.equal(r.total.value, 682);
  assert.equal(r.itemCount, 7);
});

test('OCR memory: a corrected name and a confirmed price are used on the next scan', async () => {
  const { learnFromConfirmed, applyMemory, recall, memoryKey, oneLookalikeAway } = await import('../src/index.ts');
  assert.equal(memoryKey('ขําเขียว (รีฟิล)'), memoryKey('ขำเขียว(รีฟิล)'));
  assert.ok(oneLookalikeAway(89, 99) && oneLookalikeAway(59, 39) && !oneLookalikeAway(89, 100) && !oneLookalikeAway(12, 34));

  let mem = learnFromConfirmed({}, [
    { ocrName: 'ขําเขียวเย็น(ร็ฟิล)', name: 'ชาเขียวเย็น (รีฟิล)', qty: 1, lineTotal: 39 },
    { ocrName: 'ทาโก้กั้งหวานอาเจนติน่า', name: 'ทาโก้กุ้งหวานอาเจนติน่า', qty: 1, lineTotal: 99 },
  ]);
  // a slightly different misread of the same dish is still recognised
  assert.equal(recall(mem, 'ขาเขียวเย็น(ร็ฟิล)')?.name, 'ชาเขียวเย็น (รีฟิล)');
  assert.equal(recall(mem, 'ข้าวผัดกุ้ง'), null);

  const parsed = parseReceiptText(`TAX INVOICE
1 x ขาเขียวเย็น(ร็ฟิล) 39.00
1 x หาโก้กุงหวานอาเจนติน่า 89.00
1 x ข้าวผัดกุ้ง 120.00
รวมทั้งสิ้น 248.00`);
  const r = applyMemory(parsed, mem);
  assert.equal(r.items[0].name, 'ชาเขียวเย็น (รีฟิล)');
  assert.equal(r.items[0].ocrName, 'ขาเขียวเย็น(ร็ฟิล)');
  assert.ok(r.items[0].uncertain.includes('name')); // learned once: still highlighted
  assert.equal(r.items[1].name, 'ทาโก้กุ้งหวานอาเจนติน่า');
  assert.equal(r.items[1].lineTotal, 99); // 89 → 99, one look-alike digit from the confirmed price
  assert.ok(r.warnings.some((w) => w.includes('89.00') && w.includes('99.00')));
  assert.equal(r.items[2].name, 'ข้าวผัดกุ้ง'); // nothing learned: untouched

  // confirmed twice: trusted, no longer highlighted
  mem = learnFromConfirmed(mem, [{ ocrName: 'ขาเขียวเย็น(ร็ฟิล)', name: 'ชาเขียวเย็น (รีฟิล)', qty: 1, lineTotal: 39 }]);
  assert.ok(!applyMemory(parsed, mem).items[0].uncertain.includes('name'));
});

test('Google Vision response → rows: Thai words join without spaces, the price block joins its row', async () => {
  const { visionToLines } = await import('../src/index.ts');
  const sym = (t: string, brk?: string) => ({ text: t, ...(brk ? { property: { detectedBreak: { type: brk } } } : {}) });
  const word = (text: string, x0: number, y0: number, x1: number, y1: number, brk?: string) => ({
    confidence: 0.95,
    boundingBox: { vertices: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] },
    symbols: [...text].map((c, i, a) => sym(c, i === a.length - 1 ? brk : undefined)),
  });
  const lines = visionToLines({
    responses: [{
      fullTextAnnotation: { pages: [{ blocks: [
        { paragraphs: [{ words: [
          word('1', 20, 100, 35, 130, 'SPACE'), word('x', 45, 100, 60, 130, 'SPACE'),
          word('ชาเขียว', 70, 96, 200, 134), word('เย็น', 200, 96, 260, 134, 'LINE_BREAK'),
          word('รวมทั้งสิ้น', 20, 300, 260, 340, 'LINE_BREAK'),
        ] }] },
        { paragraphs: [{ words: [word('39.00', 900, 102, 1000, 132, 'LINE_BREAK'), word('39.00', 900, 304, 1000, 336, 'LINE_BREAK')] }] },
      ] }] },
    }],
  });
  assert.deepEqual(lines.map((l) => l.text), ['1 x ชาเขียวเย็น    39.00', 'รวมทั้งสิ้น    39.00']);
  assert.equal(lines[0].confidence, 95);
  assert.throws(() => visionToLines({ responses: [{ error: { message: 'API key not valid' } }] }), /API key/);
});

test('foreign receipts: prices with currency signs, currency detected, conversion to baht', async () => {
  const { detectCurrency, toThb, isForeign } = await import('../src/index.ts');
  const jp = parseReceiptText(`ラーメン一蘭 渋谷店
天然とんこつラーメン ¥980
替玉 ¥210
生ビール 600円
合計 ¥1,790`);
  assert.deepEqual(jp.items.map((i) => i.lineTotal), [980, 210, 600]);
  assert.equal(jp.total.value, 1790);
  assert.equal(jp.currency, 'JPY');
  assert.equal(detectCurrency('김치찌개 9,000원\n합계 18,000원'), 'KRW');
  assert.equal(detectCurrency('Nasi Lemak RM 12.50\nSST 6%'), 'MYR');
  assert.equal(detectCurrency('ข้าวผัด 60.00\nรวมทั้งสิ้น 60.00'), null);
  const c = { code: 'JPY', rate: 0.2265, rateDate: '2026-12-07', source: 'auto' as const };
  assert.ok(isForeign(c));
  assert.equal(toThb(1790, c), 405.44);
  assert.equal(toThb(100, null), 100);
  assert.equal(toThb(100, { ...c, code: 'THB' }), 100);
});

test('bank QR: add or remove an amount in a Thai QR', async () => {
  const { promptPayPayload, isThaiQr, setQrAmount } = await import('../src/index.ts');
  const plain = promptPayPayload('0812345678')!;
  assert.ok(isThaiQr(plain));
  // adding an amount to the static QR gives exactly the QR we build with that amount
  assert.equal(setQrAmount(plain, 230), promptPayPayload('0812345678', 230));
  assert.equal(setQrAmount(promptPayPayload('0812345678', 99)!, null), plain);
  // a broken checksum or a non-Thai QR is left alone
  assert.equal(isThaiQr(plain.slice(0, -1) + (plain.endsWith('0') ? '1' : '0')), false);
  assert.equal(setQrAmount('https://example.com', 10), null);
  // a merchant QR with a name keeps its other fields
  const merchant = (() => {
    const t = (a: string, v: string) => a + String(v.length).padStart(2, '0') + v;
    const body = t('00', '01') + t('01', '11') + t('30', t('00', 'A000000677010112') + t('01', '0123456789012')) + t('53', '764') + t('58', 'TH') + t('59', 'AK SUSHI') + '6304';
    return body;
  })();
  const { crc16 } = await import('../src/index.ts');
  const m = merchant + crc16(merchant);
  const withAmt = setQrAmount(m, 682)!;
  assert.ok(isThaiQr(withAmt));
  assert.ok(withAmt.includes('5406682.00'));
  assert.ok(withAmt.includes('5908AK SUSHI'));
});

test('receipts from other countries: Japanese, Korean, Vietnamese', async () => {
  const { parseReceiptText, receiptCheck } = await import('../src/index.ts');
  const jp = parseReceiptText(['居酒屋 さくら', '領収書', '生ビール        ¥580', '枝豆            ¥380', '唐揚げ         ¥680', '小計          ¥1,640', '消費税(10%)     ¥164', '合計          ¥1,804', 'お預り         ¥2,000', 'お釣り           ¥196'].join('\n'));
  assert.equal(jp.notReceipt, false);
  assert.equal(jp.items.length, 3);
  assert.equal(jp.total.value, 1804);
  assert.equal(jp.currency, 'JPY');
  assert.ok(Math.abs(receiptCheck(jp).gap ?? 1) < 0.01);

  const kr = parseReceiptText(['영수증', '김치찌개      9,000', '제육볶음     11,000', '공기밥        1,000', '합계         21,000', '받은금액     30,000', '거스름돈      9,000'].join('\n'));
  assert.equal(kr.items.length, 3);
  assert.equal(kr.total.value, 21000);
  assert.equal(kr.currency, 'KRW');

  const vn = parseReceiptText(['HÓA ĐƠN', 'Phở bò          65.000', 'Bún chả         55.000', 'Trà đá           5.000', 'Tổng cộng      125.000', 'Tiền khách đưa 200.000', 'Tiền thừa       75.000'].join('\n'));
  assert.equal(vn.items.length, 3);
  assert.equal(vn.total.value, 125000);
  assert.equal(vn.items[0].lineTotal, 65000);
  assert.equal(vn.currency, 'VND');
});

test('long bill: merge sections, trim the overlap, keep real repeats, find a gap', async () => {
  const { parseReceiptText, mergeSections } = await import('../src/index.ts');
  const s1 = parseReceiptText(['AV Izakaya', '1 แตงกวารสเผ็ด      89.00', '1 ข้าวโพดผัดเนย     99.00', '1 ถั่วแระญี่ปุ่น      59.00', '1 เป๊ปซี่            39.00'].join('\n'), { force: true });
  const s2 = parseReceiptText(['1 ถั่วแระญี่ปุ่น      59.00', '1 เป๊ปซี่            39.00', '1 เป๊ปซี่            39.00', '1 น้ำเปล่า          20.00'].join('\n'), { force: true });
  const s3 = parseReceiptText(['1 เป๊ปซี่            39.00', '1 น้ำเปล่า          20.00', '1 เอ็นไก่           119.00', 'Total             464.00'].join('\n'), { force: true });
  const m = mergeSections([s1, s2, s3]);
  // overlap 2 lines between 1-2 (ถั่วแระ, เป๊ปซี่), 2 lines between 2-3 (เป๊ปซี่, น้ำเปล่า); the second เป๊ปซี่ is a real order
  assert.deepEqual(m.seams.map((x) => x.overlap), [2, 2]);
  assert.equal(m.trimmed, 4);
  assert.equal(m.receipt.items.filter((i) => i.name.includes('เป๊ปซี่')).length, 2);
  assert.equal(m.receipt.items.length, 7);
  assert.equal(m.missing, 0);
  assert.deepEqual(m.sectionOf, [0, 0, 0, 0, 1, 1, 2]);

  // a picture that skipped lines: no overlap, the total doesn't add up, and the seam is named
  const s3gap = parseReceiptText(['1 เอ็นไก่           119.00', 'Total             520.00'].join('\n'), { force: true });
  const g = mergeSections([s1, s2, s3gap]);
  assert.equal(g.seams[1].gap, true);
  assert.equal(g.missing, 56);
  assert.ok(g.receipt.warnings.some((w) => w.includes('รอยต่อช่วง 2 กับ 3')));
});

test('person receipt: lines add up to the share, tip on top, shared dishes show a fraction', async () => {
  const { emptyBill, computeSplit, roundUpForTip, personReceipt } = await import('../src/index.ts');
  const b = emptyBill();
  b.date = '06/12/2026 15:18';
  b.people = [{ id: 'a', name: 'แอน' }, { id: 'b', name: 'บี' }, { id: 'c', name: 'ซี' }] as typeof b.people;
  const rid = b.receipts[0]?.id ?? 'r1';
  if (!b.receipts.length) b.receipts.push({ id: rid, no: 1, table: '', staff: '', statedTotal: null } as (typeof b.receipts)[number]);
  const item = (id: string, name: string, total: number, shares: Record<string, number>) => ({ id, receiptId: rid, code: '', name, nameTh: '', note: '', qty: 1, lineTotal: total, shares });
  b.items = [item('i1', 'ชาเขียว', 39, { a: 1 }), item('i2', 'ทาโก้', 158, { a: 1, b: 1, c: 1 }), item('i3', 'คัตสึด้ง', 179, { b: 1 })] as typeof b.items;
  b.charges = [{ id: 'sc', kind: 'service', label: 'Service Charge 10%', amount: 37.6, rate: 10, split: 'proportional', receiptId: null }] as typeof b.charges;
  b.tipBy = { b: 10 };
  const s = computeSplit(b);
  const tip = roundUpForTip(s, b.tipBy);
  const r = personReceipt(b, s, 'b', tip.rows.find((x) => x.personId === 'b'));
  const sum = r.items.reduce((a, l) => a + l.amount, 0) + r.charges.reduce((a, l) => a + l.amount, 0) + r.adjustment;
  assert.equal(Math.round(sum * 100) / 100, r.share);
  assert.equal(r.items.find((l) => l.label === 'ทาโก้')?.qty, '1/3');
  assert.equal(r.total, Math.ceil(r.share / 10) * 10);
  assert.ok(r.no.startsWith('KT-061226-02'));
});

test('review warnings follow the edits: fixing a price clears "does not add up"', async () => {
  const { parseReceiptText, reviewWarnings } = await import('../src/index.ts');
  const r = parseReceiptText(['1 ข้าวผัด   60.00', '1 ต้มยำ   1?0.00', 'Subtotal 180.00', 'รวมทั้งสิ้น 180.00'].join('\n'), { force: true });
  assert.ok(reviewWarnings(r).some((w) => w.startsWith('ผลรวมรายการที่อ่านได้')));
  const fixed = { ...r, items: [...r.items, { ...r.items[0], name: 'ต้มยำ', lineTotal: 120, unitPrice: 120 }] };
  assert.equal(reviewWarnings(fixed).filter((w) => w.startsWith('ผลรวมรายการ') || w.includes('ไม่ตรงกับ')).length, 0);
});

test('bill progress: steps, payer and who still owes', async () => {
  const { billProgress, payerOf, emptyBill, newItem, newPerson } = await import('../src/index.ts');
  const b = emptyBill();
  b.people = [newPerson('แอน'), newPerson('บี'), newPerson('ซี')];
  b.people[0].userId = 'u1';
  const [a, bb, c] = b.people.map((p) => p.id);
  assert.equal(billProgress(b, null).stage, 'items');
  const it = newItem(b.receipts[0].id, { name: 'ข้าว', lineTotal: 300 });
  b.items = [it];
  assert.equal(billProgress(b, a).stage, 'split');
  it.shares = { [a]: 1, [bb]: 1, [c]: 1 };
  assert.equal(payerOf(b, 'u1'), a);
  assert.equal(payerOf(b, 'nobody', 'บี'), bb);
  let p = billProgress(b, a);
  assert.equal(p.stage, 'send');
  assert.deepEqual(p.owed.map((d) => [d.name, d.amount]), [['บี', 100], ['ซี', 100]]);
  b.sentAt = new Date().toISOString();
  b.tipBy = { [bb]: 10 };
  b.paidAt = { [c]: new Date().toISOString() };
  p = billProgress(b, a);
  assert.equal(p.stage, 'collect');
  assert.deepEqual([p.paid, p.debtors, p.owed.length], [1, 2, 1]);
  b.paidAt[bb] = new Date().toISOString();
  assert.equal(billProgress(b, a).stage, 'done');
  // without a payer nobody is chased
  assert.equal(billProgress(b, null).owed.length, 0);
});

test('money is confirmed by the payer, and a closed bill is read-only for everybody', async () => {
  const { authorizeChange, permissionsFor, setMemberRole, emptyBill, newItem, newPerson, payerOf } = await import('../src/index.ts');
  const A = 'user-a';
  const B = 'user-b';
  const [a, b] = [newPerson('เอ'), newPerson('บี')];
  const draft = { ...emptyBill(), people: [{ ...a, userId: A }, b], payerId: a.id };
  draft.items = [newItem(draft.receipts[0].id, { name: 'ข้าว', qty: 1, lineTotal: 100, shares: { [a.id]: 1, [b.id]: 1 } })];
  let bill = authorizeChange(null, draft, A).bill;
  bill = setMemberRole(bill, A, B, 'editor').bill;
  const now = '2026-12-24T10:00:00.000Z';

  // the owner chose บี as the payer: until บี is in the bill the owner confirms, then only บี does
  bill = authorizeChange(bill, { ...bill, payerId: b.id }, A).bill;
  assert.equal(payerOf(bill, A, 'เอ'), b.id, 'the same payer for everybody');
  assert.equal(permissionsFor(bill, A).bill.collector, true);
  bill = authorizeChange(bill, { ...bill, people: bill.people.map((p) => (p.id === b.id ? { ...p, userId: B } : p)) }, B).bill;
  assert.equal(permissionsFor(bill, A).bill.collector, false);
  assert.equal(permissionsFor(bill, B).bill.collector, true);

  // the owner's phone cannot mark money, but its other edits still go through
  const byOwner = authorizeChange(bill, { ...bill, title: 'ชาบู', paidAt: { [a.id]: now } }, A);
  assert.equal(byOwner.violations.length, 0);
  assert.equal(byOwner.bill.title, 'ชาบู');
  assert.equal(byOwner.bill.paidAt, undefined);

  // closing needs everybody's money, and the payer
  assert.ok(authorizeChange(bill, { ...bill, closedAt: now }, B).violations.length, 'เอ has not paid');
  bill = authorizeChange(bill, { ...bill, paidAt: { [a.id]: now } }, B).bill;
  assert.ok(authorizeChange(bill, { ...bill, closedAt: now }, A).violations.length, 'the owner is not the payer');
  const closed = authorizeChange(bill, { ...bill, closedAt: now }, B);
  assert.equal(closed.violations.length, 0);
  bill = closed.bill;
  assert.equal(bill.closedAt, now);

  // nothing changes any more: no items, no reopening, not even by the owner or the payer
  for (const who of [A, B]) {
    assert.equal(authorizeChange(bill, { ...bill, updatedAt: 'later' }, who).violations.length, 0, 'the same bill again is fine');
    assert.ok(authorizeChange(bill, { ...bill, items: [...bill.items, newItem(bill.receipts[0].id, { name: 'น้ำ' })] }, who).violations.length);
    assert.ok(authorizeChange(bill, { ...bill, closedAt: undefined }, who).violations.length);
    assert.ok(authorizeChange(bill, { ...bill, paidAt: {} }, who).violations.length);
    assert.equal(permissionsFor(bill, who).create.item, false);
    assert.equal(permissionsFor(bill, who).bill.edit, false);
  }
  assert.equal(permissionsFor(bill, A).bill.delete, true, 'the creator can still delete it');
});
