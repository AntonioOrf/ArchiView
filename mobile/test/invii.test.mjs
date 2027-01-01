import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NESSUN_INVIO, arrivati, daControllare, recenti, registra } from '../src/invii.ts';

const ora = new Date('2026-10-28T10:00:00Z');
const lotto = (id, account = 'a@x', archivio = 'Fondo') => ({ id, archivio, account, destinazione: { tipo: 'nessuna' }, pagine: 3 });

test('registra: via Drive resta in attesa, via Wi-Fi è già arrivato e segna l\'archivio', () => {
  let s = registra(NESSUN_INVIO, lotto('L1'), ora, false);
  assert.equal(s.lotti[0].arrivatoIl, undefined);
  assert.deepEqual(s.archivi, []);
  s = registra(s, lotto('L2'), ora, true);
  assert.equal(s.lotti[1].arrivatoIl, ora.toISOString());
  assert.deepEqual(s.archivi, ['Fondo']);
  assert.equal(registra(s, lotto('L1'), ora, false).lotti.length, 2);
});

test('registra: un invio parcheggiato sul PC non segna l\'archivio come già noto', () => {
  const s = registra(NESSUN_INVIO, { ...lotto('L1'), parcheggiato: true }, ora, true);
  assert.equal(s.lotti[0].parcheggiato, true);
  assert.deepEqual(s.archivi, []);
  assert.deepEqual(arrivati(s, new Set(), 'a@x', ora).archivi, []);
});

test('4.4: partito da meno di due minuti non è arrivato, poi sì; un orologio spostato indietro non lo blocca', () => {
  const s = registra(NESSUN_INVIO, lotto('L1'), ora, false);
  const dopo = secondi => arrivati(s, new Set(), 'a@x', new Date(ora.getTime() + secondi * 1000)).lotti[0].arrivatoIl;
  assert.equal(dopo(0), undefined);
  assert.equal(dopo(119), undefined);
  assert.ok(dopo(120));
  assert.ok(dopo(-3600));
});

test('arrivati: sparito da Drive → arrivato; ancora su Drive → in attesa', () => {
  const partenza = new Date(ora.getTime() - 5 * 60_000);
  const s = registra(registra(NESSUN_INVIO, lotto('L1'), partenza, false), lotto('L2'), partenza, false);
  const dopo = arrivati(s, new Set(['L2']), 'a@x', ora);
  assert.equal(dopo.lotti.find(l => l.id === 'L1').arrivatoIl, ora.toISOString());
  assert.equal(dopo.lotti.find(l => l.id === 'L2').arrivatoIl, undefined);
  assert.deepEqual(dopo.archivi, ['Fondo']);
});

test('arrivati: i lotti di un altro account non si toccano', () => {
  const s = registra(NESSUN_INVIO, lotto('L1', 'b@x'), ora, false);
  const dopo = arrivati(s, new Set(), 'a@x', ora);
  assert.equal(dopo.lotti[0].arrivatoIl, undefined);
  assert.equal(daControllare(dopo, 'a@x'), false);
  assert.equal(daControllare(dopo, 'b@x'), true);
});

test('recenti: gli arrivati spariscono dopo un giorno, quelli in attesa restano', () => {
  const s = registra(registra(NESSUN_INVIO, lotto('L1'), ora, true), lotto('L2'), ora, false);
  const domani = new Date(ora.getTime() + 86_400_000);
  assert.deepEqual(recenti(s, domani).lotti.map(l => l.id), ['L2']);
  assert.equal(recenti(s, ora).lotti.length, 2);
});

test('giro d\'invio: avanzamento sulla coda intera, esito', async () => {
  const { inizioGiro, passoGiro, fatteGiro } = await import('../src/invii.ts');
  let g = inizioGiro([{ id: 'a', pagine: 3 }, { id: 'b', pagine: 2 }]);
  assert.equal(g.totali, 5);
  g = passoGiro(g, { tipo: 'lotto', id: 'a', avanzamento: { fatte: 2, totali: 3 } });
  assert.equal(fatteGiro(g), 2);
  g = passoGiro(g, { tipo: 'inviato', id: 'a' });
  assert.equal(fatteGiro(g), 3);
  g = passoGiro(g, { tipo: 'lotto', id: 'b', avanzamento: { fatte: 1, totali: 2 } });
  assert.equal(fatteGiro(g), 4);
  g = passoGiro(g, { tipo: 'errore', id: 'b', messaggio: 'rete' });
  assert.deepEqual([fatteGiro(g), g.inviati, g.inviate, g.errore], [5, 1, 3, 'rete']);
});

test('giro d\'invio: un lotto rinominato tiene le sue pagine', async () => {
  const { inizioGiro, passoGiro, fatteGiro } = await import('../src/invii.ts');
  let g = inizioGiro([{ id: 'a', pagine: 3 }]);
  g = passoGiro(g, { tipo: 'rinominato', da: 'a', a: 'z' });
  assert.deepEqual(g.pagine, { z: 3 });
  g = passoGiro(g, { tipo: 'inviato', id: 'z' });
  assert.deepEqual([fatteGiro(g), g.inviate], [3, 3]);
});
