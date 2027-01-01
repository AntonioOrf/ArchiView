# ArchiView Hub (Cloudflare Workers + D1)

Backend di sincronizzazione **gratuito** per ArchiView. Serve il DB JSON versionato
(pull/push con guardia di concorrenza) e l'indice degli allegati (hash → link pubblico
su Drive personale). Il client sta nel main di ArchiView: `src/main/ipc/hubIpc.ts` e `hubClient.ts`.

## Protocollo

| Metodo/Path | Auth | Corpo → Risposta |
|---|---|---|
| `POST /api/repos` | header `X-Create-Secret` | `{name?}` → `201 {repoId, ownerKey}` |
| `GET /api/repos/:id/pull[?ifVersionNot=N]` | `Bearer` membro/owner | → `{version, database}` oppure `{version, unchanged:true}` |
| `POST /api/repos/:id/push` | `Bearer` membro/owner | `{parentVersion, database}` → `{version}` (409 su conflitto) |
| `DELETE /api/repos/:id` | owner | cancella repo, versioni, membri e indice allegati (i file su Drive restano) |
| `GET /api/repos/:id/members` | owner | → `{members:[…]}` |
| `POST /api/repos/:id/members` | owner | `{label?}` → `201 {memberId, memberKey}`: chiave d'invito, vale 7 giorni e apre solo `redeem` |
| `POST /api/repos/:id/members/redeem` | chiave d'invito | → `{memberKey}` definitiva (la vecchia smette di valere) oppure `{giaDefinitiva:true}` per i membri senza scadenza |
| `DELETE /api/repos/:id/members/:mid` | owner | → revoca soft |
| `GET /api/repos/:id/attachments/index` | membro | → `{files, chunks, selfMemberId}`; `uploaderRevocato` sui chunk di un membro revocato, `eliminato` su quelli nel cestino |
| `POST /api/repos/:id/attachments/index` | membro | `{files?, chunks?}` → `{applied, ignorati}`: i file altrui non si modificano |
| `DELETE /api/repos/:id/attachments/chunks/:hash` | uploader/owner | segna il chunk come eliminato; si toglie dall'indice dopo 30 giorni |
| `POST /api/repos/:id/realtime-auth` | membro/owner | `{socketId, channel}` → `{auth}`: firma per iscriversi a `private-repo-:id` |
| `POST /api/scanner/statistiche` | nessuna, limiti per IP (5/min, 50/giorno, 500/giorno in tutto) | `{id, app, android?, telefono, pagine[1..100]}` → `{ricevute}`; corpo ≤64 KB |

Le statistiche dello scanner (ArchiScanner, opzione «Aiuta a migliorare lo scanner») vanno in
`scanner_pagine`, una riga per pagina con i soli campi ammessi da `routes/scanner.ts`: niente
immagini né testi. Non c'è una route di lettura; le righe più vecchie di 24 mesi si cancellano a
ogni invio. Lettura e cancellazione su richiesta (email con il codice anonimo):

```bash
npx wrangler d1 export archiview-hub --remote --table=scanner_pagine --output=scanner.sql
npx wrangler d1 execute archiview-hub --remote --command "DELETE FROM scanner_pagine WHERE id_anonimo = 'xxxx-xxxx-xxxx'"
```

Dopo ogni push riuscito il Worker pubblica `hub-updated {version}` su `private-repo-:id`
(Pusher REST, in `waitUntil`). Nessun endpoint pubblica per conto del client: il vecchio
relay aperto `/api/ping` è stato rimosso.

Le chiavi (owner/membro) sono 32 byte random base64url, mostrate **una sola volta**;
sul server resta solo lo SHA-256 hex. Il DB è gzippato e spezzato in righe ≤900KB;
retention delle ultime `MAX_VERSIONS` versioni (default 20), meno se insieme superano
`MAX_REPO_MB` (default 50 MB compressi): si tolgono le più vecchie, mai la corrente.

Limiti per repository: 30 richieste al minuto e 1.000 al giorno per `push` e per
`attachments/index` (`429`), 50.000 righe e 40 MB di indice allegati (`413`). I limiti per IP
valgono sul prefisso /64 per IPv6. Tutte le rotte dei repository, tranne l'eliminazione dei chunk,
hanno anche un tetto di 300 richieste al minuto per indirizzo (`[[ratelimits]]`, conteggio
approssimato e per sede Cloudflare, senza scritture su D1).

Cestino degli allegati: `DELETE …/chunks/:hash` scrive `deleted_at`; ricaricare il chunk o
ripubblicare un file che lo usa toglie il segno. Il cron delle 03:17 UTC elimina le righe segnate da
più di 30 giorni, tranne quelle ancora usate da un file. I file restano sul Drive di chi li ha caricati.

## Setup

```bash
cd cloudflare-hub
npm install

# 1. Crea il database D1 e incolla il database_id in wrangler.toml
npx wrangler d1 create archiview-hub

# 2. Applica le migrazioni di migrations/ (locale per wrangler dev, remoto per la produzione).
#    Sempre PRIMA del deploy. Una modifica allo schema è un file nuovo, numerato: mai toccare quelli già applicati.
npm run migrate:local
npm run migrate

# 3. Secret (NON committare). CREATE_SECRET va poi bakeato nel client.
npx wrangler secret put CREATE_SECRET
npx wrangler secret put PUSHER_APP_ID
npx wrangler secret put PUSHER_KEY
npx wrangler secret put PUSHER_SECRET
npx wrangler secret put PUSHER_CLUSTER

# 4a. Sviluppo locale
npm run dev            # http://localhost:8787
npm run realtime       # test del realtime: avvia da sé wrangler dev e un finto Pusher

# 4b. Deploy
npm run deploy
```

Per lo sviluppo locale i secret si mettono in `.dev.vars` (git-ignored):

```
CREATE_SECRET=dev-secret
PUSHER_APP_ID=...
PUSHER_KEY=...
PUSHER_SECRET=...
PUSHER_CLUSTER=eu
```

## Test di fumo

Con `npm run dev` attivo su un'altra shell:

```bash
node test/smoke.mjs http://localhost:8787 dev-secret
```

Copre: create → push v1 → pull → push concorrente (409) → invito, riscatto e revoca di un membro
(chiave revocata → 403) → indice allegati → limite di creazione.

`node test/e2e.mjs <url> dev-secret [cartella di --persist-to]`: con la cartella prova anche inviti
scaduti, membri di prima e versioni senza dati, modificando il D1 locale.

Statistiche dello scanner (validazione, 413, 429, nessuna lettura pubblica):

```bash
npm run scanner -- http://localhost:8787
```

## Note architetturali

- **Concorrenza**: il push fa `UPDATE … WHERE current_version = parentVersion`; 0 righe → 409.
  La scrittura dei blob è compensata (rollback dell'incremento) se fallisce.
- **Fast-path autofetch**: `?ifVersionNot=N` evita di leggere/decomprimere i blob quando
  il client è già aggiornato: la lettura D1 costa quasi nulla.
- **Allowlist URL chunk**: solo `drive.google.com`, `googleapis.com`, `*.usercontent.google.com`.
- **MD5**: serve solo a `body_md5` nella firma REST di Pusher; i Workers lo espongono in
  `crypto.subtle.digest`, anche se non è nello standard WebCrypto.
