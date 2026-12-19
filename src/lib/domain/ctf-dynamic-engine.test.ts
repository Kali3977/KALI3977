import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultMultiStages,
  buildDynamicInstanceParameters,
  deriveRuntimeInstanceFlag,
  evaluateEvidenceSubmission,
  evaluateMasterySubmission,
  generateInstanceSeed,
  getGatedLearningBreakdown,
  mapToCanonicalDifficulty,
  toPublicInstanceView,
  toPublicStagesView,
  verifyHashConstantTime,
  hashInstanceFlag,
  verifyStageSubmission,
} from './ctf-dynamic-engine';

const SECRET = 'unit-test-hmac-secret-at-least-32-chars!!';

test('dynamic instances vary real parameters between different players and remain reproducible', () => {
  const seedA = generateInstanceSeed({ secret: SECRET, challengeId: 10, userId: 1, resetCount: 0 });
  const seedARepeat = generateInstanceSeed({ secret: SECRET, challengeId: 10, userId: 1, resetCount: 0 });
  const seedB = generateInstanceSeed({ secret: SECRET, challengeId: 10, userId: 2, resetCount: 0 });

  assert.equal(seedA, seedARepeat);
  assert.notEqual(seedA, seedB);

  const paramsA = buildDynamicInstanceParameters(seedA, 'proxy-relay');
  const paramsB = buildDynamicInstanceParameters(seedB, 'proxy-relay');

  assert.notEqual(paramsA.correlationId, paramsB.correlationId);
  assert.notEqual(paramsA.compromisedRecordId, paramsB.compromisedRecordId);
  // Ensure artifacts never contain a raw flag
  assert.equal(paramsA.statefulArtifactLines.join('\n').includes('KALI3977{'), false);
  // Public view must not leak compromisedRecordId or runtime flag
  const publicView = toPublicInstanceView({
    instanceId: 'inst_test',
    parameters: paramsA,
    expiresAt: '2026-12-20T00:00:00.000Z',
    resetCount: 0,
    status: 'active',
    allStagesVerified: false,
  });
  assert.equal('compromisedRecordId' in publicView, false);
  assert.equal(publicView.runtimeFlagUnlocked, false);
});

test('runtime flags verify constant-time and stay unique per instance', () => {
  const seedA = generateInstanceSeed({ secret: SECRET, challengeId: 10, userId: 1, resetCount: 0 });
  const seedB = generateInstanceSeed({ secret: SECRET, challengeId: 10, userId: 2, resetCount: 0 });
  const flagA = deriveRuntimeInstanceFlag({ secret: SECRET, challengeId: 10, instanceSeed: seedA });
  const flagB = deriveRuntimeInstanceFlag({ secret: SECRET, challengeId: 10, instanceSeed: seedB });

  assert.notEqual(flagA, flagB);
  const hashA = hashInstanceFlag(flagA, SECRET);
  assert.equal(verifyHashConstantTime(flagA, hashA, SECRET), true);
  assert.equal(verifyHashConstantTime(flagB, hashA, SECRET), false);
});

test('multi-stage progression blocks stage skipping and validates instance-specific evidence', () => {
  const seed = generateInstanceSeed({ secret: SECRET, challengeId: 12, userId: 5, resetCount: 0 });
  const params = buildDynamicInstanceParameters(seed, 'relay');
  const stages = buildDefaultMultiStages({ title: 'Relay', category: 'Web', dynamicEnabled: true });

  const skipAttempt = verifyStageSubmission({
    stage: stages[1],
    verifiedStageIds: new Set(),
    submission: params.suspiciousSourceIp,
    instanceParams: params,
    secret: SECRET,
  });
  assert.equal(skipAttempt.accepted, false);
  assert.equal(skipAttempt.blockedByDependency, true);

  const stage1 = verifyStageSubmission({
    stage: stages[0],
    verifiedStageIds: new Set(),
    submission: params.serviceUser,
    instanceParams: params,
    secret: SECRET,
  });
  assert.equal(stage1.accepted, true);

  const publicStages = toPublicStagesView(stages, new Set(['stage-1-actor']));
  assert.equal(publicStages[0].verified, true);
  assert.equal(publicStages[1].unlocked, true);
  assert.equal(publicStages[2].unlocked, false);
  assert.equal('expectedTokenKey' in publicStages[0], false);
});

test('evidence evaluator rejects weak filler and accepts correlated output', () => {
  const seed = generateInstanceSeed({ secret: SECRET, challengeId: 15, userId: 7, resetCount: 0 });
  const params = buildDynamicInstanceParameters(seed, 'audit');
  const spec = {
    id: 'ev1',
    label: 'Audit line',
    evidenceType: 'command_output' as const,
    instruction: 'Paste matching line.',
    minLength: 20,
    matchInstanceKey: 'correlationId' as const,
    requiredTerms: ['record=', 'event=protected_record_read'],
  };
  assert.equal(evaluateEvidenceSubmission({ spec, payload: 'too short', instanceParams: params }).accepted, false);
  const goodLine = params.statefulArtifactLines.find((l) => l.includes('protected_record_read')) || '';
  const ok = evaluateEvidenceSubmission({ spec, payload: goodLine, instanceParams: params });
  assert.equal(ok.accepted, true);
  assert.equal(ok.score, 100);
});

test('Solved vs Mastered rubric checks technical reasoning cleanly', () => {
  const questions = [
    {
      id: 'q1',
      dimension: 'vulnerability' as const,
      prompt: 'What failed?',
      expectedKeywords: ['header', 'trust', 'validation'],
      minLength: 25,
    },
    {
      id: 'q2',
      dimension: 'mitigation' as const,
      prompt: 'How to fix?',
      expectedKeywords: ['allowlist', 'enforce', 'audit'],
      minLength: 25,
    },
  ];
  const weak = evaluateMasterySubmission({
    questions,
    answers: { q1: 'It was broken somehow.', q2: 'Fix the bug properly.' },
  });
  assert.equal(weak.passed, false);

  const strong = evaluateMasterySubmission({
    questions,
    answers: {
      q1: 'The proxy lacked validation and blindly allowed a header trust override.',
      q2: 'Enforce strict upstream allowlist checks and audit all privileged overrides.',
    },
  });
  assert.equal(strong.passed, true);
  assert.equal(strong.score, 100);
});

test('post-challenge breakdown stays gated until solved and difficulty taxonomy maps Extreme', () => {
  const breakdown = {
    whatWasTested: 'Header trust',
    vulnerabilityOrConcept: 'Spoofed identity header',
    intendedSolutionSummary: 'Trace logs',
    keyEvidence: ['alert line'],
    commonMistakes: ['trusting decoy'],
    relevantTools: ['grep'],
    mitigationGuidance: 'Strip untrusted headers',
    furtherLearning: ['OWASP Auth'],
  };
  assert.equal(getGatedLearningBreakdown({ solved: false, breakdown }), null);
  assert.ok(getGatedLearningBreakdown({ solved: true, breakdown }));
  assert.equal(mapToCanonicalDifficulty('Research Level'), 'Extreme');
  assert.equal(mapToCanonicalDifficulty('Impossible'), 'Extreme');
  assert.equal(mapToCanonicalDifficulty('Hard'), 'Advanced');
  assert.equal(mapToCanonicalDifficulty('Medium'), 'Intermediate');
  assert.equal(mapToCanonicalDifficulty('Beginner'), 'Beginner');
});
