// @vitest-environment node
import type { Db } from 'mongodb';
import { handleHealth } from '../../backend/health';

const pingingDb = (ping: () => Promise<unknown>) => async () =>
  ({ command: ping }) as unknown as Db;

describe('GET /api/health', () => {
  it('reports every optional service as off when nothing is configured', async () => {
    const res = await handleHealth({ env: {}, getDb: vi.fn() });
    expect(await res.json()).toEqual({
      ok: true,
      ai: false,
      aiBackup: false,
      signIn: false,
      db: 'not_configured',
    });
  });

  it('reports configured services without revealing any value', async () => {
    const env = {
      GEMINI_API_KEY: 'secret-key',
      GEMINI_MODEL: 'gemini-x',
      GROQ_API_KEY: 'groq-secret',
      GROQ_MODEL: 'openai/gpt-oss-120b',
      GOOGLE_CLIENT_ID: 'client',
      SESSION_SECRET: 's'.repeat(40),
      MONGODB_URI: 'mongodb+srv://user:pass@cluster',
    };
    const res = await handleHealth({ env, getDb: pingingDb(async () => ({ ok: 1 })) });
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      ok: true,
      ai: true,
      aiBackup: true,
      signIn: true,
      db: 'ok',
    });
    for (const value of Object.values(env)) expect(text).not.toContain(value);
  });

  it('does not count a short session secret as sign-in ready', async () => {
    const res = await handleHealth({
      env: { GOOGLE_CLIENT_ID: 'client', SESSION_SECRET: 'short' },
      getDb: vi.fn(),
    });
    expect((await res.json()).signIn).toBe(false);
  });

  it('answers 503 when the database cannot be reached or hangs', async () => {
    const env = { MONGODB_URI: 'mongodb+srv://x' };
    const failing = await handleHealth({
      env,
      getDb: async () => {
        throw new Error('bad auth for user:pass');
      },
    });
    expect(failing.status).toBe(503);
    expect(await failing.text()).not.toContain('pass');

    const hanging = await handleHealth({
      env,
      getDb: pingingDb(() => new Promise(() => {})),
      timeoutMs: 20,
    });
    expect((await hanging.json()).db).toBe('unreachable');
  });
});
