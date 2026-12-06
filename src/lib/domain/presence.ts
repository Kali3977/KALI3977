import type { NavSection } from '../../types/kali';
import type { UserRole } from './rbac';

export type TrackedActivitySection = NavSection | 'terminal';

export interface OnlinePlayersConfig {
  showOnlineCounter: boolean;
  inactivityTimeoutSeconds: number;
  heartbeatIntervalSeconds: number;
}

export const INITIAL_ONLINE_PLAYERS_CONFIG: Readonly<OnlinePlayersConfig> = {
  showOnlineCounter: true,
  inactivityTimeoutSeconds: 90,
  heartbeatIntervalSeconds: 25,
};

export const MIN_INACTIVITY_TIMEOUT_SECONDS = 30;
export const MAX_INACTIVITY_TIMEOUT_SECONDS = 600;
export const MIN_HEARTBEAT_INTERVAL_SECONDS = 10;
export const MAX_HEARTBEAT_INTERVAL_SECONDS = 120;
export const DISCONNECT_GRACE_MS = 4_000;

export const TRACKED_SECTION_LABELS: Record<TrackedActivitySection, string> = {
  home: 'Home Dashboard',
  academy: 'Academy',
  'learn-kali': 'Learn KALI',
  terminal: 'Terminal',
  labs: 'Cyber Labs',
  ctf: 'CTF Arena',
  games: 'Games Arena',
  arena: 'Competitions & Arena',
  tournaments: 'Tournaments',
  books: 'Books Library',
  hardware: 'Hardware Lab',
  mentor: 'AI Cyber Mentor',
  community: 'Community Hub',
  career: 'Career Hub',
  analytics: '3D Progress Analytics',
  profile: 'My Profile',
  notifications: 'Notifications',
  settings: 'Settings',
  legal: 'Legal & IP',
  admin: 'Admin Panel',
};

const VALID_TRACKED_SECTIONS = new Set<string>(Object.keys(TRACKED_SECTION_LABELS));

export function normalizeTrackedSection(
  value: unknown,
  fallback: TrackedActivitySection = 'home',
): TrackedActivitySection {
  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    if (VALID_TRACKED_SECTIONS.has(trimmed)) {
      return trimmed as TrackedActivitySection;
    }
  }
  return fallback;
}

export function getTrackedSectionLabel(section: TrackedActivitySection): string {
  return TRACKED_SECTION_LABELS[section] ?? 'Home Dashboard';
}

export function isAdminRoleForPresence(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'event_admin' || role === 'moderator';
}

export function isValidPresenceSessionId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{12,128}$/.test(value);
}

export function isValidPresenceTabId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{6,128}$/.test(value);
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function mergeOnlinePlayersConfig(
  raw: Record<string, unknown> | null | undefined,
): OnlinePlayersConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...INITIAL_ONLINE_PLAYERS_CONFIG };
  }
  const timeoutRaw = Number(raw.inactivityTimeoutSeconds);
  const intervalRaw = Number(raw.heartbeatIntervalSeconds);

  const inactivityTimeoutSeconds = Number.isFinite(timeoutRaw)
    ? clampNumber(timeoutRaw, MIN_INACTIVITY_TIMEOUT_SECONDS, MAX_INACTIVITY_TIMEOUT_SECONDS)
    : INITIAL_ONLINE_PLAYERS_CONFIG.inactivityTimeoutSeconds;

  const maxHeartbeat = Math.min(
    MAX_HEARTBEAT_INTERVAL_SECONDS,
    Math.max(MIN_HEARTBEAT_INTERVAL_SECONDS, Math.floor(inactivityTimeoutSeconds / 2)),
  );
  const heartbeatIntervalSeconds = Number.isFinite(intervalRaw)
    ? clampNumber(intervalRaw, MIN_HEARTBEAT_INTERVAL_SECONDS, maxHeartbeat)
    : Math.min(INITIAL_ONLINE_PLAYERS_CONFIG.heartbeatIntervalSeconds, maxHeartbeat);

  return {
    showOnlineCounter:
      typeof raw.showOnlineCounter === 'boolean'
        ? raw.showOnlineCounter
        : INITIAL_ONLINE_PLAYERS_CONFIG.showOnlineCounter,
    inactivityTimeoutSeconds,
    heartbeatIntervalSeconds,
  };
}

