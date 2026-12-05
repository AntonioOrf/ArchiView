import { requireNativeModule } from 'expo-modules-core';

type Nativo = {
  raddrizza(sorgente: string, angoli: number[], latoMassimo: number, qualita: number): Promise<{ uri: string; width: number; height: number }>;
  riduci(sorgente: string, box: number[] | null): Promise<{ pixel: Uint8Array; larghezza: number; altezza: number }>;
  rifinisci(sorgente: string, angoli: number[]): Promise<number[]>;
  filtra(sorgente: string, filtro: string, dest: string, qualita: number): Promise<void>;
  miniatura(sorgente: string, dest: string, lato: number): Promise<void>;
  libera(): void;
  impronta(uri: string): Promise<{ sha256: string; byte: number }>;
};

export default requireNativeModule<Nativo>('Nativo');
