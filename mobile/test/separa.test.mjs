import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginePerSeparare, titoloSeguito } from '../src/separa.ts';

const v = (...stati) => stati.map((stato, n) => ({ n, stato }));

test('separa: dalla pagina scelta in poi, solo quelle sul telefono', () => {
  const r = paginePerSeparare(v(undefined, undefined, undefined, 'inviata'), 1);
  assert.deepEqual(r.map(x => x.n), [1, 2]);
});

test('separa: spento su prima pagina, inviata, o con lotto in invio dopo', () => {
  assert.equal(paginePerSeparare(v(undefined, undefined), 0), null);
  assert.equal(paginePerSeparare(v(undefined, 'inviata'), 1), null);
  assert.equal(paginePerSeparare(v(undefined, undefined, 'invio'), 1), null);
  assert.equal(paginePerSeparare(v(undefined), 5), null);
});

test('separa: la prima pagina sul telefono conta anche dopo pagine in invio', () => {
  assert.equal(paginePerSeparare(v('invio', undefined), 1), null);
});

test('titoloSeguito: numera, e con titolo vuoto resta vuoto', () => {
  assert.equal(titoloSeguito('Reg. 5'), 'Reg. 5 (2)');
  assert.equal(titoloSeguito('Reg. 5 (2)'), 'Reg. 5 (3)');
  assert.equal(titoloSeguito('  '), undefined);
  assert.equal(titoloSeguito(undefined), undefined);
});
