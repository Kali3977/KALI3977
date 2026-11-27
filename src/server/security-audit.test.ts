import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  generateSecureCode,
  getFlagHmacSecret,
  validateCustomRoomCode,
} from '../lib/domain/security.ts';
import { parsePositiveIntId } from '../lib/domain/security-hardening.ts';
import { isSafeExternalUrl } from '../lib/domain/rich-text.ts';
import {
  initializeGameSessionState,
  sanitizeSessionForPlayer,
} from '../lib/games/engines.ts';
import { createSecurityHeadersMiddleware } from './security-headers.ts';

test('AUDIT-01: getFlagHmacSecret fails closed in production and never uses a hardcoded static fallback', () => {
  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    FLAG_HMAC_SECRET: process.env.FLAG_HMAC_SECRET,
    SQL_PASSWORD: process.env.SQL_PASSWORD,
    SQL_DB_NAME: process.env.SQL_DB_NAME,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };

  try {
    delete process.env.FLAG_HMAC_SECRET;
    delete process.env.SQL_PASSWORD;
    delete process.env.SQL_DB_NAME;
    delete process.env.GEMINI_API_KEY;

    // Production without secrets must throw (fail closed)
    process.env.NODE_ENV = 'production';
    assert.throws(
      () => getFlagHmacSecret(),
      /FLAG_HMAC_SECRET.*required in production/i,
    );

    // Development/test without secrets generates a 64-char random hex secret (not a hardcoded string)
    process.env.NODE_ENV = 'test';
    const devSecret = getFlagHmacSecret();
    assert.notEqual(devSecret, 'kali3977-dev-ephemeral-flag-secret-change-in-prod');
    assert.match(devSecret, /^[a-f0-9]{64}$/);
    // Stable within the same process
    assert.equal(getFlagHmacSecret(), devSecret);
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('AUDIT-02: competition room code generator produces 60-bit codes and custom validator rejects weak codes', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const code = generateSecureCode('3977-CW', 3);
    assert.match(code, /^3977-CW-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    seen.add(code);
  }
  assert.equal(seen.size, 100);

  // Weak / invalid custom room codes must be rejected
  assert.equal(validateCustomRoomCode('ABCD').valid, false);
  assert.equal(validateCustomRoomCode('1234567').valid, false);
  assert.equal(validateCustomRoomCode('A-B-C-D-E').valid, false);
  assert.equal(validateCustomRoomCode('3977-CW-BAD!').valid, false);
  assert.equal(validateCustomRoomCode('3977 CW SPACE').valid, false);

  // Strong custom room codes must pass
  const ok = validateCustomRoomCode('3977-war-2026-alpha');
  assert.equal(ok.valid, true);
  assert.equal(ok.code, '3977-WAR-2026-ALPHA');
});

test('AUDIT-03: social deduction game snapshot strips correctIndex from availableTasks', () => {
  const rawState = initializeGameSessionState({
    engineType: 'social_deduction',
    gameSlug: 'insider-breach',
    mode: 'solo',
    players: [
      { id: 1, username: 'alice', displayName: 'Alice', side: 'neutral' },
      { id: 2, username: 'bob', displayName: 'Bob', side: 'neutral' },
      { id: 3, username: 'carol', displayName: 'Carol', side: 'neutral' },
    ],
    seed: 'test-seed-123',
  });

  const sanitized = sanitizeSessionForPlayer(rawState, 1, 'active');
  const tasks = sanitized.availableTasks as Array<Record<string, unknown>>;
  assert.ok(Array.isArray(tasks) && tasks.length > 0);
  for (const task of tasks) {
    assert.equal('correctIndex' in task, false, 'correctIndex must never be sent to clients');
    assert.equal(typeof task.id, 'string');
    assert.equal(typeof task.title, 'string');
    assert.ok(Array.isArray(task.options));
  }
});

test('AUDIT-04: isSafeExternalUrl blocks javascript/data/vbscript URLs and allows https/http', () => {
  assert.equal(isSafeExternalUrl('https://owasp.org/www-project-top-ten/'), true);
  assert.equal(isSafeExternalUrl('http://example.com/docs'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('JAVASCRIPT:alert(document.cookie)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeExternalUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeExternalUrl('/relative/path'), false);
  assert.equal(isSafeExternalUrl(''), false);
});

test('AUDIT-05: parsePositiveIntId rejects NaN, zero, negatives, floats, and non-numeric params', () => {
  assert.equal(parsePositiveIntId('42'), 42);
  assert.equal(parsePositiveIntId(7), 7);
  assert.equal(parsePositiveIntId('0'), null);
  assert.equal(parsePositiveIntId('-3'), null);
  assert.equal(parsePositiveIntId('abc'), null);
  assert.equal(parsePositiveIntId('12.5'), null);
  assert.equal(parsePositiveIntId('1e5'), null);
  assert.equal(parsePositiveIntId(undefined), null);
});

test('AUDIT-06: security headers middleware emits COOP, CORP, and X-Permitted-Cross-Domain-Policies', async () => {
  const app = express();
  app.use(createSecurityHeadersMiddleware({ isProduction: true }));
  app.get('/ping', (_req, res) => res.json({ ok: true }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/ping`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-site');
    assert.equal(res.headers.get('x-permitted-cross-domain-policies'), 'none');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('content-security-policy'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
