import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITE_ETICHETTA, LIMITE_NOTA, normalizzaPagina } from '../src/elencoDocumenti.ts';

const base = { file: 'p0001.jpg', v: 2, filtro: 'bn' };

test('normalizzaPagina conserva etichetta, nota e lato valida', () => {
  const p = normalizzaPagina({ ...base, etichetta: '2r', nota: 'macchia', doppia: { lato: 'dx' } });
  assert.deepEqual(p, { ...base, etichetta: '2r', nota: 'macchia', doppia: { lato: 'dx' } });
});

test('normalizzaPagina scarta valori non stringa, vuoti o troppo lunghi', () => {
  const p = normalizzaPagina({ ...base, etichetta: 5, nota: 'x'.repeat(LIMITE_NOTA + 1), doppia: { lato: 'su' } });
  assert.deepEqual(p, base);
  assert.deepEqual(normalizzaPagina({ ...base, etichetta: '  ', nota: '' }), base);
  assert.deepEqual(normalizzaPagina({ ...base, etichetta: 'e'.repeat(LIMITE_ETICHETTA + 1), doppia: 'sx' }), base);
});

test('normalizzaPagina lascia intatti gli altri campi', () => {
  const ocr = { v: 2, testo: 'ciao' };
  assert.deepEqual(normalizzaPagina({ ...base, ocr }), { ...base, ocr });
  assert.equal(normalizzaPagina({ ...base, etichetta: 'e'.repeat(LIMITE_ETICHETTA) }).etichetta.length, LIMITE_ETICHETTA);
});
