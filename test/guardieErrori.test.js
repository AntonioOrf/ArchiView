const assert = require('assert');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { installaGuardieErrori } = require('../out/main/guardieErrori');

const pausa = () => new Promise((r) => setTimeout(r, 20));

(async () => {
  console.log('Running guardieErrori tests...');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-guardie-'));
  const errVero = console.error;
  console.error = () => {};
  try {
    const file = path.join(dir, 'logs', 'errori.log');
    const processo = new EventEmitter();
    const app = Object.assign(new EventEmitter(), { isReady: () => pronta });
    let pronta = false;
    let risposta = 0;
    const avvisi = [];
    const dialog = {
      showErrorBox: (titolo, testo) => avvisi.push(['box', testo]),
      showMessageBox: async (...a) => { avvisi.push(['messaggio', a.at(-1)]); return { response: risposta }; }
    };
    const azioni = [];
    const wc = { getURL: () => 'app://archiview/index.html' };
    const finestra = { webContents: wc, isDestroyed: () => false, reload: () => azioni.push('ricarica'), destroy: () => azioni.push('chiudi') };
    installaGuardieErrori({ app, dialog, file, principale: () => finestra, processo });
    const log = () => fs.readFileSync(file, 'utf8');

    processo.emit('uncaughtException', new Error('avvio rotto'));
    assert.strictEqual(avvisi[0][0], 'box', 'prima che l\'app sia pronta si vede comunque un errore');
    pronta = true;
    processo.emit('uncaughtException', new Error('guasto di mario@example.org'));
    processo.emit('uncaughtException', new Error('secondo guasto'));
    await pausa();
    assert.strictEqual(avvisi.length, 2, 'un solo avviso per sessione');
    assert.ok(avvisi[1][1].detail.includes(file));
    assert.match(log(), /avvio rotto[\s\S]*guasto di <email>[\s\S]*secondo guasto/);
    console.log('✅ Test 1: le eccezioni finiscono nel log, con un solo avviso.');

    processo.emit('unhandledRejection', new Error('promessa persa'));
    processo.emit('unhandledRejection', undefined);
    await pausa();
    assert.match(log(), /promessa persa/);
    assert.strictEqual(avvisi.length, 2, 'una promessa senza gestore si registra e basta');
    console.log('✅ Test 2: le promesse respinte finiscono nel log.');

    app.emit('render-process-gone', {}, wc, { reason: 'clean-exit', exitCode: 0 });
    app.emit('render-process-gone', {}, { getURL: () => 'av-pdf://host' }, { reason: 'crashed', exitCode: 1 });
    await pausa();
    assert.strictEqual(avvisi.length, 2, 'uscita regolare o finestra di servizio: nessun avviso');
    assert.match(log(), /av-pdf:\/\/host/);
    app.emit('render-process-gone', {}, wc, { reason: 'oom', exitCode: 5 });
    await pausa();
    risposta = 1;
    app.emit('render-process-gone', {}, wc, { reason: 'crashed', exitCode: 5 });
    await pausa();
    assert.deepStrictEqual(azioni, ['ricarica', 'chiudi']);
    assert.match(log(), /oom/);
    console.log('✅ Test 3: finestra principale caduta: ricarica o chiudi.');
    console.log('Tutti i test guardieErrori passati con successo!');
  } finally {
    console.error = errVero;
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
