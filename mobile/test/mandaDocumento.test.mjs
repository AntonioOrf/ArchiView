import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginaDaMandare } from '../src/mandaDocumento.ts';

const parole = [{ t: 'ciao', x0: 0, y0: 0, x1: 1, y1: 1 }];

test('pagina semplice: solo l\'immagine', () => {
  assert.deepEqual(paginaDaMandare({ file: 'p0001.jpg', v: 0 }, 'u', 'b', null), { uri: 'u' });
});

test('filtro: porta anche la base non filtrata', () => {
  const r = paginaDaMandare({ file: 'p0001.jpg', v: 1, filtro: 'bn' }, 'u.f', 'b', null);
  assert.deepEqual(r, { uri: 'u.f', base: 'b', filtro: 'bn' });
});

test('OCR aggiornato: testo e parole', () => {
  const r = paginaDaMandare({ file: 'p0001.jpg', v: 2, ocr: { v: 2, testo: 'Ciao' } }, 'u', 'b', parole);
  assert.equal(r.testo, 'Ciao');
  assert.deepEqual(r.parole, parole);
  assert.equal(r.corretto, undefined);
});

test('OCR scaduto: niente testo né parole, a meno che corretto (solo testo)', () => {
  const scaduto = paginaDaMandare({ file: 'p0001.jpg', v: 3, ocr: { v: 2, testo: 'Vecchio' } }, 'u', 'b', parole);
  assert.equal(scaduto.testo, undefined);
  assert.equal(scaduto.parole, undefined);
  const corretto = paginaDaMandare({ file: 'p0001.jpg', v: 3, ocr: { v: 2, testo: 'Rivisto', corretto: true } }, 'u', 'b', parole);
  assert.equal(corretto.testo, 'Rivisto');
  assert.equal(corretto.corretto, true);
  assert.equal(corretto.parole, undefined);
});

test('carta, nota, doppia e testo vuoto', () => {
  const r = paginaDaMandare({ file: 'p0001.jpg', v: 0, etichetta: '2r', nota: 'n', doppia: { lato: 'sx' }, ocr: { v: 0, testo: ' ' } }, 'u', 'b', null);
  assert.deepEqual(r, { uri: 'u', etichetta: '2r', nota: 'n', doppia: { lato: 'sx' } });
});
