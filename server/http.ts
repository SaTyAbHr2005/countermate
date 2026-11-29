/** Small helpers shared by every API handler. */

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });

export const isJson = (request: Request) =>
  request.headers.get('content-type')?.toLowerCase().startsWith('application/json') ?? false;

/**
 * Reads the body but stops as soon as it passes `max` bytes, so a client that
 * omits Content-Length cannot make the function buffer a huge payload.
 */
export async function readCapped(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** Reads and parses a JSON body under a size cap; returns a Response on failure. */
export async function readJson(request: Request, max: number): Promise<unknown> {
  if (!isJson(request)) return json(415, { error: 'Send JSON.' });
  const text = await readCapped(request, max);
  if (text === null) return json(413, { error: 'Request is too large.' });
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return json(400, { error: 'Request body is not valid JSON.' });
  }
}

/**
 * Blocks cross-site requests that change data: the browser's Origin header
 * must match the host the request was sent to. Together with SameSite=Lax
 * session cookies this closes off CSRF.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const host = request.headers.get('x-forwarded-host') ?? new URL(request.url).host;
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
