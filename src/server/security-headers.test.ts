import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  buildContentSecurityPolicy,
  createSecurityHeadersMiddleware,
  isSourceMapRequest,
  isVerifiedHttpsRequest,
} from './security-headers.ts';

test('SEC-01 & SEC-02: security header helpers construct strict CSP, guard HSTS to verified HTTPS prod, and detect .map paths', async () => {
  assert.equal(isSourceMapRequest('/assets/index-123.js.map'), true);
  assert.equal(isSourceMapRequest('/assets/index-123.js.map?v=1'), true);
  assert.equal(isSourceMapRequest('/assets/index-123.js'), false);

  assert.equal(
    isVerifiedHttpsRequest({
      secure: false,
      headers: { host: 'localhost:3000', 'x-forwarded-proto': 'https' },
      hostname: 'localhost',
    }),
    false,
  );
  assert.equal(
    isVerifiedHttpsRequest({
      secure: false,
      headers: { host: 'kali3977.example.com', 'x-forwarded-proto': 'https' },
      hostname: 'kali3977.example.com',
    }),
    true,
  );

  const prodCsp = buildContentSecurityPolicy({
    isProduction: true,
    isHttps: true,
    authDomain: 'pacific-quill-c83d0.firebaseapp.com',
  });
  assert.match(prodCsp, /script-src 'self' https:\/\/apis\.google\.com https:\/\/accounts\.google\.com https:\/\/www\.gstatic\.com/);
  assert.equal(prodCsp.includes("'unsafe-eval'"), false);
  assert.equal(prodCsp.includes("script-src 'self' 'unsafe-inline'"), false);
  assert.match(prodCsp, /frame-ancestors 'self' https:\/\/aistudio\.google\.com/);
  assert.match(prodCsp, /upgrade-insecure-requests/);

  const authProxyProdCsp = buildContentSecurityPolicy({
    isProduction: true,
    isHttps: true,
    authDomain: 'pacific-quill-c83d0.firebaseapp.com',
    isFirebaseAuthProxy: true,
  });
  assert.match(authProxyProdCsp, /'nonce-firebase-auth-helper'/);
  assert.match(authProxyProdCsp, /https:\/\/www\.gstatic\.com/);

  const app = express();
  app.use(
    createSecurityHeadersMiddleware({
      isProduction: true,
      authDomain: 'pacific-quill-c83d0.firebaseapp.com',
    }),
  );
  app.use((req, res, next) => {
    if (isSourceMapRequest(req.path)) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    next();
  });
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.get('/__/auth/handler', (_req, res) => res.type('text/html').send('<html></html>'));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  try {
    const localRes = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(localRes.status, 200);
    assert.equal(localRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(localRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(localRes.headers.get('content-security-policy'));
    assert.equal(localRes.headers.get('strict-transport-security'), null);

    const authHandlerRes = await fetch(`http://127.0.0.1:${port}/__/auth/handler`);
    assert.equal(authHandlerRes.status, 200);
    assert.match(
      authHandlerRes.headers.get('content-security-policy') || '',
      /'nonce-firebase-auth-helper'/,
    );

    const mapRes = await fetch(`http://127.0.0.1:${port}/assets/app.js.map`);
    assert.equal(mapRes.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('SEO-01: public/manifest.json is valid JSON referencing existing PNG assets', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const manifestPath = path.resolve(process.cwd(), 'public', 'manifest.json');
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const parsed = JSON.parse(raw) as {
    name?: string;
    short_name?: string;
    icons?: Array<{ src?: string; sizes?: string; type?: string }>;
  };
  assert.ok(parsed.name && parsed.name.includes('KALI3977'));
  assert.equal(parsed.short_name, 'KALI3977');
  assert.ok(Array.isArray(parsed.icons) && parsed.icons.length >= 2);
  for (const icon of parsed.icons) {
    const src = icon.src;
    assert.ok(typeof src === 'string' && src.startsWith('/'));
    const assetPath = path.resolve(process.cwd(), 'public', src.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(assetPath), true, `Missing manifest icon asset: ${assetPath}`);
  }
  const ogPath = path.resolve(process.cwd(), 'public', 'og-image.png');
  assert.equal(fs.existsSync(ogPath), true, 'Missing /public/og-image.png');
});
