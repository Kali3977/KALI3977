import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAssignStaffRole,
  canDelegatePermissions,
  canStaffReviewIncident,
  evaluateEmergencyPauseEffect,
  hasCyberWarCapability,
  resolveEffectiveStaffRole,
} from './cyber-war-rbac';
import {
  aggregateParticipantScores,
  computeHintPenaltyPoints,
  rankSoloParticipants,
  sanitizeSoloLeaderboard,
} from './cyber-war-scoring';
import {
  CYBER_WAR_DIFFICULTIES,
  CYBER_WAR_POOLS,
  INITIAL_CYBER_WAR_CATEGORIES,
  buildParticipantEvidenceVariant,
  canTransitionChallengeLifecycle,
  deriveParticipantFlag,
  deriveParticipantSeed,
  evaluateChallengeTestHarness,
  validateImportedChallengeManifest,
} from './cyber-war-challenges';
import {
  DEFAULT_EVENT_TIMEZONE,
  buildCompetitionValidationChecklist,
  computeParticipantTimeMetrics,
  computeVersionDiff,
  evaluateCompetitionAccessWindow,
  evaluateRetentionCleanupEligibility,
  formatScheduleTimestamp,
  fromDatetimeLocalInTimezone,
  isEventVisibleToParticipant,
  isValidIanaTimezone,
  mergeIdempotentProgressCheckpoint,
  normalizeRegistrationConfig,
  reconcileEventScheduleAndOverrides,
  toDatetimeLocalInTimezone,
  validateCompetitionLifecycleTransition,
  validateCompetitionScheduleUpdate,
  validateRegistrationSubmission,
} from './cyber-war-lifecycle';
import { hashFlag } from './security';

test('CYBER WAR RBAC enforces strict staff hierarchy, delegation limits, and conflict-of-interest checks', () => {
  const superCtx = resolveEffectiveStaffRole({ platformRole: 'owner' });
  assert.equal(superCtx.effectiveRole, 'SUPER_ADMIN');
  assert.equal(hasCyberWarCapability(superCtx, 'manage_room_code'), true);
  assert.equal(hasCyberWarCapability(superCtx, 'execute_retention_cleanup'), true);

  const headCtx = resolveEffectiveStaffRole({
    platformRole: 'player',
    staffMembership: {
      userId: 20,
      internalRole: 'EVENT_HEAD',
      status: 'Active',
      assignedEventIdsJson: [7],
    },
  });
  assert.equal(headCtx.effectiveRole, 'EVENT_HEAD');
  assert.equal(hasCyberWarCapability(headCtx, 'manage_challenges', 7), true);
  assert.equal(hasCyberWarCapability(headCtx, 'manage_challenges', 8), false);
  assert.equal(hasCyberWarCapability(headCtx, 'manage_room_code', 7), false);

  // Revoked staff immediately lose access even if platformRole was event_admin
  const revokedCtx = resolveEffectiveStaffRole({
    platformRole: 'event_admin',
    staffMembership: { userId: 20, internalRole: 'EVENT_HEAD', status: 'Revoked' },
  });
  assert.equal(revokedCtx.isActive, false);
  assert.equal(revokedCtx.effectiveRole, 'NONE');

  // Hierarchy assignment: EVENT_HEAD cannot hire EVENT_HEAD or SUPER_ADMIN
  assert.equal(canAssignStaffRole({ actorRole: 'EVENT_HEAD', targetRole: 'EVENT_ASSOCIATE' }).allowed, true);
  assert.equal(canAssignStaffRole({ actorRole: 'EVENT_HEAD', targetRole: 'EVENT_HEAD' }).allowed, false);
  assert.equal(canAssignStaffRole({ actorRole: 'EVENT_HEAD', targetRole: 'SUPER_ADMIN' }).allowed, false);
  assert.equal(canAssignStaffRole({ actorRole: 'EVENT_ASSOCIATE', targetRole: 'EVENT_ASSOCIATE' }).allowed, false);

  // Delegation ceiling check
  const delCheck = canDelegatePermissions({
    actorCapabilities: headCtx.capabilities,
    requestedPermissions: ['manage_challenges', 'execute_retention_cleanup'],
  });
  assert.equal(delCheck.allowed, false);
  assert.deepEqual(delCheck.deniedPermissions, ['execute_retention_cleanup']);

  // Conflict of interest: accused staff cannot review their own incident
  const selfReview = canStaffReviewIncident({
    actorUserId: 20,
    actorRole: 'EVENT_HEAD',
    incident: { reporterUserId: 99, accusedStaffId: 20, category: 'staff_misconduct' },
  });
  assert.equal(selfReview.allowed, false);

  // Emergency pause by EVENT_HEAD notifies SUPER_ADMIN
  const pauseEffect = evaluateEmergencyPauseEffect({ actorRole: 'EVENT_HEAD' });
  assert.equal(pauseEffect.allowed, true);
  assert.equal(pauseEffect.notifySuperAdmin, true);
});

