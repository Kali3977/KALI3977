import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCyberWarHintAccess,
  evaluateStandardCtfIsolationGate,
  sanitizeChallengeSolverRows,
  stripSensitiveChallengeSecrets,
} from './ctf-security-helpers';

test('sanitizeChallengeSolverRows masks private profiles and preserves public handles', () => {
  const rows = sanitizeChallengeSolverRows(
    [
      {
        userId: 11,
        username: 'alice_sec',
        displayName: 'Alice Sec',
        profileVisibility: 'public',
        pointsAwarded: 200,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        userId: 22,
        username: 'real.email.user',
        displayName: 'Real Private Name',
        profileVisibility: 'private',
        pointsAwarded: 180,
        createdAt: '2026-12-01T01:00:00.000Z',
      },
    ],
    {
      sanitizeHandle: (u) => u,
      sanitizeDisplayName: (d) => d,
    },
  );
  assert.equal(rows[0].username, 'alice_sec');
  assert.equal(rows[0].isFirstBlood, true);
  assert.equal(rows[1].username, 'operator_22');
  assert.equal(rows[1].displayName, 'Private Operator');
  assert.equal(rows[1].isFirstBlood, false);
});

test('stripSensitiveChallengeSecrets removes top-level and nested objective flagHashes', () => {
  const result = stripSensitiveChallengeSecrets({
    id: 5,
    title: 'Multi-Stage Lab',
    flagHash: 'secret-hash',
    flagTemplate: 'KALI3977{{{TOKEN}}}',
    objectivesJson: [
      { id: 'obj1', title: 'Recon', points: 50, flagHash: 'obj-hash-1' },
      { id: 'obj2', title: 'Pivot', points: 100, flag_hash: 'obj-hash-2' },
    ],
  });
  assert.ok(result);
  assert.equal('flagHash' in result, false);
  assert.equal('flagTemplate' in result, false);
  const objs = result.objectivesJson as Array<Record<string, unknown>>;
  assert.equal('flagHash' in objs[0], false);
  assert.equal('flag_hash' in objs[1], false);
  assert.equal(objs[0].title, 'Recon');
});

test('evaluateStandardCtfIsolationGate blocks isolated challenges when runner is absent', () => {
  const blocked = evaluateStandardCtfIsolationGate({ requiresIsolationInfra: true, runnerConfigured: false });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.status, 503);

  const allowed = evaluateStandardCtfIsolationGate({ requiresIsolationInfra: false, runnerConfigured: false });
  assert.equal(allowed.allowed, true);
});

test('evaluateCyberWarHintAccess enforces registration, window, lifecycle, and prerequisites', () => {
  const unreg = evaluateCyberWarHintAccess({
    isStaff: false,
    hasRegistration: false,
    competitionHintsEnabled: true,
    challengePublished: true,
    challengeLifecycleState: 'Published',
    canSubmitWindow: true,
    prerequisitesMet: true,
  });
  assert.equal(unreg.allowed, false);
  assert.equal(unreg.status, 403);

  const suspended = evaluateCyberWarHintAccess({
    isStaff: false,
    hasRegistration: true,
    registrationStatus: 'suspended',
    competitionHintsEnabled: true,
    challengePublished: true,
    challengeLifecycleState: 'Published',
    canSubmitWindow: true,
    prerequisitesMet: true,
  });
  assert.equal(suspended.allowed, false);

  const prereqMissing = evaluateCyberWarHintAccess({
    isStaff: false,
    hasRegistration: true,
    registrationStatus: 'active',
    competitionHintsEnabled: true,
    challengePublished: true,
    challengeLifecycleState: 'Published',
    canSubmitWindow: true,
    prerequisitesMet: false,
    missingPrerequisiteTitle: 'Intro Recon',
  });
  assert.equal(prereqMissing.allowed, false);
  assert.match(prereqMissing.error || '', /Intro Recon/);

  const draft = evaluateCyberWarHintAccess({
    isStaff: false,
    hasRegistration: true,
    registrationStatus: 'active',
    competitionHintsEnabled: true,
    challengePublished: false,
    challengeLifecycleState: 'Draft',
    canSubmitWindow: true,
    prerequisitesMet: true,
  });
  assert.equal(draft.allowed, false);
  assert.equal(draft.status, 404);

  const staffOk = evaluateCyberWarHintAccess({
    isStaff: true,
    hasRegistration: false,
    competitionHintsEnabled: true,
    challengePublished: false,
    challengeLifecycleState: 'Draft',
    canSubmitWindow: false,
    prerequisitesMet: false,
  });
  assert.equal(staffOk.allowed, true);
});
