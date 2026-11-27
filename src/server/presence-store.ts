import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  campuses,
  loginHistory,
  platformSettings,
  teamMembers,
  teams,
  userSessions,
  users,
} from '../db/schema.ts';
import {
  INITIAL_ONLINE_PLAYERS_CONFIG,
  PresenceTracker,
  isValidPresenceSessionId,
  isValidPresenceTabId,
  mergeOnlinePlayersConfig,
  normalizeTrackedSection,
  type OnlinePlayersConfig,
  type PublicPresencePayload,
  type TrackedActivitySection,
} from '../lib/domain/presence.ts';
import type { UserRole } from '../lib/domain/rbac.ts';

export const ONLINE_PLAYERS_CONFIG_KEY = 'online_players_config';

const CONFIG_CACHE_TTL_MS = 10_000;
const DB_LAST_SEEN_THROTTLE_MS = 60_000;
const SESSION_VERIFY_TTL_MS = 120_000;
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export const presenceTracker = new PresenceTracker(
  INITIAL_ONLINE_PLAYERS_CONFIG.inactivityTimeoutSeconds,
);

let configCache: {
  expiresAt: number;
  config: OnlinePlayersConfig;
} | null = null;

interface CachedSessionMeta {
  userId: number;
  expiresAtMs: number;
  verifiedAtMs: number;
  lastDbTouchAtMs: number;
  campusName: string | null;
  teamIds: number[];
  profileFetchedAtMs: number;
}

const sessionCache = new Map<string, CachedSessionMeta>();
let prunerHandle: ReturnType<typeof setInterval> | null = null;

export async function getOnlinePlayersConfig(forceRefresh = false): Promise<OnlinePlayersConfig> {
  const now = Date.now();
  if (!forceRefresh && configCache && configCache.expiresAt > now) {
    return configCache.config;
  }

  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, ONLINE_PLAYERS_CONFIG_KEY))
      .limit(1);

    const merged = mergeOnlinePlayersConfig(
      (row?.valueJson as Record<string, unknown> | undefined) ?? null,
    );
    configCache = { expiresAt: now + CONFIG_CACHE_TTL_MS, config: merged };
    presenceTracker.setInactivityTimeoutSeconds(merged.inactivityTimeoutSeconds);
    return merged;
  } catch {
    return configCache?.config ?? { ...INITIAL_ONLINE_PLAYERS_CONFIG };
  }
}

export async function updateOnlinePlayersConfig(params: {
  actorId: number;
  actorEmail: string;
  nextConfig: OnlinePlayersConfig;
  ipAddress?: string;
}): Promise<{ config: OnlinePlayersConfig; previousConfig: OnlinePlayersConfig }> {
  const previousConfig = await getOnlinePlayersConfig(true);
  const { actorId, actorEmail, nextConfig, ipAddress } = params;

  await db
    .insert(platformSettings)
    .values({
      key: ONLINE_PLAYERS_CONFIG_KEY,
      valueJson: nextConfig as unknown as Record<string, unknown>,
      updatedById: actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: nextConfig as unknown as Record<string, unknown>,
        updatedById: actorId,
        updatedAt: new Date(),
      },
    });

  configCache = {
    expiresAt: Date.now() + CONFIG_CACHE_TTL_MS,
    config: nextConfig,
  };
  presenceTracker.setInactivityTimeoutSeconds(nextConfig.inactivityTimeoutSeconds);

  await db.insert(auditLogs).values({
    actorId,
    actorEmail,
    action: 'ONLINE_PLAYERS_CONFIG_UPDATED',
    resourceType: 'platform_settings',
    resourceId: ONLINE_PLAYERS_CONFIG_KEY,
    previousStateJson: previousConfig as unknown as Record<string, unknown>,
    newStateJson: nextConfig as unknown as Record<string, unknown>,
    success: true,
    ipAddress: ipAddress ?? '0.0.0.0',
  });

  return { config: nextConfig, previousConfig };
}

