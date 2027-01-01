import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eErroreRete, messaggioErrore } from '../src/errori.ts';

test('4.2: errore di rete solo per la rete, mai per il corpo di una risposta', () => {
  for (const m of ['timeout_rete', 'wifi_rete: timeout_rete', 'wifi_rete: Connection refused', 'Network request failed', 'Unable to resolve host "www.googleapis.com"', 'java.net.SocketTimeoutException: timed out', 'Failed to fetch']) assert.equal(eErroreRete(m), true, m);
  for (const m of ['drive_400: {"message":"Failed to fetch the network resource"}', 'upload_403: network timeout', 'wifi_422: fetch', 'wifi_401: p0001.jpg', 'token_assente', 'lotto_non_valido: x@y', '']) assert.equal(eErroreRete(m), false, m);
  assert.match(messaggioErrore('drive_400: {"message":"network"}'), /Invio non riuscito/);
});

test('errori della coda: frasi leggibili, mai il testo grezzo', () => {
  const casi = [
    ['drive_401: {"error":…}', /Accesso a Google scaduto/],
    ['token_assente', /Accesso a Google scaduto/],
    ['drive_403: {"error":{"errors":[{"reason":"storageQuotaExceeded"}]}}', /Drive è pieno/],
    ['upload_403: {"reason":"storageQuotaExceeded"}', /Drive è pieno/],
    ['drive_403: {"reason":"insufficientPermissions"}', /rifiutato/],
    ['drive_404: File not found', /Cartella sparita/],
    ['drive_429: rate', /non risponde/],
    ['upload_503: ', /non risponde/],
    ['wifi_401: p0001.jpg', /riabbina/],
    ['wifi_rete: Network request failed', /Computer non raggiungibile/],
    ['wifi_422: {"falliti":["altro_archivio"]}', /rifiutato le pagine/],
    ['lotto_non_valido: pagina_sha256@pagine[0]', /bug/],
    ['dimensione_diversa: p0001.jpg 10/20', /incompleta/],
    ['impronta_diversa: p0001.jpg', /incompleta/],
    ['drive_403: {"error":{"errors":[{"reason":"userRateLimitExceeded","message":"Quota exceeded"}]}}', /non risponde/],
    ['timeout_rete', /Senza rete/],
    ['wifi_rete: timeout_rete', /Computer non raggiungibile/],
    ['Network request failed', /Senza rete/],
    ['qualcosa di strano', /Invio non riuscito/]
  ];
  for (const [grezzo, atteso] of casi) {
    const m = messaggioErrore(grezzo);
    assert.match(m, atteso, grezzo);
    assert.ok(!m.includes('{') && !m.includes('_'), m);
  }
});
