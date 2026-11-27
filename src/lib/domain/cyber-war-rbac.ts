import type { UserRole } from './rbac';

export const CYBER_WAR_INTERNAL_ROLES = [
  'SUPER_ADMIN',
  'EVENT_HEAD',
  'EVENT_ASSOCIATE',
] as const;

export type CyberWarInternalRole = (typeof CYBER_WAR_INTERNAL_ROLES)[number];
export type CyberWarStaffStatus = 'Active' | 'Suspended' | 'Revoked';

export type CyberWarCapability =
  | 'manage_competition_builder'
  | 'manage_schedule'
  | 'manage_room_code'
  | 'approve_lifecycle'
  | 'manage_challenges'
  | 'verify_ai_challenge'
  | 'hire_or_delegate_staff'
  | 'revoke_staff_session'
  | 'emergency_pause'
  | 'override_scores'
  | 'freeze_leaderboard'
  | 'review_incidents'
  | 'manage_legal_hold'
  | 'export_reports'
  | 'approve_reports'
  | 'execute_retention_cleanup'
  | 'manage_staff_comms'
  | 'view_all_scores';

export const CYBER_WAR_EXPLICITLY_DELEGATABLE_CAPABILITIES: readonly CyberWarCapability[] = [
  'manage_schedule',
];

const INTERNAL_ROLE_CAPABILITIES: Record<CyberWarInternalRole, CyberWarCapability[]> = {
  SUPER_ADMIN: [
    'manage_competition_builder',
    'manage_schedule',
    'manage_room_code',
    'approve_lifecycle',
    'manage_challenges',
    'verify_ai_challenge',
    'hire_or_delegate_staff',
    'revoke_staff_session',
    'emergency_pause',
    'override_scores',
    'freeze_leaderboard',
    'review_incidents',
    'manage_legal_hold',
    'export_reports',
    'approve_reports',
    'execute_retention_cleanup',
    'manage_staff_comms',
    'view_all_scores',
  ],
  EVENT_HEAD: [
    'manage_competition_builder',
    'approve_lifecycle',
    'manage_challenges',
    'verify_ai_challenge',
    'hire_or_delegate_staff',
    'revoke_staff_session',
    'emergency_pause',
    'freeze_leaderboard',
    'review_incidents',
    'export_reports',
    'manage_staff_comms',
    'view_all_scores',
  ],
  EVENT_ASSOCIATE: [
    'manage_challenges',
    'review_incidents',
    'export_reports',
    'manage_staff_comms',
    'view_all_scores',
  ],
};

const ROLE_RANK: Record<CyberWarInternalRole | 'NONE', number> = {
  NONE: 0,
  EVENT_ASSOCIATE: 1,
  EVENT_HEAD: 2,
  SUPER_ADMIN: 3,
};

export interface StaffMembershipLike {
  userId: number;
  internalRole: string;
  status: string;
  assignedEventIdsJson?: number[];
  permissionsJson?: string[];
}

export interface EffectiveStaffContext {
  effectiveRole: CyberWarInternalRole | 'NONE';
  isActive: boolean;
  capabilities: Set<CyberWarCapability>;
  assignedEventIds: number[];
}

export function resolveEffectiveStaffRole(params: {
  platformRole: UserRole | string;
  isSuspended?: boolean;
  isBanned?: boolean;
  staffMembership?: StaffMembershipLike | null;
}): EffectiveStaffContext {
  if (params.isSuspended || params.isBanned) {
    return { effectiveRole: 'NONE', isActive: false, capabilities: new Set(), assignedEventIds: [] };
  }

  // Platform owner always holds SUPER_ADMIN
  if (params.platformRole === 'owner') {
    return {
      effectiveRole: 'SUPER_ADMIN',
      isActive: true,
      capabilities: new Set(INTERNAL_ROLE_CAPABILITIES.SUPER_ADMIN),
      assignedEventIds: [],
    };
  }

  const membership = params.staffMembership;
  if (membership) {
    if (membership.status !== 'Active') {
      return {
        effectiveRole: 'NONE',
        isActive: false,
        capabilities: new Set(),
        assignedEventIds: [],
      };
    }

    // Never allow non-owner platform account to escalate to SUPER_ADMIN via membership row alone
    let role: CyberWarInternalRole = 'EVENT_ASSOCIATE';
    if (membership.internalRole === 'EVENT_HEAD') role = 'EVENT_HEAD';
    else if (membership.internalRole === 'EVENT_ASSOCIATE') role = 'EVENT_ASSOCIATE';

    const baseCaps = new Set<CyberWarCapability>(INTERNAL_ROLE_CAPABILITIES[role]);
    const delegatableSet = new Set<CyberWarCapability>(CYBER_WAR_EXPLICITLY_DELEGATABLE_CAPABILITIES);
    if (Array.isArray(membership.permissionsJson) && membership.permissionsJson.length > 0) {
      // Allow capabilities within role ceiling, plus explicitly delegated schedule permission when assigned by Super Admin
      const scoped = new Set<CyberWarCapability>();
      for (const p of membership.permissionsJson) {
        if (baseCaps.has(p as CyberWarCapability) || delegatableSet.has(p as CyberWarCapability)) {
          scoped.add(p as CyberWarCapability);
        }
      }
      return {
        effectiveRole: role,
        isActive: true,
        capabilities: scoped,
        assignedEventIds: Array.isArray(membership.assignedEventIdsJson)
          ? membership.assignedEventIdsJson
          : [],
      };
    }

    return {
      effectiveRole: role,
      isActive: true,
      capabilities: baseCaps,
      assignedEventIds: Array.isArray(membership.assignedEventIdsJson)
        ? membership.assignedEventIdsJson
        : [],
    };
  }

  // Fallback mapping from existing Kali3977 platform roles when no explicit staffMembership row exists
  if (params.platformRole === 'event_admin') {
    return {
      effectiveRole: 'EVENT_HEAD',
      isActive: true,
      capabilities: new Set(INTERNAL_ROLE_CAPABILITIES.EVENT_HEAD),
      assignedEventIds: [],
    };
  }
  if (params.platformRole === 'moderator') {
    return {
      effectiveRole: 'EVENT_ASSOCIATE',
      isActive: true,
      capabilities: new Set(INTERNAL_ROLE_CAPABILITIES.EVENT_ASSOCIATE),
      assignedEventIds: [],
    };
  }

  return { effectiveRole: 'NONE', isActive: false, capabilities: new Set(), assignedEventIds: [] };
}

