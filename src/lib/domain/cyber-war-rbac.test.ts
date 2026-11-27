import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveEffectiveStaffRole,
  hasCyberWarCapability,
  canAssignStaffRole,
  canDelegatePermissions,
  canStaffReviewIncident,
} from './cyber-war-rbac';
import { hasPermission } from './rbac';

describe('CYBER WAR & Platform RBAC Isolation', () => {
  it('owner always resolves to SUPER_ADMIN with global scope', () => {
    const ctx = resolveEffectiveStaffRole({ platformRole: 'owner' });
    assert.equal(ctx.effectiveRole, 'SUPER_ADMIN');
    assert.equal(ctx.isActive, true);
    assert.equal(hasCyberWarCapability(ctx, 'manage_schedule', 1), true);
    assert.equal(hasCyberWarCapability(ctx, 'override_scores', 99), true);
  });

  it('prevents non-owner membership from escalating to SUPER_ADMIN', () => {
    const ctx = resolveEffectiveStaffRole({
      platformRole: 'player',
      staffMembership: {
        userId: 50,
        internalRole: 'SUPER_ADMIN',
        status: 'Active',
        assignedEventIdsJson: [3],
      },
    });
    assert.equal(ctx.effectiveRole, 'EVENT_ASSOCIATE');
    assert.equal(hasCyberWarCapability(ctx, 'override_scores', 3), false);
    assert.equal(hasCyberWarCapability(ctx, 'manage_challenges', 3), true);
  });

  it('isolates scoped EVENT_HEAD and EVENT_ASSOCIATE strictly to assignedEventIds', () => {
    const headCtx = resolveEffectiveStaffRole({
      platformRole: 'event_admin',
      staffMembership: {
        userId: 51,
        internalRole: 'EVENT_HEAD',
        status: 'Active',
        assignedEventIdsJson: [3],
      },
    });
    assert.equal(hasCyberWarCapability(headCtx, 'manage_challenges', 3), true);
    assert.equal(hasCyberWarCapability(headCtx, 'export_reports', 3), true);
    assert.equal(hasCyberWarCapability(headCtx, 'manage_challenges', 1), false);
    assert.equal(hasCyberWarCapability(headCtx, 'export_reports', 1), false);

    const assocCtx = resolveEffectiveStaffRole({
      platformRole: 'moderator',
      staffMembership: {
        userId: 52,
        internalRole: 'EVENT_ASSOCIATE',
        status: 'Active',
        assignedEventIdsJson: [3],
      },
    });
    assert.equal(hasCyberWarCapability(assocCtx, 'review_incidents', 3), true);
    assert.equal(hasCyberWarCapability(assocCtx, 'review_incidents', 1), false);
    assert.equal(hasCyberWarCapability(assocCtx, 'emergency_pause', 3), false);
  });

  it('enforces explicit Super Admin delegation toggle for manage_schedule', () => {
    const withoutSchedule = resolveEffectiveStaffRole({
      platformRole: 'event_admin',
      staffMembership: {
        userId: 53,
        internalRole: 'EVENT_HEAD',
        status: 'Active',
        assignedEventIdsJson: [3],
        permissionsJson: ['manage_challenges', 'export_reports'],
      },
    });
    assert.equal(hasCyberWarCapability(withoutSchedule, 'manage_schedule', 3), false);

    const withSchedule = resolveEffectiveStaffRole({
      platformRole: 'event_admin',
      staffMembership: {
        userId: 53,
        internalRole: 'EVENT_HEAD',
        status: 'Active',
        assignedEventIdsJson: [3],
        permissionsJson: ['manage_challenges', 'manage_schedule'],
      },
    });
    assert.equal(hasCyberWarCapability(withSchedule, 'manage_schedule', 3), true);
    assert.equal(hasCyberWarCapability(withSchedule, 'manage_schedule', 2), false);
    // Cannot self-grant non-delegatable SUPER_ADMIN capability via permissionsJson
    const attemptedEscalation = resolveEffectiveStaffRole({
      platformRole: 'event_admin',
      staffMembership: {
        userId: 53,
        internalRole: 'EVENT_HEAD',
        status: 'Active',
        assignedEventIdsJson: [3],
        permissionsJson: ['override_scores', 'manage_challenges'],
      },
    });
    assert.equal(hasCyberWarCapability(attemptedEscalation, 'override_scores', 3), false);
  });

  it('blocks suspended, banned, or revoked staff immediately', () => {
    const suspended = resolveEffectiveStaffRole({
      platformRole: 'event_admin',
      isSuspended: true,
    });
    assert.equal(suspended.isActive, false);
    assert.equal(hasCyberWarCapability(suspended, 'manage_challenges', 3), false);

    const revoked = resolveEffectiveStaffRole({
      platformRole: 'event_admin',
      staffMembership: {
        userId: 54,
        internalRole: 'EVENT_HEAD',
        status: 'Revoked',
        assignedEventIdsJson: [3],
      },
    });
    assert.equal(revoked.isActive, false);
    assert.equal(hasCyberWarCapability(revoked, 'manage_challenges', 3), false);
  });

  it('enforces strict role hierarchy and incident conflict-of-interest checks', () => {
    assert.equal(canAssignStaffRole({ actorRole: 'SUPER_ADMIN', targetRole: 'EVENT_HEAD' }).allowed, true);
    assert.equal(canAssignStaffRole({ actorRole: 'EVENT_HEAD', targetRole: 'EVENT_ASSOCIATE' }).allowed, true);
    assert.equal(canAssignStaffRole({ actorRole: 'EVENT_HEAD', targetRole: 'EVENT_HEAD' }).allowed, false);
    assert.equal(canAssignStaffRole({ actorRole: 'EVENT_ASSOCIATE', targetRole: 'EVENT_ASSOCIATE' }).allowed, false);

    const delegation = canDelegatePermissions({
      actorCapabilities: new Set(['manage_challenges', 'review_incidents']),
      requestedPermissions: ['manage_challenges', 'override_scores'],
    });
    assert.equal(delegation.allowed, false);
    assert.deepEqual(delegation.deniedPermissions, ['override_scores']);

    const conflict = canStaffReviewIncident({
      actorUserId: 77,
      actorRole: 'EVENT_HEAD',
      incident: { reporterUserId: 10, accusedStaffId: 77, category: 'fair_play' },
    });
    assert.equal(conflict.allowed, false);
  });

  it('platform hasPermission isolates event_admin and blocks owner-only scopes', () => {
    const scopedAdmin = {
      id: 60,
      role: 'event_admin' as const,
      isSuspended: false,
      isBanned: false,
      mfaEnabled: false,
      permissionsJson: {
        eventIds: [3],
        scopes: ['admin:platform_settings', 'admin:appoint_admins'],
      },
    };
    assert.equal(hasPermission(scopedAdmin, 'admin:manage_rooms', { competitionId: 3 }), true);
    assert.equal(hasPermission(scopedAdmin, 'admin:manage_rooms', { competitionId: 1 }), false);
    assert.equal(hasPermission(scopedAdmin, 'admin:platform_settings'), false);
    assert.equal(hasPermission(scopedAdmin, 'admin:appoint_admins'), false);
  });
});
