/**
 * The data layer against a real Postgres: make test-all (uses the separate khotan_test database, never your data).
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const URL = process.env.TEST_DATABASE_URL;
const dataDir = mkdtempSync(path.join(tmpdir(), 'khotan-test-'));
if (URL) {
  process.env.DATABASE_URL = URL;
  process.env.DATA_DIR = dataDir;
}

// Loaded after DATABASE_URL is set: the modules read it when they load.
const { db, closeDb, requireSchema } = await import('../src/db.ts');
const store = await import('../src/store.ts');
const rooms = await import('../src/rooms.ts');
const accounts = await import('../src/accounts.ts');
const ocrStore = await import('../src/ocrStore.ts');
const fb = await import('../src/feedback.ts');
const { importJson } = await import('../src/importJson.ts');
const pay = await import('../src/payChannels.ts');
const links = await import('../src/links.ts');

const bill = (id: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    title: `บิล ${id}`,
    restaurant: 'ร้านทดสอบ',
    date: '2026-12-24',
    people: [{ id: 'p1', name: 'เอ' }],
    items: [{ id: 'i1', name: 'ผัดไทย', price: 60, eaters: ['p1'], createdBy: 'u_dev' }],
    charges: [],
    receipts: [],
    updatedAt: '2026-12-24T00:00:00.000Z',
    ...extra,
  }) as never;

describe('database', { skip: URL ? false : 'ไม่ได้ตั้ง TEST_DATABASE_URL (รันผ่าน make test-all)' }, () => {
  before(async () => {
    await requireSchema();
  });
  beforeEach(async () => {
    await db().query(
      'TRUNCATE kt_bills, kt_deleted_bills, kt_user_names, kt_invites, kt_account_links, kt_profiles, kt_app_state, kt_vision_usage, kt_feedback, kt_pay_channels RESTART IDENTITY',
    );
  });
  after(async () => {
    await closeDb();
  });

  test('bills: save, list by owner or editor, delete', async () => {
    await store.saveBill(bill('b1', { ownerId: 'u_a' }));
    await store.saveBill(bill('b2', { ownerId: 'u_b', members: { u_a: 'editor', u_c: 'pending' } }));
    await store.saveBill(bill('b3'));
    assert.deepEqual((await store.listBills('u_a')).map((b) => b.id).sort(), ['b1', 'b2', 'b3']);
    assert.deepEqual((await store.listBills('u_c')).map((b) => b.id), ['b3'], 'pending members do not see the bill');
    assert.equal((await store.getBill('b1'))?.ownerId, 'u_a');
    assert.equal(await store.deleteBill('b1'), true);
    assert.equal(await store.deleteBill('b1'), false);
    assert.equal(await store.wasDeleted('b1'), true, 'a deleted bill is remembered');
    assert.equal(await store.wasDeleted('b2'), false);
    assert.equal(await store.wasDeleted('never'), false, 'a bill made offline can still be created');
  });

  test('starting over: bills go, stay gone, and users keep their names', async () => {
    await store.saveBill(bill('b1', { ownerId: 'u_a' }));
    await store.saveBill(bill('b2', { ownerId: 'u_b' }));
    await rooms.setName('u_a', 'เอ');
    const code = await rooms.inviteCode('b1');
    assert.deepEqual(await store.clearBills(), { bills: 2, feedback: 0 });
    assert.equal(await store.getBill('b1'), null);
    assert.equal(await store.wasDeleted('b2'), true, 'a phone cannot send it back');
    assert.equal(await rooms.billForCode(code), null);
    assert.equal(await rooms.getName('u_a'), 'เอ');
  });

  test('sign-in moves a device user into the account', async () => {
    await store.saveBill(bill('b1', { ownerId: 'u_dev' }));
    await store.saveBill(bill('b2', { ownerId: 'u_x', members: { u_dev: 'editor' } }));
    await rooms.setName('u_dev', 'เครื่องเก่า');

    const first = await accounts.signIn({ provider: 'line', sub: 'S1', name: 'เอ', picture: null }, 'u_acc');
    assert.deepEqual(first, { userId: 'u_acc', mergeFrom: null });
    const second = await accounts.signIn({ provider: 'line', sub: 'S1', name: null, picture: 'p.png' }, 'u_dev');
    assert.deepEqual(second, { userId: 'u_acc', mergeFrom: 'u_dev' });
    assert.deepEqual(await accounts.profileOf('u_acc'), { provider: 'line', name: 'เอ', picture: 'p.png' });

    assert.equal(await store.mergeUser('u_dev', 'u_acc'), 2);
    await rooms.mergeName('u_dev', 'u_acc');
    const b1 = await store.getBill('b1');
    assert.equal(b1?.ownerId, 'u_acc');
    assert.equal(b1?.items[0]?.createdBy, 'u_acc');
    assert.deepEqual((await store.getBill('b2'))?.members, { u_acc: 'editor' });
    assert.equal(await rooms.getName('u_acc'), 'เครื่องเก่า');
    assert.equal(await rooms.getName('u_dev'), null);
  });

  test('invite codes: one per bill, forgotten with the bill', async () => {
    const code = await rooms.inviteCode('b1');
    assert.match(code, rooms.CODE_RE);
    assert.equal(await rooms.inviteCode('b1'), code);
    assert.equal(await rooms.billForCode(code.toLowerCase()), 'b1');
    await rooms.forgetBill('b1');
    assert.equal(await rooms.billForCode(code), null);
  });

  test('invite links: a signed key, many friends at once, dead once the code is dropped', async () => {
    await store.saveBill(bill('b1', { ownerId: 'u_own', people: [{ id: 'p1', name: 'เอ', userId: 'u_own' }, { id: 'p2', name: 'บี' }] }));
    const key = await links.linkKey('b1');
    assert.match(key, links.KEY_RE);
    assert.equal(await links.linkKey('b1'), key);
    assert.equal(await links.billForKey(key), 'b1');
    assert.equal(await links.billForKey(key.slice(0, 6) + 'A'.repeat(16)), null, 'the 6-letter code alone is not a link');
    const names = ['บี', ...Array.from({ length: 8 }, (_, i) => `เพื่อน ${i}`)];
    await Promise.all(names.map((n, i) => store.changeBill('b1', (b) => links.admit(b, `u_${i}`, n) as never)));
    const got = (await store.getBill('b1'))!;
    assert.equal(got.people.length, 10);
    assert.equal(Object.keys(got.members ?? {}).length, 9);
    assert.equal(got.people.find((p) => p.name === 'บี')?.id, 'p2', 'takes the name that was waiting');
    assert.equal(typeof links.admit(got, 'u_x', 'บี'), 'string', 'a taken name is refused');
    assert.equal((links.admit(got, 'u_0', 'ชื่ออื่น') as typeof got).people.length, 10, 'coming back changes nothing');
    const sent = { ...got, splitMode: 'equal' as const, sentAt: '2026-12-26T00:00:00.000Z' };
    assert.equal((links.admit(sent, 'u_late', 'มาทีหลัง') as typeof got).people.length, 10, 'amounts already sent stay as they are');
    await rooms.forgetBill('b1');
    assert.equal(await links.billForKey(key), null);
  });

  test('OCR memory: two people confirming at once both count', async () => {
    await Promise.all([
      ocrStore.learn([{ ocrName: 'PAD THAI', name: 'ผัดไทย', qty: 1, lineTotal: 60 }]),
      ocrStore.learn([{ ocrName: 'TOM YUM', name: 'ต้มยำ', qty: 1, lineTotal: 120 }]),
    ]);
    const keys = Object.keys(await ocrStore.getMemory()).join(' ');
    assert.match(keys, /pad ?thai/i);
    assert.match(keys, /tom ?yum/i);
  });

  test('feedback: one rating per bill, every Me message kept, money in satang', async () => {
    const rate = (body: unknown) => {
      const input = fb.parseFeedback(body);
      assert.notEqual(typeof input, 'string', String(input));
      return fb.saveFeedback('u_a', input as never);
    };
    const a = await rate({ source: 'tip-sheet', billId: 'b1', stars: 2, comment: 'อ่านเลขผิด' });
    const b = await rate({ source: 'tip-sheet', billId: 'b1', stars: 5, tipSatang: 2000 });
    assert.equal(a.id, b.id);
    await rate({ source: 'me', comment: 'อยากได้โหมดมืด' });
    await rate({ source: 'me', comment: 'อยากได้โหมดมืดอีกรอบ' });
    const { rows } = await db().query('SELECT source, stars, tip_satang, comment FROM kt_feedback ORDER BY id');
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[0], { source: 'tip-sheet', stars: 5, tip_satang: 2000, comment: 'อ่านเลขผิด' });
    assert.equal(fb.parseFeedback({ source: 'tip-sheet', billId: 'b1', stars: 6 }), 'ดาวต้องเป็น 1 ถึง 5');
    assert.equal(typeof fb.parseFeedback({ source: 'tip-sheet', stars: 5 }), 'string', 'tip-sheet needs a bill');
    assert.equal(typeof fb.parseFeedback({ source: 'me', tipSatang: 1.5, comment: 'x' }), 'string', 'satang are whole numbers');
  });

  test('old JSON files come in once, are backed up, and the database wins after that', async () => {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(path.join(dataDir, 'bills.json'), JSON.stringify({ b1: bill('b1', { ownerId: 'u_a' }), b2: bill('b2') }));
    writeFileSync(path.join(dataDir, 'rooms.json'), JSON.stringify({ names: { u_a: 'เอ' }, invites: { XKZ396: 'b1' } }));
    writeFileSync(path.join(dataDir, 'vision-usage.json'), JSON.stringify({ month: '2026-12', count: 7 }));

    const r1 = await importJson();
    assert.equal(r1.bills.added, 2);
    assert.equal(r1.names.added, 1);
    assert.equal(r1.invites.added, 1);
    assert.deepEqual(r1.bills.different, []);
    assert.ok(r1.backup && existsSync(path.join(r1.backup, 'bills.json')), 'files are copied before import');
    assert.ok(existsSync(path.join(dataDir, 'bills.json')), 'the original files stay');

    await store.saveBill(bill('b1', { ownerId: 'u_a', title: 'แก้ในแอปแล้ว' }));
    const r2 = await importJson();
    assert.equal(r2.bills.added, 0);
    assert.deepEqual(r2.bills.different, ['b1']);
    assert.equal((await store.getBill('b1'))?.title, 'แก้ในแอปแล้ว', 'importing again never overwrites');
    assert.ok(readdirSync(dataDir).includes('imported-to-db.json'));
  });

  test('pay channels: check, save, read for the bill, move on sign-in', async () => {
    assert.equal(typeof pay.parsePayChannel({ via: 'promptpay', promptpay: '123' }), 'string');
    assert.equal(typeof pay.parsePayChannel({ via: 'qr' }), 'string');
    const pp = pay.parsePayChannel({ via: 'promptpay', promptpay: '098-247-5090' });
    assert.deepEqual(pp, { via: 'promptpay', promptpay: '0982475090', qrData: null });
    await pay.setPayChannel('u_a', pp as never);
    await pay.setPayChannel('u_b', pay.parsePayChannel({ via: 'qr', qrData: '00020101021129370016A000000677010111' }) as never);
    const got = await pay.payChannelsOf(['u_a', 'u_b', 'u_c']);
    assert.equal(got.u_a?.promptpay, '0982475090');
    assert.equal(got.u_b?.via, 'qr');
    assert.equal(got.u_c, undefined);
    await pay.mergePayChannel('u_a', 'u_acc');
    assert.equal((await pay.payChannelsOf(['u_acc'])).u_acc?.promptpay, '0982475090');
    await pay.setPayChannel('u_acc', null);
    assert.deepEqual(await pay.payChannelsOf(['u_acc', 'u_a']), {});
  });
});
