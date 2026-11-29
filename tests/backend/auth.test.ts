// @vitest-environment node
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import {
  createSession,
  readSession,
  SESSION_COOKIE,
  sessionCookie,
  verifyGoogleCredential,
} from '../../backend/auth';

const SECRET = 'x'.repeat(48);
const CLIENT_ID = 'client-123.apps.googleusercontent.com';

async function googleSetup() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
  const keys = createLocalJWKSet({ keys: [jwk] });
  const token = (claims: Record<string, unknown>, opts: { exp?: string } = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuedAt()
      .setExpirationTime(opts.exp ?? '10m')
      .sign(privateKey);
  return { keys, token };
}

describe('verifyGoogleCredential', () => {
  it('accepts a token signed by Google for our client id', async () => {
    const { keys, token } = await googleSetup();
    const credential = await token({
      iss: 'https://accounts.google.com',
      aud: CLIENT_ID,
      sub: '1098',
      name: 'Asha',
    });
    await expect(verifyGoogleCredential(credential, CLIENT_ID, keys)).resolves.toEqual({
      sub: '1098',
      name: 'Asha',
    });
  });

  it.each([
    ['another app', { iss: 'https://accounts.google.com', aud: 'other-app', sub: '1' }],
    ['another issuer', { iss: 'https://evil.example', aud: CLIENT_ID, sub: '1' }],
    ['no subject', { iss: 'https://accounts.google.com', aud: CLIENT_ID }],
  ])('rejects a token issued for %s', async (_label, claims) => {
    const { keys, token } = await googleSetup();
    await expect(verifyGoogleCredential(await token(claims), CLIENT_ID, keys)).resolves.toBeNull();
  });

  it('rejects expired, forged and garbage tokens', async () => {
    const { keys, token } = await googleSetup();
    const claims = { iss: 'accounts.google.com', aud: CLIENT_ID, sub: '1' };
    const expired = await token(claims, { exp: '-1m' });
    const forged = await (await googleSetup()).token(claims);
    for (const credential of [expired, forged, 'not-a-jwt']) {
      await expect(verifyGoogleCredential(credential, CLIENT_ID, keys)).resolves.toBeNull();
    }
  });
});

describe('sessions', () => {
  const withCookie = (cookie: string) =>
    new Request('http://localhost/api/shop', { headers: { cookie } });

  it('round-trips the shop id through an HttpOnly, SameSite cookie', async () => {
    const token = await createSession('g_1098', SECRET);
    const cookie = sessionCookie(token);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    const req = withCookie(`theme=dark; ${SESSION_COOKIE}=${token}`);
    await expect(readSession(req, SECRET)).resolves.toBe('g_1098');
  });

  it('rejects a session signed with another secret or tampered with', async () => {
    const token = await createSession('g_1098', SECRET);
    const other = await createSession('g_1098', 'y'.repeat(48));
    const tampered = `${token.slice(0, -2)}xx`;
    for (const t of [other, tampered, '']) {
      await expect(readSession(withCookie(`${SESSION_COOKIE}=${t}`), SECRET)).resolves.toBeNull();
    }
    await expect(readSession(withCookie(''), SECRET)).resolves.toBeNull();
  });

  it('refuses to sign with a weak secret', async () => {
    await expect(createSession('g_1', 'short')).rejects.toThrow('too short');
  });
});
