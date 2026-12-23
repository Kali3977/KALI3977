import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCategoryScenario,
  buildCategoryStages,
  verifyCategoryStageSubmission,
} from './ctf-category-engine.ts';
import { scanTextForFlagExposure } from './ctf-flag-audit.ts';
import { SEEDED_CTF_CHALLENGES } from '../../db/seed-ctf-books.ts';

function bigIntCubeRoot(n: bigint): bigint {
  let lo = 0n;
  let hi = 1n;
  while (hi * hi * hi < n) hi <<= 1n;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1n;
    const cube = mid * mid * mid;
    if (cube === n) return mid;
    if (cube < n) lo = mid + 1n;
    else hi = mid - 1n;
  }
  return hi;
}

test('all 78 non-seccomp category scenarios emit zero exposed flags across 5 players and enforce stage dependencies', () => {
  const playerSeeds = ['seed-p1', 'seed-p2', 'seed-p3', 'seed-p4', 'seed-p5'];
  const nonSeccomp = SEEDED_CTF_CHALLENGES.filter((c) => c.slug !== 'cloud-seccomp-default');
  assert.equal(nonSeccomp.length, 78);

  for (const ch of nonSeccomp) {
    const seenArtifacts = new Set<string>();
    for (const seed of playerSeeds) {
      const scenario = buildCategoryScenario({
        seed: `${seed}:${ch.slug}`,
        slug: ch.slug,
        title: ch.title,
        category: ch.category,
        attachmentName: ch.attachmentName,
      });
      seenArtifacts.add(scenario.artifactContent);

      // Generated artifact must never expose any flag or encoded secret
      const findings = scanTextForFlagExposure({
        field: 'artifact',
        text: scenario.artifactContent,
        knownFlag: ch.flag,
        forbiddenSecrets: [seed],
      });
      assert.equal(findings.length, 0, `${ch.slug} leaked in artifact: ${JSON.stringify(findings)}`);

      // Stage definitions must contain 3 dependent stages
      const stages = buildCategoryStages(scenario);
      assert.equal(stages.length, 3);

      // Stage skipping must be blocked
      const skip2 = verifyCategoryStageSubmission({
        stageId: 'stage_2_root_cause',
        verifiedStageIds: new Set(),
        submission: scenario.rootCauseAnswer,
        scenario,
      });
      assert.equal(skip2.accepted, false);
      assert.equal(skip2.blockedByDependency, true);

      const skip3 = verifyCategoryStageSubmission({
        stageId: 'stage_3_remediation',
        verifiedStageIds: new Set(['stage_1_indicator']),
        submission: scenario.remediationAnswer,
        scenario,
      });
      assert.equal(skip3.accepted, false);
      assert.equal(skip3.blockedByDependency, true);

      // Sequential valid completion passes all 3 stages
      const s1 = verifyCategoryStageSubmission({
        stageId: 'stage_1_indicator',
        verifiedStageIds: new Set(),
        submission: scenario.indicatorValue,
        scenario,
      });
      assert.equal(s1.accepted, true, `Stage 1 failed for ${ch.slug}`);

      const s2 = verifyCategoryStageSubmission({
        stageId: 'stage_2_root_cause',
        verifiedStageIds: new Set(['stage_1_indicator']),
        submission: scenario.rootCauseAnswer,
        scenario,
      });
      assert.equal(s2.accepted, true, `Stage 2 failed for ${ch.slug}`);

      const s3 = verifyCategoryStageSubmission({
        stageId: 'stage_3_remediation',
        verifiedStageIds: new Set(['stage_1_indicator', 'stage_2_root_cause']),
        submission: scenario.remediationAnswer,
        scenario,
      });
      assert.equal(s3.accepted, true, `Stage 3 failed for ${ch.slug}`);

      // Wrong value rejected
      const bad1 = verifyCategoryStageSubmission({
        stageId: 'stage_1_indicator',
        verifiedStageIds: new Set(),
        submission: 'WRONG-VALUE-000',
        scenario,
      });
      assert.equal(bad1.accepted, false);
    }
    // Every player receives a distinct artifact variant
    assert.equal(seenArtifacts.size, playerSeeds.length, `Expected unique artifacts for ${ch.slug}`);
  }
});

test('crypto-rsa-small-e generates genuine unpadded cube math solvable via integer cube root', () => {
  const scenario = buildCategoryScenario({
    seed: 'rsa-player-42',
    slug: 'crypto-rsa-small-e',
    title: 'Small Exponent RSA Broadcast',
    category: 'Cryptography',
    attachmentName: 'rsa-e3.txt',
  });
  assert.ok(scenario.rsaParams);
  const c = BigInt(scenario.rsaParams.cDecimal);
  const m = bigIntCubeRoot(c);
  assert.equal(m * m * m, c, 'c must be an exact cube (m^3 < n)');
  const recovered = Buffer.from(m.toString(16), 'hex').toString('utf8');
  assert.equal(recovered, scenario.rsaParams.expectedPlaintext);
  assert.equal(scenario.artifactContent.includes(recovered), false, 'Plaintext token must never appear in artifact');
});
