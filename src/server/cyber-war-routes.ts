import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import JSZip from 'jszip';
import { db } from '../db/index.ts';
import {
  auditLogs,
  challengeTestRuns,
  challengeVersions,
  competitionAnnouncements,
  competitionCategories,
  competitionHintUnlocks,
  competitionIncidents,
  competitionRegistrations,
  competitionReports,
  competitionScheduleHistory,
  competitions,
  competitionScoreEvents,
  competitionTemplates,
  competitionVersions,
  ctfChallenges,
  ctfSubmissions,
  dataCleanupAudits,
  notifications,
  participantChallengeInstances,
  rooms,
  staffHandovers,
  staffMemberships,
  systemBackupChecks,
  userSessions,
  users,
  type ChallengeObjectiveSpec,
  type CompetitionScheduleSnapshot,
  type CyberWarRegistrationConfig,
  type CyberWarRulesHistoryEntry,
  type CyberWarScoringConfig,
  DEFAULT_CYBER_WAR_REGISTRATION_CONFIG,
} from '../db/schema.ts';
import {
  checkPrivilegedMfaEnforcement,
  optionalAuth,
  requireAuth,
  type AuthRequest,
  type DbUser,
} from '../middleware/auth.ts';
import { requireSectionEnabled } from '../middleware/section-guard.ts';
import {
  canViewPlayerPii,
  sanitizePublicDisplayName,
  sanitizePublicHandle,
} from '../lib/domain/player-privacy.ts';
import { evaluateCyberWarHintAccess } from '../lib/domain/ctf-security-helpers.ts';
import {
  logStructuredError,
  parsePositiveIntId,
  patchRouterAsyncErrors,
  sanitizeChallengeForAdminApi,
  TtlResponseCache,
  validateAndExtractChallengeZip,
} from '../lib/domain/security-hardening.ts';
import {
  broadcastCyberWarPublicEvent,
  broadcastCyberWarStaffEvent,
  broadcastUserNotification,
  disconnectUserSockets,
} from './realtime.ts';
import {
  dispatchCyberWarEventNotifications,
  reconcileAllCyberWarEvents,
  reconcileSingleCyberWarEvent,
} from './cyber-war-scheduler.ts';
import { getExternalRunnerConfigStatus } from './lab-runner-client.ts';
import { generateAiAssistedChallengeDraft } from './cyber-war-ai.ts';
import {
  CYBER_WAR_REPORT_TYPES,
  serializeReportToCsv,
  serializeReportToPdfBuffer,
  serializeReportToXlsxBuffer,
  type CyberWarReportType,
  type ExportFormat,
  type StructuredReportPayload,
} from './cyber-war-exports.ts';
import {
  canAssignStaffRole,
  canDelegatePermissions,
  canStaffReviewIncident,
  CYBER_WAR_EXPLICITLY_DELEGATABLE_CAPABILITIES,
  evaluateEmergencyPauseEffect,
  hasCyberWarCapability,
  resolveEffectiveStaffRole,
  type CyberWarCapability,
  type CyberWarInternalRole,
  type EffectiveStaffContext,
} from '../lib/domain/cyber-war-rbac.ts';
import {
  aggregateParticipantScores,
  computeHintPenaltyPoints,
  rankSoloParticipants,
  sanitizeSoloLeaderboard,
} from '../lib/domain/cyber-war-scoring.ts';
import {
  buildParticipantEvidenceVariant,
  canTransitionChallengeLifecycle,
  CYBER_WAR_DIFFICULTIES,
  CYBER_WAR_POOLS,
  deriveParticipantFlag,
  deriveParticipantSeed,
  evaluateChallengeTestHarness,
  validateImportedChallengeManifest,
  type ChallengeLifecycleState,
  type CyberWarDifficulty,
  type CyberWarPool,
} from '../lib/domain/cyber-war-challenges.ts';
import {
  buildCompetitionValidationChecklist,
  COMPETITION_LIFECYCLE_STATES,
  computeParticipantTimeMetrics,
  computeVersionDiff,
  DEFAULT_EVENT_TIMEZONE,
  evaluateCompetitionAccessWindow,
  evaluateRetentionCleanupEligibility,
  formatScheduleTimestamp,
  isEventVisibleToParticipant,
  mergeIdempotentProgressCheckpoint,
  normalizeRegistrationConfig,
  normalizeRegistrationStatus,
  REGISTRATION_STATUSES,
  resolveRegistrationStatusBadge,
  validateCompetitionLifecycleTransition,
  validateCompetitionScheduleUpdate,
  validateRegistrationSubmission,
  type CompetitionLifecycleState,
  type RegistrationStatus,
} from '../lib/domain/cyber-war-lifecycle.ts';
import {
  constantTimeEqualString,
  detectSuspiciousInput,
  generateSecureCode,
  hashFlag,
  maskFlag,
  sanitizeText,
  validateCustomRoomCode,
  verifyFlagConstantTime,
} from '../lib/domain/security.ts';
import { checkUserAndIpRateLimit, getTrustedClientIp } from './rate-limit-store.ts';
import { flagSubmitBodySchema, validateBody } from './validation.ts';
const cwExportCache = new TtlResponseCache<{
  contentType: string;
  disposition: string;
  body: string | Buffer;
}>(48, 15_000);

async function getUserStaffContext(user: DbUser): Promise<EffectiveStaffContext> {
  const [membership] = await db
    .select()
    .from(staffMemberships)
    .where(eq(staffMemberships.userId, user.id))
    .limit(1);

  return resolveEffectiveStaffRole({
    platformRole: user.role,
    isSuspended: user.isSuspended,
    isBanned: user.isBanned,
    staffMembership: membership ?? null,
  });
}

async function writeCwAudit(params: {
  actorId: number | null;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  competitionId?: number | null;
  previousStateJson?: Record<string, unknown> | null;
  newStateJson?: Record<string, unknown> | null;
  ipAddress?: string;
}) {
  await db.insert(auditLogs).values({
    actorId: params.actorId,
    actorEmail: params.actorEmail ?? null,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    competitionId: params.competitionId ?? null,
    previousStateJson: params.previousStateJson ?? null,
    newStateJson: params.newStateJson ?? null,
    ipAddress: params.ipAddress ?? null,
  });
}

function generatePlayerId(competitionId: number): string {
  const num = crypto.randomInt(1000, 9999);
  const tag = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CW-${competitionId}-${num}${tag}`;
}

function generateIncidentCode(): string {
  return `INC-CW-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function computeLeaderboardSnapshot(competitionId: number) {
  const [comp] = await db
    .select()
    .from(competitions)
    .where(eq(competitions.id, competitionId))
    .limit(1);

  if (!comp) return null;

  const [regs, events, challs] = await Promise.all([
    db
      .select({
        userId: competitionRegistrations.userId,
        playerId: competitionRegistrations.playerId,
        registrationStatus: competitionRegistrations.status,
        registeredAt: competitionRegistrations.createdAt,
        username: users.username,
      })
      .from(competitionRegistrations)
      .innerJoin(users, eq(competitionRegistrations.userId, users.id))
      .where(eq(competitionRegistrations.competitionId, competitionId)),
    db
      .select({
        id: competitionScoreEvents.id,
        userId: competitionScoreEvents.userId,
        challengeId: competitionScoreEvents.challengeId,
        objectiveId: competitionScoreEvents.objectiveId,
        eventType: competitionScoreEvents.eventType,
        pointsDelta: competitionScoreEvents.pointsDelta,
        createdAt: competitionScoreEvents.createdAt,
      })
      .from(competitionScoreEvents)
      .where(eq(competitionScoreEvents.competitionId, competitionId)),
    db
      .select({
        id: ctfChallenges.id,
        isAdvanced: ctfChallenges.isAdvanced,
        cyberWarDifficulty: ctfChallenges.cyberWarDifficulty,
        isTieBreaker: ctfChallenges.isTieBreaker,
      })
      .from(ctfChallenges)
      .where(eq(ctfChallenges.competitionId, competitionId)),
  ]);

  const challengesById = new Map(challs.map((c) => [c.id, c]));
  const aggregated = aggregateParticipantScores({
    participants: regs,
    events,
    challengesById,
    tieBreakChallengeId: comp.scoringConfigJson?.tieBreakChallengeId ?? null,
  });

  const ranked = rankSoloParticipants(aggregated);
  return { comp, ranked };
}

async function buildCyberWarReportData(
  competitionId: number,
  reportType: CyberWarReportType,
): Promise<StructuredReportPayload | null> {
  const needsRanking =
    reportType === 'full_competition' ||
    reportType === 'individual_player' ||
    reportType === 'skill_rating';
  const needsChallenges =
    needsRanking || reportType === 'challenge_analysis';
  const needsSubs =
    reportType === 'full_competition' ||
    reportType === 'challenge_analysis' ||
    reportType === 'submission_verification' ||
    reportType === 'security_integrity';
  const needsIncidents =
    reportType === 'full_competition' || reportType === 'security_integrity';
  const needsScoreEvents =
    needsRanking || reportType === 'submission_verification';
  const needsStaff = reportType === 'staff_activity';

  const [compRows, regs, challs, subs, incidents, scoreEvents, staffRows, handoverRows] =
    await Promise.all([
      db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1),
      needsRanking
        ? db
            .select({
              reg: competitionRegistrations,
              username: users.username,
              email: users.email,
            })
            .from(competitionRegistrations)
            .innerJoin(users, eq(competitionRegistrations.userId, users.id))
            .where(eq(competitionRegistrations.competitionId, competitionId))
        : Promise.resolve([]),
      needsChallenges
        ? db.select().from(ctfChallenges).where(eq(ctfChallenges.competitionId, competitionId))
        : Promise.resolve([]),
      needsSubs
        ? db
            .select({
              sub: ctfSubmissions,
              username: users.username,
              challengeTitle: ctfChallenges.title,
            })
            .from(ctfSubmissions)
            .innerJoin(users, eq(ctfSubmissions.userId, users.id))
            .innerJoin(ctfChallenges, eq(ctfSubmissions.challengeId, ctfChallenges.id))
            .where(eq(ctfSubmissions.competitionId, competitionId))
            .orderBy(desc(ctfSubmissions.createdAt))
        : Promise.resolve([]),
      needsIncidents
        ? db
            .select()
            .from(competitionIncidents)
            .where(eq(competitionIncidents.competitionId, competitionId))
        : Promise.resolve([]),
      needsScoreEvents
        ? db
            .select({
              id: competitionScoreEvents.id,
              userId: competitionScoreEvents.userId,
              challengeId: competitionScoreEvents.challengeId,
              objectiveId: competitionScoreEvents.objectiveId,
              eventType: competitionScoreEvents.eventType,
              pointsDelta: competitionScoreEvents.pointsDelta,
              createdAt: competitionScoreEvents.createdAt,
            })
            .from(competitionScoreEvents)
            .where(eq(competitionScoreEvents.competitionId, competitionId))
        : Promise.resolve([]),
      needsStaff
        ? db
            .select({
              staff: staffMemberships,
              username: users.username,
              email: users.email,
            })
            .from(staffMemberships)
            .innerJoin(users, eq(staffMemberships.userId, users.id))
        : Promise.resolve([]),
      needsStaff
        ? db
            .select()
            .from(staffHandovers)
            .where(eq(staffHandovers.competitionId, competitionId))
        : Promise.resolve([]),
    ]);

  const comp = compRows[0];
  if (!comp) return null;

  const ranked = needsRanking
    ? rankSoloParticipants(
        aggregateParticipantScores({
          participants: regs.map((r) => ({
            userId: r.reg.userId,
            playerId: r.reg.playerId,
            registrationStatus: r.reg.status,
            registeredAt: r.reg.createdAt,
            username: r.username,
          })),
          events: scoreEvents,
          challengesById: new Map(
            challs.map((c) => [
              c.id,
              {
                id: c.id,
                isAdvanced: c.isAdvanced,
                cyberWarDifficulty: c.cyberWarDifficulty,
                isTieBreaker: c.isTieBreaker,
              },
            ]),
          ),
          tieBreakChallengeId: comp.scoringConfigJson?.tieBreakChallengeId ?? null,
        }),
      )
    : [];

  const regByUserId = new Map(regs.map((r) => [r.reg.userId, r]));
  const generatedAt = new Date().toISOString();
  const eventCode = comp.eventCode || `EVT-${comp.id}`;

  switch (reportType) {
    case 'full_competition': {
      return {
        reportType,
        title: 'Full CYBER WAR Competition Summary Report',
        competitionName: comp.name,
        eventCode,
        generatedAt,
        columns: ['rank', 'playerId', 'username', 'score', 'solvedCount', 'advancedSolvedCount', 'tieBreakScore', 'status'],
        rows: ranked.map((r) => ({
          rank: r.rank,
          playerId: r.playerId,
          username: r.username,
          score: r.score,
          solvedCount: r.solvedCount,
          advancedSolvedCount: r.advancedSolvedCount,
          tieBreakScore: r.tieBreakChallengeScore,
          status: regByUserId.get(r.userId)?.reg.status ?? 'registered',
        })),
        summaryMetrics: {
          lifecycleState: comp.lifecycleState,
          participationMode: comp.participationMode,
          registeredParticipants: regs.length,
          totalCapacity: comp.totalCapacity,
          challengesCount: challs.length,
          totalSubmissions: subs.length,
          correctSolves: subs.filter((s) => s.sub.isCorrect).length,
          openIncidents: incidents.filter((i) => !['resolved', 'dismissed'].includes(i.status)).length,
        },
      };
    }

    case 'individual_player': {
      return {
        reportType,
        title: 'Individual Solo Participant Performance Report',
        competitionName: comp.name,
        eventCode,
        generatedAt,
        columns: ['playerId', 'username', 'rank', 'score', 'solvedCount', 'measuredActiveMinutes', 'status', 'joinedAt'],
        rows: ranked.map((r) => {
          const info = regByUserId.get(r.userId);
          return {
            playerId: r.playerId,
            username: r.username,
            rank: r.rank,
            score: r.score,
            solvedCount: r.solvedCount,
            measuredActiveMinutes: Math.round(((info?.reg.totalMeasuredActiveMs ?? 0) / 60000) * 10) / 10,
            status: info?.reg.status ?? 'registered',
            joinedAt: info?.reg.createdAt ? info.reg.createdAt.toISOString() : '',
          };
        }),
        summaryMetrics: {
          totalPlayers: ranked.length,
          averageScore:
            ranked.length > 0
              ? Math.round(ranked.reduce((a, b) => a + b.score, 0) / ranked.length)
              : 0,
        },
      };
    }

    case 'challenge_analysis': {
      return {
        reportType,
        title: 'Challenge Pool & Difficulty Analysis Report',
        competitionName: comp.name,
        eventCode,
        generatedAt,
        columns: ['slug', 'title', 'pool', 'category', 'difficulty', 'basePoints', 'solveCount', 'attempts', 'lifecycleState'],
        rows: challs.map((c) => ({
          slug: c.slug,
          title: c.title,
          pool: c.pool,
          category: c.category,
          difficulty: c.cyberWarDifficulty || c.difficulty,
          basePoints: c.basePoints,
          solveCount: c.solveCount,
          attempts: subs.filter((s) => s.sub.challengeId === c.id).length,
          lifecycleState: c.lifecycleState,
        })),
        summaryMetrics: {
          totalChallenges: challs.length,
          publishedChallenges: challs.filter((c) => c.published).length,
          aiAssistedDrafts: challs.filter((c) => c.aiAssistedDraft).length,
        },
      };
    }

    case 'submission_verification': {
      return {
        reportType,
        title: 'Submission Verification & Score Ledger Trail',
        competitionName: comp.name,
        eventCode,
        generatedAt,
        columns: ['submissionId', 'username', 'challengeTitle', 'isCorrect', 'pointsAwarded', 'suspicionScore', 'maskedFlag', 'submittedAt'],
        rows: subs.slice(0, 500).map((s) => ({
          submissionId: s.sub.id,
          username: s.username,
          challengeTitle: s.challengeTitle,
          isCorrect: s.sub.isCorrect,
          pointsAwarded: s.sub.pointsAwarded,
          suspicionScore: s.sub.suspicionScore,
          maskedFlag: s.sub.submittedFlagMasked,
          submittedAt: s.sub.createdAt.toISOString(),
        })),
        summaryMetrics: {
          totalSubmissions: subs.length,
          verifiedCorrect: subs.filter((s) => s.sub.isCorrect).length,
          ledgerEventsCount: scoreEvents.length,
        },
      };
    }

    case 'security_integrity': {
      return {
        reportType,
        title: 'Security Integrity, Incidents & Legal Hold Report',
        competitionName: comp.name,
        eventCode,
        generatedAt,
        columns: ['incidentCode', 'category', 'severity', 'status', 'legalHold', 'title', 'createdAt'],
        rows: incidents.map((i) => ({
          incidentCode: i.incidentCode,
          category: i.category,
          severity: i.severity,
          status: i.status,
          legalHold: i.legalHold,
          title: i.title,
          createdAt: i.createdAt.toISOString(),
        })),
        summaryMetrics: {
          totalIncidents: incidents.length,
          legalHoldCount: incidents.filter((i) => i.legalHold).length,
          flaggedSubmissions: subs.filter((s) => s.sub.suspicionScore > 0).length,
          autoDisqualifications: 0,
        },
      };
    }

    case 'staff_activity': {
      return {
        reportType,
        title: 'Staff Hierarchy, Assignments & Shift Handover Report',
        competitionName: comp.name,
        eventCode,
        generatedAt,
        columns: ['staffCode', 'username', 'internalRole', 'status', 'assignedEventsCount', 'updatedAt'],
        rows: staffRows.map((sr) => ({
          staffCode: sr.staff.staffCode,
          username: sr.username,
          internalRole: sr.staff.internalRole,
          status: sr.staff.status,
          assignedEventsCount: Array.isArray(sr.staff.assignedEventIdsJson)
            ? sr.staff.assignedEventIdsJson.length
            : 0,
          updatedAt: sr.staff.updatedAt.toISOString(),
        })),
        summaryMetrics: {
          activeStaffCount: staffRows.filter((s) => s.staff.status === 'Active').length,
          handoversLogged: handoverRows.length,
        },
      };
    }

    case 'skill_rating': {
      const tiers = ranked.map((r) => {
        const tier =
          r.score >= 1200
            ? 'Elite Tier'
            : r.score >= 700
              ? 'Specialist Tier'
              : r.score >= 300
                ? 'Operator Tier'
                : 'Initiate Tier';
        return {
          playerId: r.playerId,
          username: r.username,
          rank: r.rank,
          score: r.score,
          advancedSolvedCount: r.advancedSolvedCount,
          performanceRating: tier,
        };
      });
      return {
        reportType,
        title: 'Solo Participant Skill Rating Breakdown',
        competitionName: comp.name,
        eventCode,
        generatedAt,
        columns: ['playerId', 'username', 'rank', 'score', 'advancedSolvedCount', 'performanceRating'],
        rows: tiers,
        summaryMetrics: {
          evaluatedParticipants: tiers.length,
          eliteTierCount: tiers.filter((t) => t.performanceRating === 'Elite Tier').length,
        },
      };
    }
  }
}

