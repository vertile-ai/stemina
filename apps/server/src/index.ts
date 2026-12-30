import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import app from './app';
import { sql } from './db';

// The built web app (pnpm build) is served from the same origin, so the session cookie just works. In development
// the Vite dev server serves it instead and proxies /api here.
const webDist = path.relative(process.cwd(), path.resolve(import.meta.dirname, '../../web/dist'));
app.use('/*', serveStatic({ root: webDist }));
app.get('/*', serveStatic({ root: webDist, path: 'index.html' }));

// Local development listens on loopback only; a host (Railway, Fly, Docker) sets HOST=0.0.0.0 so its proxy can reach it.
const port = Number(process.env.PORT ?? 3100);
const hostname = process.env.HOST ?? '127.0.0.1';
const server = serve({ fetch: app.fetch, port, hostname }, () => console.log(`Server on http://${hostname}:${port}`));

// Deploys stop the old instance with SIGTERM: stop taking connections, close the database pool, then exit.
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    server.close();
    void sql.end({ timeout: 5 }).finally(() => process.exit(0));
  });
