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

test('several pieces: one at a time both ways, never over the number', () => {
  assert.deepEqual(stepPieces({}, 'a', 1, 2), { a: 1 });
  assert.deepEqual(stepPieces({ a: 1 }, 'a', 1, 2), { a: 2 });
  assert.equal(stepPieces({ a: 2 }, 'a', 1, 2), null);
  assert.equal(stepPieces({ a: 1, b: 1 }, 'a', 1, 2), null);
  assert.deepEqual(stepPieces({ a: 1.5 }, 'b', 1, 2), { a: 1.5, b: 0.5 });
  assert.deepEqual(stepPieces({ a: 1, b: 1 }, 'b', -1, 2), { a: 1 });
  assert.deepEqual(stepPieces({ a: 0.5 }, 'a', -1, 2), {});
  assert.equal(stepPieces({}, 'a', -1, 2), null);
});

test('all pieces taken: the next eater shares half a piece with the one who has more', () => {
  assert.deepEqual(stepPieces({ a: 2 }, 'b', 1, 2), { a: 1.5, b: 0.5 });
  assert.deepEqual(stepPieces({ a: 1.5, b: 0.5 }, 'b', 1, 2), { a: 1, b: 1 });
  assert.equal(stepPieces({ a: 1.5, b: 0.5 }, 'a', 1, 2), null);
  assert.equal(stepPieces({ a: 2, b: 2 }, 'c', 1, 4), null);
});

test('taking the sharer out again gives the half back', () => {
  assert.deepEqual(stepPieces({ a: 1.5, b: 0.5 }, 'b', -1, 2), { a: 2 });
  assert.deepEqual(stepPieces({ a: 1.5, b: 0.5 }, 'a', -1, 2), { a: 1, b: 1 });
  assert.deepEqual(stepPieces({ a: 1.5, b: 0.5, c: 1.5, d: 0.5 }, 'd', -1, 4), { a: 1.5, b: 0.5, c: 1.5 });
});

test('several pieces shared by more people than pieces', () => {
  assert.deepEqual(stepPieces({ a: 1, b: 1 }, 'c', 1, 2), { a: 1, b: 1, c: 1 });
  assert.equal(stepPieces({ a: 1, b: 1, c: 1 }, 'a', 1, 2), null);
  assert.deepEqual(stepPieces({ a: 1, b: 1, c: 1 }, 'c', -1, 2), { a: 1, b: 1 });
});

test('any order of taps stays within the number', () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let r = 0; r < 300; r++) {
    const qty = 2 + rnd(5);
    let s: Record<string, number> = {};
    for (let t = 0; t < 40; t++) {
      s = stepPieces(s, 'abcde'[rnd(5)], rnd(3) ? 1 : -1, qty) ?? s;
      const v = Object.values(s);
      assert.ok(v.every((n) => n > 0 && n <= qty && Number.isInteger(n * 2)), JSON.stringify([qty, s]));
      assert.ok(v.reduce((a, b) => a + b, 0) <= qty || v.every((n) => n === 1), JSON.stringify([qty, s]));
    }
  }
});

test('fitPieces keeps what fits, otherwise splits equally', () => {
  assert.deepEqual(fitPieces({ a: 1.5, b: 0.5 }, 2), { a: 1.5, b: 0.5 });
  assert.deepEqual(fitPieces({ a: 2, b: 1 }, 3), { a: 2, b: 1 });
  assert.deepEqual(fitPieces({ a: 2, b: 1 }, 2), { a: 1, b: 1 });
});
