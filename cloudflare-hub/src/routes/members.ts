import type { AuthCtx, Env } from '../types';
import { bearer, resolveAuth, rispostaNegata } from '../auth';
import { randomId, randomKey, sha256hex } from '../crypto';
import { err, json } from '../http';

const DURATA_INVITO_MS = 7 * 86_400_000;

async function requireOwner(req: Request, env: Env, repoId: string): Promise<AuthCtx | Response> {
  const auth = await resolveAuth(env, repoId, bearer(req));
  if (!auth) return rispostaNegata(env, repoId, bearer(req));
  if (auth.role !== 'owner') return err(403, 'Operazione riservata al proprietario del repository.');
  return auth;
}

export async function handleListMembers(req: Request, env: Env, repoId: string): Promise<Response> {
  const gate = await requireOwner(req, env, repoId);
  if (gate instanceof Response) return gate;

  const rows = await env.DB.prepare(
    'SELECT member_id, label, role, revoked_at, created_at FROM members WHERE repo_id = ? ORDER BY created_at ASC'
  ).bind(repoId).all<{ member_id: string; label: string | null; role: string; revoked_at: number | null; created_at: number }>();

  const members = (rows.results ?? []).map((m) => ({
    memberId: m.member_id,
    label: m.label,
    role: m.role,
    revoked: m.revoked_at != null,
    revokedAt: m.revoked_at,
    createdAt: m.created_at,
  }));
  return json({ members });
}

export async function handleAddMember(req: Request, env: Env, repoId: string): Promise<Response> {
  const gate = await requireOwner(req, env, repoId);
  if (gate instanceof Response) return gate;

  let label: string | null = null;
  let role = 'member';
  try {
    const raw = await req.text();
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p.label === 'string') label = p.label.slice(0, 200);
      if (p && p.role === 'member') role = 'member';
    }
  } catch {}

  const memberId = randomId('mbr_');
  const memberKey = randomKey();
  const keyHash = await sha256hex(memberKey);

  await env.DB.prepare(
    'INSERT INTO members(member_id,repo_id,label,key_hash,role,revoked_at,created_at,expires_at) VALUES(?,?,?,?,?,NULL,?,?)'
  ).bind(memberId, repoId, label, keyHash, role, Date.now(), Date.now() + DURATA_INVITO_MS).run();

  return json({ memberId, memberKey }, 201);
}

export async function handleRedeemInvite(req: Request, env: Env, repoId: string): Promise<Response> {
  const chiave = bearer(req);
  if (!chiave) return rispostaNegata(env, repoId, chiave);

  const memberKey = randomKey();
  const now = Date.now();
  const res = await env.DB.prepare(
    `UPDATE members SET key_hash = ?, redeemed_at = ?
     WHERE repo_id = ? AND key_hash = ? AND revoked_at IS NULL AND redeemed_at IS NULL AND expires_at > ?`
  ).bind(await sha256hex(memberKey), now, repoId, await sha256hex(chiave), now).run();
  if (res.meta.changes > 0) return json({ memberKey });

  if (await resolveAuth(env, repoId, chiave)) return json({ giaDefinitiva: true });
  return rispostaNegata(env, repoId, chiave);
}

export async function handleRevokeMember(
  req: Request, env: Env, repoId: string, memberId: string
): Promise<Response> {
  const gate = await requireOwner(req, env, repoId);
  if (gate instanceof Response) return gate;

  const res = await env.DB.prepare(
    'UPDATE members SET revoked_at = ? WHERE repo_id = ? AND member_id = ? AND revoked_at IS NULL'
  ).bind(Date.now(), repoId, memberId).run();

  if (res.meta.changes === 0) return err(404, 'Membro inesistente o già revocato.');
  return json({ ok: true, memberId });
}
