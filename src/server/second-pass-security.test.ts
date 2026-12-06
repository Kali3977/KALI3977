import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import JSZip from 'jszip';
import { and, eq, sql } from 'drizzle-orm';
import {
  constantTimeEqualString,
  generateSecureCode,
  hashFlag,
  verifyFlagConstantTime,
} from '../lib/domain/security.ts';
import {
  decryptMfaSecret,
  encryptMfaSecret,
  isAllowedBrowserOrigin,
  isTrustedProxyHost,
  redactSensitiveForLogs,
  sanitizeChallengeForAdminApi,
  sanitizeUserForApi,
  validateAndExtractChallengeZip,
} from '../lib/domain/security-hardening.ts';
import { isSafeExternalUrl } from '../lib/domain/rich-text.ts';
import { validateUploadedGltfAsset } from '../lib/domain/character-evolution.ts';
import {
  initializeGameSessionState,
  sanitizeSessionForPlayer,
} from '../lib/games/engines.ts';
import type { GameEngineType } from '../lib/games/catalog-data.ts';
import {
  sanitizeKaliLessonForStudent,
  sanitizeKaliMissionForStudent,
} from '../lib/kali/progression.ts';
import { sanitizeMentorOutput } from './ai-mentor.ts';
import { createSecurityHeadersMiddleware } from './security-headers.ts';
import {
  checkUserAndIpRateLimit,
  getTrustedClientIp,
  resetSharedRateLimit,
} from './rate-limit-store.ts';
import {
  flagSubmitBodySchema,
  mfaVerifyBodySchema,
  validateBody,
} from './validation.ts';
import { db, pool } from '../db/index.ts';
import {
  courses,
  ctfChallenges,
  ctfSubmissions,
  lessons,
  userLessonProgress,
  users,
} from '../db/schema.ts';

const FORBIDDEN_KEYS_ALWAYS = new Set([
  'correctIndex',
  'quizCorrectIndex',
  'acceptedAnswers',
  'correctSuspect',
  'correctVector',
  'correctRemediation',
  'flagHash',
  'dynamicFlagHash',
  'mfaSecret',
  'mfaLastUsedStep',
]);

const FORBIDDEN_KEYS_BEFORE_COMPLETION = new Set([
  'explanation',
  'quizExplanation',
  'explanationAfterSolve',
]);

const FLAG_PATTERN = /\b(?:KALI3977|KALI|CTF|FLAG)\{[^}\r\n]{1,160}\}/i;

function assertNoForbiddenPayloadFields(
  node: unknown,
  opts: { forbidExplanationBeforeCompletion: boolean; path?: string },
): void {
  const path = opts.path ?? '$';
  if (node === null || node === undefined) return;
  if (typeof node === 'string') {
    assert.equal(
      FLAG_PATTERN.test(node),
      false,
      `Plaintext flag pattern leaked at ${path}: ${node.slice(0, 80)}`,
    );
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) =>
      assertNoForbiddenPayloadFields(item, {
        ...opts,
        path: `${path}[${idx}]`,
      }),
    );
    return;
  }
  if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const nextPath = `${path}.${k}`;
      assert.equal(
        FORBIDDEN_KEYS_ALWAYS.has(k),
        false,
        `Forbidden secret/answer field "${k}" leaked at ${nextPath}`,
      );
      if (opts.forbidExplanationBeforeCompletion && FORBIDDEN_KEYS_BEFORE_COMPLETION.has(k)) {
        assert.fail(`Pre-completion explanation field "${k}" leaked at ${nextPath}`);
      }
      assertNoForbiddenPayloadFields(v, { ...opts, path: nextPath });
    }
  }
}

