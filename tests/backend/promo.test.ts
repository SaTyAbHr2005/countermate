// @vitest-environment node
import { handlePromo, MAX_BODY_BYTES, type PromoDeps } from '../../backend/promo';
import { createRateLimiter } from '../../backend/rateLimit';
import type { PromoRequest, PromoResponse } from '../../shared/core/promo';

const validBody: PromoRequest = {
  shop: { name: 'Laxmi General Store', locality: 'Sector 14 market' },
  language: 'en',
  offers: [
    {
      kind: 'clearance',
      id: 'bread',
      itemName: 'Brown Bread',
      unit: 'pkt',
      unitsLeft: 12,
      mrp: 50,
      offerPrice: 38,
      daysLeft: 1,
    },
    {
      kind: 'bundle',
      id: 'bhujia',
      slowName: 'Aloo Bhujia',
      partnerName: 'Coca-Cola',
      bundlePrice: 130,
      saving: 20,
    },
  ],
};

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/promo', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** A fake Gemini reply carrying the given messages. */
const geminiReply = (messages: unknown) =>
  vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ messages }) }] } }],
        }),
        { status: 200 },
      ),
  );

const deps = (over: Partial<PromoDeps> = {}): PromoDeps => ({
  apiKey: 'test-key',
  model: 'gemini-test-flash',
  limiter: createRateLimiter(100, 60_000),
  ...over,
});

const read = async (res: Response) => (await res.json()) as PromoResponse & { error?: string };

describe('POST /api/promo', () => {
  it('uses templates when no AI key is configured', async () => {
    const res = await handlePromo(post(validBody), deps({ apiKey: undefined }));
    const body = await read(res);
    expect(res.status).toBe(200);
    expect(body.messages.map((m) => m.source)).toEqual(['template', 'template']);
    expect(body.messages[0]!.text).toContain('₹38');
  });

  it('returns AI copy that quotes the computed prices', async () => {
    const fetchImpl = geminiReply([
      { id: 'bread', text: 'Fresh brown bread now ₹38 (MRP ₹50). Only 12 left, use by tomorrow!' },
      { id: 'bhujia', text: 'Aloo Bhujia + Coca-Cola for ₹130, save ₹20 today.' },
    ]);
    const body = await read(await handlePromo(post(validBody), deps({ fetchImpl })));
    expect(body.messages.map((m) => m.source)).toEqual(['ai', 'ai']);

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toMatchObject({ 'x-goog-api-key': 'test-key' });
    expect(String(init.body)).not.toContain('test-key');
  });

  it('replaces any message that invents a price with the template', async () => {
    const fetchImpl = geminiReply([
      { id: 'bread', text: 'Brown bread for just ₹25! MRP ₹50.' },
      { id: 'bhujia', text: 'Aloo Bhujia + Coca-Cola for ₹130, save ₹20 today.' },
    ]);
    const body = await read(await handlePromo(post(validBody), deps({ fetchImpl })));
    expect(body.messages[0]).toMatchObject({ source: 'template' });
    expect(body.messages[0]!.text).toContain('₹38');
    expect(body.messages[1]).toMatchObject({ source: 'ai' });
  });

  it('falls back to templates when the model is down or rate limited', async () => {
    for (const status of [429, 500, 503]) {
      const fetchImpl = vi.fn(async () => new Response('busy', { status }));
      const log = vi.fn();
      const res = await handlePromo(post(validBody), deps({ fetchImpl, log }));
      const body = await read(res);
      expect(res.status).toBe(200);
      expect(body.messages.every((m) => m.source === 'template')).toBe(true);
      expect(log).toHaveBeenCalledWith(expect.stringContaining(String(status)));
      expect(log.mock.calls[0]![0]).not.toContain('Bread');
    }
  });

  it('falls back on a network failure or a malformed reply', async () => {
    const network = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const garbage = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }),
        ),
    );
    for (const fetchImpl of [network, garbage, geminiReply('nope'), geminiReply([{ id: 1 }])]) {
      const body = await read(await handlePromo(post(validBody), deps({ fetchImpl })));
      expect(body.messages.every((m) => m.source === 'template')).toBe(true);
    }
  });

  it('rejects requests that are not JSON', async () => {
    const res = await handlePromo(post('hello', { 'content-type': 'text/plain' }), deps());
    expect(res.status).toBe(415);
    expect((await handlePromo(post('{bad json'), deps())).status).toBe(400);
  });

  it('rejects bodies over the size limit', async () => {
    const huge = { ...validBody, padding: 'x'.repeat(MAX_BODY_BYTES) };
    expect((await handlePromo(post(huge), deps())).status).toBe(413);
    const declared = post(validBody, { 'content-length': String(MAX_BODY_BYTES + 1) });
    expect((await handlePromo(declared, deps())).status).toBe(413);
  });

  it.each([
    ['unknown fields', { ...validBody, admin: true }],
    ['an unsupported language', { ...validBody, language: 'fr' }],
    ['no offers', { ...validBody, offers: [] }],
    ['a negative price', { ...validBody, offers: [{ ...validBody.offers[0], offerPrice: -1 }] }],
    [
      'markup in a name',
      { ...validBody, offers: [{ ...validBody.offers[0], itemName: '<img src=x>' }] },
    ],
    ['too many offers', { ...validBody, offers: Array(21).fill(validBody.offers[0]) }],
  ])('rejects %s', async (_label, body) => {
    const res = await handlePromo(post(body), deps());
    expect(res.status).toBe(400);
    expect((await read(res)).error).toBeTruthy();
  });

  it('rejects duplicate offer ids', async () => {
    const body = { ...validBody, offers: [validBody.offers[0], validBody.offers[0]] };
    expect((await handlePromo(post(body), deps())).status).toBe(400);
  });

  it('rate limits each address separately', async () => {
    const limiter = createRateLimiter(2, 60_000);
    const d = deps({ apiKey: undefined, limiter });
    expect((await handlePromo(post(validBody), d)).status).toBe(200);
    expect((await handlePromo(post(validBody), d)).status).toBe(200);
    const blocked = await handlePromo(post(validBody), d);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    const other = post(validBody, { 'x-forwarded-for': '5.6.7.8' });
    expect((await handlePromo(other, d)).status).toBe(200);
  });

  it('never lets responses be cached', async () => {
    const res = await handlePromo(post(validBody), deps({ apiKey: undefined }));
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('POST /api/promo body limits', () => {
  it('stops reading a streamed body that has no Content-Length', async () => {
    const big = new TextEncoder().encode('x'.repeat(MAX_BODY_BYTES + 10));
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < big.length; i += 4096) controller.enqueue(big.slice(i, i + 4096));
        controller.close();
      },
    });
    const request = new Request('http://localhost/api/promo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: stream,
      duplex: 'half',
    } as RequestInit);
    expect((await handlePromo(request, deps())).status).toBe(413);
  });

  it('rejects bidi overrides and zero-width spaces in names but keeps Indic joiners', async () => {
    const withBidi = {
      ...validBody,
      offers: [{ ...validBody.offers[0], itemName: 'Bread\u202Eevil' }],
    };
    expect((await handlePromo(post(withBidi), deps())).status).toBe(400);
    const withZwj = {
      ...validBody,
      offers: [{ ...validBody.offers[0], itemName: 'क्\u200Dष बिस्कुट' }],
    };
    expect((await handlePromo(post(withZwj), deps({ apiKey: undefined }))).status).toBe(200);
  });
});

