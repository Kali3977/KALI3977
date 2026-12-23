import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SEEDED_CTF_CHALLENGES } from '../db/seed-ctf-books.ts';
import { auditChallengeRecord } from '../lib/domain/ctf-flag-audit.ts';
import {
  deriveRuntimeInstanceFlag,
  generateInstanceSeed,
  hashInstanceFlag,
  verifyHashConstantTime,
} from '../lib/domain/ctf-dynamic-engine.ts';
import {
  buildParticipantEvidenceVariant,
  deriveParticipantFlag,
  deriveParticipantSeed,
} from '../lib/domain/cyber-war-challenges.ts';

test('all 79 standard seeded CTF challenges pass flag-exposure audit with 0 findings', () => {
  assert.equal(SEEDED_CTF_CHALLENGES.length, 79);
  for (const ch of SEEDED_CTF_CHALLENGES) {
    const res = auditChallengeRecord({
      slug: ch.slug,
      title: ch.title,
      category: ch.category,
      description: ch.description,
      hintsJson: ch.hintsJson,
      attachmentContent: ch.attachmentContent,
      knownFlag: ch.flag,
    });
    assert.equal(res.safeToPublish, true, `Challenge ${ch.slug} failed audit: ${JSON.stringify(res.findings)}`);
    assert.equal(res.severity, 'clean');
  }
});

test('cross-player dynamic runtime flags are isolated and fail verification across players', () => {
  const secret = 'unit-test-hmac-secret-key-32-bytes-min';
  const seedA = generateInstanceSeed({ secret, challengeId: 42, userId: 101, resetCount: 0 });
  const seedB = generateInstanceSeed({ secret, challengeId: 42, userId: 202, resetCount: 0 });
  assert.notEqual(seedA, seedB);

  const flagA = deriveRuntimeInstanceFlag({ secret, challengeId: 42, instanceSeed: seedA });
  const flagB = deriveRuntimeInstanceFlag({ secret, challengeId: 42, instanceSeed: seedB });
  const hashA = hashInstanceFlag(flagA, secret);
  const hashB = hashInstanceFlag(flagB, secret);

  assert.equal(verifyHashConstantTime(flagA, hashA, secret), true);
  assert.equal(verifyHashConstantTime(flagB, hashB, secret), true);
  assert.equal(verifyHashConstantTime(flagA, hashB, secret), false, 'Player A flag must never satisfy Player B instance');
  assert.equal(verifyHashConstantTime(flagB, hashA, secret), false, 'Player B flag must never satisfy Player A instance');
});

test('Cyber War AES-CTR two-time-pad artifact hides token and requires genuine XOR recovery', () => {
  const secret = 'unit-test-cw-secret-key-32-bytes-long';
  const seed = deriveParticipantSeed({ competitionId: 1, challengeId: 83, userId: 7, resetCount: 0, secret });
  const { previewToken } = deriveParticipantFlag({
    flagTemplate: 'KALI3977{CW_CTR_{{SEED}}_{{TOKEN}}}',
    staticFlagHash: '0'.repeat(64),
    randomizedPerParticipant: true,
    instanceSeed: seed,
    secret,
  });

  const base = JSON.stringify(
    {
      incident: 'AES-256-CTR Nonce Collision',
      repeatedNonceHex: '00112233445566778899aabb',
      knownPlaintext1: '{{CTR_P1}}',
      ciphertext1Hex: '{{CTR_C1_HEX}}',
      ciphertext2Hex: '{{CTR_C2_HEX}}',
    },
    null,
    2,
  );
  const { artifactText } = buildParticipantEvidenceVariant({
    baseAttachmentContent: base,
    instanceSeed: seed,
    previewToken,
    randomizedPerParticipant: true,
  });
  assert.ok(artifactText);
  assert.equal(artifactText.includes(previewToken), false, 'previewToken must NOT appear in plaintext inside artifact');
  assert.equal(artifactText.includes('KALI3977{'), false, 'Flag literal must NOT appear in artifact');

  const jsonPart = artifactText.split('\n\n#')[0];
  const doc = JSON.parse(jsonPart) as { knownPlaintext1: string; ciphertext1Hex: string; ciphertext2Hex: string };
  const p1 = Buffer.from(doc.knownPlaintext1, 'utf8');
  const c1 = Buffer.from(doc.ciphertext1Hex, 'hex');
  const c2 = Buffer.from(doc.ciphertext2Hex, 'hex');
  const recovered = Buffer.alloc(c2.length);
  for (let i = 0; i < c2.length; i++) {
    const ks = c1[i] ^ p1[i];
    recovered[i] = c2[i] ^ ks;
  }
  const p2Text = recovered.toString('utf8');
  assert.ok(p2Text.includes(`seed=${seed}`), 'Two-time-pad recovery should yield exact seed');
  assert.ok(p2Text.includes(`tok=${previewToken}`), 'Two-time-pad recovery should yield exact token');
});

test('backend routes and admin panel wire category dynamic engine and pre-publish flag audit', () => {
  const ecoRoutes = fs.readFileSync('src/server/ctf-ecosystem-routes.ts', 'utf8');
  assert.ok(ecoRoutes.includes('buildCategoryScenario'));
  assert.ok(ecoRoutes.includes('verifyCategoryStageSubmission'));
  assert.ok(ecoRoutes.includes("'/admin/ctf-ecosystem/security-audit'"));
  assert.ok(ecoRoutes.includes('validateChallengePublishSecurity'));

  const coreRoutes = fs.readFileSync('src/server/routes.ts', 'utf8');
  assert.ok(coreRoutes.includes('validateChallengePublishSecurity'));
  assert.ok(coreRoutes.includes('Static artifact downloads are disabled for dynamic challenges'));
  assert.ok(coreRoutes.includes('Flag exposure audit blocked publishing'));

  const adminPanel = fs.readFileSync('src/components/ctf/CtfEcosystemAdminPanel.tsx', 'utf8');
  assert.ok(adminPanel.includes('/api/admin/ctf-ecosystem/security-audit'));
  assert.ok(adminPanel.includes('ctf-security-audit-card'));
});
