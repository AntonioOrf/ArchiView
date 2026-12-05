import type { SchedaScelta } from './scelta';

export type RigaSezione = {
  chiave: string;
  scelta: SchedaScelta;
  pagine: number;
  stato: 'telefono' | 'caricamento' | 'drive' | 'arrivato';
  partitoIl?: string;
  arrivatoIl?: string;
  parcheggiato?: string;
};

export type Sezione = { righe: RigaSezione[]; pagine: number };
export type SezioniInvio = { telefono: Sezione; viaggio: Sezione; pc: Sezione };

const chiaveScelta = (s: SchedaScelta) => (s.tipo === 'smistare' ? '' : s.id);
const somma = (righe: RigaSezione[]): Sezione => ({ righe, pagine: righe.reduce((n, r) => n + r.pagine, 0) });
const stessoGiorno = (iso: string | undefined, oggi: Date) => {
  const d = new Date(iso || '');
  return !Number.isNaN(d.getTime()) && d.getFullYear() === oggi.getFullYear() && d.getMonth() === oggi.getMonth() && d.getDate() === oggi.getDate();
};

export function sezioniInvio(righe: RigaSezione[], oggi: Date): SezioniInvio {
  const telefono = new Map<string, RigaSezione>();
  for (const r of righe) {
    if (r.stato !== 'telefono' && r.stato !== 'caricamento') continue;
    const k = chiaveScelta(r.scelta);
    const g = telefono.get(k);
    telefono.set(k, g ? { ...g, pagine: g.pagine + r.pagine } : { ...r, stato: 'telefono' });
  }
  return {
    telefono: somma([...telefono.values()]),
    viaggio: somma(righe.filter(r => r.stato === 'drive')),
    pc: somma(righe.filter(r => r.stato === 'arrivato' && stessoGiorno(r.arrivatoIl, oggi)))
  };
}
