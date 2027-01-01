import { test } from 'node:test';
import assert from 'node:assert';
import { registerHooks } from 'node:module';

const finti = {
  'expo-file-system': 'export const File = class {}; export const UploadType = {};',
  './accesso': 'export const tokenDrive = async () => "t"; export const scartaToken = async () => {};',
  './contratto': 'export const ScannerLotto = { NOME_MANIFEST: "lotto.json", valida: l => ({ ok: true, lotto: l }) };',
};

registerHooks({
  resolve(spec, ctx, next) {
    if (spec in finti) return { url: 'data:text/javascript,' + encodeURIComponent(finti[spec]), shortCircuit: true };
    return next(spec, ctx);
  }
});

const { creaDatabase, lottiSuDrive, inviaLotto } = await import('../src/drive.ts');

const ricerche = [];
const trova = async (url) => {
  ricerche.push(new URL(url).searchParams);
  return new Response(JSON.stringify({ files: [{ id: 'trovata', name: 'x' }] }));
};
globalThis.fetch = trova;

const mai = () => new Promise(() => {});
const respira = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); };
const risposta = corpo => new Response(JSON.stringify(corpo));

async function scade(t, avvia, prima, dopo) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let errore = null;
  avvia().then(() => {}, e => { errore = e; });
  await respira();
  t.mock.timers.tick(prima);
  await respira();
  assert.equal(errore, null);
  t.mock.timers.tick(dopo);
  await respira();
  assert.equal(errore?.message, 'timeout_rete');
}

const SHA = 'ab'.repeat(32);
const lotto = { id: 'L1', pagine: [{ file: 'p0001.jpg', byte: 10, sha256: SHA }] };

function drive({ presenti = [], caricata = { size: '10', sha256Checksum: SHA } } = {}) {
  const fatte = { eliminati: [], pagine: 0, manifest: 0, fields: [] };
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url);
    if (o.method === 'DELETE') { fatte.eliminati.push(u.pathname.split('/').pop()); return new Response(null, { status: 204 }); }
    if (u.searchParams.get('uploadType') === 'multipart') { fatte.manifest++; return risposta({ id: 'm' }); }
    if (u.searchParams.get('uploadType') === 'resumable') {
      fatte.fields.push(u.searchParams.get('fields'));
      return new Response('', { headers: { location: 'https://caricamento' } });
    }
    const q = u.searchParams.get('q');
    if (!q.startsWith('name=')) { fatte.fields.push(u.searchParams.get('fields')); return risposta({ files: presenti }); }
    return risposta({ files: [{ id: 'c', name: 'x' }] });
  };
  const fileDi = () => ({ upload: async () => { fatte.pagine++; return { status: 200, body: JSON.stringify(caricata) }; } });
  return { fatte, invia: () => inviaLotto(lotto, fileDi) };
}

test('M6: la pagina già su Drive con impronta diversa si ricarica', async () => {
  const { fatte, invia } = drive({ presenti: [{ id: 'vecchia', name: 'p0001.jpg', size: '10', sha256Checksum: 'cd'.repeat(32) }] });
  await invia();
  assert.deepEqual([fatte.eliminati, fatte.pagine, fatte.manifest], [['vecchia'], 1, 1]);
  assert.ok(fatte.fields.every(f => f.includes('sha256Checksum')), fatte.fields.join(' | '));
});

test('M6: stessa impronta (maiuscole comprese) o nessuna impronta: la pagina resta', async () => {
  for (const sha256Checksum of [SHA.toUpperCase(), undefined]) {
    const { fatte, invia } = drive({ presenti: [{ id: 'v', name: 'p0001.jpg', size: '10', sha256Checksum }] });
    await invia();
    assert.deepEqual([fatte.eliminati, fatte.pagine, fatte.manifest], [[], 0, 1]);
  }
});

test('M6: impronta diversa dopo il caricamento: errore e niente manifest', async () => {
  const { fatte, invia } = drive({ caricata: { size: '10', sha256Checksum: 'cd'.repeat(32) } });
  await assert.rejects(invia(), /impronta_diversa: p0001\.jpg/);
  assert.equal(fatte.manifest, 0);
});

