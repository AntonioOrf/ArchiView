import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveRiaccedere, deveRipartire } from '../src/ripartenza.ts';

test('4.5: l\'accesso silenzioso si ritenta solo quando la rete torna, senza utente e senza un\'uscita voluta', () => {
  const senza = { eraInLinea: false, inLinea: true, conUtente: false, uscito: false };
  assert.equal(deveRiaccedere(senza), true);
  for (const x of [{ uscito: true }, { conUtente: true }, { eraInLinea: true }, { inLinea: false }]) assert.equal(deveRiaccedere({ ...senza, ...x }), false, JSON.stringify(x));
});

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
