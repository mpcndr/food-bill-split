import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorizeChange, emptyBill, permissionsFor, type Bill } from '../src/index.ts';

test('friends may send the amounts only after the creator has', () => {
  const bill: Bill = { ...emptyBill(), ownerId: 'own', members: { fr: 'editor', wait: 'pending' }, people: [{ id: 'o', name: 'O', userId: 'own' }, { id: 'f', name: 'F', userId: 'fr' }], payerId: 'f' };
  assert.equal(permissionsFor(bill, 'own').bill.send, true);
  assert.equal(permissionsFor(bill, 'fr').bill.send, false);
  // even the friend who paid cannot mark the amounts as sent
  const sentAt = '2026-12-26T00:00:00.000Z';
  assert.equal(authorizeChange(bill, { ...bill, sentAt }, 'fr').bill.sentAt, undefined);
  const sent = authorizeChange(bill, { ...bill, sentAt }, 'own').bill;
  assert.equal(sent.sentAt, sentAt);
  assert.equal(permissionsFor(sent, 'fr').bill.send, true);
  assert.equal(permissionsFor(sent, 'wait').bill.send, false);
});