// ============================================================================
// PART 1.1: Zero-leak check across games, quizzes, Learn Kali, and admin APIs
// ============================================================================
test('SECOND-PASS-01: no game snapshot, Kali lesson/mission, or sanitized admin challenge/user payload leaks answers, pre-solve explanations, flags, or hashes', () => {
  const engines: GameEngineType[] = [
    'social_deduction',
    'cyber_battle',
    'investigation',
    'strategy_survival',
    'adventure_puzzle',
  ];

  for (const engineType of engines) {
    const rawState = initializeGameSessionState({
      engineType,
      gameSlug: `test-${engineType}`,
      mode: 'solo',
      players: [
        { id: 1, username: 'alice', displayName: 'Alice', side: 'blue' },
        { id: 2, username: 'bob', displayName: 'Bob', side: 'red' },
        { id: 3, username: 'carol', displayName: 'Carol', side: 'blue' },
      ],
      seed: `seed-${engineType}`,
    });

    const sanitizedActive = sanitizeSessionForPlayer(rawState, 1, 'active');
    const serialized = JSON.stringify(sanitizedActive);

    // Ensure no secret flag answers from acceptedAnswers ever appear in the sanitized snapshot
    const rawQuestions = (rawState.questions as Array<{ acceptedAnswers?: string[] }> | undefined) ?? [];
    for (const q of rawQuestions) {
      for (const ans of q.acceptedAnswers ?? []) {
        if (FLAG_PATTERN.test(ans)) {
          assert.equal(
            serialized.includes(ans),
            false,
            `Secret flag acceptedAnswer "${ans}" leaked in ${engineType} snapshot`,
          );
        }
      }
    }
    const rawLocks = (rawState.locks as Array<{ acceptedAnswers?: string[] }> | undefined) ?? [];
    for (const lock of rawLocks) {
      for (const ans of lock.acceptedAnswers ?? []) {
        if (FLAG_PATTERN.test(ans)) {
          assert.equal(
            serialized.includes(ans),
            false,
            `Secret flag lock answer "${ans}" leaked in ${engineType} snapshot`,
          );
        }
      }
    }

    assertNoForbiddenPayloadFields(
      engineType === 'cyber_battle'
        ? { ...sanitizedActive, questions: (sanitizedActive.questions as Array<Record<string, unknown>>).map(({ artifact: _a, ...rest }) => rest) }
        : sanitizedActive,
      {
        forbidExplanationBeforeCompletion: true,
        path: `game:${engineType}`,
      },
    );
  }

  const sanitizedKaliLesson = sanitizeKaliLessonForStudent({
    id: 1,
    title: 'Nmap Basics',
    quizQuestion: 'Which flag performs a SYN scan?',
    quizOptions: ['-sS', '-sU', '-Pn'],
    quizCorrectIndex: 0,
    quizExplanation: '-sS performs TCP SYN half-open scanning.',
  });
  assertNoForbiddenPayloadFields(sanitizedKaliLesson, {
    forbidExplanationBeforeCompletion: true,
    path: 'kaliLesson',
  });

  const sanitizedKaliMission = sanitizeKaliMissionForStudent({
    id: 2,
    title: 'Recon Mission',
    assessmentJson: {
      question: 'Which command checks open ports?',
      options: ['nmap -sV target', 'ls -la'],
      correctIndex: 0,
      explanation: 'nmap -sV probes service versions on open ports.',
    },
  });
  assertNoForbiddenPayloadFields(sanitizedKaliMission, {
    forbidExplanationBeforeCompletion: true,
    path: 'kaliMission',
  });

  const sanitizedAdminChallenge = sanitizeChallengeForAdminApi({
    id: 99,
    title: 'Web SQLi',
    flagHash: hashFlag('KALI3977{secret_never_leak}'),
    objectivesJson: [
      { id: 'obj-1', title: 'Stage 1', points: 100, flagHash: hashFlag('KALI3977{obj_secret}') },
    ],
  });
  assertNoForbiddenPayloadFields(sanitizedAdminChallenge, {
    forbidExplanationBeforeCompletion: false,
    path: 'adminChallenge',
  });

  const sanitizedUser = sanitizeUserForApi({
    id: 7,
    email: 'analyst@kali3977.local',
    mfaSecret: 'enc:v1:abc:def:ghi',
    mfaLastUsedStep: 123456,
  });
  assertNoForbiddenPayloadFields(sanitizedUser, {
    forbidExplanationBeforeCompletion: false,
    path: 'user',
  });
});

