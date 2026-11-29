import type { Db } from 'mongodb';
import { z } from 'zod';
import { addDays, todayIso } from '../shared/core/dates.js';
import { summarizeSales } from '../shared/core/history.js';
import { ItemSchema, ShopSchema } from '../shared/core/schema.js';
import {
  clearedCookie,
  createSession,
  readSession,
  sessionCookie,
  verifyGoogleCredential,
} from './auth.js';
import { ConfigError } from './db.js';
import { json, readJson, sameOrigin } from './http.js';
import { clientKey, type RateLimiter } from './rateLimit.js';
import {
  addPromotion,
  countPromotionsSince,
  defaultProfile,
  ensureShop,
  getShop,
  listPromotions,
  listSnapshots,
  recordSold,
  saveShop,
  deleteShopData,
  saveSnapshot,
} from './store.js';

export interface AccountDeps {
  getDb: () => Promise<Db>;
  sessionSecret?: string;
  googleClientId?: string;
  limiter: RateLimiter;
  verifyGoogle?: typeof verifyGoogleCredential;
  today?: () => string;
  log?: (message: string) => void;
}

const SMALL_BODY = 8 * 1024;
const SNAPSHOT_BODY = 1024 * 1024;
/** Snapshots are today's stock only (a day either side for time zones). */
const MAX_HISTORY_DAYS = 1;
/** How many days one GET may return, keeping responses well under Vercel's 4.5 MB cap. */
export const MAX_QUERY_DAYS = 90;
/** Promotions one shop may log per day, so a single account cannot fill the database. */
export const MAX_PROMOTIONS_PER_DAY = 200;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const LoginSchema = z
  .object({
    credential: z.string().min(20).max(4096),
    nonce: z
      .string()
      .regex(/^[A-Za-z0-9_-]{16,128}$/)
      .optional(),
  })
  .strict();
const SnapshotSchema = z.object({ date: isoDate, items: z.array(ItemSchema).max(2000) }).strict();
const NewPromotionSchema = z
  .object({
    offerId: z.string().trim().min(1).max(120),
    kind: z.enum(['clearance', 'bundle']),
    itemName: z.string().trim().min(1).max(80),
    unitPrice: z.number().finite().min(0).max(1_000_000),
    unitsOffered: z.number().int().min(1).max(100_000),
  })
  .strict();
const SoldSchema = z
  .object({
    id: z.string().regex(/^[a-f0-9]{24}$/),
    soldUnits: z.number().int().min(0).max(100_000),
  })
  .strict();

const unauthorized = () => json(401, { error: 'Please sign in.' });
const forbidden = () => json(403, { error: 'Cross-site request blocked.' });
const invalid = () => json(400, { error: 'Request does not match the expected shape.' });
const tooMany = () =>
  json(429, { error: 'Too many requests. Try again in a minute.' }, { 'Retry-After': '60' });

/** Parses ?days=N, clamped to a sensible range. */
function daysParam(request: Request, fallback: number): number {
  const raw = Number(new URL(request.url).searchParams.get('days'));
  return Number.isInteger(raw) && raw >= 1 && raw <= MAX_QUERY_DAYS ? raw : fallback;
}

/**
 * Wraps a handler with the checks every account route shares: request id,
 * configuration, rate limit, CSRF origin check on writes, session lookup and
 * a storage error boundary that never leaks internals.
 */
async function guarded(
  request: Request,
  deps: AccountDeps,
  needsShop: boolean,
  run: (ctx: { shopId: string | null; db: () => Promise<Db> }) => Promise<Response>,
): Promise<Response> {
  const requestId = crypto.randomUUID();
  const finish = (res: Response) => {
    res.headers.set('X-Request-Id', requestId);
    return res;
  };

  if (!deps.sessionSecret) return finish(json(503, { error: 'Accounts are not configured.' }));
  if (!deps.limiter.allow(clientKey(request.headers))) return finish(tooMany());
  if (request.method !== 'GET' && !sameOrigin(request)) return finish(forbidden());

  const shopId = await readSession(request, deps.sessionSecret);
  if (needsShop && !shopId) return finish(unauthorized());

  try {
    return finish(await run({ shopId, db: deps.getDb }));
  } catch (err) {
    const kind = err instanceof ConfigError ? 'config' : (err as Error)?.name || 'unknown';
    deps.log?.(`accounts ${requestId}: storage error (${kind})`);
    return finish(json(503, { error: 'Storage is unavailable. Try again shortly.' }));
  }
}

