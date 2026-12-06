import crypto from 'node:crypto';
import express, { Router, type NextFunction, type Response } from 'express';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, platformSettings } from '../db/schema.ts';
import {
  checkPrivilegedMfaEnforcement,
  optionalAuth,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { isSafeOutboundUrl } from '../lib/domain/security-hardening.ts';
import {
  DEFAULT_TERMINAL_ADMIN_POLICY,
  TERMINAL_LIMITS,
  TERMINAL_POLICY_SETTING_KEY,
  canAccessTerminalSession,
  classifyCommandTimeoutCategory,
  formatRunnerDiagnosticMessage,
  isTerminalSessionExpired,
  resolveTerminalRunnerConfig,
  sanitizeTerminalAdminPolicy,
  validateTerminalCommandInput,
  validateWorkspaceFilePath,
  type TerminalAdminPolicy,
  type TerminalRunnerHealthReason,
  type TerminalRunnerHealthStatus,
} from '../lib/domain/terminal-session.ts';

import { syncSectionFromLegacyToggle } from '../middleware/section-guard.ts';
import { broadcastPublicEvent } from './realtime.ts';

export const TERMINAL_DISABLED_MESSAGE =
  'Kali Terminal is temporarily unavailable. Disabled by platform administration.';

export interface ManagedTerminalSession {
  sessionId: string;
  remoteSessionId: string;
  ownerUserId: number;
  ownerUsername: string;
  ownerEmail: string | null;
  ownerRole?: string;
  prompt: string;
  cwd: string;
  createdAtMs: number;
  lastActivityAtMs: number;
  commandCount: number;
  attachedTabsCount: number;
  status: 'active' | 'terminated';
}

interface IssuedWsTicket {
  sessionId: string;
  userId: number;
  username: string;
  role: string;
  expiresAtMs: number;
}

export interface TerminalAuditEntry {
  actorId: number | null;
  actorEmail: string | null;
  action: string;
  resourceId: string;
  newState?: Record<string, unknown> | null;
  ipAddress?: string;
}

export interface TerminalManagerOptions {
  envProvider?: () => Record<string, string | undefined>;
  isUrlAllowed?: (url: string) => boolean;
  healthCacheTtlMs?: number;
  healthTimeoutMs?: number;
  wsTicketTtlMs?: number;
  auditLog?: (entry: TerminalAuditEntry) => Promise<void>;
  getPolicy?: (forceRefresh?: boolean) => Promise<TerminalAdminPolicy>;
}

const DEFAULT_HEALTH_CACHE_TTL_MS = 10_000;
const DEFAULT_HEALTH_TIMEOUT_MS = 8_000;
const DEFAULT_WS_TICKET_TTL_MS = 30_000;

let cachedPolicy: TerminalAdminPolicy = { ...DEFAULT_TERMINAL_ADMIN_POLICY };
let policyLoadedAtMs = 0;

export async function getTerminalAdminPolicy(forceRefresh = false): Promise<TerminalAdminPolicy> {
  const now = Date.now();
  if (!forceRefresh && policyLoadedAtMs > 0 && now - policyLoadedAtMs < 15_000) {
    return cachedPolicy;
  }
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, TERMINAL_POLICY_SETTING_KEY))
      .limit(1);
    if (row?.valueJson) {
      cachedPolicy = sanitizeTerminalAdminPolicy(row.valueJson);
    } else {
      cachedPolicy = { ...DEFAULT_TERMINAL_ADMIN_POLICY };
    }
    policyLoadedAtMs = now;
  } catch {
    // Fallback safely to in-memory/default policy
  }
  return cachedPolicy;
}

export async function saveTerminalAdminPolicy(
  policy: TerminalAdminPolicy,
  actorId: number | null,
): Promise<TerminalAdminPolicy> {
  const sanitized = sanitizeTerminalAdminPolicy(policy);
  await db
    .insert(platformSettings)
    .values({
      key: TERMINAL_POLICY_SETTING_KEY,
      valueJson: sanitized as unknown as Record<string, unknown>,
      updatedById: actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: sanitized as unknown as Record<string, unknown>,
        updatedById: actorId,
        updatedAt: new Date(),
      },
    });
  cachedPolicy = sanitized;
  policyLoadedAtMs = Date.now();
  return sanitized;
}

export async function syncTerminalPolicyEnabled(params: {
  enabled: boolean;
  actorId: number | null;
}): Promise<TerminalAdminPolicy> {
  const current = await getTerminalAdminPolicy(true);
  return saveTerminalAdminPolicy(
    {
      ...current,
      enabled: params.enabled,
    },
    params.actorId,
  );
}

export async function logTerminalAudit(params: TerminalAuditEntry): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action,
      resourceType: 'integrated_terminal',
      resourceId: params.resourceId,
      newStateJson: params.newState ?? null,
      ipAddress: (params.ipAddress || '').slice(0, 64),
    });
  } catch {
    // Non-blocking audit write safeguard
  }
}

function healthReasonToErrorCode(reason: TerminalRunnerHealthReason): string {
  switch (reason) {
    case 'missing_config':
      return 'RUNNER_NOT_CONNECTED';
    case 'invalid_url':
      return 'RUNNER_INVALID_URL';
    case 'auth_failed':
      return 'RUNNER_AUTH_FAILED';
    case 'timeout':
      return 'RUNNER_TIMEOUT';
    case 'unhealthy':
      return 'RUNNER_UNHEALTHY';
    case 'unreachable':
    default:
      return 'RUNNER_UNREACHABLE';
  }
}

export class TerminalRuntimeManager {
  readonly activeSessions = new Map<string, ManagedTerminalSession>();
  private readonly wsTickets = new Map<string, IssuedWsTicket>();
  private readonly userCommandTimestamps = new Map<number, number[]>();
  private readonly sessionEndedListeners = new Set<
    (sessionId: string, reason: string, closeCode?: number) => void
  >();

  private readonly envProvider: () => Record<string, string | undefined>;
  private readonly isUrlAllowed: (url: string) => boolean;
  private readonly healthCacheTtlMs: number;
  private readonly healthTimeoutMs: number;
  private readonly wsTicketTtlMs: number;
  private readonly auditLogger: (entry: TerminalAuditEntry) => Promise<void>;
  private readonly policyLoader: (forceRefresh?: boolean) => Promise<TerminalAdminPolicy>;

  private cachedHealth: { status: TerminalRunnerHealthStatus; expiresAtMs: number; fingerprint: string } | null =
    null;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  readonly observabilityMetrics = {
    totalSessionsCreated: 0,
    sessionCreationFailures: 0,
    commandExecutions: 0,
    commandFailures: 0,
    sessionsCleanedUp: 0,
    lastRunnerHealthCheckAt: null as string | null,
    lastRunnerHealthOk: false,
    lastRunnerHealthLatencyMs: null as number | null,
    lastRunnerHealthReason: 'missing_config' as TerminalRunnerHealthReason,
  };

  constructor(options: TerminalManagerOptions = {}) {
    this.envProvider = options.envProvider ?? (() => process.env);
    this.isUrlAllowed = options.isUrlAllowed ?? ((url: string) => isSafeOutboundUrl(url));
    this.healthCacheTtlMs = options.healthCacheTtlMs ?? DEFAULT_HEALTH_CACHE_TTL_MS;
    this.healthTimeoutMs = options.healthTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
    this.wsTicketTtlMs = options.wsTicketTtlMs ?? DEFAULT_WS_TICKET_TTL_MS;
    this.auditLogger = options.auditLog ?? logTerminalAudit;
    this.policyLoader = options.getPolicy ?? getTerminalAdminPolicy;
  }

  startCleanupLoop(): void {
    if (this.cleanupTimer) return;
    this.cleanupTimer = setInterval(() => {
      void this.sweepExpiredSessions();
    }, 60_000);
    this.cleanupTimer.unref();
  }

