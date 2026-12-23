const fs = require('fs');
const path = require('path');
const assert = require('assert');
const Model = require('../out/shared/model');

const radice = path.join(__dirname, '..', 'assets', 'tutorial_workspace');
const db = JSON.parse(fs.readFileSync(path.join(radice, 'database_manoscritti.json'), 'utf8'));
const BASE = ['id', 'tipoDocumento', 'cartella', 'segnatura', 'titolo', 'tags', 'allegati', 'trascrizione'];

console.log('Running archivioTutorial tests...');
assert.ok(db.manoscritti.length > 0, 'nessuna scheda d\'esempio');
for (const m of db.manoscritti) {
  const modello = Model.modelloPredefinito(m.tipoDocumento);
  assert.ok(modello, `modello sconosciuto: ${m.tipoDocumento}`);
  const estranei = Object.keys(m).filter(k => !BASE.includes(k) && !modello.campi.includes(k));
  assert.deepStrictEqual(estranei, [], `campi fuori dal modello ${m.tipoDocumento}`);
  assert.ok(m.allegati.length > 0, 'scheda senza allegati');
  for (const a of m.allegati) assert.ok(fs.existsSync(path.join(radice, 'allegati_manoscritti', a.nome)), `manca ${a.nome}`);
  assert.ok(m.trascrizione.replace(/<[^>]*>/g, '').trim(), 'trascrizione vuota');
  assert.strictEqual(m.allegati[0].trascrizione, m.trascrizione, 'la trascrizione deve stare in allegati[0]');
}
console.log('Tutti i test archivioTutorial passati con successo!');
