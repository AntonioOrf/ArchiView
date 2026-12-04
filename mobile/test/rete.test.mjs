import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leggiUscita, media, ordina, versoBuffer } from '../src/scanner/rete.ts';

const base = [0.1, 0.2, 0.9, 0.1, 0.8, 0.9, 0.2, 0.8];

test('ordina: orario da alto-sx, qualunque sia l\'ingresso', () => {
  const rotato = [...base.slice(4), ...base.slice(0, 4)];
  const antiorario = [0.1, 0.2, 0.2, 0.8, 0.8, 0.9, 0.9, 0.1];
  assert.deepEqual(ordina(base), base);
  assert.deepEqual(ordina(rotato), base);
  assert.deepEqual(ordina(antiorario), base);
});

test('leggiUscita: sigmoide e ordine', () => {
  const r = leggiUscita(new Float32Array(base.slice(2).concat(base.slice(0, 2))), 0);
  assert.equal(r.p, 0.5);
  assert.deepEqual(r.angoli.map(v => Math.round(v * 10)), base.map(v => Math.round(v * 10)));
  assert.ok(leggiUscita(new Float32Array(base), 5).p > 0.99);
});

test('media: mediata sotto soglia, riparte sopra', () => {
  const nuovo = base.map(v => v + 0.02);
  assert.deepEqual(media(null, nuovo), nuovo);
  assert.ok(Math.abs(media(base, nuovo)[0] - (base[0] + 0.01)) < 1e-9);
  const tremolio = base.map(v => v + 0.004);
  assert.ok(Math.abs(media(base, tremolio)[0] - (base[0] + 0.0006)) < 1e-9);
  const lontano = base.map(v => v + 0.3);
  assert.deepEqual(media(base, lontano), lontano);
});

test('versoBuffer: inversa della rotazione del resizer', () => {
  assert.deepEqual(versoBuffer(0.2, 0.3, 'up'), { x: 0.2, y: 0.3 });
  assert.deepEqual(versoBuffer(0.2, 0.3, 'right'), { x: 0.3, y: 0.8 });
  assert.deepEqual(versoBuffer(0.2, 0.3, 'left'), { x: 0.7, y: 0.2 });
  assert.deepEqual(versoBuffer(0.2, 0.3, 'down'), { x: 0.8, y: 0.7 });
});