test('CYBER WAR 6-tier solo tie-breaker & server-side Top-10 privacy enforcement', () => {
  const t0 = new Date('2026-11-22T09:00:00Z');
  const t1 = new Date('2026-11-22T09:10:00Z');
  const t2 = new Date('2026-11-22T09:20:00Z');
  const t3 = new Date('2026-11-22T09:30:00Z');

  const challengesById = new Map([
    [1, { id: 1, cyberWarDifficulty: 'Initiate', isAdvanced: false, isTieBreaker: false }],
    [2, { id: 2, cyberWarDifficulty: 'Operator', isAdvanced: false, isTieBreaker: false }],
    [3, { id: 3, cyberWarDifficulty: 'Elite', isAdvanced: true, isTieBreaker: true }],
  ]);

  const participants = Array.from({ length: 12 }, (_, idx) => ({
    userId: idx + 1,
    playerId: `CW-2026-${String(idx + 1).padStart(4, '0')}`,
    username: `op_${String(idx + 1).padStart(2, '0')}`,
    registrationStatus: 'registered',
    registeredAt: t0,
  }));

  const events = [
    // Player 1 & Player 2: exact tie (score 500, 1 solve, 1 advanced, TB 500, time t1) => shared rank 1
    { id: 1, userId: 1, challengeId: 3, objectiveId: null, eventType: 'solve', pointsDelta: 500, createdAt: t1 },
    { id: 2, userId: 2, challengeId: 3, objectiveId: null, eventType: 'solve', pointsDelta: 500, createdAt: t1 },
    // Player 3: score 500, 2 solves, 0 advanced (fewer advanced than tie? No: 2 solves > 1 solve!)
    // Actually give Player 3 score 400 so Player 1 & 2 stay #1 & #1
    { id: 3, userId: 3, challengeId: 1, objectiveId: null, eventType: 'solve', pointsDelta: 200, createdAt: t1 },
    { id: 4, userId: 3, challengeId: 2, objectiveId: null, eventType: 'solve', pointsDelta: 200, createdAt: t2 },
    // Player 4: score 400, 1 solve (loses Tier 2 to Player 3)
    { id: 5, userId: 4, challengeId: 3, objectiveId: null, eventType: 'solve', pointsDelta: 400, createdAt: t1 },
    // Player 5..12 decreasing scores
    ...Array.from({ length: 8 }, (_, k) => ({
      id: 10 + k,
      userId: 5 + k,
      challengeId: 1,
      objectiveId: null,
      eventType: 'solve',
      pointsDelta: 300 - k * 20,
      createdAt: t3,
    })),
  ];

  const aggregated = aggregateParticipantScores({
    participants,
    events,
    challengesById,
    tieBreakChallengeId: 3,
  });
  const ranked = rankSoloParticipants(aggregated);

  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 1); // Shared rank
  assert.equal(ranked[2].rank, 3); // Standard competition ranking skips 2
  assert.equal(ranked[2].userId, 3); // 2 solves beats Player 4's 1 solve at 400 pts
  assert.equal(ranked[3].userId, 4);

  // Privacy enforcement when viewer is Player 12 (rank 12 > 10)
  const sanitizedForP12 = sanitizeSoloLeaderboard({
    ranked,
    viewerUserId: 12,
    viewerIsSuperAdmin: false,
  });
  assert.equal(sanitizedForP12[9].score !== null, true); // rank 10 visible
  assert.equal(sanitizedForP12[10].rank, 11);
  assert.equal(sanitizedForP12[10].score, null); // rank 11 masked!
  assert.equal(sanitizedForP12[10].scoreHidden, true);
  assert.equal(sanitizedForP12[11].rank, 12);
  assert.equal(sanitizedForP12[11].isSelf, true);
  assert.equal(sanitizedForP12[11].score, 160); // self-score revealed to owner

  // Super Admin sees all ranks > 10
  const sanitizedForAdmin = sanitizeSoloLeaderboard({
    ranked,
    viewerUserId: 999,
    viewerIsSuperAdmin: true,
  });
  assert.equal(sanitizedForAdmin[10].scoreHidden, false);
  assert.equal(sanitizedForAdmin[10].score, 180);

  // Hint penalty modes
  assert.equal(computeHintPenaltyPoints({ basePoints: 400, hintIndex: 0, hintPenalties: [50], mode: 'fixed' }), 50);
  assert.equal(computeHintPenaltyPoints({ basePoints: 400, hintIndex: 0, hintPenalties: [10], mode: 'percentage' }), 40);
  assert.equal(computeHintPenaltyPoints({ basePoints: 400, hintIndex: 0, hintPenalties: [50], mode: 'none' }), 0);
});

