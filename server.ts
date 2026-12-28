import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_SUPABASE_URL = 'https://vjwmocxrqxdybaijhsuo.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_EMyrGkcPTnHhA_6koqbaUQ_hh04MM_s';

function resolveSupabaseOrigin(): string {
  const candidate = (process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (
    candidate &&
    /^https:\/\//i.test(candidate) &&
    !/YOUR_PROJECT|YOUR_REF|EXAMPLE\.COM|<|>/i.test(candidate)
  ) {
    return candidate;
  }
  return DEFAULT_SUPABASE_URL;
}

function resolveSupabaseKey(): string {
  const candidates = [
    process.env.VITE_SUPABASE_ANON_KEY,
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    process.env.VITE_SUPABASE_PUBLISH_KEY,
  ];
  for (const raw of candidates) {
    const candidate = (raw || '').trim();
    if (
      candidate &&
      !candidate.startsWith('sb_secret_') &&
      !/YOUR_|ANON_KEY|PLACEHOLDER|<|>/i.test(candidate) &&
      (candidate.startsWith('sb_publishable_') ||
        (candidate.startsWith('eyJ') && candidate.split('.').length === 3))
    ) {
      return candidate;
    }
  }
  return DEFAULT_SUPABASE_PUBLISHABLE_KEY;
}

const SUPABASE_ORIGIN = resolveSupabaseOrigin();
const DEFAULT_SUPABASE_KEY = resolveSupabaseKey();

const ALLOWED_PROXY_PREFIXES = ['/rest/v1/', '/auth/v1/', '/storage/v1/', '/functions/v1/'];

const FORWARDED_REQUEST_HEADERS = [
  'apikey',
  'accept',
  'accept-profile',
  'content-profile',
  'content-type',
  'prefer',
  'range',
  'if-match',
  'if-none-match',
];

async function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Health probe
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, upstream: SUPABASE_ORIGIN });
  });

  // Same-origin Supabase REST proxy (prevents browser CORS / iframe / ISP "Failed to fetch" errors)
  app.use(
    '/api/supabase',
    express.raw({ type: '*/*', limit: '25mb' }),
    async (req: Request, res: Response) => {
      try {
        const subPath = req.originalUrl.replace(/^\/api\/supabase/, '') || '/';
        const pathOnly = subPath.split('?')[0];

        const decodedPath = (() => {
          try {
            return decodeURIComponent(pathOnly);
          } catch {
            return pathOnly;
          }
        })();

        if (
          decodedPath.includes('..') ||
          !ALLOWED_PROXY_PREFIXES.some((prefix) => decodedPath.startsWith(prefix))
        ) {
          res.status(403).json({ message: 'Chemin Supabase non autorisé.' });
          return;
        }

        const targetUrl = `${SUPABASE_ORIGIN}${subPath}`;
        const outHeaders = new Headers();

        for (const headerName of FORWARDED_REQUEST_HEADERS) {
          const val = req.header(headerName);
          if (val) {
            outHeaders.set(headerName, val);
          }
        }

        if (!outHeaders.has('apikey')) {
          outHeaders.set('apikey', DEFAULT_SUPABASE_KEY);
        }

        // Only forward Authorization if it's a real JWT (not sb_publishable_ / sb_secret_)
        const incomingAuth = req.header('authorization');
        if (
          incomingAuth &&
          !incomingAuth.toLowerCase().includes('sb_publishable_') &&
          !incomingAuth.toLowerCase().includes('sb_secret_')
        ) {
          outHeaders.set('authorization', incomingAuth);
        }

        const method = req.method.toUpperCase();
        const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(method);
        const bodyBuffer = hasBody && Buffer.isBuffer(req.body) && req.body.length > 0
          ? req.body
          : undefined;

        const upstreamRes = await fetch(targetUrl, {
          method,
          headers: outHeaders,
          body: bodyBuffer,
          redirect: 'follow',
        });

        res.status(upstreamRes.status);

        const contentType = upstreamRes.headers.get('content-type');
        if (contentType) res.setHeader('content-type', contentType);
        const contentRange = upstreamRes.headers.get('content-range');
        if (contentRange) res.setHeader('content-range', contentRange);
        const contentProfile = upstreamRes.headers.get('content-profile');
        if (contentProfile) res.setHeader('content-profile', contentProfile);
        const preferenceApplied = upstreamRes.headers.get('preference-applied');
        if (preferenceApplied) res.setHeader('preference-applied', preferenceApplied);
        res.setHeader('cache-control', 'no-store');

        const payload = Buffer.from(await upstreamRes.arrayBuffer());
        res.send(payload);
      } catch (err) {
        console.error('[Supabase Proxy Error]', err);
        res.status(502).json({
          message: err instanceof Error ? err.message : 'Erreur proxy Supabase.',
        });
      }
    }
  );

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (Supabase proxy -> ${SUPABASE_ORIGIN})`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
