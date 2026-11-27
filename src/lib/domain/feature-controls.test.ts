import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_GLOBAL_FEATURE_KEYS,
  DEFAULT_GLOBAL_FEATURE_CONTROLS,
  EVENT_OVERRIDABLE_FEATURE_KEYS,
  LOCKED_SECURITY_CONTROLS,
  computeCompetitionAchievements,
  computeEventMilestones,
  evaluateFeatureControlPermission,
  isTeamParticipationAllowedForCompetition,
  mergeGlobalFeatureControls,
  resolveEffectiveFeatureMap,
  resolveSingleFeature,
  validateEventOverridePatch,
  validateGlobalFeaturePatch,
} from './feature-controls.ts';
import { resolveEffectiveStaffRole } from './cyber-war-rbac.ts';

describe('Feature Controls Domain & RBAC', () => {
  it('defines all 30 required global feature controls with safe defaults', () => {
    assert.equal(ALL_GLOBAL_FEATURE_KEYS.length, 30);
    assert.equal(DEFAULT_GLOBAL_FEATURE_CONTROLS.naturalDarkTheme, true);
    assert.equal(DEFAULT_GLOBAL_FEATURE_CONTROLS.animationSystem, true);
    assert.equal(DEFAULT_GLOBAL_FEATURE_CONTROLS.backgroundNetworkEffects, false);
    assert.ok(LOCKED_SECURITY_CONTROLS.length >= 9);
  });

  it('enforces global OFF overriding event ON', () => {
    const global = mergeGlobalFeatureControls({ liveLeaderboardUpdates: false });
    const resolved = resolveSingleFeature(global, 'liveLeaderboardUpdates', {
      liveLeaderboardUpdates: 'enabled',
    });
    assert.equal(resolved.effective, false);
    assert.equal(resolved.source, 'global_disabled');
  });

  it('allows event-level disable override when global is ON', () => {
    const global = mergeGlobalFeatureControls({ competitionActivityFeed: true });
    const resolved = resolveSingleFeature(global, 'competitionActivityFeed', {
      competitionActivityFeed: 'disabled',
    });
    assert.equal(resolved.effective, false);
    assert.equal(resolved.source, 'event_override');

    const inherited = resolveSingleFeature(global, 'competitionActivityFeed', {
      competitionActivityFeed: 'inherit',
    });
    assert.equal(inherited.effective, true);
    assert.equal(inherited.source, 'global');
  });

  it('suppresses all dependent animation flags when master animationSystem is OFF', () => {
    const global = mergeGlobalFeatureControls({
      animationSystem: false,
      pageTransitions: true,
      rankAnimations: true,
      backgroundNetworkEffects: true,
    });
    const effective = resolveEffectiveFeatureMap(global, { rankAnimations: 'enabled' });
    assert.equal(effective.animationSystem, false);
    assert.equal(effective.pageTransitions, false);
    assert.equal(effective.rankAnimations, false);
    assert.equal(effective.backgroundNetworkEffects, false);
    // Non-animation features remain unaffected
    assert.equal(effective.naturalDarkTheme, true);
    assert.equal(effective.waitingRoom, true);
  });

  it('rejects any attempt to modify or disable locked security controls', () => {
    const globalRes = validateGlobalFeaturePatch({
      authentication: false,
      rate_limiting: false,
    });
    assert.equal(globalRes.ok, false);
    if (!globalRes.ok) {
      assert.ok(globalRes.errors.some((e) => e.includes('mandatory')));
    }

    const eventRes = validateEventOverridePatch({
      server_rbac: 'disabled',
      teamParticipation: 'enabled',
    });
    assert.equal(eventRes.ok, false);
  });

  it('keeps CYBER WAR strictly Solo Only regardless of overrides', () => {
    assert.equal(
      isTeamParticipationAllowedForCompetition({
        participationMode: 'solo_only',
        slug: 'cyber-war-2026',
        name: 'CYBER WAR',
      }),
      false,
    );
    assert.equal(
      isTeamParticipationAllowedForCompetition({
        participationMode: 'team',
        slug: 'spring-league',
        name: 'Spring Inter-University Cup',
      }),
      true,
    );
  });

  it('enforces RBAC boundaries across Super Admin, Event Head, Event Associate, and Participant', () => {
    const superAdmin = resolveEffectiveStaffRole({ platformRole: 'owner' });
    const eventHead = resolveEffectiveStaffRole({
      platformRole: 'user',
      staffMembership: {
        userId: 10,
        internalRole: 'EVENT_HEAD',
        status: 'Active',
        assignedEventIdsJson: [42],
      },
    });
    const associateNoDelegation = resolveEffectiveStaffRole({
      platformRole: 'user',
      staffMembership: {
        userId: 11,
        internalRole: 'EVENT_ASSOCIATE',
        status: 'Active',
        assignedEventIdsJson: [42],
        permissionsJson: ['view_all_scores'],
      },
    });
    const associateDelegated = resolveEffectiveStaffRole({
      platformRole: 'user',
      staffMembership: {
        userId: 12,
        internalRole: 'EVENT_ASSOCIATE',
        status: 'Active',
        assignedEventIdsJson: [42],
        permissionsJson: ['manage_schedule'],
      },
    });
    const participant = resolveEffectiveStaffRole({ platformRole: 'user' });

    // Super Admin can edit global and any event
    assert.equal(
      evaluateFeatureControlPermission({ staffCtx: superAdmin, scope: 'global', requestedKeys: ['naturalDarkTheme'] }).allowed,
      true,
    );
    assert.equal(
      evaluateFeatureControlPermission({
        staffCtx: superAdmin,
        scope: 'event',
        competitionId: 99,
        requestedKeys: ['waitingRoom'],
      }).allowed,
      true,
    );

    // Event Head denied global & unassigned event, allowed assigned event
    assert.equal(
      evaluateFeatureControlPermission({ staffCtx: eventHead, scope: 'global', requestedKeys: ['naturalDarkTheme'] }).allowed,
      false,
    );
    assert.equal(
      evaluateFeatureControlPermission({
        staffCtx: eventHead,
        scope: 'event',
        competitionId: 99,
        requestedKeys: ['waitingRoom'],
      }).allowed,
      false,
    );
    assert.equal(
      evaluateFeatureControlPermission({
        staffCtx: eventHead,
        scope: 'event',
        competitionId: 42,
        requestedKeys: ['waitingRoom', 'eventAnnouncements'],
      }).allowed,
      true,
    );

    // Event Associate without delegation denied
    assert.equal(
      evaluateFeatureControlPermission({
        staffCtx: associateNoDelegation,
        scope: 'event',
        competitionId: 42,
        requestedKeys: ['eventAnnouncements'],
      }).allowed,
      false,
    );

    // Delegated Event Associate allowed operational keys, denied high-privilege keys
    assert.equal(
      evaluateFeatureControlPermission({
        staffCtx: associateDelegated,
        scope: 'event',
        competitionId: 42,
        requestedKeys: ['eventAnnouncements', 'eventMilestones'],
      }).allowed,
      true,
    );
    assert.equal(
      evaluateFeatureControlPermission({
        staffCtx: associateDelegated,
        scope: 'event',
        competitionId: 42,
        requestedKeys: ['eventExportFeatures'],
      }).allowed,
      false,
    );

    // Participant always denied
    assert.equal(
      evaluateFeatureControlPermission({ staffCtx: participant, scope: 'event', competitionId: 42 }).allowed,
      false,
    );
    assert.ok(EVENT_OVERRIDABLE_FEATURE_KEYS.length >= 10);
  });

  it('computes server-verified competition achievements and milestones accurately', () => {
    const start = '2026-11-21T10:00:00.000Z';
    const end = '2026-11-21T14:00:00.000Z';
    const badges = computeCompetitionAchievements({
      userId: 7,
      eventStartsAt: start,
      lifecycleState: 'Completed',
      userRank: 1,
      totalParticipants: 25,
      allEventSubmissions: [
        { userId: 7, challengeId: 101, isCorrect: true, createdAt: '2026-11-21T10:05:00.000Z' },
        { userId: 8, challengeId: 101, isCorrect: true, createdAt: '2026-11-21T10:09:00.000Z' },
        { userId: 7, challengeId: 102, isCorrect: false, createdAt: '2026-11-21T10:20:00.000Z' },
        { userId: 7, challengeId: 102, isCorrect: true, createdAt: '2026-11-21T10:25:00.000Z' },
        { userId: 7, challengeId: 103, isCorrect: true, createdAt: '2026-11-21T10:40:00.000Z' },
      ],
    });

    const earnedCodes = badges.filter((b) => b.earned).map((b) => b.code);
    assert.ok(earnedCodes.includes('first_blood'));
    assert.ok(earnedCodes.includes('first_solve'));
    assert.ok(earnedCodes.includes('perfect_submission'));
    assert.ok(earnedCodes.includes('speed_solver'));
    assert.ok(earnedCodes.includes('consistent_performer'));
    assert.ok(earnedCodes.includes('top_performer'));
    assert.ok(earnedCodes.includes('event_champion'));

    const milestones = computeEventMilestones({
      startsAt: start,
      endsAt: end,
      nowMs: new Date('2026-11-21T12:30:00.000Z').getTime(),
      firstBloodAt: '2026-11-21T10:05:00.000Z',
      firstBloodUsername: 'alice',
      totalSolves: 4,
      lifecycleState: 'Live',
    });
    assert.equal(milestones.find((m) => m.id === 'event_start')?.status, 'reached');
    assert.equal(milestones.find((m) => m.id === 'first_blood')?.status, 'reached');
    assert.equal(milestones.find((m) => m.id === 'halfway_point')?.status, 'reached');
    assert.equal(milestones.find((m) => m.id === 'final_hour')?.status, 'upcoming');
  });
});