test('CYBER WAR Challenge Studio catalogs, lifecycle gates, per-user randomization, and import validation', () => {
  assert.equal(CYBER_WAR_DIFFICULTIES.length, 6);
  assert.equal(INITIAL_CYBER_WAR_CATEGORIES.length, 16);
  assert.equal(CYBER_WAR_POOLS.length, 3);

  // AI-assisted draft cannot publish without human verification & passed test harness
  const blockedAi = canTransitionChallengeLifecycle({
    challenge: {
      lifecycleState: 'Draft',
      creationMethod: 'ai_assisted',
      aiAssistedDraft: true,
      humanVerified: false,
      testHarnessStatus: 'passed',
      flagHash: hashFlag('KALI3977{TEST}'),
    },
    targetState: 'Published',
  });
  assert.equal(blockedAi.allowed, false);

  const seedA = deriveParticipantSeed({ competitionId: 1, challengeId: 10, userId: 101, resetCount: 0, secret: 'sec' });
  const seedB = deriveParticipantSeed({ competitionId: 1, challengeId: 10, userId: 102, resetCount: 0, secret: 'sec' });
  const seedAReset = deriveParticipantSeed({ competitionId: 1, challengeId: 10, userId: 101, resetCount: 1, secret: 'sec' });
  assert.notEqual(seedA, seedB);
  assert.notEqual(seedA, seedAReset);

  const fA = deriveParticipantFlag({
    flagTemplate: 'KALI3977{CW_{{SEED}}_{{TOKEN}}}',
    staticFlagHash: hashFlag('KALI3977{STATIC}'),
    randomizedPerParticipant: true,
    instanceSeed: seedA,
    secret: 'sec',
  });
  const fB = deriveParticipantFlag({
    flagTemplate: 'KALI3977{CW_{{SEED}}_{{TOKEN}}}',
    staticFlagHash: hashFlag('KALI3977{STATIC}'),
    randomizedPerParticipant: true,
    instanceSeed: seedB,
    secret: 'sec',
  });
  assert.notEqual(fA.flagHash, fB.flagHash);

  const ev = buildParticipantEvidenceVariant({
    baseAttachmentContent: 'Sample token: {{VARIANT_TOKEN}} seed={{SEED}}',
    instanceSeed: seedA,
    previewToken: fA.previewToken,
    randomizedPerParticipant: true,
  });
  assert.ok(ev.artifactText?.includes(fA.previewToken));

  const harnessPass = evaluateChallengeTestHarness({
    title: 'Sample Challenge',
    category: 'Web Security',
    difficulty: 'Hard',
    cyberWarDifficulty: 'Elite',
    pool: 'Expert',
    basePoints: 400,
    flagHash: fA.flagHash,
    randomizedPerParticipant: true,
    flagTemplate: 'KALI3977{CW_{{SEED}}_{{TOKEN}}}',
    slug: 'sample-challenge',
    referenceWalkthrough: 'Inspect JWT header alg and verify HMAC key rotation.',
    requiresIsolationInfra: false,
  });
  assert.equal(harnessPass.passed, true);

  const harnessBlockedInfra = evaluateChallengeTestHarness({
    title: 'VM Challenge',
    category: 'Linux & Privilege Escalation',
    difficulty: 'Hard',
    cyberWarDifficulty: 'Nightmare',
    pool: 'Research',
    basePoints: 600,
    flagHash: hashFlag('KALI3977{VM}'),
    randomizedPerParticipant: false,
    slug: 'vm-challenge',
    referenceWalkthrough: 'Inspect SUID binary inside isolated container.',
    requiresIsolationInfra: true,
    externalRunnerConfigured: false,
  });
  assert.equal(harnessBlockedInfra.passed, false);

  const pkgOk = validateImportedChallengeManifest({
    title: 'JWT Kid Header Audit',
    description: 'Audit an RS256/HS256 verifier flaw in offline token fixture.',
    flag: 'KALI3977{KID_PATH_VERIFIED}',
    cyberWarDifficulty: 'Specialist',
    pool: 'Standard',
    basePoints: 300,
  });
  assert.equal(pkgOk.ok, true);
});

