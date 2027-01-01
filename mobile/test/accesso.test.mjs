import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingi } from './fintoFs.mjs';

const google = { collegato: true, chiamate: 0 };
globalThis.google = {
  configure() {},
  async signInSilently() {
    google.chiamate++;
    await new Promise(r => setImmediate(r));
    return google.collegato ? { type: 'success', data: { user: { email: 'a@x', name: 'A' } } } : { type: 'noSavedCredentialFound', data: null };
  },
  async signOut() { google.collegato = false; }
};
fingi({ '@react-native-google-signin/google-signin': 'export const GoogleSignin = globalThis.google; export const statusCodes = {}; export const isSuccessResponse = r => r.type === "success";' });
const { esci, utenteSilenzioso } = await import('../src/accesso.ts');

test('4.5: avvio e ritorno della rete insieme fanno un solo accesso silenzioso, poi se ne può fare un altro', async () => {
  const [a, b] = await Promise.all([utenteSilenzioso(), utenteSilenzioso()]);
  assert.deepEqual([a.email, b.email, google.chiamate], ['a@x', 'a@x', 1]);
  await utenteSilenzioso();
  assert.equal(google.chiamate, 2);
});

test('4.5: dopo «Esci» l\'accesso silenzioso non trova nessuno', async () => {
  await esci();
  assert.equal(await utenteSilenzioso(), null);
});
