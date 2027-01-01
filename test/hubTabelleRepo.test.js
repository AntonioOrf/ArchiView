const assert = require('assert');
const fs = require('fs');
const path = require('path');

const HUB = path.join(__dirname, '..', 'cloudflare-hub');
const cartella = path.join(HUB, 'migrations');

const sql = fs.readdirSync(cartella).filter((f) => f.endsWith('.sql')).sort()
  .map((f) => fs.readFileSync(path.join(cartella, f), 'utf8')).join('\n');
const conRepo = [...sql.matchAll(/CREATE TABLE(?: IF NOT EXISTS)? (\w+) \(([\s\S]*?)\n\);/g)]
  .filter(([, , corpo]) => /^\s*repo_id\b/m.test(corpo)).map(([, nome]) => nome);

const sorgente = fs.readFileSync(path.join(HUB, 'src', 'routes', 'repos.ts'), 'utf8');
const elencate = [...(/TABELLE_REPO = \[([^\]]*)\]/.exec(sorgente) || ['', ''])[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);

assert.ok(conRepo.length >= 6, 'le migrazioni devono contenere le tabelle dei repository');
assert.deepStrictEqual([...elencate].sort(), [...conRepo].sort(),
  'cancellare un repository deve svuotare tutte le tabelle che hanno repo_id');
console.log('✅ hubTabelleRepo: ok');