  stopCleanupLoop(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  onSessionEnded(
    listener: (sessionId: string, reason: string, closeCode?: number) => void,
  ): () => void {
    this.sessionEndedListeners.add(listener);
    return () => {
      this.sessionEndedListeners.delete(listener);
    };
  }

  private notifySessionEnded(sessionId: string, reason: string, closeCode?: number): void {
    for (const listener of this.sessionEndedListeners) {
      try {
        listener(sessionId, reason, closeCode);
      } catch {
        // Ignore listener errors
      }
    }
  }

  /**
   * Immediately terminates all active non-owner terminal sessions and invalidates pending
   * WebSocket tickets when Kali Terminal is disabled by platform administration.
   */
  async enforceTerminalDisabled(params: {
    actorId: number | null;
    actorEmail: string | null;
    ipAddress?: string;
    reason?: string;
  }): Promise<{ terminatedCount: number; revokedTicketsCount: number }> {
    const reason = params.reason || TERMINAL_DISABLED_MESSAGE;
    let revokedTicketsCount = 0;
    for (const [hash, ticket] of this.wsTickets.entries()) {
      if (ticket.role !== 'owner') {
        this.wsTickets.delete(hash);
        revokedTicketsCount += 1;
      }
    }

    const toTerminate: ManagedTerminalSession[] = [];
    for (const [id, sess] of this.activeSessions.entries()) {
      if (sess.ownerRole === 'owner') continue;
      sess.status = 'terminated';
      this.activeSessions.delete(id);
      this.observabilityMetrics.sessionsCleanedUp += 1;
      toTerminate.push(sess);
      this.notifySessionEnded(id, reason, 4403);
    }

    await Promise.all(
      toTerminate.map((sess) => this.teardownRemoteSessionBestEffort(sess.remoteSessionId)),
    );

    if (toTerminate.length > 0 || revokedTicketsCount > 0) {
      await this.recordAudit({
        actorId: params.actorId,
        actorEmail: params.actorEmail,
        action: 'terminal.disabled_sessions_terminated',
        resourceId: 'terminal_global',
        newState: {
          terminatedCount: toTerminate.length,
          revokedTicketsCount,
        },
        ipAddress: params.ipAddress,
      });
    }

    return { terminatedCount: toTerminate.length, revokedTicketsCount };
  }

  getRunnerConfig() {
    return resolveTerminalRunnerConfig(this.envProvider());
  }

  getRunnerAuthToken(): string {
    const env = this.envProvider();
    return (env.TERMINAL_RUNNER_AUTH_TOKEN || env.LAB_RUNNER_AUTH_TOKEN || '').trim();
  }

  getRunnerAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const token = this.getRunnerAuthToken();
    return {
      ...extra,
      Authorization: `Bearer ${token}`,
      'X-Terminal-Runner-Token': token,
    };
  }

  isRunnerUrlSafe(url: string | null): boolean {
    if (!url) return false;
    return this.isUrlAllowed(url);
  }