export function validateOnlinePlayersConfigInput(
  rawInput: unknown,
  currentConfig: OnlinePlayersConfig = INITIAL_ONLINE_PLAYERS_CONFIG,
): { ok: true; config: OnlinePlayersConfig } | { ok: false; errors: string[] } {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return { ok: false, errors: ['Online players configuration payload must be a JSON object.'] };
  }
  const raw = rawInput as Record<string, unknown>;
  const errors: string[] = [];

  if (raw.showOnlineCounter !== undefined && typeof raw.showOnlineCounter !== 'boolean') {
    errors.push('Show Online Players Counter toggle must be a boolean.');
  }

  let nextTimeout = currentConfig.inactivityTimeoutSeconds;
  if (raw.inactivityTimeoutSeconds !== undefined) {
    const val = Number(raw.inactivityTimeoutSeconds);
    if (
      !Number.isFinite(val) ||
      val < MIN_INACTIVITY_TIMEOUT_SECONDS ||
      val > MAX_INACTIVITY_TIMEOUT_SECONDS
    ) {
      errors.push(
        `Inactivity timeout must be between ${MIN_INACTIVITY_TIMEOUT_SECONDS} and ${MAX_INACTIVITY_TIMEOUT_SECONDS} seconds.`,
      );
    } else {
      nextTimeout = Math.round(val);
    }
  }

  let nextInterval = currentConfig.heartbeatIntervalSeconds;
  if (raw.heartbeatIntervalSeconds !== undefined) {
    const val = Number(raw.heartbeatIntervalSeconds);
    if (
      !Number.isFinite(val) ||
      val < MIN_HEARTBEAT_INTERVAL_SECONDS ||
      val > MAX_HEARTBEAT_INTERVAL_SECONDS
    ) {
      errors.push(
        `Heartbeat interval must be between ${MIN_HEARTBEAT_INTERVAL_SECONDS} and ${MAX_HEARTBEAT_INTERVAL_SECONDS} seconds.`,
      );
    } else {
      nextInterval = Math.round(val);
    }
  }

  if (errors.length === 0 && nextInterval >= nextTimeout) {
    errors.push('Heartbeat interval must be strictly shorter than the inactivity timeout.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    config: {
      showOnlineCounter:
        raw.showOnlineCounter !== undefined
          ? (raw.showOnlineCounter as boolean)
          : currentConfig.showOnlineCounter,
      inactivityTimeoutSeconds: nextTimeout,
      heartbeatIntervalSeconds: nextInterval,
    },
  };
}

export interface PresenceSessionInput {
  sessionId: string;
  tabId: string;
  userId: number;
  role: UserRole;
  displayName: string;
  username: string;
  campusId: number | null;
  campusName: string | null;
  teamIds: number[];
  section?: TrackedActivitySection;
  expiresAtMs: number;
  transport: 'ws' | 'http';
}

export interface PresenceSessionState {
  sessionId: string;
  userId: number;
  role: UserRole;
  displayName: string;
  username: string;
  campusId: number | null;
  campusName: string | null;
  teamIds: number[];
  currentSection: TrackedActivitySection;
  tabs: Set<string>;
  startedAt: number;
  lastHeartbeatAt: number;
  lastTabClosedAt: number | null;
  expiresAtMs: number;
  transport: 'ws' | 'http';
}

export interface PublicPresencePayload {
  showOnlineCounter: boolean;
  onlinePlayersCount: number | null;
  viewerCanSeeCounter: boolean;
  heartbeatIntervalSeconds: number;
}

export interface SectionActivitySummary {
  academy: number;
  labs: number;
  'learn-kali': number;
  terminal: number;
  ctf: number;
  competitions: number;
  other: number;
  allSections: Record<TrackedActivitySection, number>;
}

export interface AdminOnlineUserSummary {
  userId: number;
  displayName: string;
  username: string;
  role: UserRole;
  currentSection: TrackedActivitySection;
  sectionLabel: string;
  activeSessionCount: number;
  campusId: number | null;
  campusName: string | null;
  teamIds: number[];
  lastActivityAt: string;
}

export interface AdminLivePresenceSnapshot {
  uniqueOnlinePlayers: number;
  studentsOnline: number;
  adminsOnline: number;
  activeSessions: number;
  sectionActivity: SectionActivitySummary;
  onlineUsers: AdminOnlineUserSummary[];
}

export class PresenceTracker {
  private sessions = new Map<string, PresenceSessionState>();
  private inactivityTimeoutMs: number;
  private disconnectGraceMs: number;

