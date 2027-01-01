import type { Env } from '../types';
import { bearer, resolveAuth, rispostaNegata } from '../auth';
import { pruneVersions, writeVersion } from '../db';
import { err, json, leggiCorpo, tooMany } from '../http';
import { enforceRepoLimits } from '../ratelimit';
import { EVENTO_AGGIORNATO, canaleRepo, pubblica } from '../pusher';

export async function handlePush(req: Request, env: Env, repoId: string, ctx?: ExecutionContext): Promise<Response> {
  const auth = await resolveAuth(env, repoId, bearer(req));
  if (!auth) return rispostaNegata(env, repoId, bearer(req));

  const maxMb = Number(env.MAX_PUSH_MB || '20');
  const clen = Number(req.headers.get('Content-Length') || '0');
  if (clen && clen > maxMb * 1024 * 1024) {
    return err(413, `Payload troppo grande (max ${maxMb}MB).`);
  }

  const limite = await enforceRepoLimits(env, 'push', repoId);
  if (!limite.ok) return tooMany(limite.reason, limite.retryAfterSec);

  let body: { parentVersion?: unknown; database?: unknown };
  try {
    const raw = await leggiCorpo(req, maxMb * 1024 * 1024);
    if (raw === null) return err(413, `Payload troppo grande (max ${maxMb}MB).`);
    body = JSON.parse(raw);
  } catch {
    return err(400, 'Body JSON non valido.');
  }

  const parentVersion = body.parentVersion;
  if (typeof parentVersion !== 'number' || !Number.isInteger(parentVersion) || parentVersion < 0) {
    return err(400, 'parentVersion mancante o non valido.');
  }
  if (body.database == null || typeof body.database !== 'object') {
    return err(400, 'database mancante o non valido.');
  }

  const conflitto = () => err(409, 'Il server contiene una versione più recente. Esegui prima il pull.');
  let vinto: boolean;
  try {
    vinto = await writeVersion(env, repoId, parentVersion, body.database, auth.memberId);
  } catch (e: any) {
    if (/UNIQUE|constraint/i.test(String(e?.message))) return conflitto();
    return err(500, 'Errore nel salvataggio della versione: ' + (e?.message || 'sconosciuto'));
  }
  if (!vinto) {
    const exists = await env.DB.prepare('SELECT 1 FROM repos WHERE repo_id = ?').bind(repoId).first();
    return exists ? conflitto() : err(404, 'Repository inesistente.');
  }
  const newVersion = parentVersion + 1;

  try {
    await pruneVersions(env, repoId, Number(env.MAX_VERSIONS || '20'), Number(env.MAX_REPO_MB || '50') * 1024 * 1024);
  } catch (e: any) {
    console.error('[push] pulizia delle versioni fallita:', e?.message || e);
  }

  const notifica = pubblica(env, canaleRepo(repoId), EVENTO_AGGIORNATO, { version: newVersion });
  if (ctx) ctx.waitUntil(notifica);

  return json({ version: newVersion });
}
