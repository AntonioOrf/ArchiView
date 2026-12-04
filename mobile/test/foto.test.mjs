import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dalRitaglio, rettangoloZoom, scartoEtichetta, scartoMassimo, tieniZoom } from '../src/scanner/foto.ts';

const q = [0.2, 0.3, 0.8, 0.3, 0.8, 0.7, 0.2, 0.7];

test('rettangoloZoom: margine del 15% e limite a [0,1]', () => {
  const b = rettangoloZoom(q, 1000, 2000);
  assert.deepEqual(b.map(v => Math.round(v * 1000) / 1000), [0.11, 0.24, 0.89, 0.76]);
  assert.deepEqual(rettangoloZoom([0, 0, 1, 0, 1, 1, 0, 1], 1000, 2000), [0, 0, 1, 1]);
});

test('rettangoloZoom: ritaglio sotto 32 px scartato', () => {
  assert.equal(rettangoloZoom([0.5, 0.5, 0.51, 0.5, 0.51, 0.51, 0.5, 0.51], 1000, 1000), null);
});

test('dalRitaglio: riporta nella foto intera', () => {
  const b = [0.1, 0.2, 0.7, 0.8];
  assert.deepEqual(dalRitaglio([0, 0, 1, 0, 1, 1, 0, 1], b).map(v => Math.round(v * 100) / 100), [0.1, 0.2, 0.7, 0.2, 0.7, 0.8, 0.1, 0.8]);
});

test('scartoMassimo: in pixel, non normalizzato', () => {
  const a = q.slice();
  a[1] += 0.01;
  const s = scartoMassimo(a, q, 3000, 4000);
  assert.ok(Math.abs(s - 40 / 5000) < 1e-9);
});

test('scartoEtichetta: indipendente da inizio e verso dell\'etichetta', () => {
  const rot = [...q.slice(4), ...q.slice(0, 4)];
  const inv = [q[6], q[7], q[4], q[5], q[2], q[3], q[0], q[1]];
  assert.equal(scartoEtichetta(q, rot, 1000, 1000), 0);
  assert.equal(scartoEtichetta(q, inv, 1000, 1000), 0);
  const a = q.slice();
  a[0] += 0.01;
  assert.ok(Math.abs(scartoEtichetta(a, rot, 1000, 1000) - 10 / Math.hypot(1000, 1000)) < 1e-9);
});

test('tieniZoom: tiene lo zoom solo se convesso ed entro il 5%', () => {
  const vicino = q.map((v, i) => v + (i === 0 ? 0.01 : 0));
  assert.deepEqual(tieniZoom(q, vicino, 1000, 1000), vicino);
  const lontano = q.map((v, i) => v + (i === 0 ? 0.1 : 0));
  assert.deepEqual(tieniZoom(q, lontano, 1000, 1000), q);
  const concavo = [0.2, 0.3, 0.8, 0.3, 0.3, 0.5, 0.2, 0.7];
  assert.deepEqual(tieniZoom(q, concavo, 1000, 1000), q);
});
