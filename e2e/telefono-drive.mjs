import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import '../mobile/test/ts.mjs';

const finti = {
  'expo-file-system': `
    export const UploadType = { BINARY_CONTENT: 0 };
    export const File = { downloadFileAsync: async (url, dest, { headers, signal }) => {
      const r = await fetch(url, { headers, signal });
      if (!r.ok) throw new Error('download_' + r.status);
      dest.byte = Buffer.from(await r.arrayBuffer());
    } };`,
  './accesso': 'export const tokenDrive = async () => process.env.TOKEN_TELEFONO; export const scartaToken = async () => {};',
};

registerHooks({
  resolve(spec, ctx, next) {
    if (spec in finti) return { url: 'data:text/javascript,' + encodeURIComponent(finti[spec]), shortCircuit: true };
    return next(spec, ctx);
  }
});

const drive = await import('../mobile/src/drive.ts');
const { azione, archivio, lotto, pagine, copia } = JSON.parse(process.env.LAVORO_TELEFONO);

const file = (byte) => ({
  upload: async (url, { httpMethod, headers, signal }) => {
    const r = await fetch(url, { method: httpMethod, headers, body: byte, signal });
    return { status: r.status, body: await r.text() };
  }
});

const azioni = {
  async invia() {
    const byte = new Map(pagine.map(p => [p.file, Buffer.from(p.base64, 'base64')]));
    const completo = { ...lotto, pagine: pagine.map(p => ({
      file: p.file, modalita: 'documento', etichetta: p.etichetta,
      byte: byte.get(p.file).length, sha256: createHash('sha256').update(byte.get(p.file)).digest('hex')
    })) };
    const archivi = await drive.elencaArchivi();
    const config = await drive.scaricaConfig(archivio);
    for (let giro = 0; giro < 2; giro++) await drive.inviaLotto(completo, nome => file(byte.get(nome)));
    return { visto: archivi.includes(archivio), schede: config.schede.map(s => s.segnatura), inViaggio: (await drive.lottiSuDrive()).has(lotto.id) };
  },

  async stato() {
    return { inViaggio: (await drive.lottiSuDrive()).has(lotto.id) };
  },

  async copia() {
    const voce = (nome, testo) => {
      const byte = Buffer.from(testo);
      return { nome, file: file(byte), md5: createHash('md5').update(byte).digest('hex'), byte: byte.length };
    };
    const leggi = async () => {
      const trovata = (await drive.elencaCopie()).find(c => c.nome === copia);
      if (!trovata) return null;
      const out = {};
      for (const f of trovata.file) {
        const dest = {};
        await drive.scaricaIn(f.id, dest);
        out[f.nome] = dest.byte.toString();
      }
      return out;
    };
    await drive.specchia(copia, [voce('a.txt', 'uno'), voce('b.txt', 'due')]);
    const prima = await leggi();
    await drive.specchia(copia, [voce('a.txt', 'uno cambiato')]);
    const dopo = await leggi();
    await drive.eliminaCopia(copia);
    return { prima, dopo, eliminata: await leggi() };
  }
};

console.log('ESITO ' + JSON.stringify(await azioni[azione]()));
