import { useEffect, useState } from 'react';
import { Asset } from 'expo-asset';
import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';
import { t } from '../lingua';

export type Copia = 'mirino' | 'foto';

const caricati = new Map<string, Promise<TensorflowModel>>();

export function caricaModelloBordi(gpu: boolean, copia: Copia): Promise<TensorflowModel> {
  const chiave = `${copia}-${gpu}`;
  let p = caricati.get(chiave);
  if (!p) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    p = Asset.fromModule(require('../../assets/modelli/bordi.tflite')).downloadAsync()
      .then(a => loadTensorflowModel({ url: a.localUri ?? a.uri }, gpu ? ['android-gpu'] : []));
    p.catch(() => caricati.delete(chiave));
    caricati.set(chiave, p);
  }
  return p;
}

export function precaricaModelliBordi() {
  for (const copia of ['mirino', 'foto'] as const) caricaModelloBordi(false, copia).catch(e => console.warn('[scanner] modello non precaricato', copia, e));
}

type Stato = { chiave: string; model?: TensorflowModel; errore?: string };

export function useModelloBordi(gpu: boolean, copia: Copia): { model?: TensorflowModel; errore?: string } {
  const chiave = `${copia}-${gpu}`;
  const [stato, setStato] = useState<Stato | null>(null);

  useEffect(() => {
    let annullato = false;
    caricaModelloBordi(gpu, copia)
      .then(model => { if (!annullato) setStato({ chiave, model }); })
      .catch(e => { if (!annullato) setStato({ chiave, errore: t('Modello non caricato: {motivo}', { motivo: e?.message || String(e) }) }); });
    return () => { annullato = true; };
  }, [gpu, copia, chiave]);

  return stato && stato.chiave === chiave ? { model: stato.model, errore: stato.errore } : {};
}