test('CYBER WAR lifecycle, checklist, 4 separated time metrics, version diff, and 7-day retention guards', () => {
  assert.equal(validateCompetitionLifecycleTransition({ currentState: 'Archived', targetState: 'Live' }).allowed, false);
  assert.equal(validateCompetitionLifecycleTransition({ currentState: 'Registration Open', targetState: 'Live' }).allowed, true);

  const check = buildCompetitionValidationChecklist({
    name: 'CYBER WAR',
    participationMode: 'solo_only',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    hasActiveRoomCode: true,
    publishedChallengeCount: 6,
    speedBonusDisabled: true,
    rulesText: 'Individual competition rules and telemetry disclosure.',
  });
  assert.equal(check.readyToPublish, true);

  const diffs = computeVersionDiff({ a: 1, b: 'x' }, { a: 2, b: 'x', c: true });
  assert.equal(diffs.length, 2);

  const times = computeParticipantTimeMetrics({
    competitionStartsAt: '2026-11-22T09:00:00Z',
    competitionEndsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-22T10:30:00Z'),
    measuredActiveMs: 3_600_000,
    instances: [{ challengeId: 1, openedAt: '2026-11-22T09:15:00Z', solvedAt: '2026-11-22T09:45:00Z' }],
    submissionTimestamps: ['2026-11-22T09:20:00Z', '2026-11-22T09:45:00Z'],
  });
  assert.equal(times.totalCompetitionElapsedMs, 90 * 60 * 1000);
  assert.equal(times.measuredActiveMs, 60 * 60 * 1000);
  assert.equal(times.challengeTimes[0].challengeElapsedMs, 30 * 60 * 1000);
  assert.deepEqual(times.submissionIntervalsMs, [25 * 60 * 1000]);

  const blockedEarly = evaluateRetentionCleanupEligibility({
    lifecycleState: 'Completed',
    endsAt: '2026-11-22T17:00:00Z',
    scoresFrozenAt: '2026-11-22T18:00:00Z',
    openDisputesCount: 0,
    legalHoldCount: 0,
    now: new Date('2026-11-25T17:00:00Z'), // only 3 days after
  });
  assert.equal(blockedEarly.eligible, false);

  const blockedLegalHold = evaluateRetentionCleanupEligibility({
    lifecycleState: 'Completed',
    endsAt: '2026-11-22T17:00:00Z',
    scoresFrozenAt: '2026-11-22T18:00:00Z',
    openDisputesCount: 0,
    legalHoldCount: 1,
    now: new Date('2026-12-01T17:00:00Z'),
  });
  assert.equal(blockedLegalHold.eligible, false);

  const eligibleAfter7Days = evaluateRetentionCleanupEligibility({
    lifecycleState: 'Completed',
    endsAt: '2026-11-22T17:00:00Z',
    scoresFrozenAt: '2026-11-22T18:00:00Z',
    openDisputesCount: 0,
    legalHoldCount: 0,
    now: new Date('2026-11-30T17:00:00Z'),
  });
  assert.equal(eligibleAfter7Days.eligible, true);
});

