// @vitest-environment node
import { addDays } from '../../shared/core/dates';
import {
  handleAuth,
  handlePromotions,
  handleShop,
  handleSnapshots,
  handleSummary,
  MAX_PROMOTIONS_PER_DAY,
  MAX_QUERY_DAYS,
  type AccountDeps,
} from '../../backend/accounts';
import { createRateLimiter } from '../../backend/rateLimit';
import { loadSampleShop } from '../../shared/data/sampleShops';
import { fakeDb } from '../helpers/fakeDb';

const ORIGIN = 'http://localhost';
const SECRET = 's'.repeat(48);

function setup(over: Partial<AccountDeps> = {}) {
  const db = fakeDb();
  const deps: AccountDeps = {
    getDb: async () => db,
    sessionSecret: SECRET,
    googleClientId: 'client-id',
    limiter: createRateLimiter(1000, 60_000),
    verifyGoogle: async (credential) =>
      credential.startsWith('good-') ? { sub: credential.slice(5), name: 'Asha' } : null,
    today: () => '2026-11-29',
    ...over,
  };
  return { db, deps };
}

const call = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method,
    headers: {
      origin: ORIGIN,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function signIn(deps: AccountDeps, who = 'user-one-1234567890') {
  const res = await handleAuth(call('/api/auth', 'POST', { credential: `good-${who}` }), deps);
  const cookie = res.headers.get('set-cookie')!.split(';')[0]!;
  return { res, cookie };
}

describe('sign-in', () => {
  it('reports signed out with the public client id', async () => {
    const { deps } = setup();
    const res = await handleAuth(call('/api/auth', 'GET'), deps);
    expect(await res.json()).toEqual({ signedIn: false, googleClientId: 'client-id' });
  });

  it('creates the shop on first sign-in and sets a session cookie', async () => {
    const { deps, db } = setup();
    const { res, cookie } = await signIn(deps);
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('HttpOnly');
    expect((await res.json()).shop.name).toBe("Asha's shop");
    expect(db.docs.shops).toHaveLength(1);

    const me = await handleAuth(call('/api/auth', 'GET', undefined, { cookie }), deps);
    expect(await me.json()).toMatchObject({ signedIn: true, shop: { name: "Asha's shop" } });
  });

  it('keeps an edited profile on the next sign-in', async () => {
    const { deps } = setup();
    const { cookie } = await signIn(deps);
    const profile = { ...loadSampleShop('kirana').shop };
    await handleShop(call('/api/shop', 'PUT', profile, { cookie }), deps);
    const again = await signIn(deps);
    expect((await again.res.json()).shop.name).toBe('Laxmi General Store');
  });

  it('rejects a credential Google did not issue', async () => {
    const { deps } = setup();
    const res = await handleAuth(
      call('/api/auth', 'POST', { credential: 'bad-xxxxxxxxxxxxxxxxxxxx' }),
      deps,
    );
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('signs out by clearing the cookie', async () => {
    const { deps } = setup();
    const res = await handleAuth(call('/api/auth', 'DELETE'), deps);
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('answers 503 when accounts are not configured', async () => {
    const { deps } = setup({ sessionSecret: undefined });
    expect((await handleAuth(call('/api/auth', 'GET'), deps)).status).toBe(503);
    const noGoogle = setup({ googleClientId: undefined }).deps;
    const res = await handleAuth(
      call('/api/auth', 'POST', { credential: 'good-xxxxxxxxxxxxxxxxx' }),
      noGoogle,
    );
    expect(res.status).toBe(503);
  });
});

describe('protection', () => {
  it('requires a session for shop data', async () => {
    const { deps } = setup();
    for (const handler of [handleShop, handleSnapshots, handlePromotions]) {
      expect((await handler(call('/x', 'GET'), deps)).status).toBe(401);
    }
    const forged = await handleShop(
      call('/api/shop', 'GET', undefined, { cookie: 'cm_session=forged.token.value' }),
      deps,
    );
    expect(forged.status).toBe(401);
  });

  it('blocks writes from another site or without an Origin header', async () => {
    const { deps } = setup();
    const { cookie } = await signIn(deps);
    const profile = loadSampleShop('kirana').shop;
    const evil = await handleShop(
      call('/api/shop', 'PUT', profile, { cookie, origin: 'https://evil.example' }),
      deps,
    );
    expect(evil.status).toBe(403);
    const req = new Request(`${ORIGIN}/api/shop`, {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(profile),
    });
    expect((await handleShop(req, deps)).status).toBe(403);
  });

  it('rate limits per address', async () => {
    const { deps } = setup({ limiter: createRateLimiter(1, 60_000) });
    expect((await handleAuth(call('/api/auth', 'GET'), deps)).status).toBe(200);
    expect((await handleAuth(call('/api/auth', 'GET'), deps)).status).toBe(429);
  });

  it('hides storage errors behind a generic 503 with a traceable id', async () => {
    const log = vi.fn();
    const { deps } = setup({
      getDb: async () => {
        throw new Error('connection string mongodb+srv://user:pass@cluster');
      },
      log,
    });
    const { cookie } = await signIn(setup().deps);
    const res = await handleShop(call('/api/shop', 'GET', undefined, { cookie }), deps);
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain('mongodb');
    expect(log.mock.calls[0]![0]).toContain(res.headers.get('x-request-id'));
    expect(log.mock.calls[0]![0]).not.toContain('pass');
  });
});

describe('shop data', () => {
  it('validates and saves the profile', async () => {
    const { deps } = setup();
    const { cookie } = await signIn(deps);
    const bad = await handleShop(
      call('/api/shop', 'PUT', { name: '', language: 'xx' }, { cookie }),
      deps,
    );
    expect(bad.status).toBe(400);
    const extra = await handleShop(
      call('/api/shop', 'PUT', { ...loadSampleShop('bakery').shop, isAdmin: true }, { cookie }),
      deps,
    );
    expect(extra.status).toBe(400);
  });

  it('saves one snapshot per day and lists recent history', async () => {
    const { deps, db } = setup();
    const { cookie } = await signIn(deps);
    const today = '2026-11-29'; // deps.today
    const { items } = loadSampleShop('bakery', today);
    const [d1, d2, d3] = [addDays(today, -1), today, addDays(today, 1)];
    for (const date of [d1, d2, d2, d3]) {
      const res = await handleSnapshots(
        call('/api/snapshots', 'POST', { date, items }, { cookie }),
        deps,
      );
      expect(res.status).toBe(200);
    }
    expect(db.docs.snapshots).toHaveLength(3);
    const res = await handleSnapshots(
      call('/api/snapshots?days=7', 'GET', undefined, { cookie }),
      deps,
    );
    const body = await res.json();
    expect(body.snapshots.map((s: { date: string }) => s.date)).toEqual([d1, d2, d3]);
  });

  it('rejects snapshots dated in the future or holding invalid items', async () => {
    const { deps } = setup();
    const { cookie } = await signIn(deps);
    const { items } = loadSampleShop('bakery');
    const future = await handleSnapshots(
      call('/api/snapshots', 'POST', { date: '2027-01-01', items }, { cookie }),
      deps,
    );
    expect(future.status).toBe(400);
    const backdated = await handleSnapshots(
      call('/api/snapshots', 'POST', { date: '2020-01-01', items }, { cookie }),
      deps,
    );
    expect(backdated.status).toBe(400);
    const badItems = await handleSnapshots(
      call(
        '/api/snapshots',
        'POST',
        { date: '2026-11-29', items: [{ name: 'x', qty: -1 }] },
        { cookie },
      ),
      deps,
    );
    expect(badItems.status).toBe(400);
  });

  it('keeps every shop inside its own records', async () => {
    const { deps } = setup();
    const asha = await signIn(deps, 'asha-000000000000000');
    const ravi = await signIn(deps, 'ravi-000000000000000');
    const { items } = loadSampleShop('kirana', '2026-11-29');
    await handleSnapshots(
      call('/api/snapshots', 'POST', { date: '2026-11-29', items }, { cookie: asha.cookie }),
      deps,
    );
    const ravisView = await handleSnapshots(
      call('/api/snapshots', 'GET', undefined, { cookie: ravi.cookie }),
      deps,
    );
    expect((await ravisView.json()).snapshots).toEqual([]);

    const created = await handlePromotions(
      call(
        '/api/promotions',
        'POST',
        { offerId: 'bread', kind: 'clearance', itemName: 'Bread', unitPrice: 35, unitsOffered: 12 },
        { cookie: asha.cookie },
      ),
      deps,
    );
    const { id } = await created.json();
    const hijack = await handlePromotions(
      call('/api/promotions', 'PATCH', { id, soldUnits: 5 }, { cookie: ravi.cookie }),
      deps,
    );
    expect(hijack.status).toBe(404);
  });

  it('records promotion results and refuses impossible sales', async () => {
    const { deps } = setup();
    const { cookie } = await signIn(deps);
    const created = await handlePromotions(
      call(
        '/api/promotions',
        'POST',
        { offerId: 'bread', kind: 'clearance', itemName: 'Bread', unitPrice: 35, unitsOffered: 12 },
        { cookie },
      ),
      deps,
    );
    expect(created.status).toBe(201);
    const { id } = await created.json();
    const tooMany = await handlePromotions(
      call('/api/promotions', 'PATCH', { id, soldUnits: 50 }, { cookie }),
      deps,
    );
    expect(tooMany.status).toBe(404);
    const ok = await handlePromotions(
      call('/api/promotions', 'PATCH', { id, soldUnits: 9 }, { cookie }),
      deps,
    );
    expect(ok.status).toBe(200);
    const list = await handlePromotions(
      call('/api/promotions', 'GET', undefined, { cookie }),
      deps,
    );
    expect((await list.json()).promotions[0]).toMatchObject({ itemName: 'Bread', soldUnits: 9 });

    const badId = await handlePromotions(
      call('/api/promotions', 'PATCH', { id: '../../etc', soldUnits: 1 }, { cookie }),
      deps,
    );
    expect(badId.status).toBe(400);
  });
});

describe('limits', () => {
  it('caps promotions per shop per day', async () => {
    const { deps, db } = setup();
    const { cookie } = await signIn(deps);
    const shopId = (db.docs.shops![0] as { _id: string })._id;
    for (let i = 0; i < MAX_PROMOTIONS_PER_DAY; i++) {
      db.docs.promotions = db.docs.promotions ?? [];
      db.docs.promotions.push({ shopId, sentAt: new Date() });
    }
    const res = await handlePromotions(
      call(
        '/api/promotions',
        'POST',
        { offerId: 'x', kind: 'clearance', itemName: 'X', unitPrice: 1, unitsOffered: 1 },
        { cookie },
      ),
      deps,
    );
    expect(res.status).toBe(429);
  });

  it('clamps how many days of history one request returns', async () => {
    const { deps, db } = setup();
    const { cookie } = await signIn(deps);
    const shopId = (db.docs.shops![0] as { _id: string })._id;
    db.docs.snapshots = [
      { shopId, date: '2026-06-01', items: [] },
      { shopId, date: '2026-11-20', items: [] },
    ];
    const res = await handleSnapshots(
      call(`/api/snapshots?days=${MAX_QUERY_DAYS + 300}`, 'GET', undefined, { cookie }),
      deps,
    );
    const dates = (await res.json()).snapshots.map((s: { date: string }) => s.date);
    expect(dates).toEqual(['2026-11-20']);
  });
});

describe('redirect sign-in nonce', () => {
  const withNonce = (nonce: string) =>
    setup({ verifyGoogle: async () => ({ sub: '77', name: 'Ravi', nonce }) }).deps;
  const login = (deps: AccountDeps, body: unknown) =>
    handleAuth(call('/api/auth', 'POST', body), deps);

  it('accepts a token whose nonce matches the one the browser sent', async () => {
    const nonce = 'n'.repeat(32);
    const res = await login(withNonce(nonce), { credential: 'x'.repeat(40), nonce });
    expect(res.status).toBe(200);
  });

  it('rejects a token replayed without its nonce or with another one', async () => {
    const deps = withNonce('a'.repeat(32));
    expect((await login(deps, { credential: 'x'.repeat(40) })).status).toBe(401);
    expect((await login(deps, { credential: 'x'.repeat(40), nonce: 'b'.repeat(32) })).status).toBe(
      401,
    );
  });
});

describe('GET /api/summary', () => {
  it('needs a signed-in shop', async () => {
    const { deps } = setup();
    expect((await handleSummary(call('/api/summary?days=30', 'GET'), deps)).status).toBe(401);
  });

  it('returns turnover for the shop and caps the range at a year', async () => {
    const { deps } = setup();
    const { cookie } = await signIn(deps);
    const { items } = loadSampleShop('bakery', '2026-11-29');
    for (const [date, cut] of [
      ['2026-11-28', 0],
      ['2026-11-29', 1],
    ] as const) {
      const shrunk = items.map((i) => ({ ...i, qty: Math.max(0, i.qty - cut) }));
      await handleSnapshots(
        call('/api/snapshots', 'POST', { date, items: shrunk }, { cookie }),
        deps,
      );
    }
    const res = await handleSummary(
      call('/api/summary?days=9999', 'GET', undefined, { cookie }),
      deps,
    );
    const body = await res.json();
    expect(body.days).toBe(30);
    expect(body.summary.days).toHaveLength(1);
    expect(body.summary.turnover).toBeGreaterThan(0);
  });
});

describe('DELETE /api/shop', () => {
  it('needs a signed-in shop and a same-site request', async () => {
    const { deps } = setup();
    expect((await handleShop(call('/api/shop', 'DELETE'), deps)).status).toBe(401);
    const { cookie } = await signIn(deps);
    const evil = await handleShop(
      call('/api/shop', 'DELETE', undefined, { cookie, origin: 'https://evil.example' }),
      deps,
    );
    expect(evil.status).toBe(403);
  });

  it('erases only this shop’s profile, history and offers, then signs out', async () => {
    const { deps, db } = setup();
    const one = await signIn(deps, 'user-one-1234567890');
    const two = await signIn(deps, 'user-two-1234567890');
    const { items } = loadSampleShop('bakery', '2026-11-29');
    for (const who of [one, two]) {
      await handleSnapshots(
        call('/api/snapshots', 'POST', { date: '2026-11-29', items }, { cookie: who.cookie }),
        deps,
      );
      await handlePromotions(
        call(
          '/api/promotions',
          'POST',
          { offerId: 'b1', kind: 'clearance', itemName: 'Bread', unitPrice: 38, unitsOffered: 5 },
          { cookie: who.cookie },
        ),
        deps,
      );
    }

    const res = await handleShop(
      call('/api/shop', 'DELETE', undefined, { cookie: one.cookie }),
      deps,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/);

    const left = (name: string) => db.docs[name]!.map((d) => String(d.shopId ?? d._id));
    expect(left('shops')).toEqual(['g_user-two-1234567890']);
    expect(left('snapshots')).toEqual(['g_user-two-1234567890']);
    expect(left('promotions')).toEqual(['g_user-two-1234567890']);
  });
});