  constructor(
    inactivityTimeoutSeconds = INITIAL_ONLINE_PLAYERS_CONFIG.inactivityTimeoutSeconds,
    disconnectGraceMs = DISCONNECT_GRACE_MS,
  ) {
    this.inactivityTimeoutMs = inactivityTimeoutSeconds * 1000;
    this.disconnectGraceMs = disconnectGraceMs;
  }

  public setInactivityTimeoutSeconds(seconds: number): void {
    const clamped = clampNumber(
      seconds,
      MIN_INACTIVITY_TIMEOUT_SECONDS,
      MAX_INACTIVITY_TIMEOUT_SECONDS,
    );
    this.inactivityTimeoutMs = clamped * 1000;
  }

  public registerOrHeartbeat(
    input: PresenceSessionInput,
    now = Date.now(),
  ): { ok: true; countChanged: boolean } | { ok: false; reason: string } {
    this.pruneExpired(now);

    if (!isValidPresenceSessionId(input.sessionId)) {
      return { ok: false, reason: 'Invalid session identifier.' };
    }
    if (!isValidPresenceTabId(input.tabId)) {
      return { ok: false, reason: 'Invalid tab identifier.' };
    }
    if (input.expiresAtMs <= now) {
      return { ok: false, reason: 'Session has already expired.' };
    }

    const existing = this.sessions.get(input.sessionId);
    if (existing && existing.userId !== input.userId) {
      return { ok: false, reason: 'Session identifier is bound to another account.' };
    }

    const prevCount = this.getUniqueOnlineCount(now);
    const section = normalizeTrackedSection(input.section, existing?.currentSection ?? 'home');

    if (existing) {
      existing.role = input.role;
      existing.displayName = input.displayName;
      existing.username = input.username;
      existing.campusId = input.campusId;
      existing.campusName = input.campusName;
      existing.teamIds = input.teamIds;
      existing.currentSection = section;
      existing.tabs.add(input.tabId);
      existing.lastHeartbeatAt = now;
      existing.lastTabClosedAt = null;
      existing.expiresAtMs = input.expiresAtMs;
      existing.transport = input.transport;
    } else {
      this.sessions.set(input.sessionId, {
        sessionId: input.sessionId,
        userId: input.userId,
        role: input.role,
        displayName: input.displayName,
        username: input.username,
        campusId: input.campusId,
        campusName: input.campusName,
        teamIds: input.teamIds,
        currentSection: section,
        tabs: new Set([input.tabId]),
        startedAt: now,
        lastHeartbeatAt: now,
        lastTabClosedAt: null,
        expiresAtMs: input.expiresAtMs,
        transport: input.transport,
      });
    }

    const nextCount = this.getUniqueOnlineCount(now);
    return { ok: true, countChanged: prevCount !== nextCount };
  }

  public removeTab(sessionId: string, tabId: string, now = Date.now()): { removedSession: boolean } {
    const existing = this.sessions.get(sessionId);
    if (!existing) return { removedSession: false };

    existing.tabs.delete(tabId);
    if (existing.tabs.size === 0) {
      if (this.disconnectGraceMs <= 0) {
        this.sessions.delete(sessionId);
        return { removedSession: true };
      }
      existing.lastTabClosedAt = now;
    }
    return { removedSession: false };
  }