  buildRunnerWsUrl(remoteSessionId: string): string | null {
    const cfg = this.getRunnerConfig();
    if (!cfg.configured || !cfg.runnerUrl || !this.isRunnerUrlSafe(cfg.runnerUrl)) {
      return null;
    }
    const base = cfg.runnerUrl.replace(/\/+$/, '');
    const wsBase = base.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/terminal/sessions/${encodeURIComponent(remoteSessionId)}/ws`;
  }

  invalidateHealthCache(): void {
    this.cachedHealth = null;
  }

  async loadPolicy(forceRefresh = false): Promise<TerminalAdminPolicy> {
    return this.policyLoader(forceRefresh);
  }

  async recordAudit(entry: TerminalAuditEntry): Promise<void> {
    return this.auditLogger(entry);
  }

  /**
   * Perform an authenticated live health probe against `{RUNNER_URL}/health`.
   * Results are cached briefly (default 10s) to prevent request spam while drawer polls,
   * unless `forceRefresh: true` is passed.
   */
  async probeRunnerHealth(opts: { forceRefresh?: boolean } = {}): Promise<TerminalRunnerHealthStatus> {
    const cfg = this.getRunnerConfig();
    const token = this.getRunnerAuthToken();
    const tokenFingerprint = token
      ? crypto.createHash('sha256').update(token, 'utf8').digest('hex').slice(0, 12)
      : '';
    const fingerprint = `${cfg.runnerUrl || ''}|${tokenFingerprint}`;
    const now = Date.now();

    if (
      !opts.forceRefresh &&
      this.cachedHealth &&
      this.cachedHealth.fingerprint === fingerprint &&
      this.cachedHealth.expiresAtMs > now
    ) {
      return this.cachedHealth.status;
    }

    const recordAndCache = (status: TerminalRunnerHealthStatus, ttlMs = this.healthCacheTtlMs) => {
      this.observabilityMetrics.lastRunnerHealthCheckAt = status.checkedAt;
      this.observabilityMetrics.lastRunnerHealthOk = status.ok;
      this.observabilityMetrics.lastRunnerHealthLatencyMs = status.latencyMs;
      this.observabilityMetrics.lastRunnerHealthReason = status.reason;
      this.cachedHealth = {
        status,
        expiresAtMs: Date.now() + ttlMs,
        fingerprint,
      };
      return status;
    };

    const checkedAt = new Date().toISOString();

    if (!cfg.configured || !cfg.runnerUrl) {
      return recordAndCache(
        {
          ok: false,
          reachable: false,
          authenticated: false,
          reason: 'missing_config',
          message: formatRunnerDiagnosticMessage({
            reason: 'missing_config',
            missingEnvVars: cfg.missingEnvVars,
          }),
          latencyMs: null,
          statusCode: null,
          checkedAt,
        },
        3_000,
      );
    }

    if (!this.isRunnerUrlSafe(cfg.runnerUrl)) {
      return recordAndCache(
        {
          ok: false,
          reachable: false,
          authenticated: false,
          reason: 'invalid_url',
          message: formatRunnerDiagnosticMessage({ reason: 'invalid_url' }),
          latencyMs: null,
          statusCode: null,
          checkedAt,
        },
        5_000,
      );
    }

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.healthTimeoutMs);

    try {
      const res = await fetch(`${cfg.runnerUrl.replace(/\/+$/, '')}/health`, {
        method: 'GET',
        headers: this.getRunnerAuthHeaders({ Accept: 'application/json' }),
        signal: controller.signal,
      });
      const latencyMs = Date.now() - start;

      if (res.status === 401 || res.status === 403) {
        return recordAndCache(
          {
            ok: false,
            reachable: true,
            authenticated: false,
            reason: 'auth_failed',
            message: formatRunnerDiagnosticMessage({
              reason: 'auth_failed',
              statusCode: res.status,
            }),
            latencyMs,
            statusCode: res.status,
            checkedAt: new Date().toISOString(),
          },
          5_000,
        );
      }

      if (!res.ok) {
        return recordAndCache(
          {
            ok: false,
            reachable: true,
            authenticated: true,
            reason: 'unhealthy',
            message: formatRunnerDiagnosticMessage({
              reason: 'unhealthy',
              statusCode: res.status,
            }),
            latencyMs,
            statusCode: res.status,
            checkedAt: new Date().toISOString(),
          },
          4_000,
        );
      }

      // Optional JSON check: if runner responds JSON with `{ ok: false }` treat as unhealthy
      const body = (await res.json().catch(() => null)) as {
        ok?: unknown;
        service?: unknown;
        osName?: unknown;
        kaliCompatible?: unknown;
      } | null;
      if (body && typeof body === 'object' && body.ok === false) {
        return recordAndCache(
          {
            ok: false,
            reachable: true,
            authenticated: true,
            reason: 'unhealthy',
            message: formatRunnerDiagnosticMessage({
              reason: 'unhealthy',
              statusCode: res.status,
            }),
            latencyMs,
            statusCode: res.status,
            checkedAt: new Date().toISOString(),
          },
          4_000,
        );
      }

      return recordAndCache({
        ok: true,
        reachable: true,
        authenticated: true,
        reason: 'ok',
        message: formatRunnerDiagnosticMessage({
          reason: 'ok',
          latencyMs,
        }),
        latencyMs,
        statusCode: res.status,
        checkedAt: new Date().toISOString(),
        service: typeof body?.service === 'string' ? body.service.slice(0, 64) : null,
        osName: typeof body?.osName === 'string' ? body.osName.slice(0, 96) : null,
        kaliCompatible: typeof body?.kaliCompatible === 'boolean' ? body.kaliCompatible : null,
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      const reason: TerminalRunnerHealthReason = isAbort ? 'timeout' : 'unreachable';
      return recordAndCache(
        {
          ok: false,
          reachable: false,
          authenticated: false,
          reason,
          message: formatRunnerDiagnosticMessage({ reason }),
          latencyMs: null,
          statusCode: null,
          checkedAt: new Date().toISOString(),
        },
        4_000,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  buildRunnerUnavailablePayload(health: TerminalRunnerHealthStatus) {
    const cfg = this.getRunnerConfig();
    return {
      code: healthReasonToErrorCode(health.reason),
      connected: false,
      executionMode: 'runner_not_connected' as const,
      error: health.message,
      runnerHealth: health,
      missingEnvVars: cfg.missingEnvVars,
      requiredInfrastructure: {
        summary:
          'Deploy the dedicated external isolated Kali Linux runner service (runner/Dockerfile + runner/server.mjs) with non-root user, dropped Linux capabilities, seccomp, CPU/RAM/PID cgroup limits, and restricted egress, then set TERMINAL_RUNNER_URL and TERMINAL_RUNNER_AUTH_TOKEN on the Kali3977 backend.',
        requiredEnvVars: cfg.requiredEnvVars,
        protocol: {
          health: 'GET {RUNNER_URL}/health',
          createSession: 'POST {RUNNER_URL}/terminal/sessions',
          interactiveWs: 'WS {RUNNER_URL}/terminal/sessions/{remoteSessionId}/ws',
          execCommand: 'POST {RUNNER_URL}/terminal/sessions/{remoteSessionId}/exec',
          interruptCommand: 'POST {RUNNER_URL}/terminal/sessions/{remoteSessionId}/interrupt',
          workspaceFiles: 'GET {RUNNER_URL}/terminal/sessions/{remoteSessionId}/files',
          resetWorkspace: 'POST {RUNNER_URL}/terminal/sessions/{remoteSessionId}/reset',
          terminateSession: 'DELETE {RUNNER_URL}/terminal/sessions/{remoteSessionId}',
          authHeader:
            'Authorization: Bearer <TERMINAL_RUNNER_AUTH_TOKEN> (and X-Terminal-Runner-Token: <TERMINAL_RUNNER_AUTH_TOKEN>)',
        },
      },
    };
  }

  checkUserCommandRateLimit(
    userId: number,
    maxPerMin: number,
  ): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();
    const windowMs = 60_000;
    const recent = (this.userCommandTimestamps.get(userId) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxPerMin) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      this.userCommandTimestamps.set(userId, recent);
      return { allowed: false, retryAfterSec };
    }
    recent.push(now);
    this.userCommandTimestamps.set(userId, recent);
    return { allowed: true };
  }

  issueWsTicket(params: {
    sessionId: string;
    userId: number;
    username: string;
    role: string;
  }): string {
    const now = Date.now();
    // Prune expired tickets opportunistically
    for (const [hash, t] of this.wsTickets.entries()) {
      if (t.expiresAtMs <= now) {
        this.wsTickets.delete(hash);
      }
    }
    const rawTicket = crypto.randomBytes(24).toString('base64url');
    const hash = crypto.createHash('sha256').update(rawTicket, 'utf8').digest('hex');
    this.wsTickets.set(hash, {
      sessionId: params.sessionId,
      userId: params.userId,
      username: params.username,
      role: params.role,
      expiresAtMs: now + this.wsTicketTtlMs,
    });
    return rawTicket;
  }

  consumeWsTicket(rawTicket: string, expectedSessionId: string): IssuedWsTicket | null {
    const clean = typeof rawTicket === 'string' ? rawTicket.trim() : '';
    if (clean.length < 16 || clean.length > 256) return null;
    const hash = crypto.createHash('sha256').update(clean, 'utf8').digest('hex');
    const record = this.wsTickets.get(hash);
    if (!record) return null;
    // Always single-use: delete immediately
    this.wsTickets.delete(hash);
    if (record.expiresAtMs <= Date.now()) return null;
    if (record.sessionId !== expectedSessionId) return null;
    return record;
  }

  async sweepExpiredSessions(): Promise<number> {
    const policy = await this.loadPolicy().catch(() => cachedPolicy);
    const now = Date.now();
    const idleTimeoutMs = policy.idleTimeoutMinutes * 60_000;
    const maxSessionDurationMs = policy.maxSessionDurationMinutes * 60_000;
    let removed = 0;

    for (const [id, sess] of this.activeSessions.entries()) {
      if (
        sess.status === 'terminated' ||
        isTerminalSessionExpired({
          createdAtMs: sess.createdAtMs,
          lastActivityAtMs: sess.lastActivityAtMs,
          nowMs: now,
          idleTimeoutMs,
          maxSessionDurationMs,
        })
      ) {
        sess.status = 'terminated';
        this.activeSessions.delete(id);
        this.observabilityMetrics.sessionsCleanedUp += 1;
        removed += 1;
        this.notifySessionEnded(id, 'Session expired due to idle or maximum duration policy.');
        void this.teardownRemoteSessionBestEffort(sess.remoteSessionId);
      }
    }
    return removed;
  }

  listActiveUserSessions(userId: number, policy: TerminalAdminPolicy): ManagedTerminalSession[] {
    const now = Date.now();
    const idleTimeoutMs = policy.idleTimeoutMinutes * 60_000;
    const maxSessionDurationMs = policy.maxSessionDurationMinutes * 60_000;
    const result: ManagedTerminalSession[] = [];
    for (const [id, sess] of this.activeSessions.entries()) {
      if (
        sess.status === 'terminated' ||
        isTerminalSessionExpired({
          createdAtMs: sess.createdAtMs,
          lastActivityAtMs: sess.lastActivityAtMs,
          nowMs: now,
          idleTimeoutMs,
          maxSessionDurationMs,
        })
      ) {
        sess.status = 'terminated';
        this.activeSessions.delete(id);
        this.observabilityMetrics.sessionsCleanedUp += 1;
        this.notifySessionEnded(id, 'Session expired.');
        void this.teardownRemoteSessionBestEffort(sess.remoteSessionId);
        continue;
      }
      if (sess.ownerUserId === userId) {
        result.push(sess);
      }
    }
    return result;
  }

  listAllActiveSessions(policy: TerminalAdminPolicy): ManagedTerminalSession[] {
    const now = Date.now();
    const idleTimeoutMs = policy.idleTimeoutMinutes * 60_000;
    const maxSessionDurationMs = policy.maxSessionDurationMinutes * 60_000;
    const result: ManagedTerminalSession[] = [];
    for (const [id, sess] of this.activeSessions.entries()) {
      if (
        sess.status === 'terminated' ||
        isTerminalSessionExpired({
          createdAtMs: sess.createdAtMs,
          lastActivityAtMs: sess.lastActivityAtMs,
          nowMs: now,
          idleTimeoutMs,
          maxSessionDurationMs,
        })
      ) {
        sess.status = 'terminated';
        this.activeSessions.delete(id);
        this.observabilityMetrics.sessionsCleanedUp += 1;
        this.notifySessionEnded(id, 'Session expired.');
        void this.teardownRemoteSessionBestEffort(sess.remoteSessionId);
        continue;
      }
      result.push(sess);
    }
    return result;
  }

  validateSessionAccess(params: {
    sessionId: string;
    requesterId: number;
    requesterRole?: string | null;
    action: 'read' | 'exec' | 'terminate';
    policy: TerminalAdminPolicy;
  }):
    | { ok: true; session: ManagedTerminalSession }
    | { ok: false; status: number; code: string; error: string } {
    if (!params.policy.enabled && params.requesterRole !== 'owner' && params.action !== 'terminate') {
      return {
        ok: false,
        status: 503,
        code: 'TERMINAL_DISABLED',
        error: TERMINAL_DISABLED_MESSAGE,
      };
    }

    const sess = this.activeSessions.get(params.sessionId);
    if (!sess || sess.status === 'terminated') {
      return {
        ok: false,
        status: 404,
        code: 'SESSION_NOT_FOUND',
        error: 'Terminal session not found or already closed.',
      };
    }

    if (
      !canAccessTerminalSession({
        sessionOwnerId: sess.ownerUserId,
        requesterId: params.requesterId,
        requesterRole: params.requesterRole,
        action: params.action,
      })
    ) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN',
        error: 'Forbidden: you do not own this terminal session.',
      };
    }

    if (
      isTerminalSessionExpired({
        createdAtMs: sess.createdAtMs,
        lastActivityAtMs: sess.lastActivityAtMs,
        idleTimeoutMs: params.policy.idleTimeoutMinutes * 60_000,
        maxSessionDurationMs: params.policy.maxSessionDurationMinutes * 60_000,
      })
    ) {
      sess.status = 'terminated';
      this.activeSessions.delete(params.sessionId);
      this.observabilityMetrics.sessionsCleanedUp += 1;
      this.notifySessionEnded(
        params.sessionId,
        'Terminal session expired due to idle or maximum duration policy.',
      );
      void this.teardownRemoteSessionBestEffort(sess.remoteSessionId);
      return {
        ok: false,
        status: 410,
        code: 'SESSION_EXPIRED',
        error: 'Terminal session expired due to idle or maximum duration policy. Start a new session.',
      };
    }

    return { ok: true, session: sess };
  }

  async teardownRemoteSessionBestEffort(remoteSessionId: string): Promise<void> {
    const cfg = this.getRunnerConfig();
    if (!cfg.configured || !cfg.runnerUrl || !this.isRunnerUrlSafe(cfg.runnerUrl)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      const endpoint = `${cfg.runnerUrl.replace(/\/+$/, '')}/terminal/sessions/${encodeURIComponent(
        remoteSessionId,
      )}`;
      await fetch(endpoint, {
        method: 'DELETE',
        headers: this.getRunnerAuthHeaders(),
        signal: controller.signal,
      });
    } catch {
      // Remote best-effort teardown; local session is already revoked
    } finally {
      clearTimeout(timer);
    }
  }

  async executeCommandInSession(params: {
    sessionId: string;
    userId: number;
    userEmail: string | null;
    userRole: string;
    rawCommand: unknown;
    ipAddress?: string;
  }): Promise<
    | {
        ok: true;
        stdout: string;
        stderr: string;
        exitCode: number;
        cwd: string;
        durationMs: number;
        category: string;
        timeoutMs: number;
      }
    | {
        ok: false;
        status: number;
        code: string;
        error: string;
        payload?: Record<string, unknown>;
      }
  > {
    const policy = await this.loadPolicy();
    if (!policy.enabled && params.userRole !== 'owner') {
      return {
        ok: false,
        status: 503,
        code: 'TERMINAL_DISABLED',
        error: TERMINAL_DISABLED_MESSAGE,
      };
    }

    const cfg = this.getRunnerConfig();
    if (!cfg.configured || !cfg.runnerUrl || !this.isRunnerUrlSafe(cfg.runnerUrl)) {
      const health = await this.probeRunnerHealth();
      return {
        ok: false,
        status: 503,
        code: healthReasonToErrorCode(health.reason),
        error: health.message,
        payload: this.buildRunnerUnavailablePayload(health),
      };
    }

    const access = this.validateSessionAccess({
      sessionId: params.sessionId,
      requesterId: params.userId,
      requesterRole: params.userRole,
      action: 'exec',
      policy,
    });
    if (!access.ok) {
      return access;
    }
    const sess = access.session;

    const rateCheck = this.checkUserCommandRateLimit(params.userId, policy.commandsPerMinutePerUser);
    if (!rateCheck.allowed) {
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMITED',
        error: `Command rate limit exceeded (${policy.commandsPerMinutePerUser}/min). Retry in ${rateCheck.retryAfterSec}s.`,
      };
    }

    const validated = validateTerminalCommandInput(params.rawCommand);
    if (!validated.ok || !validated.command) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_COMMAND',
        error: validated.error || 'Invalid command input.',
      };
    }

    const { category, timeoutMs } = classifyCommandTimeoutCategory(validated.command, policy);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs + 2_000);

    try {
      const endpoint = `${cfg.runnerUrl.replace(/\/+$/, '')}/terminal/sessions/${encodeURIComponent(
        sess.remoteSessionId,
      )}/exec`;
      const runnerRes = await fetch(endpoint, {
        method: 'POST',
        headers: this.getRunnerAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          command: validated.command,
          category,
          timeoutMs,
          maxOutputBytes: TERMINAL_LIMITS.maxOutputBytes,
          allowPackageInstall: policy.allowPackageInstall,
        }),
        signal: controller.signal,
      });

      sess.lastActivityAtMs = Date.now();
      sess.commandCount += 1;
      this.observabilityMetrics.commandExecutions += 1;

      if (runnerRes.status === 401 || runnerRes.status === 403) {
        this.observabilityMetrics.commandFailures += 1;
        this.invalidateHealthCache();
        return {
          ok: false,
          status: 503,
          code: 'RUNNER_AUTH_FAILED',
          error: `Isolated execution runner rejected backend credentials (HTTP ${runnerRes.status}).`,
        };
      }

      if (runnerRes.status === 404 || runnerRes.status === 410) {
        this.observabilityMetrics.commandFailures += 1;
        sess.status = 'terminated';
        this.activeSessions.delete(params.sessionId);
        this.notifySessionEnded(
          params.sessionId,
          'Remote isolated Kali Linux session no longer exists on the runner.',
        );
        return {
          ok: false,
          status: 410,
          code: 'SESSION_EXPIRED',
          error: 'Remote isolated session ended on the execution runner. Start a new session.',
        };
      }

      if (!runnerRes.ok) {
        this.observabilityMetrics.commandFailures += 1;
        return {
          ok: false,
          status: 502,
          code: 'RUNNER_EXEC_FAILED',
          error: `Isolated terminal runner returned HTTP ${runnerRes.status}.`,
        };
      }

      const payload = (await runnerRes.json().catch(() => ({}))) as {
        stdout?: string;
        stderr?: string;
        exitCode?: number;
        cwd?: string;
        durationMs?: number;
      };

      const stdout =
        typeof payload.stdout === 'string'
          ? payload.stdout.slice(0, TERMINAL_LIMITS.maxOutputBytes)
          : '';
      const stderr =
        typeof payload.stderr === 'string'
          ? payload.stderr.slice(0, TERMINAL_LIMITS.maxOutputBytes)
          : '';
      const cwd = typeof payload.cwd === 'string' && payload.cwd.trim() ? payload.cwd : sess.cwd;
      sess.cwd = cwd;

      await this.recordAudit({
        actorId: params.userId,
        actorEmail: params.userEmail,
        action: 'terminal.command_executed',
        resourceId: params.sessionId,
        newState: {
          category,
          timeoutMs,
          commandLength: validated.command.length,
          exitCode: typeof payload.exitCode === 'number' ? payload.exitCode : 0,
        },
        ipAddress: params.ipAddress,
      });

      return {
        ok: true,
        stdout,
        stderr,
        exitCode: typeof payload.exitCode === 'number' ? payload.exitCode : 0,
        cwd,
        durationMs: typeof payload.durationMs === 'number' ? payload.durationMs : 0,
        category,
        timeoutMs,
      };
    } catch (err) {
      this.observabilityMetrics.commandFailures += 1;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (!isAbort) {
        this.invalidateHealthCache();
      }
      return {
        ok: false,
        status: isAbort ? 504 : 502,
        code: isAbort ? 'COMMAND_TIMEOUT' : 'RUNNER_UNREACHABLE',
        error: isAbort
          ? `Command timed out after ${Math.round(timeoutMs / 1000)}s (${category.replace('_', ' ')} limit).`
          : 'Unable to communicate with isolated terminal runner.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async interruptSession(params: {
    sessionId: string;
    userId: number;
    userRole: string;
  }): Promise<
    | { ok: true; interrupted: boolean }
    | { ok: false; status: number; code: string; error: string; payload?: Record<string, unknown> }
  > {
    const cfg = this.getRunnerConfig();
    if (!cfg.configured || !cfg.runnerUrl || !this.isRunnerUrlSafe(cfg.runnerUrl)) {
      const health = await this.probeRunnerHealth();
      return {
        ok: false,
        status: 503,
        code: healthReasonToErrorCode(health.reason),
        error: health.message,
        payload: this.buildRunnerUnavailablePayload(health),
      };
    }

    const policy = await this.loadPolicy();
    const access = this.validateSessionAccess({
      sessionId: params.sessionId,
      requesterId: params.userId,
      requesterRole: params.userRole,
      action: 'exec',
      policy,
    });
    if (!access.ok) return access;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      const endpoint = `${cfg.runnerUrl.replace(/\/+$/, '')}/terminal/sessions/${encodeURIComponent(
        access.session.remoteSessionId,
      )}/interrupt`;
      const runnerRes = await fetch(endpoint, {
        method: 'POST',
        headers: this.getRunnerAuthHeaders(),
        signal: controller.signal,
      });
      return { ok: true, interrupted: runnerRes.ok };
    } catch {
      return {
        ok: false,
        status: 502,
        code: 'RUNNER_UNREACHABLE',
        error: 'Unable to reach isolated runner to interrupt process.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async terminateSession(params: {
    sessionId: string;
    actorId: number;
    actorEmail: string | null;
    actorRole: string;
    ipAddress?: string;
    reason?: string;
    isAdminKill?: boolean;
  }): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
    const sess = this.activeSessions.get(params.sessionId);
    if (!sess) {
      return { ok: true };
    }

    if (
      !canAccessTerminalSession({
        sessionOwnerId: sess.ownerUserId,
        requesterId: params.actorId,
        requesterRole: params.actorRole,
        action: 'terminate',
      })
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: cannot terminate another user’s terminal session.',
      };
    }

    sess.status = 'terminated';
    this.activeSessions.delete(params.sessionId);
    this.notifySessionEnded(
      params.sessionId,
      params.reason ||
        (params.isAdminKill
          ? 'Session terminated by platform administrator.'
          : 'Session terminated cleanly.'),
    );

    await this.teardownRemoteSessionBestEffort(sess.remoteSessionId);

    await this.recordAudit({
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.isAdminKill
        ? 'terminal.admin_session_terminated'
        : 'terminal.session_terminated',
      resourceId: params.sessionId,
      newState: params.isAdminKill
        ? { targetUserId: sess.ownerUserId, targetUsername: sess.ownerUsername }
        : null,
      ipAddress: params.ipAddress,
    });

    return { ok: true };
  }

  /**
   * Startup validation of backend-only runner configuration without ever printing secret tokens.
   */
  logStartupDiagnostics(): void {
    const cfg = this.getRunnerConfig();
    if (!cfg.configured) {
      console.warn(
        `[Terminal Runner] Disconnected at startup — missing backend configuration: ${cfg.missingEnvVars.join(
          ', ',
        )}. Player shell commands remain fail-closed until an external isolated Kali Linux runner is configured.`,
      );
      return;
    }
    if (!this.isRunnerUrlSafe(cfg.runnerUrl)) {
      console.warn(
        `[Terminal Runner] Disconnected at startup — ${cfg.runnerSource} failed outbound URL safety check (must be an external HTTPS endpoint).`,
      );
      return;
    }
    console.log(
      `[Terminal Runner] Configuration validated (${cfg.runnerSource} + bearer token present). Probing runner health...`,
    );
    void this.probeRunnerHealth({ forceRefresh: true }).then((health) => {
      if (health.ok) {
        console.log(`[Terminal Runner] ${health.message}`);
      } else {
        console.warn(`[Terminal Runner] Initial health check failed (${health.reason}): ${health.message}`);
      }
    });
  }
}

export const defaultTerminalManager = new TerminalRuntimeManager();
defaultTerminalManager.startCleanupLoop();

export function logTerminalRunnerStartupStatus(): void {
  defaultTerminalManager.logStartupDiagnostics();
}

export interface TerminalRouterDeps {
  manager?: TerminalRuntimeManager;
  optionalAuthMw?: express.RequestHandler;
  requireAuthMw?: express.RequestHandler;
  getPolicy?: (forceRefresh?: boolean) => Promise<TerminalAdminPolicy>;
  savePolicy?: (policy: TerminalAdminPolicy, actorId: number | null) => Promise<TerminalAdminPolicy>;
  auditLog?: (entry: TerminalAuditEntry) => Promise<void>;
  envProvider?: () => Record<string, string | undefined>;
  isUrlAllowed?: (url: string) => boolean;
}

export function createTerminalRouter(deps: TerminalRouterDeps = {}): Router {
  const router = Router();
  router.use(express.json({ limit: '128kb' }));

  const optAuth = deps.optionalAuthMw ?? optionalAuth;
  const reqAuth = deps.requireAuthMw ?? requireAuth;
  const loadPolicy = deps.getPolicy ?? getTerminalAdminPolicy;
  const persistPolicy = deps.savePolicy ?? saveTerminalAdminPolicy;
  const recordAudit = deps.auditLog ?? logTerminalAudit;

  const manager =
    deps.manager ??
    (deps.envProvider || deps.isUrlAllowed || deps.auditLog || deps.getPolicy
      ? new TerminalRuntimeManager({
          envProvider: deps.envProvider,
          isUrlAllowed: deps.isUrlAllowed,
          auditLog: recordAudit,
          getPolicy: loadPolicy,
        })
      : defaultTerminalManager);

  // Live runner health check endpoint (cached 10s unless ?refresh=1, never exposes secrets)
  router.get('/health', optAuth, async (req: AuthRequest, res: Response) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const cfg = manager.getRunnerConfig();
    const health = await manager.probeRunnerHealth({ forceRefresh });
    const status = health.ok ? 200 : 503;
    res.status(status).json({
      connected: health.ok,
      runnerConfigured: cfg.configured,
      runnerSource: cfg.runnerSource,
      missingEnvVars: cfg.missingEnvVars,
      requiredEnvVars: cfg.requiredEnvVars,
      runnerHealth: health,
    });
  });

  // Public/authenticated status check — transparently reports 3 distinct live states:
  // (1) Terminal Interface (Available/Unavailable), (2) Execution Runner (Connected/Disconnected via LIVE /health), (3) Isolated Session (Active/Inactive)
  router.get('/status', optAuth, async (req: AuthRequest, res: Response) => {
    const policy = await loadPolicy();
    const cfg = manager.getRunnerConfig();
    const urlSafe = cfg.runnerUrl ? manager.isRunnerUrlSafe(cfg.runnerUrl) : false;
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const health = await manager.probeRunnerHealth({ forceRefresh });
    const connected = Boolean(cfg.configured && urlSafe && health.ok);
    const userSessions = req.dbUser ? manager.listActiveUserSessions(req.dbUser.id, policy) : [];

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      terminalEnabled: policy.enabled,
      interfaceAvailable: policy.enabled || req.dbUser?.role === 'owner',
      unavailableMessage: policy.enabled ? null : TERMINAL_DISABLED_MESSAGE,
      connected,
      runnerConfigured: cfg.configured,
      runnerUrlValid: cfg.runnerUrl ? urlSafe : null,
      runnerSource: cfg.runnerSource,
      executionMode: connected ? 'isolated_remote_runner' : 'runner_not_connected',
      runnerHealth: health,
      wsPath: '/ws/terminal',
      missingEnvVars: cfg.missingEnvVars,
      requiredEnvVars: cfg.requiredEnvVars,
      limits: {
        maxConcurrentSessionsPerUser: policy.maxConcurrentSessionsPerUser,
        maxTabsPerSession: policy.maxTabsPerSession,
        idleTimeoutMs: policy.idleTimeoutMinutes * 60_000,
        maxSessionDurationMs: policy.maxSessionDurationMinutes * 60_000,
        maxCommandLength: TERMINAL_LIMITS.maxCommandLength,
        commandTimeoutMs: policy.timeoutsByCategory.basicLinuxSec * 1000,
        commandsPerMinutePerUser: policy.commandsPerMinutePerUser,
        timeoutsByCategory: policy.timeoutsByCategory,
        resources: policy.resources,
      },
      policySummary: {
        allowPackageInstall: policy.allowPackageInstall,
        workspacePersistence: policy.workspacePersistence,
        networkPolicy: policy.networkPolicy,
        approvedToolsCount: policy.approvedTools.length,
      },
      securityControls: [
        'Never executes untrusted commands on the main Cloud Run app container',
        `Strict per-user session ownership (max ${policy.maxConcurrentSessionsPerUser} independent sessions; multiple tabs share 1 session)`,
        `${policy.idleTimeoutMinutes}-minute idle timeout & ${policy.maxSessionDurationMinutes}-minute hard session teardown`,
        `${policy.commandsPerMinutePerUser} commands/minute rate limit & category-scoped command execution ceilings`,
        'Network egress restricted away from Cloud Run internal services, PostgreSQL, and metadata endpoints',
        'Full audit logging of session lifecycle & command execution metadata (no secrets logged)',
      ],
      authenticated: Boolean(req.dbUser),
      activeSessionsCount: policy.enabled || req.dbUser?.role === 'owner' ? userSessions.length : 0,
      activeSessions:
        policy.enabled || req.dbUser?.role === 'owner'
          ? userSessions.map((s) => ({
              sessionId: s.sessionId,
              prompt: s.prompt,
              cwd: s.cwd,
              createdAt: new Date(s.createdAtMs).toISOString(),
              lastActivityAt: new Date(s.lastActivityAtMs).toISOString(),
              expiresAt: new Date(s.createdAtMs + policy.maxSessionDurationMinutes * 60_000).toISOString(),
              commandCount: s.commandCount,
            }))
          : [],
    });
  });

  // List authenticated caller's own active terminal sessions
  router.get('/sessions', reqAuth, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const policy = await loadPolicy();
    if (!policy.enabled && user.role !== 'owner') {
      return res.status(503).json({
        code: 'TERMINAL_DISABLED',
        error: TERMINAL_DISABLED_MESSAGE,
      });
    }
    const sessions = manager.listActiveUserSessions(user.id, policy).map((s) => ({
      sessionId: s.sessionId,
      prompt: s.prompt,
      cwd: s.cwd,
      createdAt: new Date(s.createdAtMs).toISOString(),
      lastActivityAt: new Date(s.lastActivityAtMs).toISOString(),
      expiresAt: new Date(s.createdAtMs + policy.maxSessionDurationMinutes * 60_000).toISOString(),
      commandCount: s.commandCount,
      status: s.status,
    }));
    res.json({
      sessions,
      limits: {
        maxConcurrentSessionsPerUser: policy.maxConcurrentSessionsPerUser,
        maxTabsPerSession: policy.maxTabsPerSession,
        idleTimeoutMs: policy.idleTimeoutMinutes * 60_000,
        maxSessionDurationMs: policy.maxSessionDurationMinutes * 60_000,
        commandsPerMinutePerUser: policy.commandsPerMinutePerUser,
        timeoutsByCategory: policy.timeoutsByCategory,
      },
    });
  });

  // Create an isolated Kali Linux terminal session on the external sandbox runner (strict 8-step flow)
  router.post('/sessions', reqAuth, async (req: AuthRequest, res: Response) => {
    // Step 1: Player authenticated via reqAuth
    const user = req.dbUser!;
    // Step 2: Check terminal permissions
    const policy = await loadPolicy();
    if (!policy.enabled && user.role !== 'owner') {
      return res.status(503).json({
        code: 'TERMINAL_DISABLED',
        error: TERMINAL_DISABLED_MESSAGE,
      });
    }

    // Step 3: Check max concurrent independent active sessions per player
    const existing = manager.listActiveUserSessions(user.id, policy);
    if (existing.length >= policy.maxConcurrentSessionsPerUser) {
      return res.status(429).json({
        code: 'MAX_SESSIONS_REACHED',
        error: `Maximum of ${policy.maxConcurrentSessionsPerUser} independent Kali Linux environments per player reached. Open a new tab inside an existing session or close an active session first.`,
      });
    }

    // Step 4: Verify live runner availability (config + URL safety + authenticated /health probe)
    const health = await manager.probeRunnerHealth({ forceRefresh: true });
    const cfg = manager.getRunnerConfig();
    if (!health.ok || !cfg.runnerUrl) {
      manager.observabilityMetrics.sessionCreationFailures += 1;
      return res.status(503).json(manager.buildRunnerUnavailablePayload(health));
    }

    // Step 5: Request creation of an isolated Kali Linux environment
    const sessionId = `term_${crypto.randomBytes(12).toString('hex')}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    try {
      const endpoint = `${cfg.runnerUrl.replace(/\/+$/, '')}/terminal/sessions`;
      const runnerRes = await fetch(endpoint, {
        method: 'POST',
        headers: manager.getRunnerAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          sessionId,
          userId: user.id,
          username: user.username,
          idleTimeoutMs: policy.idleTimeoutMinutes * 60_000,
          maxDurationMs: policy.maxSessionDurationMinutes * 60_000,
          resources: policy.resources,
          networkPolicy: policy.networkPolicy,
          workspacePersistence: policy.workspacePersistence,
          allowPackageInstall: policy.allowPackageInstall,
          approvedTools: policy.approvedTools,
        }),
        signal: controller.signal,
      });