test('CYBER WAR manage_schedule RBAC restricts schedule edits to Super Admin or explicitly delegated staff', () => {
  const superCtx = resolveEffectiveStaffRole({ platformRole: 'owner' });
  assert.equal(hasCyberWarCapability(superCtx, 'manage_schedule'), true);

  // EVENT_HEAD does NOT have manage_schedule by default
  const defaultHead = resolveEffectiveStaffRole({
    platformRole: 'player',
    staffMembership: {
      userId: 40,
      internalRole: 'EVENT_HEAD',
      status: 'Active',
      assignedEventIdsJson: [1],
      permissionsJson: [],
    },
  });
  assert.equal(hasCyberWarCapability(defaultHead, 'manage_schedule', 1), false);
  assert.equal(
    canDelegatePermissions({
      actorCapabilities: defaultHead.capabilities,
      requestedPermissions: ['manage_schedule'],
    }).allowed,
    false,
  );

  // EVENT_ASSOCIATE does NOT have manage_schedule by default
  const defaultAssoc = resolveEffectiveStaffRole({
    platformRole: 'player',
    staffMembership: {
      userId: 41,
      internalRole: 'EVENT_ASSOCIATE',
      status: 'Active',
      assignedEventIdsJson: [1],
      permissionsJson: [],
    },
  });
  assert.equal(hasCyberWarCapability(defaultAssoc, 'manage_schedule', 1), false);

  // Explicit Super Admin delegation enables manage_schedule ONLY for assigned events
  const delegatedHead = resolveEffectiveStaffRole({
    platformRole: 'player',
    staffMembership: {
      userId: 42,
      internalRole: 'EVENT_HEAD',
      status: 'Active',
      assignedEventIdsJson: [1],
      permissionsJson: ['manage_schedule'],
    },
  });
  assert.equal(hasCyberWarCapability(delegatedHead, 'manage_schedule', 1), true);
  assert.equal(hasCyberWarCapability(delegatedHead, 'manage_schedule', 2), false);
});

test('CYBER WAR schedule validation, expired event protection, timezone conversion, and deadline enforcement', () => {
  assert.equal(isValidIanaTimezone('Asia/Kolkata'), true);
  assert.equal(isValidIanaTimezone('Invalid/Zone_99'), false);

  // IANA roundtrip: 09:00 UTC === 14:30 Asia/Kolkata
  const localIst = toDatetimeLocalInTimezone('2026-11-22T09:00:00.000Z', 'Asia/Kolkata');
  assert.equal(localIst, '2026-11-22T14:30');
  assert.equal(fromDatetimeLocalInTimezone(localIst, 'Asia/Kolkata'), '2026-11-22T09:00:00.000Z');
  assert.ok(formatScheduleTimestamp('2026-11-22T09:00:00.000Z', 'UTC').includes('2026'));

  // Reject end <= start and bad timezone
  const badRes = validateCompetitionScheduleUpdate({
    current: {
      lifecycleState: 'Draft',
      startsAt: '2026-11-22T09:00:00Z',
      endsAt: '2026-11-22T17:00:00Z',
      timezone: 'UTC',
    },
    proposed: {
      startsAt: '2026-11-22T18:00:00Z',
      endsAt: '2026-11-22T17:00:00Z',
      timezone: 'Mars/Olympus',
    },
  });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.errors.length >= 2, true);

  // Require confirmation & reason for active/published events + surface warnings
  const unconfirmedLive = validateCompetitionScheduleUpdate({
    current: {
      lifecycleState: 'Live',
      startsAt: '2026-11-22T09:00:00Z',
      endsAt: '2026-11-22T17:00:00Z',
      timezone: 'UTC',
    },
    proposed: {
      startsAt: '2026-11-22T09:00:00Z',
      endsAt: '2026-11-22T19:00:00Z',
      registrationDeadline: '2026-11-22T18:00:00Z',
      timezone: 'Asia/Kolkata',
    },
    hasScheduledOrPublishedChallenges: true,
    registeredCount: 45,
    reason: 'Ok',
    confirmed: false,
    now: new Date('2026-11-22T10:00:00Z'),
  });
  assert.equal(unconfirmedLive.ok, false);
  assert.equal(unconfirmedLive.requiresConfirmation, true);
  assert.equal(unconfirmedLive.requiresReason, true);
  assert.equal(unconfirmedLive.warnings.length >= 2, true);

  // Prevent accidental reopening of Completed event without confirmExpiredReopen
  const blockedReopen = validateCompetitionScheduleUpdate({
    current: {
      lifecycleState: 'Completed',
      startsAt: '2026-11-22T09:00:00Z',
      endsAt: '2026-11-22T17:00:00Z',
      timezone: 'UTC',
    },
    proposed: {
      startsAt: '2026-11-22T09:00:00Z',
      endsAt: '2026-11-25T17:00:00Z',
      timezone: 'UTC',
    },
    reason: 'Reopening for tie-break',
    confirmed: true,
    confirmExpiredReopen: false,
    now: new Date('2026-11-23T09:00:00Z'),
  });
  assert.equal(blockedReopen.ok, false);
  assert.equal(blockedReopen.requiresExpiredReopenConfirmation, true);

  // Access window enforces registration window & deadline cutoff even on reconnect
  const closedPreReg = evaluateCompetitionAccessWindow({
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    registrationOpensAt: '2026-11-20T09:00:00Z',
    registrationDeadline: '2026-11-22T08:30:00Z',
    timezone: 'UTC',
    registrationOpen: true,
    lifecycleState: 'Registration Open',
    now: new Date('2026-11-19T09:00:00Z'),
  });
  assert.equal(closedPreReg.canRegister, false);
  assert.equal(closedPreReg.isRegistrationNotOpenYet, true);

  const pastDeadline = evaluateCompetitionAccessWindow({
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    timezone: 'UTC',
    registrationOpen: true,
    lifecycleState: 'Live',
    now: new Date('2026-11-22T17:05:00Z'),
  });
  assert.equal(pastDeadline.isPastDeadline, true);
  assert.equal(pastDeadline.canSubmitFlags, false);
  assert.equal(pastDeadline.canSaveProgress, false);
  assert.equal(pastDeadline.canRegister, false);
});

