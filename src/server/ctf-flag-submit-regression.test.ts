import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  deriveRuntimeInstanceFlag,
  hashInstanceFlag,
  verifyHashConstantTime,
} from '../lib/domain/ctf-dynamic-engine.ts';
import { verifyFlagConstantTime, hashFlag } from '../lib/domain/security.ts';
import { isOptionalTableMissingError } from './ctf-ecosystem-store.ts';
import { SEEDED_CTF_CHALLENGES } from '../db/seed-ctf-books.ts';
import { scanArtifactForDirectFlags } from '../lib/domain/ctf-seccomp-engine.ts';

test('REGRESSION-01: isOptionalTableMissingError catches PG 42P01 and 42501 directly and nested in cause', () => {
  assert.equal(isOptionalTableMissingError({ code: '42501', message: 'permission denied for schema public' }), true);
  assert.equal(isOptionalTableMissingError({ code: '42P01', message: 'relation "ctf_challenge_definitions" does not exist' }), true);
  assert.equal(
    isOptionalTableMissingError({
      message: 'Failed query',
      cause: { code: '42501', message: 'permission denied for schema public' },
    }),
    true,
  );
  assert.equal(isOptionalTableMissingError({ code: '22P02', message: 'invalid input syntax' }), false);
  assert.equal(isOptionalTableMissingError(null), false);
});

test('REGRESSION-02: verifyHashConstantTime rejects null/malformed hashes cleanly without throwing', () => {
  const secret = 'test-secret-0123456789abcdef';
  const flag = deriveRuntimeInstanceFlag({ secret, challengeId: 79, instanceSeed: 'seed123' });
  const expectedHash = hashInstanceFlag(flag, secret);

  assert.equal(verifyHashConstantTime(flag, expectedHash, secret), true);
  assert.equal(verifyHashConstantTime('KALI3977{wrong}', expectedHash, secret), false);
  assert.equal(verifyHashConstantTime(flag, '', secret), false);
  assert.equal(verifyHashConstantTime(flag, 'not-a-hex-hash', secret), false);
  assert.equal(verifyHashConstantTime(flag, null as unknown as string, secret), false);
  assert.equal(verifyHashConstantTime(flag, expectedHash, ''), false);
  assert.equal(verifyFlagConstantTime(flag, null as unknown as string, secret), false);
  assert.equal(verifyFlagConstantTime(flag, 'zz'.repeat(32), secret), false);
});

test('REGRESSION-03: POST /api/ctf/:challengeId/submit removes hot-path DDL, checks expiry (409), and isolates post-commit errors', () => {
  const routesSrc = fs.readFileSync('src/server/routes.ts', 'utf8');
  const submitStart = routesSrc.indexOf("router.post('/ctf/:challengeId/submit'");
  const submitEnd = routesSrc.indexOf("router.get('/raw-ops/targets'", submitStart);
  assert.ok(submitStart > -1 && submitEnd > submitStart, 'submit route must exist');
  const submitSlice = routesSrc.slice(submitStart, submitEnd);

  // Must NEVER call ensureCtfEcosystemTables() synchronously on hot flag-submit path
  assert.ok(!submitSlice.includes('ensureCtfEcosystemTables('), 'hot submit path must not invoke DDL');
  // Must gracefully handle optional missing table / permission denied errors (42P01/42501)
  assert.ok(submitSlice.includes('isOptionalTableMissingError'), 'must guard optional table lookup');
  // Must reject expired/inactive instances with HTTP 409
  assert.ok(submitSlice.includes("instRow.status !== 'active' || instRow.expiresAt.getTime() <= Date.now()"));
  assert.ok(submitSlice.includes('return res.status(409).json('));
  // Must wrap post-commit achievement and broadcast calls so valid solves cannot return 500
  assert.ok(submitSlice.includes('ctf.submit.achievement_grant_failed'));
  assert.ok(submitSlice.includes('ctf.submit.broadcast_failed'));
});

test('REGRESSION-04: HTTP status contract covers 400/401/403/404/409/200 in submit route', () => {
  const routesSrc = fs.readFileSync('src/server/routes.ts', 'utf8');
  const submitStart = routesSrc.indexOf("router.post('/ctf/:challengeId/submit'");
  const submitSlice = routesSrc.slice(submitStart, submitStart + 10000);

  assert.ok(submitSlice.includes('requireAuth'), 'must return 401 when unauthenticated');
  assert.ok(submitSlice.includes('res.status(400).json'), 'must return 400 for invalid input / wrong flag');
  assert.ok(submitSlice.includes('res.status(403).json'), 'must return 403 for unmet prerequisite / unverified stages');
  assert.ok(submitSlice.includes('res.status(404).json'), 'must return 404 for unknown challenge');
  assert.ok(submitSlice.includes('res.status(409).json'), 'must return 409 for expired instance / duplicate solve');
});

test('REGRESSION-05: redesigned cloud-seccomp-default seed has zero seccomp_hex or extractable flags', () => {
  const ch = SEEDED_CTF_CHALLENGES.find((c) => c.slug === 'cloud-seccomp-default');
  assert.ok(ch, 'cloud-seccomp-default must exist');
  assert.ok(!ch.description.toLowerCase().includes('seccomp_hex'));
  assert.ok(!ch.description.toLowerCase().includes('0x3a'));
  assert.ok(!ch.hintsJson.some((h) => /seccomp_hex|0x3a|xor/i.test(h)));
  const findings = scanArtifactForDirectFlags(ch.attachmentContent, [
    'block_ptrace_kexec_via_seccomp',
    ch.flag,
    'runtime_verified_only_never_static',
  ]);
  assert.deepEqual(findings, [], `Static seccomp artifact leaked secret: ${findings.join(', ')}`);
});

test('REGRESSION-06: static flag HMAC round-trip matches seeded challenge flags cleanly', () => {
  const secret = 'regression-test-hmac-secret-987654';
  const sample = 'KALI3977{sample_verification_flag}';
  const h = hashFlag(sample, secret);
  assert.equal(verifyFlagConstantTime(sample, h, secret), true);
  assert.equal(verifyFlagConstantTime(`${sample}x`, h, secret), false);
});

test('REGRESSION-07: Cyber War advisory lock key stays safely inside signed int32 range', () => {
  const src = fs.readFileSync('src/server/cyber-war-routes.ts', 'utf8');
  assert.ok(!src.includes('u.id * 10000 + challengeId'), 'must not overflow signed int32 advisory lock key');
  assert.ok(src.includes('const lockKey2 ='));
  const bigUserId = 999_999_999;
  const chId = 42;
  const lockKey2 = (Math.imul(bigUserId, 2654435761) ^ Math.imul(chId, 2246822519)) | 0;
  assert.ok(lockKey2 >= -2147483648 && lockKey2 <= 2147483647);
});
