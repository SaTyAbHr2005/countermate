import type { Db } from 'mongodb';
import { json } from './http.js';

export type DbStatus = 'ok' | 'not_configured' | 'unreachable';

export interface HealthDeps {
  env: Record<string, string | undefined>;
  getDb: () => Promise<Db>;
  timeoutMs?: number;
}

/** Pings the database without ever exposing the connection string or the error. */
async function checkDb(deps: HealthDeps): Promise<DbStatus> {
  if (!deps.env.MONGODB_URI) return 'not_configured';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), deps.timeoutMs ?? 4_000);
  });
  try {
    const db = await Promise.race([deps.getDb(), timeout]);
    await Promise.race([db.command({ ping: 1 }), timeout]);
    return 'ok';
  } catch {
    return 'unreachable';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /api/health: whether each optional service is set up. Reports only
 * yes/no and a status word, never a value.
 */
export async function handleHealth(deps: HealthDeps): Promise<Response> {
  const { env } = deps;
  const db = await checkDb(deps);
  const signIn = Boolean(env.GOOGLE_CLIENT_ID && (env.SESSION_SECRET?.length ?? 0) >= 32);
  return json(db === 'unreachable' ? 503 : 200, {
    ok: db !== 'unreachable',
    ai: Boolean(env.GEMINI_API_KEY && env.GEMINI_MODEL),
    aiBackup: Boolean(env.GROQ_API_KEY && env.GROQ_MODEL),
    signIn,
    db,
  });
}
