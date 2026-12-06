import type { UserRole } from './rbac.ts';

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export interface PrivacyViewer {
  id?: number | null;
  role?: string | null;
  permissionsJson?: Record<string, unknown> | null;
}

/**
 * Returns true if the supplied string contains or looks like an email address.
 */
export function containsEmailAddress(value: string | null | undefined): boolean {
  if (!value || typeof value !== 'string') return false;
  return EMAIL_PATTERN.test(value.trim());
}

/**
 * Ensures a public player username/handle never exposes an email address.
 */
export function sanitizePublicHandle(
  username: string | null | undefined,
  fallbackId?: number | string | null,
): string {
  const raw = typeof username === 'string' ? username.trim() : '';
  if (!raw) {
    return fallbackId !== undefined && fallbackId !== null ? `player_${fallbackId}` : 'player';
  }
  if (raw.includes('@') || containsEmailAddress(raw)) {
    const localPart = raw
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 18);
    if (localPart && !containsEmailAddress(localPart)) {
      return fallbackId !== undefined && fallbackId !== null
        ? `${localPart}_${String(fallbackId).slice(-4)}`
        : localPart;
    }
    return fallbackId !== undefined && fallbackId !== null ? `player_${fallbackId}` : 'player';
  }
  return raw;
}

/**
 * Ensures a public player display name never exposes an email address.
 */
export function sanitizePublicDisplayName(
  displayName: string | null | undefined,
  username?: string | null,
  fallbackId?: number | string | null,
): string {
  const raw = typeof displayName === 'string' ? displayName.trim() : '';
  if (!raw || raw.includes('@') || containsEmailAddress(raw)) {
    return sanitizePublicHandle(username, fallbackId);
  }
  return raw;
}

/**
 * Server-side RBAC check for accessing sensitive player PII (email, login IPs, session IDs, etc.).
 * - Super Admin ('owner'): full access.
 * - Event Admin ('event_admin'): ONLY when explicitly granted `allowPlayerPii: true` or
 *   `'admin:view_player_pii'` in `permissionsJson` by Super Admin.
 * - Moderators, team captains, ordinary players, guests: NEVER.
 */
export function canViewPlayerPii(viewer: PrivacyViewer | null | undefined): boolean {
  if (!viewer || !viewer.role) return false;
  const role = viewer.role as UserRole;
  if (role === 'owner') return true;
  if (role === 'event_admin' && viewer.permissionsJson && typeof viewer.permissionsJson === 'object') {
    const perms = viewer.permissionsJson as {
      allowPlayerPii?: unknown;
      scopes?: unknown;
      expiresAt?: unknown;
    };
    if (typeof perms.expiresAt === 'string' && perms.expiresAt.trim()) {
      const exp = new Date(perms.expiresAt);
      if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
        return false;
      }
    }
    if (perms.allowPlayerPii === true) return true;
    if (Array.isArray(perms.scopes) && perms.scopes.includes('admin:view_player_pii')) {
      return true;
    }
  }
  return false;
}

export interface PublicPlayerInput {
  id: number;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  country?: string | null;
  xp?: number | null;
  ctfPoints?: number | null;
  level?: number | null;
  dailyStreak?: number | null;
  // Sensitive fields that might exist on a raw DB row — strictly stripped by allowlist
  email?: unknown;
  uid?: unknown;
  mfaSecret?: unknown;
  phone?: unknown;
  passwordHash?: unknown;
  permissionsJson?: unknown;
  suspensionReason?: unknown;
  ipAddress?: unknown;
}

export interface PublicPlayerSummary {
  id: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  country: string;
  xp: number;
  ctfPoints: number;
  level: number;
}

/**
 * Explicit allowlist serializer for public player data (profiles, leaderboards, activity feeds).
 * Never emits email, uid, auth tokens, MFA secrets, phone, IPs, or internal moderation metadata.
 */
export function toPublicPlayerSummary(row: PublicPlayerInput): PublicPlayerSummary {
  const safeUsername = sanitizePublicHandle(row.username, row.id);
  const safeDisplayName = sanitizePublicDisplayName(row.displayName, safeUsername, row.id);
  return {
    id: row.id,
    username: safeUsername,
    displayName: safeDisplayName,
    avatarUrl: typeof row.avatarUrl === 'string' && row.avatarUrl.trim() ? row.avatarUrl.trim() : null,
    country: typeof row.country === 'string' && row.country.trim() ? row.country.trim() : 'Global',
    xp: typeof row.xp === 'number' && Number.isFinite(row.xp) ? row.xp : 0,
    ctfPoints: typeof row.ctfPoints === 'number' && Number.isFinite(row.ctfPoints) ? row.ctfPoints : 0,
    level: typeof row.level === 'number' && Number.isFinite(row.level) ? row.level : 1,
  };
}

export interface PublicLeaderboardRow extends PublicPlayerSummary {
  rank: number;
}

export function toPublicLeaderboardRow(
  row: PublicPlayerInput,
  rank: number,
): PublicLeaderboardRow {
  return {
    rank,
    ...toPublicPlayerSummary(row),
  };
}

export interface AdminUserListInput {
  id: number;
  email: string;
  username: string;
  displayName: string;
  role: string;
  campusId: number | null;
  campusName: string | null;
  campusVerificationStatus: string;
  xp: number;
  mfaEnabled: boolean;
  isSuspended: boolean;
  isBanned: boolean;
  lastActiveDate: string | null;
  createdAt: Date | string;
  activeSessionsCount?: number;
  permissionsJson?: Record<string, unknown> | null;
}

