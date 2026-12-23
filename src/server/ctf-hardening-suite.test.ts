import assert from 'node:assert/strict';
import test from 'node:test';
import { SEEDED_CTF_CHALLENGES } from '../db/seed-ctf-books.ts';
import { CHALLENGE_DOMAIN_SPECS } from '../lib/domain/ctf-challenge-specs.ts';
import {
  buildCategoryScenario,
  buildCategoryStages,
  verifyCategoryStageSubmission,
} from '../lib/domain/ctf-category-engine.ts';
import {
  SECCOMP_CHALLENGE_SLUG,
  buildSeccompScenario,
  buildSeccompStages,
  scanArtifactForDirectFlags,
  verifySeccompStageSubmission,
} from '../lib/domain/ctf-seccomp-engine.ts';
import {
  deriveRuntimeInstanceFlag,
  hashInstanceFlag,
  verifyHashConstantTime,
} from '../lib/domain/ctf-dynamic-engine.ts';
import { validateChallengePublishSecurity } from '../lib/domain/ctf-flag-audit.ts';
import { stripSensitiveChallengeSecrets } from '../lib/domain/ctf-security-helpers.ts';

function intCubeRoot(n: bigint): bigint {
  if (n < 2n) return n;
  let lo = 1n;
  let hi = 1n;
  while (hi * hi * hi <= n) hi <<= 1n;
  while (lo + 1n < hi) {
    const mid = (lo + hi) >> 1n;
    const cube = mid * mid * mid;
    if (cube === n) return mid;
    if (cube < n) lo = mid;
    else hi = mid;
  }
  return lo;
}

const GIVEAWAY_LABELS = [
  /\bANOMALOUS\b/,
  /Flag=ANOMALOUS/i,
  /hidden=true/i,
  /non_compliant/i,
  /packed_anomaly/i,
  /anomaly_detected=true/i,
  /audit_check=FAIL/i,
  /exposed_policy_gap/i,
];

test('all 79 standard seeded challenges have explicit per-slug domain specifications', () => {
  assert.equal(SEEDED_CTF_CHALLENGES.length, 79);
  const missing = SEEDED_CTF_CHALLENGES.filter((ch) => !CHALLENGE_DOMAIN_SPECS[ch.slug]).map((ch) => ch.slug);
  assert.deepEqual(missing, []);
});

test('all 79 challenges pass publish security & direct-flag extraction checks with zero giveaway labels', () => {
  for (const ch of SEEDED_CTF_CHALLENGES) {
    const isSeccomp = ch.slug === SECCOMP_CHALLENGE_SLUG;
    const scenario = isSeccomp
      ? null
      : buildCategoryScenario({
          seed: `audit-player-seed-${ch.slug}`,
          slug: ch.slug,
          title: ch.title,
          category: ch.category,
          attachmentName: ch.attachmentName,
        });
    const stages = isSeccomp ? buildSeccompStages() : buildCategoryStages(scenario!);

    const publishAudit = validateChallengePublishSecurity({
      slug: ch.slug,
      title: ch.title,
      category: ch.category,
      description: ch.description,
      hintsJson: ch.hintsJson,
      attachmentContent: ch.attachmentContent,
      knownFlag: ch.flag,
      stages,
    });
    assert.equal(
      publishAudit.safeToPublish,
      true,
      `Publish audit failed for ${ch.slug}: ${JSON.stringify(publishAudit.findings)}`,
    );

    const artifactText = isSeccomp
      ? JSON.stringify(buildSeccompScenario(`audit-player-seed-${ch.slug}`).profile, null, 2)
      : scenario!.artifactContent;

    const instAudit = validateChallengePublishSecurity({
      slug: ch.slug,
      title: ch.title,
      category: ch.category,
      description: '',
      attachmentContent: artifactText,
      knownFlag: ch.flag,
    });
    assert.equal(
      instAudit.safeToPublish,
      true,
      `Instance artifact audit failed for ${ch.slug}: ${JSON.stringify(instAudit.findings)}`,
    );

    const directFindings = scanArtifactForDirectFlags(artifactText, [ch.flag]);
    assert.deepEqual(directFindings, [], `Direct flag findings for ${ch.slug}`);

    if (!isSeccomp && scenario) {
      for (const re of GIVEAWAY_LABELS) {
        assert.equal(re.test(artifactText), false, `Giveaway label ${re} found in ${ch.slug}`);
      }
      assert.equal(
        scenario.rootCausePrompt.toLowerCase().includes(scenario.rootCauseAnswer.toLowerCase()),
        false,
        `Stage 2 prompt leaked root cause answer for ${ch.slug}`,
      );
      if (!scenario.cryptoProof) {
        assert.equal(
          scenario.remediationPrompt.toLowerCase().includes(scenario.remediationAnswer.toLowerCase()),
          false,
          `Stage 3 prompt leaked remediation answer for ${ch.slug}`,
        );
      }
    }
  }
});