export async function getPublicPresenceState(
  viewerRole: string | null | undefined,
): Promise<PublicPresencePayload> {
  const config = await getOnlinePlayersConfig();
  return presenceTracker.buildPublicPayload(viewerRole, config);
}

export interface HeartbeatActor {
  id: number;
  role: string;
  displayName: string;
  username: string;
  campusId: number | null;
  isSuspended: boolean;
  isBanned: boolean;
}

export async function recordAuthenticatedHeartbeat(params: {
  user: HeartbeatActor;
  sessionId: string;
  tabId: string;
  section?: string;
  transport: 'ws' | 'http';
  userAgent?: string;
  ipAddress?: string;
}): Promise<
  | { ok: true; countChanged: boolean; config: OnlinePlayersConfig }
  | { ok: false; status: number; error: string }
> {
  const { user, sessionId, tabId, section, transport } = params;
  if (user.isBanned || user.isSuspended) {
    return { ok: false, status: 403, error: 'Account is suspended or banned.' };
  }
  if (!isValidPresenceSessionId(sessionId)) {
    return { ok: false, status: 400, error: 'Invalid session identifier.' };
  }
  if (!isValidPresenceTabId(tabId)) {
    return { ok: false, status: 400, error: 'Invalid tab identifier.' };
  }

  const now = Date.now();
  const config = await getOnlinePlayersConfig();
  let cached = sessionCache.get(sessionId);

  if (cached && cached.userId !== user.id) {
    return { ok: false, status: 403, error: 'Session identifier belongs to another user.' };
  }

  // Re-verify session row against PostgreSQL periodically or when unseen
  if (!cached || now - cached.verifiedAtMs > SESSION_VERIFY_TTL_MS) {
    const [existingRow] = await db
      .select()
      .from(userSessions)
      .where(eq(userSessions.sessionId, sessionId))
      .limit(1);

    let expiresAtMs: number;
    let isBrandNewSession = false;

    if (existingRow) {
      if (existingRow.userId !== user.id) {
        return { ok: false, status: 403, error: 'Session identifier belongs to another user.' };
      }
      if (existingRow.revoked || existingRow.expiresAt.getTime() <= now) {
        sessionCache.delete(sessionId);
        presenceTracker.removeSession(sessionId);
        return { ok: false, status: 401, error: 'Session has been revoked or expired.' };
      }
      expiresAtMs = existingRow.expiresAt.getTime();
    } else {
      isBrandNewSession = true;
      const expiresAt = new Date(now + SESSION_LIFETIME_MS);
      expiresAtMs = expiresAt.getTime();
      const safeUa = (params.userAgent || 'Browser Session').slice(0, 200);
      const safeIp = (params.ipAddress || '0.0.0.0').slice(0, 64);
      await db
        .insert(userSessions)
        .values({
          userId: user.id,
          sessionId,
          userAgent: safeUa,
          ipAddress: safeIp,
          mfaVerified: false,
          revoked: false,
          lastSeenAt: new Date(now),
          expiresAt,
        })
        .onConflictDoNothing();

      // Record login history if no recent entry within 10 minutes
      const tenMinsAgo = new Date(now - 10 * 60_000);
      const recentLogin = await db
        .select({ id: loginHistory.id })
        .from(loginHistory)
        .where(and(eq(loginHistory.userId, user.id), gte(loginHistory.createdAt, tenMinsAgo)))
        .limit(1);
      if (recentLogin.length === 0) {
        await db
          .insert(loginHistory)
          .values({
            userId: user.id,
            ipAddress: safeIp,
            userAgent: safeUa,
            status: 'success',
          })
          .catch(() => {});
      }
    }

    let campusName = cached?.campusName ?? null;
    let teamIds = cached?.teamIds ?? [];
    if (!cached || now - cached.profileFetchedAtMs > SESSION_VERIFY_TTL_MS) {
      const [campusRow, memberRows] = await Promise.all([
        user.campusId
          ? db.select({ name: campuses.name }).from(campuses).where(eq(campuses.id, user.campusId)).limit(1)
          : Promise.resolve([]),
        db
          .select({ teamId: teamMembers.teamId })
          .from(teamMembers)
          .where(and(eq(teamMembers.userId, user.id), eq(teamMembers.removalStatus, 'active'))),
      ]);
      campusName = campusRow[0]?.name ?? null;
      teamIds = memberRows.map((m) => m.teamId);
    }

    cached = {
      userId: user.id,
      expiresAtMs,
      verifiedAtMs: now,
      lastDbTouchAtMs: isBrandNewSession ? now : (cached?.lastDbTouchAtMs ?? 0),
      campusName,
      teamIds,
      profileFetchedAtMs: now,
    };
    sessionCache.set(sessionId, cached);
  }

  // Throttle DB lastSeenAt updates to avoid unnecessary writes
  if (now - cached.lastDbTouchAtMs >= DB_LAST_SEEN_THROTTLE_MS) {
    cached.lastDbTouchAtMs = now;
    const today = new Date(now).toISOString().slice(0, 10);
    await Promise.all([
      db
        .update(userSessions)
        .set({ lastSeenAt: new Date(now) })
        .where(and(eq(userSessions.sessionId, sessionId), eq(userSessions.userId, user.id))),
      db
        .update(users)
        .set({ lastActiveDate: today, updatedAt: new Date(now) })
        .where(eq(users.id, user.id)),
    ]).catch(() => {});
  }

  const normalizedSection: TrackedActivitySection | undefined =
    section !== undefined ? normalizeTrackedSection(section) : undefined;

  const reg = presenceTracker.registerOrHeartbeat(
    {
      sessionId,
      tabId,
      userId: user.id,
      role: user.role as UserRole,
      displayName: user.displayName,
      username: user.username,
      campusId: user.campusId,
      campusName: cached.campusName,
      teamIds: cached.teamIds,
      section: normalizedSection,
      expiresAtMs: cached.expiresAtMs,
      transport,
    },
    now,
  );

  if (!reg.ok) {
    return { ok: false, status: 400, error: reg.reason };
  }

  return { ok: true, countChanged: reg.countChanged, config };
}

