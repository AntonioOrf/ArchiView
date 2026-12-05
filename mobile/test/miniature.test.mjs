import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nomeMiniatura } from '../src/nomeMiniatura.ts';

const DOC = 'file:///data/user/0/x.y/files/documenti/123e4567-e89b-12d3-a456-426614174000/p0001.f.jpg?v=3';
const LOTTO = 'file:///data/user/0/x.y/files/lotti/123e4567-e89b-12d3-a456-426614174000/pagina-0001.jpg?v=0123456789ab';

test('nomeMiniatura e deterministico e dipende dalla versione', () => {
  assert.equal(nomeMiniatura(DOC), nomeMiniatura(DOC));
  assert.notEqual(nomeMiniatura(DOC), nomeMiniatura(DOC.replace('v=3', 'v=4')));
});

test('nomeMiniatura e un nome file sicuro e corto', () => {
  for (const uri of [DOC, LOTTO]) {
    const n = nomeMiniatura(uri);
    assert.match(n, /^[A-Za-z0-9._-]+\.jpg$/);
    assert.ok(n.length < 200);
    assert.ok(!n.includes('data_user'));
  }
});
