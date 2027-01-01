import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';

const disco = new Map();
const cartelle = new Set();
const guasti = new Set();

const fsFinto = `
const { disco, cartelle, guasti } = globalThis.fsFinto;
const unisci = p => p.map(x => typeof x === 'string' ? x : x.uri).join('/');
export class File {
  constructor(...p) { this.uri = unisci(p); }
  get name() { return this.uri.slice(this.uri.lastIndexOf('/') + 1); }
  get parentDirectory() { return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/'))); }
  get exists() { return disco.has(this.uri); }
  textSync() { return disco.get(this.uri); }
  writeSync(t) { if (guasti.has('scrivi:' + this.name)) throw new Error('disco pieno'); disco.set(this.uri, t); }
  moveSync(dest) { disco.set(dest.uri, disco.get(this.uri)); disco.delete(this.uri); }
  delete() { if (guasti.has('elimina:' + this.name)) throw new Error('occupato'); disco.delete(this.uri); }
}
export class Directory {
  constructor(...p) { this.uri = unisci(p); }
  get name() { return this.uri.slice(this.uri.lastIndexOf('/') + 1); }
  get exists() { return cartelle.has(this.uri); }
  create() { cartelle.add(this.uri); }
  list() {
    const dentro = k => k.startsWith(this.uri + '/') && !k.slice(this.uri.length + 1).includes('/');
    return [...[...disco.keys()].filter(dentro).map(k => new File(k)), ...[...cartelle].filter(dentro).map(k => new Directory(k))];
  }
  rename(nome) {
    const da = this.uri;
    const a = da.slice(0, da.lastIndexOf('/') + 1) + nome;
    for (const [k, v] of [...disco]) if (k.startsWith(da + '/')) { disco.delete(k); disco.set(a + k.slice(da.length), v); }
    cartelle.delete(da); cartelle.add(a); this.uri = a;
  }
  delete() { for (const k of [...disco.keys()]) if (k.startsWith(this.uri + '/')) disco.delete(k); cartelle.delete(this.uri); }
}
export const Paths = { document: new Directory('doc'), cache: new Directory('cache') };
`;

globalThis.fsFinto = { disco, cartelle, guasti };
globalThis.ScannerLotto = createRequire(import.meta.url)('../../src/shared/scannerLotto.ts');
let n = 0;
globalThis.casuali = () => new Uint8Array([++n, 0, 0, 0]);

const finti = {
  './contratto': 'export const ScannerLotto = globalThis.ScannerLotto;',
  'expo-file-system': fsFinto,
  'expo-crypto': `import { createHash } from 'node:crypto';
    export const getRandomBytes = () => globalThis.casuali();
    export const CryptoDigestAlgorithm = { SHA256: 'sha256' };
    export const digestStringAsync = async (a, s) => createHash(a).update(s).digest('hex');`,
  'expo-network': 'export const NetworkStateType = {};',
  'expo-image-manipulator': 'export const ImageManipulator = {};',
  '@infinitered/react-native-mlkit-text-recognition': 'export const recognizeText = async () => ({});',
  '../modules/nativo': 'export default {};',
  './immagini': 'export const dividiImmagine = 0, filtrata = 0, raddrizzata = 0, ruotata = 0, sfocata = 0;',
  './drive': 'export const creaDatabase = 0, elencaArchivi = 0, inviaLotto = 0, scaricaConfig = 0; export const lottiSuDrive = async () => globalThis.suDrive;',
  './statisticheInvio': 'export const accoda = () => {};',
  './statistiche': 'export const recordDelLotto = () => ({});',
};

registerHooks({
  resolve(spec, ctx, next) {
    if (spec in finti) return { url: 'data:text/javascript,' + encodeURIComponent(finti[spec]), shortCircuit: true };
    return next(spec, ctx);
  }
});

const coda = await import('../src/coda.ts');
const lotti = await import('../src/lotti.ts');
const { daControllare } = await import('../src/invii.ts');

beforeEach(() => { disco.clear(); cartelle.clear(); guasti.clear(); });

const pagina = { file: 'p0001.jpg', byte: 3, sha256: 'a'.repeat(64), modalita: 'documento' };

function inCoda(nota) {
  const b = lotti.nuovoLotto({ tipo: 'nessuna' });
  disco.set(`doc/lotti/${b.id}/p0001.jpg`, 'img');
  return lotti.salvaBozza({ ...b, stato: 'in_coda', pagine: [pagina], ...(nota ? { nota } : {}) });
}

const consegne = () => JSON.parse(disco.get('doc/consegne.json') ?? '{}');

async function giro(esito) {
  const inviati = [];
  const eventi = [];
  const sulTelefono = [];
  await coda.svuotaCoda('tel', e => eventi.push(e), async (lotto, fileDi, avanzamento) => {
    inviati.push(lotto);
    sulTelefono.push({ foto: disco.get(fileDi('p0001.jpg').uri), ...lotti.leggiLotti() });
    avanzamento({ fatte: 1, totali: 1 });
    if (esito) throw new Error(esito);
  });
  return { inviati, eventi, sulTelefono };
}

test('M2: una modifica già cominciata finisce prima che il lotto parta', async () => {
  const b = inCoda();
  let finisci;
  const modifica = coda.primaDellInvio(new Promise(r => { finisci = r; }).then(() => { lotti.salvaBozza({ ...b, nota: 'ritagliata' }); }));
  const partito = giro();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(coda.lottoInInvio(), null);
  finisci();
  await modifica;
  const { inviati } = await partito;
  assert.deepEqual(inviati.map(l => l.nota), ['ritagliata']);
});