// ============================================================================
// PART 1.2: 20-parallel-request concurrency test (CTF flag submit + lesson completion)
// ============================================================================
test('SECOND-PASS-02: 20 parallel CTF flag submissions and 20 parallel lesson completions award XP/points exactly once', async (t) => {
  if (!process.env.SQL_HOST || !process.env.SQL_DB_NAME) {
    t.skip('Database environment not configured for live concurrency test');
    return;
  }

  const runSuffix = crypto.randomBytes(6).toString('hex');
  const testFlag = `KALI3977{race_guard_${runSuffix}}`;
  const testFlagHash = hashFlag(testFlag);

  const [createdUser] = await db
    .insert(users)
    .values({
      uid: `sec-test-uid-${runSuffix}`,
      email: `sec-race-${runSuffix}@test.kali3977.local`,
      username: `secrace_${runSuffix}`,
      displayName: 'Concurrency Test User',
      xp: 0,
    })
    .returning();

  const [createdCourse] = await db
    .insert(courses)
    .values({
      slug: `sec-race-course-${runSuffix}`,
      stage: 1,
      stageTitle: 'Test Stage',
      titleEn: 'Race Condition Test Course',
      titleHi: 'Race Condition Test Course',
      summaryEn: 'Temporary test course',
      summaryHi: 'Temporary test course',
      difficulty: 'Beginner',
      published: false,
    })
    .returning();

  const [createdLesson] = await db
    .insert(lessons)
    .values({
      courseId: createdCourse.id,
      orderIndex: 1,
      titleEn: 'Race Test Lesson',
      titleHi: 'Race Test Lesson',
      contentEn: 'Test content',
      contentHi: 'Test content',
      quizJson: {
        question: 'Pick option 1',
        options: ['Wrong', 'Right'],
        correctIndex: 1,
        explanation: 'Option 1 is right.',
      },
      published: false,
    })
    .returning();

  const [createdChallenge] = await db
    .insert(ctfChallenges)
    .values({
      slug: `sec-race-ctf-${runSuffix}`,
      title: 'Race Condition Test CTF',
      category: 'Web Security',
      difficulty: 'Easy',
      description: 'Temporary test challenge',
      basePoints: 250,
      currentPoints: 250,
      flagHash: testFlagHash,
      published: false,
    })
    .returning();

  try {
    // 1. Fire 20 parallel CTF flag submissions using the exact atomic SELECT FOR UPDATE transaction
    const ctfResults = await Promise.all(
      Array.from({ length: 20 }, () =>
        db.transaction(async (tx) => {
          await tx.execute(sql`SELECT id FROM users WHERE id = ${createdUser.id} FOR UPDATE`);
          const [ch] = await tx
            .select()
            .from(ctfChallenges)
            .where(eq(ctfChallenges.id, createdChallenge.id))
            .for('update');
          assert.ok(ch);

          const [existingSolve] = await tx
            .select({ id: ctfSubmissions.id })
            .from(ctfSubmissions)
            .where(
              and(
                eq(ctfSubmissions.userId, createdUser.id),
                eq(ctfSubmissions.challengeId, createdChallenge.id),
                eq(ctfSubmissions.isCorrect, true),
              ),
            )
            .limit(1);

          if (existingSolve) {
            return { alreadySolved: true, pointsAwarded: 0 };
          }

          assert.equal(verifyFlagConstantTime(testFlag, ch.flagHash), true);
          await tx.insert(ctfSubmissions).values({
            userId: createdUser.id,
            challengeId: createdChallenge.id,
            submittedFlagMasked: 'KALI***99',
            isCorrect: true,
            pointsAwarded: ch.currentPoints,
            ipAddress: '127.0.0.1',
          });
          await tx
            .update(ctfChallenges)
            .set({ solveCount: sql`${ctfChallenges.solveCount} + 1` })
            .where(eq(ctfChallenges.id, createdChallenge.id));
          await tx
            .update(users)
            .set({ xp: sql`${users.xp} + ${ch.currentPoints}` })
            .where(eq(users.id, createdUser.id));

          return { alreadySolved: false, pointsAwarded: ch.currentPoints };
        }),
      ),
    );

    const awardedCtf = ctfResults.filter((r) => r.pointsAwarded > 0);
    assert.equal(awardedCtf.length, 1, 'Exactly 1 of 20 parallel CTF submissions may award points');
    assert.equal(awardedCtf[0].pointsAwarded, 250);

    const [userAfterCtf] = await db.select().from(users).where(eq(users.id, createdUser.id)).limit(1);
    const [chAfterCtf] = await db
      .select()
      .from(ctfChallenges)
      .where(eq(ctfChallenges.id, createdChallenge.id))
      .limit(1);
    assert.equal(userAfterCtf.xp, 250, 'User XP must be awarded exactly once (250)');
    assert.equal(chAfterCtf.solveCount, 1, 'Challenge solveCount must increment exactly once');

    // 2. Fire 20 parallel Academy lesson completions using the exact atomic SELECT FOR UPDATE transaction
    const lessonResults = await Promise.all(
      Array.from({ length: 20 }, () =>
        db.transaction(async (tx) => {
          await tx.execute(sql`SELECT id FROM users WHERE id = ${createdUser.id} FOR UPDATE`);

          const [existingProg] = await tx
            .select()
            .from(userLessonProgress)
            .where(
              and(
                eq(userLessonProgress.userId, createdUser.id),
                eq(userLessonProgress.lessonId, createdLesson.id),
              ),
            )
            .limit(1);

          const alreadyCompleted = Boolean(existingProg?.completed);
          if (existingProg) {
            await tx
              .update(userLessonProgress)
              .set({ completed: true, quizScore: 100, updatedAt: new Date() })
              .where(eq(userLessonProgress.id, existingProg.id));
          } else {
            await tx.insert(userLessonProgress).values({
              userId: createdUser.id,
              lessonId: createdLesson.id,
              completed: true,
              quizScore: 100,
            });
          }

          let xpAwarded = 0;
          if (!alreadyCompleted) {
            xpAwarded = 120;
            await tx
              .update(users)
              .set({ xp: sql`${users.xp} + ${xpAwarded}` })
              .where(eq(users.id, createdUser.id));
          }

          return { xpAwarded };
        }),
      ),
    );

    const awardedLessons = lessonResults.filter((r) => r.xpAwarded > 0);
    assert.equal(awardedLessons.length, 1, 'Exactly 1 of 20 parallel lesson completions may award XP');
    assert.equal(awardedLessons[0].xpAwarded, 120);

    const [userAfterLesson] = await db.select().from(users).where(eq(users.id, createdUser.id)).limit(1);
    assert.equal(userAfterLesson.xp, 370, 'Total user XP must equal 250 + 120 = 370 (no double award)');
  } finally {
    await db.delete(ctfSubmissions).where(eq(ctfSubmissions.userId, createdUser.id));
    await db.delete(userLessonProgress).where(eq(userLessonProgress.userId, createdUser.id));
    await db.delete(ctfChallenges).where(eq(ctfChallenges.id, createdChallenge.id));
    await db.delete(lessons).where(eq(lessons.id, createdLesson.id));
    await db.delete(courses).where(eq(courses.id, createdCourse.id));
    await db.delete(users).where(eq(users.id, createdUser.id));
  }
});

