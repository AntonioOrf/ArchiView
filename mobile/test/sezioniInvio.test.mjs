import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sezioniInvio } from '../src/sezioniInvio.ts';

const oggi = new Date(2026, 11, 4, 15, 0);
const r = (chiave, scelta, pagine, stato, extra = {}) => ({ chiave, scelta, pagine, stato, ...extra });
const A = { tipo: 'esistente', id: 'A', segnatura: 'A' };
const S = { tipo: 'smistare' };

test('sezioniInvio: telefono raggruppa per scheda e include il caricamento', () => {
  const s = sezioniInvio([r('1', A, 3, 'telefono'), r('2', A, 2, 'caricamento'), r('3', S, 4, 'telefono')], oggi);
  assert.equal(s.telefono.pagine, 9);
  assert.equal(s.telefono.righe.length, 2);
  assert.equal(s.telefono.righe[0].pagine, 5);
  assert.equal(s.viaggio.righe.length, 0);
});

test('sezioniInvio: in viaggio e sul PC, arrivati solo se di oggi', () => {
  const s = sezioniInvio([
    r('1', A, 3, 'drive', { partitoIl: '2026-12-04T08:00:00' }),
    r('2', A, 2, 'arrivato', { arrivatoIl: new Date(2026, 11, 4, 9, 0).toISOString() }),
    r('3', S, 7, 'arrivato', { arrivatoIl: new Date(2026, 11, 3, 9, 0).toISOString() })
  ], oggi);
  assert.equal(s.viaggio.pagine, 3);
  assert.equal(s.pc.pagine, 2);
  assert.equal(s.pc.righe.length, 1);
});

test('sezioniInvio: una riga parcheggiata sul PC resta separata e porta il nome dell\'archivio', () => {
  const quando = new Date(2026, 11, 4, 9, 0).toISOString();
  const s = sezioniInvio([
    r('1', A, 2, 'arrivato', { arrivatoIl: quando }),
    r('2', A, 3, 'arrivato', { arrivatoIl: quando, parcheggiato: 'Notai' })
  ], oggi);
  assert.equal(s.pc.righe.length, 2);
  assert.equal(s.pc.righe[1].parcheggiato, 'Notai');
  assert.equal(s.pc.righe[0].parcheggiato, undefined);
});
