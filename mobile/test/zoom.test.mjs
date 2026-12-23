import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limitaZoom, livelliZoom, livelloAttivo } from '../src/scanner/zoom.ts';

test('il pizzico resta fra 1 e il minore di maxZoom e 5', () => {
  assert.equal(limitaZoom(0.4, 8), 1);
  assert.equal(limitaZoom(2.5, 8), 2.5);
  assert.equal(limitaZoom(12, 8), 5);
  assert.equal(limitaZoom(12, 2.4), 2.4);
});

test('i livelli oltre maxZoom non si mostrano', () => {
  assert.deepEqual(livelliZoom(10), [1, 2, 3]);
  assert.deepEqual(livelliZoom(2.5), [1, 2]);
  assert.deepEqual(livelliZoom(1), [1]);
});

test('è attivo solo il livello che coincide', () => {
  assert.equal(livelloAttivo(1), 1);
  assert.equal(livelloAttivo(1.04), 1);
  assert.equal(livelloAttivo(1.06), 0);
  assert.equal(livelloAttivo(1.96), 2);
  assert.equal(livelloAttivo(2.5), 0);
});
