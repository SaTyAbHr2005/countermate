import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from 'jose';

export const SESSION_COOKIE = 'cm_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
let googleKeys: JWTVerifyGetKey | undefined;
const defaultGoogleKeys = () =>
  (googleKeys ??= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')));

export interface GoogleIdentity {
  sub: string;
  name?: string;
  /** Present on tokens from the redirect sign-in; checked against the one the browser sent. */
  nonce?: string;
}

/**
 * Verifies a Google Sign-In ID token: signature against Google's published
 * keys, issuer, audience (our client id) and expiry.
 */
export async function verifyGoogleCredential(
  credential: string,
  clientId: string,
  keys: JWTVerifyGetKey = defaultGoogleKeys(),
): Promise<GoogleIdentity | null> {
  try {
    const { payload } = await jwtVerify(credential, keys, {
      algorithms: ['RS256'],
      issuer: GOOGLE_ISSUERS,
      audience: clientId,
    });
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    const name = typeof payload.name === 'string' ? payload.name.slice(0, 60) : undefined;
    const nonce = typeof payload.nonce === 'string' ? payload.nonce : undefined;
    return nonce ? { sub: payload.sub, name, nonce } : { sub: payload.sub, name };
  } catch {
    return null;
  }
}

const secretKey = (secret: string) => {
  if (secret.length < MIN_SECRET_LENGTH) throw new Error('SESSION_SECRET is too short');
  return new TextEncoder().encode(secret);
};

export async function createSession(shopId: string, secret: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(shopId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey(secret));
}

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return undefined;
}

/** Returns the signed-in shop id, or null for a missing, forged or expired session. */
export async function readSession(request: Request, secret: string): Promise<string | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ['HS256'] });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

/** HttpOnly keeps the token away from page scripts; SameSite=Lax blocks cross-site posts. */
export const sessionCookie = (token: string) =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`;

export const clearedCookie = `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