describe('POST /api/promo tracing', () => {
  it('tags every response with a request id that matches the log line', async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn(async () => new Response('down', { status: 503 }));
    const res = await handlePromo(post(validBody), deps({ fetchImpl, log }));
    const id = res.headers.get('x-request-id');
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(log.mock.calls[0]![0]).toContain(id);

    const rejected = await handlePromo(post('nope', { 'content-type': 'text/plain' }), deps());
    expect(rejected.headers.get('x-request-id')).toBeTruthy();
  });
});

describe('POST /api/promo with a backup model', () => {
  const groqReply = (messages: unknown) =>
    new Response(
      JSON.stringify({ choices: [{ message: { content: JSON.stringify({ messages }) } }] }),
    );

  it('falls back to Groq when Gemini is rate limited', async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes('googleapis')
        ? new Response('quota', { status: 429 })
        : groqReply([
            { id: 'bread', text: 'Brown Bread ab ₹38 (MRP ₹50), sirf 12 bache!' },
            { id: 'bhujia', text: 'Aloo Bhujia + Coca-Cola ₹130 mein, ₹20 bachao.' },
          ]),
    ) as unknown as typeof fetch;
    const res = await handlePromo(
      post(validBody),
      deps({ fetchImpl, log, groqApiKey: 'g', groqModel: 'openai/gpt-oss-120b' }),
    );
    const body = await read(res);
    expect(body.messages.map((m) => m.source)).toEqual(['ai', 'ai']);
    expect(log.mock.calls[0]![0]).toContain('gemini unavailable (429)');
  });

  it('uses Groq alone when only Groq is configured', async () => {
    const fetchImpl = vi.fn(async () =>
      groqReply([{ id: 'bread', text: 'Bread ₹38, MRP ₹50' }]),
    ) as unknown as typeof fetch;
    const body = await read(
      await handlePromo(
        post(validBody),
        deps({ apiKey: undefined, fetchImpl, groqApiKey: 'g', groqModel: 'openai/gpt-oss-20b' }),
      ),
    );
    expect(body.messages.map((m) => m.source)).toEqual(['ai', 'template']);
  });

  it('uses templates when both models fail', async () => {
    const log = vi.fn();
    const fetchImpl = vi.fn(
      async () => new Response('down', { status: 503 }),
    ) as unknown as typeof fetch;
    const body = await read(
      await handlePromo(
        post(validBody),
        deps({ fetchImpl, log, groqApiKey: 'g', groqModel: 'm-1' }),
      ),
    );
    expect(body.messages.every((m) => m.source === 'template')).toBe(true);
    expect(log).toHaveBeenCalledTimes(2);
  });
});
