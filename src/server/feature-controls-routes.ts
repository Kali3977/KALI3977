import { Router } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  achievements,
  certificates,
  competitionAnnouncements,
  competitionRegistrations,
  competitions,
  competitionScoreEvents,
  ctfChallenges,
  ctfSubmissions,
  loginHistory,
  notifications,
  staffMemberships,
  tournaments,
  userAchievements,
  users,
} from '../db/schema.ts';
import {
  checkPrivilegedMfaEnforcement,
  optionalAuth,
  requireAuth,
  type AuthRequest,
  type DbUser,
} from '../middleware/auth.ts';
import { patchRouterAsyncErrors } from '../lib/domain/security-hardening.ts';
import { requireSectionEnabled } from '../middleware/section-guard.ts';
import { resolveEffectiveStaffRole, type EffectiveStaffContext } from '../lib/domain/cyber-war-rbac.ts';
import {
  evaluateCompetitionAccessWindow,
  isEventVisibleToParticipant,
  normalizeRegistrationStatus,
  resolveRegistrationStatusBadge,
} from '../lib/domain/cyber-war-lifecycle.ts';
import {
  FEATURE_CONTROL_DEFINITIONS,
  LOCKED_SECURITY_CONTROLS,
  computeCompetitionAchievements,
  computeEventMilestones,
  evaluateFeatureControlPermission,
  isTeamParticipationAllowedForCompetition,
  resolveEffectiveFeatureMap,
  validateEventOverridePatch,
  validateGlobalFeaturePatch,
  type GlobalFeatureKey,
} from '../lib/domain/feature-controls.ts';
import {
  getEffectivePublicFeatureControls,
  getFeatureControlAuditLogs,
  getStoredEventFeatureOverrides,
  getStoredGlobalFeatureControls,
  saveEventFeatureOverrides,
  saveGlobalFeatureControls,
} from './feature-controls-store.ts';
import { broadcastPublicEvent } from './realtime.ts';

async function loadStaffContextForUser(actor: DbUser): Promise<EffectiveStaffContext> {
  const [membership] = await db
    .select()
    .from(staffMemberships)
    .where(eq(staffMemberships.userId, actor.id))
    .limit(1);

  return resolveEffectiveStaffRole({
    platformRole: actor.role,
    isSuspended: actor.isSuspended,
    isBanned: actor.isBanned,
    staffMembership: membership
      ? {
          userId: membership.userId,
          internalRole: membership.internalRole,
          status: membership.status,
          assignedEventIdsJson: membership.assignedEventIdsJson,
          permissionsJson: membership.permissionsJson,
        }
      : null,
  });
}

