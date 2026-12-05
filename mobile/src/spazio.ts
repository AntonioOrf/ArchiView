import { t } from './lingua';

/** ponytail: peso fisso per pagina (pagina raddrizzata a 3000 px ~1,7–2 MB, più l'originale 4080×3060 tenuto fino all'invio); se sbaglia, media dei file in coda. */
export const PESO_FOTO = 8 * 1024 * 1024;
export const SOGLIA_FOTO = 150;

export const fotoRimaste = (byteLiberi: number) => Math.max(0, Math.floor(byteLiberi / PESO_FOTO));

export function avvisoSpazio(byteLiberi: number): string | null {
  if (!Number.isFinite(byteLiberi)) return null;
  const n = fotoRimaste(byteLiberi);
  if (n >= SOGLIA_FOTO) return null;
  return n === 0
    ? t('Il telefono è pieno: le pagine scansionate non si possono salvare. Libera spazio o invia le pagine in attesa.')
    : t('Sul telefono c\'è spazio per circa {n} foto. Libera spazio o invia le pagine in attesa.', { n });
}
