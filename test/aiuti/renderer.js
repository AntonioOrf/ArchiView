const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RADICE = path.join(__dirname, '..', '..', 'out', 'renderer', 'js');

function estrai(sorgente, nome, file) {
  let inizio = sorgente.indexOf(`window.${nome} = function`);
  const costante = inizio === -1;
  if (costante) inizio = sorgente.indexOf(`const ${nome} = {`);
  assert.notStrictEqual(inizio, -1, `${nome} non trovata in out/renderer/js/${file}: estrazione da aggiornare`);
  let i = sorgente.indexOf('{', inizio);
  let livello = 0;
  for (; i < sorgente.length; i++) {
    if (sorgente[i] === '{') livello++;
    else if (sorgente[i] === '}' && --livello === 0) break;
  }
  assert.ok(livello === 0 && i < sorgente.length, `Corpo di ${nome} non bilanciato in ${file}`);
  const blocco = sorgente.substring(inizio, i + 1) + ';';
  return costante ? `${blocco}\nwindow.${nome} = ${nome};` : blocco;
}

function caricaDalRenderer(richieste, finestra = {}) {
  const blocchi = Object.entries(richieste).flatMap(([file, nomi]) => {
    const sorgente = fs.readFileSync(path.join(RADICE, file), 'utf8');
    return nomi.map((nome) => estrai(sorgente, nome, file));
  });
  new Function('window', blocchi.join('\n'))(finestra);
  return finestra;
}

module.exports = { caricaDalRenderer };