export function createFeatureControlsRouter(): Router {
  const router = patchRouterAsyncErrors(Router());

  // Public / authenticated effective feature controls (safe defaults fallback on DB failure)
  router.get('/feature-controls', async (_req, res) => {
    const payload = await getEffectivePublicFeatureControls();
    res.json({
      ...payload,
      lockedSecurityCount: LOCKED_SECURITY_CONTROLS.length,
    });
  });

  // Authorized Admin Feature Control Center read endpoint
  router.get('/admin/feature-controls', requireAuth, async (req: AuthRequest, res) => {
    const mfaCheck = checkPrivilegedMfaEnforcement(req);
    if (!mfaCheck.allowed) {
      return res.status(403).json({ code: mfaCheck.code, error: mfaCheck.error });
    }
    const actor = req.dbUser!;
    const staffCtx = await loadStaffContextForUser(actor);
    if (!staffCtx.isActive || staffCtx.effectiveRole === 'NONE') {
      return res.status(403).json({ error: 'Authorized staff access required for Feature Controls.' });
    }

    const permGlobal = evaluateFeatureControlPermission({ staffCtx, scope: 'global' });
    const permEvent = evaluateFeatureControlPermission({ staffCtx, scope: 'event' });

    const [{ controls, updatedAt, updatedByEmail }, eventOverrides, allCompetitions, auditLogs] =
      await Promise.all([
        getStoredGlobalFeatureControls(),
        getStoredEventFeatureOverrides(),
        db
          .select({
            id: competitions.id,
            slug: competitions.slug,
            eventCode: competitions.eventCode,
            name: competitions.name,
            participationMode: competitions.participationMode,
            lifecycleState: competitions.lifecycleState,
            registrationStatus: competitions.registrationStatus,
            startsAt: competitions.startsAt,
            endsAt: competitions.endsAt,
          })
          .from(competitions)
          .orderBy(desc(competitions.startsAt)),
        getFeatureControlAuditLogs(40),
      ]);

    const visibleCompetitions =
      staffCtx.effectiveRole === 'SUPER_ADMIN' || staffCtx.assignedEventIds.length === 0
        ? allCompetitions
        : allCompetitions.filter((c) => staffCtx.assignedEventIds.includes(c.id));

    const scopedCompetitions = visibleCompetitions.map((c) => ({
      ...c,
      startsAt: c.startsAt.toISOString(),
      endsAt: c.endsAt.toISOString(),
      isSoloOnly: !isTeamParticipationAllowedForCompetition(c),
      overrides: eventOverrides[String(c.id)] || {},
      effectiveFeatures: resolveEffectiveFeatureMap(controls, eventOverrides[String(c.id)]),
    }));

    return res.json({
      global: controls,
      effectiveGlobal: resolveEffectiveFeatureMap(controls),
      eventOverrides,
      definitions: FEATURE_CONTROL_DEFINITIONS,
      lockedSecurityControls: LOCKED_SECURITY_CONTROLS,
      updatedAt,
      updatedByEmail,
      actor: {
        effectiveRole: staffCtx.effectiveRole,
        canEditGlobal: permGlobal.canEditGlobal,
        allowedEventKeys: permEvent.allowedEventKeys,
        assignedEventIds: staffCtx.assignedEventIds,
      },
      competitions: scopedCompetitions,
      auditLogs: auditLogs.map((l) => ({
        ...l,
        createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : String(l.createdAt),
      })),
    });
  });

  // Update Global Feature Controls (Super Admin ONLY)
  router.put('/admin/feature-controls/global', requireAuth, async (req: AuthRequest, res) => {
    const mfaCheck = checkPrivilegedMfaEnforcement(req);
    if (!mfaCheck.allowed) {
      return res.status(403).json({ code: mfaCheck.code, error: mfaCheck.error });
    }
    const actor = req.dbUser!;
    const staffCtx = await loadStaffContextForUser(actor);
    const rawPatch =
      req.body && typeof req.body === 'object' && 'controls' in req.body
        ? req.body.controls
        : req.body;

    const validation = validateGlobalFeaturePatch(rawPatch);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.errors.join(' '), validationErrors: validation.errors });
    }

    const perm = evaluateFeatureControlPermission({
      staffCtx,
      scope: 'global',
      requestedKeys: Object.keys(validation.patch) as GlobalFeatureKey[],
    });
    if (!perm.allowed) {
      return res.status(403).json({ error: perm.reason || 'Super Admin privilege required.' });
    }

    const result = await saveGlobalFeatureControls({
      actorId: actor.id,
      actorEmail: actor.email,
      patch: validation.patch,
      ipAddress: req.ip,
    });

    const [eventOverrides, auditLogs] = await Promise.all([
      getStoredEventFeatureOverrides(),
      getFeatureControlAuditLogs(40),
    ]);

    const effectiveGlobal = resolveEffectiveFeatureMap(result.controls);
    broadcastPublicEvent('features:updated', {
      scope: 'global',
      changedKeys: result.changedKeys,
      updatedAt: new Date().toISOString(),
    });

    return res.json({
      ok: true,
      global: result.controls,
      effectiveGlobal,
      eventOverrides,
      changedKeys: result.changedKeys,
      auditLogs: auditLogs.map((l) => ({
        ...l,
        createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : String(l.createdAt),
      })),
    });
  });

  // Update Per-Event Feature Overrides (Super Admin / Assigned Event Head / Delegated Event Associate)
  router.put(
    '/admin/feature-controls/events/:competitionId',
    requireAuth,
    async (req: AuthRequest, res) => {
      const mfaCheck = checkPrivilegedMfaEnforcement(req);
      if (!mfaCheck.allowed) {
        return res.status(403).json({ code: mfaCheck.code, error: mfaCheck.error });
      }
      const actor = req.dbUser!;
      const competitionId = Number(req.params.competitionId);
      if (!Number.isInteger(competitionId) || competitionId <= 0) {
        return res.status(400).json({ error: 'Invalid competition ID.' });
      }

      const staffCtx = await loadStaffContextForUser(actor);
      const rawPatch =
        req.body && typeof req.body === 'object' && 'overrides' in req.body
          ? req.body.overrides
          : req.body;

      const validation = validateEventOverridePatch(rawPatch);
      if (!validation.ok) {
        return res.status(400).json({
          error: validation.errors.join(' '),
          validationErrors: validation.errors,
        });
      }

      const perm = evaluateFeatureControlPermission({
        staffCtx,
        scope: 'event',
        competitionId,
        requestedKeys: Object.keys(validation.patch) as GlobalFeatureKey[],
      });
      if (!perm.allowed) {
        return res.status(403).json({ error: perm.reason || 'Insufficient permissions for this event.' });
      }

      const [comp] = await db
        .select({ id: competitions.id, name: competitions.name, participationMode: competitions.participationMode })
        .from(competitions)
        .where(eq(competitions.id, competitionId))
        .limit(1);
      if (!comp) {
        return res.status(404).json({ error: 'Competition not found.' });
      }

      const result = await saveEventFeatureOverrides({
        actorId: actor.id,
        actorEmail: actor.email,
        competitionId,
        patch: validation.patch,
        ipAddress: req.ip,
      });

      const [{ controls }, auditLogs] = await Promise.all([
        getStoredGlobalFeatureControls(),
        getFeatureControlAuditLogs(40),
      ]);

      broadcastPublicEvent('features:updated', {
        scope: 'event',
        competitionId,
        changedKeys: result.changedKeys,
        updatedAt: new Date().toISOString(),
      });

      return res.json({
        ok: true,
        competitionId,
        overrides: result.eventOverrides,
        effectiveFeatures: resolveEffectiveFeatureMap(controls, result.eventOverrides),
        changedKeys: result.changedKeys,
        auditLogs: auditLogs.map((l) => ({
          ...l,
          createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : String(l.createdAt),
        })),
      });
    },
  );

  // Genuine Database-Backed User Activity Feed (zero fabricated records)
  router.get('/profile/activity', requireAuth, async (req: AuthRequest, res) => {
    const user = req.dbUser!;
    const featureData = await getEffectivePublicFeatureControls();
    if (!featureData.effectiveGlobal.activityFeed) {
      return res.json({ enabled: false, items: [] });
    }

    const [logins, regs, subs, earnedAchs, recentNotifs] = await Promise.all([
      db
        .select({
          id: loginHistory.id,
          status: loginHistory.status,
          createdAt: loginHistory.createdAt,
        })
        .from(loginHistory)
        .where(eq(loginHistory.userId, user.id))
        .orderBy(desc(loginHistory.createdAt))
        .limit(8),
      db
        .select({
          id: competitionRegistrations.id,
          competitionId: competitionRegistrations.competitionId,
          status: competitionRegistrations.status,
          playerId: competitionRegistrations.playerId,
          createdAt: competitionRegistrations.createdAt,
          competitionName: competitions.name,
        })
        .from(competitionRegistrations)
        .innerJoin(competitions, eq(competitions.id, competitionRegistrations.competitionId))
        .where(eq(competitionRegistrations.userId, user.id))
        .orderBy(desc(competitionRegistrations.createdAt))
        .limit(10),
      db
        .select({
          id: ctfSubmissions.id,
          challengeId: ctfSubmissions.challengeId,
          isCorrect: ctfSubmissions.isCorrect,
          pointsAwarded: ctfSubmissions.pointsAwarded,
          createdAt: ctfSubmissions.createdAt,
          challengeTitle: ctfChallenges.title,
          category: ctfChallenges.category,
        })
        .from(ctfSubmissions)
        .innerJoin(ctfChallenges, eq(ctfChallenges.id, ctfSubmissions.challengeId))
        .where(eq(ctfSubmissions.userId, user.id))
        .orderBy(desc(ctfSubmissions.createdAt))
        .limit(15),
      db
        .select({
          id: userAchievements.id,
          earnedAt: userAchievements.earnedAt,
          title: achievements.title,
          category: achievements.category,
          xpBonus: achievements.xpBonus,
        })
        .from(userAchievements)
        .innerJoin(achievements, eq(achievements.id, userAchievements.achievementId))
        .where(eq(userAchievements.userId, user.id))
        .orderBy(desc(userAchievements.earnedAt))
        .limit(10),
      db
        .select({
          id: notifications.id,
          type: notifications.type,
          title: notifications.title,
          body: notifications.body,
          isRead: notifications.isRead,
          createdAt: notifications.createdAt,
        })
        .from(notifications)
        .where(eq(notifications.userId, user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(10),
    ]);

    type ActivityItem = {
      id: string;
      type: 'login' | 'registration' | 'solve' | 'submission' | 'achievement' | 'notification';
      title: string;
      detail: string;
      status: 'success' | 'info' | 'warning';
      timestamp: string;
    };

    const items: ActivityItem[] = [];

    for (const l of logins) {
      items.push({
        id: `login:${l.id}`,
        type: 'login',
        title: l.status === 'success' ? 'Signed in to KALI3977' : 'Sign-in attempt recorded',
        detail: `Session status: ${l.status}`,
        status: l.status === 'success' ? 'info' : 'warning',
        timestamp: l.createdAt.toISOString(),
      });
    }

    for (const r of regs) {
      items.push({
        id: `reg:${r.id}`,
        type: 'registration',
        title: `Registered for ${r.competitionName}`,
        detail: `Solo Player ID ${r.playerId} · Status: ${r.status.replace(/_/g, ' ')}`,
        status: 'success',
        timestamp: r.createdAt.toISOString(),
      });
    }

    for (const s of subs) {
      items.push({
        id: `sub:${s.id}`,
        type: s.isCorrect ? 'solve' : 'submission',
        title: s.isCorrect
          ? `Solved ${s.challengeTitle} (+${s.pointsAwarded} pts)`
          : `Attempted ${s.challengeTitle}`,
        detail: `${s.category} · ${s.isCorrect ? 'Verified flag' : 'Incorrect submission'}`,
        status: s.isCorrect ? 'success' : 'info',
        timestamp: s.createdAt.toISOString(),
      });
    }

    for (const a of earnedAchs) {
      items.push({
        id: `ach:${a.id}`,
        type: 'achievement',
        title: `Unlocked badge: ${a.title}`,
        detail: `${a.category} · +${a.xpBonus} XP`,
        status: 'success',
        timestamp: a.earnedAt.toISOString(),
      });
    }

    for (const n of recentNotifs) {
      items.push({
        id: `notif:${n.id}`,
        type: 'notification',
        title: n.title,
        detail: n.body,
        status: n.type.includes('alert') || n.type.includes('warning') ? 'warning' : 'info',
        timestamp: n.createdAt.toISOString(),
      });
    }

    items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return res.json({
      enabled: true,
      items: items.slice(0, 40),
    });
  });

  // Unified Competition Discovery API (strictly preserves CYBER WAR visibility & Solo Only rules)
  router.get('/competitions/discovery', optionalAuth, requireSectionEnabled('tournaments'), async (req: AuthRequest, res) => {
    const now = new Date();
    const featureData = await getEffectivePublicFeatureControls();
    const actor = req.dbUser;
    const isStaff = actor ? (await loadStaffContextForUser(actor)).isActive : false;

    const [allComps, allTournaments, regCountsRaw, myRegs] = await Promise.all([
      db.select().from(competitions).orderBy(desc(competitions.startsAt)),
      db.select().from(tournaments).orderBy(desc(tournaments.startsAt)),
      db
        .select({
          competitionId: competitionRegistrations.competitionId,
          count: sql<number>`count(*)::int`,
        })
        .from(competitionRegistrations)
        .groupBy(competitionRegistrations.competitionId),
      actor
        ? db
            .select({
              competitionId: competitionRegistrations.competitionId,
              status: competitionRegistrations.status,
              playerId: competitionRegistrations.playerId,
            })
            .from(competitionRegistrations)
            .where(eq(competitionRegistrations.userId, actor.id))
        : Promise.resolve([]),
    ]);

    const regCountMap = new Map(regCountsRaw.map((r) => [r.competitionId, r.count]));
    const myRegMap = new Map(myRegs.map((r) => [r.competitionId, r]));

    const visibleCompetitions = allComps
      .filter((c) => {
        if (isStaff) return true;
        const regStatus = normalizeRegistrationStatus(c.registrationStatus, c.registrationOpen);
        const visible = isEventVisibleToParticipant({
          registrationStatus: regStatus,
          registrationOpen: c.registrationOpen,
          lifecycleState: c.lifecycleState,
          isRegisteredParticipant: myRegMap.has(c.id),
          isStaff,
        });
        return visible && c.visibility !== 'private';
      })
      .map((c) => {
        const regStatus = normalizeRegistrationStatus(c.registrationStatus, c.registrationOpen);
        const badge = resolveRegistrationStatusBadge(regStatus);
        const accessWindow = evaluateCompetitionAccessWindow({
          now,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          registrationOpensAt: c.registrationOpensAt,
          registrationDeadline: c.registrationDeadline,
          timezone: c.timezone,
          registrationOpen: c.registrationOpen,
          registrationStatus: regStatus,
          lifecycleState: c.lifecycleState,
          status: c.status,
          archivedAt: c.archivedAt,
          submissionsDisabled: c.submissionsDisabled,
          isStaff,
        });
        const isSoloOnly = !isTeamParticipationAllowedForCompetition(c);
        const effectiveFeatures = resolveEffectiveFeatureMap(
          featureData.global,
          featureData.eventOverrides[String(c.id)],
        );

        let discoveryStatus: 'registration_open' | 'upcoming' | 'live' | 'completed' = 'upcoming';
        if (['Ended', 'Completed', 'Archived'].includes(c.lifecycleState) || accessWindow.isPastDeadline) {
          discoveryStatus = 'completed';
        } else if (c.lifecycleState === 'Live' || (!accessWindow.isBeforeStart && !accessWindow.isPastDeadline)) {
          discoveryStatus = 'live';
        } else if (regStatus === 'open' || regStatus === 'reopened') {
          discoveryStatus = 'registration_open';
        }

        return {
          id: c.id,
          source: 'competition' as const,
          slug: c.slug,
          eventCode: c.eventCode,
          name: c.name,
          description: c.description,
          participationMode: isSoloOnly ? 'solo_only' : c.participationMode,
          isSoloOnly,
          lifecycleState: c.lifecycleState,
          discoveryStatus,
          registrationStatus: regStatus,
          registrationBadgeLabel: badge.label,
          registeredCount: regCountMap.get(c.id) || 0,
          totalCapacity: c.totalCapacity,
          difficulty: c.difficulty,
          startsAt: c.startsAt.toISOString(),
          endsAt: c.endsAt.toISOString(),
          registrationOpensAt: c.registrationOpensAt ? c.registrationOpensAt.toISOString() : null,
          registrationDeadline: c.registrationDeadline ? c.registrationDeadline.toISOString() : null,
          durationMinutes: c.durationMinutes,
          timezone: c.timezone,
          rulesPreview: c.rulesText ? c.rulesText.slice(0, 260) : '',
          myRegistration: myRegMap.get(c.id) || null,
          resultsPublished: c.resultsPublished,
          effectiveFeatures,
        };
      });

    const visibleTournaments = allTournaments.map((t) => {
      let discoveryStatus: 'registration_open' | 'upcoming' | 'live' | 'completed' = 'upcoming';
      const st = (t.status || '').toLowerCase();
      if (st.includes('completed') || st.includes('ended')) discoveryStatus = 'completed';
      else if (st.includes('active') || st.includes('live')) discoveryStatus = 'live';
      else if (st.includes('open') || st.includes('registration')) discoveryStatus = 'registration_open';

      return {
        id: t.id,
        source: 'tournament' as const,
        name: t.name,
        description: t.description || '',
        format: t.format,
        recurrence: t.recurrence,
        participationMode: 'team' as const,
        isSoloOnly: false,
        status: t.status,
        discoveryStatus,
        maxTeams: t.maxTeams,
        teamSize: t.teamSize,
        startsAt: t.startsAt.toISOString(),
        registrationDeadline: t.registrationDeadline ? t.registrationDeadline.toISOString() : null,
      };
    });

    return res.json({
      serverNow: now.toISOString(),
      discoveryEnabled: featureData.effectiveGlobal.competitionDiscoveryPage,
      soloEvents: visibleCompetitions,
      teamEvents: visibleTournaments,
    });
  });

  // Privacy-Safe Competition Activity Feed, Server-Verified Achievements, Milestones & Results Summary
  router.get('/cyber-war/events/:id/engagement', optionalAuth, async (req: AuthRequest, res) => {
    const competitionId = Number(req.params.id);
    if (!Number.isInteger(competitionId) || competitionId <= 0) {
      return res.status(400).json({ error: 'Invalid competition ID.' });
    }

    const [event] = await db
      .select()
      .from(competitions)
      .where(eq(competitions.id, competitionId))
      .limit(1);
    if (!event) {
      return res.status(404).json({ error: 'Competition not found.' });
    }

    const actor = req.dbUser;
    const isStaff = actor ? (await loadStaffContextForUser(actor)).isActive : false;
    const [myReg] = actor
      ? await db
          .select()
          .from(competitionRegistrations)
          .where(
            and(
              eq(competitionRegistrations.competitionId, competitionId),
              eq(competitionRegistrations.userId, actor.id),
            ),
          )
          .limit(1)
      : [];

    const regStatus = normalizeRegistrationStatus(event.registrationStatus, event.registrationOpen);
    if (
      !isStaff &&
      !isEventVisibleToParticipant({
        registrationStatus: regStatus,
        registrationOpen: event.registrationOpen,
        lifecycleState: event.lifecycleState,
        isRegisteredParticipant: Boolean(myReg),
        isStaff,
      })
    ) {
      return res.status(404).json({ error: 'Competition not found.' });
    }

    const featureData = await getEffectivePublicFeatureControls();
    const effective = resolveEffectiveFeatureMap(
      featureData.global,
      featureData.eventOverrides[String(competitionId)],
    );

    const [allRegs, allSubs, announcements, scoreEvents, eventChallenges, userCerts] = await Promise.all([
      db
        .select({
          userId: competitionRegistrations.userId,
          playerId: competitionRegistrations.playerId,
          status: competitionRegistrations.status,
          username: users.username,
        })
        .from(competitionRegistrations)
        .innerJoin(users, eq(users.id, competitionRegistrations.userId))
        .where(eq(competitionRegistrations.competitionId, competitionId)),
      db
        .select({
          id: ctfSubmissions.id,
          userId: ctfSubmissions.userId,
          challengeId: ctfSubmissions.challengeId,
          isCorrect: ctfSubmissions.isCorrect,
          pointsAwarded: ctfSubmissions.pointsAwarded,
          createdAt: ctfSubmissions.createdAt,
          username: users.username,
          challengeTitle: ctfChallenges.title,
          category: ctfChallenges.category,
        })
        .from(ctfSubmissions)
        .innerJoin(users, eq(users.id, ctfSubmissions.userId))
        .innerJoin(ctfChallenges, eq(ctfChallenges.id, ctfSubmissions.challengeId))
        .where(eq(ctfSubmissions.competitionId, competitionId))
        .orderBy(desc(ctfSubmissions.createdAt))
        .limit(400),
      db
        .select({
          id: competitionAnnouncements.id,
          priority: competitionAnnouncements.priority,
          title: competitionAnnouncements.title,
          body: competitionAnnouncements.body,
          createdAt: competitionAnnouncements.createdAt,
        })
        .from(competitionAnnouncements)
        .where(eq(competitionAnnouncements.competitionId, competitionId))
        .orderBy(desc(competitionAnnouncements.createdAt))
        .limit(20),
      db
        .select({
          userId: competitionScoreEvents.userId,
          pointsDelta: competitionScoreEvents.pointsDelta,
          createdAt: competitionScoreEvents.createdAt,
        })
        .from(competitionScoreEvents)
        .where(eq(competitionScoreEvents.competitionId, competitionId)),
      db
        .select({
          id: ctfChallenges.id,
          title: ctfChallenges.title,
          category: ctfChallenges.category,
          basePoints: ctfChallenges.basePoints,
        })
        .from(ctfChallenges)
        .where(eq(ctfChallenges.competitionId, competitionId)),
      actor
        ? db
            .select({
              id: certificates.id,
              verificationId: certificates.verificationId,
              title: certificates.title,
              issuedAt: certificates.issuedAt,
            })
            .from(certificates)
            .where(and(eq(certificates.userId, actor.id), eq(certificates.sourceId, competitionId)))
        : Promise.resolve([]),
    ]);

    // Aggregate standings for rank & results summary (Top-10 privacy preserved)
    const totalsByUser = new Map<number, { score: number; solves: number; lastAt: number }>();
    for (const r of allRegs) {
      totalsByUser.set(r.userId, { score: 0, solves: 0, lastAt: 0 });
    }
    for (const se of scoreEvents) {
      const cur = totalsByUser.get(se.userId) || { score: 0, solves: 0, lastAt: 0 };
      cur.score += se.pointsDelta;
      const ts = se.createdAt.getTime();
      if (ts > cur.lastAt) cur.lastAt = ts;
      totalsByUser.set(se.userId, cur);
    }
    const solvedByUserChallenge = new Set<string>();
    const solvesPerChallenge = new Map<number, number>();
    for (const s of allSubs) {
      if (!s.isCorrect) continue;
      const k = `${s.userId}:${s.challengeId}`;
      if (!solvedByUserChallenge.has(k)) {
        solvedByUserChallenge.add(k);
        const cur = totalsByUser.get(s.userId) || { score: 0, solves: 0, lastAt: 0 };
        cur.solves += 1;
        totalsByUser.set(s.userId, cur);
        solvesPerChallenge.set(s.challengeId, (solvesPerChallenge.get(s.challengeId) || 0) + 1);
      }
    }

    const regByUser = new Map(allRegs.map((r) => [r.userId, r]));
    const ranked = Array.from(totalsByUser.entries())
      .map(([userId, st]) => ({
        userId,
        username: regByUser.get(userId)?.username || `player-${userId}`,
        playerId: regByUser.get(userId)?.playerId || 'CW-SOLO',
        score: st.score,
        solves: st.solves,
        lastAt: st.lastAt,
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.solves !== a.solves) return b.solves - a.solves;
        return a.lastAt - b.lastAt;
      });

    const myRankIndex = actor ? ranked.findIndex((r) => r.userId === actor.id) : -1;
    const myRank = myRankIndex >= 0 ? myRankIndex + 1 : null;

    // Privacy-safe competition activity feed (NO flags, NO answers, NO private PII)
    const correctSubsAsc = allSubs
      .filter((s) => s.isCorrect)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const firstBlood = correctSubsAsc[0] || null;

    const activityFeed: Array<{
      id: string;
      kind: 'solve' | 'announcement';
      title: string;
      detail: string;
      timestamp: string;
      priority?: string;
    }> = [];

    if (effective.competitionActivityFeed) {
      for (const s of allSubs.filter((x) => x.isCorrect).slice(0, 20)) {
        activityFeed.push({
          id: `solve:${s.id}`,
          kind: 'solve',
          title: `${s.username} solved ${s.challengeTitle}`,
          detail: `${s.category} · +${s.pointsAwarded} pts`,
          timestamp: s.createdAt.toISOString(),
        });
      }
      if (effective.eventAnnouncements) {
        for (const a of announcements.slice(0, 10)) {
          activityFeed.push({
            id: `ann:${a.id}`,
            kind: 'announcement',
            title: a.title,
            detail: a.body,
            priority: a.priority,
            timestamp: a.createdAt.toISOString(),
          });
        }
      }
      activityFeed.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }

    const milestones = effective.eventMilestones
      ? computeEventMilestones({
          startsAt: event.startsAt.toISOString(),
          endsAt: event.endsAt.toISOString(),
          firstBloodAt: firstBlood ? firstBlood.createdAt.toISOString() : null,
          firstBloodUsername: firstBlood ? firstBlood.username : null,
          totalSolves: solvedByUserChallenge.size,
          lifecycleState: event.lifecycleState,
        })
      : [];

    const badges =
      effective.achievementSystem && actor
        ? computeCompetitionAchievements({
            userId: actor.id,
            eventStartsAt: event.startsAt.toISOString(),
            lifecycleState: event.lifecycleState,
            userRank: myRank,
            totalParticipants: allRegs.length,
            allEventSubmissions: allSubs.map((s) => ({
              userId: s.userId,
              challengeId: s.challengeId,
              isCorrect: s.isCorrect,
              createdAt: s.createdAt.toISOString(),
            })),
          })
        : [];

    const isFinalized =
      Boolean(event.resultsPublished) ||
      event.lifecycleState === 'Completed' ||
      event.lifecycleState === 'Archived';

    const resultsSummary = effective.competitionResultsPage
      ? {
          status: isFinalized ? ('finalized' as const) : ('provisional' as const),
          lifecycleState: event.lifecycleState,
          resultsPublished: event.resultsPublished,
          totalParticipants: allRegs.length,
          totalChallenges: eventChallenges.length,
          totalVerifiedSolves: solvedByUserChallenge.size,
          winners: ranked.slice(0, 3).map((w, idx) => ({
            rank: idx + 1,
            username: w.username,
            playerId: w.playerId,
            score: w.score,
            solves: w.solves,
          })),
          challengeStats: eventChallenges.map((ch) => ({
            id: ch.id,
            title: ch.title,
            category: ch.category,
            basePoints: ch.basePoints,
            solveCount: solvesPerChallenge.get(ch.id) || 0,
            completionPct:
              allRegs.length > 0
                ? Math.round(((solvesPerChallenge.get(ch.id) || 0) / allRegs.length) * 100)
                : 0,
          })),
          mySummary: actor && myReg
            ? {
                rank: myRank,
                score: totalsByUser.get(actor.id)?.score ?? 0,
                solves: totalsByUser.get(actor.id)?.solves ?? 0,
                certificates: userCerts.map((c) => ({
                  ...c,
                  issuedAt: c.issuedAt.toISOString(),
                })),
              }
            : null,
        }
      : null;

    return res.json({
      competitionId,
      serverNow: new Date().toISOString(),
      effectiveFeatures: effective,
      activityFeed: activityFeed.slice(0, 25),
      milestones,
      achievements: badges,
      resultsSummary,
    });
  });

  return router;
}