export interface AdminUserListRow {
  id: number;
  email: string | null;
  piiRedacted: boolean;
  username: string;
  displayName: string;
  role: string;
  campusId: number | null;
  campusName: string | null;
  campusVerificationStatus: string;
  xp: number;
  mfaEnabled: boolean;
  isSuspended: boolean;
  isBanned: boolean;
  lastActiveDate: string | null;
  createdAt: Date | string;
  activeSessionsCount: number;
}

/**
 * Role-scoped serializer for Admin Panel user lists.
 * Super Admin / explicitly authorized PII admins see email; other staff receive redacted rows.
 */
export function toAdminUserListRow(
  row: AdminUserListInput,
  viewer: PrivacyViewer | null | undefined,
): AdminUserListRow {
  const allowPii = canViewPlayerPii(viewer) || (viewer?.id != null && viewer.id === row.id);
  const safeUsername = sanitizePublicHandle(row.username, row.id);
  const safeDisplayName = allowPii
    ? row.displayName
    : sanitizePublicDisplayName(row.displayName, safeUsername, row.id);

  return {
    id: row.id,
    email: allowPii ? row.email : null,
    piiRedacted: !allowPii,
    username: safeUsername,
    displayName: safeDisplayName,
    role: row.role,
    campusId: row.campusId,
    campusName: row.campusName,
    campusVerificationStatus: row.campusVerificationStatus,
    xp: row.xp,
    mfaEnabled: row.mfaEnabled,
    isSuspended: row.isSuspended,
    isBanned: row.isBanned,
    lastActiveDate: row.lastActiveDate,
    createdAt: row.createdAt,
    activeSessionsCount: row.activeSessionsCount ?? 0,
  };
}

export interface AdminUserDetailInput {
  user: {
    id: number;
    email: string;
    emailVerified: boolean;
    username: string;
    displayName: string;
    role: string;
    campusId: number | null;
    campusName: string | null;
    campusVerificationStatus: string;
    campusVerificationMethod: string | null;
    xp: number;
    ctfPoints: number;
    dailyStreak: number;
    mfaEnabled: boolean;
    isSuspended: boolean;
    isBanned: boolean;
    suspensionReason: string | null;
    lastActiveDate: string | null;
    createdAt: Date | string;
    updatedAt: Date | string;
  };
  stats: {
    solvedChallenges: number;
    completedLessons: number;
    completedLabs: number;
    activeSessions: number;
  };
  sessions: Array<{
    id: number;
    sessionId: string;
    userAgent: string;
    ipAddress: string;
    revoked: boolean;
    mfaVerified: boolean;
    expiresAt: Date | string;
    createdAt: Date | string;
  }>;
  loginHistory: Array<{
    id: number;
    userId: number;
    ipAddress: string;
    userAgent: string;
    status: string;
    success?: boolean;
    createdAt: Date | string;
  }>;
  memberships: Array<{
    teamId: number;
    teamName: string;
    teamCode: string;
    roleInTeam: string;
    removalStatus: string;
    competitionId: number | null;
  }>;
  recentAudit: Array<{
    id: number;
    action: string;
    actorEmail: string | null;
    resourceType: string;
    resourceId: string | null;
    createdAt: Date | string;
  }>;
}

/**
 * Role-scoped serializer for detailed player inspection in the Admin Panel.
 * Non-PII admins (e.g. moderators / unprivileged event admins) receive only scoped moderation
 * and competition data with private account identifiers, emails, IPs, and session tokens stripped.
 */
export function toAdminUserDetailPayload(
  detail: AdminUserDetailInput,
  viewer: PrivacyViewer | null | undefined,
) {
  const allowPii =
    canViewPlayerPii(viewer) || (viewer?.id != null && viewer.id === detail.user.id);
  const safeUsername = sanitizePublicHandle(detail.user.username, detail.user.id);

  if (allowPii) {
    return {
      piiAccessGranted: true,
      user: detail.user,
      stats: detail.stats,
      sessions: detail.sessions.map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        revoked: s.revoked,
        mfaVerified: s.mfaVerified,
        expiresAt: s.expiresAt,
        createdAt: s.createdAt,
      })),
      loginHistory: detail.loginHistory,
      memberships: detail.memberships,
      recentAudit: detail.recentAudit,
    };
  }

  return {
    piiAccessGranted: false,
    user: {
      id: detail.user.id,
      email: null,
      emailVerified: null,
      username: safeUsername,
      displayName: sanitizePublicDisplayName(detail.user.displayName, safeUsername, detail.user.id),
      role: detail.user.role,
      campusId: detail.user.campusId,
      campusName: detail.user.campusName,
      campusVerificationStatus: detail.user.campusVerificationStatus,
      campusVerificationMethod: null,
      xp: detail.user.xp,
      ctfPoints: detail.user.ctfPoints,
      dailyStreak: detail.user.dailyStreak,
      mfaEnabled: detail.user.mfaEnabled,
      isSuspended: detail.user.isSuspended,
      isBanned: detail.user.isBanned,
      suspensionReason: detail.user.suspensionReason,
      lastActiveDate: detail.user.lastActiveDate,
      createdAt: detail.user.createdAt,
      updatedAt: detail.user.updatedAt,
    },
    stats: detail.stats,
    sessions: [],
    loginHistory: [],
    memberships: detail.memberships.map((m) => ({
      teamId: m.teamId,
      teamName: m.teamName,
      teamCode: '***',
      roleInTeam: m.roleInTeam,
      removalStatus: m.removalStatus,
      competitionId: m.competitionId,
    })),
    recentAudit: detail.recentAudit.map((ev) => ({
      id: ev.id,
      action: ev.action,
      actorEmail: null,
      resourceType: ev.resourceType,
      resourceId: ev.resourceId,
      createdAt: ev.createdAt,
    })),
  };
}