/** GET: who am I. POST: sign in with a Google credential. DELETE: sign out. */
export function handleAuth(request: Request, deps: AccountDeps): Promise<Response> {
  return guarded(request, deps, false, async ({ shopId, db }) => {
    if (request.method === 'GET') {
      // The client id is public by design; the browser needs it to show the button.
      if (!shopId)
        return json(200, { signedIn: false, googleClientId: deps.googleClientId ?? null });
      return json(200, { signedIn: true, shop: await getShop(await db(), shopId) });
    }

    if (request.method === 'DELETE') {
      return json(200, { signedIn: false }, { 'Set-Cookie': clearedCookie });
    }

    if (!deps.googleClientId) return json(503, { error: 'Sign-in is not configured.' });
    const body = await readJson(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) return invalid();

    const verify = deps.verifyGoogle ?? verifyGoogleCredential;
    const identity = await verify(parsed.data.credential, deps.googleClientId);
    // A token carrying a nonce must come with the same nonce the browser created.
    if (!identity || identity.nonce !== parsed.data.nonce) {
      return json(401, { error: 'Sign-in could not be verified.' });
    }

    // The Google account id is the shop id; the raw id is never shown to users.
    const id = `g_${identity.sub}`;
    const shop = await ensureShop(await db(), id, defaultProfile(identity.name));
    const token = await createSession(id, deps.sessionSecret!);
    return json(200, { signedIn: true, shop }, { 'Set-Cookie': sessionCookie(token) });
  });
}

/** GET: the shop profile. PUT: replace it. */
export function handleShop(request: Request, deps: AccountDeps): Promise<Response> {
  return guarded(request, deps, true, async ({ shopId, db }) => {
    if (request.method === 'GET') return json(200, { shop: await getShop(await db(), shopId!) });
    if (request.method === 'DELETE') {
      // The owner's right to erase: profile, every saved day and every offer, then sign out.
      await deleteShopData(await db(), shopId!);
      return json(200, { deleted: true }, { 'Set-Cookie': clearedCookie });
    }
    const body = await readJson(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const parsed = ShopSchema.strict().safeParse(body);
    if (!parsed.success) return invalid();
    await saveShop(await db(), shopId!, parsed.data);
    return json(200, { shop: parsed.data });
  });
}

/** Longest range the sales summary covers: a year, plus a day for the first day's sales. */
export const MAX_SUMMARY_DAYS = 366;

/**
 * GET ?days=N (1 to 366): sales, turnover and stock value per day and month,
 * plus the top items, computed on the server so a year stays a few KB.
 */
export function handleSummary(request: Request, deps: AccountDeps): Promise<Response> {
  return guarded(request, deps, true, async ({ shopId, db }) => {
    if (request.method !== 'GET') return json(405, { error: 'Use GET.' });
    const today = (deps.today ?? todayIso)();
    const raw = Number(new URL(request.url).searchParams.get('days'));
    const days = Number.isInteger(raw) && raw >= 1 && raw <= MAX_SUMMARY_DAYS ? raw : 30;
    const since = addDays(today, -days + 1);
    // One extra day back, so the first day in range has a day to compare with.
    const snapshots = await listSnapshots(await db(), shopId!, addDays(since, -1), {
      limit: days + 1,
      slim: true,
    });
    return json(200, { days, summary: summarizeSales(snapshots, since) });
  });
}

/** GET ?days=N: recent daily stock snapshots. POST: save today's stock. */
export function handleSnapshots(request: Request, deps: AccountDeps): Promise<Response> {
  return guarded(request, deps, true, async ({ shopId, db }) => {
    const today = (deps.today ?? todayIso)();
    if (request.method === 'GET') {
      const since = addDays(today, -daysParam(request, 30));
      return json(200, { snapshots: await listSnapshots(await db(), shopId!, since) });
    }
    const body = await readJson(request, SNAPSHOT_BODY);
    if (body instanceof Response) return body;
    const parsed = SnapshotSchema.safeParse(body);
    if (!parsed.success) return invalid();
    // Allow a day either side of the server's date for time zones.
    const { date } = parsed.data;
    if (date > addDays(today, 1) || date < addDays(today, -MAX_HISTORY_DAYS)) return invalid();
    await saveSnapshot(await db(), shopId!, parsed.data);
    return json(200, { saved: date });
  });
}

/** GET ?days=N: promotions sent. POST: log one as sent. PATCH: record units sold. */
export function handlePromotions(request: Request, deps: AccountDeps): Promise<Response> {
  return guarded(request, deps, true, async ({ shopId, db }) => {
    if (request.method === 'GET') {
      const since = new Date(Date.now() - daysParam(request, 30) * 86_400_000);
      return json(200, { promotions: await listPromotions(await db(), shopId!, since) });
    }
    const body = await readJson(request, SMALL_BODY);
    if (body instanceof Response) return body;

    if (request.method === 'PATCH') {
      const parsed = SoldSchema.safeParse(body);
      if (!parsed.success) return invalid();
      const ok = await recordSold(await db(), shopId!, parsed.data.id, parsed.data.soldUnits);
      return ok ? json(200, { updated: true }) : json(404, { error: 'Promotion not found.' });
    }

    const parsed = NewPromotionSchema.safeParse(body);
    if (!parsed.success) return invalid();
    const database = await db();
    if (
      (await countPromotionsSince(database, shopId!, new Date(Date.now() - 86_400_000))) >=
      MAX_PROMOTIONS_PER_DAY
    ) {
      return tooMany();
    }
    const id = await addPromotion(database, shopId!, parsed.data);
    return json(201, { id });
  });
}
