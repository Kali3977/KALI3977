import { and, eq, inArray, or, sql } from 'drizzle-orm';
import type { PoolClient } from 'pg';
import { db, isTransientDbError, pool, withDbRetry } from '../db/index.ts';
import {
  auditLogs,
  competitionAnnouncements,
  competitionRegistrations,
  competitions,
  notifications,
  staffMemberships,
  users,
} from '../db/schema.ts';
import {
  reconcileEventScheduleAndOverrides,
  type AutoReconciliationEvent,
} from '../lib/domain/cyber-war-lifecycle.ts';
import {
  broadcastCyberWarPublicEvent,
  broadcastUserNotification,
} from './realtime.ts';

const SCHEDULER_ADVISORY_LOCK_KEY = 39772026;
const SCHEDULER_INTERVAL_MS = 15_000;

let schedulerTimer: NodeJS.Timeout | null = null;
let reconciliationRunning = false;

export async function dispatchCyberWarEventNotifications(params: {
  competitionId: number;
  notificationKey: string;
  type: string;
  title: string;
  body: string;
  priority?: 'info' | 'warning' | 'emergency';
  authorId?: number | null;
  includeAllEligibleOnOpen?: boolean;
  includeRegisteredParticipants?: boolean;
  includeStaff?: boolean;
}): Promise<number> {
  const recipientIds = new Set<number>();

  if (params.includeRegisteredParticipants !== false) {
    const regs = await db
      .select({ userId: competitionRegistrations.userId })
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, params.competitionId),
          or(
            eq(competitionRegistrations.status, 'registered'),
            eq(competitionRegistrations.status, 'checked_in'),
            eq(competitionRegistrations.status, 'pending_approval'),
          ),
        ),
      );
    for (const r of regs) recipientIds.add(r.userId);
  }

  if (params.includeAllEligibleOnOpen) {
    const activeUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.isBanned, false), eq(users.isSuspended, false)));
    for (const u of activeUsers) recipientIds.add(u.id);
  }

  if (params.includeStaff !== false) {
    const staffUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.role, ['owner', 'event_admin', 'moderator']));
    for (const s of staffUsers) recipientIds.add(s.id);

    const activeStaffRows = await db
      .select({ userId: staffMemberships.userId })
      .from(staffMemberships)
      .where(eq(staffMemberships.status, 'Active'));
    for (const s of activeStaffRows) recipientIds.add(s.userId);
  }

  if (recipientIds.size === 0) return 0;

  // Deduplicate notifications by matching (type + title + body) within the last 10 minutes
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
  const existingRecent = await db
    .select({ userId: notifications.userId })
    .from(notifications)
    .where(
      and(
        eq(notifications.type, params.type),
        eq(notifications.title, params.title),
        eq(notifications.body, params.body),
        sql`${notifications.createdAt} >= ${tenMinutesAgo}`,
      ),
    );
  const alreadyNotified = new Set(existingRecent.map((e) => e.userId));

  let sentCount = 0;
  for (const uid of recipientIds) {
    if (alreadyNotified.has(uid)) continue;
    const [created] = await db
      .insert(notifications)
      .values({
        userId: uid,
        type: params.type,
        title: params.title,
        body: params.body,
        isRead: false,
      })
      .returning();
    if (created) {
      sentCount += 1;
      broadcastUserNotification(uid, {
        id: created.id,
        type: created.type,
        title: created.title,
        body: created.body,
        isRead: created.isRead,
        createdAt: created.createdAt.toISOString(),
      });
    }
  }

  await db.insert(competitionAnnouncements).values({
    competitionId: params.competitionId,
    authorId: params.authorId ?? null,
    priority: params.priority ?? 'info',
    title: params.title,
    body: params.body,
  });

  broadcastCyberWarPublicEvent(params.competitionId, 'cyberwar:announcement', {
    title: params.title,
    priority: params.priority ?? 'info',
    notificationKey: params.notificationKey,
  });

  return sentCount;
}

