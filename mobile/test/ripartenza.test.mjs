import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveRipartire } from '../src/ripartenza.ts';

const base = { eraInLinea: false, inLinea: true, suWifi: true, pagine: 2, inCorso: false, via: 'drive', driveOk: true, abbinato: false };

test('il ritorno della rete su Wi-Fi fa ripartire', () => {
  assert.equal(deveRipartire(base), true);
  assert.equal(deveRipartire({ ...base, via: 'wifi', abbinato: true, driveOk: false }), true);
});

test('casi in cui non riparte', () => {
  assert.equal(deveRipartire({ ...base, suWifi: false }), false);
  assert.equal(deveRipartire({ ...base, eraInLinea: true }), false);
  assert.equal(deveRipartire({ ...base, inLinea: false }), false);
  assert.equal(deveRipartire({ ...base, pagine: 0 }), false);
  assert.equal(deveRipartire({ ...base, inCorso: true }), false);
  assert.equal(deveRipartire({ ...base, via: 'wifi', abbinato: false }), false);
  assert.equal(deveRipartire({ ...base, driveOk: false }), false);
});