test('intended multi-stage solve path succeeds for all 79 challenges and enforces stage dependencies', () => {
  const secret = 'test-hmac-secret-key-at-least-32-bytes-long!';
  for (const ch of SEEDED_CTF_CHALLENGES) {
    const seed = `solve-seed-${ch.slug}`;
    if (ch.slug === SECCOMP_CHALLENGE_SLUG) {
      const sc = buildSeccompScenario(seed);
      const stages = buildSeccompStages();
      assert.equal(stages.length, 4);

      // Skipping Stage 1 must be blocked
      const skip = verifySeccompStageSubmission({
        stageId: 'seccomp_policy_patch',
        verifiedStageIds: new Set(),
        submission: '{}',
        scenario: sc,
      });
      assert.equal(skip.accepted, false);
      assert.equal(skip.blockedByDependency, true);
      continue;
    }

    const sc = buildCategoryScenario({
      seed,
      slug: ch.slug,
      title: ch.title,
      category: ch.category,
      attachmentName: ch.attachmentName,
    });
    const stages = buildCategoryStages(sc);
    assert.equal(stages.length, 3);

    // Stage 2 before Stage 1 must be blocked
    const skip2 = verifyCategoryStageSubmission({
      stageId: 'stage_2_root_cause',
      verifiedStageIds: new Set(),
      submission: sc.rootCauseAnswer,
      scenario: sc,
    });
    assert.equal(skip2.accepted, false);
    assert.equal(skip2.blockedByDependency, true);

    // Stage 3 before Stage 2 must be blocked
    const skip3 = verifyCategoryStageSubmission({
      stageId: 'stage_3_remediation',
      verifiedStageIds: new Set(['stage_1_indicator']),
      submission: sc.remediationAnswer,
      scenario: sc,
    });
    assert.equal(skip3.accepted, false);
    assert.equal(skip3.blockedByDependency, true);

    // Intended path succeeds step-by-step
    const verified = new Set<string>();
    const r1 = verifyCategoryStageSubmission({
      stageId: 'stage_1_indicator',
      verifiedStageIds: verified,
      submission: sc.indicatorValue,
      scenario: sc,
    });
    assert.equal(r1.accepted, true, `Stage 1 failed for ${ch.slug}: ${r1.feedback}`);
    verified.add('stage_1_indicator');

    const r2 = verifyCategoryStageSubmission({
      stageId: 'stage_2_root_cause',
      verifiedStageIds: verified,
      submission: sc.rootCauseAnswer,
      scenario: sc,
    });
    assert.equal(r2.accepted, true, `Stage 2 failed for ${ch.slug}: ${r2.feedback}`);
    verified.add('stage_2_root_cause');

    // Alias acceptance check when aliases exist
    if (sc.rootCauseAliases && sc.rootCauseAliases.length > 0) {
      const r2Alias = verifyCategoryStageSubmission({
        stageId: 'stage_2_root_cause',
        verifiedStageIds: new Set(['stage_1_indicator']),
        submission: sc.rootCauseAliases[0],
        scenario: sc,
      });
      assert.equal(r2Alias.accepted, true, `Stage 2 alias failed for ${ch.slug}`);
    }

    const r3 = verifyCategoryStageSubmission({
      stageId: 'stage_3_remediation',
      verifiedStageIds: verified,
      submission: sc.cryptoProof ? sc.cryptoProof.expectedPlaintext : sc.remediationAnswer,
      scenario: sc,
    });
    assert.equal(r3.accepted, true, `Stage 3 failed for ${ch.slug}: ${r3.feedback}`);
    verified.add('stage_3_remediation');

    // Cross-player isolation: another player's instance must NOT accept this player's indicator or runtime flag
    const otherSc = buildCategoryScenario({
      seed: `other-player-seed-${ch.slug}`,
      slug: ch.slug,
      title: ch.title,
      category: ch.category,
      attachmentName: ch.attachmentName,
    });
    if (sc.indicatorValue !== otherSc.indicatorValue) {
      const crossInd = verifyCategoryStageSubmission({
        stageId: 'stage_1_indicator',
        verifiedStageIds: new Set(),
        submission: sc.indicatorValue,
        scenario: otherSc,
      });
      assert.equal(crossInd.accepted, false, `Cross-player indicator accepted for ${ch.slug}`);
    }

    const chIdx = SEEDED_CTF_CHALLENGES.indexOf(ch) + 1;
    const flagA = deriveRuntimeInstanceFlag({
      secret,
      challengeId: chIdx,
      instanceSeed: seed,
    });
    const flagB = deriveRuntimeInstanceFlag({
      secret,
      challengeId: chIdx,
      instanceSeed: `other-player-seed-${ch.slug}`,
    });
    assert.notEqual(flagA, flagB);
    const hashB = hashInstanceFlag(flagB, secret);
    assert.equal(verifyHashConstantTime(flagA, hashB, secret), false);
    assert.equal(verifyHashConstantTime(flagB, hashB, secret), true);
  }
});