test('CYBER WAR idempotent session checkpoint merge preserves newer edits and ignores stale offline sequences', () => {
  const accepted = mergeIdempotentProgressCheckpoint({
    serverSeq: 3,
    clientSeq: 4,
    serverDraft: 'KALI3977{OLD}',
    clientDraft: 'KALI3977{NEW_DRAFT}',
    serverNotes: 'old note',
    clientNotes: 'decoded offset 0x40',
    serverCheckpoint: { step: 1 },
    clientCheckpoint: { step: 2 },
    serverSolved: false,
  });
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.staleIgnored, false);
  assert.equal(accepted.nextSeq, 4);
  assert.equal(accepted.mergedDraft, 'KALI3977{NEW_DRAFT}');
  assert.equal(accepted.mergedNotes, 'decoded offset 0x40');
  assert.equal(accepted.mergedCheckpoint.step, 2);

  // Stale reconnect sequence must not overwrite newer server-saved progress
  const stale = mergeIdempotentProgressCheckpoint({
    serverSeq: 5,
    clientSeq: 2,
    serverDraft: 'KALI3977{LATEST}',
    clientDraft: 'KALI3977{STALE}',
    serverNotes: 'latest notes',
    clientNotes: 'stale notes',
    serverCheckpoint: { step: 3 },
    clientCheckpoint: { step: 1 },
    serverSolved: false,
  });
  assert.equal(stale.accepted, false);
  assert.equal(stale.staleIgnored, true);
  assert.equal(stale.mergedDraft, 'KALI3977{LATEST}');
  assert.equal(stale.mergedNotes, 'latest notes');

  // Solved challenges never overwrite cleared/solved draft
  const solvedProtect = mergeIdempotentProgressCheckpoint({
    serverSeq: 5,
    clientSeq: 6,
    serverDraft: '',
    clientDraft: 'stale_unsolved_input',
    serverNotes: 'keep notes',
    clientNotes: 'updated study notes',
    serverCheckpoint: {},
    serverSolved: true,
  });
  assert.equal(solvedProtect.mergedDraft, '');
  assert.equal(solvedProtect.mergedNotes, 'updated study notes');
});

test('CYBER WAR event visibility separates hidden/scheduled/open/reopened/closed and preserves registered participant access', () => {
  assert.equal(DEFAULT_EVENT_TIMEZONE, 'Asia/Kolkata');

  // Hidden & scheduled are invisible to ordinary unregistered participants
  assert.equal(
    isEventVisibleToParticipant({
      registrationStatus: 'hidden',
      registrationOpen: false,
      lifecycleState: 'Draft',
      isRegisteredParticipant: false,
      isStaff: false,
    }),
    false,
  );
  assert.equal(
    isEventVisibleToParticipant({
      registrationStatus: 'scheduled',
      registrationOpen: false,
      lifecycleState: 'Scheduled',
      isRegisteredParticipant: false,
      isStaff: false,
    }),
    false,
  );

  // Staff can always inspect hidden/scheduled events
  assert.equal(
    isEventVisibleToParticipant({
      registrationStatus: 'hidden',
      registrationOpen: false,
      lifecycleState: 'Draft',
      isRegisteredParticipant: false,
      isStaff: true,
    }),
    true,
  );

  // Open, reopened, and closed events are visible to ordinary participants
  for (const st of ['open', 'reopened', 'closed'] as const) {
    assert.equal(
      isEventVisibleToParticipant({
        registrationStatus: st,
        registrationOpen: st !== 'closed',
        lifecycleState: 'Registration Open',
        isRegisteredParticipant: false,
        isStaff: false,
      }),
      true,
    );
  }

  // Already-registered participants keep access even if event is closed
  assert.equal(
    isEventVisibleToParticipant({
      registrationStatus: 'closed',
      registrationOpen: false,
      lifecycleState: 'Live',
      isRegisteredParticipant: true,
      isStaff: false,
    }),
    true,
  );
});

