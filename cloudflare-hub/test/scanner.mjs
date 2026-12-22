const BASE = process.argv[2] || 'http://localhost:8787';
const URL_STAT = `${BASE}/api/scanner/statistiche`;
const LOCALE = /^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE);

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ ' + msg); }
}

const pagina = (extra = {}) => ({
  previsti: [0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9],
  corretti: [0.12, 0.1, 0.9, 0.11, 0.88, 0.9, 0.1, 0.92],
  proporzioni: 1.41, luce: 0.62, margine: 0.08, doppia: false,
  auto: true, autoMs: 840, sfocata: false, rifatta: false,
  ...extra,
});
const lotto = (extra = {}) => ({ id: '7f3a-91c2-4be0', app: '0.4.4', android: '15', telefono: 'Pixel 8', pagine: [pagina()], ...extra });
const invia = (corpo, ip = '10.0.0.1') => fetch(URL_STAT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(LOCALE ? { 'CF-Connecting-IP': ip } : {}) },
  body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
});

async function main() {
  console.log('URL =', URL_STAT);
  const ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.1`;

  let r = await invia(lotto({ pagine: [pagina(), pagina({ previsti: null, auto: null, autoMs: null })] }), ip);
  let d = await r.json().catch(() => null);
  assert(r.status === 200 && d?.ricevute === 2, 'lotto valido con 2 pagine → 200 {ricevute: 2}');

  r = await invia(lotto({ android: undefined }), ip);
  assert(r.status === 200, 'versione di Android assente → 200');
  r = await invia(lotto({ android: '<script>' }), ip);
  assert(r.status === 400, 'versione di Android non ammessa → 400');
  r = await invia('{non json', ip);
  assert(r.status === 400, 'JSON rotto → 400');
  r = await invia(lotto({ id: 'pasquale@example.com' }), ip);
  assert(r.status === 400, 'id che non è un codice anonimo → 400');
  r = await invia(lotto({ telefono: '<script>' }), ip);
  assert(r.status === 400, 'telefono con caratteri non ammessi → 400');
  r = await invia(lotto({ pagine: [] }), ip);
  assert(r.status === 400, 'nessuna pagina → 400');
  r = await invia(lotto({ pagine: Array.from({ length: 101 }, () => pagina()) }), ip);
  assert(r.status === 400, '101 pagine → 400');
  r = await invia(lotto({ pagine: [pagina({ corretti: [0, 0, 1, 0, 1, 1, 0, 2] })] }), ip);
  assert(r.status === 400, 'angolo fuori da [0,1] → 400');
  r = await invia(lotto({ pagine: [pagina({ autoMs: 1.5 })] }), ip);
  assert(r.status === 400, 'autoMs non intero → 400');
  r = await invia(lotto({ pagine: [pagina({ testo: 'segreto' })] }), ip);
  assert(r.status === 200, 'campi in più ignorati → 200');
  r = await invia('x'.repeat(70 * 1024), ip);
  assert(r.status === 413, 'corpo oltre 64 KB → 413');

  if (LOCALE) {
    const altro = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.2`;
    const stati = [];
    for (let i = 0; i < 6; i++) stati.push((await invia(lotto(), altro)).status);
    assert(stati.slice(0, 5).every((s) => s === 200) && stati[5] === 429, 'sesto invio nello stesso minuto → 429');
  } else {
    console.log('  - limite al minuto provato solo in locale');
  }

  r = await fetch(URL_STAT, { method: 'GET' });
  assert(r.status === 404, 'GET → 404, nessuna lettura pubblica');

  console.log(`\n${passed} ok, ${failed} falliti`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
