import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conAiuto, nuovoIdAnonimo } from '../src/aiutoScanner.ts';

const base = { dopoInvio: { modo: 'subito', giorni: 7 } };

test('codice anonimo: tre gruppi esadecimali', () => {
  for (let i = 0; i < 50; i++) assert.match(nuovoIdAnonimo(), /^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/);
});

test('aiuto allo scanner: il codice nasce alla prima accensione e resta', () => {
  const acceso = conAiuto(base, true);
  assert.equal(acceso.aiutaScanner, true);
  assert.match(acceso.idAnonimo, /^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/);
  const spento = conAiuto(acceso, false);
  assert.equal(spento.aiutaScanner, false);
  assert.equal(spento.idAnonimo, acceso.idAnonimo);
  assert.equal(conAiuto(spento, true).idAnonimo, acceso.idAnonimo);
});

test('aiuto allo scanner: spegnere senza aver mai acceso non crea il codice', () => {
  assert.equal(conAiuto(base, false).idAnonimo, undefined);
});
