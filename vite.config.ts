/// <reference types="vitest/config" />
import { resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** The repository root; the web app itself lives in /frontend. */
const ROOT = resolve(import.meta.dirname);

/** Routes served by the files in /api, exactly as Vercel deploys them. */
const API_ROUTES: Record<string, string> = Object.fromEntries(
  ['promo', 'health', 'auth', 'shop', 'snapshots', 'promotions', 'assistant', 'summary'].map(
    (name) => [`/api/${name}`, resolve(ROOT, 'api', `${name}.ts`)],
  ),
);

/**
 * Serves /api/* during `npm run dev` with the same handlers Vercel runs, so the
 * app works locally without the Vercel CLI.
 */
function localApi(): Plugin {
  return {
    name: 'countermate-local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        const file = API_ROUTES[path];
        if (!file) return next();
        try {
          const mod = (await server.ssrLoadModule(file)) as Record<string, unknown>;
          const handler = mod[req.method ?? 'GET'];
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            return res.end();
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (typeof v === 'string') headers.set(k, v);
          }
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
          const response = (await handler(
            new Request(`http://localhost${req.url}`, {
              method: req.method,
              headers,
              body: hasBody ? Buffer.concat(chunks) : undefined,
            }),
          )) as Response;
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Make server-only settings from a local .env visible to the API handlers.
  // None of these prefixes start with VITE_, so none reach the browser bundle.
  const env = loadEnv(mode, ROOT, ['GEMINI_', 'GROQ_', 'MONGODB_', 'GOOGLE_', 'SESSION_']);
  for (const [key, value] of Object.entries(env)) if (value) process.env[key] = value;

  return {
    root: resolve(ROOT, 'frontend'),
    envDir: ROOT,
    plugins: [react(), localApi()],
    build: { target: 'es2022', outDir: resolve(ROOT, 'dist'), emptyOutDir: true },
    test: {
      root: ROOT,
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.test.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        include: ['shared/core/**', 'frontend/src/services/**', 'backend/**'],
        reporter: ['text', 'html', 'lcov'],
        // CI fails if coverage drops below these floors.
        thresholds: { statements: 90, branches: 82, functions: 85, lines: 92 },
      },
    },
  };
});
