import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ATTESA_MS, INIZIO, dopoScatto, passo } from '../src/scanner/autoscatto.ts';

const base = [0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9];
const sposta = d => base.map(v => v + d);

function gira(sequenza, stato = INIZIO) {
  const scatti = [];
  for (const [t, angoli, p] of sequenza) {
    const r = passo(stato, angoli, p, t);
    stato = r.stato;
    if (r.scatta) scatti.push(t);
  }
  return { scatti, stato };
}

const fotogrammi = (da, a, angoli, p = 0.95, ogni = 70) => {
  const v = [];
  for (let t = da; t < a; t += ogni) v.push([t, typeof angoli === 'function' ? angoli(t) : angoli, p]);
  return v;
};

test('pagina ferma: uno scatto dopo l\'attesa, nessun secondo scatto', () => {
  const { scatti } = gira(fotogrammi(0, 5000, base));
  assert.equal(scatti.length, 1);
  assert.ok(scatti[0] >= ATTESA_MS && scatti[0] < ATTESA_MS + 70);
});

test('tremolio sotto l\'1,5% non azzera l\'attesa', () => {
  const { scatti } = gira(fotogrammi(0, 1500, t => sposta((t % 140 ? 1 : -1) * 0.006)));
  assert.equal(scatti.length, 1);
});

test('telefono in movimento: nessuno scatto', () => {
  const { scatti } = gira(fotogrammi(0, 3000, t => sposta(t * 0.00005)));
  assert.equal(scatti.length, 0);
});

test('probabilità bassa: nessuno scatto', () => {
  assert.equal(gira(fotogrammi(0, 3000, base, 0.3)).scatti.length, 0);
  assert.equal(gira(fotogrammi(0, 3000, null)).scatti.length, 0);
});

test('pagina girata nello stesso punto: si riarma e scatta di nuovo', () => {
  const seq = [...fotogrammi(0, 1500, base), ...fotogrammi(1500, 2000, null, 0), ...fotogrammi(2000, 3500, base)];
  assert.equal(gira(seq).scatti.length, 2);
});

test('mano che passa sulla pagina: spostamento oltre il 5% riarma', () => {
  const seq = [...fotogrammi(0, 1500, base), ...fotogrammi(1500, 2000, sposta(0.08)), ...fotogrammi(2000, 3500, base)];
  assert.equal(gira(seq).scatti.length, 2);
});

test('un fotogramma senza pagina o storto non riarma', () => {
  const seq = [...fotogrammi(0, 1500, base), [1540, null, 0], ...fotogrammi(1610, 2500, base), [2540, sposta(0.08), 0.95], ...fotogrammi(2610, 4000, base)];
  assert.equal(gira(seq).scatti.length, 1);
});

test('dopo uno scatto a mano la stessa pagina non viene riscattata', () => {
  assert.equal(gira(fotogrammi(0, 3000, base), dopoScatto(base)).scatti.length, 0);
  assert.equal(gira(fotogrammi(0, 3000, base), dopoScatto(null)).scatti.length, 1);
});

test('avanzamento cresce da 0 a 1 durante l\'attesa', () => {
  let s = INIZIO;
  const av = [];
  for (const [t, a, p] of fotogrammi(0, 750, base)) { const r = passo(s, a, p, t); s = r.stato; av.push(r.avanzamento); }
  assert.equal(av[0], 0);
  for (let i = 1; i < av.length; i++) assert.ok(av[i] >= av[i - 1]);
  assert.equal(av[av.length - 1], 1);
});
