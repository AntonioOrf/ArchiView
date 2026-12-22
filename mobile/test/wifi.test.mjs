import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const finti = {
  'expo-file-system': 'export const File = class {}; export const UploadType = {};',
  './accesso': 'export const tokenDrive = async () => "t"; export const scartaToken = async () => {};',
  './contratto': 'export const ScannerLotto = { NOME_MANIFEST: "lotto.json", valida: l => ({ ok: true, lotto: l }) };',
  './qr': 'export const leggiQr = () => null;',
};

registerHooks({
  resolve(spec, ctx, next) {
    if (spec in finti) return { url: 'data:text/javascript,' + encodeURIComponent(finti[spec]), shortCircuit: true };
    return next(spec, ctx);
  }
});

const { verificaAbbinamento, inviaLottoWifi } = await import('../src/wifi.ts');

const a = { host: 'pc', porta: 1, token: 'x' };
const lotto = { id: 'L1', pagine: [{ file: 'p0001.jpg', byte: 2_000_000 }] };
const mai = () => new Promise(() => {});
const respira = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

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
  assert.equal(errore?.message, 'wifi_rete: timeout_rete');
}

test('M1: il ping a un PC muto scade', { timeout: 5000 }, async t => {
  let segnale;
  globalThis.fetch = (_u, o) => { segnale = o.signal; return mai(); };
  await scade(t, () => verificaAbbinamento(a), 14_000, 2_000);
  assert.equal(segnale.aborted, true);
});

test('M1: il PUT di una pagina ha un tetto proporzionato ai byte', { timeout: 5000 }, async t => {
  let segnale;
  const fileDi = () => ({ upload: (_u, o) => { segnale = o.signal; return mai(); } });
  await scade(t, () => inviaLottoWifi(a)(lotto, fileDi), 159_000, 2_000);
  assert.equal(segnale.aborted, true);
});

test('M1: il manifest senza risposta scade', { timeout: 5000 }, async t => {
  globalThis.fetch = async () => ({ status: 201, text: mai });
  await scade(t, () => inviaLottoWifi(a)({ ...lotto, pagine: [] }, () => null), 59_000, 2_000);
});

test('il ping rifiutato resta wifi_401', async () => {
  globalThis.fetch = async () => new Response('', { status: 401 });
  await assert.rejects(verificaAbbinamento(a), /^Error: wifi_401$/);
});