test('crypto challenges require real cryptographic recovery from artifact data', () => {
  // 1. Single-byte XOR Beacon
  const xorSc = buildCategoryScenario({
    seed: 'real-xor-seed-1',
    slug: 'crypto-xor-beacon',
    title: 'Single-Byte XOR Beacon',
    category: 'Cryptography',
    attachmentName: 'beacon_capture.hex',
  });
  const xorMatch = xorSc.artifactContent.match(/payload_hex=([0-9a-f]+)/i);
  assert.ok(xorMatch, 'XOR artifact must contain payload_hex');
  const xorBuf = Buffer.from(xorMatch[1], 'hex');
  let recoveredXor = '';
  for (let k = 1; k < 256; k += 1) {
    const candidate = Buffer.from(xorBuf.map((b) => b ^ k)).toString('utf8');
    if (/^BEACON-[0-9A-F]{6}$/.test(candidate)) {
      recoveredXor = candidate;
      break;
    }
  }
  assert.equal(recoveredXor, xorSc.cryptoProof?.expectedPlaintext);

  // 2. Caesar Rotation
  const rotSc = buildCategoryScenario({
    seed: 'real-rot-seed-1',
    slug: 'crypto-caesar-shift',
    title: 'Caesar Shift',
    category: 'Cryptography',
    attachmentName: 'shift.log',
  });
  const rotMatch = rotSc.artifactContent.match(/ct_text=([A-Z0-9-]+)/);
  assert.ok(rotMatch, 'Caesar artifact must contain ct_text');
  let recoveredRot = '';
  for (let s = 1; s < 26; s += 1) {
    const candidate = rotMatch[1].replace(/[A-Z]/g, (c) =>
      String.fromCharCode(((c.charCodeAt(0) - 65 - s + 26) % 26) + 65),
    );
    if (/^SHIFT-[0-9A-F]{6}$/.test(candidate)) {
      recoveredRot = candidate;
      break;
    }
  }
  assert.equal(recoveredRot, rotSc.cryptoProof?.expectedPlaintext);

  // 3. AES-GCM Nonce Reuse (Two-Time Pad)
  const gcmSc = buildCategoryScenario({
    seed: 'real-gcm-seed-1',
    slug: 'crypto-gcm-nonce-reuse',
    title: 'GCM Nonce Reuse',
    category: 'Cryptography',
    attachmentName: 'gcm.json',
  });
  const gcmDoc = JSON.parse(gcmSc.artifactContent) as {
    records: Array<{ nonce_hex: string; ciphertext_hex: string; known_plaintext: string | null }>;
  };
  const r1 = gcmDoc.records.find((r) => r.known_plaintext !== null)!;
  const r2 = gcmDoc.records.find((r) => r.nonce_hex === r1.nonce_hex && r.known_plaintext === null)!;
  assert.ok(r1 && r2, 'GCM artifact must have two records sharing the same nonce');
  const p1 = Buffer.from(r1.known_plaintext!, 'utf8');
  const c1 = Buffer.from(r1.ciphertext_hex, 'hex');
  const c2 = Buffer.from(r2.ciphertext_hex, 'hex');
  const p2 = Buffer.alloc(c2.length);
  for (let i = 0; i < c2.length; i += 1) {
    p2[i] = c2[i] ^ (c1[i] ^ p1[i]);
  }
  assert.equal(p2.toString('utf8'), gcmSc.cryptoProof?.expectedPlaintext);

  // 4. Unpadded RSA e=3 Cube Root
  const rsaSc = buildCategoryScenario({
    seed: 'real-rsa-seed-1',
    slug: 'crypto-rsa-small-e',
    title: 'RSA Small Exponent',
    category: 'Cryptography',
    attachmentName: 'rsa_small_e.txt',
  });
  const cMatch = rsaSc.artifactContent.match(/^c=(\d+)$/m);
  assert.ok(cMatch, 'RSA artifact must contain decimal ciphertext c');
  const m = intCubeRoot(BigInt(cMatch[1]));
  assert.equal(m * m * m, BigInt(cMatch[1]));
  const hex = m.toString(16).padStart(m.toString(16).length % 2 === 0 ? 0 : m.toString(16).length + 1, '0');
  assert.equal(Buffer.from(hex, 'hex').toString('utf8'), rsaSc.cryptoProof?.expectedPlaintext);
});