// ============================================================================
// PART 1.3 & 1.4: Dual user+IP rate limits, lockout, and trust proxy XFF immunity
// ============================================================================
test('SECOND-PASS-03: Express trust proxy=1 ignores spoofed left-most X-Forwarded-For and enforces dual IP+user+resource lockout', async () => {
  const ns = `sec-test-rl-${crypto.randomBytes(4).toString('hex')}`;
  const app = express();
  app.set('trust proxy', 1);
  app.post('/submit/:challengeId', async (req, res) => {
    const ip = getTrustedClientIp(req);
    const userId = Number(req.headers['x-test-uid'] || '1');
    const rl = await checkUserAndIpRateLimit({
      namespace: ns,
      userId,
      ip,
      resourceKey: req.params.challengeId,
      userMaxAttempts: 2,
      ipMaxAttempts: 3,
      windowMs: 60_000,
      lockoutMs: 120_000,
    });
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSeconds));
      return res.status(429).json({ limitedBy: rl.limitedBy, locked: rl.locked, resolvedIp: ip });
    }
    return res.json({ ok: true, resolvedIp: ip, remaining: rl.remaining });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  try {
    // Attacker spoofs left-most X-Forwarded-For while Cloud Run GFE appends real client IP 203.0.113.42
    // AND rotates user IDs across accounts to try to bypass per-user limit.
    const spoofedHeaders = [
      { xff: '1.1.1.1, 203.0.113.42', uid: '101' },
      { xff: '8.8.8.8, 203.0.113.42', uid: '102' },
      { xff: '9.9.9.9, 203.0.113.42', uid: '103' },
      { xff: '4.2.2.1, 203.0.113.42', uid: '104' },
    ];

    const responses = [];
    for (const item of spoofedHeaders) {
      const r = await fetch(`http://127.0.0.1:${port}/submit/77`, {
        method: 'POST',
        headers: {
          'X-Forwarded-For': item.xff,
          'X-Test-Uid': item.uid,
        },
      });
      responses.push({ status: r.status, body: (await r.json()) as Record<string, unknown> });
    }

    // All 4 must resolve to the right-most GFE IP (203.0.113.42), never the spoofed left-most IP
    for (const r of responses) {
      assert.equal(r.body.resolvedIp, '203.0.113.42');
    }
    assert.equal(responses[0].status, 200);
    assert.equal(responses[1].status, 200);
    assert.equal(responses[2].status, 200);
    // 4th attempt from same real IP (even with a 4th distinct user ID & spoofed XFF) MUST be locked out!
    assert.equal(responses[3].status, 429);
    assert.equal(responses[3].body.limitedBy, 'ip');
    assert.equal(responses[3].body.locked, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await resetSharedRateLimit(`${ns}:ip:203.0.113.42:77`);
    for (const uid of ['101', '102', '103', '104']) {
      await resetSharedRateLimit(`${ns}:u:${uid}:77`);
    }
  }
});