export function handleTabClosed(params: {
  userId: number;
  sessionId: string;
  tabId: string;
}): boolean {
  const { userId, sessionId, tabId } = params;
  const cached = sessionCache.get(sessionId);
  if (cached && cached.userId !== userId) {
    return false;
  }
  const active = presenceTracker
    .getActiveSessions()
    .find((s) => s.sessionId === sessionId);
  if (active && active.userId !== userId) {
    return false;
  }
  const res = presenceTracker.removeTab(sessionId, tabId);
  return res.removedSession;
}

export async function handleSessionLogout(params: {
  userId: number;
  sessionId: string;
}): Promise<boolean> {
  const { userId, sessionId } = params;
  const cached = sessionCache.get(sessionId);
  if (cached && cached.userId !== userId) {
    return false;
  }

  sessionCache.delete(sessionId);
  const removed = presenceTracker.removeSession(sessionId);

  if (isValidPresenceSessionId(sessionId)) {
    await db
      .update(userSessions)
      .set({ revoked: true, lastSeenAt: new Date() })
      .where(and(eq(userSessions.sessionId, sessionId), eq(userSessions.userId, userId)))
      .catch(() => {});
  }

  return removed;
}

export function handleUserSessionsRevoked(userId: number, specificSessionId?: string): number {
  if (specificSessionId) {
    sessionCache.delete(specificSessionId);
    return presenceTracker.removeSession(specificSessionId) ? 1 : 0;
  }
  for (const [key, meta] of sessionCache.entries()) {
    if (meta.userId === userId) {
      sessionCache.delete(key);
    }
  }
  return presenceTracker.removeAllUserSessions(userId);
}

