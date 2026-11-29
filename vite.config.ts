/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Routes served by the files in /api, exactly as Vercel deploys them. */
const API_ROUTES: Record<string, string> = {
  '/api/promo': '/api/promo.ts',
  '/api/health': '/api/health.ts',
  '/api/auth': '/api/auth.ts',
  '/api/shop': '/api/shop.ts',
  '/api/snapshots': '/api/snapshots.ts',
  '/api/promotions': '/api/promotions.ts',
};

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
  const env = loadEnv(mode, process.cwd(), ['GEMINI_', 'MONGODB_', 'GOOGLE_', 'SESSION_']);
  for (const [key, value] of Object.entries(env)) if (value) process.env[key] = value;

  return {
    plugins: [react(), localApi()],
    build: { target: 'es2022' },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.test.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        include: ['src/core/**', 'src/services/**', 'server/**'],
        reporter: ['text', 'html', 'lcov'],
      },
    },
  };
});