      if (runnerRes.status === 401 || runnerRes.status === 403) {
        manager.observabilityMetrics.sessionCreationFailures += 1;
        manager.invalidateHealthCache();
        return res.status(503).json({
          code: 'RUNNER_AUTH_FAILED',
          error: `Isolated terminal runner rejected backend authentication (HTTP ${runnerRes.status}). Verify TERMINAL_RUNNER_AUTH_TOKEN.`,
        });
      }

      if (!runnerRes.ok) {
        manager.observabilityMetrics.sessionCreationFailures += 1;
        return res.status(502).json({
          code: 'RUNNER_SESSION_FAILED',
          error: `Isolated terminal runner returned HTTP ${runnerRes.status} while provisioning sandbox session.`,
        });
      }

      // Step 6: Confirm that the isolated environment was actually created
      const data = (await runnerRes.json().catch(() => null)) as {
        created?: boolean;
        status?: string;
        remoteSessionId?: string;
        sessionId?: string;
        cwd?: string;
        prompt?: string;
        banner?: string;
      } | null;

      const confirmedRemoteId =
        data && typeof data === 'object'
          ? (typeof data.remoteSessionId === 'string' && data.remoteSessionId.trim()) ||
            (typeof data.sessionId === 'string' && data.sessionId.trim()) ||
            ''
          : '';

