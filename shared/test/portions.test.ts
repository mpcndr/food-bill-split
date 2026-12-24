import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPieces, stepPieces } from '../src/index.ts';

test('one dish: eats or not, always an equal split', () => {
  assert.deepEqual(stepPieces({}, 'a', 1, 1), { a: 1 });
  assert.equal(stepPieces({ a: 1 }, 'a', 1, 1), null);
  assert.deepEqual(stepPieces({ a: 1, b: 1 }, 'c', 1, 1), { a: 1, b: 1, c: 1 });
  assert.deepEqual(stepPieces({ a: 0.5 }, 'b', 1, null), { a: 1, b: 1 });
  assert.deepEqual(stepPieces({ a: 0.5, b: 1 }, 'a', -1, 1), { b: 1 });
});

test('several pieces: nobody, and not everybody together, over the number', () => {
  assert.deepEqual(stepPieces({ a: 1 }, 'a', 1, 2), { a: 2 });
  assert.equal(stepPieces({ a: 2 }, 'a', 1, 2), null);
  assert.equal(stepPieces({ a: 2 }, 'b', 1, 2), null);
  assert.equal(stepPieces({ a: 1, b: 1 }, 'a', 1, 2), null);
  assert.deepEqual(stepPieces({ a: 1, b: 1 }, 'a', 1, 3), { a: 2, b: 1 });
  assert.deepEqual(stepPieces({ a: 0.5 }, 'a', 1, 3), { a: 1 });
  assert.deepEqual(stepPieces({ a: 1 }, 'a', -1, 2), {});
  assert.equal(stepPieces({}, 'a', -1, 2), null);
});

test('several pieces shared by more people than pieces', () => {
  assert.deepEqual(stepPieces({ a: 1, b: 1 }, 'c', 1, 2), { a: 1, b: 1, c: 1 });
  assert.equal(stepPieces({ a: 1, b: 1, c: 1 }, 'a', 1, 2), null);
});

test('fitPieces keeps what fits, otherwise splits equally', () => {
  assert.deepEqual(fitPieces({ a: 2, b: 1 }, 3), { a: 2, b: 1 });
  assert.deepEqual(fitPieces({ a: 2, b: 1 }, 2), { a: 1, b: 1 });
  assert.deepEqual(fitPieces({ a: 0.5, b: 1 }, 1), { a: 0.5, b: 1 });
});
