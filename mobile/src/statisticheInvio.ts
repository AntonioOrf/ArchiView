import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { leggiJson, scriviJson } from './fileJson';
import { versioneApp } from './aggiornaApp';
import { etichetta, type PaginaStat } from './statistiche';
import type { Impostazioni } from './coda';

const MASSIMO = 1000;
const GRUPPO = 100;
const GIRI = 10;

const fileStat = () => new File(Paths.document, 'statistiche.json');

function leggiCoda(): PaginaStat[] {
  try {
    const v = leggiJson(fileStat());
    return Array.isArray(v) ? v : [];
  } catch (e) {
    console.warn('[statistiche] coda illeggibile, riparto vuota', e);
    return [];
  }
}

export function accoda(pagine: PaginaStat[]): void {
  if (!pagine.length) return;
  scriviJson(fileStat(), [...leggiCoda(), ...pagine].slice(-MASSIMO));
}

export function svuota(): void {
  try {
    const f = fileStat();
    if (f.exists) f.delete();
  } catch (e) {
    console.warn('[statistiche] coda non svuotata', e);
  }
}

async function posta(url: string, imp: Impostazioni, pagine: PaginaStat[]): Promise<number> {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), 20000);
  try {
    const k = Platform.constants as { Brand?: string; Model?: string };
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: imp.idAnonimo,
        app: etichetta(versioneApp() || '?'),
        android: etichetta(String(Platform.Version)),
        telefono: etichetta(`${k.Brand ?? ''} ${k.Model ?? ''}`.trim()),
        pagine
      }),
      signal: c.signal
    });
    return r.status;
  } finally {
    clearTimeout(timer);
  }
}

export async function inviaStatistiche(imp: Impostazioni): Promise<void> {
  const base = process.env.EXPO_PUBLIC_HUB_URL;
  if (!imp.aiutaScanner || !imp.idAnonimo || !base) return;
  try {
    const url = `${base.replace(/\/+$/, '')}/api/scanner/statistiche`;
    let gruppo = GRUPPO;
    for (let giro = 0; giro < GIRI; giro++) {
      const coda = leggiCoda();
      if (!coda.length) return;
      const n = Math.min(gruppo, coda.length);
      const stato = await posta(url, imp, coda.slice(0, n));
      if (stato === 413 && n > 1) { gruppo = Math.ceil(n / 2); continue; }
      if (stato !== 200 && stato !== 400) { console.warn('[statistiche] invio rimandato, risposta', stato); return; }
      scriviJson(fileStat(), leggiCoda().slice(n));
      if (stato === 400) { console.warn('[statistiche] gruppo scartato, l\'Hub non lo accetta'); return; }
    }
  } catch (e) {
    console.warn('[statistiche] invio non riuscito, riprovo più tardi', e);
  }
}
