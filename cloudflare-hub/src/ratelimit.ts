import type { Env } from './types';

const MINUTE = 60_000;
const DAY = 86_400_000;

function intVar(v: string | undefined, def: number): number {
  const n = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : def;
}

export interface LimitResult {
  ok: boolean;
  retryAfterSec: number;
  reason: string;
}

export function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For') || 'unknown';
}

export function prefissoIp(ip: string): string {
  if (!ip.includes(':')) return ip;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  const [testa, coda] = ip.toLowerCase().split('::');
  const a = testa ? testa.split(':') : [];
  const b = coda ? coda.split(':') : [];
  const gruppi = coda === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return gruppi.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

async function bump(env: Env, bucket: string, windowStart: number): Promise<number> {
  const row = await env.DB.prepare(
    `INSERT INTO rate_counters(bucket, window_start, count) VALUES(?, ?, 1)
     ON CONFLICT(bucket, window_start) DO UPDATE SET count = count + 1
     RETURNING count`
  ).bind(bucket, windowStart).first<{ count: number }>();
  return row?.count ?? 1;
}

export interface Limiti {
  perMinuto: number;
  perGiorno: number;
  globaleGiorno?: number;
}

const MESSAGGI_STANDARD: [string, string, string] = [
  'Troppe richieste, riprova tra poco.',
  'Limite giornaliero raggiunto per questo dispositivo.',
  'Limite giornaliero globale raggiunto, riprova domani.',
];

export async function enforceLimits(env: Env, prefisso: string, ip: string, l: Limiti, messaggi = MESSAGGI_STANDARD): Promise<LimitResult> {
  const now = Date.now();
  const minute = Math.floor(now / MINUTE) * MINUTE;
  const day = Math.floor(now / DAY) * DAY;
  const minReset = Math.ceil((minute + MINUTE - now) / 1000);
  const dayReset = Math.ceil((day + DAY - now) / 1000);

  if ((await bump(env, `${prefisso}ipmin:${ip}`, minute)) > l.perMinuto) {
    return { ok: false, retryAfterSec: minReset, reason: messaggi[0] };
  }
  if ((await bump(env, `${prefisso}ipday:${ip}`, day)) > l.perGiorno) {
    return { ok: false, retryAfterSec: dayReset, reason: messaggi[1] };
  }
  if (l.globaleGiorno && (await bump(env, `${prefisso}global`, day)) > l.globaleGiorno) {
    return { ok: false, retryAfterSec: dayReset, reason: messaggi[2] };
  }

  await env.DB.prepare('DELETE FROM rate_counters WHERE window_start < ?').bind(now - 2 * DAY).run();

  return { ok: true, retryAfterSec: 0, reason: '' };
}

export function enforceRepoLimits(env: Env, prefisso: string, repoId: string): Promise<LimitResult> {
  return enforceLimits(env, prefisso, repoId, { perMinuto: 30, perGiorno: 1000 }, [
    'Troppi invii su questo archivio, riprova tra poco.',
    'Limite giornaliero di invii raggiunto per questo archivio.',
    '',
  ]);
}

export function enforceCreateLimits(env: Env, ip: string): Promise<LimitResult> {
  return enforceLimits(env, '', prefissoIp(ip), {
    perMinuto: intVar(env.CREATE_MAX_PER_IP_MIN, 5),
    perGiorno: intVar(env.CREATE_MAX_PER_IP_DAY, 20),
    globaleGiorno: intVar(env.CREATE_MAX_GLOBAL_DAY, 500),
  }, [
    'Troppe richieste di creazione, riprova tra poco.',
    'Limite giornaliero di repository raggiunto per questo dispositivo.',
    'Limite giornaliero globale raggiunto, riprova domani.',
  ]);
}

export async function verifyTurnstile(env: Env, req: Request, ip: string, token: string | null): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return true;
  const t = token || req.headers.get('CF-Turnstile-Response');
  if (!t) return false;
  try {
    const body = new FormData();
    body.append('secret', env.TURNSTILE_SECRET);
    body.append('response', t);
    if (ip && ip !== 'unknown') body.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const data = await res.json<{ success?: boolean }>().catch(() => null);
    return !!data?.success;
  } catch {
    return false;
  }
}
