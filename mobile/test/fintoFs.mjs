import { registerHooks } from 'node:module';

export const disco = new Map();
export const scritti = [];
let orologio = 1;

const percorso = x => (typeof x === 'string' ? x : x.uri);
const unisci = parti => parti.map(percorso).join('/');

class File {
  constructor(...parti) { this.uri = unisci(parti); }
  get name() { return this.uri.slice(this.uri.lastIndexOf('/') + 1); }
  get parentDirectory() { return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/'))); }
  get exists() { return disco.has(this.uri); }
  textSync() {
    if (!this.exists) throw new Error(`assente: ${this.uri}`);
    return disco.get(this.uri).testo;
  }
  writeSync(testo) {
    scritti.push(this.uri);
    disco.set(this.uri, { testo, ora: orologio++ });
  }
  info() {
    const v = disco.get(this.uri);
    return v ? { exists: true, md5: v.testo, size: v.testo.length || 1, modificationTime: v.ora } : { exists: false };
  }
  delete() { disco.delete(this.uri); }
  async copy(dest) { disco.set(dest.uri, { ...disco.get(this.uri), ora: orologio++ }); }
  moveSync(dest) {
    if (!this.exists) throw new Error(`assente: ${this.uri}`);
    disco.set(dest.uri, disco.get(this.uri));
    disco.delete(this.uri);
  }
  async move(dest) { this.moveSync(dest); }
}

const cartelle = new Set();

class Directory {
  constructor(...parti) { this.uri = unisci(parti); }
  get name() { return this.uri.slice(this.uri.lastIndexOf('/') + 1); }
  get exists() { return cartelle.has(this.uri); }
  create() { cartelle.add(this.uri); }
  delete() {
    for (const k of [...disco.keys()]) if (k.startsWith(`${this.uri}/`)) disco.delete(k);
    cartelle.delete(this.uri);
  }
  list() {
    const figlio = k => k.startsWith(`${this.uri}/`) && !k.slice(this.uri.length + 1).includes('/');
    return [...[...cartelle].filter(figlio).map(k => new Directory(k)), ...[...disco.keys()].filter(figlio).map(k => new File(k))];
  }
}

export function svuotaDisco() {
  disco.clear();
  cartelle.clear();
  scritti.length = 0;
}

globalThis.fintoFs = { File, Directory, Paths: { document: 'file:///files', cache: 'file:///cache' } };

export function fingi(moduli) {
  const finti = { 'expo-file-system': 'export const { File, Directory, Paths } = globalThis.fintoFs;', ...moduli };
  registerHooks({
    resolve(spec, ctx, next) {
      if (spec in finti) return { url: 'data:text/javascript,' + encodeURIComponent(finti[spec]), shortCircuit: true };
      return next(spec, ctx);
    }
  });
}

export const NATIVI = {
  'expo-crypto': 'export const randomUUID = () => globalThis.crypto.randomUUID();',
  '@infinitered/react-native-mlkit-text-recognition': 'export const recognizeText = async () => ({});',
  './immagini': 'export const dividiImmagine = async () => ({}); export const filtrata = async () => {};'
};
