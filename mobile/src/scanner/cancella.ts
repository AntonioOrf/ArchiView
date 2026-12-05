import { File } from 'expo-file-system';
import { filiDi, type PaginaScattata } from './lavora';

export function cancellaScattate(pagine: PaginaScattata[]) {
  for (const u of pagine.flatMap(filiDi)) {
    try { const f = new File(u); if (f.exists) f.delete(); } catch (e) { console.warn('[app] foto temporanea non eliminata', u, e); }
  }
}