test('CYBER WAR configurable registration validation enforces required fields, custom fields, rules acceptance, and rejects Team Codes', () => {
  const cfg = normalizeRegistrationConfig({
    fields: {
      fullName: 'required',
      institution: 'required',
      studentId: 'required',
      academicCourseYear: 'optional',
      email: 'required',
    },
    requireRoomCode: true,
    customFields: [
      { id: 'track', label: 'Track', type: 'select', required: true, options: ['Blue', 'Red'] },
      { id: 'ack_solo', label: 'Solo Oath', type: 'checkbox', required: true },
    ],
  });

  // Missing required fields + Team Code rejected
  const bad = validateRegistrationSubmission({
    config: cfg,
    verifiedEmail: 'fallback@nis.edu.in',
    input: {
      fullName: 'A',
      institution: '',
      studentId: '',
      contactEmail: 'not-an-email',
      roomCode: '',
      teamCode: 'TEAM-999',
      rulesAccepted: false,
      dataCollectionNoticeAccepted: false,
      customDetails: { track: 'Purple', ack_solo: false },
    },
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.toLowerCase().includes('team')));
  assert.ok(bad.errors.some((e) => e.toLowerCase().includes('full name')));
  assert.ok(bad.errors.some((e) => e.toLowerCase().includes('room code')));
  assert.ok(bad.errors.some((e) => e.toLowerCase().includes('official')));

  // Valid submission passes cleanly
  const ok = validateRegistrationSubmission({
    config: cfg,
    verifiedEmail: 'aarav@nis.edu.in',
    input: {
      fullName: 'Aarav Sharma',
      institution: 'National Institute of Security',
      studentId: 'NIS-2026-042',
      academicCourseYear: 'B.Tech CSE 3rd Year',
      contactEmail: 'aarav@nis.edu.in',
      roomCode: 'CW2026-SOLO',
      rulesAccepted: true,
      dataCollectionNoticeAccepted: true,
      customDetails: { track: 'Blue', ack_solo: true },
    },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.sanitized.fullName, 'Aarav Sharma');
  assert.equal(ok.sanitized.institution, 'National Institute of Security');
  assert.equal(ok.sanitized.customDetails.track, 'Blue');
});

test('CYBER WAR scheduler reconciliation handles auto-transitions, honors manual overrides, and NEVER auto-restarts manually ended events', () => {
  const baseEvent = {
    id: 1,
    name: 'CYBER WAR',
    status: 'upcoming',
    submissionsDisabled: false,
  };

  // 1. Hidden events NEVER auto-open even when registrationOpensAt has passed
  const staysHidden = reconcileEventScheduleAndOverrides({
    ...baseEvent,
    registrationStatus: 'hidden',
    registrationOpen: false,
    lifecycleState: 'Draft',
    manualRegOverride: false,
    manualLifecycleOverride: false,
    manuallyEndedAt: null,
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-15T09:00:00Z'),
  });
  assert.equal(staysHidden.changed, false);
  assert.equal(staysHidden.nextRegistrationStatus, 'hidden');

  // 2. Scheduled registration auto-opens at registrationOpensAt
  const autoOpenReg = reconcileEventScheduleAndOverrides({
    ...baseEvent,
    registrationStatus: 'scheduled',
    registrationOpen: false,
    lifecycleState: 'Scheduled',
    manualRegOverride: false,
    manualLifecycleOverride: false,
    manuallyEndedAt: null,
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-10T09:01:00Z'),
  });
  assert.equal(autoOpenReg.changed, true);
  assert.equal(autoOpenReg.nextRegistrationStatus, 'open');
  assert.equal(autoOpenReg.nextRegistrationOpen, true);

  // 3. Auto-closes registration at deadline when no manual override is active
  const autoCloseReg = reconcileEventScheduleAndOverrides({
    ...baseEvent,
    registrationStatus: 'open',
    registrationOpen: true,
    lifecycleState: 'Registration Open',
    manualRegOverride: false,
    manualLifecycleOverride: false,
    manuallyEndedAt: null,
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-22T08:05:00Z'),
  });
  assert.equal(autoCloseReg.changed, true);
  assert.equal(autoCloseReg.nextRegistrationStatus, 'closed');
  assert.equal(autoCloseReg.nextRegistrationOpen, false);

  // 4. Manual registration reopen override blocks auto-close past deadline AND allows registration
  const manualReopenHeld = reconcileEventScheduleAndOverrides({
    ...baseEvent,
    registrationStatus: 'reopened',
    registrationOpen: true,
    lifecycleState: 'Registration Open',
    manualRegOverride: true,
    manualLifecycleOverride: false,
    manuallyEndedAt: null,
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-22T08:30:00Z'),
  });
  assert.equal(manualReopenHeld.nextRegistrationStatus, 'reopened');
  assert.equal(manualReopenHeld.nextRegistrationOpen, true);

  const manualReopenAccess = evaluateCompetitionAccessWindow({
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    timezone: 'Asia/Kolkata',
    registrationOpen: true,
    registrationStatus: 'reopened',
    manualRegOverride: true,
    lifecycleState: 'Registration Open',
    now: new Date('2026-11-22T08:30:00Z'),
  });
  assert.equal(manualReopenAccess.canRegister, true);
  assert.equal(manualReopenAccess.registrationBadgeLabel, 'Registration Reopened');

  // 5. Auto-starts at startsAt & auto-ends at endsAt
  const autoStart = reconcileEventScheduleAndOverrides({
    ...baseEvent,
    registrationStatus: 'closed',
    registrationOpen: false,
    lifecycleState: 'Ready',
    manualRegOverride: false,
    manualLifecycleOverride: false,
    manuallyEndedAt: null,
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-22T09:01:00Z'),
  });
  assert.equal(autoStart.changed, true);
  assert.equal(autoStart.nextLifecycleState, 'Live');

  const autoEnd = reconcileEventScheduleAndOverrides({
    ...baseEvent,
    status: 'live',
    registrationStatus: 'closed',
    registrationOpen: false,
    lifecycleState: 'Live',
    manualRegOverride: false,
    manualLifecycleOverride: false,
    manuallyEndedAt: null,
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-22T17:01:00Z'),
  });
  assert.equal(autoEnd.changed, true);
  assert.equal(autoEnd.nextLifecycleState, 'Ended');

  // 6. Manually ended event NEVER auto-restarts even while within startsAt..endsAt
  const manuallyEndedLocked = reconcileEventScheduleAndOverrides({
    ...baseEvent,
    status: 'ended',
    submissionsDisabled: true,
    registrationStatus: 'closed',
    registrationOpen: false,
    lifecycleState: 'Ended',
    manualRegOverride: true,
    manualLifecycleOverride: true,
    manuallyEndedAt: '2026-11-22T11:00:00Z',
    registrationOpensAt: '2026-11-10T09:00:00Z',
    registrationDeadline: '2026-11-22T08:00:00Z',
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    now: new Date('2026-11-22T12:00:00Z'),
  });
  assert.equal(manuallyEndedLocked.changed, false);
  assert.equal(manuallyEndedLocked.nextLifecycleState, 'Ended');

  // And Ended cannot transition back to Live
  assert.equal(
    validateCompetitionLifecycleTransition({ currentState: 'Ended', targetState: 'Live' }).allowed,
    false,
  );
  // And Ended blocks flag submissions
  const endedAccess = evaluateCompetitionAccessWindow({
    startsAt: '2026-11-22T09:00:00Z',
    endsAt: '2026-11-22T17:00:00Z',
    timezone: 'Asia/Kolkata',
    registrationOpen: false,
    registrationStatus: 'closed',
    lifecycleState: 'Ended',
    now: new Date('2026-11-22T12:00:00Z'),
  });
  assert.equal(endedAccess.isPastDeadline, true);
  assert.equal(endedAccess.canSubmitFlags, false);
});


