import type { Pagina } from './contratto';
import type { Filtro } from './filtri';

export type OcrLotto = { sha: string; testo: string; corretto?: true };

export const ocrLottoAggiornato = (o: OcrLotto | undefined, sha: string) => !!o && (!!o.corretto || o.sha === sha);

export function paginaManifest(pg: Pagina, limiteTesto: number, filtro?: Filtro, ocr?: OcrLotto): Pagina {
  const { filtro: _f, testo: _t, ...resto } = pg;
  const testo = ocr && ocrLottoAggiornato(ocr, pg.sha256) ? ocr.testo.slice(0, limiteTesto) : '';
  return { ...resto, ...(filtro ? { filtro } : {}), ...(testo.trim() ? { testo } : {}) };
}
