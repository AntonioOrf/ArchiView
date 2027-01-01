import type { Env } from './types';
import { err, json, preflight, tooMany } from './http';
import { clientIp, prefissoIp } from './ratelimit';
import { handleCreateRepo, handleDeleteRepo } from './routes/repos';
import { handlePull } from './routes/pull';
import { handlePush } from './routes/push';
import { handleAddMember, handleListMembers, handleRedeemInvite, handleRevokeMember } from './routes/members';
import { handleGetVersion, handleListVersions } from './routes/versions';
import { handleDeleteChunk, handleGetIndex, handlePutIndex, svuotaCestino } from './routes/attachments';
import { handleRealtimeAuth } from './routes/realtime';
import { handleStatisticheScanner } from './routes/scanner';

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method === 'OPTIONS') return preflight();

    const url = new URL(req.url);
    const seg = url.pathname.split('/').filter(Boolean);
    const M = req.method;

    try {
      if (seg.length === 0) return json({ service: 'archiview-hub', ok: true });

      if (seg[0] !== 'api') return err(404, 'Not found');

      if (seg.length === 3 && seg[1] === 'scanner' && seg[2] === 'statistiche' && M === 'POST') {
        return await handleStatisticheScanner(req, env);
      }

      if (seg[1] === 'repos') {
        if (seg.length === 2 && M === 'POST') return await handleCreateRepo(req, env);

        const repoId = seg[2];
        if (!repoId) return err(404, 'Not found');

        const eliminaChunk = seg.length === 6 && seg[3] === 'attachments' && seg[4] === 'chunks' && M === 'DELETE';
        if (env.LIMITE_IP && !eliminaChunk && !(await env.LIMITE_IP.limit({ key: prefissoIp(clientIp(req)) })).success) {
          return tooMany('Troppe richieste, riprova tra poco.', 60);
        }

        if (seg.length === 3 && M === 'DELETE') return await handleDeleteRepo(req, env, repoId);

        if (seg.length === 4 && seg[3] === 'pull' && M === 'GET') {
          return await handlePull(req, env, repoId);
        }
        if (seg.length === 4 && seg[3] === 'push' && M === 'POST') {
          return await handlePush(req, env, repoId, ctx);
        }
        if (seg.length === 4 && seg[3] === 'versions' && M === 'GET') {
          return await handleListVersions(req, env, repoId);
        }
        if (seg.length === 5 && seg[3] === 'versions' && M === 'GET') {
          return await handleGetVersion(req, env, repoId, seg[4]);
        }
        if (seg.length === 4 && seg[3] === 'realtime-auth' && M === 'POST') {
          return await handleRealtimeAuth(req, env, repoId);
        }
        if (seg.length === 4 && seg[3] === 'members') {
          if (M === 'GET') return await handleListMembers(req, env, repoId);
          if (M === 'POST') return await handleAddMember(req, env, repoId);
        }
        if (seg.length === 5 && seg[3] === 'members' && seg[4] === 'redeem' && M === 'POST') {
          return await handleRedeemInvite(req, env, repoId);
        }
        if (seg.length === 5 && seg[3] === 'members' && M === 'DELETE') {
          return await handleRevokeMember(req, env, repoId, seg[4]);
        }
        if (seg.length === 5 && seg[3] === 'attachments' && seg[4] === 'index') {
          if (M === 'GET') return await handleGetIndex(req, env, repoId);
          if (M === 'POST') return await handlePutIndex(req, env, repoId);
        }
        if (eliminaChunk) {
          return await handleDeleteChunk(req, env, repoId, seg[5]);
        }
      }

      return err(404, 'Not found');
    } catch (e: any) {
      const rif = crypto.randomUUID().slice(0, 8);
      console.error(`[${rif}] ${req.method} ${new URL(req.url).pathname}:`, e?.stack || e?.message || e);
      return err(500, `Errore interno del server (rif. ${rif}).`);
    }
  },

  async scheduled(_evento: ScheduledController, env: Env): Promise<void> {
    await svuotaCestino(env);
  },
};
