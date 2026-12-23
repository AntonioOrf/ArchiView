const ZOOM_MASSIMO = 5;
const LIVELLI = [1, 2, 3];
const TOLLERANZA = 0.05;

export function limitaZoom(z: number, maxDispositivo: number): number {
  'worklet';
  return Math.max(1, Math.min(z, maxDispositivo, ZOOM_MASSIMO));
}

export function livelliZoom(maxDispositivo: number): number[] {
  return LIVELLI.filter(l => l <= maxDispositivo);
}

export function livelloAttivo(z: number): number {
  'worklet';
  for (const l of LIVELLI) if (Math.abs(z - l) <= TOLLERANZA) return l;
  return 0;
}