export function hasCyberWarCapability(
  ctx: EffectiveStaffContext,
  capability: CyberWarCapability,
  competitionId?: number,
): boolean {
  if (!ctx.isActive || ctx.effectiveRole === 'NONE') return false;
  if (ctx.effectiveRole !== 'SUPER_ADMIN' && competitionId !== undefined && ctx.assignedEventIds.length > 0) {
    if (!ctx.assignedEventIds.includes(competitionId)) {
      return false;
    }
  }
  return ctx.capabilities.has(capability);
}

/**
 * Staff hierarchy delegation rule:
 * An actor can only assign roles strictly lower than their own rank.
 */
export function canAssignStaffRole(params: {
  actorRole: CyberWarInternalRole | 'NONE';
  targetRole: CyberWarInternalRole;
}): { allowed: boolean; reason?: string } {
  if (params.actorRole === 'NONE') {
    return { allowed: false, reason: 'Only active staff can assign staff roles.' };
  }
  if (ROLE_RANK[params.actorRole] <= ROLE_RANK[params.targetRole]) {
    return {
      allowed: false,
      reason: `Authority violation: ${params.actorRole} cannot appoint or modify a ${params.targetRole} role (>= own privilege).`,
    };
  }
  return { allowed: true };
}

export function canDelegatePermissions(params: {
  actorCapabilities: Set<CyberWarCapability>;
  requestedPermissions: string[];
}): { allowed: boolean; deniedPermissions: string[] } {
  const denied: string[] = [];
  for (const perm of params.requestedPermissions) {
    if (!params.actorCapabilities.has(perm as CyberWarCapability)) {
      denied.push(perm);
    }
  }
  return {
    allowed: denied.length === 0,
    deniedPermissions: denied,
  };
}

export function canStaffReviewIncident(params: {
  actorUserId: number;
  actorRole: CyberWarInternalRole | 'NONE';
  incident: {
    reporterUserId: number;
    accusedUserId?: number | null;
    accusedStaffId?: number | null;
    category: string;
    legalHold?: boolean;
  };
  requestedLegalHoldChange?: boolean;
}): { allowed: boolean; reason?: string } {
  if (params.actorRole === 'NONE') {
    return { allowed: false, reason: 'Only authorized competition staff can review incidents.' };
  }
  // Conflict of interest: accused staff cannot review their own case
  if (
    params.incident.accusedStaffId === params.actorUserId ||
    params.incident.accusedUserId === params.actorUserId
  ) {
    return {
      allowed: false,
      reason: 'Conflict of interest blocked: accused staff cannot review or adjudicate their own incident.',
    };
  }
  if (params.incident.category === 'staff_misconduct' && params.actorRole === 'EVENT_ASSOCIATE') {
    return {
      allowed: false,
      reason: 'Staff misconduct cases require EVENT_HEAD or SUPER_ADMIN review.',
    };
  }
  if (
    params.requestedLegalHoldChange !== undefined &&
    params.requestedLegalHoldChange === false &&
    params.actorRole !== 'SUPER_ADMIN'
  ) {
    return {
      allowed: false,
      reason: 'Only SUPER_ADMIN may release an active legal hold on incident evidence.',
    };
  }
  return { allowed: true };
}

export function evaluateEmergencyPauseEffect(params: {
  actorRole: CyberWarInternalRole | 'NONE';
}): { allowed: boolean; notifySuperAdmin: boolean; requireJustification: boolean } {
  if (params.actorRole !== 'SUPER_ADMIN' && params.actorRole !== 'EVENT_HEAD') {
    return { allowed: false, notifySuperAdmin: false, requireJustification: false };
  }
  return {
    allowed: true,
    notifySuperAdmin: params.actorRole !== 'SUPER_ADMIN',
    requireJustification: true,
  };
}
