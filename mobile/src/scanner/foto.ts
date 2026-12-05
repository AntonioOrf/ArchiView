import type { TensorflowModel } from 'react-native-fast-tflite';
import { convesso, type Angoli } from './bordi';
import { P_PAGINA } from './autoscatto';
import { leggiUscita } from './rete';

export const MARGINE_ZOOM = 0.15;
export const SPOSTAMENTO_ZOOM = 0.05;
export const LATO_MINIMO_ZOOM = 32;

export type NativoFoto = {
  riduci(sorgente: string, box: number[] | null): Promise<{ pixel: Uint8Array; larghezza: number; altezza: number }>;
  rifinisci(sorgente: string, angoli: number[]): Promise<number[]>;
};

export function rettangoloZoom(p: Angoli, larghezza: number, altezza: number, margine = MARGINE_ZOOM): number[] | null {
  const xs = [p[0], p[2], p[4], p[6]], ys = [p[1], p[3], p[5], p[7]];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = x1 - x0, h = y1 - y0;
  const px = [Math.max(0, x0 - margine * w) * larghezza, Math.max(0, y0 - margine * h) * altezza, Math.min(1, x1 + margine * w) * larghezza, Math.min(1, y1 + margine * h) * altezza].map(Math.round);
  if (px[2] - px[0] < LATO_MINIMO_ZOOM || px[3] - px[1] < LATO_MINIMO_ZOOM) return null;
  return [px[0] / larghezza, px[1] / altezza, px[2] / larghezza, px[3] / altezza];
}

export function dalRitaglio(q: Angoli, box: number[]): Angoli {
  return q.map((v, i) => i % 2 === 0 ? box[0] + v * (box[2] - box[0]) : box[1] + v * (box[3] - box[1]));
}

export function scartoMassimo(a: Angoli, b: Angoli, larghezza: number, altezza: number): number {
  let m = 0;
  for (let i = 0; i < 4; i++) m = Math.max(m, Math.hypot((a[2 * i] - b[2 * i]) * larghezza, (a[2 * i + 1] - b[2 * i + 1]) * altezza));
  return m / Math.hypot(larghezza, altezza);
}

export function scartoEtichetta(a: Angoli, etichetta: Angoli, larghezza: number, altezza: number): number {
  const punti = [0, 1, 2, 3].map(i => [etichetta[2 * i], etichetta[2 * i + 1]]);
  let m = Infinity;
  for (const verso of [punti, [...punti].reverse()]) {
    for (let k = 0; k < 4; k++) m = Math.min(m, scartoMassimo(a, [0, 1, 2, 3].flatMap(i => verso[(i + k) % 4]), larghezza, altezza));
  }
  return m;
}

export function tieniZoom(p: Angoli, q: Angoli, larghezza: number, altezza: number): Angoli {
  return convesso(q) && scartoMassimo(q, p, larghezza, altezza) <= SPOSTAMENTO_ZOOM ? q : p;
}

function leggi(model: TensorflowModel, pixel: Uint8Array): { angoli: Angoli; p: number } {
  const iCoord = model.outputs.findIndex(o => o.shape[o.shape.length - 1] === 8);
  const out = model.runSync([pixel.buffer as ArrayBuffer]);
  return leggiUscita(new Float32Array(out[iCoord]), new Float32Array(out[iCoord === 0 ? 1 : 0])[0]);
}

export type EsitoFoto = {
  angoli: Angoli | null;
  p: number;
  rete: Angoli;
  zoom: Angoli;
  larghezza: number;
  altezza: number;
  luce: number;
  ms: { riduci: number; rete: number; zoom: number; rifinisci: number };
};

export async function angoliFoto(nativo: NativoFoto, model: TensorflowModel, uri: string): Promise<EsitoFoto> {
  const t0 = performance.now();
  const r = await nativo.riduci(uri, null);
  const t1 = performance.now();
  const { angoli: rete, p } = leggi(model, r.pixel);
  const t2 = performance.now();
  const ms = { riduci: t1 - t0, rete: t2 - t1, zoom: 0, rifinisci: 0 };
  let somma = 0;
  for (let i = 0; i < r.pixel.length; i++) somma += r.pixel[i];
  const luce = r.pixel.length ? somma / r.pixel.length / 255 : 0;
  const base = { p, rete, larghezza: r.larghezza, altezza: r.altezza, luce, ms };
  if (p < P_PAGINA) return { ...base, angoli: null, zoom: rete };
  let zoom = rete;
  const box = rettangoloZoom(rete, r.larghezza, r.altezza);
  if (box) {
    const rz = await nativo.riduci(uri, box);
    const q = dalRitaglio(leggi(model, rz.pixel).angoli, box);
    zoom = tieniZoom(rete, q, r.larghezza, r.altezza);
  }
  const t3 = performance.now();
  ms.zoom = t3 - t2;
  const angoli = await nativo.rifinisci(uri, zoom);
  ms.rifinisci = performance.now() - t3;
  return { ...base, angoli, zoom };
}
