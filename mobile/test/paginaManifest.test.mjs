import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginaManifest } from '../src/paginaManifest.ts';
import { createRequire } from 'node:module';
const ScannerLotto = createRequire(import.meta.url)('../../src/shared/scannerLotto.ts');

const pg = { file: 'p0001.jpg', sha256: 'a'.repeat(64), byte: 10, modalita: 'documento' };
const lotto = pagina => ({
  formato: ScannerLotto.FORMATO, versione: ScannerLotto.VERSIONE, id: ScannerLotto.nuovoId(new Date(), 'abcd'),
  creatoIl: '2026-12-04T10:00:00+01:00', destinazione: { tipo: 'nessuna' }, pagine: [pagina]
});
const valido = pagina => ScannerLotto.valida(lotto(pagina));

test('filtro e testo aggiornato passano nel manifest', () => {
  const p = paginaManifest(pg, ScannerLotto.LIMITI.testo, 'bn', { sha: pg.sha256, testo: 'Ciao' });
  assert.equal(p.filtro, 'bn');
  assert.equal(p.testo, 'Ciao');
  assert.equal(valido(p).ok, true);
});

test('testo di un altro sha è scaduto e non parte', () => {
  const p = paginaManifest(pg, ScannerLotto.LIMITI.testo, undefined, { sha: 'b'.repeat(64), testo: 'Vecchio' });
  assert.equal(p.testo, undefined);
  assert.equal(p.filtro, undefined);
  assert.equal(valido(p).ok, true);
});

test('testo corretto parte anche con sha diverso', () => {
  const p = paginaManifest(pg, ScannerLotto.LIMITI.testo, undefined, { sha: 'b'.repeat(64), testo: 'Corretto', corretto: true });
  assert.equal(p.testo, 'Corretto');
});

test('testo vuoto non parte', () => {
  assert.equal(paginaManifest(pg, ScannerLotto.LIMITI.testo, undefined, { sha: pg.sha256, testo: '  \n' }).testo, undefined);
});

test('testo troppo lungo viene tagliato e resta valido', () => {
  const p = paginaManifest(pg, ScannerLotto.LIMITI.testo, 'grigi', { sha: pg.sha256, testo: 'x'.repeat(ScannerLotto.LIMITI.testo + 500) });
  assert.equal(p.testo.length, ScannerLotto.LIMITI.testo);
  assert.equal(valido(p).ok, true);
});
