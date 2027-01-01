import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const BASE = (process.argv[2] || 'http://localhost:8787').replace(/\/$/, '');
const CREATE_SECRET = process.argv[3] || 'dev-secret';
const PERSISTENZA = process.argv[4] || '';

async function sql(comando) {
  const p = spawn('npx', ['wrangler', 'd1', 'execute', 'archiview-hub', '--local', '--persist-to', `"${PERSISTENZA}"`, '--command', `"${comando}"`],
    { shell: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  let uscita = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { uscita += d; });
  const codice = await new Promise((r) => p.on('close', r));
  if (codice !== 0) throw new Error('SQL locale fallito:\n' + uscita);
}

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ ' + msg); }
}
async function j(res) { try { return await res.json(); } catch { return null; } }
const auth = (key) => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' });

function section(title) { console.log(`\n── ${title}`); }

const ipCasuale = () => `198.51.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`;
const creaRepo = (ip) => fetch(`${BASE}/api/repos`, {
  method: 'POST',
  headers: { 'X-Create-Secret': CREATE_SECRET, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
  body: '{}',
});
const riscatta = (repoId, chiave) => fetch(`${BASE}/api/repos/${repoId}/members/redeem`, { method: 'POST', headers: auth(chiave) });
async function invita(repoId, ownerKey, label) {
  const r = await fetch(`${BASE}/api/repos/${repoId}/members`, { method: 'POST', headers: auth(ownerKey), body: JSON.stringify({ label }) });
  return { stato: r.status, ...(await j(r)) };
}
async function nuovoMembro(repoId, ownerKey, label) {
  const { memberId, memberKey } = await invita(repoId, ownerKey, label);
  return { memberId, memberKey: (await j(await riscatta(repoId, memberKey)))?.memberKey };
}

async function main() {
  console.log('BASE =', BASE);

  section('Scenario 1 — Crea Hub (owner A)');
  let r = await fetch(`${BASE}/api/repos`, {
    method: 'POST',
    headers: { 'X-Create-Secret': CREATE_SECRET, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'e2e-manoscritti' }),
  });
  let d = await j(r);
  ok(r.status === 201 && d?.repoId?.startsWith('repo_') && d?.ownerKey, 'A crea repo → 201 {repoId, ownerKey}');
  const repoId = d.repoId, ownerKey = d.ownerKey;

  r = await fetch(`${BASE}/api/repos`, {
    method: 'POST', headers: { 'X-Create-Secret': 'sbagliato', 'Content-Type': 'application/json' }, body: '{}',
  });
  ok(r.status === 403, 'create con secret errato → 403');

  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(ownerKey) });
  d = await j(r);
  ok(r.status === 200 && d.version === 0, 'pull iniziale → version 0 (DB vuoto)');

  section('Scenario 2 — Push A, pull B');
  r = await fetch(`${BASE}/api/repos/${repoId}/push`, {
    method: 'POST', headers: auth(ownerKey),
    body: JSON.stringify({ parentVersion: 0, database: { manoscritti: [{ id: 'ms-1', titolo: 'Beatus', lastModified: 100 }] } }),
  });
  d = await j(r);
  ok(r.status === 200 && d.version === 1, 'A push v1 → version 1');

  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(ownerKey) });
  d = await j(r);
  ok(r.status === 200 && d.version === 1 && d.database?.manoscritti?.[0]?.id === 'ms-1', 'pull v1 → database corretto');

  r = await fetch(`${BASE}/api/repos/${repoId}/pull?ifVersionNot=1`, { headers: auth(ownerKey) });
  d = await j(r);
  ok(r.status === 200 && d.unchanged === true, 'pull ?ifVersionNot=1 → unchanged (fast-path free-tier)');

  section('Scenario 3 — Indice allegati (upsert/get)');
  const hash = 'b'.repeat(64);
  r = await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, {
    method: 'POST', headers: auth(ownerKey),
    body: JSON.stringify({
      chunks: [{ hash, url: 'https://drive.google.com/uc?export=download&id=FILEID', driveFileId: 'FILEID', sizeBytes: 4096 }],
      files: [{ fileName: 'scan-01.pdf', hashes: [hash], lastModified: 200 }],
    }),
  });
  ok(r.status === 200, 'A upsert indice allegati → 200');

  r = await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, {
    method: 'POST', headers: auth(ownerKey),
    body: JSON.stringify({ chunks: [{ hash, url: 'https://evil.example.com/x' }] }),
  });
  ok(r.status === 400, 'chunk con URL non-Drive → 400 (allowlist)');

  r = await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, { headers: auth(ownerKey) });
  d = await j(r);
  ok(r.status === 200 && d.chunks?.length === 1 && d.files?.[0]?.fileName === 'scan-01.pdf', 'get indice → chunk+file');

  section('Scenario 4 — Invita membro B, pull con chiave membro');
  d = await invita(repoId, ownerKey, 'Utente B');
  ok(d.stato === 201 && d.memberKey && d.memberId, 'A invita B → 201 {memberId, memberKey}');
  const memberId = d.memberId, invitoB = d.memberKey;
  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(invitoB) });
  d = await j(r);
  ok(r.status === 403 && /aggiorna ArchiView/i.test(d?.error), 'invito non riscattato: pull → 403 con l\'invito ad aggiornare');
  const doppio = await Promise.all([riscatta(repoId, invitoB), riscatta(repoId, invitoB)]);
  ok(doppio.map((x) => x.status).sort().join() === '200,401', `due riscatti insieme → uno solo riesce (${doppio.map((x) => x.status)})`);
  const memberKey = (await j(doppio.find((x) => x.status === 200) || doppio[0]))?.memberKey;
  ok(typeof memberKey === 'string' && memberKey !== invitoB, 'il riscatto dà una chiave nuova');
  ok((await riscatta(repoId, invitoB)).status === 401, 'secondo riscatto → 401');
  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(invitoB) });
  ok(r.status === 401, 'il codice dopo il riscatto non apre niente → 401');
  r = await riscatta(repoId, memberKey);
  ok(r.status === 200 && (await j(r))?.giaDefinitiva === true, 'riscatto con una chiave già definitiva → 200, chiave invariata');

  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(memberKey) });
  d = await j(r);
  ok(r.status === 200 && d.database?.manoscritti?.[0]?.id === 'ms-1', 'B pull con chiave membro → 200 + dati');

  r = await fetch(`${BASE}/api/repos/${repoId}/members`, { headers: auth(memberKey) });
  ok(r.status === 403, 'B (non owner) su GET members → 403');

  section('Scenario 4b — Chunk e file di un altro membro');
  r = await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, {
    method: 'POST', headers: auth(memberKey),
    body: JSON.stringify({
      chunks: [{ hash, url: 'https://drive.google.com/uc?export=download&id=RUBATO', driveFileId: 'RUBATO' }],
      files: [{ fileName: 'scan-01.pdf', hashes: [hash], lastModified: 250, deleted: true }],
    }),
  });
  ok(r.status === 200, 'B invia l\'indice → 200');
  r = await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, { headers: auth(ownerKey) });
  d = await j(r);
  const chunkA = d.chunks?.find((c) => c.hash === hash);
  ok(chunkA?.driveFileId === 'FILEID', 'il chunk di A resta di A (link non riassegnato)');
  ok(d.files?.find((f) => f.fileName === 'scan-01.pdf')?.deleted === false, 'B non marca deleted un file di A');
  r = await fetch(`${BASE}/api/repos/${repoId}/attachments/chunks/${hash}`, { method: 'DELETE', headers: auth(memberKey) });
  ok(r.status === 403, 'B non cancella il chunk di A → 403');
  const hashB = 'c'.repeat(64);
  for (const id of ['PRIMO', 'SECONDO']) {
    await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, {
      method: 'POST', headers: auth(memberKey),
      body: JSON.stringify({ chunks: [{ hash: hashB, url: `https://drive.google.com/uc?export=download&id=${id}`, driveFileId: id }] }),
    });
  }
  r = await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, { headers: auth(memberKey) });
  d = await j(r);
  ok(d.chunks?.find((c) => c.hash === hashB)?.driveFileId === 'SECONDO', 'B aggiorna il proprio chunk');

  const inviaFile = async (key, file) => j(await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, {
    method: 'POST', headers: auth(key), body: JSON.stringify({ files: [file] }),
  }));
  const voce = async (nome) => (await j(await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, { headers: auth(ownerKey) })))
    .files.find((f) => f.fileName === nome);
  for (const hashes of [[hashB], []]) {
    d = await inviaFile(memberKey, { fileName: 'scan-01.pdf', hashes, lastModified: 300 });
    ok(d?.ignorati?.[0] === 'scan-01.pdf', `B riscrive gli hash di un file di A (${hashes.length}) → ignorato e segnalato`);
    await inviaFile(memberKey, { fileName: 'scan-01.pdf', hashes, lastModified: 310, deleted: true });
    const v = await voce('scan-01.pdf');
    ok(v?.deleted === false && v.hashes.join() === hash, 'in due passi il file di A resta com\'era');
  }
  d = await inviaFile(memberKey, { fileName: 'scan-01.pdf', hashes: [hash], lastModified: 320 });
  ok(d?.ignorati?.length === 0, 'la stessa lista di hash è ammessa');
  const assente = 'd'.repeat(64);
  await inviaFile(ownerKey, { fileName: 'senza-chunk.pdf', hashes: [assente], lastModified: 200 });
  await inviaFile(memberKey, { fileName: 'senza-chunk.pdf', hashes: [assente], lastModified: 300, deleted: true });
  ok((await voce('senza-chunk.pdf'))?.deleted === false, 'un chunk assente dalla tabella non passa come proprio');
  await inviaFile(memberKey, { fileName: 'di-b.pdf', hashes: [hashB], lastModified: 200 });
  await inviaFile(memberKey, { fileName: 'di-b.pdf', hashes: [hashB, hashB], lastModified: 300 });
  ok((await voce('di-b.pdf'))?.hashes.length === 2, 'B modifica il proprio file');
  await inviaFile(memberKey, { fileName: 'di-b.pdf', hashes: [hashB], lastModified: 400, deleted: true });
  ok((await voce('di-b.pdf'))?.deleted === true, 'B elimina il proprio file');
  await inviaFile(memberKey, { fileName: 'di-b.pdf', hashes: [hashB], lastModified: 500 });
  ok((await voce('di-b.pdf'))?.deleted === false, 'B lo ripristina');
  await inviaFile(memberKey, { fileName: 'mai-esistito.pdf', hashes: [hashB], lastModified: 200, deleted: true });
  ok((await voce('mai-esistito.pdf')) === undefined, 'eliminare un file mai registrato non aggiunge righe');

  section('Scenario 5 — Conflitto concorrente');
  r = await fetch(`${BASE}/api/repos/${repoId}/push`, {
    method: 'POST', headers: auth(memberKey),
    body: JSON.stringify({ parentVersion: 1, database: { manoscritti: [{ id: 'ms-1', titolo: 'Beatus', lastModified: 100 }, { id: 'ms-2', titolo: 'Salterio', lastModified: 300 }] } }),
  });
  d = await j(r);
  ok(r.status === 200 && d.version === 2, 'B push da v1 → version 2');

  r = await fetch(`${BASE}/api/repos/${repoId}/push`, {
    method: 'POST', headers: auth(ownerKey),
    body: JSON.stringify({ parentVersion: 1, database: { manoscritti: [] } }),
  });
  ok(r.status === 409, 'A push da v1 stantio → 409 (nessun overwrite)');

  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(ownerKey) });
  d = await j(r);
  ok(r.status === 200 && d.version === 2 && d.database?.manoscritti?.length === 2, 'A ri-pull → v2 con entrambi i record');

  const pushDa2 = (key, id) => fetch(`${BASE}/api/repos/${repoId}/push`, {
    method: 'POST', headers: auth(key),
    body: JSON.stringify({ parentVersion: 2, database: { manoscritti: [{ id, lastModified: 400 }] } }),
  });
  const [ra, rb] = await Promise.all([pushDa2(ownerKey, 'conc-A'), pushDa2(memberKey, 'conc-B')]);
  const stati = [ra.status, rb.status].sort();
  ok(stati[0] === 200 && stati[1] === 409, `push concorrenti da v2 → un 200 e un 409 (${stati})`);
  const vincitore = ra.status === 200 ? 'conc-A' : 'conc-B';
  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(ownerKey) });
  d = await j(r);
  ok(r.status === 200 && d.version === 3 && d.database?.manoscritti?.[0]?.id === vincitore, 'pull dopo i push concorrenti → v3 con i dati del vincitore');

  section('Scenario 6 — Revoca membro B');
  r = await fetch(`${BASE}/api/repos/${repoId}/members/${memberId}`, { method: 'DELETE', headers: auth(ownerKey) });
  ok(r.status === 200, 'A revoca B → 200');

  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(memberKey) });
  ok(r.status === 403, 'B pull con chiave revocata → 403');
  r = await fetch(`${BASE}/api/repos/${repoId}/push`, { method: 'POST', headers: auth(memberKey), body: JSON.stringify({ parentVersion: 3, database: {} }) });
  ok(r.status === 403, 'B push con chiave revocata → 403');
  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth('chiave-mai-esistita') });
  ok(r.status === 401, 'chiave inventata → 401');

  section('Scenario 6b — I chunk di un membro revocato');
  const { memberKey: memberKeyC } = await nuovoMembro(repoId, ownerKey, 'Utente C');
  const chunkDi = async (h) => (await j(await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, { headers: auth(memberKeyC) })))
    .chunks.find((c) => c.hash === h);
  let c = await chunkDi(hashB);
  ok(c?.driveFileId === 'SECONDO' && c.uploaderRevocato === true, 'il chunk di B resta nell\'indice, segnato');
  ok((await chunkDi(hash))?.uploaderRevocato === undefined, 'il chunk di A non è segnato');
  await inviaFile(memberKeyC, { fileName: 'di-b.pdf', hashes: [hashB], lastModified: 600, deleted: true });
  ok((await voce('di-b.pdf'))?.deleted === false, 'il file di un revocato resta altrui');
  await fetch(`${BASE}/api/repos/${repoId}/attachments/index`, {
    method: 'POST', headers: auth(memberKeyC),
    body: JSON.stringify({ chunks: [hash, hashB].map((h) => ({ hash: h, url: 'https://drive.google.com/uc?export=download&id=DAC', driveFileId: 'DAC' })) }),
  });
  c = await chunkDi(hashB);
  ok(c?.driveFileId === 'DAC' && c.uploaderRevocato === undefined, 'C riprende il chunk del revocato');
  ok((await chunkDi(hash))?.driveFileId === 'FILEID', 'C non riprende il chunk di un membro attivo');
  const revocato = await invita(repoId, ownerKey, 'Utente D');
  await fetch(`${BASE}/api/repos/${repoId}/members/${revocato.memberId}`, { method: 'DELETE', headers: auth(ownerKey) });
  ok((await riscatta(repoId, revocato.memberKey)).status === 403, 'invito revocato prima del riscatto → 403');

  if (PERSISTENZA) {
    section('Scenario 6c — Inviti scaduti e di prima, versione senza dati');
    const scaduto = await invita(repoId, ownerKey, 'Scaduto');
    const diPrima = await invita(repoId, ownerKey, 'Di prima');
    await sql(`UPDATE members SET expires_at = 1 WHERE member_id = '${scaduto.memberId}'; UPDATE members SET expires_at = NULL WHERE member_id = '${diPrima.memberId}'; DELETE FROM version_blobs WHERE repo_id = '${repoId}' AND version = 1`);
    r = await riscatta(repoId, scaduto.memberKey);
    ok(r.status === 403 && /scaduto/i.test((await j(r))?.error), 'invito scaduto → 403');
    r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(diPrima.memberKey) });
    ok(r.status === 200, 'membro di prima (expires_at NULL) → continua a sincronizzare');
    r = await riscatta(repoId, diPrima.memberKey);
    ok(r.status === 200 && (await j(r))?.giaDefinitiva === true, 'il suo invito resta valido com\'era');
    r = await fetch(`${BASE}/api/repos/${repoId}/versions/1`, { headers: auth(ownerKey) });
    ok(r.status === 503, 'versione senza dati → 503, mai {}');
  }

  section('Scenario 7 — Cancellazione del repository');
  r = await fetch(`${BASE}/api/repos/${repoId}`, { method: 'DELETE', headers: auth(memberKeyC) });
  ok(r.status === 403, 'membro C cancella il repo → 403');
  r = await fetch(`${BASE}/api/repos/${repoId}`, { method: 'DELETE', headers: auth('chiave-mai-esistita') });
  ok(r.status === 401, 'chiave inventata cancella il repo → 401');
  r = await fetch(`${BASE}/api/repos/${repoId}`, { method: 'DELETE', headers: auth(ownerKey) });
  ok(r.status === 200, 'A cancella il repo → 200');
  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(ownerKey) });
  ok(r.status === 401, 'pull dopo la cancellazione → 401');
  r = await fetch(`${BASE}/api/repos/${repoId}/pull`, { headers: auth(memberKeyC) });
  ok(r.status === 401, 'pull del membro dopo la cancellazione → 401');
  r = await fetch(`${BASE}/api/repos/${repoId}`, { method: 'DELETE', headers: auth(ownerKey) });
  ok(r.status === 401, 'seconda cancellazione → 401');

  section('Scenario 8 — Cestino degli allegati');
  const cest = await j(await creaRepo(ipCasuale()));
  const indiceCest = async (key = cest.ownerKey) => j(await fetch(`${BASE}/api/repos/${cest.repoId}/attachments/index`, { headers: auth(key) }));
  const mandaCest = (key, corpo) => fetch(`${BASE}/api/repos/${cest.repoId}/attachments/index`, { method: 'POST', headers: auth(key), body: JSON.stringify(corpo) });
  const togliCest = (key, h) => fetch(`${BASE}/api/repos/${cest.repoId}/attachments/chunks/${h}`, { method: 'DELETE', headers: auth(key) });
  const chunkCest = async (h) => (await indiceCest())?.chunks?.find((x) => x.hash === h);
  const pezzo = (h, id) => ({ hash: h, url: `https://drive.google.com/uc?export=download&id=${id}`, driveFileId: id });
  const { memberKey: chiaveE } = await nuovoMembro(cest.repoId, cest.ownerKey, 'Utente E');
  const [h1, h2, h3] = ['1', '2', '3'].map((n) => n.repeat(64));
  await mandaCest(cest.ownerKey, { chunks: [pezzo(h1, 'UNO'), pezzo(h2, 'DUE'), pezzo(h3, 'TRE')], files: [{ fileName: 'x.pdf', hashes: [h1], lastModified: 100 }] });
  ok((await chunkCest(h1))?.eliminato === undefined, 'un chunk in uso non è segnato');
  await mandaCest(cest.ownerKey, { files: [{ fileName: 'x.pdf', hashes: [h1], lastModified: 200, deleted: true }] });
  r = await togliCest(cest.ownerKey, h1);
  ok(r.status === 200, 'eliminazione del chunk → 200');
  c = await chunkCest(h1);
  ok(c?.eliminato === true && c.driveFileId === 'UNO', 'il chunk eliminato resta nell\'indice, segnato');
  await mandaCest(cest.ownerKey, { files: [{ fileName: 'x.pdf', hashes: [h1], lastModified: 300 }] });
  ok((await chunkCest(h1))?.eliminato === undefined, 'ripubblicare un file che lo usa toglie il segno');
  await togliCest(cest.ownerKey, h2);
  await mandaCest(chiaveE, { chunks: [pezzo(h2, 'DIE')] });
  c = await chunkCest(h2);
  ok(c?.eliminato === undefined && c?.driveFileId === 'DIE', 'un collaboratore ricarica un chunk eliminato da altri');
  r = await togliCest(cest.ownerKey, 'f'.repeat(64));
  ok(r.status === 404, 'eliminare un chunk mai esistito → 404');
  const pulizia = () => fetch(`${BASE}/cdn-cgi/handler/scheduled`);
  await togliCest(cest.ownerKey, h3);
  r = await pulizia();
  ok(r.status === 200 && (await chunkCest(h3))?.eliminato === true, 'la pulizia lascia i chunk eliminati da meno di 30 giorni');
  if (PERSISTENZA) {
    const vecchio = Date.now() - 31 * 86_400_000;
    await sql(`UPDATE attachment_chunks SET deleted_at = ${vecchio} WHERE repo_id = '${cest.repoId}' AND hash IN ('${h1}', '${h3}')`);
    await togliCest(cest.ownerKey, h3);
    r = await pulizia();
    ok(r.status === 200 && await chunkCest(h3) === undefined, 'dopo 30 giorni il chunk sparisce, anche se eliminato due volte');
    ok((await chunkCest(h1))?.eliminato === undefined, 'un chunk ancora usato da un file non viene tolto');

    section('Scenario 9 — Righe rovinate');
    await sql(`UPDATE attachment_files SET hashes = 'rotto' WHERE repo_id = '${cest.repoId}' AND file_name = 'x.pdf'`);
    await mandaCest(cest.ownerKey, { files: [{ fileName: 'y.pdf', hashes: [h2], lastModified: 100 }] });
    d = await indiceCest();
    ok(d?.files?.map((f) => f.fileName).join() === 'y.pdf', 'una riga rovinata non blocca il resto dell\'indice');
    r = await mandaCest(chiaveE, { files: [{ fileName: 'x.pdf', hashes: [h2], lastModified: 400 }] });
    ok(r.status === 200, `riscrivere il file della riga rovinata non dà errore (${r.status})`);
    await fetch(`${BASE}/api/repos/${cest.repoId}/push`, { method: 'POST', headers: auth(cest.ownerKey), body: JSON.stringify({ parentVersion: 0, database: {} }) });
    await sql(`UPDATE version_blobs SET data = x'00' WHERE repo_id = '${cest.repoId}'`);
    r = await fetch(`${BASE}/api/repos/${cest.repoId}/pull`, { headers: auth(cest.ownerKey) });
    ok(r.status === 500 && /rif\. [0-9a-f]{8}/.test((await j(r))?.error), 'errore imprevisto → 500 con il riferimento');
  }

  section('Extra — Limiti in byte');
  const accenti = 'è'.repeat(11 * 1024 * 1024);
  const aPezzi = (percorso, corpo) => fetch(`${BASE}/api/repos/${cest.repoId}${percorso}`, {
    method: 'POST', headers: auth(cest.ownerKey), duplex: 'half', body: new Blob([JSON.stringify(corpo)]).stream(),
  });
  r = await aPezzi('/push', { parentVersion: 99, database: { dati: accenti } });
  ok(r.status === 413, `push da 22 MB in 11 milioni di caratteri → 413 (${r.status})`);
  r = await aPezzi('/attachments/index', { files: [], nota: accenti });
  ok(r.status === 413, `indice da 22 MB in 11 milioni di caratteri → 413 (${r.status})`);

  section('Extra — Limite di letture per indirizzo');
  const ipLetture = ipCasuale();
  const legge = (ip) => fetch(`${BASE}/api/repos/${cest.repoId}/pull?ifVersionNot=0`, { headers: { ...auth('chiave-inventata'), 'CF-Connecting-IP': ip } });
  let respinte = null;
  for (let i = 0; i < 40 && !respinte; i++) {
    respinte = (await Promise.all(Array.from({ length: 20 }, () => legge(ipLetture)))).find((x) => x.status === 429) || null;
  }
  ok(respinte?.headers.get('Retry-After'), 'troppe richieste da un indirizzo → 429 + Retry-After');
  ok((await legge(ipCasuale())).status === 401, 'gli altri indirizzi non sono toccati');

  section('Extra — Rate-limit creazione (Fase 5)');
  const rlIp = ipCasuale();
  let rl = { status: 0 };
  for (let i = 0; i < 5; i++) rl = await creaRepo(rlIp);
  ok(rl.status === 201, '5 create/min stesso IP → tutte 201');
  rl = await creaRepo(rlIp);
  ok(rl.status === 429 && rl.headers.get('Retry-After'), '6ª create/min stesso IP → 429 + Retry-After');
  const rete = `2001:db8:${randomBytes(2).toString('hex')}:${randomBytes(2).toString('hex')}`;
  for (let i = 1; i <= 5; i++) rl = await creaRepo(`${rete}::${i}`);
  ok(rl.status === 201, '5 create/min dallo stesso /64 IPv6 → tutte 201');
  rl = await creaRepo(`${rete}:a:b:c:d`);
  ok(rl.status === 429, '6ª create/min da un altro indirizzo dello stesso /64 → 429');

  section('Extra — Quote per repository');
  const q = await j(await creaRepo(ipCasuale()));
  const scrivi = (percorso, corpo) => fetch(`${BASE}/api/repos/${q.repoId}${percorso}`, { method: 'POST', headers: auth(q.ownerKey), body: JSON.stringify(corpo) });
  for (let v = 0; v < 5; v++) {
    r = await scrivi('/push', { parentVersion: v, database: { dati: randomBytes(14 * 1024 * 1024).toString('base64') } });
    if (r.status !== 200) break;
  }
  ok(r.status === 200, 'cinque versioni da 14 MB → il push non si blocca mai');
  d = await j(await fetch(`${BASE}/api/repos/${q.repoId}/versions`, { headers: auth(q.ownerKey) }));
  ok(d.versions?.map((v) => v.version).join() === '5,4,3', `oltre 50 MB si tolgono le versioni più vecchie (${d.versions?.map((v) => v.version)})`);

  const chunkN = (n) => ({ hash: n.toString(16).padStart(64, '0'), url: 'https://drive.google.com/uc?id=x' });
  r = await scrivi('/attachments/index', { chunks: [chunkN(0)] });
  ok(r.status === 200, 'primo chunk → 200');
  r = await scrivi('/attachments/index', { chunks: Array.from({ length: 50000 }, (_, i) => chunkN(i + 1)) });
  ok(r.status === 413, `oltre 50.000 righe di indice → 413 (${r.status})`);

  for (const [percorso, corpo] of [['/push', { parentVersion: 0, database: {} }], ['/attachments/index', {}]]) {
    let n = 0;
    do { r = await scrivi(percorso, corpo); n++; } while (r.status !== 429 && n < 70);
    ok(r.status === 429 && r.headers.get('Retry-After'), `${percorso} oltre 30 al minuto → 429 (dopo ${n})`);
  }
  r = await fetch(`${BASE}/api/repos/${q.repoId}/pull?ifVersionNot=5`, { headers: auth(q.ownerKey) });
  ok(r.status === 200, 'la lettura resta libera');

  console.log(`\n══ Risultato: ${passed} passati, ${failed} falliti`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