  public removeSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  public removeAllUserSessions(userId: number): number {
    let removed = 0;
    for (const [key, sess] of this.sessions.entries()) {
      if (sess.userId === userId) {
        this.sessions.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  public pruneExpired(now = Date.now()): number {
    let removed = 0;
    for (const [key, sess] of this.sessions.entries()) {
      const sessionExpired = sess.expiresAtMs <= now;
      const heartbeatTimedOut = now - sess.lastHeartbeatAt > this.inactivityTimeoutMs;
      const allTabsClosedExpired =
        sess.tabs.size === 0 &&
        sess.lastTabClosedAt !== null &&
        now - sess.lastTabClosedAt >= this.disconnectGraceMs;

      if (sessionExpired || heartbeatTimedOut || allTabsClosedExpired) {
        this.sessions.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  public getActiveSessions(now = Date.now()): PresenceSessionState[] {
    this.pruneExpired(now);
    return Array.from(this.sessions.values());
  }

  public getActiveSessionCount(now = Date.now()): number {
    this.pruneExpired(now);
    return this.sessions.size;
  }

  public getOnlineUserIds(now = Date.now()): number[] {
    this.pruneExpired(now);
    const ids = new Set<number>();
    for (const sess of this.sessions.values()) {
      ids.add(sess.userId);
    }
    return Array.from(ids);
  }

  public getUniqueOnlineCount(now = Date.now()): number {
    return this.getOnlineUserIds(now).length;
  }

  public buildPublicPayload(
    viewerRole: string | null | undefined,
    config: OnlinePlayersConfig,
    now = Date.now(),
  ): PublicPresencePayload {
    const isAdmin = isAdminRoleForPresence(viewerRole);
    const viewerCanSeeCounter = config.showOnlineCounter || isAdmin;
    const count = viewerCanSeeCounter ? this.getUniqueOnlineCount(now) : null;
    return {
      showOnlineCounter: config.showOnlineCounter,
      onlinePlayersCount: count,
      viewerCanSeeCounter,
      heartbeatIntervalSeconds: config.heartbeatIntervalSeconds,
    };
  }

  public buildAdminLiveSnapshot(now = Date.now()): AdminLivePresenceSnapshot {
    this.pruneExpired(now);

    const byUser = new Map<
      number,
      {
        userId: number;
        displayName: string;
        username: string;
        role: UserRole;
        currentSection: TrackedActivitySection;
        activeSessionCount: number;
        campusId: number | null;
        campusName: string | null;
        teamIds: number[];
        lastHeartbeatAt: number;
      }
    >();

    for (const sess of this.sessions.values()) {
      const existing = byUser.get(sess.userId);
      if (!existing) {
        byUser.set(sess.userId, {
          userId: sess.userId,
          displayName: sess.displayName,
          username: sess.username,
          role: sess.role,
          currentSection: sess.currentSection,
          activeSessionCount: 1,
          campusId: sess.campusId,
          campusName: sess.campusName,
          teamIds: sess.teamIds,
          lastHeartbeatAt: sess.lastHeartbeatAt,
        });
      } else {
        existing.activeSessionCount += 1;
        if (sess.lastHeartbeatAt >= existing.lastHeartbeatAt) {
          existing.lastHeartbeatAt = sess.lastHeartbeatAt;
          existing.currentSection = sess.currentSection;
          existing.role = sess.role;
          existing.displayName = sess.displayName;
          existing.campusId = sess.campusId;
          existing.campusName = sess.campusName;
          existing.teamIds = sess.teamIds;
        }
      }
    }

    const allSections = {} as Record<TrackedActivitySection, number>;
    for (const key of Object.keys(TRACKED_SECTION_LABELS) as TrackedActivitySection[]) {
      allSections[key] = 0;
    }

    let studentsOnline = 0;
    let adminsOnline = 0;
    const onlineUsers: AdminOnlineUserSummary[] = [];

    for (const userEntry of byUser.values()) {
      if (isAdminRoleForPresence(userEntry.role)) {
        adminsOnline += 1;
      } else {
        studentsOnline += 1;
      }
      allSections[userEntry.currentSection] = (allSections[userEntry.currentSection] || 0) + 1;
      onlineUsers.push({
        userId: userEntry.userId,
        displayName: userEntry.displayName,
        username: userEntry.username,
        role: userEntry.role,
        currentSection: userEntry.currentSection,
        sectionLabel: getTrackedSectionLabel(userEntry.currentSection),
        activeSessionCount: userEntry.activeSessionCount,
        campusId: userEntry.campusId,
        campusName: userEntry.campusName,
        teamIds: userEntry.teamIds,
        lastActivityAt: new Date(userEntry.lastHeartbeatAt).toISOString(),
      });
    }

    onlineUsers.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));

    const competitions =
      (allSections.arena || 0) + (allSections.tournaments || 0) + (allSections.games || 0);
    const other =
      (allSections.home || 0) +
      (allSections.books || 0) +
      (allSections.mentor || 0) +
      (allSections.community || 0) +
      (allSections.career || 0) +
      (allSections.profile || 0) +
      (allSections.notifications || 0) +
      (allSections.settings || 0) +
      (allSections.legal || 0) +
      (allSections.admin || 0);

    return {
      uniqueOnlinePlayers: onlineUsers.length,
      studentsOnline,
      adminsOnline,
      activeSessions: this.sessions.size,
      sectionActivity: {
        academy: allSections.academy || 0,
        labs: allSections.labs || 0,
        'learn-kali': allSections['learn-kali'] || 0,
        terminal: allSections.terminal || 0,
        ctf: allSections.ctf || 0,
        competitions,
        other,
        allSections,
      },
      onlineUsers,
    };
  }
}
