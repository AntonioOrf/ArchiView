import * as http from 'http';
import * as os from 'os';
import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import { pipeline } from 'stream/promises';
const ScannerLotto = require('../../shared/scannerLotto');
import { riceviLotti, sorgenteCartella, MAX_BYTE_MANIFEST } from './arrivoLotti';

const MAX_LOTTI_STAGING = 20;
const MAX_BYTE_STAGING = 10 * 1024 * 1024 * 1024;

export interface OpzioniWifi {
  cartellaArrivo: string;
  cartellaTemp: string;
  cartellaAssegnati?: string;
  cartellaStaging: string;
  archivio: string;
  token?: string;
  porta?: number;
  maxLotti?: number;
  maxByte?: number;
  parcheggio?: { cartella: string; temp: string };
  onLotto?: (id: string, parcheggiato: boolean) => void;
}

export interface ServerWifi {
  porta: number;
  token: string;
  ferma(): Promise<void>;
}

function rangoLan(ip: string): number {
  const [a, b] = ip.split('.').map(Number);
  if (a === 192 && b === 168) return 0;
  if (a === 10) return 1;
  if (a === 172 && b >= 16 && b <= 31) return 2;
  return 3;
}

function indirizziLan(schedeRete: Record<string, any[] | undefined> = os.networkInterfaces()): string[] {
  const out: string[] = [];
  for (const schede of Object.values(schedeRete)) {
    for (const s of schede || []) if (s.family === 'IPv4' && !s.internal) out.push(s.address);
  }
  return out.sort((x, y) => rangoLan(x) - rangoLan(y));
}

function urlAbbinamento(host: string, porta: number, token: string): string {
  return `archiview-scanner://abbina?h=${encodeURIComponent(host)}&p=${porta}&t=${token}`;
}

function rispondi(res: any, stato: number, corpo?: any) {
  if (corpo === undefined) { res.writeHead(stato); res.end(); return; }
  res.writeHead(stato, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(corpo));
}

function tokenValido(header: unknown, token: string): boolean {
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function avviaServerWifi(o: OpzioniWifi): Promise<ServerWifi> {
  const token = typeof o.token === 'string' && /^[0-9a-f]{64}$/.test(o.token) ? o.token : crypto.randomBytes(32).toString('hex');
  let catena: Promise<any> = Promise.resolve();
  const maxLotti = o.maxLotti ?? MAX_LOTTI_STAGING;
  const maxByte = o.maxByte ?? MAX_BYTE_STAGING;
  const staging = new Map<string, Map<string, number>>();
  let byteInVolo = 0;

  function byteOccupati(): number {
    let totale = byteInVolo;
    for (const pagine of staging.values()) for (const b of pagine.values()) totale += b;
    return totale;
  }

  async function ricevi(id: string): Promise<{ stato: number; corpo?: any }> {
    let esito = await riceviLotti({
      sorgente: sorgenteCartella(o.cartellaStaging, id),
      cartellaArrivo: o.cartellaArrivo,
      cartellaTemp: o.cartellaTemp,
      cartellaAssegnati: o.cartellaAssegnati,
      archivio: o.archivio
    });
    const arrivato = () => esito.ricevuti.includes(id) || esito.giaPresenti.includes(id);
    if (arrivato()) {
      if (o.onLotto) o.onLotto(id, false);
      return { stato: 201 };
    }
    if (o.parcheggio && esito.altroArchivio.includes(id)) {
      esito = await riceviLotti({
        sorgente: sorgenteCartella(o.cartellaStaging, id),
        cartellaArrivo: o.parcheggio.cartella,
        cartellaTemp: o.parcheggio.temp
      });
      if (arrivato()) {
        if (o.onLotto) o.onLotto(id, true);
        return { stato: 201, corpo: { parcheggiato: true } };
      }
    }
    await fsp.rm(path.join(o.cartellaStaging, id), { recursive: true, force: true });
    const codici = esito.falliti.map((f: any) => f.codice).concat(esito.altroArchivio.map(() => 'altro_archivio'));
    return { stato: 422, corpo: { falliti: codici } };
  }

  async function gestisci(req: any, res: any) {
    if (!tokenValido(req.headers.authorization, token)) return rispondi(res, 401);
    if (req.method === 'GET' && req.url === '/ping') return rispondi(res, 200, { archivio: o.archivio });
    const m = /^\/lotti\/([^/?#]+)\/([^/?#]+)$/.exec(req.url || '');
    if (req.method !== 'PUT' || !m) return rispondi(res, 404);
    const [, id, file] = m;
    const manifest = file === ScannerLotto.NOME_MANIFEST;
    if (!ScannerLotto.idValido(id) || !(manifest || ScannerLotto.nomeFileValido(file))) return rispondi(res, 400);
    const byte = Number(req.headers['content-length']);
    const tetto = manifest ? MAX_BYTE_MANIFEST : ScannerLotto.LIMITI.byte;
    if (!Number.isInteger(byte) || byte < 1) return rispondi(res, 411);
    if (byte > tetto) return rispondi(res, 413);

    if (!staging.has(id) && staging.size >= maxLotti) return rispondi(res, 507);
    if (!manifest && byteOccupati() + byte > maxByte) return rispondi(res, 507);

    const pagine = staging.get(id) || new Map<string, number>();
    staging.set(id, pagine);
    byteInVolo += byte;
    const dir = path.join(o.cartellaStaging, id);
    const parziale = path.join(dir, file + '.' + crypto.randomBytes(4).toString('hex') + '.part');
    try {
      await fsp.mkdir(dir, { recursive: true });
      await pipeline(req, fs.createWriteStream(parziale));
      const st = await fsp.stat(parziale);
      if (st.size !== byte) throw new Error('corpo_troncato');
      await fsp.rename(parziale, path.join(dir, file));
      pagine.set(file, byte);
    } catch (e) {
      await fsp.rm(parziale, { force: true }).catch(() => {});
      throw e;
    } finally {
      byteInVolo -= byte;
    }
    if (!manifest) return rispondi(res, 204);
    const esito = await (catena = catena.catch(() => {}).then(() => ricevi(id)));
    if (!fs.existsSync(dir)) staging.delete(id);
    return rispondi(res, esito.stato, esito.corpo);
  }

  await fsp.rm(o.cartellaStaging, { recursive: true, force: true });
  const server = http.createServer((req: any, res: any) => {
    gestisci(req, res).catch((e: any) => {
      console.error('[scanner-wifi] richiesta fallita:', e && e.message);
      if (!res.headersSent) rispondi(res, 500); else res.destroy();
    });
  });
  const ascolta = (porta: number) => new Promise<void>((ok, ko) => {
    server.once('error', ko);
    server.listen(porta, '0.0.0.0', () => { server.off('error', ko); ok(); });
  });
  const voluta = Number.isInteger(o.porta) && (o.porta as number) > 1023 && (o.porta as number) < 65536 ? o.porta as number : 0;
  try {
    await ascolta(voluta);
  } catch (e: any) {
    if (!voluta || !e || e.code !== 'EADDRINUSE') throw e;
    await ascolta(0);
  }

  return {
    porta: (server.address() as import('net').AddressInfo).port,
    token,
    async ferma() {
      server.closeAllConnections?.();
      await new Promise<void>(ok => server.close(() => ok()));
      await fsp.rm(o.cartellaStaging, { recursive: true, force: true }).catch(() => {});
    }
  };
}

export { avviaServerWifi, indirizziLan, urlAbbinamento };
