import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { disco, fingi, NATIVI, svuotaDisco } from './fintoFs.mjs';

let n = 0;
globalThis.casuali = () => new Uint8Array([++n, 0, 0, 0]);
fingi({
  ...NATIVI,
  'expo-crypto': 'export const randomUUID = () => globalThis.crypto.randomUUID(); export const getRandomBytes = () => globalThis.casuali();',
  'expo-image-manipulator': 'export const ImageManipulator = {};',
  '../modules/nativo': 'export default { impronta: async () => { if (globalThis.guasto) throw new Error("disco pieno"); return { sha256: "a".repeat(64), byte: 3 }; } };',
  './immagini': 'export const dividiImmagine = 0, filtrata = 0, raddrizzata = 0, ruotata = 0, sfocata = 0;'
});

const { raccoltaDocumento, raccoltaLotto } = await import('../src/fotoLibera.ts');
const lotti = await import('../src/lotti.ts');
const doc = await import('../src/documenti.ts');

const foto = nome => {
  const uri = `file:///cache/${nome}.jpg`;
  disco.set(uri, { testo: nome, ora: 1 });
  return uri;
};
const perLotto = () => raccoltaLotto(() => lotti.nuovoLotto({ tipo: 'nessuna' }, { archivio: 'Fondo', titolo: 'Mappe' }));
const nomi = x => x.pagine.map(p => p.file);

beforeEach(() => { svuotaDisco(); globalThis.guasto = false; });

test('4.8: le foto sono in un lotto dal primo scatto e sopravvivono alla chiusura dell\'app', async () => {
  const r = perLotto();
  assert.equal(lotti.elencaLotti().length, 0, 'nessun lotto senza foto');
  await r.aggiungi(foto('a'));
  await r.aggiungi(foto('b'));
  const [aperto] = lotti.elencaLotti();
  assert.deepEqual([aperto.stato, aperto.titolo, nomi(aperto)], ['aperto', 'Mappe', ['p0001.jpg', 'p0002.jpg']]);
  lotti.chiudiAperti();
  const [dopo] = lotti.elencaLotti();
  assert.deepEqual([dopo.stato, dopo.archivio, dopo.pagine.map(p => p.modalita)], ['in_coda', 'Fondo', ['grezza', 'grezza']]);
  assert.equal(disco.has('file:///cache/a.jpg'), false);
});

test('4.8: conserva dà un solo lotto in coda, senza pagine doppie', async () => {
  const r = perLotto();
  await Promise.all([r.aggiungi(foto('a')), r.aggiungi(foto('b'))]);
  const b = await r.fine(true);
  assert.deepEqual([b.stato, nomi(b)], ['in_coda', ['p0001.jpg', 'p0002.jpg']]);
  assert.deepEqual(lotti.elencaLotti(), [b]);
});

test('4.8: scarta elimina tutto, anche la foto che si sta ancora salvando; dopo non se ne aggiungono', async () => {
  const r = perLotto();
  await r.aggiungi(foto('a'));
  const inCorso = r.aggiungi(foto('b'));
  assert.equal(await r.fine(false), null);
  await inCorso;
  assert.deepEqual(lotti.leggiLotti(), { lotti: [], rotti: [] });
  await assert.rejects(r.aggiungi(foto('c')), /raccolta_chiusa/);
  assert.deepEqual(lotti.leggiLotti(), { lotti: [], rotti: [] });
  assert.equal(await perLotto().fine(true), null);
});

test('4.8: se il primo salvataggio non riesce non resta un lotto vuoto e si può riscattare', async () => {
  const r = perLotto();
  globalThis.guasto = true;
  await assert.rejects(r.aggiungi(foto('a')), /disco pieno/);
  assert.deepEqual(lotti.leggiLotti(), { lotti: [], rotti: [] });
  globalThis.guasto = false;
  await r.aggiungi(foto('b'));
  assert.equal(lotti.elencaLotti()[0].pagine.length, 1);
});

test('4.8: documento nuovo dal primo scatto, scarta lo elimina', async () => {
  const r = raccoltaDocumento(undefined, () => 'Ricevute', 'Casa');
  await r.aggiungi(foto('a'));
  await r.aggiungi(foto('b'));
  const [d] = doc.elencaDocumenti();
  assert.deepEqual([d.nome, d.cartella, nomi(d)], ['Ricevute', 'Casa', ['p0001.jpg', 'p0002.jpg']]);
  await r.fine(false);
  assert.deepEqual(doc.elencaDocumenti(), []);
});

test('4.8: foto aggiunte a un documento: conserva le tiene, scarta toglie solo quelle', async () => {
  const d = await doc.nuovoDocumento('x', '', [foto('a')]);
  const scartata = raccoltaDocumento(d, () => '', '');
  await scartata.aggiungi(foto('b'));
  assert.equal(doc.elencaDocumenti()[0].pagine.length, 2);
  await scartata.fine(false);
  assert.deepEqual(nomi(doc.elencaDocumenti()[0]), ['p0001.jpg']);
  const tenuta = raccoltaDocumento(doc.elencaDocumenti()[0], () => '', '');
  await tenuta.aggiungi(foto('c'));
  assert.deepEqual(await tenuta.fine(true), doc.elencaDocumenti()[0]);
  assert.equal(doc.elencaDocumenti()[0].pagine.length, 2);
});

test('4.8: un documento nuovo che non si riesce a salvare non resta vuoto in elenco', async () => {
  const r = raccoltaDocumento(undefined, () => 'x', '');
  await assert.rejects(r.aggiungi('file:///cache/assente.jpg'));
  assert.deepEqual(doc.elencaDocumenti(), []);
});
