import * as path from 'path';
const Model = require('../../shared/model');
import { normalizza } from './testo';

const FILE_DATABASE = 'database_manoscritti.json';
const MAX_RIGHE = 2000;
const CONTESTO = 80;
const PASSO_CESSIONE = 500;

const RE_PAROLA = /[\p{L}\p{M}\p{N}()[\]]+/gu;
const RE_IN_LINEA = /<\/?(?:b|strong|i|em|u|s|sub|sup|span|mark|a|font)\b[^>]*>/gi;
const RE_PAGINA_OCR = /<p\b[^>]*\bclass="[^"]*\bocr-pagina\b[^"]*"[^>]*>.*?<\/p>/gis;
const RE_GIA_NORMALE = /^[a-ik-uw-z0-9]+$/;
const ENTITA: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

type RichiestaConcordanza = { testo: string; inizio?: boolean };
type RigaConcordanza = { schedaId: string; carta: number; pagina: number; salto: number; prima: string; parola: string; dopo: string };
type EsitoConcordanza = { righe: RigaConcordanza[]; totale: number; schede: number };

type Unita = { schedaId: string; carta: number; pagina: number; testo: string; norm: string };
type Parola = { da: number; a: number; norm: string };
type FsLike = {
  stat(p: string): Promise<{ mtimeMs: number; size: number }>;
  readFile(p: string, enc: 'utf8'): Promise<string>;
};

function testoDiCarta(html: any): string {
  return String(html || '')
    .replace(RE_PAGINA_OCR, ' ')
    .replace(RE_IN_LINEA, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g, e => ENTITA[e])
    .replace(/\s+/g, ' ')
    .trim();
}

function parole(testo: string): Parola[] {
  const out: Parola[] = [];
  for (const m of testo.matchAll(RE_PAROLA)) {
    let t = m[0];
    let da = m.index;
    while (/^[)\]]/.test(t) || (/^[([]/.test(t) && !/[)\]]/.test(t))) { t = t.slice(1); da++; }
    while (/[([]$/.test(t) || (/[)\]]$/.test(t) && !/[([]/.test(t))) t = t.slice(0, -1);
    if (!/[\p{L}\p{N}]/u.test(t)) continue;
    const minuscola = t.toLowerCase();
    out.push({ da, a: da + t.length, norm: RE_GIA_NORMALE.test(minuscola) ? minuscola : normalizza(t) });
  }
  return out;
}

function unitaDi(m: any): Unita[] {
  const out: Unita[] = [];
  const aggiungi = (carta: number, pagina: number, html: any) => {
    const testo = testoDiCarta(html);
    if (testo) out.push({ schedaId: String(m.id), carta, pagina, testo, norm: normalizza(testo) });
  };
  const allegati = Array.isArray(m.allegati) ? m.allegati : [];
  allegati.forEach((a: any, i: number) => {
    if (!a) return;
    if (a.tipo === 'pdf' && Array.isArray(a.pagine)) a.pagine.forEach((p: any, k: number) => aggiungi(i, k + 1, p));
    else aggiungi(i, 0, a.trascrizione);
  });
  if (!out.length) aggiungi(0, 0, m.trascrizione);
  return out;
}

function occorrenzePrima(testo: string, parola: string, fino: number): number {
  let n = 0;
  for (let i = testo.indexOf(parola); i !== -1 && i < fino; i = testo.indexOf(parola, i + 1)) n++;
  return n;
}

function riga(u: Unita, da: number, a: number): RigaConcordanza {
  const parola = u.testo.slice(da, a);
  let inizio = Math.max(0, da - CONTESTO);
  let fine = Math.min(u.testo.length, a + CONTESTO);
  if (inizio > 0) inizio = Math.min(da, u.testo.indexOf(' ', inizio) + 1 || da);
  if (fine < u.testo.length) fine = Math.max(a, u.testo.lastIndexOf(' ', fine));
  return {
    schedaId: u.schedaId, carta: u.carta, pagina: u.pagina, salto: occorrenzePrima(u.testo, parola, da),
    prima: u.testo.slice(inizio, da).trimEnd(), parola, dopo: u.testo.slice(a, fine).trimStart()
  };
}

class Concordanza {
  private fs: FsLike;
  private cache: { file: string; mtimeMs: number; size: number; unita: Unita[] } | null = null;

  constructor(fs: FsLike) {
    this.fs = fs;
  }

  private async unita(percorso: string): Promise<Unita[]> {
    const file = path.join(percorso, FILE_DATABASE);
    const st = await this.fs.stat(file);
    const c = this.cache;
    if (c && c.file === file && c.mtimeMs === st.mtimeMs && c.size === st.size) return c.unita;
    const { db } = Model.migraDatabase(JSON.parse(await this.fs.readFile(file, 'utf8')));
    const unita: Unita[] = [];
    for (const m of Array.isArray(db.manoscritti) ? db.manoscritti : []) {
      if (m && m.id !== undefined && m.id !== null) unita.push(...unitaDi(m));
    }
    this.cache = { file, mtimeMs: st.mtimeMs, size: st.size, unita };
    return unita;
  }

  async cerca(percorso: string, q: RichiestaConcordanza): Promise<EsitoConcordanza> {
    const cercate = parole(String((q && q.testo) || '').slice(0, 200)).map(p => p.norm);
    const esito: EsitoConcordanza = { righe: [], totale: 0, schede: 0 };
    if (!cercate.length) return esito;
    const ultima = cercate.length - 1;
    const schede = new Set<string>();
    let viste = 0;
    for (const u of await this.unita(percorso)) {
      if (++viste % PASSO_CESSIONE === 0) await new Promise(r => setImmediate(r));
      if (!u.norm.includes(cercate[0])) continue;
      const lista = parole(u.testo);
      for (let i = 0; i + ultima < lista.length; i++) {
        const torna = cercate.every((c, j) => j === ultima && q.inizio ? lista[i + j].norm.startsWith(c) : lista[i + j].norm === c);
        if (!torna) continue;
        esito.totale++;
        schede.add(u.schedaId);
        if (esito.righe.length < MAX_RIGHE) esito.righe.push(riga(u, lista[i].da, lista[i + ultima].a));
      }
    }
    esito.schede = schede.size;
    return esito;
  }
}

export { Concordanza, testoDiCarta, parole };
export type { RichiestaConcordanza, EsitoConcordanza };