      if (!confirmedRemoteId || data?.created === false || data?.status === 'error') {
        manager.observabilityMetrics.sessionCreationFailures += 1;
        return res.status(502).json({
          code: 'RUNNER_INVALID_RESPONSE',
          error:
            'Isolated terminal runner did not confirm creation of a valid Kali Linux environment.',
        });
      }

      const now = Date.now();
      const prompt = (typeof data?.prompt === 'string' && data.prompt.trim()) || `${user.username}@kali-sandbox:~$`;
      const cwd = (typeof data?.cwd === 'string' && data.cwd.trim()) || '~';
      const record: ManagedTerminalSession = {
        sessionId,
        remoteSessionId: confirmedRemoteId,
        ownerUserId: user.id,
        ownerUsername: user.username,
        ownerEmail: user.email,
        ownerRole: user.role,
        prompt,
        cwd,
        createdAtMs: now,
        lastActivityAtMs: now,
        commandCount: 0,
        attachedTabsCount: 1,
        status: 'active',
      };
      manager.activeSessions.set(sessionId, record);
      manager.observabilityMetrics.totalSessionsCreated += 1;

      // Step 7: Mint single-use short-lived ticket so browser establishes authenticated interactive WebSocket
      const wsTicket = manager.issueWsTicket({
        sessionId,
        userId: user.id,
        username: user.username,
        role: user.role,
      });