test('validateChallengePublishSecurity blocks plaintext, encoded, reversed, URL, ROT47, and leaking stage prompts', () => {
  const secretFlag = 'KALI3977{test_publish_block_9911}';
  const b64 = Buffer.from(secretFlag, 'utf8').toString('base64');
  const b64Rev = b64.split('').reverse().join('');
  const hex = Buffer.from(secretFlag, 'utf8').toString('hex');
  const hexRev = hex.split('').reverse().join('');
  const urlEnc = encodeURIComponent(secretFlag);
  const rot47 = secretFlag.replace(/[!-~]/g, (c) => String.fromCharCode(33 + ((c.charCodeAt(0) - 33 + 47) % 94)));

  const cases = [
    { label: 'plaintext', payload: { description: `flag is ${secretFlag}`, knownFlag: secretFlag } },
    { label: 'base64', payload: { attachmentContent: b64, knownFlag: secretFlag } },
    { label: 'reversed_base64', payload: { attachmentContent: b64Rev, knownFlag: secretFlag } },
    { label: 'hex', payload: { attachmentContent: hex, knownFlag: secretFlag } },
    { label: 'reversed_hex', payload: { attachmentContent: hexRev, knownFlag: secretFlag } },
    { label: 'url_encoded', payload: { description: urlEnc, knownFlag: secretFlag } },
    { label: 'rot47', payload: { attachmentContent: rot47, knownFlag: secretFlag } },
    {
      label: 'stage_prompt_leak',
      payload: {
        description: 'Clean description.',
        knownFlag: secretFlag,
        stages: [{ title: 'Stage 2', objective: 'Identify defect (submit: unpadded_small_exponent or oaep_missing).' }],
      },
    },
  ];

  for (const tc of cases) {
    const res = validateChallengePublishSecurity({
      slug: `test-${tc.label}`,
      title: `Test ${tc.label}`,
      category: 'Web Exploitation',
      description: tc.payload.description ?? '',
      attachmentContent: tc.payload.attachmentContent,
      stages: tc.payload.stages,
      knownFlag: tc.payload.knownFlag,
    });
    assert.equal(res.safeToPublish, false, `Expected scanner to block ${tc.label}`);
    assert.ok(res.findings.length > 0, `Expected findings for ${tc.label}`);
  }
});

test('stripSensitiveChallengeSecrets removes flagHash, flagTemplate, and nested objective hashes', () => {
  const sanitized = stripSensitiveChallengeSecrets({
    id: 1,
    slug: 'web-header-trust',
    title: 'Header Trust',
    flagHash: 'hmac-v2:secret',
    flag_hash: 'hmac-v2:secret2',
    flagTemplate: 'KALI3977{secret}',
    objectivesJson: [{ id: 'obj-1', title: 'Primary', flagHash: 'nested-secret' }],
  });
  assert.ok(sanitized);
  assert.equal('flagHash' in sanitized, false);
  assert.equal('flag_hash' in sanitized, false);
  assert.equal('flagTemplate' in sanitized, false);
  assert.equal('flagHash' in (sanitized.objectivesJson as Array<Record<string, unknown>>)[0], false);
  assert.equal(sanitized.title, 'Header Trust');
});
