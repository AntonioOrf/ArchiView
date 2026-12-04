import { useEffect, useState } from 'react';
import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';

type Stato = { gpu: boolean; model?: TensorflowModel; errore?: string };

export function useModelloBordi(gpu: boolean): { model?: TensorflowModel; errore?: string } {
  const [stato, setStato] = useState<Stato | null>(null);

  useEffect(() => {
    let annullato = false;
    let caricato: TensorflowModel | null = null;
    const libera = (m: TensorflowModel) => (m as unknown as { dispose?: () => void }).dispose?.();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loadTensorflowModel(require('../../assets/modelli/bordi.tflite'), gpu ? ['android-gpu'] : [])
      .then(model => {
        if (annullato) { libera(model); return; }
        caricato = model;
        setStato({ gpu, model });
      })
      .catch(e => { if (!annullato) setStato({ gpu, errore: `Modello non caricato: ${e?.message || String(e)}` }); });
    return () => {
      annullato = true;
      if (caricato) libera(caricato);
    };
  }, [gpu]);

  return stato && stato.gpu === gpu ? { model: stato.model, errore: stato.errore } : {};
}
