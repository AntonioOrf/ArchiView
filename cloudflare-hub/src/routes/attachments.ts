import type { Env } from '../types';
import { bearer, resolveAuth, rispostaNegata } from '../auth';
import { err, json, leggiCorpo, tooMany } from '../http';
import { enforceRepoLimits } from '../ratelimit';

const HASH_RE = /^[a-f0-9]{64}$/;
const URL_HOST_ALLOW = ['drive.google.com', 'googleapis.com', 'usercontent.google.com'];

function urlAllowed(u: string): boolean {
  let parsed: URL;
  try { parsed = new URL(u); } catch { return false; }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return URL_HOST_ALLOW.some((d) => host === d || host.endsWith('.' + d));
}

function hashesValidi(testo: string): string[] | null {
  try {
    const v = JSON.parse(testo);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export async function handleGetIndex(req: Request, env: Env, repoId: string): Promise<Response> {
  const auth = await resolveAuth(env, repoId, bearer(req));
  if (!auth) return rispostaNegata(env, repoId, bearer(req));

  const [filesRes, chunksRes, revocatiRes] = await Promise.all([
    env.DB.prepare(
      'SELECT file_name, hashes, last_modified, deleted FROM attachment_files WHERE repo_id = ?'
    ).bind(repoId).all<{ file_name: string; hashes: string; last_modified: number; deleted: number }>(),
    env.DB.prepare(
      'SELECT hash, url, drive_file_id, size_bytes, uploader_member_id, deleted_at FROM attachment_chunks WHERE repo_id = ?'
    ).bind(repoId).all<{ hash: string; url: string; drive_file_id: string | null; size_bytes: number | null; uploader_member_id: string | null; deleted_at: number | null }>(),
    env.DB.prepare(
      'SELECT member_id FROM members WHERE repo_id = ? AND revoked_at IS NOT NULL'
    ).bind(repoId).all<{ member_id: string }>(),
  ]);
  const revocati = new Set((revocatiRes.results ?? []).map((m) => m.member_id));

  const files = (filesRes.results ?? []).flatMap((f) => {
    const hashes = hashesValidi(f.hashes);
    if (!hashes) {
      console.error(`[indice] riga rovinata in ${repoId}`);
      return [];
    }
    return [{ fileName: f.file_name, hashes, lastModified: f.last_modified, deleted: !!f.deleted }];
  });
  const chunks = (chunksRes.results ?? []).map((c) => ({
    hash: c.hash,
    url: c.url,
    driveFileId: c.drive_file_id,
    sizeBytes: c.size_bytes,
    uploaderMemberId: c.uploader_member_id,
    ...(c.uploader_member_id && revocati.has(c.uploader_member_id) ? { uploaderRevocato: true } : {}),
    ...(c.deleted_at != null ? { eliminato: true } : {}),
  }));
  return json({ files, chunks, selfMemberId: auth.memberId });
}

const MAX_RIGHE_INDICE = 50_000;
const MAX_BYTE_INDICE = 40 * 1024 * 1024;

async function oltreQuota(env: Env, repoId: string, righeNuove: number, byteNuovi: number): Promise<boolean> {
  const uso = await env.DB.prepare(
    `SELECT COUNT(*) AS righe, COALESCE(SUM(n), 0) AS byte FROM (
       SELECT LENGTH(url) + LENGTH(COALESCE(drive_file_id, '')) AS n FROM attachment_chunks WHERE repo_id = ?1
       UNION ALL
       SELECT LENGTH(file_name) + LENGTH(hashes) FROM attachment_files WHERE repo_id = ?1)`
  ).bind(repoId).first<{ righe: number; byte: number }>();
  return !!uso && (uso.righe + righeNuove > MAX_RIGHE_INDICE || uso.byte + byteNuovi > MAX_BYTE_INDICE);
}

const UPSERT_FILE = `INSERT INTO attachment_files(repo_id,file_name,hashes,last_modified,deleted)
   SELECT ?1,?2,?3,?4,?5
   WHERE ?5 = 0 OR EXISTS (SELECT 1 FROM attachment_files WHERE repo_id = ?1 AND file_name = ?2)
   ON CONFLICT(repo_id,file_name) DO UPDATE SET
     hashes=excluded.hashes, last_modified=excluded.last_modified, deleted=excluded.deleted
   WHERE excluded.last_modified >= attachment_files.last_modified
     AND (?6 = 1 OR attachment_files.deleted = 1
       OR (excluded.deleted = 0 AND excluded.hashes = attachment_files.hashes)
       OR NOT EXISTS (
         SELECT 1 FROM json_each(CASE WHEN json_valid(attachment_files.hashes) THEN attachment_files.hashes ELSE '[]' END) AS h
         WHERE NOT EXISTS (
           SELECT 1 FROM attachment_chunks AS c
           WHERE c.repo_id = ?1 AND c.hash = h.value AND c.uploader_member_id IS ?7)))`;

const RIPRENDI_USATI = `UPDATE attachment_chunks SET deleted_at = NULL
   WHERE repo_id = ?1 AND deleted_at IS NOT NULL AND hash IN (
     SELECT h.value FROM attachment_files AS f, json_each(CASE WHEN json_valid(f.hashes) THEN f.hashes ELSE '[]' END) AS h
     WHERE f.repo_id = ?1 AND f.deleted = 0)`;

const CESTINO_MS = 30 * 86_400_000;

export async function svuotaCestino(env: Env): Promise<void> {
  const soglia = Date.now() - CESTINO_MS;
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE attachment_chunks SET deleted_at = NULL
       WHERE deleted_at < ?1 AND (repo_id, hash) IN (
         SELECT f.repo_id, h.value FROM attachment_files AS f, json_each(CASE WHEN json_valid(f.hashes) THEN f.hashes ELSE '[]' END) AS h
         WHERE f.deleted = 0 AND f.repo_id IN (SELECT repo_id FROM attachment_chunks WHERE deleted_at < ?1))`
    ).bind(soglia),
    env.DB.prepare('DELETE FROM attachment_chunks WHERE deleted_at < ?').bind(soglia),
  ]);
}

export async function handlePutIndex(req: Request, env: Env, repoId: string): Promise<Response> {
  const auth = await resolveAuth(env, repoId, bearer(req));
  if (!auth) return rispostaNegata(env, repoId, bearer(req));

  const limite = await enforceRepoLimits(env, 'indice', repoId);
  if (!limite.ok) return tooMany(limite.reason, limite.retryAfterSec);

  let body: any;
  let byteRicevuti = 0;
  try {
    const raw = await leggiCorpo(req, 20 * 1024 * 1024);
    if (raw === null) return err(413, 'Indice troppo grande.');
    byteRicevuti = raw.length;
    body = JSON.parse(raw);
  } catch {
    return err(400, 'Body JSON non valido.');
  }
  const chunks: any[] = Array.isArray(body?.chunks) ? body.chunks : [];
  const files: any[] = Array.isArray(body?.files) ? body.files : [];
  const righeNuove = chunks.length + files.filter((f) => !f?.deleted).length;
  if (righeNuove > 0 && (righeNuove > MAX_RIGHE_INDICE || await oltreQuota(env, repoId, righeNuove, byteRicevuti))) {
    return err(413, 'Spazio per gli allegati di questo archivio esaurito.');
  }

  const now = Date.now();
  const stmts: D1PreparedStatement[] = [];
  const isOwner = auth.role === 'owner';

  for (const c of chunks) {
    if (!c || typeof c.hash !== 'string' || !HASH_RE.test(c.hash)) return err(400, 'Hash chunk non valido.');
    if (typeof c.url !== 'string' || !urlAllowed(c.url)) return err(400, 'URL chunk non consentito: ' + (c?.url || ''));
    stmts.push(
      env.DB.prepare(
        `INSERT INTO attachment_chunks(repo_id,hash,url,drive_file_id,uploader_member_id,size_bytes,created_at)
         VALUES(?,?,?,?,?,?,?)
         ON CONFLICT(repo_id,hash) DO UPDATE SET
           url=excluded.url, drive_file_id=excluded.drive_file_id,
           uploader_member_id=excluded.uploader_member_id, size_bytes=excluded.size_bytes, deleted_at=NULL
         WHERE ? = 1 OR attachment_chunks.deleted_at IS NOT NULL OR attachment_chunks.uploader_member_id IS excluded.uploader_member_id
           OR EXISTS (SELECT 1 FROM members AS m
             WHERE m.member_id = attachment_chunks.uploader_member_id AND m.revoked_at IS NOT NULL)`
      ).bind(repoId, c.hash, c.url, c.driveFileId ?? null, auth.memberId, c.sizeBytes ?? null, now, isOwner ? 1 : 0)
    );
  }

  for (const f of files) {
    if (!f || typeof f.fileName !== 'string' || !f.fileName) return err(400, 'fileName mancante.');
    if (!Array.isArray(f.hashes) || !f.hashes.every((h: unknown) => typeof h === 'string' && HASH_RE.test(h))) {
      return err(400, 'Lista hashes non valida per ' + f.fileName);
    }
    const lastModified = typeof f.lastModified === 'number' ? Math.min(f.lastModified, now) : now;
    const deleted = f.deleted ? 1 : 0;
    stmts.push(
      env.DB.prepare(UPSERT_FILE)
        .bind(repoId, f.fileName, JSON.stringify(f.hashes), lastModified, deleted, isOwner ? 1 : 0, auth.memberId)
    );
  }

  if (stmts.length === 0) return json({ ok: true, applied: 0, ignorati: [] });
  const esiti = await env.DB.batch([...stmts, env.DB.prepare(RIPRENDI_USATI).bind(repoId)]);
  const ignorati = files.filter((_, i) => esiti[chunks.length + i].meta.changes === 0).map((f) => f.fileName);
  return json({ ok: true, applied: stmts.length - ignorati.length, ignorati });
}

export async function handleDeleteChunk(
  req: Request, env: Env, repoId: string, hash: string
): Promise<Response> {
  const auth = await resolveAuth(env, repoId, bearer(req));
  if (!auth) return rispostaNegata(env, repoId, bearer(req));
  if (!HASH_RE.test(hash)) return err(400, 'Hash non valido.');

  const chunk = await env.DB.prepare(
    'SELECT uploader_member_id FROM attachment_chunks WHERE repo_id = ? AND hash = ?'
  ).bind(repoId, hash).first<{ uploader_member_id: string | null }>();
  if (!chunk) return err(404, 'Chunk inesistente.');

  const isOwner = auth.role === 'owner';
  const isUploader = auth.memberId != null && auth.memberId === chunk.uploader_member_id;
  if (!isOwner && !isUploader) return err(403, 'Solo owner o autore del chunk possono rimuoverlo.');

  await env.DB.prepare('UPDATE attachment_chunks SET deleted_at = ? WHERE repo_id = ? AND hash = ? AND deleted_at IS NULL')
    .bind(Date.now(), repoId, hash).run();
  return json({ ok: true, hash });
}