      await manager.recordAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: 'terminal.session_created',
        resourceId: sessionId,
        newState: {
          runnerSource: cfg.runnerSource,
          networkPolicy: policy.networkPolicy,
          workspacePersistence: policy.workspacePersistence,
        },
        ipAddress: req.ip,
      });

      return res.status(201).json({
        session: {
          sessionId: record.sessionId,
          createdAt: new Date(record.createdAtMs).toISOString(),
          expiresAt: new Date(record.createdAtMs + policy.maxSessionDurationMinutes * 60_000).toISOString(),
          prompt: record.prompt,
          cwd: record.cwd,
          banner:
            (typeof data?.banner === 'string' && data.banner.trim()) ||
            'Connected to isolated Kali3977 Kali Linux sandbox session. Non-root ephemeral environment active.',
        },
        wsPath: '/ws/terminal',
        wsTicket,
      });
    } catch (err) {
      manager.observabilityMetrics.sessionCreationFailures += 1;
      manager.invalidateHealthCache();
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return res.status(502).json({
        code: isAbort ? 'RUNNER_TIMEOUT' : 'RUNNER_UNREACHABLE',
        error: isAbort
          ? 'Isolated terminal runner timed out while provisioning sandbox session.'
          : 'Unable to reach the configured isolated terminal runner service.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Mint a fresh single-use WebSocket ticket for safe reconnection to an existing active caller-owned session
  router.post('/sessions/:sessionId/ws-ticket', reqAuth, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const policy = await loadPolicy();
    if (!policy.enabled && user.role !== 'owner') {
      return res.status(503).json({
        code: 'TERMINAL_DISABLED',
        error: TERMINAL_DISABLED_MESSAGE,
      });
    }

    const sessionId = String(req.params.sessionId || '').trim();
    const access = manager.validateSessionAccess({
      sessionId,
      requesterId: user.id,
      requesterRole: user.role,
      action: 'exec',
      policy,
    });
    if (!access.ok) {
      return res.status(access.status).json({ code: access.code, error: access.error });
    }

    const health = await manager.probeRunnerHealth();
    if (!health.ok) {
      return res.status(503).json(manager.buildRunnerUnavailablePayload(health));
    }

    const wsTicket = manager.issueWsTicket({
      sessionId,
      userId: user.id,
      username: user.username,
      role: user.role,
    });

    return res.json({
      sessionId,
      wsPath: '/ws/terminal',
      wsTicket,
      cwd: access.session.cwd,
      prompt: access.session.prompt,
    });
  });

  // Execute a command inside a verified, caller-owned isolated terminal session (HTTP fallback / API)
  router.post('/sessions/:sessionId/exec', reqAuth, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const sessionId = String(req.params.sessionId || '').trim();

    const result = await manager.executeCommandInSession({
      sessionId,
      userId: user.id,
      userEmail: user.email,
      userRole: user.role,
      rawCommand: (req.body as { command?: unknown })?.command,
      ipAddress: req.ip,
    });

    if (!result.ok) {
      return res
        .status(result.status)
        .json(result.payload ?? { code: result.code, error: result.error });
    }

    return res.json({
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      cwd: result.cwd,
      durationMs: result.durationMs,
      category: result.category,
      timeoutMs: result.timeoutMs,
    });
  });

  // Interrupt running process (Ctrl+C) inside caller-owned isolated session
  router.post('/sessions/:sessionId/interrupt', reqAuth, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const sessionId = String(req.params.sessionId || '').trim();
    const result = await manager.interruptSession({
      sessionId,
      userId: user.id,
      userRole: user.role,
    });
    if (!result.ok) {
      return res
        .status(result.status)
        .json(result.payload ?? { code: result.code, error: result.error });
    }
    return res.json({ ok: result.interrupted, interrupted: result.interrupted });
  });

  // Personal isolated workspace file listing proxy (strict ownership & relative path guard)
  router.get('/sessions/:sessionId/files', reqAuth, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const policy = await loadPolicy();
    if (!policy.enabled && user.role !== 'owner') {
      return res.status(503).json({
        code: 'TERMINAL_DISABLED',
        error: TERMINAL_DISABLED_MESSAGE,
      });
    }
    const cfg = manager.getRunnerConfig();
    if (!cfg.configured || !cfg.runnerUrl || !manager.isRunnerUrlSafe(cfg.runnerUrl)) {
      const health = await manager.probeRunnerHealth();
      return res.status(503).json(manager.buildRunnerUnavailablePayload(health));
    }
    const sessionId = String(req.params.sessionId || '').trim();
    const access = manager.validateSessionAccess({
      sessionId,
      requesterId: user.id,
      requesterRole: user.role,
      action: 'read',
      policy,
    });
    if (!access.ok) {
      return res.status(access.status).json({ code: access.code, error: access.error });
    }
    const pathCheck = validateWorkspaceFilePath(typeof req.query.path === 'string' ? req.query.path : '');
    if (!pathCheck.ok) {
      return res.status(400).json({ error: pathCheck.error });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const endpoint = `${cfg.runnerUrl.replace(/\/+$/, '')}/terminal/sessions/${encodeURIComponent(
        access.session.remoteSessionId,
      )}/files?path=${encodeURIComponent(pathCheck.path || '')}`;
      const runnerRes = await fetch(endpoint, {
        method: 'GET',
        headers: manager.getRunnerAuthHeaders(),
        signal: controller.signal,
      });
      if (!runnerRes.ok) {
        return res.status(502).json({ error: `Runner workspace list returned HTTP ${runnerRes.status}.` });
      }
      const data = await runnerRes.json().catch(() => ({ entries: [] }));
      return res.json(data);
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return res.status(isAbort ? 504 : 502).json({
        error: isAbort
          ? 'Workspace file listing timed out on isolated runner.'
          : 'Unable to list files from isolated runner.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Reset personal isolated workspace to clean state
  router.post('/sessions/:sessionId/reset', reqAuth, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const policy = await loadPolicy();
    if (!policy.enabled && user.role !== 'owner') {
      return res.status(503).json({
        code: 'TERMINAL_DISABLED',
        error: TERMINAL_DISABLED_MESSAGE,
      });
    }
    const cfg = manager.getRunnerConfig();
    if (!cfg.configured || !cfg.runnerUrl || !manager.isRunnerUrlSafe(cfg.runnerUrl)) {
      const health = await manager.probeRunnerHealth();
      return res.status(503).json(manager.buildRunnerUnavailablePayload(health));
    }
    const sessionId = String(req.params.sessionId || '').trim();
    const access = manager.validateSessionAccess({
      sessionId,
      requesterId: user.id,
      requesterRole: user.role,
      action: 'exec',
      policy,
    });
    if (!access.ok) {
      return res.status(access.status).json({ code: access.code, error: access.error });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const endpoint = `${cfg.runnerUrl.replace(/\/+$/, '')}/terminal/sessions/${encodeURIComponent(
        access.session.remoteSessionId,
      )}/reset`;
      const runnerRes = await fetch(endpoint, {
        method: 'POST',
        headers: manager.getRunnerAuthHeaders(),
        signal: controller.signal,
      });
      if (runnerRes.ok) {
        access.session.cwd = '~';
        access.session.lastActivityAtMs = Date.now();
      }
      await manager.recordAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: 'terminal.workspace_reset',
        resourceId: sessionId,
        ipAddress: req.ip,
      });
      return res.json({ ok: runnerRes.ok, reset: runnerRes.ok, cwd: access.session.cwd });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return res.status(isAbort ? 504 : 502).json({
        error: isAbort
          ? 'Workspace reset timed out on isolated runner.'
          : 'Unable to reset workspace on isolated runner.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Terminate a terminal session cleanly
  router.delete('/sessions/:sessionId', reqAuth, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const sessionId = String(req.params.sessionId || '').trim();
    const result = await manager.terminateSession({
      sessionId,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      ipAddress: req.ip,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.json({ ok: true, terminated: true });
  });

  // ============================================================================
  // SUPER ADMIN (OWNER-ONLY) TERMINAL MANAGEMENT & OBSERVABILITY API
  // ============================================================================

  const requireSuperAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
    const u = req.dbUser;
    if (!u) return res.status(401).json({ error: 'Authentication required.' });
    if (u.role !== 'owner') {
      return res.status(403).json({
        error: 'Forbidden: Terminal & Sandbox Administration is strictly restricted to Super Admin (owner).',
      });
    }
    const mfa = checkPrivilegedMfaEnforcement(req);
    if (!mfa.allowed) {
      return res.status(403).json({ code: mfa.code, error: mfa.error });
    }
    return next();
  };

  router.get('/admin/overview', reqAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
    const policy = await loadPolicy(true);
    const cfg = manager.getRunnerConfig();
    const urlSafe = cfg.runnerUrl ? manager.isRunnerUrlSafe(cfg.runnerUrl) : false;
    const health = await manager.probeRunnerHealth({ forceRefresh: true });
    const connected = Boolean(cfg.configured && urlSafe && health.ok);
    const sessions = manager.listAllActiveSessions(policy).map((s) => ({
      sessionId: s.sessionId,
      ownerUserId: s.ownerUserId,
      ownerUsername: s.ownerUsername,
      createdAt: new Date(s.createdAtMs).toISOString(),
      lastActivityAt: new Date(s.lastActivityAtMs).toISOString(),
      expiresAt: new Date(s.createdAtMs + policy.maxSessionDurationMinutes * 60_000).toISOString(),
      commandCount: s.commandCount,
      status: s.status,
    }));

    let recentAuditEvents: Array<{
      id: number;
      actorEmail: string | null;
      action: string;
      resourceId: string | null;
      createdAt: Date;
    }> = [];
    try {
      recentAuditEvents = await db
        .select({
          id: auditLogs.id,
          actorEmail: auditLogs.actorEmail,
          action: auditLogs.action,
          resourceId: auditLogs.resourceId,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(eq(auditLogs.resourceType, 'integrated_terminal'))
        .orderBy(desc(auditLogs.createdAt))
        .limit(20);
    } catch {
      recentAuditEvents = [];
    }

    res.json({
      policy,
      runner: {
        connected,
        configured: cfg.configured,
        runnerSource: cfg.runnerSource,
        executionMode: connected ? 'isolated_remote_runner' : 'runner_not_connected',
        missingEnvVars: cfg.missingEnvVars,
        requiredEnvVars: cfg.requiredEnvVars,
        health,
      },
      activeSessions: sessions,
      observability: {
        ...manager.observabilityMetrics,
        activeSessionsCount: sessions.length,
      },
      recentAuditEvents,
    });
  });

  router.put('/admin/policy', reqAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const prev = await loadPolicy(true);
    const saved = await persistPolicy(req.body as TerminalAdminPolicy, user.id);

    let enforcement = { terminatedCount: 0, revokedTicketsCount: 0 };
    if (!saved.enabled) {
      enforcement = await manager.enforceTerminalDisabled({
        actorId: user.id,
        actorEmail: user.email,
        ipAddress: req.ip,
        reason: TERMINAL_DISABLED_MESSAGE,
      });
    }

    // Keep platform_sections.terminal in sync when running with real PostgreSQL persistence
    if (!deps.savePolicy) {
      try {
        await syncSectionFromLegacyToggle({
          sectionKey: 'terminal',
          enabled: saved.enabled,
          actorId: user.id,
          actorEmail: user.email,
        });
      } catch {
        // Non-blocking sync safeguard
      }
      broadcastPublicEvent('sections:updated', {
        sectionKey: 'terminal',
        enabledStatus: saved.enabled,
        displayStatus: saved.enabled ? 'enabled' : 'disabled',
        updatedAt: new Date().toISOString(),
      });
    }

    if (prev.enabled !== saved.enabled) {
      await manager.recordAudit({
        actorId: user.id,
        actorEmail: user.email,
        action: saved.enabled ? 'TERMINAL_ACCESS_ENABLED' : 'TERMINAL_ACCESS_DISABLED',
        resourceId: 'terminal',
        newState: {
          previousEnabled: prev.enabled,
          enabled: saved.enabled,
          terminatedSessions: enforcement.terminatedCount,
        },
        ipAddress: req.ip,
      });
    }

    await manager.recordAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'terminal.admin_policy_updated',
      resourceId: TERMINAL_POLICY_SETTING_KEY,
      newState: {
        enabled: saved.enabled,
        maxConcurrentSessionsPerUser: saved.maxConcurrentSessionsPerUser,
        idleTimeoutMinutes: saved.idleTimeoutMinutes,
        commandsPerMinutePerUser: saved.commandsPerMinutePerUser,
        networkPolicy: saved.networkPolicy,
        allowPackageInstall: saved.allowPackageInstall,
        previousEnabled: prev.enabled,
        terminatedSessions: enforcement.terminatedCount,
      },
      ipAddress: req.ip,
    });

    res.json({ ok: true, policy: saved, enforcement });
  });

  router.delete('/admin/sessions/:sessionId', reqAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
    const user = req.dbUser!;
    const sessionId = String(req.params.sessionId || '').trim();
    const result = await manager.terminateSession({
      sessionId,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      ipAddress: req.ip,
      isAdminKill: true,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({ ok: true, terminated: true });
  });

  router.use((_req, res) => {
    res.status(404).json({ code: 'TERMINAL_ENDPOINT_NOT_FOUND', error: 'Terminal API endpoint not found.' });
  });

  return router;
}
