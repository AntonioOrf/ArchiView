export type StatoRipartenza = {
  eraInLinea: boolean;
  inLinea: boolean;
  suWifi: boolean;
  pagine: number;
  inCorso: boolean;
  via: 'drive' | 'wifi';
  driveOk: boolean;
  abbinato: boolean;
};

export function deveRipartire(s: StatoRipartenza): boolean {
  return !s.eraInLinea && s.inLinea && s.suWifi && s.pagine > 0 && !s.inCorso && (s.via === 'wifi' ? s.abbinato : s.driveOk);
}
