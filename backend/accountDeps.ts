import type { AccountDeps } from './accounts.js';
import { getDb } from './db.js';
import { createRateLimiter } from './rateLimit.js';

/** Shared by every request one function instance serves: 60 per minute per address. */
const limiter = createRateLimiter(60, 60_000);

export const productionAccountDeps = (): AccountDeps => ({
  getDb,
  sessionSecret: process.env.SESSION_SECRET,
  googleClientId: process.env.GOOGLE_CLIENT_ID,
  limiter,
  log: (m) => console.warn(m),
});
