import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conOriginale, creaCoda, filiDi, lavoraFoto, ritagliaScattata } from '../src/scanner/lavora.ts';

test('conOriginale: l\'originale si tiene con angoli o con filtro applicato, non se la pagina è la foto stessa', async () => {
  const liscia = await lavoraFoto(dip([], { angoli: null }), 'a.jpg');
  assert.deepEqual(conOriginale(liscia), {});
  assert.deepEqual(conOriginale(await lavoraFoto(dip([], { angoli: null }), 'a.jpg', 'bn')), { originale: 'a.jpg', angoli: undefined, filtro: 'bn' });
  assert.deepEqual(conOriginale(await lavoraFoto(dip([], { angoli: null, rompiFiltro: true }), 'a.jpg', 'bn')), {});
  assert.deepEqual(conOriginale(await lavoraFoto(dip([]), 'a.jpg')), { originale: 'a.jpg', angoli: Q, filtro: null });
});

const Q = [0, 0, 1, 0, 1, 1, 0, 1];

function dip(registro, { angoli = Q, rompi = null, rompiFiltro = false } = {}) {
  return {
    angoli: async uri => { registro.push(`angoli ${uri}`); if (uri === rompi) throw new Error('rotta'); return { angoli, luce: 0.6, larghezza: 3000, altezza: 4000 }; },
    libera: () => registro.push('libera'),
    raddrizza: async (uri, q) => { registro.push(`raddrizza ${uri}`); return { uri: `${uri}.dritta`, width: 30, height: 40 }; },
    filtra: async (uri, f) => { registro.push(`filtra ${uri} ${f}`); if (rompiFiltro) throw new Error('rotto'); return `${uri}.${f}`; }
  };
}

test('lavoraFoto: angoli trovati, raddrizza dopo libera e tiene l\'originale', async () => {
  const reg = [];
  const p = await lavoraFoto(dip(reg), 'a.jpg');
  assert.deepEqual(reg, ['angoli a.jpg', 'libera', 'raddrizza a.jpg']);
  assert.deepEqual(p, { pagina: 'a.jpg.dritta', originale: 'a.jpg', angoli: Q, larghezza: 30, altezza: 40, filtro: null, previsti: Q, luce: 0.6, originaleL: 3000, originaleA: 4000 });
});

test('lavoraFoto: nessuna pagina, la foto resta intera', async () => {
  const reg = [];
  const p = await lavoraFoto(dip(reg, { angoli: null }), 'a.jpg');
  assert.deepEqual(reg, ['angoli a.jpg']);
  assert.deepEqual(p, { pagina: 'a.jpg', originale: 'a.jpg', angoli: null, larghezza: 0, altezza: 0, filtro: null, previsti: null, luce: 0.6, originaleL: 3000, originaleA: 4000 });
});

test('coda: una foto alla volta, in ordine, attendi aspetta la fine', async () => {
  let attive = 0, massimo = 0;
  const fine = [];
  const lavora = async uri => {
    attive++; massimo = Math.max(massimo, attive);
    await new Promise(r => setTimeout(r, uri === 'a' ? 20 : 1));
    attive--; fine.push(uri);
    return { pagina: uri, originale: uri, angoli: null, larghezza: 0, altezza: 0, filtro: null };
  };
  const c = creaCoda(lavora, () => {});
  for (const u of ['a', 'b', 'c']) c.aggiungi(u);
  assert.equal(c.pendenti, 3);
  await c.attendi();
  assert.equal(c.pendenti, 0);
  assert.equal(massimo, 1);
  assert.deepEqual(fine, ['a', 'b', 'c']);
  assert.deepEqual([...c.esiti.keys()], ['a', 'b', 'c']);
});

test('coda: un errore non blocca le altre, la foto resta intera', async () => {
  const reg = [];
  const c = creaCoda(u => lavoraFoto(dip(reg, { rompi: 'b' }), u), () => {});
  for (const u of ['a', 'b', 'c']) c.aggiungi(u);
  await c.attendi();
  assert.equal(c.esiti.get('b').pagina, 'b');
  assert.equal(c.esiti.get('b').angoli, null);
  assert.equal(c.esiti.get('c').pagina, 'c.dritta');
});

