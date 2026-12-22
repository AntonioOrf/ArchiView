import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { disco, fingi, NATIVI, svuotaDisco } from './fintoFs.mjs';

const drive = globalThis.fintoDrive = { specchiati: [], tolti: [], copie: [], scaricati: [] };

fingi({
  ...NATIVI,
  './drive': [
    'const d = globalThis.fintoDrive;',
    'export const specchia = async nome => { d.specchiati.push(nome); };',
    'export const eliminaCopia = async id => { d.tolti.push(id); };',
    'export const elencaCopie = async () => d.copie;',
    'export const scaricaIn = async id => { d.scaricati.push(id); };'
  ].join('\n')
});

const doc = await import('../src/documenti.ts');
const { copiaDocumenti, ripristinaDocumenti, statoCopia } = await import('../src/copiaDocumenti.ts');

const nuovo = () => {
  disco.set('file:///cache/a.jpg', { testo: 'a', ora: 1 });
  return doc.nuovoDocumento('x', '', ['file:///cache/a.jpg']);
};

beforeEach(() => {
  svuotaDisco();
  drive.specchiati = [];
  drive.tolti = [];
  drive.copie = [];
  drive.scaricati = [];
});

test('cambiando account si ricopia tutto e «ultima» non passa all\'altro (M3)', async () => {
  const d = await nuovo();
  assert.equal(await copiaDocumenti('uno@x'), 1);
  assert.equal(await copiaDocumenti('uno@x'), 0);
  assert.ok(statoCopia('uno@x').ultima);
  assert.equal(statoCopia('due@x').ultima, undefined);
  drive.specchiati = [];
  assert.equal(await copiaDocumenti('due@x'), 1);
  assert.deepEqual(drive.specchiati, [d.id]);
  assert.equal(statoCopia().account, 'due@x');
});

test('uno stato senza account riparte da vuoto (M3)', async () => {
  await nuovo();
  await copiaDocumenti('uno@x');
  const f = 'file:///files/documenti/copia.json';
  const { account: _a, ...vecchio } = JSON.parse(disco.get(f).testo);
  disco.set(f, { testo: JSON.stringify(vecchio), ora: 1 });
  assert.equal(await copiaDocumenti('uno@x'), 1);
});

test('l\'eliminazione si toglie una volta per account (M3)', async () => {
  const d = await nuovo();
  await copiaDocumenti('uno@x');
  doc.eliminaDocumento(d);
  await copiaDocumenti('uno@x');
  await copiaDocumenti('uno@x');
  assert.deepEqual(drive.tolti, [d.id]);
  await copiaDocumenti('due@x');
  assert.deepEqual(drive.tolti, [d.id, d.id]);
});

test('«Ripristina» non riporta in vita un documento eliminato qui (M4)', async () => {
  const d = await nuovo();
  drive.copie = [{ nome: d.id, file: [{ id: 'j', nome: 'documento.json' }] }];
  doc.eliminaDocumento(d);
  assert.equal(await ripristinaDocumenti(), 0);
  await copiaDocumenti('uno@x');
  assert.equal(await ripristinaDocumenti(), 0);
  assert.deepEqual(drive.scaricati, []);
});

test('senza cartelle.json la radice remota non si tocca (M5)', async () => {
  await copiaDocumenti('uno@x');
  assert.deepEqual(drive.specchiati, []);
  doc.salvaCartelle(['Ricevute']);
  await copiaDocumenti('uno@x');
  assert.deepEqual(drive.specchiati, ['']);
});
