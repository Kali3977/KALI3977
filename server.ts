import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json';
import { createApiRouter } from './src/server/routes.ts';
import { createFirebaseAuthProxyRouter } from './src/server/firebase-auth-proxy.ts';
import { initRealtimeServer } from './src/server/realtime.ts';
import { logTerminalRunnerStartupStatus } from './src/server/terminal-routes.ts';
import { startCyberWarScheduler } from './src/server/cyber-war-scheduler.ts';
import {
  createSecurityHeadersMiddleware,
  isSourceMapRequest,
} from './src/server/security-headers.ts';
import { rewriteHtmlSeoUrls } from './src/lib/seo.ts';
import { getFlagHmacSecret } from './src/lib/domain/security.ts';
import {
  isAllowedBrowserOrigin,
  logStructuredError,
} from './src/lib/domain/security-hardening.ts';
import { ensureSeeded } from './src/db/seed.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startServer() {
  // Validate HMAC secret early on startup
  try {
    getFlagHmacSecret();
  } catch (err) {
    logStructuredError('server.flag_hmac_secret_warning', err);
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const httpServer = http.createServer(app);

  // Block source maps in production
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (IS_PRODUCTION && isSourceMapRequest(req.path)) {
      return res.status(404).end();
    }
    return next();
  });

  // Security headers + CSP
  app.use(
    createSecurityHeadersMiddleware({
      isProduction: IS_PRODUCTION,
      authDomain: firebaseConfig.authDomain,
      standaloneFrameguard: process.env.STANDALONE_FRAMEGUARD === 'true',
    }),
  );

  // Same-origin Firebase auth proxy routes (`/__/auth/*`, `/__/firebase/*`)
  app.use(createFirebaseAuthProxyRouter());

  // Strict CORS & cache-control policy for /api
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const requestHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : undefined) || req.headers.host;

    if (origin && isAllowedBrowserOrigin({ origin, requestHost })) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Kali-Session-Id',
      );
    }

    if (
      req.path.startsWith('/admin') ||
      req.path.startsWith('/auth') ||
      req.path.startsWith('/arena') ||
      req.path.startsWith('/ip-reports')
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Mount full KALI3977 API router
  app.use('/api', createApiRouter());

  // Explicit PWA manifest & OG card serving
  const publicDir = path.join(__dirname, 'public');
  app.get('/manifest.json', (_req: Request, res: Response) => {
    const manifestPath = path.join(publicDir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      res.type('application/manifest+json');
      return res.sendFile(manifestPath);
    }
    return res.status(404).end();
  });

  app.get('/og-image.png', (_req: Request, res: Response) => {
    const ogPath = path.join(publicDir, 'og-image.png');
    if (fs.existsSync(ogPath)) {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.sendFile(ogPath);
    }
    return res.status(404).end();
  });

  // WebSocket server (/ws + /ws/terminal)
  initRealtimeServer(httpServer);

  const distDir = path.join(__dirname, 'dist');
  const shouldServeStatic = IS_PRODUCTION && fs.existsSync(path.join(distDir, 'index.html'));

  if (!shouldServeStatic) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const url = req.originalUrl;
        const indexPath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(indexPath, 'utf-8');
        template = rewriteHtmlSeoUrls(template, process.env.APP_URL);
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(template);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    app.use(express.static(distDir, { index: false }));
    app.use(express.static(publicDir, { index: false }));

    app.get('*', (_req: Request, res: Response, next: NextFunction) => {
      try {
        const indexPath = path.join(distDir, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const html = rewriteHtmlSeoUrls(rawHtml, process.env.APP_URL);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  // Global error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;

    if (status === 413) {
      return res.status(413).json({ error: 'Request payload is too large.' });
    }
    if (status === 400 && (err as { type?: string })?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }

    logStructuredError('server.unhandled_error', err);
    const safeStatus = status >= 400 && status < 600 ? status : 500;
    const safeMessage =
      safeStatus === 400
        ? 'Invalid request.'
        : safeStatus === 401
          ? 'Authentication required.'
          : safeStatus === 403
            ? 'Access denied.'
            : safeStatus === 404
              ? 'Resource not found.'
              : safeStatus === 429
                ? 'Too many requests.'
                : 'Internal server error.';
    return res.status(safeStatus).json({ error: safeMessage });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`KALI3977 server listening on http://0.0.0.0:${PORT}`);
    logTerminalRunnerStartupStatus();
    void ensureSeeded().finally(() => {
      startCyberWarScheduler();
    });
  });
}

startServer().catch((err) => {
  logStructuredError('server.startup_fatal', err);
  process.exit(1);
});