export function createCyberWarRouter(): Router {
  const router = patchRouterAsyncErrors(Router());
  router.use(optionalAuth, requireSectionEnabled('tournaments'));

  // =========================================================================
  // PUBLIC & SOLO PARTICIPANT ENDPOINTS (/api/cyber-war/*)
  // =========================================================================

  router.get('/events', optionalAuth, async (req: AuthRequest, res) => {
    await reconcileAllCyberWarEvents();

    const soloComps = await db
      .select()
      .from(competitions)
      .where(eq(competitions.participationMode, 'solo_only'))
      .orderBy(desc(competitions.startsAt));

    let isStaff = false;
    if (req.dbUser) {
      const ctx = await getUserStaffContext(req.dbUser);
      isStaff = ctx.isActive && ctx.effectiveRole !== 'NONE';
    }

    const compIds = soloComps.map((c) => c.id);
    const [regCounts, userRegs] = await Promise.all([
      compIds.length > 0
        ? db
            .select({
              competitionId: competitionRegistrations.competitionId,
              count: sql<number>`count(*)::int`,
            })
            .from(competitionRegistrations)
            .where(inArray(competitionRegistrations.competitionId, compIds))
            .groupBy(competitionRegistrations.competitionId)
        : Promise.resolve([]),
      req.dbUser && compIds.length > 0
        ? db
            .select()
            .from(competitionRegistrations)
            .where(
              and(
                inArray(competitionRegistrations.competitionId, compIds),
                eq(competitionRegistrations.userId, req.dbUser.id),
              ),
            )
        : Promise.resolve([]),
    ]);

    const countMap = new Map(regCounts.map((r) => [r.competitionId, r.count]));
    const myRegMap = new Map(userRegs.map((r) => [r.competitionId, r]));

    const visibleComps = soloComps.filter((c) =>
      isEventVisibleToParticipant({
        registrationStatus: c.registrationStatus,
        registrationOpen: c.registrationOpen,
        lifecycleState: c.lifecycleState,
        isRegisteredParticipant: myRegMap.has(c.id),
        isStaff,
      }),
    );

    res.json({
      events: visibleComps.map((c) => {
        const regStatus = normalizeRegistrationStatus(c.registrationStatus, c.registrationOpen);
        const regBadge = resolveRegistrationStatusBadge(regStatus);
        const myReg = myRegMap.get(c.id);
        return {
          id: c.id,
          slug: c.slug,
          eventCode: c.eventCode,
          name: c.name,
          description: c.description,
          instructions: c.instructions,
          participationMode: c.participationMode,
          lifecycleState: c.lifecycleState,
          status: c.status,
          totalCapacity: c.totalCapacity,
          registeredCount: countMap.get(c.id) ?? 0,
          registrationOpen: c.registrationOpen,
          registrationStatus: regStatus,
          registrationBadgeLabel: regBadge.label,
          registrationConfigJson: normalizeRegistrationConfig(c.registrationConfigJson),
          approvalRequired: c.approvalRequired,
          freezeLeaderboard: c.freezeLeaderboard,
          submissionsDisabled: c.submissionsDisabled,
          governanceVersion: c.governanceVersion,
          timezone: c.timezone,
          registrationOpensAt: c.registrationOpensAt,
          registrationDeadline: c.registrationDeadline,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          durationMinutes: c.durationMinutes,
          manualRegOverride: c.manualRegOverride,
          manualLifecycleOverride: c.manualLifecycleOverride,
          accessWindow: evaluateCompetitionAccessWindow({
            startsAt: c.startsAt,
            endsAt: c.endsAt,
            registrationOpensAt: c.registrationOpensAt,
            registrationDeadline: c.registrationDeadline,
            timezone: c.timezone,
            registrationOpen: c.registrationOpen,
            registrationStatus: regStatus,
            manualRegOverride: c.manualRegOverride,
            lifecycleState: c.lifecycleState,
            status: c.status,
            archivedAt: c.archivedAt,
            submissionsDisabled: c.submissionsDisabled,
            isStaff,
          }),
          myRegistration: myReg
            ? {
                playerId: myReg.playerId,
                status: myReg.status,
                governanceVersionAccepted: myReg.governanceVersionAccepted,
                requiresRulesReacceptance: myReg.requiresRulesReacceptance,
              }
            : null,
        };
      }),
      externalRunner: getExternalRunnerConfigStatus(),
    });
  });

  router.get('/events/:id', optionalAuth, async (req: AuthRequest, res) => {
    const competitionId = Number(req.params.id);
    if (!Number.isFinite(competitionId)) {
      return res.status(404).json({ error: 'Solo competition event not found.' });
    }
    await reconcileSingleCyberWarEvent(competitionId);

    const [comp] = await db
      .select()
      .from(competitions)
      .where(and(eq(competitions.id, competitionId), eq(competitions.participationMode, 'solo_only')))
      .limit(1);

    if (!comp) return res.status(404).json({ error: 'Solo competition event not found.' });

    let myRegistration: typeof competitionRegistrations.$inferSelect | null = null;
    let isSuperAdmin = false;
    let isStaff = false;
    if (req.dbUser) {
      const [reg] = await db
        .select()
        .from(competitionRegistrations)
        .where(
          and(
            eq(competitionRegistrations.competitionId, competitionId),
            eq(competitionRegistrations.userId, req.dbUser.id),
          ),
        )
        .limit(1);
      myRegistration = reg ?? null;
      const staffCtx = await getUserStaffContext(req.dbUser);
      isSuperAdmin = hasCyberWarCapability(staffCtx, 'manage_room_code');
      isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';
    }

    const visible = isEventVisibleToParticipant({
      registrationStatus: comp.registrationStatus,
      registrationOpen: comp.registrationOpen,
      lifecycleState: comp.lifecycleState,
      isRegisteredParticipant: Boolean(myRegistration),
      isStaff,
    });
    if (!visible) {
      return res.status(404).json({ error: 'Solo competition event not found.' });
    }

    const [regCountRows, announcements, categories, roomRows, schedHistory] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(competitionRegistrations)
        .where(eq(competitionRegistrations.competitionId, competitionId)),
      db
        .select()
        .from(competitionAnnouncements)
        .where(eq(competitionAnnouncements.competitionId, competitionId))
        .orderBy(desc(competitionAnnouncements.createdAt))
        .limit(20),
      db
        .select()
        .from(competitionCategories)
        .where(eq(competitionCategories.isActive, true))
        .orderBy(competitionCategories.sortOrder),
      db.select().from(rooms).where(eq(rooms.competitionId, competitionId)).limit(1),
      db
        .select({
          id: competitionScheduleHistory.id,
          previousScheduleJson: competitionScheduleHistory.previousScheduleJson,
          newScheduleJson: competitionScheduleHistory.newScheduleJson,
          reason: competitionScheduleHistory.reason,
          createdAt: competitionScheduleHistory.createdAt,
        })
        .from(competitionScheduleHistory)
        .where(eq(competitionScheduleHistory.competitionId, competitionId))
        .orderBy(desc(competitionScheduleHistory.createdAt))
        .limit(5),
    ]);

    const regStatus = normalizeRegistrationStatus(comp.registrationStatus, comp.registrationOpen);
    const accessWindow = evaluateCompetitionAccessWindow({
      startsAt: comp.startsAt,
      endsAt: comp.endsAt,
      registrationOpensAt: comp.registrationOpensAt,
      registrationDeadline: comp.registrationDeadline,
      timezone: comp.timezone,
      registrationOpen: comp.registrationOpen,
      registrationStatus: regStatus,
      manualRegOverride: comp.manualRegOverride,
      lifecycleState: comp.lifecycleState,
      status: comp.status,
      archivedAt: comp.archivedAt,
      submissionsDisabled: comp.submissionsDisabled,
      isStaff,
    });

    res.json({
      event: {
        id: comp.id,
        slug: comp.slug,
        eventCode: comp.eventCode,
        name: comp.name,
        description: comp.description,
        bannerUrl: comp.bannerUrl,
        instructions: comp.instructions,
        participationMode: comp.participationMode,
        lifecycleState: comp.lifecycleState,
        status: comp.status,
        totalCapacity: comp.totalCapacity,
        registeredCount: regCountRows[0]?.count ?? 0,
        registrationOpen: comp.registrationOpen,
        registrationStatus: regStatus,
        registrationBadgeLabel: accessWindow.registrationBadgeLabel,
        registrationConfigJson: normalizeRegistrationConfig(comp.registrationConfigJson),
        rulesHistoryJson: Array.isArray(comp.rulesHistoryJson) ? comp.rulesHistoryJson : [],
        manualRegOverride: comp.manualRegOverride,
        manualLifecycleOverride: comp.manualLifecycleOverride,
        manuallyEndedAt: comp.manuallyEndedAt,
        approvalRequired: comp.approvalRequired,
        eligibilityNotes: comp.eligibilityNotes,
        freezeLeaderboard: comp.freezeLeaderboard,
        submissionsDisabled: comp.submissionsDisabled,
        scoresFrozenAt: comp.scoresFrozenAt,
        governanceVersion: comp.governanceVersion,
        governanceJson: comp.governanceJson,
        scoringConfigJson: comp.scoringConfigJson,
        rulesText: comp.rulesText,
        timezone: comp.timezone,
        registrationOpensAt: comp.registrationOpensAt,
        startsAt: comp.startsAt,
        endsAt: comp.endsAt,
        registrationDeadline: comp.registrationDeadline,
        durationMinutes: comp.durationMinutes,
      },
      accessWindow,
      scheduleHistory: schedHistory,
      room: roomRows[0]
        ? {
            id: roomRows[0].id,
            name: roomRows[0].name,
            isActive: roomRows[0].isActive,
            isLocked: roomRows[0].isLocked,
            maxParticipants: roomRows[0].maxParticipants,
            // Only Super Admin ever receives raw roomCode in metadata payload
            roomCode: isSuperAdmin ? roomRows[0].roomCode : undefined,
          }
        : null,
      announcements,
      categories,
      myRegistration,
      externalRunner: getExternalRunnerConfigStatus(),
    });
  });

  router.post('/events/:id/register', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });

    const rate = await checkUserAndIpRateLimit({
      namespace: 'cw:reg',
      userId: u.id,
      ip: getTrustedClientIp(req),
      userMaxAttempts: 10,
      ipMaxAttempts: 20,
      windowMs: 60_000,
      lockoutMs: 5 * 60_000,
    });
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many registration attempts. Retry in ${rate.retryAfterSeconds}s.`,
      });
    }

    await reconcileSingleCyberWarEvent(competitionId);

    const [comp] = await db
      .select()
      .from(competitions)
      .where(eq(competitions.id, competitionId))
      .limit(1);
    if (!comp || comp.participationMode !== 'solo_only') {
      return res.status(404).json({ error: 'CYBER WAR solo competition not found.' });
    }

    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';

    const [existingRegPre] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);

    const visible = isEventVisibleToParticipant({
      registrationStatus: comp.registrationStatus,
      registrationOpen: comp.registrationOpen,
      lifecycleState: comp.lifecycleState,
      isRegisteredParticipant: Boolean(existingRegPre),
      isStaff,
    });
    if (!visible) {
      return res.status(404).json({ error: 'CYBER WAR solo competition not found.' });
    }

    const submittedTeamCode = sanitizeText(String(req.body?.teamCode || ''), 40);
    if (submittedTeamCode) {
      return res.status(400).json({
        error: 'Team participation and Team Codes are disabled for CYBER WAR. Enter using only the Super Admin Room Code.',
      });
    }

    const regConfig = normalizeRegistrationConfig(comp.registrationConfigJson);
    const roomCode = sanitizeText(String(req.body?.roomCode || '').toUpperCase(), 40);
    const deviceHint = sanitizeText(String(req.headers['user-agent'] || 'Kali3977 Web Client'), 120);

    // Scenario 5: Participant already registered -> recognize permanent Player ID & resume cleanly without duplicate entries
    if (existingRegPre) {
      if (roomCode) {
        const [matchingRoom] = await db
          .select()
          .from(rooms)
          .where(and(eq(rooms.competitionId, competitionId), eq(rooms.roomCode, roomCode)))
          .limit(1);
        if (
          !matchingRoom ||
          !matchingRoom.isActive ||
          !constantTimeEqualString(matchingRoom.roomCode.toUpperCase(), roomCode)
        ) {
          return res.status(400).json({ error: 'Invalid or inactive Room Code.' });
        }
      }
      const now = new Date();
      const [resumedReg] = await db
        .update(competitionRegistrations)
        .set({
          lastSyncedAt: now,
          lastActivityAt: now,
          lastDeviceHint: deviceHint,
          ...(req.body?.rulesAccepted
            ? {
                rulesAcceptedAt: now,
                governanceVersionAccepted: comp.governanceVersion,
                requiresRulesReacceptance: false,
              }
            : {}),
        })
        .where(eq(competitionRegistrations.id, existingRegPre.id))
        .returning();

      return res.status(200).json({
        resumed: true,
        registration: resumedReg,
        message: `Welcome back! Resumed your existing solo registration (Player ID: ${resumedReg.playerId}). All saved progress, solves, and scores are preserved.`,
      });
    }

    const regStatus = normalizeRegistrationStatus(comp.registrationStatus, comp.registrationOpen);
    const accessWindow = evaluateCompetitionAccessWindow({
      startsAt: comp.startsAt,
      endsAt: comp.endsAt,
      registrationOpensAt: comp.registrationOpensAt,
      registrationDeadline: comp.registrationDeadline,
      timezone: comp.timezone,
      registrationOpen: comp.registrationOpen,
      registrationStatus: regStatus,
      manualRegOverride: comp.manualRegOverride,
      lifecycleState: comp.lifecycleState,
      status: comp.status,
      archivedAt: comp.archivedAt,
      submissionsDisabled: comp.submissionsDisabled,
    });
    if (!accessWindow.canRegister) {
      return res.status(400).json({
        error: accessWindow.registrationBlockReason || 'Registration for this solo event is currently closed.',
      });
    }

    const formValidation = validateRegistrationSubmission({
      config: regConfig,
      verifiedEmail: u.email,
      input: {
        roomCode,
        teamCode: submittedTeamCode,
        fullName: req.body?.fullName ?? u.displayName,
        institution: req.body?.institution,
        studentId: req.body?.studentId,
        academicCourseYear: req.body?.academicCourseYear,
        contactEmail: req.body?.contactEmail ?? u.email,
        customDetails: req.body?.customDetails,
        rulesAccepted: Boolean(req.body?.rulesAccepted),
        dataCollectionNoticeAccepted: Boolean(req.body?.dataCollectionAccepted),
      },
    });
    if (!formValidation.ok) {
      return res.status(400).json({
        error: formValidation.errors[0] || 'Please complete all required registration fields.',
        errors: formValidation.errors,
      });
    }

    let matchedRoom: typeof rooms.$inferSelect | null = null;
    if (regConfig.requireRoomCode || roomCode) {
      const [room] = await db
        .select()
        .from(rooms)
        .where(and(eq(rooms.competitionId, competitionId), eq(rooms.roomCode, roomCode)))
        .limit(1);
      if (!room || !room.isActive || !constantTimeEqualString(room.roomCode.toUpperCase(), roomCode)) {
        return res.status(400).json({ error: 'Invalid or inactive Room Code.' });
      }
      if (room.isLocked) {
        return res.status(400).json({ error: 'This Room Code is currently locked to new entries.' });
      }
      if (room.expiresAt && room.expiresAt.getTime() < Date.now()) {
        return res.status(400).json({ error: 'This Room Code has expired.' });
      }
      matchedRoom = room;
    } else {
      const [defaultRoom] = await db
        .select()
        .from(rooms)
        .where(and(eq(rooms.competitionId, competitionId), eq(rooms.isActive, true)))
        .limit(1);
      matchedRoom = defaultRoom ?? null;
    }

    // Transactional idempotent registration preventing duplicate clicks or capacity race conditions
    const txOutcome = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${competitionId}, ${u.id})`);

      const [existingInside] = await tx
        .select()
        .from(competitionRegistrations)
        .where(
          and(
            eq(competitionRegistrations.competitionId, competitionId),
            eq(competitionRegistrations.userId, u.id),
          ),
        )
        .limit(1);

      if (existingInside) {
        return { kind: 'resumed' as const, registration: existingInside };
      }

      const [countRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(competitionRegistrations)
        .where(eq(competitionRegistrations.competitionId, competitionId));
      const currentRegs = countRow?.count ?? 0;
      const roomCap = matchedRoom?.maxParticipants ?? comp.totalCapacity;
      if (currentRegs >= comp.totalCapacity || currentRegs >= roomCap) {
        return { kind: 'capacity_full' as const };
      }

      const playerId = generatePlayerId(competitionId);
      const initialStatus = comp.approvalRequired ? 'pending_approval' : 'registered';
      const now = new Date();
      const s = formValidation.sanitized;

      const [created] = await tx
        .insert(competitionRegistrations)
        .values({
          competitionId,
          userId: u.id,
          roomId: matchedRoom?.id ?? null,
          playerId,
          status: initialStatus,
          fullName: sanitizeText(s.fullName, 120),
          institution: sanitizeText(s.institution, 160),
          studentId: sanitizeText(s.studentId, 80),
          academicCourseYear: sanitizeText(s.academicCourseYear, 80),
          contactEmail: sanitizeText(s.contactEmail, 160),
          registrationDetailsJson: s.customDetails,
          rulesAcceptedAt: now,
          governanceVersionAccepted: comp.governanceVersion,
          requiresRulesReacceptance: false,
          dataCollectionNoticeAcceptedAt: now,
          eligibilityChecked: !comp.approvalRequired,
          lastSyncedAt: now,
          lastActivityAt: now,
          lastDeviceHint: deviceHint,
        })
        .returning();

      if (matchedRoom) {
        await tx
          .update(rooms)
          .set({ usageCount: sql`${rooms.usageCount} + 1` })
          .where(eq(rooms.id, matchedRoom.id));
      }

      return { kind: 'created' as const, registration: created, initialStatus };
    });

    if (txOutcome.kind === 'capacity_full') {
      return res.status(400).json({ error: 'Solo competition capacity has been reached.' });
    }

    if (txOutcome.kind === 'resumed') {
      return res.status(200).json({
        resumed: true,
        registration: txOutcome.registration,
        message: `Already registered (Player ID: ${txOutcome.registration.playerId}). Duplicate registration prevented.`,
      });
    }

    await writeCwAudit({
      actorId: u.id,
      actorEmail: u.email,
      action: 'CYBER_WAR_SOLO_REGISTERED',
      resourceType: 'competition_registration',
      resourceId: String(txOutcome.registration.id),
      competitionId,
      newStateJson: {
        playerId: txOutcome.registration.playerId,
        status: txOutcome.initialStatus,
        governanceVersionAccepted: comp.governanceVersion,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      resumed: false,
      registration: txOutcome.registration,
      message:
        txOutcome.initialStatus === 'pending_approval'
          ? `Registration submitted for approval. Assigned Player ID: ${txOutcome.registration.playerId}.`
          : `Solo registration confirmed. Assigned Player ID: ${txOutcome.registration.playerId}.`,
    });
  });

  // Renewed rules acceptance after material rules revision
  router.post('/events/:id/accept-rules', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });
    if (!req.body?.rulesAccepted) {
      return res.status(400).json({ error: 'Explicit rules acceptance is required.' });
    }

    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp || comp.participationMode !== 'solo_only') {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }

    const [reg] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);
    if (!reg) {
      return res.status(404).json({ error: 'No registration found for this event.' });
    }

    const now = new Date();
    const [updated] = await db
      .update(competitionRegistrations)
      .set({
        rulesAcceptedAt: now,
        governanceVersionAccepted: comp.governanceVersion,
        requiresRulesReacceptance: false,
        lastSyncedAt: now,
      })
      .where(eq(competitionRegistrations.id, reg.id))
      .returning();

    await writeCwAudit({
      actorId: u.id,
      actorEmail: u.email,
      action: 'CYBER_WAR_RULES_REACCEPTED',
      resourceType: 'competition_registration',
      resourceId: String(updated.id),
      competitionId,
      newStateJson: { governanceVersionAccepted: comp.governanceVersion },
      ipAddress: req.ip,
    });

    res.json({
      ok: true,
      registration: updated,
      message: `Official rules v${comp.governanceVersion} accepted.`,
    });
  });

  // Authoritative Session State & Recovery Snapshot (linked to Player ID + Competition ID)
  router.get('/events/:id/session-state', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = Number(req.params.id);
    await reconcileSingleCyberWarEvent(competitionId);

    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp || comp.participationMode !== 'solo_only') {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }

    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';
    const now = new Date();

    const [reg, allChalls, instances, hintUnlocks, scoreEvents, submissions, schedHistory] =
      await Promise.all([
        db
          .select()
          .from(competitionRegistrations)
          .where(
            and(
              eq(competitionRegistrations.competitionId, competitionId),
              eq(competitionRegistrations.userId, u.id),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null),
        db.select().from(ctfChallenges).where(eq(ctfChallenges.competitionId, competitionId)),
        db
          .select()
          .from(participantChallengeInstances)
          .where(
            and(
              eq(participantChallengeInstances.competitionId, competitionId),
              eq(participantChallengeInstances.userId, u.id),
            ),
          ),
        db
          .select()
          .from(competitionHintUnlocks)
          .where(
            and(
              eq(competitionHintUnlocks.competitionId, competitionId),
              eq(competitionHintUnlocks.userId, u.id),
            ),
          ),
        db
          .select()
          .from(competitionScoreEvents)
          .where(
            and(
              eq(competitionScoreEvents.competitionId, competitionId),
              eq(competitionScoreEvents.userId, u.id),
            ),
          )
          .orderBy(desc(competitionScoreEvents.createdAt)),
        db
          .select({
            id: ctfSubmissions.id,
            challengeId: ctfSubmissions.challengeId,
            submittedFlagMasked: ctfSubmissions.submittedFlagMasked,
            isCorrect: ctfSubmissions.isCorrect,
            pointsAwarded: ctfSubmissions.pointsAwarded,
            createdAt: ctfSubmissions.createdAt,
          })
          .from(ctfSubmissions)
          .where(
            and(
              eq(ctfSubmissions.competitionId, competitionId),
              eq(ctfSubmissions.userId, u.id),
            ),
          )
          .orderBy(desc(ctfSubmissions.createdAt))
          .limit(100),
        db
          .select({
            id: competitionScheduleHistory.id,
            previousScheduleJson: competitionScheduleHistory.previousScheduleJson,
            newScheduleJson: competitionScheduleHistory.newScheduleJson,
            reason: competitionScheduleHistory.reason,
            createdAt: competitionScheduleHistory.createdAt,
          })
          .from(competitionScheduleHistory)
          .where(eq(competitionScheduleHistory.competitionId, competitionId))
          .orderBy(desc(competitionScheduleHistory.createdAt))
          .limit(5),
      ]);

    const visible = isEventVisibleToParticipant({
      registrationStatus: comp.registrationStatus,
      registrationOpen: comp.registrationOpen,
      lifecycleState: comp.lifecycleState,
      isRegisteredParticipant: Boolean(reg),
      isStaff,
    });
    if (!visible) {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }

    const accessWindow = evaluateCompetitionAccessWindow({
      startsAt: comp.startsAt,
      endsAt: comp.endsAt,
      registrationOpensAt: comp.registrationOpensAt,
      registrationDeadline: comp.registrationDeadline,
      timezone: comp.timezone,
      registrationOpen: comp.registrationOpen,
      registrationStatus: comp.registrationStatus,
      manualRegOverride: comp.manualRegOverride,
      lifecycleState: comp.lifecycleState,
      status: comp.status,
      archivedAt: comp.archivedAt,
      submissionsDisabled: comp.submissionsDisabled,
      isStaff,
      now,
    });

    // Check for expired temporary challenge environments while keeping solves & points intact
    const expiredAlerts: Array<{ challengeId: number; challengeTitle: string; solved: boolean }> = [];
    const challById = new Map(allChalls.map((c) => [c.id, c]));
    const solvedIds = new Set(
      scoreEvents
        .filter((ev) => ev.eventType === 'solve' && ev.challengeId !== null && ev.pointsDelta > 0)
        .map((ev) => ev.challengeId!),
    );

    const hydratedInstances = [];
    for (const inst of instances) {
      let envStatus = inst.environmentStatus;
      if (inst.expiresAt && inst.expiresAt.getTime() < now.getTime() && envStatus === 'active') {
        envStatus = 'expired';
        await db
          .update(participantChallengeInstances)
          .set({ environmentStatus: 'expired' })
          .where(eq(participantChallengeInstances.id, inst.id));
      }
      if (envStatus === 'expired' || envStatus === 'reset_preserved') {
        const chTitle = challById.get(inst.challengeId)?.title ?? `Challenge #${inst.challengeId}`;
        expiredAlerts.push({
          challengeId: inst.challengeId,
          challengeTitle: chTitle,
          solved: solvedIds.has(inst.challengeId),
        });
      }
      hydratedInstances.push({
        challengeId: inst.challengeId,
        instanceSeed: inst.instanceSeed,
        unlockedObjectiveIds: inst.unlockedObjectiveIdsJson ?? [],
        draftAnswer: inst.draftAnswer ?? '',
        checkpointNotes: inst.checkpointNotes ?? '',
        checkpointJson: inst.checkpointJson ?? {},
        attemptCount: inst.attemptCount ?? 0,
        lastSavedAt: inst.lastSavedAt,
        lastClientSeq: inst.lastClientSeq ?? 0,
        expiresAt: inst.expiresAt,
        environmentStatus: envStatus,
        openedAt: inst.openedAt,
        solvedAt: inst.solvedAt,
        resetCount: inst.resetCount,
      });
    }

    if (reg) {
      await db
        .update(competitionRegistrations)
        .set({ lastSyncedAt: now })
        .where(eq(competitionRegistrations.id, reg.id));
    }

    const totalScore = Math.max(0, scoreEvents.reduce((acc, ev) => acc + ev.pointsDelta, 0));
    const hintPenaltyTotal = scoreEvents
      .filter((ev) => ev.eventType === 'hint_penalty')
      .reduce((acc, ev) => acc + Math.abs(ev.pointsDelta), 0);
    const partialObjectiveCount = scoreEvents.filter((ev) => ev.eventType === 'partial_objective').length;

    res.json({
      serverNow: now.toISOString(),
      accessWindow,
      registration: reg
        ? {
            playerId: reg.playerId,
            status: reg.status,
            governanceVersionAccepted: reg.governanceVersionAccepted,
            startedCompetingAt: reg.startedCompetingAt,
            lastActivityAt: reg.lastActivityAt,
            lastSyncedAt: now.toISOString(),
            completedStageIds: reg.completedStageIdsJson ?? [],
            earnedBadges: reg.earnedBadgesJson ?? [],
            totalMeasuredActiveMs: reg.totalMeasuredActiveMs,
          }
        : null,
      scoreSummary: {
        totalScore,
        solvedCount: solvedIds.size,
        partialObjectiveCount,
        hintPenaltyTotal,
        attemptCount: submissions.length,
      },
      solvedChallengeIds: Array.from(solvedIds),
      unlockedHintsByChallenge: hintUnlocks.reduce<Record<number, number[]>>((acc, h) => {
        if (!acc[h.challengeId]) acc[h.challengeId] = [];
        acc[h.challengeId].push(h.hintIndex);
        return acc;
      }, {}),
      instances: hydratedInstances,
      submissions: submissions.map((s) => ({
        ...s,
        challengeTitle: challById.get(s.challengeId)?.title ?? `Challenge #${s.challengeId}`,
      })),
      expiredOrResetAlerts: expiredAlerts,
      scheduleNotices: schedHistory,
    });
  });

  router.get('/events/:id/challenges', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });

    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp || comp.participationMode !== 'solo_only') {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }

    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';

    const [reg] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);

    if (
      !isEventVisibleToParticipant({
        registrationStatus: comp.registrationStatus,
        registrationOpen: comp.registrationOpen,
        lifecycleState: comp.lifecycleState,
        isRegisteredParticipant: Boolean(reg),
        isStaff,
      })
    ) {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }

    if (!reg && !isStaff) {
      return res.status(403).json({ error: 'Register for CYBER WAR using your Room Code to access challenges.' });
    }
    if (reg && (reg.status === 'suspended' || reg.status === 'disqualified' || reg.status === 'pending_approval')) {
      return res.status(403).json({
        error: `Challenge access unavailable while registration status is "${reg.status}".`,
      });
    }

    const poolFilter = typeof req.query.pool === 'string' ? req.query.pool : '';
    const catFilter = typeof req.query.category === 'string' ? req.query.category : '';
    const diffFilter = typeof req.query.difficulty === 'string' ? req.query.difficulty : '';

    const [allChalls, instances, hintUnlocks, scoreEvents] = await Promise.all([
      db.select().from(ctfChallenges).where(eq(ctfChallenges.competitionId, competitionId)),
      db
        .select()
        .from(participantChallengeInstances)
        .where(
          and(
            eq(participantChallengeInstances.competitionId, competitionId),
            eq(participantChallengeInstances.userId, u.id),
          ),
        ),
      db
        .select()
        .from(competitionHintUnlocks)
        .where(
          and(
            eq(competitionHintUnlocks.competitionId, competitionId),
            eq(competitionHintUnlocks.userId, u.id),
          ),
        ),
      db
        .select()
        .from(competitionScoreEvents)
        .where(
          and(
            eq(competitionScoreEvents.competitionId, competitionId),
            eq(competitionScoreEvents.userId, u.id),
          ),
        ),
    ]);

    const solvedIds = new Set(
      scoreEvents
        .filter((ev) => ev.eventType === 'solve' && ev.challengeId !== null && ev.pointsDelta > 0)
        .map((ev) => ev.challengeId!),
    );
    const solvedSlugs = new Set(
      allChalls.filter((c) => solvedIds.has(c.id)).map((c) => c.slug),
    );

    const visibleChallenges = allChalls.filter((ch) => {
      if (!isStaff && (!ch.published || ch.lifecycleState !== 'Published')) return false;
      if (poolFilter && poolFilter !== 'All' && ch.pool !== poolFilter) return false;
      if (catFilter && catFilter !== 'All' && ch.category !== catFilter) return false;
      if (diffFilter && diffFilter !== 'All' && (ch.cyberWarDifficulty || ch.difficulty) !== diffFilter) {
        return false;
      }
      return true;
    });

    const instanceMap = new Map(instances.map((inst) => [inst.challengeId, inst]));
    const runnerStatus = getExternalRunnerConfigStatus();

    const sanitized = visibleChallenges.map((ch) => {
      const prereqs = new Set<string>(ch.dependenciesJson ?? []);
      if (ch.unlockAfterSlug) prereqs.add(ch.unlockAfterSlug);
      const missingPrereqs = Array.from(prereqs).filter((slug) => !solvedSlugs.has(slug));
      const lockedByDependency = missingPrereqs.length > 0 && !isStaff;

      const inst = instanceMap.get(ch.id);
      const unlockedHintSet = new Set(
        hintUnlocks.filter((h) => h.challengeId === ch.id).map((h) => h.hintIndex),
      );
      const unlockedObjIds = new Set(inst?.unlockedObjectiveIdsJson ?? []);

      const sanitizedHints = (ch.hintsJson ?? []).map((text, idx) => {
        const penalty = computeHintPenaltyPoints({
          basePoints: ch.basePoints,
          hintIndex: idx,
          hintPenalties: ch.hintPenaltiesJson ?? [],
          mode: comp.scoringConfigJson?.hintPenaltyMode ?? 'fixed',
        });
        return {
          index: idx,
          penaltyPoints: penalty,
          unlocked: unlockedHintSet.has(idx),
          text: unlockedHintSet.has(idx) ? text : null,
        };
      });

      const sanitizedObjectives = (ch.objectivesJson ?? [])
        .filter((o) => !o.hidden || unlockedObjIds.has(o.id))
        .map((o) => ({
          id: o.id,
          title: o.title,
          description: o.description,
          points: o.points,
          optional: Boolean(o.optional),
          hidden: Boolean(o.hidden),
          stage: o.stage ?? 1,
          completed: unlockedObjIds.has(o.id),
        }));

      const blockedByInfra = ch.requiresIsolationInfra && !runnerStatus.configured;

      return {
        id: ch.id,
        slug: ch.slug,
        title: ch.title,
        category: ch.category,
        difficulty: ch.difficulty,
        cyberWarDifficulty: ch.cyberWarDifficulty || ch.difficulty,
        pool: ch.pool,
        lifecycleState: ch.lifecycleState,
        description: lockedByDependency ? 'Complete prerequisite challenges to unlock this scenario.' : ch.description,
        basePoints: ch.basePoints,
        partialCreditEnabled: ch.partialCreditEnabled,
        isTieBreaker: ch.isTieBreaker,
        isAdvanced: ch.isAdvanced,
        flagFormat: ch.flagFormat,
        solveCount: ch.solveCount,
        solved: solvedIds.has(ch.id),
        lockedByDependency,
        missingPrereqs,
        requiresIsolationInfra: ch.requiresIsolationInfra,
        blockedByInfra,
        attachmentName: lockedByDependency ? null : ch.attachmentName,
        evidenceVariantText:
          lockedByDependency || !inst
            ? null
            : typeof inst.evidenceVariantJson?.artifactText === 'string'
              ? inst.evidenceVariantJson.artifactText
              : null,
        instanceSeed: inst?.instanceSeed ?? null,
        resetCount: inst?.resetCount ?? 0,
        openedAt: inst?.openedAt ?? null,
        solvedAt: inst?.solvedAt ?? null,
        draftAnswer: inst?.draftAnswer ?? '',
        checkpointNotes: inst?.checkpointNotes ?? '',
        checkpointJson: inst?.checkpointJson ?? {},
        attemptCount: inst?.attemptCount ?? 0,
        lastSavedAt: inst?.lastSavedAt ?? null,
        lastClientSeq: inst?.lastClientSeq ?? 0,
        expiresAt: inst?.expiresAt ?? null,
        environmentStatus: inst?.environmentStatus ?? 'active',
        hints: sanitizedHints,
        objectives: sanitizedObjectives,
        explanationAfterSolve: solvedIds.has(ch.id) ? ch.explanationAfterSolve : null,
      };
    });

    const myScore = scoreEvents.reduce((acc, ev) => acc + ev.pointsDelta, 0);

    res.json({
      challenges: sanitized,
      myScore: Math.max(0, myScore),
      solvedCount: solvedIds.size,
      externalRunner: runnerStatus,
    });
  });

  // Autosave / Sync in-progress draft answer, notes & checkpoints tied to Player ID + Competition ID
  router.put('/events/:id/challenges/:chId/progress', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = Number(req.params.id);
    const challengeId = Number(req.params.chId);

    const [comp, ch, reg] = await Promise.all([
      db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1),
      db
        .select()
        .from(ctfChallenges)
        .where(and(eq(ctfChallenges.id, challengeId), eq(ctfChallenges.competitionId, competitionId)))
        .limit(1),
      db
        .select()
        .from(competitionRegistrations)
        .where(
          and(
            eq(competitionRegistrations.competitionId, competitionId),
            eq(competitionRegistrations.userId, u.id),
          ),
        )
        .limit(1),
    ]);

    if (!comp[0] || !ch[0]) return res.status(404).json({ error: 'Challenge not found.' });
    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';
    if (!reg[0] && !isStaff) {
      return res.status(403).json({ error: 'Register with the Room Code before saving challenge progress.' });
    }

    const accessWindow = evaluateCompetitionAccessWindow({
      startsAt: comp[0].startsAt,
      endsAt: comp[0].endsAt,
      registrationOpensAt: comp[0].registrationOpensAt,
      registrationDeadline: comp[0].registrationDeadline,
      timezone: comp[0].timezone,
      registrationOpen: comp[0].registrationOpen,
      lifecycleState: comp[0].lifecycleState,
      status: comp[0].status,
      archivedAt: comp[0].archivedAt,
      submissionsDisabled: comp[0].submissionsDisabled,
      isStaff,
    });

    if (!accessWindow.canSaveProgress) {
      return res.status(403).json({
        error: accessWindow.submissionBlockReason || 'Official competition deadline has passed; progress saving is closed.',
        isPastDeadline: accessWindow.isPastDeadline,
      });
    }

    const clientSeq = Number(req.body?.clientSeq ?? 0);
    const draftAnswer = typeof req.body?.draftAnswer === 'string' ? req.body.draftAnswer : undefined;
    const checkpointNotes =
      typeof req.body?.checkpointNotes === 'string' ? req.body.checkpointNotes : undefined;
    const checkpointJson =
      req.body?.checkpointJson && typeof req.body.checkpointJson === 'object'
        ? (req.body.checkpointJson as Record<string, unknown>)
        : undefined;

    const now = new Date();
    const savedResult = await db.transaction(async (tx) => {
      const lockKey2 = ((Math.imul(u.id, 2654435761) ^ Math.imul(challengeId, 2246822519)) | 0);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${competitionId}, ${lockKey2})`);
      let [inst] = await tx
        .select()
        .from(participantChallengeInstances)
        .where(
          and(
            eq(participantChallengeInstances.competitionId, competitionId),
            eq(participantChallengeInstances.challengeId, challengeId),
            eq(participantChallengeInstances.userId, u.id),
          ),
        )
        .limit(1);

      if (!inst) {
        const seed = deriveParticipantSeed({
          competitionId,
          challengeId,
          userId: u.id,
          resetCount: 0,
        });
        const derived = deriveParticipantFlag({
          flagTemplate: ch[0].flagTemplate,
          staticFlagHash: ch[0].flagHash,
          randomizedPerParticipant: ch[0].randomizedPerParticipant,
          instanceSeed: seed,
        });
        const evidence = buildParticipantEvidenceVariant({
          baseAttachmentContent: ch[0].attachmentContent,
          instanceSeed: seed,
          previewToken: derived.previewToken,
          randomizedPerParticipant: ch[0].randomizedPerParticipant,
        });
        const [created] = await tx
          .insert(participantChallengeInstances)
          .values({
            competitionId,
            challengeId,
            userId: u.id,
            instanceSeed: seed,
            dynamicFlagHash: derived.flagHash,
            evidenceVariantJson: {
              artifactText: evidence.artifactText,
              variantMarker: evidence.variantMarker,
            },
            openedAt: now,
            expiresAt: new Date(now.getTime() + 4 * 3600_000),
            environmentStatus: 'active',
          })
          .returning();
        inst = created;
      }

      const merged = mergeIdempotentProgressCheckpoint({
        serverSeq: inst.lastClientSeq ?? 0,
        clientSeq,
        serverDraft: inst.draftAnswer ?? '',
        clientDraft: draftAnswer,
        serverNotes: inst.checkpointNotes ?? '',
        clientNotes: checkpointNotes,
        serverCheckpoint: inst.checkpointJson ?? {},
        clientCheckpoint: checkpointJson,
        serverSolved: Boolean(inst.solvedAt),
      });

      if (merged.accepted) {
        const [updated] = await tx
          .update(participantChallengeInstances)
          .set({
            draftAnswer: merged.mergedDraft,
            checkpointNotes: merged.mergedNotes,
            checkpointJson: merged.mergedCheckpoint,
            lastClientSeq: merged.nextSeq,
            lastSavedAt: now,
          })
          .where(eq(participantChallengeInstances.id, inst.id))
          .returning();
        inst = updated;
      }

      return { inst, merged };
    });

    if (reg[0]) {
      await db
        .update(competitionRegistrations)
        .set({ lastSyncedAt: now, lastActivityAt: now })
        .where(eq(competitionRegistrations.id, reg[0].id));
    }

    res.json({
      savedAt: savedResult.inst.lastSavedAt.toISOString(),
      serverSeq: savedResult.merged.nextSeq,
      staleIgnored: savedResult.merged.staleIgnored,
      draftAnswer: savedResult.inst.draftAnswer,
      checkpointNotes: savedResult.inst.checkpointNotes,
      checkpointJson: savedResult.inst.checkpointJson,
      environmentStatus: savedResult.inst.environmentStatus,
    });
  });

  router.post('/events/:id/challenges/:chId/open', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = Number(req.params.id);
    const challengeId = Number(req.params.chId);

    const [comp, ch, reg] = await Promise.all([
      db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1),
      db
        .select()
        .from(ctfChallenges)
        .where(and(eq(ctfChallenges.id, challengeId), eq(ctfChallenges.competitionId, competitionId)))
        .limit(1),
      db
        .select()
        .from(competitionRegistrations)
        .where(and(eq(competitionRegistrations.competitionId, competitionId), eq(competitionRegistrations.userId, u.id)))
        .limit(1),
    ]);

    if (!comp[0] || !ch[0]) return res.status(404).json({ error: 'Challenge not found.' });
    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';
    if (!reg[0] && !isStaff) {
      return res.status(403).json({ error: 'Registration required.' });
    }

    const now = new Date();
    let [inst] = await db
      .select()
      .from(participantChallengeInstances)
      .where(
        and(
          eq(participantChallengeInstances.competitionId, competitionId),
          eq(participantChallengeInstances.challengeId, challengeId),
          eq(participantChallengeInstances.userId, u.id),
        ),
      )
      .limit(1);

    let environmentNotice: string | null = null;
    if (!inst) {
      const seed = deriveParticipantSeed({
        competitionId,
        challengeId,
        userId: u.id,
        resetCount: 0,
      });
      const derived = deriveParticipantFlag({
        flagTemplate: ch[0].flagTemplate,
        staticFlagHash: ch[0].flagHash,
        randomizedPerParticipant: ch[0].randomizedPerParticipant,
        instanceSeed: seed,
      });
      const evidence = buildParticipantEvidenceVariant({
        baseAttachmentContent: ch[0].attachmentContent,
        instanceSeed: seed,
        previewToken: derived.previewToken,
        randomizedPerParticipant: ch[0].randomizedPerParticipant,
      });
      const [created] = await db
        .insert(participantChallengeInstances)
        .values({
          competitionId,
          challengeId,
          userId: u.id,
          instanceSeed: seed,
          dynamicFlagHash: derived.flagHash,
          evidenceVariantJson: {
            artifactText: evidence.artifactText,
            variantMarker: evidence.variantMarker,
          },
          openedAt: now,
          expiresAt: new Date(now.getTime() + 4 * 3600_000),
          environmentStatus: 'active',
        })
        .returning();
      inst = created;
    } else if (
      (inst.expiresAt && inst.expiresAt.getTime() < now.getTime()) ||
      inst.environmentStatus === 'expired'
    ) {
      // Scenario 7: Temporary environment expired -> safely re-provision while preserving solves, scores, and saved notes
      const nextResetCount = inst.resetCount + 1;
      const nextSeed = deriveParticipantSeed({
        competitionId,
        challengeId,
        userId: u.id,
        resetCount: nextResetCount,
      });
      const derived = deriveParticipantFlag({
        flagTemplate: ch[0].flagTemplate,
        staticFlagHash: ch[0].flagHash,
        randomizedPerParticipant: ch[0].randomizedPerParticipant,
        instanceSeed: nextSeed,
      });
      const evidence = buildParticipantEvidenceVariant({
        baseAttachmentContent: ch[0].attachmentContent,
        instanceSeed: nextSeed,
        previewToken: derived.previewToken,
        randomizedPerParticipant: ch[0].randomizedPerParticipant,
      });
      const [reprovisioned] = await db
        .update(participantChallengeInstances)
        .set({
          instanceSeed: nextSeed,
          dynamicFlagHash: derived.flagHash,
          evidenceVariantJson: {
            artifactText: evidence.artifactText,
            variantMarker: evidence.variantMarker,
          },
          resetCount: nextResetCount,
          lastResetAt: now,
          expiresAt: new Date(now.getTime() + 4 * 3600_000),
          environmentStatus: 'reset_preserved',
          status: 'active',
        })
        .where(eq(participantChallengeInstances.id, inst.id))
        .returning();
      inst = reprovisioned;
      environmentNotice =
        'Your temporary challenge environment had expired and was safely reset with a fresh seed. All previously verified solves, partial objectives, notes, and score points remain preserved.';
    }

    if (reg[0]) {
      await db
        .update(competitionRegistrations)
        .set({
          startedCompetingAt: reg[0].startedCompetingAt ?? now,
          lastActivityAt: now,
          lastSyncedAt: now,
        })
        .where(eq(competitionRegistrations.id, reg[0].id));
    }

    res.json({
      environmentNotice,
      instance: {
        instanceSeed: inst.instanceSeed,
        resetCount: inst.resetCount,
        openedAt: inst.openedAt,
        expiresAt: inst.expiresAt,
        environmentStatus: inst.environmentStatus,
        draftAnswer: inst.draftAnswer,
        checkpointNotes: inst.checkpointNotes,
        checkpointJson: inst.checkpointJson,
        artifactText:
          typeof inst.evidenceVariantJson?.artifactText === 'string'
            ? inst.evidenceVariantJson.artifactText
            : ch[0].attachmentContent,
      },
    });
  });

  router.post('/events/:id/challenges/:chId/reset', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    const challengeId = parsePositiveIntId(req.params.chId);
    if (!competitionId || !challengeId) {
      return res.status(400).json({ error: 'Invalid competition or challenge ID.' });
    }

    const [ch] = await db
      .select()
      .from(ctfChallenges)
      .where(and(eq(ctfChallenges.id, challengeId), eq(ctfChallenges.competitionId, competitionId)))
      .limit(1);
    if (!ch) return res.status(404).json({ error: 'Challenge not found.' });

    const [existing] = await db
      .select()
      .from(participantChallengeInstances)
      .where(
        and(
          eq(participantChallengeInstances.competitionId, competitionId),
          eq(participantChallengeInstances.challengeId, challengeId),
          eq(participantChallengeInstances.userId, u.id),
        ),
      )
      .limit(1);

    const nextResetCount = (existing?.resetCount ?? 0) + 1;
    const nextSeed = deriveParticipantSeed({
      competitionId,
      challengeId,
      userId: u.id,
      resetCount: nextResetCount,
    });
    const derived = deriveParticipantFlag({
      flagTemplate: ch.flagTemplate,
      staticFlagHash: ch.flagHash,
      randomizedPerParticipant: ch.randomizedPerParticipant,
      instanceSeed: nextSeed,
    });
    const evidence = buildParticipantEvidenceVariant({
      baseAttachmentContent: ch.attachmentContent,
      instanceSeed: nextSeed,
      previewToken: derived.previewToken,
      randomizedPerParticipant: ch.randomizedPerParticipant,
    });

    const now = new Date();
    if (existing) {
      const [updated] = await db
        .update(participantChallengeInstances)
        .set({
          instanceSeed: nextSeed,
          dynamicFlagHash: derived.flagHash,
          evidenceVariantJson: {
            artifactText: evidence.artifactText,
            variantMarker: evidence.variantMarker,
          },
          resetCount: nextResetCount,
          lastResetAt: now,
          expiresAt: new Date(now.getTime() + 4 * 3600_000),
          environmentStatus: 'reset_preserved',
          status: 'active',
        })
        .where(eq(participantChallengeInstances.id, existing.id))
        .returning();
      return res.json({
        instanceSeed: updated.instanceSeed,
        resetCount: updated.resetCount,
        environmentStatus: updated.environmentStatus,
        artifactText: evidence.artifactText,
        preservedNotice: 'Environment reset safely. Verified solves, objectives, notes, and score remain preserved.',
      });
    }

    const [created] = await db
      .insert(participantChallengeInstances)
      .values({
        competitionId,
        challengeId,
        userId: u.id,
        instanceSeed: nextSeed,
        dynamicFlagHash: derived.flagHash,
        evidenceVariantJson: {
          artifactText: evidence.artifactText,
          variantMarker: evidence.variantMarker,
        },
        resetCount: nextResetCount,
        lastResetAt: now,
        expiresAt: new Date(now.getTime() + 4 * 3600_000),
        environmentStatus: 'reset_preserved',
      })
      .returning();

    res.json({
      instanceSeed: created.instanceSeed,
      resetCount: created.resetCount,
      environmentStatus: created.environmentStatus,
      artifactText: evidence.artifactText,
      preservedNotice: 'Environment initialized cleanly.',
    });
  });

  router.post('/events/:id/challenges/:chId/hints/:idx/unlock', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    const challengeId = parsePositiveIntId(req.params.chId);
    const hintIndex = Number(req.params.idx);
    if (!competitionId || !challengeId) {
      return res.status(400).json({ error: 'Invalid competition or challenge ID.' });
    }

    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    const [ch] = await db
      .select()
      .from(ctfChallenges)
      .where(and(eq(ctfChallenges.id, challengeId), eq(ctfChallenges.competitionId, competitionId)))
      .limit(1);
    if (!comp || !ch) return res.status(404).json({ error: 'Challenge not found.' });

    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';

    const accessWindow = evaluateCompetitionAccessWindow({
      startsAt: comp.startsAt,
      endsAt: comp.endsAt,
      registrationOpensAt: comp.registrationOpensAt,
      registrationDeadline: comp.registrationDeadline,
      timezone: comp.timezone,
      registrationOpen: comp.registrationOpen,
      lifecycleState: comp.lifecycleState,
      status: comp.status,
      archivedAt: comp.archivedAt,
      submissionsDisabled: comp.submissionsDisabled,
      isStaff,
    });

    const [reg] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);

    let prerequisitesMet = true;
    let missingPrerequisiteTitle: string | null = null;
    if (ch.unlockAfterSlug && !isStaff) {
      const [prereq] = await db
        .select({ id: ctfChallenges.id, title: ctfChallenges.title })
        .from(ctfChallenges)
        .where(eq(ctfChallenges.slug, ch.unlockAfterSlug))
        .limit(1);
      if (prereq) {
        const solvedPrereq = await db
          .select({ id: ctfSubmissions.id })
          .from(ctfSubmissions)
          .where(
            and(
              eq(ctfSubmissions.userId, u.id),
              eq(ctfSubmissions.challengeId, prereq.id),
              eq(ctfSubmissions.isCorrect, true),
            ),
          )
          .limit(1);
        if (solvedPrereq.length === 0) {
          prerequisitesMet = false;
          missingPrerequisiteTitle = prereq.title;
        }
      }
    }

    const accessCheck = evaluateCyberWarHintAccess({
      isStaff,
      hasRegistration: Boolean(reg),
      registrationStatus: reg?.status ?? null,
      competitionHintsEnabled: Boolean(comp.hintsEnabled),
      challengePublished: Boolean(ch.published),
      challengeLifecycleState: ch.lifecycleState ?? null,
      canSubmitWindow: accessWindow.canSubmitFlags,
      windowReason: accessWindow.submissionBlockReason ?? null,
      prerequisitesMet,
      missingPrerequisiteTitle,
    });
    if (!accessCheck.allowed) {
      return res.status(accessCheck.status).json({ error: accessCheck.error });
    }

    if (!Number.isInteger(hintIndex) || hintIndex < 0 || hintIndex >= (ch.hintsJson?.length ?? 0)) {
      return res.status(400).json({ error: 'Invalid hint index.' });
    }

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(competitionHintUnlocks)
        .where(
          and(
            eq(competitionHintUnlocks.competitionId, competitionId),
            eq(competitionHintUnlocks.challengeId, challengeId),
            eq(competitionHintUnlocks.userId, u.id),
            eq(competitionHintUnlocks.hintIndex, hintIndex),
          ),
        )
        .limit(1);

      if (existing) {
        return {
          alreadyUnlocked: true,
          penaltyPoints: existing.penaltyPoints,
          hintText: ch.hintsJson[hintIndex],
        };
      }

      const penaltyPoints = computeHintPenaltyPoints({
        basePoints: ch.basePoints,
        hintIndex,
        hintPenalties: ch.hintPenaltiesJson ?? [],
        mode: comp.scoringConfigJson?.hintPenaltyMode ?? 'fixed',
      });

      await tx.insert(competitionHintUnlocks).values({
        competitionId,
        challengeId,
        userId: u.id,
        hintIndex,
        penaltyPoints,
      });

      if (penaltyPoints > 0) {
        const events = await tx
          .select({ delta: competitionScoreEvents.pointsDelta })
          .from(competitionScoreEvents)
          .where(
            and(
              eq(competitionScoreEvents.competitionId, competitionId),
              eq(competitionScoreEvents.userId, u.id),
            ),
          );
        const currentTotal = events.reduce((a, b) => a + b.delta, 0);
        await tx.insert(competitionScoreEvents).values({
          competitionId,
          userId: u.id,
          challengeId,
          eventType: 'hint_penalty',
          pointsDelta: -penaltyPoints,
          runningTotal: Math.max(0, currentTotal - penaltyPoints),
          reason: `Unlocked hint #${hintIndex + 1} on ${ch.title}`,
        });
      }

      return {
        alreadyUnlocked: false,
        penaltyPoints,
        hintText: ch.hintsJson[hintIndex],
      };
    });

    broadcastCyberWarPublicEvent(competitionId, 'cyberwar:leaderboard', { reason: 'hint_penalty' });
    res.json(result);
  });

  router.post('/events/:id/challenges/:chId/submit', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    const challengeId = parsePositiveIntId(req.params.chId);
    if (!competitionId || !challengeId) {
      return res.status(400).json({ error: 'Invalid competition or challenge ID.' });
    }

    const rate = await checkUserAndIpRateLimit({
      namespace: 'cw:sub',
      userId: u.id,
      ip: getTrustedClientIp(req),
      resourceKey: challengeId,
      userMaxAttempts: 12,
      ipMaxAttempts: 24,
      windowMs: 60_000,
      lockoutMs: 2 * 60_000,
    });
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        error: `Submission rate limit reached. Wait ${rate.retryAfterSeconds}s.`,
      });
    }

    const parsedBody = flagSubmitBodySchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0]?.message || 'Invalid flag submission.' });
    }
    const submittedFlag = sanitizeText(parsedBody.data.flag, 160);
    if (!submittedFlag) {
      return res.status(400).json({ error: 'Flag submission cannot be empty.' });
    }

    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    const [ch] = await db
      .select()
      .from(ctfChallenges)
      .where(and(eq(ctfChallenges.id, challengeId), eq(ctfChallenges.competitionId, competitionId)))
      .limit(1);
    if (!comp || !ch) return res.status(404).json({ error: 'Challenge not found.' });

    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';

    const accessWindow = evaluateCompetitionAccessWindow({
      startsAt: comp.startsAt,
      endsAt: comp.endsAt,
      registrationOpensAt: comp.registrationOpensAt,
      registrationDeadline: comp.registrationDeadline,
      timezone: comp.timezone,
      registrationOpen: comp.registrationOpen,
      lifecycleState: comp.lifecycleState,
      status: comp.status,
      archivedAt: comp.archivedAt,
      submissionsDisabled: comp.submissionsDisabled,
      isStaff,
    });
    if (!accessWindow.canSubmitFlags) {
      return res.status(403).json({
        error: accessWindow.submissionBlockReason || 'Flag submissions are closed for this competition window.',
        isPastDeadline: accessWindow.isPastDeadline,
      });
    }
    if (ch.requiresIsolationInfra && !getExternalRunnerConfigStatus().configured) {
      return res.status(503).json({
        error: 'External isolated MicroVM runner is not provisioned; live VM challenge submissions are blocked safely.',
      });
    }

    const [reg] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);
    if (!reg && !isStaff) {
      return res.status(403).json({ error: 'Register with the Room Code before submitting flags.' });
    }
    if (reg && ['suspended', 'disqualified', 'pending_approval'].includes(reg.status)) {
      return res.status(403).json({ error: `Cannot submit flags while status is ${reg.status}.` });
    }

    const suspicious = detectSuspiciousInput(submittedFlag);
    const suspicionScore = suspicious.isSuspicious ? 60 : rate.remaining <= 2 ? 25 : 0;

    const txResult = await db.transaction(async (tx) => {
      // Serialize concurrent/reconnected submissions for the same (competition, user, challenge) safely within int32 bounds
      const lockKey2 = ((Math.imul(u.id, 2654435761) ^ Math.imul(challengeId, 2246822519)) | 0);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${competitionId}, ${lockKey2})`);

      let [inst] = await tx
        .select()
        .from(participantChallengeInstances)
        .where(
          and(
            eq(participantChallengeInstances.competitionId, competitionId),
            eq(participantChallengeInstances.challengeId, challengeId),
            eq(participantChallengeInstances.userId, u.id),
          ),
        )
        .limit(1);

      if (!inst) {
        const seed = deriveParticipantSeed({
          competitionId,
          challengeId,
          userId: u.id,
          resetCount: 0,
        });
        const derived = deriveParticipantFlag({
          flagTemplate: ch.flagTemplate,
          staticFlagHash: ch.flagHash,
          randomizedPerParticipant: ch.randomizedPerParticipant,
          instanceSeed: seed,
        });
        const evidence = buildParticipantEvidenceVariant({
          baseAttachmentContent: ch.attachmentContent,
          instanceSeed: seed,
          previewToken: derived.previewToken,
          randomizedPerParticipant: ch.randomizedPerParticipant,
        });
        const [createdInst] = await tx
          .insert(participantChallengeInstances)
          .values({
            competitionId,
            challengeId,
            userId: u.id,
            instanceSeed: seed,
            dynamicFlagHash: derived.flagHash,
            evidenceVariantJson: {
              artifactText: evidence.artifactText,
              variantMarker: evidence.variantMarker,
            },
          })
          .returning();
        inst = createdInst;
      }

      const priorEvents = await tx
        .select()
        .from(competitionScoreEvents)
        .where(
          and(
            eq(competitionScoreEvents.competitionId, competitionId),
            eq(competitionScoreEvents.userId, u.id),
          ),
        );

      const alreadyFullSolved = priorEvents.some(
        (ev) => ev.eventType === 'solve' && ev.challengeId === challengeId && ev.pointsDelta > 0,
      );
      const currentTotal = priorEvents.reduce((a, b) => a + b.pointsDelta, 0);

      // Check full challenge flag first
      const expectedMainHash = ch.randomizedPerParticipant ? inst.dynamicFlagHash : ch.flagHash;
      const mainMatched = verifyFlagConstantTime(submittedFlag, expectedMainHash);

      if (mainMatched) {
        if (alreadyFullSolved) {
          return {
            ok: true,
            duplicate: true,
            kind: 'full_solve' as const,
            pointsAwarded: 0,
            runningTotal: Math.max(0, currentTotal),
            message: 'Already solved — duplicate submission ignored without duplicate points.',
          };
        }

        // Subtract any already-awarded required objective partial credit so total stays capped at basePoints
        const priorPartialForCh = priorEvents
          .filter((ev) => ev.eventType === 'partial_objective' && ev.challengeId === challengeId)
          .reduce((a, b) => a + b.pointsDelta, 0);
        const remainingAward = Math.max(10, ch.basePoints - priorPartialForCh);
        const nextTotal = Math.max(0, currentTotal + remainingAward);

        await tx.insert(ctfSubmissions).values({
          challengeId,
          userId: u.id,
          competitionId,
          submittedFlagMasked: maskFlag(submittedFlag),
          isCorrect: true,
          pointsAwarded: remainingAward,
          ipAddress: req.ip ?? null,
          suspicionScore,
        });

        await tx.insert(competitionScoreEvents).values({
          competitionId,
          userId: u.id,
          challengeId,
          eventType: 'solve',
          pointsDelta: remainingAward,
          runningTotal: nextTotal,
          reason: `Solved ${ch.title} (+${remainingAward} pts)`,
        });

        await tx
          .update(participantChallengeInstances)
          .set({
            solvedAt: new Date(),
            attemptCount: sql`${participantChallengeInstances.attemptCount} + 1`,
            draftAnswer: '',
            lastSavedAt: new Date(),
          })
          .where(eq(participantChallengeInstances.id, inst.id));

        await tx
          .update(ctfChallenges)
          .set({ solveCount: sql`${ctfChallenges.solveCount} + 1` })
          .where(eq(ctfChallenges.id, challengeId));

        if (reg) {
          const solvedNow = new Set([
            ...priorEvents.filter((e) => e.eventType === 'solve' && e.challengeId).map((e) => e.challengeId!),
            challengeId,
          ]);
          const nextBadges = new Set<string>(reg.earnedBadgesJson ?? []);
          nextBadges.add('CW_FIRST_BLOOD_SOLVER');
          if (solvedNow.size >= 3) nextBadges.add('CW_OPERATOR_TRIPLE');
          if (ch.isAdvanced) nextBadges.add('CW_ELITE_BREAKER');
          const nextStages = new Set<string>(reg.completedStageIdsJson ?? []);
          nextStages.add(ch.pool);

          await tx
            .update(competitionRegistrations)
            .set({
              completedStageIdsJson: Array.from(nextStages),
              earnedBadgesJson: Array.from(nextBadges),
              lastSyncedAt: new Date(),
            })
            .where(eq(competitionRegistrations.id, reg.id));
        }

        return {
          ok: true,
          duplicate: false,
          kind: 'full_solve' as const,
          pointsAwarded: remainingAward,
          runningTotal: nextTotal,
          explanation: ch.explanationAfterSolve,
          message: `Flag verified! +${remainingAward} points credited.`,
        };
      }

      // Check partial credit objectives if enabled
      const objectives: ChallengeObjectiveSpec[] = Array.isArray(ch.objectivesJson)
        ? ch.objectivesJson
        : [];
      const matchedObjective = objectives.find((o) =>
        verifyFlagConstantTime(submittedFlag, o.flagHash),
      );

      if (matchedObjective && (ch.partialCreditEnabled || comp.scoringConfigJson?.partialCreditEnabled)) {
        const unlockedIds = new Set(inst.unlockedObjectiveIdsJson ?? []);
        if (unlockedIds.has(matchedObjective.id)) {
          return {
            ok: true,
            duplicate: true,
            kind: 'partial_objective' as const,
            pointsAwarded: 0,
            runningTotal: Math.max(0, currentTotal),
            message: `Objective "${matchedObjective.title}" already credited.`,
          };
        }

        const nextUnlocked = Array.from(new Set([...unlockedIds, matchedObjective.id]));
        const nextTotal = Math.max(0, currentTotal + matchedObjective.points);

        await tx.insert(ctfSubmissions).values({
          challengeId,
          userId: u.id,
          competitionId,
          submittedFlagMasked: maskFlag(submittedFlag),
          isCorrect: true,
          pointsAwarded: matchedObjective.points,
          ipAddress: req.ip ?? null,
          suspicionScore,
        });

        await tx.insert(competitionScoreEvents).values({
          competitionId,
          userId: u.id,
          challengeId,
          objectiveId: matchedObjective.id,
          eventType: 'partial_objective',
          pointsDelta: matchedObjective.points,
          runningTotal: nextTotal,
          reason: `Objective "${matchedObjective.title}" on ${ch.title} (+${matchedObjective.points} pts)`,
        });

        await tx
          .update(participantChallengeInstances)
          .set({ unlockedObjectiveIdsJson: nextUnlocked })
          .where(eq(participantChallengeInstances.id, inst.id));

        return {
          ok: true,
          duplicate: false,
          kind: 'partial_objective' as const,
          objectiveTitle: matchedObjective.title,
          pointsAwarded: matchedObjective.points,
          runningTotal: nextTotal,
          message: `Partial objective "${matchedObjective.title}" verified! +${matchedObjective.points} points.`,
        };
      }

      // Incorrect submission
      const wrongPenalty = Math.max(0, Number(comp.scoringConfigJson?.wrongFlagPenalty ?? 0));
      const nextTotal = Math.max(0, currentTotal - wrongPenalty);

      await tx.insert(ctfSubmissions).values({
        challengeId,
        userId: u.id,
        competitionId,
        submittedFlagMasked: maskFlag(submittedFlag),
        isCorrect: false,
        pointsAwarded: wrongPenalty > 0 ? -wrongPenalty : 0,
        ipAddress: req.ip ?? null,
        suspicionScore,
      });

      if (wrongPenalty > 0) {
        await tx.insert(competitionScoreEvents).values({
          competitionId,
          userId: u.id,
          challengeId,
          eventType: 'wrong_flag_penalty',
          pointsDelta: -wrongPenalty,
          runningTotal: nextTotal,
          reason: `Wrong flag penalty on ${ch.title} (-${wrongPenalty} pts)`,
        });
      }

      await tx
        .update(participantChallengeInstances)
        .set({
          attemptCount: sql`${participantChallengeInstances.attemptCount} + 1`,
          lastSavedAt: new Date(),
        })
        .where(eq(participantChallengeInstances.id, inst.id));

      return {
        ok: false,
        duplicate: false,
        kind: 'incorrect' as const,
        pointsAwarded: wrongPenalty > 0 ? -wrongPenalty : 0,
        runningTotal: nextTotal,
        message:
          wrongPenalty > 0
            ? `Incorrect flag. -${wrongPenalty} penalty points applied.`
            : 'Incorrect flag. Verify your evidence instance seed and try again.',
      };
    });

    if (reg) {
      await db
        .update(competitionRegistrations)
        .set({ lastActivityAt: new Date(), lastSyncedAt: new Date() })
        .where(eq(competitionRegistrations.id, reg.id));
    }

    if (txResult.ok && !txResult.duplicate) {
      broadcastCyberWarPublicEvent(competitionId, 'cyberwar:leaderboard', { reason: txResult.kind, challengeId });
    }

    res.status(txResult.ok ? 200 : 400).json(txResult);
  });

  router.post('/events/:id/heartbeat', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = Number(req.params.id);
    const deltaMs = Math.max(0, Math.min(60_000, Math.round(Number(req.body?.deltaMs || 15_000))));

    const [reg] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);
    if (!reg) return res.json({ tracked: false });

    const [updated] = await db
      .update(competitionRegistrations)
      .set({
        totalMeasuredActiveMs: reg.totalMeasuredActiveMs + deltaMs,
        lastActivityAt: new Date(),
      })
      .where(eq(competitionRegistrations.id, reg.id))
      .returning();

    res.json({
      tracked: true,
      totalMeasuredActiveMs: updated.totalMeasuredActiveMs,
    });
  });

  router.get('/events/:id/leaderboard', optionalAuth, requireSectionEnabled('leaderboard'), async (req: AuthRequest, res) => {
    const competitionId = Number(req.params.id);
    await reconcileSingleCyberWarEvent(competitionId);
    const snapshot = await computeLeaderboardSnapshot(competitionId);
    if (!snapshot) return res.status(404).json({ error: 'Competition not found.' });

    const viewerId = req.dbUser?.id ?? null;
    let viewerIsSuperAdmin = false;
    let viewerIsStaff = false;
    if (req.dbUser) {
      const ctx = await getUserStaffContext(req.dbUser);
      viewerIsSuperAdmin = ctx.effectiveRole === 'SUPER_ADMIN';
      viewerIsStaff = ctx.isActive && ctx.effectiveRole !== 'NONE';
    }

    const viewerRegistered =
      viewerId !== null && snapshot.ranked.some((r) => r.userId === viewerId);
    const visible = isEventVisibleToParticipant({
      registrationStatus: snapshot.comp.registrationStatus,
      registrationOpen: snapshot.comp.registrationOpen,
      lifecycleState: snapshot.comp.lifecycleState,
      isRegisteredParticipant: viewerRegistered,
      isStaff: viewerIsStaff,
    });
    if (!visible) {
      return res.status(404).json({ error: 'Competition not found.' });
    }

    const sanitized = sanitizeSoloLeaderboard({
      ranked: snapshot.ranked,
      viewerUserId: viewerId,
      viewerIsSuperAdmin,
      publicTopCount: 10,
    }).map((row) => ({
      ...row,
      username: sanitizePublicHandle(row.username, row.userId),
    }));

    const queryText = sanitizeText(String(req.query.q || ''), 60).toLowerCase();
    const filtered = queryText
      ? sanitized.filter(
          (row) =>
            row.username.toLowerCase().includes(queryText) ||
            row.playerId.toLowerCase().includes(queryText),
        )
      : sanitized;

    const limit = Math.max(5, Math.min(100, Number(req.query.limit || 25)));
    const page = Math.max(1, Number(req.query.page || 1));
    const start = (page - 1) * limit;
    const paged = filtered.slice(start, start + limit);

    const myRow =
      viewerId !== null ? sanitized.find((row) => row.userId === viewerId) ?? null : null;

    res.json({
      competitionId,
      freezeLeaderboard: snapshot.comp.freezeLeaderboard,
      scoresFrozenAt: snapshot.comp.scoresFrozenAt,
      totalParticipants: sanitized.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      topThree: sanitized.slice(0, 3),
      entries: paged,
      myRow,
      privacyNotice:
        'Public leaderboard exposes username & Player ID only. Top 10 ranks show scores publicly; ranks > 10 mask scores except to the participant and Super Admin.',
    });
  });

  router.get('/events/:id/incidents', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = Number(req.params.id);
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp || comp.participationMode !== 'solo_only') {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }
    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';
    const [reg] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);
    if (
      !isEventVisibleToParticipant({
        registrationStatus: comp.registrationStatus,
        registrationOpen: comp.registrationOpen,
        lifecycleState: comp.lifecycleState,
        isRegisteredParticipant: Boolean(reg),
        isStaff,
      })
    ) {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }
    const rows = await db
      .select()
      .from(competitionIncidents)
      .where(
        and(
          eq(competitionIncidents.competitionId, competitionId),
          eq(competitionIncidents.reporterUserId, u.id),
        ),
      )
      .orderBy(desc(competitionIncidents.createdAt));
    res.json({ incidents: rows });
  });

  router.post('/events/:id/incidents', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = Number(req.params.id);
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp || comp.participationMode !== 'solo_only') {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }
    const staffCtx = await getUserStaffContext(u);
    const isStaff = staffCtx.isActive && staffCtx.effectiveRole !== 'NONE';
    const category = sanitizeText(String(req.body?.category || 'scoring_dispute'), 40);
    const severity = ['low', 'medium', 'high', 'critical'].includes(String(req.body?.severity))
      ? String(req.body.severity)
      : 'medium';
    const title = sanitizeText(String(req.body?.title || ''), 140);
    const description = sanitizeText(String(req.body?.description || ''), 2000);
    if (title.length < 4 || description.length < 10) {
      return res.status(400).json({ error: 'Incident title (min 4 chars) and description (min 10 chars) are required.' });
    }

    const accusedStaffId = req.body?.accusedStaffId ? Number(req.body.accusedStaffId) : null;
    const accusedUserId = req.body?.accusedUserId ? Number(req.body.accusedUserId) : null;
    const incidentCode = generateIncidentCode();

    const [reg] = await db
      .select()
      .from(competitionRegistrations)
      .where(
        and(
          eq(competitionRegistrations.competitionId, competitionId),
          eq(competitionRegistrations.userId, u.id),
        ),
      )
      .limit(1);

    if (
      !isEventVisibleToParticipant({
        registrationStatus: comp.registrationStatus,
        registrationOpen: comp.registrationOpen,
        lifecycleState: comp.lifecycleState,
        isRegisteredParticipant: Boolean(reg),
        isStaff,
      })
    ) {
      return res.status(404).json({ error: 'CYBER WAR competition not found.' });
    }

    const [created] = await db
      .insert(competitionIncidents)
      .values({
        incidentCode,
        competitionId,
        reporterUserId: u.id,
        accusedUserId,
        accusedStaffId,
        category,
        severity,
        title,
        description,
        evidenceSnapshotJson: {
          reporterPlayerId: reg?.playerId ?? null,
          submittedAt: new Date().toISOString(),
        },
        status: 'open',
      })
      .returning();

    broadcastCyberWarStaffEvent(competitionId, 'cyberwar:incident', {
      incidentCode,
      category,
      severity,
    });

    res.status(201).json({ incident: created });
  });

  router.post('/events/:id/incidents/:incidentId/appeal', requireAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const competitionId = Number(req.params.id);
    const incidentId = Number(req.params.incidentId);
    const appealNote = sanitizeText(String(req.body?.appealNote || ''), 1200);
    if (appealNote.length < 10) {
      return res.status(400).json({ error: 'Please explain your appeal reason (min 10 characters).' });
    }

    const [inc] = await db
      .select()
      .from(competitionIncidents)
      .where(
        and(
          eq(competitionIncidents.id, incidentId),
          eq(competitionIncidents.competitionId, competitionId),
        ),
      )
      .limit(1);
    if (!inc || inc.reporterUserId !== u.id) {
      return res.status(404).json({ error: 'Incident record not found.' });
    }

    const [updated] = await db
      .update(competitionIncidents)
      .set({ status: 'appealed', appealNote, updatedAt: new Date() })
      .where(eq(competitionIncidents.id, inc.id))
      .returning();

    broadcastCyberWarStaffEvent(competitionId, 'cyberwar:incident', {
      incidentCode: inc.incidentCode,
      status: 'appealed',
    });

    res.json({ incident: updated });
  });

  return router;
}

export function createCyberWarAdminRouter(): Router {
  const router = patchRouterAsyncErrors(Router());

  const isEventAllowedForStaff = (ctx: EffectiveStaffContext, compId: number | null | undefined): boolean => {
    if (ctx.effectiveRole === 'SUPER_ADMIN') return true;
    if (!compId || !Number.isFinite(compId)) return true;
    if (ctx.assignedEventIds.length > 0 && !ctx.assignedEventIds.includes(compId)) {
      return false;
    }
    return true;
  };

  const withStaffCapability = (cap?: CyberWarCapability) => {
    return async (req: AuthRequest, res: any, next: any) => {
      if (!req.dbUser) return res.status(401).json({ error: 'Authentication required.' });
      const mfaCheck = checkPrivilegedMfaEnforcement(req);
      if (!mfaCheck.allowed) {
        return res.status(403).json({ code: mfaCheck.code, error: mfaCheck.error });
      }
      const ctx = await getUserStaffContext(req.dbUser);
      if (!ctx.isActive || ctx.effectiveRole === 'NONE') {
        return res.status(403).json({ error: 'Active CYBER WAR competition staff authorization required.' });
      }
      const compId = req.params.id ? Number(req.params.id) : undefined;
      if (Number.isFinite(compId) && !isEventAllowedForStaff(ctx, compId)) {
        return res.status(403).json({
          error: `Forbidden: CYBER WAR staff (${ctx.effectiveRole}) is not assigned to event #${compId}.`,
        });
      }
      if (cap && !hasCyberWarCapability(ctx, cap, Number.isFinite(compId) ? compId : undefined)) {
        return res.status(403).json({
          error: `Forbidden: CYBER WAR role (${ctx.effectiveRole}) lacks capability "${cap}".`,
        });
      }
      (req as any).staffCtx = ctx;
      next();
    };
  };

  // Bootstrap admin portal state
  router.get('/bootstrap', requireAuth, withStaffCapability(), async (req: AuthRequest, res) => {
    await reconcileAllCyberWarEvents();
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const [soloComps, categories, templates, staffList, backupChecks, allRooms, regCounts] =
      await Promise.all([
        db
          .select()
          .from(competitions)
          .where(eq(competitions.participationMode, 'solo_only'))
          .orderBy(desc(competitions.createdAt)),
        db.select().from(competitionCategories).orderBy(competitionCategories.sortOrder),
        db.select().from(competitionTemplates).orderBy(desc(competitionTemplates.createdAt)),
        db
          .select({
            id: staffMemberships.id,
            userId: staffMemberships.userId,
            staffCode: staffMemberships.staffCode,
            internalRole: staffMemberships.internalRole,
            status: staffMemberships.status,
            assignedEventIdsJson: staffMemberships.assignedEventIdsJson,
            permissionsJson: staffMemberships.permissionsJson,
            notes: staffMemberships.notes,
            hiredAt: staffMemberships.hiredAt,
            revokedAt: staffMemberships.revokedAt,
            username: users.username,
            displayName: users.displayName,
            email: users.email,
            platformRole: users.role,
          })
          .from(staffMemberships)
          .innerJoin(users, eq(staffMemberships.userId, users.id)),
        db.select().from(systemBackupChecks).orderBy(desc(systemBackupChecks.createdAt)).limit(10),
        db.select().from(rooms),
        db
          .select({
            competitionId: competitionRegistrations.competitionId,
            count: sql<number>`count(*)::int`,
          })
          .from(competitionRegistrations)
          .groupBy(competitionRegistrations.competitionId),
      ]);

    const countMap = new Map(regCounts.map((r) => [r.competitionId, r.count]));
    const canSeeRoomCode = hasCyberWarCapability(staffCtx, 'manage_room_code');
    const scopedSoloComps =
      staffCtx.effectiveRole !== 'SUPER_ADMIN' && staffCtx.assignedEventIds.length > 0
        ? soloComps.filter((c) => staffCtx.assignedEventIds.includes(c.id))
        : soloComps;
    const scopedStaffList =
      staffCtx.effectiveRole === 'SUPER_ADMIN'
        ? staffList
        : staffCtx.effectiveRole === 'EVENT_HEAD'
          ? staffList
              .filter(
                (s) =>
                  s.userId === req.dbUser!.id ||
                  staffCtx.assignedEventIds.length === 0 ||
                  (Array.isArray(s.assignedEventIdsJson) &&
                    s.assignedEventIdsJson.some((eid) => staffCtx.assignedEventIds.includes(eid))),
              )
              .map((s) => ({
                ...s,
                email: s.userId === req.dbUser!.id ? s.email : null,
              }))
          : staffList
              .filter((s) => s.userId === req.dbUser!.id)
              .map((s) => ({ ...s, email: s.email }));

    res.json({
      staffContext: {
        effectiveRole: staffCtx.effectiveRole,
        capabilities: Array.from(staffCtx.capabilities),
        assignedEventIds: staffCtx.assignedEventIds,
        delegatableCapabilities: CYBER_WAR_EXPLICITLY_DELEGATABLE_CAPABILITIES,
      },
      events: scopedSoloComps.map((c) => {
        const room = allRooms.find((r) => r.competitionId === c.id);
        const regStatus = normalizeRegistrationStatus(c.registrationStatus, c.registrationOpen);
        return {
          ...c,
          registrationStatus: regStatus,
          registrationBadgeLabel: resolveRegistrationStatusBadge(regStatus).label,
          registrationConfigJson: normalizeRegistrationConfig(c.registrationConfigJson),
          rulesHistoryJson: Array.isArray(c.rulesHistoryJson) ? c.rulesHistoryJson : [],
          registeredCount: countMap.get(c.id) ?? 0,
          room: room
            ? {
                id: room.id,
                name: room.name,
                isActive: room.isActive,
                isLocked: room.isLocked,
                maxParticipants: room.maxParticipants,
                usageCount: room.usageCount,
                roomCode: canSeeRoomCode ? room.roomCode : 'RESTRICTED_TO_SUPER_ADMIN',
              }
            : null,
        };
      }),
      categories,
      templates,
      staff: scopedStaffList,
      backupChecks: staffCtx.effectiveRole === 'SUPER_ADMIN' ? backupChecks : [],
      externalRunner: getExternalRunnerConfigStatus(),
      difficulties: CYBER_WAR_DIFFICULTIES,
      pools: CYBER_WAR_POOLS,
      lifecycleStates: COMPETITION_LIFECYCLE_STATES,
      registrationStatuses: REGISTRATION_STATUSES,
      reportTypes: CYBER_WAR_REPORT_TYPES,
    });
  });

  // Categories management
  router.post('/categories', requireAuth, withStaffCapability('manage_challenges'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const name = sanitizeText(String(req.body?.name || ''), 60);
    const description = sanitizeText(String(req.body?.description || ''), 240);
    if (name.length < 2) return res.status(400).json({ error: 'Category name required.' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const [created] = await db
      .insert(competitionCategories)
      .values({ slug, name, description, isDefault: false, isActive: true, sortOrder: 99, createdById: actor.id })
      .onConflictDoUpdate({
        target: competitionCategories.slug,
        set: { name, description, isActive: true },
      })
      .returning();
    res.status(201).json({ category: created });
  });

  router.patch('/categories/:catId', requireAuth, withStaffCapability('manage_challenges'), async (req: AuthRequest, res) => {
    const catId = Number(req.params.catId);
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.isActive === 'boolean') patch.isActive = req.body.isActive;
    if (typeof req.body?.name === 'string') patch.name = sanitizeText(req.body.name, 60);
    const [updated] = await db
      .update(competitionCategories)
      .set(patch)
      .where(eq(competitionCategories.id, catId))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Category not found.' });
    res.json({ category: updated });
  });

  // Templates
  router.post('/templates', requireAuth, withStaffCapability('manage_competition_builder'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const name = sanitizeText(String(req.body?.name || ''), 120);
    const description = sanitizeText(String(req.body?.description || ''), 300);
    if (name.length < 3) return res.status(400).json({ error: 'Template name required.' });
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36)}-${crypto.randomBytes(2).toString('hex')}`;
    const [created] = await db
      .insert(competitionTemplates)
      .values({
        slug,
        name,
        description,
        participationMode: 'solo_only',
        configJson: (req.body?.configJson && typeof req.body.configJson === 'object' ? req.body.configJson : {}) as Record<string, unknown>,
        createdById: actor.id,
      })
      .returning();
    res.status(201).json({ template: created });
  });

  // Stage A-F Builder: Create Solo Event
  router.post('/events', requireAuth, withStaffCapability('manage_competition_builder'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const name = sanitizeText(String(req.body?.name || ''), 120);
    const description = sanitizeText(String(req.body?.description || ''), 1000);
    if (name.length < 3) return res.status(400).json({ error: 'Event name (min 3 chars) required.' });

    const startsAt = req.body?.startsAt ? new Date(req.body.startsAt) : new Date(Date.now() + 7 * 86_400_000);
    const endsAt = req.body?.endsAt ? new Date(req.body.endsAt) : new Date(startsAt.getTime() + 8 * 3_600_000);
    const eventCode = `EVT-CW-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${crypto.randomBytes(2).toString('hex')}`;
    const scoringConfig: CyberWarScoringConfig = {
      pointsMode: req.body?.scoringConfig?.pointsMode === 'dynamic' ? 'dynamic' : 'fixed',
      partialCreditEnabled: req.body?.scoringConfig?.partialCreditEnabled !== false,
      hintPenaltyMode: ['fixed', 'percentage', 'none'].includes(req.body?.scoringConfig?.hintPenaltyMode)
        ? req.body.scoringConfig.hintPenaltyMode
        : 'fixed',
      wrongFlagPenalty: Math.max(0, Math.round(Number(req.body?.scoringConfig?.wrongFlagPenalty ?? 0))),
      bonusEnabled: req.body?.scoringConfig?.bonusEnabled !== false,
      speedBonusDisabled: true, // Always enforced off per spec
      tieBreakChallengeId: null,
    };

    const rulesTextVal = sanitizeText(String(req.body?.rulesText || 'Individual / Solo competition rules apply.'), 4000);
    const registrationConfig = normalizeRegistrationConfig(
      (req.body?.registrationConfig || DEFAULT_CYBER_WAR_REGISTRATION_CONFIG) as Partial<CyberWarRegistrationConfig>,
    );
    const initialRulesHistory: CyberWarRulesHistoryEntry[] = [
      {
        version: 1,
        rulesText: rulesTextVal,
        materialChange: false,
        summary: 'Initial official rules version created in Competition Builder.',
        changedByEmail: actor.email,
        changedAt: new Date().toISOString(),
      },
    ];

    const [created] = await db
      .insert(competitions)
      .values({
        slug,
        eventCode,
        name,
        description: description || `${name} — Solo Cybersecurity Competition`,
        instructions: sanitizeText(String(req.body?.instructions || ''), 2000),
        gameMode: 'cyber_war_solo',
        participationMode: 'solo_only',
        status: 'draft',
        lifecycleState: 'Draft',
        registrationStatus: 'hidden',
        registrationOpen: false,
        registrationConfigJson: registrationConfig,
        rulesHistoryJson: initialRulesHistory,
        totalCapacity: Math.max(5, Math.min(2000, Math.round(Number(req.body?.totalCapacity ?? 100)))),
        perTeamCapacity: 1,
        maxTeams: 0,
        enrollmentPolicy: 'solo_room_code_only',
        scoringSystem: 'fixed_ledger',
        scoringConfigJson: scoringConfig,
        rulesText: rulesTextVal,
        timezone: sanitizeText(String(req.body?.timezone || DEFAULT_EVENT_TIMEZONE), 40),
        startsAt,
        endsAt,
        durationMinutes: Math.max(30, Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000)),
        createdById: actor.id,
      })
      .returning();

    const roomCode = generateSecureCode('3977-CW', 3);
    const [room] = await db
      .insert(rooms)
      .values({
        competitionId: created.id,
        name: `${created.name} — Solo Room`,
        roomCode,
        isActive: true,
        isLocked: false,
        maxParticipants: created.totalCapacity,
        usageLimit: created.totalCapacity,
      })
      .returning();

    await db.insert(competitionVersions).values({
      competitionId: created.id,
      versionNumber: 1,
      governanceVersion: 1,
      snapshotJson: {
        name: created.name,
        totalCapacity: created.totalCapacity,
        scoringConfigJson: created.scoringConfigJson,
        rulesText: created.rulesText,
      },
      changeSummary: 'Created in Competition Builder (Draft).',
      changedById: actor.id,
    });

    res.status(201).json({ event: created, room });
  });

  router.patch('/events/:id', requireAuth, withStaffCapability('manage_competition_builder'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });
    const [existing] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Competition not found.' });

    // Check if caller is attempting to modify schedule fields (restricted to manage_schedule)
    const attemptedScheduleEdit =
      (req.body?.startsAt !== undefined &&
        new Date(req.body.startsAt).getTime() !== existing.startsAt.getTime()) ||
      (req.body?.endsAt !== undefined &&
        new Date(req.body.endsAt).getTime() !== existing.endsAt.getTime()) ||
      (req.body?.registrationOpensAt !== undefined &&
        (req.body.registrationOpensAt ? new Date(req.body.registrationOpensAt).getTime() : null) !==
          (existing.registrationOpensAt ? existing.registrationOpensAt.getTime() : null)) ||
      (req.body?.registrationDeadline !== undefined &&
        (req.body.registrationDeadline ? new Date(req.body.registrationDeadline).getTime() : null) !==
          (existing.registrationDeadline ? existing.registrationDeadline.getTime() : null)) ||
      (typeof req.body?.timezone === 'string' && req.body.timezone.trim() !== existing.timezone);

    if (attemptedScheduleEdit && !hasCyberWarCapability(staffCtx, 'manage_schedule', competitionId)) {
      return res.status(403).json({
        error: 'Forbidden: Only Super Admin (or explicitly delegated staff holding manage_schedule) may alter competition dates, times, or timezone.',
      });
    }

    const prevSnapshot: Record<string, unknown> = {
      name: existing.name,
      description: existing.description,
      instructions: existing.instructions,
      totalCapacity: existing.totalCapacity,
      startsAt: existing.startsAt.toISOString(),
      endsAt: existing.endsAt.toISOString(),
      scoringConfigJson: existing.scoringConfigJson,
      rulesText: existing.rulesText,
      approvalRequired: existing.approvalRequired,
      registrationOpen: existing.registrationOpen,
    };

    const patch: Record<string, unknown> = {
      version: existing.version + 1,
    };
    if (typeof req.body?.name === 'string') patch.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.description === 'string') patch.description = sanitizeText(req.body.description, 1000);
    if (typeof req.body?.instructions === 'string') patch.instructions = sanitizeText(req.body.instructions, 2000);
    if (typeof req.body?.eligibilityNotes === 'string') patch.eligibilityNotes = sanitizeText(req.body.eligibilityNotes, 600);
    if (typeof req.body?.approvalRequired === 'boolean') patch.approvalRequired = req.body.approvalRequired;
    if (typeof req.body?.registrationOpen === 'boolean') patch.registrationOpen = req.body.registrationOpen;
    if (req.body?.totalCapacity !== undefined) {
      patch.totalCapacity = Math.max(5, Math.min(2000, Math.round(Number(req.body.totalCapacity))));
    }

    if (req.body?.registrationConfigJson && typeof req.body.registrationConfigJson === 'object') {
      patch.registrationConfigJson = normalizeRegistrationConfig(
        req.body.registrationConfigJson as Partial<CyberWarRegistrationConfig>,
      );
    }

    let governanceBumped = false;
    const materialRulesChange = Boolean(req.body?.materialRulesChange);
    const rulesChangeSummary = sanitizeText(String(req.body?.rulesChangeSummary || req.body?.changeSummary || ''), 240);
    if (typeof req.body?.rulesText === 'string' && sanitizeText(req.body.rulesText, 4000) !== existing.rulesText) {
      const nextRules = sanitizeText(req.body.rulesText, 4000);
      const nextGovVersion = existing.governanceVersion + 1;
      const existingHistory = Array.isArray(existing.rulesHistoryJson) ? existing.rulesHistoryJson : [];
      const historyWithBaseline: CyberWarRulesHistoryEntry[] =
        existingHistory.length > 0
          ? existingHistory
          : [
              {
                version: existing.governanceVersion || 1,
                rulesText: existing.rulesText,
                materialChange: false,
                summary: 'Previous rules version snapshot preserved automatically.',
                changedByEmail: 'system@kali3977.internal',
                changedAt: existing.createdAt.toISOString(),
              },
            ];
      const nextHistory: CyberWarRulesHistoryEntry[] = [
        ...historyWithBaseline,
        {
          version: nextGovVersion,
          rulesText: nextRules,
          materialChange: materialRulesChange,
          summary:
            rulesChangeSummary ||
            (materialRulesChange ? 'Material rules update requiring renewed acceptance.' : 'Official rules updated.'),
          changedByEmail: actor.email,
          changedAt: new Date().toISOString(),
        },
      ];
      patch.rulesText = nextRules;
      patch.governanceVersion = nextGovVersion;
      patch.rulesHistoryJson = nextHistory;
      governanceBumped = true;
    }

    if (req.body?.scoringConfig && typeof req.body.scoringConfig === 'object') {
      const sc = req.body.scoringConfig;
      patch.scoringConfigJson = {
        pointsMode: sc.pointsMode === 'dynamic' ? 'dynamic' : 'fixed',
        partialCreditEnabled: sc.partialCreditEnabled !== false,
        hintPenaltyMode: ['fixed', 'percentage', 'none'].includes(sc.hintPenaltyMode)
          ? sc.hintPenaltyMode
          : existing.scoringConfigJson.hintPenaltyMode,
        wrongFlagPenalty: Math.max(0, Math.round(Number(sc.wrongFlagPenalty ?? 0))),
        bonusEnabled: sc.bonusEnabled !== false,
        speedBonusDisabled: true,
        tieBreakChallengeId:
          sc.tieBreakChallengeId === null
            ? null
            : Number.isFinite(Number(sc.tieBreakChallengeId))
              ? Number(sc.tieBreakChallengeId)
              : existing.scoringConfigJson.tieBreakChallengeId,
      };
    }

    const [updated] = await db
      .update(competitions)
      .set(patch)
      .where(eq(competitions.id, competitionId))
      .returning();

    const nextSnapshot: Record<string, unknown> = {
      name: updated.name,
      description: updated.description,
      instructions: updated.instructions,
      totalCapacity: updated.totalCapacity,
      startsAt: updated.startsAt.toISOString(),
      endsAt: updated.endsAt.toISOString(),
      scoringConfigJson: updated.scoringConfigJson,
      registrationConfigJson: updated.registrationConfigJson,
      rulesText: updated.rulesText,
      approvalRequired: updated.approvalRequired,
      registrationOpen: updated.registrationOpen,
    };

    const diffs = computeVersionDiff(prevSnapshot, nextSnapshot);
    const emergencyJustification = req.body?.emergencyJustification
      ? sanitizeText(String(req.body.emergencyJustification), 500)
      : null;

    await db.insert(competitionVersions).values({
      competitionId,
      versionNumber: updated.version,
      governanceVersion: updated.governanceVersion,
      snapshotJson: nextSnapshot,
      changeSummary:
        sanitizeText(String(req.body?.changeSummary || ''), 240) ||
        `Updated fields: ${diffs.map((d) => d.field).join(', ') || 'metadata'}`,
      emergencyJustification,
      changedById: actor.id,
    });

    if (governanceBumped && materialRulesChange) {
      await db
        .update(competitionRegistrations)
        .set({ requiresRulesReacceptance: true })
        .where(eq(competitionRegistrations.competitionId, competitionId));

      await dispatchCyberWarEventNotifications({
        competitionId,
        notificationKey: `rules_v${updated.governanceVersion}_${competitionId}`,
        type: 'cyberwar_rules_updated',
        title: `${updated.name} — Official Rules Updated (v${updated.governanceVersion})`,
        body:
          rulesChangeSummary ||
          'Material updates were made to the official CYBER WAR rules. Please review and re-accept the updated rules.',
        priority: updated.lifecycleState === 'Live' ? 'emergency' : 'warning',
        authorId: actor.id,
        includeRegisteredParticipants: true,
        includeStaff: true,
      });
    } else if (governanceBumped && updated.lifecycleState === 'Live') {
      await db.insert(competitionAnnouncements).values({
        competitionId,
        authorId: actor.id,
        priority: 'emergency',
        title: `Governance Amendment (v${updated.governanceVersion})`,
        body: emergencyJustification || 'Competition rules were amended during live operations. Review updated governance rules.',
      });
      broadcastCyberWarPublicEvent(competitionId, 'cyberwar:announcement', {
        title: `Governance Amendment (v${updated.governanceVersion})`,
        priority: 'emergency',
      });
    }

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_EVENT_UPDATED',
      resourceType: 'competition',
      resourceId: String(competitionId),
      competitionId,
      previousStateJson: prevSnapshot,
      newStateJson: nextSnapshot,
      ipAddress: req.ip,
    });

    res.json({ event: updated, diffs });
  });

  // Super Admin (or explicitly delegated manage_schedule) Event Schedule Management & Audit History
  router.get('/events/:id/schedule-history', requireAuth, withStaffCapability(), async (req, res) => {
    const competitionId = Number(req.params.id);
    const rows = await db
      .select()
      .from(competitionScheduleHistory)
      .where(eq(competitionScheduleHistory.competitionId, competitionId))
      .orderBy(desc(competitionScheduleHistory.createdAt));
    res.json({ history: rows });
  });

  router.post('/events/:id/schedule', requireAuth, withStaffCapability('manage_schedule'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });

    const [regCountRow, challRows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(competitionRegistrations)
        .where(eq(competitionRegistrations.competitionId, competitionId)),
      db.select({ lifecycleState: ctfChallenges.lifecycleState }).from(ctfChallenges).where(eq(ctfChallenges.competitionId, competitionId)),
    ]);

    const registeredCount = regCountRow[0]?.count ?? 0;
    const hasScheduledOrPublishedChallenges = challRows.some((c) =>
      ['Scheduled', 'Published', 'Approved'].includes(c.lifecycleState),
    );

    const reason = sanitizeText(String(req.body?.reason || ''), 500);
    const confirmed = Boolean(req.body?.confirmed);
    const confirmExpiredReopen = Boolean(req.body?.confirmExpiredReopen);
    const notifyParticipants = req.body?.notifyParticipants !== false;

    const validation = validateCompetitionScheduleUpdate({
      current: {
        lifecycleState: comp.lifecycleState,
        startsAt: comp.startsAt,
        endsAt: comp.endsAt,
        registrationOpensAt: comp.registrationOpensAt,
        registrationDeadline: comp.registrationDeadline,
        timezone: comp.timezone,
      },
      proposed: {
        startsAt: req.body?.startsAt ?? comp.startsAt,
        endsAt: req.body?.endsAt ?? comp.endsAt,
        registrationOpensAt:
          req.body?.registrationOpensAt === undefined ? comp.registrationOpensAt : req.body.registrationOpensAt,
        registrationDeadline:
          req.body?.registrationDeadline === undefined ? comp.registrationDeadline : req.body.registrationDeadline,
        timezone: req.body?.timezone ?? comp.timezone,
      },
      reason,
      confirmed,
      confirmExpiredReopen,
      hasScheduledOrPublishedChallenges,
      registeredCount,
    });

    if (!validation.ok || !validation.normalized) {
      const onlyConfirmationMissing =
        validation.errors.length > 0 &&
        validation.errors.every(
          (e) =>
            e.includes('confirmation') ||
            e.includes('reason') ||
            e.includes('reactivation'),
        );
      return res.status(onlyConfirmationMissing ? 409 : 400).json({
        error: validation.errors.join(' '),
        errors: validation.errors,
        warnings: validation.warnings,
        requiresConfirmation: validation.requiresConfirmation,
        requiresReason: validation.requiresReason,
        requiresExpiredReopenConfirmation: validation.requiresExpiredReopenConfirmation,
      });
    }

    const prevSnapshot: CompetitionScheduleSnapshot = {
      startsAt: comp.startsAt.toISOString(),
      endsAt: comp.endsAt.toISOString(),
      registrationOpensAt: comp.registrationOpensAt ? comp.registrationOpensAt.toISOString() : null,
      registrationDeadline: comp.registrationDeadline ? comp.registrationDeadline.toISOString() : null,
      timezone: comp.timezone,
      durationMinutes: comp.durationMinutes,
    };
    const nextSnapshot: CompetitionScheduleSnapshot = validation.normalized;

    // Prevent duplicate schedule notification dispatches for the same schedule transition key
    const bucket = Math.floor(Date.now() / 60_000);
    const notificationKey = crypto
      .createHash('sha256')
      .update(JSON.stringify({ competitionId, prevSnapshot, nextSnapshot, reason, bucket }))
      .digest('hex');

    const [alreadyRecorded] = await db
      .select()
      .from(competitionScheduleHistory)
      .where(eq(competitionScheduleHistory.notificationKey, notificationKey))
      .limit(1);

    if (alreadyRecorded) {
      return res.status(200).json({
        deduplicated: true,
        event: comp,
        historyEntry: alreadyRecorded,
        warnings: validation.warnings,
        notificationsSentCount: 0,
      });
    }

    const nextStartsAt = new Date(nextSnapshot.startsAt);
    const nextEndsAt = new Date(nextSnapshot.endsAt);
    const nextRegOpensAt = nextSnapshot.registrationOpensAt ? new Date(nextSnapshot.registrationOpensAt) : null;
    const nextRegDeadline = nextSnapshot.registrationDeadline ? new Date(nextSnapshot.registrationDeadline) : null;
    const resetManualOverrides = req.body?.resetManualOverrides !== false;

    const [updatedComp] = await db
      .update(competitions)
      .set({
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        registrationOpensAt: nextRegOpensAt,
        registrationDeadline: nextRegDeadline,
        timezone: nextSnapshot.timezone,
        durationMinutes: nextSnapshot.durationMinutes,
        version: comp.version + 1,
        ...(resetManualOverrides
          ? {
              manualRegOverride: false,
              manualLifecycleOverride: false,
              lastAutoTransitionKey: null,
              ...(confirmExpiredReopen ? { manuallyEndedAt: null } : {}),
            }
          : {}),
      })
      .where(eq(competitions.id, competitionId))
      .returning();

    await reconcileSingleCyberWarEvent(competitionId);
    const [reconciledComp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    const finalComp = reconciledComp || updatedComp;

    await db.insert(competitionVersions).values({
      competitionId,
      versionNumber: finalComp.version,
      governanceVersion: finalComp.governanceVersion,
      snapshotJson: {
        ...nextSnapshot,
        name: finalComp.name,
        totalCapacity: finalComp.totalCapacity,
      },
      changeSummary: `Schedule updated by ${actor.email}: ${reason || 'Admin schedule update'}`,
      changedById: actor.id,
    });

    // Notify registered solo participants & active staff once (deduplicated user IDs)
    let notificationsSentCount = 0;
    let notificationStatus: 'sent' | 'not_required' | 'deduplicated' = 'not_required';
    const isPublishedOrActive = ['Scheduled', 'Ready', 'Registration Open', 'Live', 'Paused', 'Emergency'].includes(
      comp.lifecycleState,
    );

    if (notifyParticipants && (isPublishedOrActive || registeredCount > 0)) {
      const [regUsers, staffUsers] = await Promise.all([
        db
          .select({ userId: competitionRegistrations.userId })
          .from(competitionRegistrations)
          .where(eq(competitionRegistrations.competitionId, competitionId)),
        db
          .select({ userId: staffMemberships.userId, assigned: staffMemberships.assignedEventIdsJson })
          .from(staffMemberships)
          .where(eq(staffMemberships.status, 'Active')),
      ]);

      const recipientIds = new Set<number>();
      for (const r of regUsers) recipientIds.add(r.userId);
      for (const s of staffUsers) {
        if (!Array.isArray(s.assigned) || s.assigned.length === 0 || s.assigned.includes(competitionId)) {
          recipientIds.add(s.userId);
        }
      }

      const prevRange = `${formatScheduleTimestamp(prevSnapshot.startsAt, prevSnapshot.timezone)} → ${formatScheduleTimestamp(prevSnapshot.endsAt, prevSnapshot.timezone)}`;
      const nextRange = `${formatScheduleTimestamp(nextSnapshot.startsAt, nextSnapshot.timezone)} → ${formatScheduleTimestamp(nextSnapshot.endsAt, nextSnapshot.timezone)}`;
      const notifTitle = `Schedule Updated: ${finalComp.name} (${finalComp.eventCode || competitionId})`;
      const notifBody = `Previous: ${prevRange}. Updated: ${nextRange} (${nextSnapshot.timezone}). Reason: ${reason || 'Super Admin schedule update'}.`;

      if (recipientIds.size > 0) {
        const rowsToInsert = Array.from(recipientIds).map((uid) => ({
          userId: uid,
          type: 'competition',
          title: notifTitle,
          body: notifBody,
        }));
        const insertedNotifs = await db.insert(notifications).values(rowsToInsert).returning();
        notificationsSentCount = insertedNotifs.length;
        notificationStatus = 'sent';
        for (const n of insertedNotifs) {
          broadcastUserNotification(n.userId, n);
        }
      }

      await db.insert(competitionAnnouncements).values({
        competitionId,
        authorId: actor.id,
        priority: comp.lifecycleState === 'Live' ? 'warning' : 'info',
        title: notifTitle,
        body: notifBody,
      });
    }

    const [historyEntry] = await db
      .insert(competitionScheduleHistory)
      .values({
        competitionId,
        previousScheduleJson: prevSnapshot,
        newScheduleJson: nextSnapshot,
        warningsJson: validation.warnings,
        reason: reason || 'Pre-publication schedule configuration',
        changedById: actor.id,
        changedByEmail: actor.email,
        notificationsSentCount,
        notificationStatus,
        notificationKey,
      })
      .returning();

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_SCHEDULE_UPDATED',
      resourceType: 'competition',
      resourceId: String(competitionId),
      competitionId,
      previousStateJson: prevSnapshot as unknown as Record<string, unknown>,
      newStateJson: nextSnapshot as unknown as Record<string, unknown>,
      ipAddress: req.ip,
    });

    broadcastCyberWarPublicEvent(competitionId, 'cyberwar:schedule_updated', {
      previousSchedule: prevSnapshot,
      newSchedule: nextSnapshot,
      reason: historyEntry.reason,
      changedAt: historyEntry.createdAt,
    });

    res.json({
      deduplicated: false,
      event: finalComp,
      historyEntry,
      warnings: validation.warnings,
      notificationsSentCount,
    });
  });

  router.post('/events/:id/duplicate', requireAuth, withStaffCapability('manage_competition_builder'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const sourceId = Number(req.params.id);
    const [src] = await db.select().from(competitions).where(eq(competitions.id, sourceId)).limit(1);
    if (!src) return res.status(404).json({ error: 'Source competition not found.' });

    const newCode = `EVT-CW-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const newSlug = `${src.slug}-copy-${crypto.randomBytes(2).toString('hex')}`;
    const [cloned] = await db
      .insert(competitions)
      .values({
        slug: newSlug,
        eventCode: newCode,
        name: `${src.name} (Clone)`,
        description: src.description,
        instructions: src.instructions,
        gameMode: src.gameMode,
        participationMode: 'solo_only',
        status: 'draft',
        lifecycleState: 'Draft',
        totalCapacity: src.totalCapacity,
        perTeamCapacity: 1,
        maxTeams: 0,
        enrollmentPolicy: 'solo_room_code_only',
        scoringSystem: src.scoringSystem,
        scoringConfigJson: { ...src.scoringConfigJson, tieBreakChallengeId: null },
        governanceJson: src.governanceJson,
        rulesText: src.rulesText,
        timezone: src.timezone,
        startsAt: src.startsAt,
        endsAt: src.endsAt,
        durationMinutes: src.durationMinutes,
        createdById: actor.id,
      })
      .returning();

    const [room] = await db
      .insert(rooms)
      .values({
        competitionId: cloned.id,
        name: `${cloned.name} — Solo Room`,
        roomCode: generateSecureCode('3977-CW', 3),
        isActive: true,
        isLocked: false,
        maxParticipants: cloned.totalCapacity,
      })
      .returning();

    res.status(201).json({ event: cloned, room });
  });

  router.get('/events/:id/versions', requireAuth, withStaffCapability(), async (req, res) => {
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });
    const rows = await db
      .select()
      .from(competitionVersions)
      .where(eq(competitionVersions.competitionId, competitionId))
      .orderBy(desc(competitionVersions.versionNumber));
    const versionsWithDiffs = rows.map((v, i) => ({
      ...v,
      diffs: i + 1 < rows.length ? computeVersionDiff(rows[i + 1].snapshotJson, v.snapshotJson) : [],
    }));
    res.json({ versions: versionsWithDiffs });
  });

  router.get('/events/:id/checklist', requireAuth, withStaffCapability(), async (req, res) => {
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });

    const [activeRooms, challs] = await Promise.all([
      db
        .select()
        .from(rooms)
        .where(and(eq(rooms.competitionId, competitionId), eq(rooms.isActive, true))),
      db.select().from(ctfChallenges).where(eq(ctfChallenges.competitionId, competitionId)),
    ]);

    const publishedReady = challs.filter(
      (c) => (c.lifecycleState === 'Approved' || c.lifecycleState === 'Published' || c.lifecycleState === 'Scheduled') && c.humanVerified && c.testHarnessStatus === 'passed',
    ).length;

    const checklist = buildCompetitionValidationChecklist({
      name: comp.name,
      participationMode: comp.participationMode,
      startsAt: comp.startsAt,
      endsAt: comp.endsAt,
      hasActiveRoomCode: activeRooms.some((r) => !r.isLocked),
      publishedChallengeCount: publishedReady,
      speedBonusDisabled: comp.scoringConfigJson?.speedBonusDisabled ?? true,
      rulesText: comp.rulesText,
    });

    res.json(checklist);
  });

  // Super Admin ONLY: Room Code Control
  router.post('/events/:id/room-code', requireAuth, withStaffCapability('manage_room_code'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });
    const [room] = await db.select().from(rooms).where(eq(rooms.competitionId, competitionId)).limit(1);
    if (!room) return res.status(404).json({ error: 'Competition room not found.' });

    const action = String(req.body?.action || 'update');
    let nextCode = room.roomCode;
    if (action === 'regenerate') {
      nextCode = generateSecureCode('3977-WAR', 3);
    } else if (typeof req.body?.roomCode === 'string' && req.body.roomCode.trim().length > 0) {
      const check = validateCustomRoomCode(req.body.roomCode);
      if (!check.valid) {
        return res.status(400).json({ error: check.error || 'Invalid custom room code.' });
      }
      nextCode = check.code;
    }

    const [updated] = await db
      .update(rooms)
      .set({
        roomCode: nextCode,
        isActive: typeof req.body?.isActive === 'boolean' ? req.body.isActive : room.isActive,
        isLocked: typeof req.body?.isLocked === 'boolean' ? req.body.isLocked : room.isLocked,
        maxParticipants: req.body?.maxParticipants
          ? Math.max(5, Number(req.body.maxParticipants))
          : room.maxParticipants,
      })
      .where(eq(rooms.id, room.id))
      .returning();

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_ROOM_CODE_UPDATED',
      resourceType: 'room',
      resourceId: String(room.id),
      competitionId,
      newStateJson: { isActive: updated.isActive, isLocked: updated.isLocked, action },
      ipAddress: req.ip,
    });

    res.json({ room: updated });
  });

  // Super Admin / Delegated Staff: Independent Registration Visibility & Access Control + Manual Override
  router.post(
    '/events/:id/registration-control',
    requireAuth,
    withStaffCapability('approve_lifecycle'),
    async (req: AuthRequest, res) => {
      const actor = req.dbUser!;
      const competitionId = Number(req.params.id);
      const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
      if (!comp) return res.status(404).json({ error: 'Competition not found.' });

      const action = String(req.body?.action || '').trim().toLowerCase();
      const allowedActions = ['hide', 'schedule', 'open', 'close', 'reopen', 'clear_override'] as const;
      if (!allowedActions.includes(action as (typeof allowedActions)[number])) {
        return res.status(400).json({
          error: 'Invalid registration action. Use hide, schedule, open, close, reopen, or clear_override.',
        });
      }

      const reason = sanitizeText(String(req.body?.reason || ''), 400);
      const confirmed = Boolean(req.body?.confirmed);
      const requiresOverrideConfirmation = action !== 'clear_override';
      if (requiresOverrideConfirmation && !confirmed) {
        return res.status(409).json({
          error: 'Explicit confirmation is required before changing CYBER WAR registration visibility/access.',
          requiresConfirmation: true,
        });
      }
      if (requiresOverrideConfirmation && reason.length < 5) {
        return res.status(400).json({
          error: 'Please provide an audit reason (minimum 5 characters) for this registration control change.',
        });
      }

      const prevState = {
        registrationStatus: comp.registrationStatus,
        registrationOpen: comp.registrationOpen,
        manualRegOverride: comp.manualRegOverride,
      };

      let nextRegStatus: RegistrationStatus = normalizeRegistrationStatus(comp.registrationStatus, comp.registrationOpen);
      let nextRegOpen = comp.registrationOpen;
      let nextManualOverride = comp.manualRegOverride;

      switch (action) {
        case 'hide':
          nextRegStatus = 'hidden';
          nextRegOpen = false;
          nextManualOverride = true;
          break;
        case 'schedule':
          nextRegStatus = 'scheduled';
          nextRegOpen = false;
          nextManualOverride = false;
          break;
        case 'open':
          nextRegStatus = 'open';
          nextRegOpen = true;
          nextManualOverride = true;
          break;
        case 'close':
          nextRegStatus = 'closed';
          nextRegOpen = false;
          nextManualOverride = true;
          break;
        case 'reopen':
          nextRegStatus = 'reopened';
          nextRegOpen = true;
          nextManualOverride = true;
          break;
        case 'clear_override':
          nextManualOverride = false;
          break;
      }

      const now = new Date();
      const [updated] = await db
        .update(competitions)
        .set({
          registrationStatus: nextRegStatus,
          registrationOpen: nextRegOpen,
          manualRegOverride: nextManualOverride,
          overrideReason: reason || comp.overrideReason,
          overrideById: actor.id,
          overrideAt: now,
          lastAutoTransitionKey: null,
        })
        .where(eq(competitions.id, competitionId))
        .returning();

      if (action === 'clear_override') {
        await reconcileSingleCyberWarEvent(competitionId);
      }

      const [finalComp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
      const effectiveComp = finalComp || updated;

      await writeCwAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: `CYBER_WAR_REGISTRATION_${action.toUpperCase()}`,
        resourceType: 'competition',
        resourceId: String(competitionId),
        competitionId,
        previousStateJson: prevState,
        newStateJson: {
          registrationStatus: effectiveComp.registrationStatus,
          registrationOpen: effectiveComp.registrationOpen,
          manualRegOverride: effectiveComp.manualRegOverride,
          reason,
        },
        ipAddress: req.ip,
      });

      let notificationsSentCount = 0;
      if (action === 'open' || action === 'reopen' || action === 'close') {
        const titleMap: Record<string, string> = {
          open: `${effectiveComp.name} — Registration Is Now Open`,
          reopen: `${effectiveComp.name} — Registration Reopened`,
          close: `${effectiveComp.name} — Registration Closed`,
        };
        const bodyMap: Record<string, string> = {
          open: `Super Admin opened solo registration for ${effectiveComp.name}. Visit Tournaments to register with the official Room Code. Note: ${reason}`,
          reopen: `Registration for ${effectiveComp.name} has been reopened by Super Admin. Existing registrations remain preserved. Note: ${reason}`,
          close: `Registration for ${effectiveComp.name} is now closed. Existing registered participants keep full access and progress. Note: ${reason}`,
        };
        notificationsSentCount = await dispatchCyberWarEventNotifications({
          competitionId,
          notificationKey: `manual_reg_${action}_${competitionId}_${Math.floor(now.getTime() / 60_000)}`,
          type: `cyberwar_registration_${action}`,
          title: titleMap[action],
          body: bodyMap[action],
          priority: action === 'close' ? 'warning' : 'info',
          authorId: actor.id,
          includeAllEligibleOnOpen: action === 'open' || action === 'reopen',
          includeRegisteredParticipants: true,
          includeStaff: true,
        });
      }

      broadcastCyberWarPublicEvent(competitionId, 'cyberwar:control_state', {
        lifecycleState: effectiveComp.lifecycleState,
        registrationStatus: effectiveComp.registrationStatus,
        registrationOpen: effectiveComp.registrationOpen,
        manualRegOverride: effectiveComp.manualRegOverride,
      });

      res.json({
        event: effectiveComp,
        notificationsSentCount,
        message: `Registration status updated to "${resolveRegistrationStatusBadge(
          normalizeRegistrationStatus(effectiveComp.registrationStatus, effectiveComp.registrationOpen),
        ).label}".`,
      });
    },
  );

  // Lifecycle & Live Control Room actions (independent from Registration Status, with Manual Override precedence)
  router.post('/events/:id/lifecycle', requireAuth, withStaffCapability('approve_lifecycle'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const competitionId = Number(req.params.id);
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });

    const targetState = req.body?.targetState as CompetitionLifecycleState | undefined;
    const reason = sanitizeText(String(req.body?.reason || ''), 400);
    const now = new Date();
    const patch: Record<string, unknown> = {};

    if (targetState) {
      if (!COMPETITION_LIFECYCLE_STATES.includes(targetState)) {
        return res.status(400).json({ error: 'Invalid competition lifecycle state.' });
      }
      const transCheck = validateCompetitionLifecycleTransition({
        currentState: comp.lifecycleState,
        targetState,
      });
      if (!transCheck.allowed) {
        return res.status(400).json({ error: transCheck.reason });
      }
      if (targetState === 'Emergency' || targetState === 'Paused') {
        const eff = evaluateEmergencyPauseEffect({ actorRole: staffCtx.effectiveRole });
        if (!eff.allowed) return res.status(403).json({ error: 'Unauthorized for pause/emergency control.' });
        if (eff.notifySuperAdmin) {
          const superAdmins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'owner'));
          for (const sa of superAdmins) {
            await db.insert(notifications).values({
              userId: sa.id,
              type: 'security',
              title: `CYBER WAR Emergency ${targetState} Triggered`,
              body: `${actor.email} (${staffCtx.effectiveRole}) set ${comp.name} to ${targetState}. Reason: ${reason || 'Control Room intervention'}`,
            });
          }
          broadcastCyberWarStaffEvent(competitionId, 'cyberwar:emergency_alert', {
            targetState,
            triggeredBy: actor.username,
          });
        }
      }

      patch.lifecycleState = targetState;
      patch.status =
        targetState === 'Live'
          ? 'active'
          : targetState === 'Paused' || targetState === 'Emergency'
            ? 'paused'
            : targetState === 'Ended'
              ? 'ended'
              : targetState === 'Completed' || targetState === 'Archived'
                ? 'completed'
                : 'registration_open';

      // Manual override precedence: prevents automatic scheduler from reverting manual Start/Pause/End
      if (['Live', 'Paused', 'Emergency', 'Ended'].includes(targetState)) {
        patch.manualLifecycleOverride = true;
        patch.overrideReason = reason || `Manual Control Room transition to ${targetState}`;
        patch.overrideById = actor.id;
        patch.overrideAt = now;
      }
      if (targetState === 'Live') {
        patch.submissionsDisabled = false;
      }
      if (targetState === 'Ended') {
        patch.manuallyEndedAt = now;
        patch.submissionsDisabled = true;
      }
      if (targetState === 'Completed') {
        patch.scoresFrozenAt = comp.scoresFrozenAt ?? now;
        patch.freezeLeaderboard = true;
        patch.resultsPublished = true;
        patch.submissionsDisabled = true;
      }
      if (targetState === 'Archived') {
        patch.archivedAt = now;
        patch.registrationOpen = false;
        patch.registrationStatus = 'closed';
        patch.submissionsDisabled = true;
      }
    }

    if (typeof req.body?.freezeLeaderboard === 'boolean') {
      patch.freezeLeaderboard = req.body.freezeLeaderboard;
      if (req.body.freezeLeaderboard && !comp.scoresFrozenAt) {
        patch.scoresFrozenAt = now;
      }
    }
    if (typeof req.body?.submissionsDisabled === 'boolean') {
      patch.submissionsDisabled = req.body.submissionsDisabled;
    }

    const [updated] = await db
      .update(competitions)
      .set(patch)
      .where(eq(competitions.id, competitionId))
      .returning();

    let notificationsSentCount = 0;
    if (targetState && ['Live', 'Paused', 'Emergency', 'Ended'].includes(targetState) && targetState !== comp.lifecycleState) {
      const resumed = targetState === 'Live' && (comp.lifecycleState === 'Paused' || comp.lifecycleState === 'Emergency');
      const title =
        targetState === 'Live'
          ? resumed
            ? `${updated.name} — Competition Resumed`
            : `${updated.name} — Competition Started (LIVE)`
          : targetState === 'Paused'
            ? `${updated.name} — Competition Paused`
            : targetState === 'Emergency'
              ? `${updated.name} — Emergency Pause Active`
              : `${updated.name} — Competition Ended`;
      const body =
        targetState === 'Live'
          ? `${resumed ? 'Competition has resumed' : 'Competition is now live'}. ${reason ? `Note: ${reason}` : 'Challenge arena and flag submissions are active.'}`
          : targetState === 'Ended'
            ? `Competition has ended. Flag submissions are closed while all verified scores and progress are preserved. ${reason ? `Reason: ${reason}` : ''}`
            : `Competition state changed to ${targetState}. ${reason ? `Reason: ${reason}` : 'All participant progress is safely preserved.'}`;

      notificationsSentCount = await dispatchCyberWarEventNotifications({
        competitionId,
        notificationKey: `lifecycle_${targetState}_${competitionId}_${Math.floor(now.getTime() / 60_000)}`,
        type: `cyberwar_lifecycle_${targetState.toLowerCase()}`,
        title,
        body,
        priority: targetState === 'Emergency' ? 'emergency' : targetState === 'Paused' || targetState === 'Ended' ? 'warning' : 'info',
        authorId: actor.id,
        includeRegisteredParticipants: true,
        includeStaff: true,
      });
    }

    broadcastCyberWarPublicEvent(competitionId, 'cyberwar:control_state', {
      lifecycleState: updated.lifecycleState,
      registrationStatus: updated.registrationStatus,
      freezeLeaderboard: updated.freezeLeaderboard,
      submissionsDisabled: updated.submissionsDisabled,
      manualLifecycleOverride: updated.manualLifecycleOverride,
    });

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_LIFECYCLE_UPDATED',
      resourceType: 'competition',
      resourceId: String(competitionId),
      competitionId,
      previousStateJson: { lifecycleState: comp.lifecycleState, manualLifecycleOverride: comp.manualLifecycleOverride },
      newStateJson: { ...patch, reason },
      ipAddress: req.ip,
    });

    res.json({ event: updated, notificationsSentCount });
  });

  // Announcements
  router.post('/events/:id/announcements', requireAuth, withStaffCapability('manage_competition_builder'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const title = sanitizeText(String(req.body?.title || ''), 140);
    const body = sanitizeText(String(req.body?.body || ''), 1200);
    const priority = ['info', 'warning', 'emergency'].includes(String(req.body?.priority))
      ? String(req.body.priority)
      : 'info';
    if (!title || !body) return res.status(400).json({ error: 'Title and body required.' });

    const [created] = await db
      .insert(competitionAnnouncements)
      .values({ competitionId, authorId: actor.id, priority, title, body })
      .returning();

    broadcastCyberWarPublicEvent(competitionId, 'cyberwar:announcement', {
      announcement: created,
    });
    res.status(201).json({ announcement: created });
  });

  // Challenge Studio Routes
  router.get('/events/:id/challenges', requireAuth, withStaffCapability('manage_challenges'), async (req, res) => {
    const competitionId = Number(req.params.id);
    const [challs, testRuns, versions] = await Promise.all([
      db.select().from(ctfChallenges).where(eq(ctfChallenges.competitionId, competitionId)).orderBy(ctfChallenges.id),
      db.select().from(challengeTestRuns).orderBy(desc(challengeTestRuns.createdAt)),
      db.select().from(challengeVersions).orderBy(desc(challengeVersions.versionNumber)),
    ]);

    res.json({
      challenges: challs.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        category: c.category,
        difficulty: c.difficulty,
        cyberWarDifficulty: c.cyberWarDifficulty,
        pool: c.pool,
        lifecycleState: c.lifecycleState,
        creationMethod: c.creationMethod,
        aiAssistedDraft: c.aiAssistedDraft,
        humanVerified: c.humanVerified,
        humanVerifiedAt: c.humanVerifiedAt,
        randomizedPerParticipant: c.randomizedPerParticipant,
        flagTemplate: c.flagTemplate,
        partialCreditEnabled: c.partialCreditEnabled,
        isTieBreaker: c.isTieBreaker,
        isAdvanced: c.isAdvanced,
        objectivesCount: (c.objectivesJson ?? []).length,
        dependenciesJson: c.dependenciesJson,
        hintsJson: c.hintsJson,
        hintPenaltiesJson: c.hintPenaltiesJson,
        referenceWalkthrough: c.referenceWalkthrough,
        testHarnessStatus: c.testHarnessStatus,
        lastTestedAt: c.lastTestedAt,
        requiresIsolationInfra: c.requiresIsolationInfra,
        description: c.description,
        basePoints: c.basePoints,
        flagFormat: c.flagFormat,
        attachmentName: c.attachmentName,
        solveCount: c.solveCount,
        published: c.published,
        recentTestRun: testRuns.find((t) => t.challengeId === c.id) ?? null,
        versionsCount: versions.filter((v) => v.challengeId === c.id).length,
      })),
    });
  });

  router.post('/events/:id/challenges', requireAuth, withStaffCapability('manage_challenges'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const title = sanitizeText(String(req.body?.title || ''), 120);
    const description = sanitizeText(String(req.body?.description || ''), 2400);
    const flag = sanitizeText(String(req.body?.flag || ''), 120);
    if (title.length < 3 || description.length < 10 || flag.length < 4) {
      return res.status(400).json({ error: 'Title, description (10+ chars), and flag (4+ chars) are required.' });
    }

    const cwDiff = CYBER_WAR_DIFFICULTIES.includes(req.body?.cyberWarDifficulty)
      ? (req.body.cyberWarDifficulty as CyberWarDifficulty)
      : 'Operator';
    const pool = CYBER_WAR_POOLS.includes(req.body?.pool) ? (req.body.pool as CyberWarPool) : 'Standard';
    const basePoints = Math.max(10, Math.min(5000, Math.round(Number(req.body?.basePoints || 200))));
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${crypto.randomBytes(2).toString('hex')}`;
    const rawObjs = Array.isArray(req.body?.objectives) ? req.body.objectives : [];
    const objectivesJson: ChallengeObjectiveSpec[] = rawObjs
      .filter((o: any) => o && typeof o.flag === 'string' && o.flag.trim().length >= 3)
      .map((o: any, idx: number) => ({
        id: sanitizeText(String(o.id || `obj-${idx + 1}`), 32),
        title: sanitizeText(String(o.title || `Objective ${idx + 1}`), 120),
        description: sanitizeText(String(o.description || ''), 240),
        points: Math.max(5, Math.round(Number(o.points || 50))),
        optional: Boolean(o.optional),
        hidden: Boolean(o.hidden),
        stage: idx + 1,
        flagHash: hashFlag(String(o.flag).trim()),
      }));

    const [created] = await db
      .insert(ctfChallenges)
      .values({
        competitionId,
        slug,
        title,
        category: sanitizeText(String(req.body?.category || 'Web Security'), 60),
        difficulty: cwDiff === 'Initiate' ? 'Beginner' : cwDiff === 'Operator' ? 'Easy' : cwDiff === 'Specialist' ? 'Medium' : 'Hard',
        cyberWarDifficulty: cwDiff,
        pool,
        lifecycleState: 'Draft',
        creationMethod: 'manual',
        aiAssistedDraft: false,
        humanVerified: true,
        humanVerifiedById: actor.id,
        humanVerifiedAt: new Date(),
        randomizedPerParticipant: Boolean(req.body?.randomizedPerParticipant),
        flagTemplate: req.body?.flagTemplate ? sanitizeText(String(req.body.flagTemplate), 140) : null,
        partialCreditEnabled: Boolean(req.body?.partialCreditEnabled || objectivesJson.length > 0),
        isTieBreaker: Boolean(req.body?.isTieBreaker),
        isAdvanced: ['Elite', 'Nightmare', 'Impossible'].includes(cwDiff) || Boolean(req.body?.isAdvanced),
        objectivesJson,
        dependenciesJson: Array.isArray(req.body?.dependencies)
          ? req.body.dependencies.map((d: any) => sanitizeText(String(d), 60)).filter(Boolean)
          : [],
        hintsJson: Array.isArray(req.body?.hints)
          ? req.body.hints.map((h: any) => sanitizeText(String(h), 240)).filter(Boolean)
          : [],
        hintPenaltiesJson: Array.isArray(req.body?.hintPenalties)
          ? req.body.hintPenalties.map((n: any) => Math.max(0, Math.round(Number(n) || 0)))
          : [],
        referenceWalkthrough: sanitizeText(String(req.body?.referenceWalkthrough || ''), 2000),
        testHarnessStatus: 'untested',
        requiresIsolationInfra: Boolean(req.body?.requiresIsolationInfra),
        description,
        basePoints,
        currentPoints: basePoints,
        scoringMode: 'fixed',
        flagHash: hashFlag(flag),
        flagFormat: sanitizeText(String(req.body?.flagFormat || 'KALI3977{...}'), 40),
        explanationAfterSolve: sanitizeText(String(req.body?.explanationAfterSolve || ''), 800),
        attachmentName: req.body?.attachmentName ? sanitizeText(String(req.body.attachmentName), 80) : null,
        attachmentContent: req.body?.attachmentContent ? String(req.body.attachmentContent).slice(0, 12000) : null,
        published: false,
      })
      .returning();

    await db.insert(challengeVersions).values({
      challengeId: created.id,
      versionNumber: 1,
      snapshotJson: { title: created.title, pool: created.pool, basePoints: created.basePoints },
      changeNote: 'Manual challenge draft created.',
      changedById: actor.id,
    });

    res.status(201).json({ challenge: sanitizeChallengeForAdminApi(created) });
  });

  // Method 2: AI-Assisted Challenge Creation (mandatory human verification gate!)
  router.post('/events/:id/challenges/ai-draft', requireAuth, withStaffCapability('manage_challenges'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const topic = sanitizeText(String(req.body?.topic || ''), 200);
    const category = sanitizeText(String(req.body?.category || 'Web Security'), 60);
    const cyberWarDifficulty = CYBER_WAR_DIFFICULTIES.includes(req.body?.cyberWarDifficulty)
      ? (req.body.cyberWarDifficulty as CyberWarDifficulty)
      : 'Operator';
    const pool = CYBER_WAR_POOLS.includes(req.body?.pool) ? (req.body.pool as CyberWarPool) : 'Standard';
    const basePoints = Math.max(50, Math.min(2000, Math.round(Number(req.body?.basePoints || 250))));
    const randomizedPerParticipant = Boolean(req.body?.randomizedPerParticipant);

    if (topic.length < 4) return res.status(400).json({ error: 'Topic (min 4 chars) is required for AI draft generation.' });

    try {
      const draft = await generateAiAssistedChallengeDraft({
        topic,
        category,
        cyberWarDifficulty,
        pool,
        basePoints,
        randomizedPerParticipant,
      });

      const slug = `ai-${draft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${crypto.randomBytes(2).toString('hex')}`;
      const [created] = await db
        .insert(ctfChallenges)
        .values({
          competitionId,
          slug,
          title: draft.title,
          category,
          difficulty: cyberWarDifficulty === 'Initiate' ? 'Beginner' : cyberWarDifficulty === 'Operator' ? 'Easy' : cyberWarDifficulty === 'Specialist' ? 'Medium' : 'Hard',
          cyberWarDifficulty,
          pool,
          lifecycleState: 'Draft',
          creationMethod: 'ai_assisted',
          aiAssistedDraft: true,
          humanVerified: false, // Strictly false until explicit human reviewer approval!
          randomizedPerParticipant,
          flagTemplate: draft.flagTemplate,
          isAdvanced: ['Elite', 'Nightmare', 'Impossible'].includes(cyberWarDifficulty),
          hintsJson: draft.hints,
          hintPenaltiesJson: draft.hints.map(() => 25),
          referenceWalkthrough: draft.referenceWalkthrough,
          testHarnessStatus: 'untested',
          requiresIsolationInfra: false,
          description: draft.description,
          basePoints,
          currentPoints: basePoints,
          scoringMode: 'fixed',
          flagHash: hashFlag(draft.flag),
          explanationAfterSolve: draft.explanationAfterSolve,
          attachmentName: draft.attachmentName,
          attachmentContent: draft.attachmentContent,
          published: false,
        })
        .returning();

      await writeCwAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CYBER_WAR_AI_CHALLENGE_DRAFT_GENERATED',
        resourceType: 'ctf_challenge',
        resourceId: String(created.id),
        competitionId,
        newStateJson: { title: created.title, humanVerified: false, lifecycleState: 'Draft' },
        ipAddress: req.ip,
      });

      res.status(201).json({ challenge: sanitizeChallengeForAdminApi(created) });
    } catch (err) {
      logStructuredError('cyber_war.ai_draft_failed', err);
      res.status(502).json({
        error: 'Unable to generate AI challenge draft right now.',
      });
    }
  });

  // Method 3: JSON / ZIP Package Import
  router.post('/events/:id/challenges/import', requireAuth, withStaffCapability('manage_challenges'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = parsePositiveIntId(req.params.id);
    if (!competitionId) return res.status(400).json({ error: 'Invalid competition ID.' });

    let rawManifest: Record<string, unknown> | null = null;
    let attachmentOverride: { name: string; content: string } | null = null;

    if (typeof req.body?.zipBase64 === 'string' && req.body.zipBase64.length > 0) {
      try {
        const buf = Buffer.from(req.body.zipBase64, 'base64');
        const extracted = await validateAndExtractChallengeZip(buf);
        if (!extracted.ok) {
          return res.status(400).json({ error: extracted.error });
        }
        rawManifest = extracted.manifest;
        attachmentOverride = extracted.attachment;
      } catch (err) {
        logStructuredError('cyber_war.zip_import_parse_failed', err);
        return res.status(400).json({
          error: 'Invalid or unsupported ZIP archive.',
        });
      }
    } else if (req.body?.manifest && typeof req.body.manifest === 'object') {
      rawManifest = req.body.manifest as Record<string, unknown>;
    }

    if (!rawManifest) {
      return res.status(400).json({ error: 'Provide either JSON manifest object or zipBase64 payload.' });
    }

    const validation = validateImportedChallengeManifest(rawManifest, attachmentOverride);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.errors.join(' '), errors: validation.errors });
    }
    const v = validation.value;
    const slug = `pkg-${v.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${crypto.randomBytes(2).toString('hex')}`;

    const [created] = await db
      .insert(ctfChallenges)
      .values({
        competitionId,
        slug,
        title: v.title,
        category: v.category,
        difficulty: v.cyberWarDifficulty === 'Initiate' ? 'Beginner' : v.cyberWarDifficulty === 'Operator' ? 'Easy' : v.cyberWarDifficulty === 'Specialist' ? 'Medium' : 'Hard',
        cyberWarDifficulty: v.cyberWarDifficulty,
        pool: v.pool,
        lifecycleState: 'Draft',
        creationMethod: 'package_import',
        aiAssistedDraft: false,
        humanVerified: true,
        humanVerifiedById: actor.id,
        humanVerifiedAt: new Date(),
        randomizedPerParticipant: v.randomizedPerParticipant,
        flagTemplate: v.flagTemplate,
        partialCreditEnabled: v.objectives.length > 0,
        isAdvanced: ['Elite', 'Nightmare', 'Impossible'].includes(v.cyberWarDifficulty),
        objectivesJson: v.objectives.map((o) => ({
          id: o.id,
          title: o.title,
          description: o.description,
          points: o.points,
          optional: o.optional,
          hidden: o.hidden,
          stage: o.stage,
          flagHash: hashFlag(o.flag),
        })),
        dependenciesJson: v.dependencies,
        hintsJson: v.hints,
        hintPenaltiesJson: v.hintPenalties,
        referenceWalkthrough: v.referenceWalkthrough,
        testHarnessStatus: 'untested',
        description: v.description,
        basePoints: v.basePoints,
        currentPoints: v.basePoints,
        scoringMode: 'fixed',
        flagHash: hashFlag(v.flag),
        flagFormat: v.flagFormat,
        explanationAfterSolve: v.explanationAfterSolve,
        attachmentName: v.attachmentName,
        attachmentContent: v.attachmentContent,
        published: false,
      })
      .returning();

    res.status(201).json({ challenge: sanitizeChallengeForAdminApi(created) });
  });

  router.post('/challenges/:chId/test', requireAuth, withStaffCapability('manage_challenges'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const chId = Number(req.params.chId);
    const [ch] = await db.select().from(ctfChallenges).where(eq(ctfChallenges.id, chId)).limit(1);
    if (!ch) return res.status(404).json({ error: 'Challenge not found.' });
    if (!isEventAllowedForStaff(staffCtx, ch.competitionId)) {
      return res.status(403).json({ error: 'Forbidden: Challenge belongs to an unassigned event.' });
    }

    const suite = evaluateChallengeTestHarness({
      title: ch.title,
      category: ch.category,
      difficulty: ch.difficulty,
      cyberWarDifficulty: ch.cyberWarDifficulty,
      pool: ch.pool,
      basePoints: ch.basePoints,
      flagHash: ch.flagHash,
      randomizedPerParticipant: ch.randomizedPerParticipant,
      flagTemplate: ch.flagTemplate,
      objectives: ch.objectivesJson,
      dependencies: ch.dependenciesJson,
      slug: ch.slug,
      referenceWalkthrough: ch.referenceWalkthrough,
      requiresIsolationInfra: ch.requiresIsolationInfra,
      externalRunnerConfigured: getExternalRunnerConfigStatus().configured,
    });

    const [run] = await db
      .insert(challengeTestRuns)
      .values({
        challengeId: chId,
        testerId: actor.id,
        passed: suite.passed,
        summary: suite.summary,
        detailsJson: { checks: suite.checks },
      })
      .returning();

    const [updated] = await db
      .update(ctfChallenges)
      .set({
        testHarnessStatus: suite.passed ? 'passed' : 'failed',
        lastTestedAt: new Date(),
        lifecycleState: suite.passed && ch.lifecycleState === 'Draft' ? 'Testing' : ch.lifecycleState,
      })
      .where(eq(ctfChallenges.id, chId))
      .returning();

    res.json({ challenge: sanitizeChallengeForAdminApi(updated), testRun: run, suite });
  });

  router.post('/challenges/:chId/verify-human', requireAuth, withStaffCapability('verify_ai_challenge'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const chId = Number(req.params.chId);
    const [ch] = await db.select().from(ctfChallenges).where(eq(ctfChallenges.id, chId)).limit(1);
    if (!ch) return res.status(404).json({ error: 'Challenge not found.' });
    if (!isEventAllowedForStaff(staffCtx, ch.competitionId)) {
      return res.status(403).json({ error: 'Forbidden: Challenge belongs to an unassigned event.' });
    }

    const verified = req.body?.verified !== false;
    const [updated] = await db
      .update(ctfChallenges)
      .set({
        humanVerified: verified,
        humanVerifiedById: verified ? actor.id : null,
        humanVerifiedAt: verified ? new Date() : null,
        lifecycleState: verified && ch.lifecycleState === 'Review' ? 'Approved' : ch.lifecycleState,
      })
      .where(eq(ctfChallenges.id, chId))
      .returning();

    res.json({ challenge: sanitizeChallengeForAdminApi(updated) });
  });

  router.post('/challenges/:chId/lifecycle', requireAuth, withStaffCapability('manage_challenges'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const chId = Number(req.params.chId);
    const [ch] = await db.select().from(ctfChallenges).where(eq(ctfChallenges.id, chId)).limit(1);
    if (!ch) return res.status(404).json({ error: 'Challenge not found.' });
    if (!isEventAllowedForStaff(staffCtx, ch.competitionId)) {
      return res.status(403).json({ error: 'Forbidden: Challenge belongs to an unassigned event.' });
    }

    const targetState = String(req.body?.targetState || '') as ChallengeLifecycleState;
    const gate = canTransitionChallengeLifecycle({
      challenge: {
        lifecycleState: ch.lifecycleState,
        creationMethod: ch.creationMethod,
        aiAssistedDraft: ch.aiAssistedDraft,
        humanVerified: ch.humanVerified,
        testHarnessStatus: ch.testHarnessStatus,
        flagHash: ch.flagHash,
      },
      targetState,
    });
    if (!gate.allowed) {
      return res.status(400).json({ error: gate.reason });
    }

    const [updated] = await db
      .update(ctfChallenges)
      .set({
        lifecycleState: targetState,
        published: targetState === 'Published',
        updatedAt: new Date(),
      })
      .where(eq(ctfChallenges.id, chId))
      .returning();

    if (targetState === 'Paused' || targetState === 'Retired') {
      await db
        .update(participantChallengeInstances)
        .set({ status: 'stopped' })
        .where(eq(participantChallengeInstances.challengeId, chId));
    }

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_CHALLENGE_LIFECYCLE',
      resourceType: 'ctf_challenge',
      resourceId: String(chId),
      competitionId: ch.competitionId,
      newStateJson: { lifecycleState: targetState, published: updated.published },
      ipAddress: req.ip,
    });

    res.json({ challenge: sanitizeChallengeForAdminApi(updated) });
  });

  // Registrations & Score Ledger Override
  router.get('/events/:id/registrations', requireAuth, withStaffCapability(), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const allowPii = canViewPlayerPii(actor);
    const competitionId = Number(req.params.id);
    const snapshot = await computeLeaderboardSnapshot(competitionId);
    const scoreByUser = new Map(snapshot?.ranked.map((r) => [r.userId, r]) ?? []);

    const rows = await db
      .select({
        reg: competitionRegistrations,
        username: users.username,
        displayName: users.displayName,
        email: users.email,
      })
      .from(competitionRegistrations)
      .innerJoin(users, eq(competitionRegistrations.userId, users.id))
      .where(eq(competitionRegistrations.competitionId, competitionId))
      .orderBy(desc(competitionRegistrations.createdAt));

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_VIEWED_COMPETITION_REGISTRATIONS',
      resourceType: 'competition',
      resourceId: String(competitionId),
      competitionId,
      newStateJson: {
        viewerRole: actor.role,
        piiIncluded: allowPii,
        recordCount: rows.length,
      },
      ipAddress: req.ip,
    });

    res.json({
      piiRedacted: !allowPii,
      registrations: rows.map((r) => {
        const safeHandle = sanitizePublicHandle(r.username, r.reg.userId);
        return {
          ...r.reg,
          username: safeHandle,
          displayName: sanitizePublicDisplayName(r.displayName, safeHandle, r.reg.userId),
          email: allowPii ? r.email : null,
          contactEmail: allowPii ? r.reg.contactEmail : null,
          studentId: allowPii ? r.reg.studentId : null,
          currentScore: scoreByUser.get(r.reg.userId)?.score ?? 0,
          currentRank: scoreByUser.get(r.reg.userId)?.rank ?? null,
          solvedCount: scoreByUser.get(r.reg.userId)?.solvedCount ?? 0,
        };
      }),
    });
  });

  // Export registered participant roster & submitted registration details (CSV / XLSX / PDF)
  router.get('/events/:id/registrations/export', requireAuth, withStaffCapability(), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const allowPii = canViewPlayerPii(actor);
    const competitionId = Number(req.params.id);
    const formatRaw = String(req.query.format || 'csv').toLowerCase();
    const format: ExportFormat = ['csv', 'xlsx', 'pdf', 'json'].includes(formatRaw)
      ? (formatRaw as ExportFormat)
      : 'csv';

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_EXPORTED_COMPETITION_REGISTRATIONS',
      resourceType: 'competition',
      resourceId: String(competitionId),
      competitionId,
      newStateJson: {
        viewerRole: actor.role,
        format,
        piiIncluded: allowPii,
      },
      ipAddress: req.ip,
    });

    const cacheKey = `cw:${competitionId}:registrations:${format}:${allowPii ? 'pii' : 'redacted'}`;
    const cached = cwExportCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      if (cached.disposition) res.setHeader('Content-Disposition', cached.disposition);
      return res.send(cached.body);
    }

    const [compRows, rows, scoreEvents, challs] = await Promise.all([
      db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1),
      db
        .select({
          reg: competitionRegistrations,
          username: users.username,
          displayName: users.displayName,
          email: users.email,
        })
        .from(competitionRegistrations)
        .innerJoin(users, eq(competitionRegistrations.userId, users.id))
        .where(eq(competitionRegistrations.competitionId, competitionId))
        .orderBy(desc(competitionRegistrations.createdAt)),
      db
        .select({
          id: competitionScoreEvents.id,
          userId: competitionScoreEvents.userId,
          challengeId: competitionScoreEvents.challengeId,
          objectiveId: competitionScoreEvents.objectiveId,
          eventType: competitionScoreEvents.eventType,
          pointsDelta: competitionScoreEvents.pointsDelta,
          createdAt: competitionScoreEvents.createdAt,
        })
        .from(competitionScoreEvents)
        .where(eq(competitionScoreEvents.competitionId, competitionId)),
      db
        .select({
          id: ctfChallenges.id,
          isAdvanced: ctfChallenges.isAdvanced,
          cyberWarDifficulty: ctfChallenges.cyberWarDifficulty,
          isTieBreaker: ctfChallenges.isTieBreaker,
        })
        .from(ctfChallenges)
        .where(eq(ctfChallenges.competitionId, competitionId)),
    ]);

    const comp = compRows[0];
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });

    const ranked = rankSoloParticipants(
      aggregateParticipantScores({
        participants: rows.map((r) => ({
          userId: r.reg.userId,
          playerId: r.reg.playerId,
          registrationStatus: r.reg.status,
          registeredAt: r.reg.createdAt,
          username: sanitizePublicHandle(r.username, r.reg.userId),
        })),
        events: scoreEvents,
        challengesById: new Map(challs.map((c) => [c.id, c])),
        tieBreakChallengeId: comp.scoringConfigJson?.tieBreakChallengeId ?? null,
      }),
    );
    const scoreByUser = new Map(ranked.map((r) => [r.userId, r]));

    const payload: StructuredReportPayload = {
      reportType: 'individual_player',
      title: `${comp.name} — Registered Solo Participants Roster`,
      competitionName: comp.name,
      eventCode: comp.eventCode || `EVT-${comp.id}`,
      generatedAt: new Date().toISOString(),
      columns: allowPii
        ? [
            'playerId',
            'username',
            'fullName',
            'institution',
            'studentId',
            'academicCourseYear',
            'contactEmail',
            'status',
            'rulesVersionAccepted',
            'requiresRulesReacceptance',
            'currentScore',
            'currentRank',
            'registeredAt',
          ]
        : [
            'playerId',
            'username',
            'displayName',
            'institution',
            'status',
            'rulesVersionAccepted',
            'requiresRulesReacceptance',
            'currentScore',
            'currentRank',
            'registeredAt',
          ],
      rows: rows.map((r): Record<string, string | number | boolean | null> => {
        const safeHandle = sanitizePublicHandle(r.username, r.reg.userId);
        const safeDisplay = sanitizePublicDisplayName(r.displayName, safeHandle, r.reg.userId);
        if (allowPii) {
          return {
            playerId: r.reg.playerId,
            username: safeHandle,
            fullName: r.reg.fullName || safeDisplay,
            institution: r.reg.institution || '',
            studentId: r.reg.studentId || '',
            academicCourseYear: r.reg.academicCourseYear || '',
            contactEmail: r.reg.contactEmail || r.email,
            status: r.reg.status,
            rulesVersionAccepted: r.reg.governanceVersionAccepted,
            requiresRulesReacceptance: r.reg.requiresRulesReacceptance ? 'yes' : 'no',
            currentScore: scoreByUser.get(r.reg.userId)?.score ?? 0,
            currentRank: scoreByUser.get(r.reg.userId)?.rank ?? '',
            registeredAt: r.reg.createdAt.toISOString(),
          };
        }
        return {
          playerId: r.reg.playerId,
          username: safeHandle,
          displayName: safeDisplay,
          institution: r.reg.institution || '',
          status: r.reg.status,
          rulesVersionAccepted: r.reg.governanceVersionAccepted,
          requiresRulesReacceptance: r.reg.requiresRulesReacceptance ? 'yes' : 'no',
          currentScore: scoreByUser.get(r.reg.userId)?.score ?? 0,
          currentRank: scoreByUser.get(r.reg.userId)?.rank ?? '',
          registeredAt: r.reg.createdAt.toISOString(),
        };
      }),
      summaryMetrics: {
        totalRegistrations: rows.length,
        registrationStatus: comp.registrationStatus,
        lifecycleState: comp.lifecycleState,
      },
    };

    const filenameBase = `${comp.slug}-registrations`;
    if (format === 'json') {
      const body = JSON.stringify(payload);
      const entry = {
        contentType: 'application/json; charset=utf-8',
        disposition: '',
        body,
      };
      cwExportCache.set(cacheKey, entry);
      res.setHeader('Content-Type', entry.contentType);
      return res.send(body);
    }
    if (format === 'csv') {
      const body = serializeReportToCsv(payload);
      const entry = {
        contentType: 'text/csv; charset=utf-8',
        disposition: `attachment; filename="${filenameBase}.csv"`,
        body,
      };
      cwExportCache.set(cacheKey, entry);
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Content-Disposition', entry.disposition);
      return res.send(body);
    }
    if (format === 'xlsx') {
      const buf = await serializeReportToXlsxBuffer(payload);
      const entry = {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        disposition: `attachment; filename="${filenameBase}.xlsx"`,
        body: buf,
      };
      cwExportCache.set(cacheKey, entry);
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Content-Disposition', entry.disposition);
      return res.send(buf);
    }
    const pdfBuf = await serializeReportToPdfBuffer(payload);
    const entry = {
      contentType: 'application/pdf',
      disposition: `attachment; filename="${filenameBase}.pdf"`,
      body: pdfBuf,
    };
    cwExportCache.set(cacheKey, entry);
    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Content-Disposition', entry.disposition);
    return res.send(pdfBuf);
  });

  router.patch('/registrations/:regId', requireAuth, withStaffCapability('approve_lifecycle'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const regId = Number(req.params.regId);
    const [existingReg] = await db
      .select({ id: competitionRegistrations.id, competitionId: competitionRegistrations.competitionId })
      .from(competitionRegistrations)
      .where(eq(competitionRegistrations.id, regId))
      .limit(1);
    if (!existingReg) return res.status(404).json({ error: 'Registration not found.' });
    if (!isEventAllowedForStaff(staffCtx, existingReg.competitionId)) {
      return res.status(403).json({ error: 'Forbidden: Registration belongs to an unassigned event.' });
    }
    const nextStatus = sanitizeText(String(req.body?.status || ''), 30);
    const allowed = ['pending_approval', 'registered', 'checked_in', 'suspended', 'disqualified', 'withdrawn'];
    if (!allowed.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid registration status.' });
    }
    const reason = sanitizeText(String(req.body?.reason || ''), 300);

    const [updated] = await db
      .update(competitionRegistrations)
      .set({
        status: nextStatus,
        eligibilityChecked: nextStatus === 'registered' || nextStatus === 'checked_in',
        approvedById: nextStatus === 'registered' ? actor.id : undefined,
        removalReason: nextStatus === 'suspended' || nextStatus === 'disqualified' ? reason : null,
      })
      .where(eq(competitionRegistrations.id, regId))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Registration not found.' });

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_REGISTRATION_STATUS',
      resourceType: 'competition_registration',
      resourceId: String(regId),
      competitionId: updated.competitionId,
      newStateJson: { status: nextStatus, reason },
      ipAddress: req.ip,
    });

    res.json({ registration: updated });
  });

  router.post('/events/:id/score-adjustment', requireAuth, withStaffCapability('override_scores'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const userId = Number(req.body?.userId);
    const pointsDelta = Math.round(Number(req.body?.pointsDelta || 0));
    const reason = sanitizeText(String(req.body?.reason || ''), 240);
    if (!userId || pointsDelta === 0 || reason.length < 4) {
      return res.status(400).json({ error: 'userId, non-zero pointsDelta, and reason required.' });
    }

    const events = await db
      .select({ delta: competitionScoreEvents.pointsDelta })
      .from(competitionScoreEvents)
      .where(and(eq(competitionScoreEvents.competitionId, competitionId), eq(competitionScoreEvents.userId, userId)));
    const curr = events.reduce((a, b) => a + b.delta, 0);

    const [ev] = await db
      .insert(competitionScoreEvents)
      .values({
        competitionId,
        userId,
        eventType: pointsDelta > 0 ? 'bonus' : 'manual_adjustment',
        pointsDelta,
        runningTotal: Math.max(0, curr + pointsDelta),
        reason,
        actorId: actor.id,
      })
      .returning();

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_MANUAL_SCORE_ADJUSTMENT',
      resourceType: 'competition_score_event',
      resourceId: String(ev.id),
      competitionId,
      newStateJson: { userId, pointsDelta, reason },
      ipAddress: req.ip,
    });

    broadcastCyberWarPublicEvent(competitionId, 'cyberwar:leaderboard', { reason: 'manual_adjustment' });
    res.status(201).json({ event: ev });
  });

  // Staff Hierarchy & Session Revocation
  router.post('/staff/assign', requireAuth, withStaffCapability('hire_or_delegate_staff'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const emailOrUsername = sanitizeText(String(req.body?.emailOrUsername || ''), 120).toLowerCase();
    const targetRole = String(req.body?.internalRole || 'EVENT_ASSOCIATE') as CyberWarInternalRole;

    const assignCheck = canAssignStaffRole({ actorRole: staffCtx.effectiveRole, targetRole });
    if (!assignCheck.allowed) return res.status(403).json({ error: assignCheck.reason });

    const requestedPerms = Array.isArray(req.body?.permissions)
      ? req.body.permissions.map((p: any) => String(p))
      : [];
    const delCheck = canDelegatePermissions({
      actorCapabilities: staffCtx.capabilities,
      requestedPermissions: requestedPerms,
    });
    if (!delCheck.allowed) {
      return res.status(403).json({
        error: `Cannot delegate privileges above your own authority: ${delCheck.deniedPermissions.join(', ')}`,
      });
    }

    const [targetUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, emailOrUsername))
      .limit(1);
    if (!targetUser) {
      return res.status(404).json({ error: `User with email "${emailOrUsername}" not found.` });
    }

    const staffCode = generateSecureCode(`STF-${targetRole === 'EVENT_HEAD' ? 'HD' : 'AS'}`, 2);
    const assignedEventIds = Array.isArray(req.body?.assignedEventIds)
      ? req.body.assignedEventIds.map((id: any) => Number(id)).filter(Number.isFinite)
      : [];

    const [saved] = await db
      .insert(staffMemberships)
      .values({
        userId: targetUser.id,
        staffCode,
        internalRole: targetRole,
        status: 'Active',
        hiredById: actor.id,
        assignedEventIdsJson: assignedEventIds,
        permissionsJson: requestedPerms,
        notes: sanitizeText(String(req.body?.notes || ''), 240),
      })
      .onConflictDoUpdate({
        target: staffMemberships.userId,
        set: {
          internalRole: targetRole,
          status: 'Active',
          assignedEventIdsJson: assignedEventIds,
          permissionsJson: requestedPerms,
          revokedAt: null,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Sync platform role safely for Express middleware compatibility
    if (targetUser.role !== 'owner') {
      await db
        .update(users)
        .set({ role: targetRole === 'EVENT_HEAD' ? 'event_admin' : 'moderator', updatedAt: new Date() })
        .where(eq(users.id, targetUser.id));
    }

    res.status(201).json({ staff: saved });
  });

  router.post('/staff/:userId/status', requireAuth, withStaffCapability('revoke_staff_session'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const targetUserId = Number(req.params.userId);
    const nextStatus = ['Active', 'Suspended', 'Revoked'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'Revoked';

    const [targetStaff] = await db
      .select()
      .from(staffMemberships)
      .where(eq(staffMemberships.userId, targetUserId))
      .limit(1);
    if (!targetStaff) return res.status(404).json({ error: 'Staff membership not found.' });

    const hierarchyCheck = canAssignStaffRole({
      actorRole: staffCtx.effectiveRole,
      targetRole: targetStaff.internalRole as CyberWarInternalRole,
    });
    if (!hierarchyCheck.allowed && staffCtx.effectiveRole !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: hierarchyCheck.reason });
    }

    const [updated] = await db
      .update(staffMemberships)
      .set({
        status: nextStatus,
        revokedAt: nextStatus === 'Revoked' ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(staffMemberships.id, targetStaff.id))
      .returning();

    if (nextStatus === 'Revoked' || nextStatus === 'Suspended') {
      await db.update(userSessions).set({ revoked: true }).where(eq(userSessions.userId, targetUserId));
      if (nextStatus === 'Revoked') {
        await db.update(users).set({ role: 'player', updatedAt: new Date() }).where(eq(users.id, targetUserId));
      }
      disconnectUserSockets(targetUserId);
    }

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_STAFF_STATUS_CHANGED',
      resourceType: 'staff_membership',
      resourceId: String(targetStaff.id),
      newStateJson: { targetUserId, nextStatus, sessionsRevoked: nextStatus !== 'Active' },
      ipAddress: req.ip,
    });

    res.json({ staff: updated });
  });

  // Private Staff Comms & Shift Handovers (isolated from participants)
  router.get('/events/:id/staff-comms', requireAuth, withStaffCapability('manage_staff_comms'), async (req, res) => {
    const competitionId = Number(req.params.id);
    const rows = await db
      .select({
        item: staffHandovers,
        authorUsername: users.username,
      })
      .from(staffHandovers)
      .innerJoin(users, eq(staffHandovers.authorStaffId, users.id))
      .where(eq(staffHandovers.competitionId, competitionId))
      .orderBy(desc(staffHandovers.createdAt));

    res.json({
      comms: rows.map((r) => ({ ...r.item, authorUsername: r.authorUsername })),
    });
  });

  router.post('/events/:id/staff-comms', requireAuth, withStaffCapability('manage_staff_comms'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const messageType = ['announcement', 'handover', 'issue', 'chat'].includes(String(req.body?.messageType))
      ? String(req.body.messageType)
      : 'handover';
    const subject = sanitizeText(String(req.body?.subject || 'Shift Note'), 140);
    const body = sanitizeText(String(req.body?.body || ''), 2000);
    if (!body) return res.status(400).json({ error: 'Message body required.' });

    const [created] = await db
      .insert(staffHandovers)
      .values({
        competitionId,
        authorStaffId: actor.id,
        messageType,
        shiftWindow: sanitizeText(String(req.body?.shiftWindow || 'General'), 60),
        subject,
        body,
      })
      .returning();

    broadcastCyberWarStaffEvent(competitionId, 'cyberwar:staff_comm', {
      id: created.id,
      messageType,
      subject,
    });
    res.status(201).json({ item: created });
  });

  // Incidents & Disputes Review (with self-review conflict-of-interest block + Legal Hold)
  router.get('/events/:id/incidents', requireAuth, withStaffCapability('review_incidents'), async (req, res) => {
    const competitionId = Number(req.params.id);
    const rows = await db
      .select({
        inc: competitionIncidents,
        reporterUsername: users.username,
      })
      .from(competitionIncidents)
      .innerJoin(users, eq(competitionIncidents.reporterUserId, users.id))
      .where(eq(competitionIncidents.competitionId, competitionId))
      .orderBy(desc(competitionIncidents.createdAt));

    res.json({
      incidents: rows.map((r) => ({ ...r.inc, reporterUsername: r.reporterUsername })),
    });
  });

  router.post('/incidents/:incidentId/review', requireAuth, withStaffCapability('review_incidents'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const incidentId = Number(req.params.incidentId);
    const [inc] = await db
      .select()
      .from(competitionIncidents)
      .where(eq(competitionIncidents.id, incidentId))
      .limit(1);
    if (!inc) return res.status(404).json({ error: 'Incident not found.' });
    if (!isEventAllowedForStaff(staffCtx, inc.competitionId)) {
      return res.status(403).json({ error: 'Forbidden: Incident belongs to an unassigned event.' });
    }

    const legalHoldChange =
      typeof req.body?.legalHold === 'boolean' && req.body.legalHold !== inc.legalHold
        ? req.body.legalHold
        : undefined;

    const reviewCheck = canStaffReviewIncident({
      actorUserId: actor.id,
      actorRole: staffCtx.effectiveRole,
      incident: inc,
      requestedLegalHoldChange: legalHoldChange,
    });
    if (!reviewCheck.allowed) {
      return res.status(403).json({ error: reviewCheck.reason });
    }

    const nextStatus = ['open', 'under_review', 'escalated', 'appealed', 'resolved', 'dismissed'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'under_review';
    const reviewNote = sanitizeText(String(req.body?.reviewNote || ''), 1000);

    const [updated] = await db
      .update(competitionIncidents)
      .set({
        status: nextStatus,
        legalHold: typeof req.body?.legalHold === 'boolean' ? req.body.legalHold : inc.legalHold,
        assignedReviewerId: actor.id,
        reviewNote: reviewNote || inc.reviewNote,
        resolvedAt: nextStatus === 'resolved' || nextStatus === 'dismissed' ? new Date() : inc.resolvedAt,
        updatedAt: new Date(),
      })
      .where(eq(competitionIncidents.id, inc.id))
      .returning();

    await writeCwAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'CYBER_WAR_INCIDENT_REVIEWED',
      resourceType: 'competition_incident',
      resourceId: String(inc.id),
      competitionId: inc.competitionId,
      newStateJson: { status: nextStatus, legalHold: updated.legalHold },
      ipAddress: req.ip,
    });

    res.json({ incident: updated });
  });

  // Live Analytics & 4 Separated Player Time Metrics
  router.get('/events/:id/analytics', requireAuth, withStaffCapability(), async (req, res) => {
    const competitionId = Number(req.params.id);
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });

    const [regs, challs, subs, instances, openIncidents] = await Promise.all([
      db
        .select({
          reg: competitionRegistrations,
          username: users.username,
        })
        .from(competitionRegistrations)
        .innerJoin(users, eq(competitionRegistrations.userId, users.id))
        .where(eq(competitionRegistrations.competitionId, competitionId)),
      db.select().from(ctfChallenges).where(eq(ctfChallenges.competitionId, competitionId)),
      db.select().from(ctfSubmissions).where(eq(ctfSubmissions.competitionId, competitionId)),
      db
        .select()
        .from(participantChallengeInstances)
        .where(eq(participantChallengeInstances.competitionId, competitionId)),
      db
        .select()
        .from(competitionIncidents)
        .where(
          and(
            eq(competitionIncidents.competitionId, competitionId),
            inArray(competitionIncidents.status, ['open', 'under_review', 'escalated', 'appealed']),
          ),
        ),
    ]);

    const playerTimeBreakdown = regs.map((r) => {
      const userInsts = instances.filter((i) => i.userId === r.reg.userId);
      const userSubTimes = subs.filter((s) => s.userId === r.reg.userId).map((s) => s.createdAt);
      const metrics = computeParticipantTimeMetrics({
        competitionStartsAt: comp.startsAt,
        competitionEndsAt: comp.endsAt,
        measuredActiveMs: r.reg.totalMeasuredActiveMs,
        instances: userInsts,
        submissionTimestamps: userSubTimes,
      });
      return {
        playerId: r.reg.playerId,
        username: r.username,
        ...metrics,
      };
    });

    res.json({
      summary: {
        registeredCount: regs.length,
        capacity: comp.totalCapacity,
        activeRecentlyCount: regs.filter(
          (r) => r.reg.lastActivityAt && Date.now() - r.reg.lastActivityAt.getTime() < 5 * 60_000,
        ).length,
        totalChallenges: challs.length,
        publishedChallenges: challs.filter((c) => c.published).length,
        totalSubmissions: subs.length,
        correctSolves: subs.filter((s) => s.isCorrect).length,
        openIncidentsCount: openIncidents.length,
        suspicionFlaggedCount: subs.filter((s) => s.suspicionScore > 0).length,
      },
      fairnessDisclosure:
        'Metrics separate total competition elapsed time, heartbeat-verified active time, per-challenge elapsed time, and submission intervals. Anomaly indicators are advisory only and never trigger automatic disqualification.',
      playerTimeBreakdown,
    });
  });

  // Report Center (7 Types × CSV/XLSX/PDF/JSON) & Approval
  router.get('/events/:id/reports', requireAuth, withStaffCapability('export_reports'), async (req, res) => {
    const competitionId = Number(req.params.id);
    const saved = await db
      .select()
      .from(competitionReports)
      .where(eq(competitionReports.competitionId, competitionId))
      .orderBy(desc(competitionReports.createdAt));
    res.json({ reports: saved });
  });

  router.post('/events/:id/reports', requireAuth, withStaffCapability('export_reports'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const reportType = String(req.body?.reportType || 'full_competition') as CyberWarReportType;
    if (!CYBER_WAR_REPORT_TYPES.includes(reportType)) {
      return res.status(400).json({ error: 'Invalid report type.' });
    }
    const payload = await buildCyberWarReportData(competitionId, reportType);
    if (!payload) return res.status(404).json({ error: 'Competition not found.' });

    const [saved] = await db
      .insert(competitionReports)
      .values({
        competitionId,
        reportType,
        title: payload.title,
        status: 'draft',
        generatedById: actor.id,
        summaryJson: {
          summaryMetrics: payload.summaryMetrics,
          rowsCount: payload.rows.length,
        },
      })
      .returning();

    res.status(201).json({ report: saved, preview: payload });
  });

  router.post('/reports/:reportId/approve', requireAuth, withStaffCapability('approve_reports'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const staffCtx: EffectiveStaffContext = (req as any).staffCtx;
    const reportId = Number(req.params.reportId);
    const [existingReport] = await db
      .select({ id: competitionReports.id, competitionId: competitionReports.competitionId })
      .from(competitionReports)
      .where(eq(competitionReports.id, reportId))
      .limit(1);
    if (!existingReport) return res.status(404).json({ error: 'Report not found.' });
    if (!isEventAllowedForStaff(staffCtx, existingReport.competitionId)) {
      return res.status(403).json({ error: 'Forbidden: Report belongs to an unassigned event.' });
    }
    const [updated] = await db
      .update(competitionReports)
      .set({ status: 'approved', approvedById: actor.id, approvedAt: new Date() })
      .where(eq(competitionReports.id, reportId))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Report not found.' });
    res.json({ report: updated });
  });

  router.get('/events/:id/reports/export', requireAuth, withStaffCapability('export_reports'), async (req, res) => {
    const competitionId = Number(req.params.id);
    const reportType = String(req.query.type || 'full_competition') as CyberWarReportType;
    const format = String(req.query.format || 'csv').toLowerCase() as ExportFormat;

    if (!CYBER_WAR_REPORT_TYPES.includes(reportType)) {
      return res.status(400).json({ error: 'Invalid report type.' });
    }
    if (!['csv', 'xlsx', 'pdf', 'json'].includes(format)) {
      return res.status(400).json({ error: 'Format must be csv, xlsx, pdf, or json.' });
    }

    const cacheKey = `cw:${competitionId}:report:${reportType}:${format}`;
    const cached = cwExportCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Content-Disposition', cached.disposition);
      return res.send(cached.body);
    }

    const payload = await buildCyberWarReportData(competitionId, reportType);
    if (!payload) return res.status(404).json({ error: 'Competition not found.' });

    const baseName = `cyberwar-${payload.eventCode.toLowerCase()}-${reportType}`;
    if (format === 'json') {
      const body = JSON.stringify(payload, null, 2);
      const entry = {
        contentType: 'application/json; charset=utf-8',
        disposition: `attachment; filename="${baseName}.json"`,
        body,
      };
      cwExportCache.set(cacheKey, entry);
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Content-Disposition', entry.disposition);
      return res.send(body);
    }
    if (format === 'csv') {
      const body = serializeReportToCsv(payload);
      const entry = {
        contentType: 'text/csv; charset=utf-8',
        disposition: `attachment; filename="${baseName}.csv"`,
        body,
      };
      cwExportCache.set(cacheKey, entry);
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Content-Disposition', entry.disposition);
      return res.send(body);
    }
    if (format === 'xlsx') {
      const buf = await serializeReportToXlsxBuffer(payload);
      const entry = {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        disposition: `attachment; filename="${baseName}.xlsx"`,
        body: buf,
      };
      cwExportCache.set(cacheKey, entry);
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Content-Disposition', entry.disposition);
      return res.send(buf);
    }

    const pdfBuf = await serializeReportToPdfBuffer(payload);
    const entry = {
      contentType: 'application/pdf',
      disposition: `attachment; filename="${baseName}.pdf"`,
      body: pdfBuf,
    };
    cwExportCache.set(cacheKey, entry);
    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Content-Disposition', entry.disposition);
    return res.send(pdfBuf);
  });

  // 7-Day Data Retention & Audited Cleanup (SUPER_ADMIN only)
  router.post('/events/:id/retention/preview', requireAuth, withStaffCapability('execute_retention_cleanup'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });

    const [incidents, instances, scoreEvents, subs] = await Promise.all([
      db.select().from(competitionIncidents).where(eq(competitionIncidents.competitionId, competitionId)),
      db.select().from(participantChallengeInstances).where(eq(participantChallengeInstances.competitionId, competitionId)),
      db.select({ count: sql<number>`count(*)::int` }).from(competitionScoreEvents).where(eq(competitionScoreEvents.competitionId, competitionId)),
      db.select({ count: sql<number>`count(*)::int` }).from(ctfSubmissions).where(eq(ctfSubmissions.competitionId, competitionId)),
    ]);

    const evaluation = evaluateRetentionCleanupEligibility({
      lifecycleState: comp.lifecycleState,
      endsAt: comp.endsAt,
      scoresFrozenAt: comp.scoresFrozenAt,
      openDisputesCount: incidents.filter((i) => !['resolved', 'dismissed'].includes(i.status)).length,
      legalHoldCount: incidents.filter((i) => i.legalHold).length,
    });

    await db.insert(dataCleanupAudits).values({
      competitionId,
      actorId: actor.id,
      mode: 'preview',
      eligibleRecordsCount: evaluation.eligible ? instances.length : 0,
      deletedRecordsJson: { transientInstancesCandidateCount: instances.length },
      preservedSummaryJson: {
        scoreLedgerEvents: scoreEvents[0]?.count ?? 0,
        submissionVerifications: subs[0]?.count ?? 0,
      },
      checksJson: evaluation as unknown as Record<string, unknown>,
    });

    res.json({
      evaluation,
      transientInstancesCount: instances.length,
      preservedCounts: {
        scoreLedgerEvents: scoreEvents[0]?.count ?? 0,
        submissionVerifications: subs[0]?.count ?? 0,
      },
    });
  });

  router.post('/events/:id/retention/execute', requireAuth, withStaffCapability('execute_retention_cleanup'), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const competitionId = Number(req.params.id);
    const [comp] = await db.select().from(competitions).where(eq(competitions.id, competitionId)).limit(1);
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });

    const incidents = await db
      .select()
      .from(competitionIncidents)
      .where(eq(competitionIncidents.competitionId, competitionId));

    const evaluation = evaluateRetentionCleanupEligibility({
      lifecycleState: comp.lifecycleState,
      endsAt: comp.endsAt,
      scoresFrozenAt: comp.scoresFrozenAt,
      openDisputesCount: incidents.filter((i) => !['resolved', 'dismissed'].includes(i.status)).length,
      legalHoldCount: incidents.filter((i) => i.legalHold).length,
    });

    if (!evaluation.eligible) {
      return res.status(400).json({
        error: `Retention cleanup blocked: ${evaluation.blockingReasons.join(' ')}`,
        evaluation,
      });
    }

    const cleared = await db
      .update(participantChallengeInstances)
      .set({ evidenceVariantJson: { purgedByRetentionAudit: true } })
      .where(eq(participantChallengeInstances.competitionId, competitionId))
      .returning({ id: participantChallengeInstances.id });

    await db.insert(dataCleanupAudits).values({
      competitionId,
      actorId: actor.id,
      mode: 'executed',
      eligibleRecordsCount: cleared.length,
      deletedRecordsJson: { purgedEvidencePayloads: cleared.length },
      preservedSummaryJson: {
        finalScoresPreserved: true,
        submissionsPreserved: true,
        auditLogsPreserved: true,
      },
      checksJson: evaluation as unknown as Record<string, unknown>,
    });

    res.json({ ok: true, purgedCount: cleared.length, evaluation });
  });

  // System Health & Backup Readiness Checks
  router.post('/system-checks', requireAuth, withStaffCapability(), async (req: AuthRequest, res) => {
    const actor = req.dbUser!;
    const [dbPing, runnerStatus] = await Promise.all([
      db.execute(sql`SELECT 1 AS ok`).then(() => true).catch(() => false),
      Promise.resolve(getExternalRunnerConfigStatus()),
    ]);

    const detailsJson = {
      databaseConnected: dbPing,
      flagHmacSecretConfigured: Boolean(process.env.FLAG_HMAC_SECRET),
      aiMentorGeminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      externalIsolationRunnerConnected: runnerStatus.configured,
      cloudSqlAutomatedBackupsNote:
        'Cloud SQL automated daily backups & PITR must be enabled in GCP console (asia-southeast1) outside container filesystem.',
      checkedAt: new Date().toISOString(),
    };

    const [created] = await db
      .insert(systemBackupChecks)
      .values({
        checkedById: actor.id,
        checkType: 'readiness_verification',
        status: dbPing ? 'verified' : 'degraded',
        detailsJson,
      })
      .returning();

    res.status(201).json({ check: created });
  });

  return router;
}