async function applyAutoReconciliationForRow(
  comp: typeof competitions.$inferSelect,
  now: Date,
): Promise<boolean> {
  const result = reconcileEventScheduleAndOverrides({
    id: comp.id,
    name: comp.name,
    timezone: comp.timezone,
    registrationStatus: comp.registrationStatus,
    registrationOpen: comp.registrationOpen,
    registrationOpensAt: comp.registrationOpensAt,
    registrationDeadline: comp.registrationDeadline,
    lifecycleState: comp.lifecycleState,
    status: comp.status,
    submissionsDisabled: comp.submissionsDisabled,
    startsAt: comp.startsAt,
    endsAt: comp.endsAt,
    manualRegOverride: comp.manualRegOverride,
    manualLifecycleOverride: comp.manualLifecycleOverride,
    manuallyEndedAt: comp.manuallyEndedAt,
    now,
  });

  if (!result.changed) return false;

  const transitionKey =
    result.events.map((e) => e.key).join('|') ||
    `auto:${comp.id}:${result.nextRegistrationStatus}:${result.nextLifecycleState}`;

  if (comp.lastAutoTransitionKey === transitionKey) {
    return false;
  }

  await db
    .update(competitions)
    .set({
      registrationStatus: result.nextRegistrationStatus,
      registrationOpen: result.nextRegistrationOpen,
      lifecycleState: result.nextLifecycleState,
      status: result.nextStatus,
      submissionsDisabled: result.nextSubmissionsDisabled,
      lastAutoTransitionKey: transitionKey,
    })
    .where(eq(competitions.id, comp.id));

  for (const ev of result.events) {
    await db.insert(auditLogs).values({
      actorId: null,
      actorEmail: 'system-scheduler@kali3977.internal',
      action: `CYBER_WAR_${ev.type.toUpperCase()}`,
      resourceType: 'competition',
      resourceId: String(comp.id),
      competitionId: comp.id,
      previousStateJson: {
        registrationStatus: comp.registrationStatus,
        lifecycleState: comp.lifecycleState,
      },
      newStateJson: {
        registrationStatus: result.nextRegistrationStatus,
        lifecycleState: result.nextLifecycleState,
        transitionKey: ev.key,
        executedAt: now.toISOString(),
      },
      success: true,
    });

    await dispatchCyberWarEventNotifications({
      competitionId: comp.id,
      notificationKey: ev.key,
      type: `cyberwar_${ev.type}`,
      title: ev.title,
      body: ev.body,
      priority: ev.priority,
      includeAllEligibleOnOpen: ev.type === 'registration_auto_opened',
      includeRegisteredParticipants: true,
      includeStaff: true,
    });
  }

  broadcastCyberWarPublicEvent(comp.id, 'cyberwar:control_state', {
    lifecycleState: result.nextLifecycleState,
    registrationStatus: result.nextRegistrationStatus,
    registrationOpen: result.nextRegistrationOpen,
    submissionsDisabled: result.nextSubmissionsDisabled,
    source: 'auto_scheduler',
  });

  return true;
}

export async function reconcileSingleCyberWarEvent(competitionId: number): Promise<boolean> {
  const [comp] = await db
    .select()
    .from(competitions)
    .where(and(eq(competitions.id, competitionId), eq(competitions.participationMode, 'solo_only')))
    .limit(1);
  if (!comp) return false;
  return applyAutoReconciliationForRow(comp, new Date());
}

export async function reconcileAllCyberWarEvents(): Promise<number> {
  if (reconciliationRunning) return 0;
  reconciliationRunning = true;
  let updatedCount = 0;

  let lockClient: PoolClient | null = null;
  let lockAcquired = false;

  try {
    // Use a single checked-out connection for session-scoped advisory lock/unlock
    lockClient = await withDbRetry<PoolClient>(() => pool.connect(), {
      maxAttempts: 3,
      baseDelayMs: 500,
      label: 'cyberwar_scheduler_connect',
    });
    const lockRes = await lockClient.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock($1) AS locked',
      [SCHEDULER_ADVISORY_LOCK_KEY],
    );
    lockAcquired = Boolean(lockRes.rows?.[0]?.locked);
    if (!lockAcquired) return 0;

    const soloEvents = await db
      .select()
      .from(competitions)
      .where(eq(competitions.participationMode, 'solo_only'));
    const now = new Date();
    for (const comp of soloEvents) {
      const changed = await applyAutoReconciliationForRow(comp, now);
      if (changed) updatedCount += 1;
    }
  } catch (err) {
    if (!isTransientDbError(err)) {
      console.error('[CYBER WAR Scheduler] Reconciliation error:', err);
    }
  } finally {
    if (lockClient) {
      if (lockAcquired) {
        await lockClient
          .query('SELECT pg_advisory_unlock($1)', [SCHEDULER_ADVISORY_LOCK_KEY])
          .catch(() => {});
      }
      lockClient.release();
    }
    reconciliationRunning = false;
  }

  return updatedCount;
}

export function startCyberWarScheduler(): void {
  if (schedulerTimer) return;
  // Immediate catch-up reconciliation on server startup
  void reconcileAllCyberWarEvents();
  schedulerTimer = setInterval(() => {
    void reconcileAllCyberWarEvents();
  }, SCHEDULER_INTERVAL_MS);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}

export type { AutoReconciliationEvent };
