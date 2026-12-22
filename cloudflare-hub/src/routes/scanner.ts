import type { Env } from '../types';
import { err, json, tooMany } from '../http';
import { clientIp, enforceLimits, prefissoIp } from '../ratelimit';

const MAX_CORPO = 64 * 1024;
const MAX_PAGINE = 100;
const CONSERVAZIONE_MS = 730 * 86_400_000;
const ID = /^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/;
const ETICHETTA = /^[\w .,()+\-]{1,64}$/;

export interface PaginaScanner {
  previsti: number[] | null;
  corretti: number[];
  proporzioni: number;
  luce: number;
  margine: number;
  doppia: boolean;
  auto: boolean | null;
  autoMs: number | null;
  sfocata: boolean;
  rifatta: boolean;
}

export interface LottoScanner {
  id: string;
  app: string;
  android: string;
  telefono: string;
  pagine: PaginaScanner[];
}

const unita = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const angoli = (v: unknown): v is number[] => Array.isArray(v) && v.length === 8 && v.every(unita);
const bool = (v: unknown): v is boolean => typeof v === 'boolean';

function pagina(p: any): PaginaScanner | null {
  if (!p || typeof p !== 'object') return null;
  if (!(p.previsti === null || angoli(p.previsti)) || !angoli(p.corretti)) return null;
  if (typeof p.proporzioni !== 'number' || !Number.isFinite(p.proporzioni) || p.proporzioni <= 0 || p.proporzioni > 10) return null;
  if (!unita(p.luce) || !unita(p.margine) || !bool(p.doppia) || !bool(p.sfocata) || !bool(p.rifatta)) return null;
  if (!(p.auto === null || bool(p.auto))) return null;
  if (!(p.autoMs === null || (Number.isInteger(p.autoMs) && p.autoMs >= 0 && p.autoMs <= 600_000))) return null;
  return {
    previsti: p.previsti, corretti: p.corretti, proporzioni: p.proporzioni, luce: p.luce, margine: p.margine,
    doppia: p.doppia, auto: p.auto, autoMs: p.autoMs, sfocata: p.sfocata, rifatta: p.rifatta,
  };
}

export function validaLotto(v: any): LottoScanner | null {
  if (!v || typeof v !== 'object') return null;
  if (typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const android = v.android ?? '';
  for (const e of [v.app, android || 'x', v.telefono]) if (typeof e !== 'string' || !ETICHETTA.test(e)) return null;
  if (!Array.isArray(v.pagine) || v.pagine.length < 1 || v.pagine.length > MAX_PAGINE) return null;
  const pagine = v.pagine.map(pagina);
  if (pagine.some((p: PaginaScanner | null) => !p)) return null;
  return { id: v.id, app: v.app, android, telefono: v.telefono, pagine };
}

export async function handleStatisticheScanner(req: Request, env: Env): Promise<Response> {
  if (Number(req.headers.get('Content-Length') || 0) > MAX_CORPO) return err(413, 'Corpo troppo grande.');
  const raw = await req.text();
  if (raw.length > MAX_CORPO) return err(413, 'Corpo troppo grande.');
  let corpo: unknown;
  try { corpo = JSON.parse(raw); } catch { return err(400, 'JSON non valido.'); }
  const lotto = validaLotto(corpo);
  if (!lotto) return err(400, 'Statistiche non valide.');

  const limite = await enforceLimits(env, 'stat', prefissoIp(clientIp(req)), { perMinuto: 5, perGiorno: 50, globaleGiorno: 500 });
  if (!limite.ok) return tooMany(limite.reason, limite.retryAfterSec);

  const ora = Date.now();
  const ins = env.DB.prepare('INSERT INTO scanner_pagine(id_anonimo, ricevuto, app, android, telefono, dati) VALUES(?, ?, ?, ?, ?, ?)');
  await env.DB.batch([
    ...lotto.pagine.map((p) => ins.bind(lotto.id, ora, lotto.app, lotto.android, lotto.telefono, JSON.stringify(p))),
    env.DB.prepare('DELETE FROM scanner_pagine WHERE ricevuto < ?').bind(ora - CONSERVAZIONE_MS),
  ]);
  return json({ ricevute: lotto.pagine.length });
}
