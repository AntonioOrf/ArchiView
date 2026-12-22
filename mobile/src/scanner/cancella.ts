import { File } from 'expo-file-system';
import { filiDi, type PaginaScattata } from './lavora';
import { t } from '../lingua';
import { avviso } from '../ui/Avviso';

export function avvisaNonSalvate(n: number, errore: unknown, riprova: () => void, scarta: () => void) {
  console.error('[app] pagine non salvate', n, errore);
  const motivo = (errore as Error)?.message || String(errore);
  avviso(n === 1 ? t('1 pagina non salvata') : t('{n} pagine non salvate', { n }),
    t('{motivo}. Sono ancora in una memoria temporanea, che l\'app svuota: riprova subito, altrimenti si perdono.', { motivo }), [
      { text: t('Scarta'), style: 'destructive', onPress: scarta },
      { text: t('Riprova'), onPress: riprova }
    ]);
}

export function cancellaScattate(pagine: PaginaScattata[]) {
  for (const u of pagine.flatMap(filiDi)) {
    try { const f = new File(u); if (f.exists) f.delete(); } catch (e) { console.warn('[app] foto temporanea non eliminata', u, e); }
  }
}