export function startPresencePruner(onChanged: () => void): void {
  if (prunerHandle) return;
  prunerHandle = setInterval(() => {
    const prevUnique = presenceTracker.getUniqueOnlineCount();
    const removed = presenceTracker.pruneExpired();
    if (removed > 0) {
      const nextUnique = presenceTracker.getUniqueOnlineCount();
      if (prevUnique !== nextUnique || removed > 0) {
        onChanged();
      }
    }
  }, 10_000);
  if (typeof prunerHandle.unref === 'function') {
    prunerHandle.unref();
  }
}

export async function getAdminPresenceAnalytics(canToggleVisibility: boolean) {
  const now = Date.now();
  const config = await getOnlinePlayersConfig();
  const live = presenceTracker.buildAdminLiveSnapshot(now);
  const onlineUserIdSet = new Set(live.onlineUsers.map((u) => u.userId));

  const cutoff24h = new Date(now - 24 * 60 * 60 * 1000);
  const cutoff7d = new Date(now - 7 * 24 * 60 * 60 * 1000);
  const cutoff30d = new Date(now - 30 * 24 * 60 * 60 * 1000);
  const todayStr = new Date(now).toISOString().slice(0, 10);
  const sevenDaysStr = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const thirtyDaysStr = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [allUsers, allCampuses, allTeams, allTeamMembers, recentSessions] = await Promise.all([
    db
      .select({
        id: users.id,
        displayName: users.displayName,
        username: users.username,
        role: users.role,
        campusId: users.campusId,
        lastActiveDate: users.lastActiveDate,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .orderBy(desc(users.updatedAt)),
    db.select({ id: campuses.id, name: campuses.name, code: campuses.code }).from(campuses),
    db
      .select({ id: teams.id, name: teams.name, campusId: teams.campusId, isActive: teams.isActive })
      .from(teams)
      .where(eq(teams.isActive, true)),
    db
      .select({ teamId: teamMembers.teamId, userId: teamMembers.userId })
      .from(teamMembers)
      .where(eq(teamMembers.removalStatus, 'active')),
    db
      .select({
        userId: userSessions.userId,
        lastSeenAt: sql<Date>`max(${userSessions.lastSeenAt})`,
      })
      .from(userSessions)
      .where(gte(userSessions.lastSeenAt, cutoff30d))
      .groupBy(userSessions.userId),
  ]);

  const campusNameById = new Map(allCampuses.map((c) => [c.id, c.name]));
  const latestSessionByUserId = new Map<number, number>();
  for (const row of recentSessions) {
    if (row.lastSeenAt) {
      const ts = new Date(row.lastSeenAt).getTime();
      if (!Number.isNaN(ts)) {
        latestSessionByUserId.set(row.userId, ts);
      }
    }
  }

  const active24hUsers = new Set<number>(onlineUserIdSet);
  const dailyActiveUsersSet = new Set<number>(onlineUserIdSet);
  const weeklyActiveUsersSet = new Set<number>(onlineUserIdSet);
  const monthlyActiveUsersSet = new Set<number>(onlineUserIdSet);

  const campusStatsMap = new Map<
    string,
    { campusId: number | null; campusName: string; onlineUsers: number; totalUsers: number; activeLast24h: number }
  >();
  for (const c of allCampuses) {
    campusStatsMap.set(String(c.id), {
      campusId: c.id,
      campusName: c.name,
      onlineUsers: 0,
      totalUsers: 0,
      activeLast24h: 0,
    });
  }
  campusStatsMap.set('independent', {
    campusId: null,
    campusName: 'Independent / Unaffiliated',
    onlineUsers: 0,
    totalUsers: 0,
    activeLast24h: 0,
  });

  const offlineUsers: Array<{
    userId: number;
    displayName: string;
    username: string;
    role: string;
    campusName: string | null;
    lastActivityAt: string | null;
  }> = [];

  for (const u of allUsers) {
    const isOnline = onlineUserIdSet.has(u.id);
    const lastSessionTs = latestSessionByUserId.get(u.id) ?? 0;
    const updatedTs = u.updatedAt ? new Date(u.updatedAt).getTime() : 0;
    const effectiveLastTs = Math.max(lastSessionTs, updatedTs);
    const lastActiveDate = u.lastActiveDate || '';

    const is24h = isOnline || lastSessionTs >= cutoff24h.getTime();
    const isDaily = isOnline || is24h || lastActiveDate === todayStr;
    const isWeekly =
      isOnline || lastSessionTs >= cutoff7d.getTime() || (lastActiveDate !== '' && lastActiveDate >= sevenDaysStr);
    const isMonthly =
      isOnline || lastSessionTs >= cutoff30d.getTime() || (lastActiveDate !== '' && lastActiveDate >= thirtyDaysStr);

    if (is24h) active24hUsers.add(u.id);
    if (isDaily) dailyActiveUsersSet.add(u.id);
    if (isWeekly) weeklyActiveUsersSet.add(u.id);
    if (isMonthly) monthlyActiveUsersSet.add(u.id);

    const cKey = u.campusId && campusStatsMap.has(String(u.campusId)) ? String(u.campusId) : 'independent';
    const cStat = campusStatsMap.get(cKey)!;
    cStat.totalUsers += 1;
    if (isOnline) cStat.onlineUsers += 1;
    if (is24h) cStat.activeLast24h += 1;

    if (!isOnline && offlineUsers.length < 100) {
      offlineUsers.push({
        userId: u.id,
        displayName: u.displayName,
        username: u.username,
        role: u.role,
        campusName: u.campusId ? campusNameById.get(u.campusId) ?? null : null,
        lastActivityAt: effectiveLastTs > 0 ? new Date(effectiveLastTs).toISOString() : null,
      });
    }
  }

  const teamMembersByTeam = new Map<number, number[]>();
  for (const tm of allTeamMembers) {
    const arr = teamMembersByTeam.get(tm.teamId) || [];
    arr.push(tm.userId);
    teamMembersByTeam.set(tm.teamId, arr);
  }

  const teamBreakdown = allTeams
    .map((t) => {
      const members = teamMembersByTeam.get(t.id) || [];
      const onlineMembers = members.filter((uid) => onlineUserIdSet.has(uid)).length;
      return {
        teamId: t.id,
        teamName: t.name,
        campusName: t.campusId ? campusNameById.get(t.campusId) ?? null : null,
        onlineUsers: onlineMembers,
        memberCount: members.length,
      };
    })
    .filter((t) => t.memberCount > 0 || t.onlineUsers > 0)
    .sort((a, b) => b.onlineUsers - a.onlineUsers || b.memberCount - a.memberCount);

  const campusBreakdown = Array.from(campusStatsMap.values())
    .filter((c) => c.totalUsers > 0 || c.onlineUsers > 0)
    .sort((a, b) => b.onlineUsers - a.onlineUsers || b.activeLast24h - a.activeLast24h || b.totalUsers - a.totalUsers);

  const totalUsers = allUsers.length;
  const offlineUsersCount = Math.max(0, totalUsers - live.uniqueOnlinePlayers);

  return {
    config,
    canToggleVisibility,
    overview: {
      uniqueOnlinePlayers: live.uniqueOnlinePlayers,
      studentsOnline: live.studentsOnline,
      adminsOnline: live.adminsOnline,
      activeSessions: live.activeSessions,
      totalUsers,
      offlineUsersCount,
    },
    sectionActivity: live.sectionActivity,
    retention: {
      activeLast24Hours: active24hUsers.size,
      dailyActiveUsers: dailyActiveUsersSet.size,
      weeklyActiveUsers: weeklyActiveUsersSet.size,
      monthlyActiveUsers: monthlyActiveUsersSet.size,
    },
    campusBreakdown,
    teamBreakdown,
    onlineUsers: live.onlineUsers,
    offlineUsers,
    generatedAt: new Date(now).toISOString(),
  };
}