test('4.2: senza rete o con abbinamento perso il giro si ferma, con un errore di Drive prosegue', async () => {
  inCoda();
  inCoda();
  const tentati = async esito => (await giro(esito)).inviati.length;
  for (const m of ['timeout_rete', 'Unable to resolve host "www.googleapis.com"', 'java.net.SocketTimeoutException: timed out', 'wifi_rete: Connection refused', 'wifi_401: p0001.jpg']) assert.equal(await tentati(m), 1, m);
  for (const m of ['drive_400: {"message":"Failed to fetch the network resource"}', 'wifi_422: altro']) assert.equal(await tentati(m), 2, m);
});

test('SC2: lotto consegnato e non confermato, non toccato: stesso id', async () => {
  const b = inCoda();
  await giro('timeout_rete');
  assert.match(consegne()[b.id], /^[0-9a-f]{64}$/);
  const { inviati, eventi } = await giro();
  assert.equal(inviati[0].id, b.id);
  assert.ok(!eventi.some(e => e.tipo === 'rinominato'));
  assert.deepEqual(consegne(), {});
});

test('SC2: lotto modificato dopo la consegna: id nuovo, foto e bozza seguono', async () => {
  const b = inCoda();
  await giro('timeout_rete');
  lotti.salvaBozza({ ...b, nota: 'corretta' });
  const { inviati, eventi, sulTelefono } = await giro();
  const id = inviati[0].id;
  assert.notEqual(id, b.id);
  assert.equal(inviati.length, 1);
  assert.equal(inviati[0].nota, 'corretta');
  assert.deepEqual(eventi[0], { tipo: 'rinominato', da: b.id, a: id });
  assert.equal(eventi.at(-1).id, id);
  assert.equal(sulTelefono[0].foto, 'img');
  assert.deepEqual(sulTelefono[0].rotti, []);
  assert.deepEqual(sulTelefono[0].lotti.map(l => l.id), [id]);
  assert.deepEqual(consegne(), {});
});

test('SC2: l\'impronta non si scrive prima dell\'ultima pagina, e se non si scrive l\'invio va avanti', async () => {
  inCoda();
  await coda.svuotaCoda('tel', () => {}, async (_l, _f, avanzamento) => { avanzamento({ fatte: 1, totali: 2 }); throw new Error('network'); });
  assert.deepEqual(consegne(), {});
  guasti.add('scrivi:consegne.json.tmp');
  const { eventi } = await giro();
  assert.equal(eventi.at(-1).tipo, 'inviato');
});

test('SC2: le voci di lotti spariti si tolgono', async () => {
  disco.set('doc/consegne.json', JSON.stringify({ sparito: 'x' }));
  await giro();
  assert.deepEqual(consegne(), {});
});

test('rinominaLotto: se la bozza non si riscrive, la cartella torna com\'era', () => {
  const b = inCoda();
  guasti.add('scrivi:bozza.json.tmp');
  assert.throws(() => lotti.rinominaLotto(b), /disco pieno/);
  guasti.clear();
  assert.deepEqual(lotti.elencaLotti().map(l => l.id), [b.id]);
  assert.equal(disco.get(`doc/lotti/${b.id}/p0001.jpg`), 'img');
});

const inViaggio = minutiFa => disco.set('doc/invii.json', JSON.stringify({ lotti: [{ id: 'L1', account: 'a', destinazione: { tipo: 'nessuna' }, pagine: 1, partitoIl: new Date(Date.now() - minutiFa * 60_000).toISOString() }], archivi: [] }));

test('M7: cartella dei lotti introvabile: nulla risulta arrivato', async () => {
  inViaggio(5);
  globalThis.suDrive = null;
  assert.equal((await coda.controllaArrivi('a')).lotti[0].arrivatoIl, undefined);
  globalThis.suDrive = new Set();
  assert.ok((await coda.controllaArrivi('a')).lotti[0].arrivatoIl);
});

test('4.4: un lotto appena partito e non ancora in elenco resta da controllare, e al giro dopo arriva', async () => {
  globalThis.suDrive = new Set();
  inViaggio(0);
  const subito = await coda.controllaArrivi('a');
  assert.equal(subito.lotti[0].arrivatoIl, undefined);
  assert.equal(daControllare(subito, 'a'), true);
  assert.equal(daControllare(coda.leggiInvii(), 'a'), true);
  inViaggio(3);
  assert.equal(daControllare(await coda.controllaArrivi('a'), 'a'), false);
});

test('S4m: all\'uscita si cancella la cache dell\'account, non il resto', () => {
  const via = ['schede-Vat.json', 'schede.json', 'schede-Vat.json.tmp', 'archivi.json', 'archivi-creati.json', 'schede-nuove.json', 'schede-nuove.json.tmp', 'invii.json', 'invii.json.tmp'];
  const restano = ['impostazioni.json', 'benvenuto.json', 'consegne.json', 'lotti/x/bozza.json', 'documenti.json'];
  for (const f of [...via, ...restano]) disco.set(`doc/${f}`, '{}');
  guasti.add('elimina:archivi.json');
  coda.svuotaCacheAccount();
  assert.deepEqual([...disco.keys()].sort(), ['doc/archivi.json', ...restano.map(f => `doc/${f}`)].sort());
});

test('S4m: soloSulTelefono', () => {
  assert.equal(coda.soloSulTelefono(), false);
  coda.salvaSchedeNuove([{ archivio: 'V', id: '1', segnatura: 's', partita: true }]);
  assert.equal(coda.soloSulTelefono(), false);
  coda.salvaSchedeNuove([{ archivio: 'V', id: '1', segnatura: 's' }]);
  assert.equal(coda.soloSulTelefono(), true);
  coda.salvaSchedeNuove([]);
  coda.segnaArchivioCreato('Vat');
  assert.equal(coda.soloSulTelefono(), true);
});
