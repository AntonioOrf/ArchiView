import { test } from 'node:test';
import assert from 'node:assert/strict';
import { etichetta, recordDelLotto } from '../src/statistiche.ts';
import { disco, fingi } from './fintoFs.mjs';

fingi({
  'react-native': 'export const Platform = { Version: 34, constants: { Brand: "B", Model: "M" } };',
  './aggiornaApp': 'export const versioneApp = () => "1.0";'
});

test('il payload non porta la versione di Android (MB6)', async () => {
  const corpi = [];
  globalThis.fetch = async (_url, o) => { corpi.push(JSON.parse(o.body)); return new Response('{}'); };
  process.env.EXPO_PUBLIC_HUB_URL = 'https://hub.invalid';
  disco.set('file:///files/statistiche.json', { testo: '[{"luce":0.5}]', ora: 1 });
  const { inviaStatistiche } = await import('../src/statisticheInvio.ts');
  await inviaStatistiche({ aiutaScanner: true, idAnonimo: 'id' });
  assert.deepEqual(Object.keys(corpi[0]).sort(), ['app', 'id', 'pagine', 'telefono']);
});

const RETTANGOLO = [0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9];
const CHIAVI = ['auto', 'autoMs', 'corretti', 'doppia', 'luce', 'margine', 'previsti', 'proporzioni', 'rifatta', 'sfocata'];

const stat = (extra = {}) => ({ previsti: RETTANGOLO, luce: 0.5, l: 3000, a: 4000, auto: true, ms: 1234, ...extra });
const lotto = (stats, extra = {}) => ({
  id: 'x', creatoIl: '', stato: 'in_coda', destinazione: { tipo: 'nessuna' },
  pagine: Object.keys(stats).map(file => ({ file })),
  stat: stats,
  ...extra
});

test('recordDelLotto: esclude pagine senza stat o con luce nulla', () => {
  const b = lotto({ 'p0001.jpg': stat(), 'p0003.jpg': stat({ luce: null }) });
  b.pagine.push({ file: 'p0002.jpg' });
  const r = recordDelLotto(b);
  assert.equal(r.length, 1);
});

test('recordDelLotto: corretti da angoli, poi previsti, poi interi', () => {
  const Q = [0.2, 0.2, 0.8, 0.2, 0.8, 0.8, 0.2, 0.8];
  const b = lotto({ 'p0001.jpg': stat(), 'p0002.jpg': stat(), 'p0003.jpg': stat({ previsti: null }) }, { angoli: { 'p0001.jpg': Q } });
  const [a, p, i] = recordDelLotto(b);
  assert.deepEqual(a.corretti, Q);
  assert.deepEqual(a.previsti, RETTANGOLO);
  assert.deepEqual(p.corretti, RETTANGOLO);
  assert.deepEqual(i.corretti, [0, 0, 1, 0, 1, 1, 0, 1]);
  assert.equal(i.previsti, null);
  assert.equal(i.margine, 0);
});

test('recordDelLotto: proporzioni, margine e campi riportati', () => {
  const b = lotto({ 'p0001.jpg': stat({ rifatta: true, auto: false, ms: 99 }) }, { sfocate: ['p0001.jpg'] });
  b.pagine[0].doppia = { lato: 'sx' };
  const [r] = recordDelLotto(b);
  assert.ok(Math.abs(r.proporzioni - (0.8 * 4000) / (0.8 * 3000)) < 1e-3);
  assert.equal(r.margine, 0.1);
  assert.equal(r.sfocata, true);
  assert.equal(r.doppia, true);
  assert.equal(r.rifatta, true);
  assert.equal(r.auto, false);
  assert.equal(r.autoMs, 99);
});

test('recordDelLotto: valori dentro i limiti e chiavi esatte del formato Hub', () => {
  const b = lotto({ 'p0001.jpg': stat({ l: 0, a: 0, previsti: [-1, 2, 3, 0, 1, 1, 0, 1], ms: 9e9, auto: null }) });
  const [r] = recordDelLotto(b);
  assert.deepEqual(Object.keys(r).sort(), CHIAVI);
  assert.ok(r.corretti.length === 8 && r.corretti.every(n => n >= 0 && n <= 1));
  assert.ok(r.previsti.every(n => n >= 0 && n <= 1));
  assert.ok(r.proporzioni > 0 && r.proporzioni <= 10);
  assert.ok(r.luce >= 0 && r.luce <= 1 && r.margine >= 0 && r.margine <= 1);
  assert.ok(Number.isInteger(r.autoMs) && r.autoMs >= 0 && r.autoMs <= 600000);
  assert.equal(r.auto, null);
});

test('etichetta: sostituisce i caratteri non ammessi e rispetta il formato', () => {
  assert.equal(etichetta('Xiaomi/Redmié Note'), 'Xiaomi_Redmi_ Note');
  assert.equal(etichetta(''), '?');
  const lunga = etichetta('a'.repeat(200));
  assert.equal(lunga.length, 64);
  for (const s of ['4.0.5', 'Google Pixel 8 (pro)', '<script>', 'x'.repeat(100), '\n\t']) assert.match(etichetta(s), /^[\w .,()+\-]{1,64}$/);
});