test('coda: scarta cancella i file prodotti, anche di una foto ancora in lavorazione', async () => {
  const tolti = [];
  const c = creaCoda(u => lavoraFoto(dip([]), u), u => tolti.push(u));
  c.aggiungi('a');
  c.aggiungi('b');
  c.scarta('b');
  await c.attendi();
  assert.deepEqual(tolti.sort(), ['b', 'b.dritta']);
  c.scarta('a');
  assert.deepEqual(tolti.sort(), ['a', 'a.dritta', 'b', 'b.dritta']);
  assert.equal(c.esiti.size, 0);
});

test('filtro: segue la pagina in coda anche se il modo cambia fra uno scatto e l\'altro', async () => {
  const reg = [];
  const c = creaCoda((u, f) => lavoraFoto(dip(reg), u, f), () => {});
  c.aggiungi('a', 'bn');
  c.aggiungi('b', null);
  c.aggiungi('c', 'grigi');
  await c.attendi();
  assert.deepEqual([...c.esiti.values()].map(p => [p.filtro, p.filtrata]), [['bn', 'a.dritta.bn'], [null, undefined], ['grigi', 'c.dritta.grigi']]);
  assert.equal(reg.filter(r => r.startsWith('filtra')).length, 2);
});

test('filtro: senza modo nessuna chiamata a filtra', async () => {
  const reg = [];
  const p = await lavoraFoto(dip(reg), 'a.jpg');
  assert.equal(reg.some(r => r.startsWith('filtra')), false);
  assert.equal(p.filtrata, undefined);
});

test('filtro: si applica anche alla foto intera', async () => {
  const reg = [];
  const p = await lavoraFoto(dip(reg, { angoli: null }), 'a.jpg', 'bn');
  assert.equal(p.filtrata, 'a.jpg.bn');
  assert.equal(p.pagina, 'a.jpg');
});

test('filtro: se filtra fallisce la pagina resta a colori e non si perde', async () => {
  const p = await lavoraFoto(dip([], { rompiFiltro: true }), 'a.jpg', 'grigi');
  assert.equal(p.pagina, 'a.jpg.dritta');
  assert.equal(p.filtrata, undefined);
});

test('filiDi include la filtrata, senza doppioni', () => {
  assert.deepEqual(filiDi({ pagina: 'p', originale: 'o', angoli: null, larghezza: 0, altezza: 0, filtro: 'bn', filtrata: 'f', previsti: null, luce: null, originaleL: 0, originaleA: 0 }), ['p', 'o', 'f']);
  assert.deepEqual(filiDi({ pagina: 'o', originale: 'o', angoli: null, larghezza: 0, altezza: 0, filtro: null, previsti: null, luce: null, originaleL: 0, originaleA: 0 }), ['o']);
});

test('coda: scarta durante la lavorazione cancella anche la filtrata', async () => {
  const tolti = [];
  const c = creaCoda((u, f) => lavoraFoto(dip([]), u, f), u => tolti.push(u));
  c.aggiungi('a', 'bn');
  c.scarta('a');
  await c.attendi();
  assert.deepEqual(tolti.sort(), ['a', 'a.dritta', 'a.dritta.bn']);
});

test('ritagliaScattata: riparte dall\'originale, riapplica il modo e cancella i vecchi file', async () => {
  const reg = [], tolti = [];
  const vecchia = { pagina: 'a.dritta', originale: 'a', angoli: Q, larghezza: 1, altezza: 1, filtro: 'bn', filtrata: 'a.dritta.bn', previsti: [0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9], luce: 0.4, originaleL: 3000, originaleA: 4000 };
  const n = await ritagliaScattata(dip(reg), u => tolti.push(u), vecchia, Q);
  assert.deepEqual(reg, ['raddrizza a', 'filtra a.dritta bn']);
  assert.equal(n.filtro, 'bn');
  assert.equal(n.filtrata, 'a.dritta.bn');
  assert.deepEqual(tolti, ['a.dritta', 'a.dritta.bn']);
  assert.deepEqual(n.previsti, vecchia.previsti);
  assert.equal(n.luce, 0.4);
  assert.equal(n.originaleL, 3000);
  assert.equal(n.originaleA, 4000);
});
