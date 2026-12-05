import { requireNativeModule } from 'expo';

type Nativo = {
  raddrizza(sorgente: string, angoli: number[], latoMassimo: number, qualita: number): Promise<{ uri: string; width: number; height: number }>;
  riduci(sorgente: string, box: number[] | null): Promise<{ pixel: Uint8Array; larghezza: number; altezza: number }>;
  rifinisci(sorgente: string, angoli: number[]): Promise<number[]>;
  filtra(sorgente: string, filtro: string, dest: string, qualita: number): Promise<void>;
  miniatura(sorgente: string, dest: string, lato: number): Promise<void>;
  libera(): void;
  impronta(uri: string): Promise<{ sha256: string; byte: number }>;
  avviaInvio(titolo: string, testo: string, canaleInvio: string, canaleEsito: string): void;
  aggiornaInvio(titolo: string, testo: string, fatte: number, totali: number): void;
  fermaInvio(titolo: string | null, testo: string | null, ok: boolean): void;
};

export default requireNativeModule<Nativo>('Nativo');
