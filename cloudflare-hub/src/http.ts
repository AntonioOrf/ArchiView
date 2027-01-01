export const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Create-Secret',
  'Access-Control-Max-Age': '86400',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

export function err(status: number, message: string): Response {
  return json({ error: message }, status);
}

export function tooMany(message: string, retryAfterSec: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 429,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Retry-After': String(Math.max(1, Math.ceil(retryAfterSec))),
      ...CORS,
    },
  });
}

export async function leggiCorpo(req: Request, maxByte: number): Promise<string | null> {
  if (Number(req.headers.get('Content-Length') || 0) > maxByte) return null;
  const byte = await req.arrayBuffer();
  return byte.byteLength > maxByte ? null : new TextDecoder().decode(byte);
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS });
}
