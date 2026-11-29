import {
  templateResponse,
  type PromoRequest,
  type PromoResponse,
} from '../../../shared/core/promo';

export interface PromoClientOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  endpoint?: string;
}

/**
 * Asks the server to write promotional copy. If the network, the server or
 * the reply fails in any way, the same messages are built locally from
 * templates, so the owner always gets something to send.
 */
export async function requestPromos(
  req: PromoRequest,
  { fetchImpl = fetch, timeoutMs = 15_000, endpoint = '/api/promo' }: PromoClientOptions = {},
): Promise<PromoResponse> {
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return templateResponse(req);
    const body = (await res.json()) as Partial<PromoResponse>;
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const byId = new Map(messages.map((m) => [m.id, m]));
    // Keep the request order and fill any gap with a local template.
    const local = templateResponse(req).messages;
    return {
      messages: req.offers.map((o, i) => {
        const m = byId.get(o.id);
        return m && typeof m.text === 'string' && m.text.trim() ? m : local[i]!;
      }),
    };
  } catch {
    return templateResponse(req);
  }
}
