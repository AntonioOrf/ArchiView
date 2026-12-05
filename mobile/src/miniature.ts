import { Directory, File, Paths } from 'expo-file-system';
import Nativo from '../modules/nativo';
import { nomeMiniatura } from './nomeMiniatura';

const LATO = 400;
const GIORNI_MAX = 30;

const cartella = () => new Directory(Paths.cache, 'miniature');
const pronte = new Set<string>();
const inCorso = new Map<string, Promise<void>>();
let coda: Promise<unknown> = Promise.resolve();

export function uriMiniatura(uri: string): string {
  return new File(cartella(), nomeMiniatura(uri)).uri;
}

export function miniaturaPronta(uri: string): boolean {
  const nome = nomeMiniatura(uri);
  if (pronte.has(nome)) return true;
  if (!new File(cartella(), nome).exists) return false;
  pronte.add(nome);
  return true;
}

export function dimenticaMiniatura(uri: string): void {
  pronte.delete(nomeMiniatura(uri));
}

export function generaMiniatura(uri: string): Promise<void> {
  const nome = nomeMiniatura(uri);
  const esistente = inCorso.get(nome);
  if (esistente) return esistente;
  const p = coda.then(async () => {
    if (pronte.has(nome)) return;
    cartella().create({ intermediates: true, idempotent: true });
    const dest = new File(cartella(), nome);
    if (!dest.exists) await Nativo.miniatura(uri, dest.uri, LATO);
    pronte.add(nome);
  });
  const fine = p.finally(() => { inCorso.delete(nome); });
  inCorso.set(nome, fine);
  coda = fine.catch(() => undefined);
  return fine;
}

// ponytail: le miniature di pagine eliminate restano fino a 30 giorni.
export function pulisciMiniature(): void {
  const dir = cartella();
  if (!dir.exists) return;
  const limite = Date.now() - GIORNI_MAX * 86400000;
  for (const f of dir.list()) {
    if (f instanceof File && (f.modificationTime ?? 0) < limite) f.delete();
  }
}
