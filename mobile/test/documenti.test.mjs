import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { disco, fingi, NATIVI, scritti, svuotaDisco } from './fintoFs.mjs';

fingi(NATIVI);

const doc = await import('../src/documenti.ts');

const foto = n => {
  const uri = `file:///cache/${n}.jpg`;
  disco.set(uri, { testo: n, ora: 1 });
  return uri;
};
const nuovo = (...nomi) => doc.nuovoDocumento('x', '', nomi.map(foto));

beforeEach(svuotaDisco);

test('una pagina aggiunta dopo aver tolto l\'ultima non riusa il nome né l\'uri (MB5)', async () => {
  let d = await nuovo('a', 'b');
  const vecchia = doc.uriPagina(d, d.pagine[1]);
  d = doc.rimuoviPagina(d, d.pagine[1].file);
  d = await doc.aggiungiPagine(doc.elencaDocumenti()[0], [foto('c')]);
  assert.equal(d.pagine[1].file, 'p0003.jpg');
  assert.notEqual(doc.uriPagina(d, d.pagine[1]), vecchia);
});

test('neanche unendo un altro documento, né togliendone due di fila (MB5)', async () => {
  let d = await nuovo('a', 'b', 'c');
  d = doc.rimuoviPagina(d, 'p0003.jpg');
  d = doc.rimuoviPagina(d, 'p0002.jpg');
  const unito = await doc.unisciDocumenti(d, await nuovo('e'));
  assert.deepEqual(unito.pagine.map(p => p.file), ['p0001.jpg', 'p0004.jpg']);
});

test('dopo aver diviso il documento i numeri passati alla seconda parte non tornano (MB5)', async () => {
  const { prima } = await doc.dividiDocumento(await nuovo('a', 'b', 'c'), 1, 'y');
  const d = await doc.aggiungiPagine(prima, [foto('e')]);
  assert.equal(d.pagine[1].file, 'p0004.jpg');
});

test('i file di stato passano dal .tmp (MB7)', async () => {
  const d = await nuovo('a');
  doc.salvaCartelle(['Ricevute']);
  doc.eliminaDocumento(d);
  assert.ok(scritti.length >= 3);
  assert.deepEqual(scritti.filter(u => !u.endsWith('.tmp')), []);
});

test('cartelle ed eliminati si rileggono dal .tmp rimasto (MB7)', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  disco.set('file:///files/documenti/cartelle.json.tmp', { testo: '["Ricevute"]', ora: 1 });
  disco.set('file:///files/documenti/eliminati.json.tmp', { testo: JSON.stringify([id]), ora: 1 });
  assert.deepEqual(doc.leggiCartelle(), ['Ricevute']);
  assert.deepEqual(doc.eliminati(), [id]);
});