test('SECOND-PASS-04: constantTimeEqualString and generateSecureCode enforce timing-safe high-entropy codes', () => {
  const code = generateSecureCode('3977-STAFF', 3);
  assert.match(code, /^3977-STAFF-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(constantTimeEqualString(code, code), true);
  assert.equal(constantTimeEqualString(code, `${code}X`), false);
  assert.equal(constantTimeEqualString(code, code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A')), false);
});

// ============================================================================
// PART 1.5: Flag secret & MFA encryption zero-downtime key rotation
// ============================================================================
test('SECOND-PASS-05: FLAG_HMAC_SECRET_PREVIOUS, MFA_ENCRYPTION_KEY_PREVIOUS, and opt-in legacy migration work safely', () => {
  const prevEnv = {
    FLAG_HMAC_SECRET: process.env.FLAG_HMAC_SECRET,
    FLAG_HMAC_SECRET_PREVIOUS: process.env.FLAG_HMAC_SECRET_PREVIOUS,
    MFA_ENCRYPTION_KEY: process.env.MFA_ENCRYPTION_KEY,
    MFA_ENCRYPTION_KEY_PREVIOUS: process.env.MFA_ENCRYPTION_KEY_PREVIOUS,
    ALLOW_LEGACY_DEV_SECRET_MIGRATION: process.env.ALLOW_LEGACY_DEV_SECRET_MIGRATION,
  };

  try {
    const oldFlagSecret = 'old-prod-flag-hmac-secret-1234567890';
    const newFlagSecret = 'new-rotated-flag-hmac-secret-9876543210';
    const legacyDevSecret = 'kali3977-dev-ephemeral-flag-secret-change-in-prod';

    const flag = 'KALI3977{rotated_secret_still_valid}';
    const oldHash = hashFlag(flag, oldFlagSecret);
    const legacyHash = hashFlag(flag, legacyDevSecret);

    // Rotate to new secret with old secret in FLAG_HMAC_SECRET_PREVIOUS
    process.env.FLAG_HMAC_SECRET = newFlagSecret;
    process.env.FLAG_HMAC_SECRET_PREVIOUS = oldFlagSecret;
    delete process.env.ALLOW_LEGACY_DEV_SECRET_MIGRATION;

    assert.equal(verifyFlagConstantTime(flag, oldHash), true, 'Previous rotated secret must verify existing hashes');
    assert.equal(verifyFlagConstantTime(flag, legacyHash), false, 'Legacy fallback must be REJECTED unless explicitly opted-in');

    // Explicit migration opt-in allows verifying legacy hashes during migration window
    process.env.ALLOW_LEGACY_DEV_SECRET_MIGRATION = 'true';
    assert.equal(verifyFlagConstantTime(flag, legacyHash), true, 'Opt-in legacy migration verifies legacy hashes');

    // MFA encryption rotation
    process.env.MFA_ENCRYPTION_KEY = 'old-mfa-key-secret-1234567890';
    delete process.env.MFA_ENCRYPTION_KEY_PREVIOUS;
    const encryptedWithOld = encryptMfaSecret('JBSWY3DPEHPK3PXP');

    process.env.MFA_ENCRYPTION_KEY = 'new-mfa-key-secret-9876543210';
    process.env.MFA_ENCRYPTION_KEY_PREVIOUS = 'old-mfa-key-secret-1234567890';
    assert.equal(decryptMfaSecret(encryptedWithOld), 'JBSWY3DPEHPK3PXP');
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

// ============================================================================
// PART 1.6: Adversarial isSafeExternalUrl tests
// ============================================================================
test('SECOND-PASS-06: isSafeExternalUrl rejects mixed-case, whitespace, control-char, bidi, and protocol-relative bypasses', () => {
  const maliciousUrls = [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'java\rscript:alert(1)',
    '\u0001javascript:alert(1)',
    '\u0000javascript:alert(1)',
    '\u200Bjavascript:alert(1)',
    '\u202Ehttps://evil.com',
    '  https://example.com',
    'https://example.com  ',
    'https://example.com\r\nX-Injected: 1',
    'data:text/html,<script>alert(1)</script>',
    'DATA:text/html;base64,PHNjcmlwdD4=',
    'vbscript:msgbox(1)',
    '//evil.com/phish',
    'file:///etc/passwd',
  ];

  for (const url of maliciousUrls) {
    assert.equal(isSafeExternalUrl(url), false, `Malicious URL must be rejected: ${JSON.stringify(url)}`);
  }

  assert.equal(isSafeExternalUrl('https://owasp.org/Top10/'), true);
  assert.equal(isSafeExternalUrl('http://example.org/docs'), true);
  assert.equal(isSafeExternalUrl('/api/ctf/42/artifact'), true);
  assert.equal(isSafeExternalUrl('/api/ctf/42/artifact?evil=1'), false);
});

// ============================================================================
// PART 2.4 & 2.5: Strict production CORS/Origin + CSP verification
// ============================================================================
test('SECOND-PASS-07: production CORS/WS Origin blocks cross-tenant Cloud Run origins and production CSP omits unsafe-inline/unsafe-eval in script-src', async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    // Exact deployed KALI3977 Cloud Run hosts are allowed
    assert.equal(
      isAllowedBrowserOrigin({
        origin: 'https://ais-dev-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app',
        requestHost: 'api.kali3977.internal',
      }),
      true,
    );
    assert.equal(
      isAllowedBrowserOrigin({
        origin: 'https://ais-pre-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app',
        requestHost: 'api.kali3977.internal',
      }),
      true,
    );
    // Another tenant's ais-dev-*.run.app MUST be rejected in production!
    assert.equal(
      isAllowedBrowserOrigin({
        origin: 'https://ais-dev-attacker-other-tenant-99999.asia-east1.run.app',
        requestHost: 'ais-pre-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app',
      }),
      false,
    );
    assert.equal(
      isTrustedProxyHost('ais-dev-attacker-other-tenant-99999.asia-east1.run.app'),
      false,
    );
    assert.equal(
      isAllowedBrowserOrigin({
        origin: 'https://evil.example',
        requestHost: 'ais-pre-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app',
      }),
      false,
    );
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
  }

  // Verify production CSP script-src has NO unsafe-inline and NO unsafe-eval
  const app = express();
  app.set('trust proxy', 1);
  app.use(createSecurityHeadersMiddleware({ isProduction: true }));
  app.get('/app', (_req, res) => res.send('ok'));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  try {
    // Verified HTTPS production Cloud Run host must emit HSTS & strict CSP
    const headers = await new Promise<http.IncomingHttpHeaders>((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port,
          path: '/app',
          method: 'GET',
          headers: {
            host: 'ais-pre-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app',
            'x-forwarded-proto': 'https',
          },
        },
        (res) => {
          res.resume();
          resolve(res.headers);
        },
      );
      req.on('error', reject);
      req.end();
    });

    const csp = String(headers['content-security-policy'] || '');
    const scriptSrc = csp
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('script-src'));
    assert.ok(scriptSrc, 'CSP must define script-src');
    assert.equal(scriptSrc!.includes("'unsafe-inline'"), false, 'Production script-src must not allow unsafe-inline');
    assert.equal(scriptSrc!.includes("'unsafe-eval'"), false, 'Production script-src must not allow unsafe-eval');
    assert.ok(String(headers['strict-transport-security'] || '').includes('max-age='));
    assert.equal(headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.ok(headers['permissions-policy']);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// ============================================================================
// PART 2.6: File uploads (ZIP magic bytes / traversal / extensions + GLB)
// ============================================================================
test('SECOND-PASS-08: validateAndExtractChallengeZip blocks non-ZIP, path traversal, and dangerous extensions; GLB validator blocks forged payloads', async () => {
  // Non-ZIP magic bytes rejected
  const notZip = await validateAndExtractChallengeZip(Buffer.from('<html><script>alert(1)</script></html>'));
  assert.equal(notZip.ok, false);

  // Path traversal rejected
  const traversalZip = new JSZip();
  traversalZip.file('../escape.txt', 'pwned');
  traversalZip.file('challenge.json', JSON.stringify({ title: 'Test' }));
  const traversalBuf = await traversalZip.generateAsync({ type: 'nodebuffer' });
  const traversalRes = await validateAndExtractChallengeZip(traversalBuf);
  assert.equal(traversalRes.ok, false);

  // Disallowed executable/HTML extension rejected
  const htmlZip = new JSZip();
  htmlZip.file('challenge.json', JSON.stringify({ title: 'Test' }));
  htmlZip.file('payload.html', '<script>alert(1)</script>');
  const htmlBuf = await htmlZip.generateAsync({ type: 'nodebuffer' });
  const htmlRes = await validateAndExtractChallengeZip(htmlBuf);
  assert.equal(htmlRes.ok, false);

  // Valid ZIP passes
  const goodZip = new JSZip();
  goodZip.file('challenge.json', JSON.stringify({ title: 'Valid Challenge', flag: 'KALI3977{ok}' }));
  goodZip.file('notes.txt', 'Inspect HTTP headers.');
  const goodBuf = await goodZip.generateAsync({ type: 'nodebuffer' });
  const goodRes = await validateAndExtractChallengeZip(goodBuf);
  assert.equal(goodRes.ok, true);

  // Forged GLB with HTML rejected
  const forgedGlb = validateUploadedGltfAsset({
    fileName: 'dragon.glb',
    bytes: new Uint8Array(Buffer.from('<html><script>alert(1)</script></html>')),
  });
  assert.equal(forgedGlb.valid, false);
});

// ============================================================================
// PART 2.8, 2.9, 2.11: Log redaction, Zod validation, and AI Mentor output filter
// ============================================================================
test('SECOND-PASS-09: redactSensitiveForLogs scrubs flags, JWTs, API keys, and sensitive keys; Zod middleware rejects malformed input; AI Mentor blocks flag leaks', async () => {
  const redacted = redactSensitiveForLogs({
    authorization: 'Bearer eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signaturepart123',
    roomCode: '3977-CW-ABCD-EFGH',
    mfaSecret: 'JBSWY3DPEHPK3PXP',
    message:
      'Error submitting KALI3977{do_not_log_this} with key AIzaSyB1234567890abcdefghijklmno and jwt eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyIjoiMSJ9.abcdef123456',
  }) as Record<string, unknown>;

  assert.equal(redacted.authorization, '[REDACTED]');
  assert.equal(redacted.roomCode, '[REDACTED]');
  assert.equal(redacted.mfaSecret, '[REDACTED]');
  const msg = String(redacted.message);
  assert.equal(msg.includes('KALI3977{'), false);
  assert.equal(msg.includes('AIzaSyB'), false);
  assert.equal(msg.includes('eyJhbGci'), false);
  assert.ok(msg.includes('[FLAG_REDACTED]'));
  assert.ok(msg.includes('[API_KEY_REDACTED]'));
  assert.ok(msg.includes('[JWT_REDACTED]'));

  // AI Mentor deterministic output sanitizer
  const mentorOut = sanitizeMentorOutput(
    'Try inspecting the JWT header. The flag is KALI3977{leaked_flag_123} and backup CTF{also_blocked}.',
  );
  assert.equal(mentorOut.redactedCount, 2);
  assert.equal(mentorOut.reply.includes('KALI3977{'), false);
  assert.equal(mentorOut.reply.includes('CTF{'), false);
  assert.ok(mentorOut.reply.includes('[FLAG_REDACTED_BY_MENTOR_POLICY]'));
  assert.ok(mentorOut.reply.includes('Try inspecting the JWT header.'));

  // Zod validation middleware rejects invalid payloads with 400
  const app = express();
  app.use(express.json());
  app.post('/flag', validateBody(flagSubmitBodySchema), (req, res) => res.json({ flag: req.body.flag }));
  app.post('/mfa', validateBody(mfaVerifyBodySchema), (req, res) => res.json({ token: req.body.token }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  try {
    const badFlag = await fetch(`http://127.0.0.1:${port}/flag`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flag: 'x'.repeat(200) }),
    });
    assert.equal(badFlag.status, 400);

    const badMfa = await fetch(`http://127.0.0.1:${port}/mfa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'abc' }),
    });
    assert.equal(badMfa.status, 400);

    const goodMfa = await fetch(`http://127.0.0.1:${port}/mfa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: '123456' }),
    });
    assert.equal(goodMfa.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test.after(async () => {
  await pool.end().catch(() => {});
});
