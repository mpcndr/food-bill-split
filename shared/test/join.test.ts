import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorizeChange, emptyBill, setMemberRole, type Bill } from '../src/index.ts';

const item = { id: 'i1', receiptId: 'r1', code: '', name: 'ชุดใหญ่', nameTh: '', qty: 1, unitPrice: 90, lineTotal: 90, discount: null, note: '', shares: { p1: 1 } as Record<string, number>, uncertain: [], createdBy: 'own' };
/** the owner's phone still has `old`; meanwhile บี took their name and ซี added themselves */
const old = { ...emptyBill(), id: 'b', ownerId: 'own', members: {}, people: [{ id: 'p1', name: 'เอ', userId: 'own', createdBy: 'own' }, { id: 'p2', name: 'บี', createdBy: 'own' }], items: [item], payerId: 'p1' } as unknown as Bill;
const now = { ...old, members: { b: 'editor', c: 'editor' }, people: [old.people[0]!, { ...old.people[1]!, userId: 'b' }, { id: 'p3', name: 'ซี', userId: 'c', createdBy: 'c' }] } as Bill;

test('an old copy from the owner keeps friends who joined by link since', () => {
  const r = authorizeChange(now, { ...old, title: 'ใหม่' }, 'own');
  assert.deepEqual(r.violations, []);
  assert.equal(r.bill.title, 'ใหม่');
  assert.deepEqual(r.bill.people.map((p) => [p.name, p.userId]), [['เอ', 'own'], ['บี', 'b'], ['ซี', 'c']]);
});

test("nobody takes a friend's place", () => {
  const r = authorizeChange(now, { ...now, people: now.people.map((p) => (p.id === 'p2' ? { ...p, userId: 'c' } : p)) }, 'c');
  assert.equal(r.violations.length, 1);
  assert.equal(r.bill, now);
});

test('taken out of the bill: a self-added person goes, a used or owner-added one stays as a free name', () => {
  const people = (b: Bill) => b.people.map((p) => [p.name, p.userId]);
  assert.deepEqual(people(setMemberRole(now, 'own', 'c', null).bill), [['เอ', 'own'], ['บี', 'b']]);
  assert.deepEqual(people(setMemberRole(now, 'own', 'b', null).bill), [['เอ', 'own'], ['บี', undefined], ['ซี', 'c']]);
  const eats = { ...now, items: [{ ...item, shares: { p1: 1, p3: 1 } }] } as unknown as Bill;
  assert.deepEqual(people(setMemberRole(eats, 'own', 'c', null).bill), [['เอ', 'own'], ['บี', 'b'], ['ซี', undefined]]);
});