function driveConManifest(primaPost) {
  const file = [];
  let post = 0;
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url);
    if (u.searchParams.get('uploadType') === 'multipart') { if (++post === 1) return primaPost(file); file.push('lotto.json'); return risposta({ id: 'm' }); }
    if (u.searchParams.get('uploadType') === 'resumable') return new Response('', { headers: { location: 'https://caricamento' } });
    const q = u.searchParams.get('q');
    if (q.includes("name='lotto.json'")) return risposta({ files: file.map(name => ({ id: 'm', name })) });
    return risposta({ files: q.startsWith('name=') ? [{ id: 'c', name: 'x' }] : [] });
  };
  const fileDi = () => ({ upload: async () => ({ status: 200, body: JSON.stringify({ size: '10', sha256Checksum: SHA }) }) });
  return { file, post: () => post, invia: () => inviaLotto(lotto, fileDi) };
}

test('4.7: manifest arrivato ma risposta persa: non se ne crea un secondo', async () => {
  for (const guasto of [() => { throw new Error('Network request failed'); }, () => new Response('', { status: 503 })]) {
    const d = driveConManifest(file => { file.push('lotto.json'); return guasto(); });
    await d.invia();
    assert.deepEqual([d.file, d.post()], [['lotto.json'], 1]);
  }
});

test('4.7: manifest mai arrivato: la POST si ripete', async () => {
  const d = driveConManifest(() => { throw new Error('Network request failed'); });
  await d.invia();
  assert.deepEqual([d.file, d.post()], [['lotto.json'], 2]);
});

test('M1: una richiesta appesa scade una volta sola', { timeout: 5000 }, async t => {
  let chiamate = 0;
  let segnale;
  globalThis.fetch = (_u, o) => { chiamate++; segnale = o.signal; return mai(); };
  await scade(t, lottiSuDrive, 59_000, 2_000);
  assert.deepEqual([chiamate, segnale.aborted], [1, true]);
});

test('M1: il tempo copre anche la lettura del corpo', { timeout: 5000 }, async t => {
  globalThis.fetch = async () => ({ ok: true, status: 200, json: mai, text: mai });
  await scade(t, lottiSuDrive, 59_000, 2_000);
});

test('M1: il caricamento di una pagina ha un tetto proporzionato ai byte', { timeout: 5000 }, async t => {
  drive();
  let segnale;
  const fileDi = () => ({ upload: (_u, o) => { segnale = o.signal; return mai(); } });
  await scade(t, () => inviaLotto({ id: 'L1', pagine: [{ file: 'p0001.jpg', byte: 2_000_000, sha256: SHA }] }, fileDi), 159_000, 2_000);
  assert.equal(segnale.aborted, true);
});

test('M7: 403 per troppe richieste si ritenta, gli altri no', async () => {
  let chiamate = 0;
  const rifiuto = reason => new Response(JSON.stringify({ error: { errors: [{ reason }] } }), { status: 403 });
  globalThis.fetch = async () => (++chiamate === 1 ? rifiuto('userRateLimitExceeded') : risposta({ files: [] }));
  await lottiSuDrive();
  assert.equal(chiamate, 2);
  chiamate = 0;
  globalThis.fetch = async () => { chiamate++; return rifiuto('insufficientPermissions'); };
  await assert.rejects(lottiSuDrive(), /drive_403: .*insufficientPermissions/);
  assert.equal(chiamate, 1);
});

test('M7: cartella introvabile è null, cartella vuota è un insieme vuoto', async () => {
  globalThis.fetch = async () => risposta({ files: [] });
  assert.equal(await lottiSuDrive(), null);
  globalThis.fetch = async url => risposta({ files: new URL(url).searchParams.get('q').startsWith('name=') ? [{ id: 'c' }] : [] });
  assert.deepEqual(await lottiSuDrive(), new Set());
  globalThis.fetch = trova;
});

function controllaRadice([radice, ...figlie]) {
  assert.match(radice.get('q'), /name='ArchiView'.*'me' in owners/);
  assert.equal(radice.get('orderBy'), 'createdTime');
  for (const f of figlie) {
    assert.doesNotMatch(f.get('q'), /owners/);
    assert.equal(f.get('orderBy'), 'createdTime');
  }
}

test('creando, la radice è quella di proprietà dell\'utente', async () => {
  ricerche.length = 0;
  await creaDatabase('Vat');
  controllaRadice(ricerche.slice(0, 2));
});

test('cercando, la radice è la stessa', async () => {
  ricerche.length = 0;
  await lottiSuDrive();
  controllaRadice(ricerche.slice(0, 3));
});
