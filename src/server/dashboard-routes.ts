import { Router, type Response, type NextFunction } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  achievements,
  auditLogs,
  books,
  courses,
  ctfChallenges,
  ctfSubmissions,
  dashboardStudioConfigs,
  kaliMissions,
  kaliUserMissionProgress,
  labs,
  labSessions,
  lessons,
  notifications,
  teamMembers,
  teams,
  userAchievements,
  userDashboardPreferences,
  userLessonProgress,
  users,
  vulnerabilityReports,
} from '../db/schema.ts';
import {
  checkPrivilegedMfaEnforcement,
  optionalAuth,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { calculateLevelFromXp } from '../lib/domain/arena.ts';
import { getEffectiveStreakInfo } from '../lib/domain/streak.ts';
import { logStructuredError } from '../lib/domain/security-hardening.ts';
import {
  canManageDashboardStudio,
  getDefaultDashboardStudioConfig,
  resolveEffectivePlayerDashboard,
  sanitizeDashboardStudioConfig,
  sanitizePlayerDashboardPreference,
  type DashboardStudioConfig,
  type PlayerDashboardPreference,
} from '../lib/domain/dashboard-hud.ts';
import {
  resolveEffectiveAdminPremium,
  resolveItemAccessState,
} from '../lib/domain/admin-premium.ts';
import { getAdminPremiumConfig } from './admin-premium-store.ts';
import { getExternalRunnerConfigStatus } from './lab-runner-client.ts';
import { getPlatformSections } from '../middleware/section-guard.ts';
import { isStaffAdminRole } from '../lib/domain/sections.ts';
import {
  sanitizePublicDisplayName,
  sanitizePublicHandle,
} from '../lib/domain/player-privacy.ts';

function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const u = req.dbUser;
  if (!u) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const mfaCheck = checkPrivilegedMfaEnforcement(req);
  if (!mfaCheck.allowed) {
    return res.status(403).json({
      code: mfaCheck.code,
      error: mfaCheck.error,
    });
  }
  if (!canManageDashboardStudio(u.role)) {
    return res.status(403).json({
      error: 'Forbidden: Dashboard HUD Studio requires Super Admin (owner) authorization.',
    });
  }
  return next();
}

async function logDashboardStudioAudit(params: {
  actorId: number | null;
  actorEmail: string | null;
  action: string;
  resourceId: string;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  ipAddress?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action,
      resourceType: 'dashboard_studio',
      resourceId: params.resourceId,
      previousStateJson: params.previousState ?? null,
      newStateJson: params.newState ?? null,
      ipAddress: (params.ipAddress || '').slice(0, 64),
    });
  } catch {
    // Non-blocking audit write safeguard
  }
}

async function ensurePublishedDashboardStudioConfig(): Promise<{
  id: number | null;
  version: number;
  label: string;
  publishedAt: string | null;
  config: DashboardStudioConfig;
}> {
  const publishedRows = await db
    .select()
    .from(dashboardStudioConfigs)
    .where(eq(dashboardStudioConfigs.status, 'published'))
    .orderBy(desc(dashboardStudioConfigs.version))
    .limit(1);

  if (publishedRows.length > 0) {
    const row = publishedRows[0];
    return {
      id: row.id,
      version: row.version,
      label: row.label,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : row.updatedAt.toISOString(),
      config: sanitizeDashboardStudioConfig(row.configJson),
    };
  }

  const defaultCfg = getDefaultDashboardStudioConfig();
  const [inserted] = await db
    .insert(dashboardStudioConfigs)
    .values({
      version: 1,
      label: 'Kali3977 Default HUD v1',
      status: 'published',
      configJson: defaultCfg,
      notes: 'Initial factory Game HUD default configuration.',
      publishedAt: new Date(),
    })
    .returning();

  return {
    id: inserted?.id ?? null,
    version: inserted?.version ?? 1,
    label: inserted?.label ?? 'Kali3977 Default HUD v1',
    publishedAt: inserted?.publishedAt ? inserted.publishedAt.toISOString() : new Date().toISOString(),
    config: defaultCfg,
  };
}

export function createDashboardRouter(): Router {
  const router = Router();

  // GET /api/dashboard/hud-feed — Real PostgreSQL operational telemetry for the Game HUD widgets
  router.get('/hud-feed', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser?.id ?? null;
      const viewerIsStaff = isStaffAdminRole(req.dbUser?.role);
      const [adminPremiumConfig, sectionRows] = await Promise.all([
        getAdminPremiumConfig(),
        getPlatformSections(),
      ]);
      const adminPremium = resolveEffectiveAdminPremium(req.dbUser?.role, adminPremiumConfig);
      const sectionEnabled = (key: string) => {
        if (viewerIsStaff) return true;
        const row = sectionRows.find((s) => s.sectionKey === key);
        return row ? row.enabledStatus && row.displayStatus === 'enabled' : true;
      };
      const leaderboardAllowed = sectionEnabled('leaderboard');
      const ctfAllowed = sectionEnabled('ctf');
      const labsAllowed = sectionEnabled('labs');
      const academyAllowed = sectionEnabled('academy');
      const learnKaliAllowed = sectionEnabled('learn-kali');
      const booksAllowed = sectionEnabled('books');

      const [
        topPlayers,
        activeMissionsRows,
        recentSolvesRows,
        topChallengesRows,
        rawOpsTotalRow,
        allAchievementsRows,
        academyCoursesRows,
        cyberLabsRows,
        booksCountRows,
      ] = await Promise.all([
        leaderboardAllowed
          ? db
              .select({
                id: users.id,
                username: users.username,
                displayName: users.displayName,
                xp: users.xp,
                ctfPoints: users.ctfPoints,
                dailyStreak: users.dailyStreak,
                lastActiveDate: users.lastActiveDate,
              })
              .from(users)
              .where(and(eq(users.isBanned, false), eq(users.profileVisibility, 'public')))
              .orderBy(desc(users.xp), desc(users.ctfPoints))
              .limit(8)
          : Promise.resolve([]),

        learnKaliAllowed
          ? db
              .select({
                id: kaliMissions.id,
                slug: kaliMissions.slug,
                title: kaliMissions.title,
                missionType: kaliMissions.missionType,
                difficulty: kaliMissions.difficulty,
                xpReward: kaliMissions.xpReward,
                categorySlug: kaliMissions.categorySlug,
              })
              .from(kaliMissions)
              .where(and(eq(kaliMissions.published, true), eq(kaliMissions.enabled, true)))
              .orderBy(kaliMissions.levelNumber, kaliMissions.id)
              .limit(6)
          : Promise.resolve([]),

        ctfAllowed
          ? db
              .select({
                id: ctfSubmissions.id,
                userId: ctfSubmissions.userId,
                challengeId: ctfSubmissions.challengeId,
                pointsAwarded: ctfSubmissions.pointsAwarded,
                createdAt: ctfSubmissions.createdAt,
                challengeTitle: ctfChallenges.title,
                challengeCategory: ctfChallenges.category,
                username: users.username,
                displayName: users.displayName,
              })
              .from(ctfSubmissions)
              .innerJoin(ctfChallenges, eq(ctfSubmissions.challengeId, ctfChallenges.id))
              .innerJoin(users, eq(ctfSubmissions.userId, users.id))
              .where(
                and(
                  eq(ctfSubmissions.isCorrect, true),
                  eq(users.isBanned, false),
                  eq(users.profileVisibility, 'public'),
                ),
              )
              .orderBy(desc(ctfSubmissions.createdAt))
              .limit(6)
          : Promise.resolve([]),

        ctfAllowed
          ? db
              .select({
                id: ctfChallenges.id,
                slug: ctfChallenges.slug,
                title: ctfChallenges.title,
                category: ctfChallenges.category,
                difficulty: ctfChallenges.difficulty,
                currentPoints: ctfChallenges.currentPoints,
                solveCount: ctfChallenges.solveCount,
              })
              .from(ctfChallenges)
              .where(eq(ctfChallenges.published, true))
              .orderBy(ctfChallenges.currentPoints, ctfChallenges.id)
              .limit(24)
          : Promise.resolve([]),

        db
          .select({
            totalCount: sql<number>`count(*)::int`,
            validCount: sql<number>`count(*) filter (where ${vulnerabilityReports.status} in ('valid', 'resolved'))::int`,
          })
          .from(vulnerabilityReports),

        db
          .select({
            id: achievements.id,
            code: achievements.code,
            title: achievements.title,
            description: achievements.description,
            category: achievements.category,
            xpBonus: achievements.xpBonus,
          })
          .from(achievements)
          .orderBy(achievements.id)
          .limit(8),

        academyAllowed
          ? db
              .select({
                id: courses.id,
                slug: courses.slug,
                stage: courses.stage,
                subjectArea: courses.subjectArea,
                titleEn: courses.titleEn,
                difficulty: courses.difficulty,
                estimatedMinutes: courses.estimatedMinutes,
              })
              .from(courses)
              .where(eq(courses.published, true))
              .orderBy(courses.stage, courses.orderIndex)
              .limit(24)
          : Promise.resolve([]),

        labsAllowed
          ? db
              .select({
                id: labs.id,
                slug: labs.slug,
                category: labs.category,
                title: labs.title,
                difficulty: labs.difficulty,
                timeLimitMinutes: labs.timeLimitMinutes,
                runnerRequired: labs.runnerRequired,
                xpReward: labs.xpReward,
              })
              .from(labs)
              .where(eq(labs.enabled, true))
              .orderBy(labs.id)
              .limit(12)
          : Promise.resolve([]),

        booksAllowed
          ? db
              .select({
                totalCount: sql<number>`count(*)::int`,
              })
              .from(books)
              .where(eq(books.status, 'published'))
          : Promise.resolve([{ totalCount: 0 }]),
      ]);

      const runnerStatus = getExternalRunnerConfigStatus();

      // Player-scoped real queries when authenticated
      let missionProgressMap = new Map<number, string>();
      let playerRawOpsReports: Array<{
        id: number;
        reportCode: string;
        title: string;
        targetName: string;
        status: string;
        severity: string;
        cvss4Score: number | null;
        pointsAwarded: number;
        createdAt: string;
      }> = [];
      let playerNotifications: Array<{
        id: number;
        type: string;
        title: string;
        body: string;
        isRead: boolean;
        createdAt: string;
      }> = [];
      let squadMembers: Array<{
        teamId: number;
        teamName: string;
        teamScore: number;
        members: Array<{ id: number; displayName: string; username: string; roleInTeam: string; xp: number }>;
      }> = [];
      let earnedAchievementIds = new Set<number>();
      let playerLabSessions: Array<{
        id: number;
        labId: number;
        labTitle: string;
        labCategory: string;
        labDifficulty: string;
        status: string;
        verified: boolean;
        startedAt: string;
      }> = [];
      let userRank: number | null = null;

      if (userId) {
        const currentXp = req.dbUser?.xp ?? 0;
        const [
          missionProgRows,
          reportRows,
          notifRows,
          userTeamRows,
          earnedRows,
          labSessionRows,
          higherXpRows,
        ] = await Promise.all([
          db
            .select({
              missionId: kaliUserMissionProgress.missionId,
              status: kaliUserMissionProgress.status,
            })
            .from(kaliUserMissionProgress)
            .where(eq(kaliUserMissionProgress.userId, userId)),

          db
            .select({
              id: vulnerabilityReports.id,
              reportCode: vulnerabilityReports.reportCode,
              title: vulnerabilityReports.title,
              targetName: vulnerabilityReports.targetName,
              status: vulnerabilityReports.status,
              assignedSeverity: vulnerabilityReports.assignedSeverity,
              selfAssessedSeverity: vulnerabilityReports.selfAssessedSeverity,
              cvss4Score: vulnerabilityReports.cvss4Score,
              pointsAwarded: vulnerabilityReports.pointsAwarded,
              createdAt: vulnerabilityReports.createdAt,
            })
            .from(vulnerabilityReports)
            .where(eq(vulnerabilityReports.reporterId, userId))
            .orderBy(desc(vulnerabilityReports.createdAt))
            .limit(5),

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
            .where(eq(notifications.userId, userId))
            .orderBy(desc(notifications.createdAt))
            .limit(8),

          db
            .select({
              teamId: teams.id,
              teamName: teams.name,
              teamScore: teams.score,
            })
            .from(teamMembers)
            .innerJoin(teams, eq(teamMembers.teamId, teams.id))
            .where(and(eq(teamMembers.userId, userId), eq(teamMembers.removalStatus, 'active')))
            .limit(2),

          db
            .select({ achievementId: userAchievements.achievementId })
            .from(userAchievements)
            .where(eq(userAchievements.userId, userId)),

          db
            .select({
              id: labSessions.id,
              labId: labSessions.labId,
              status: labSessions.status,
              verified: labSessions.verified,
              startedAt: labSessions.startedAt,
              labTitle: labs.title,
              labCategory: labs.category,
              labDifficulty: labs.difficulty,
            })
            .from(labSessions)
            .innerJoin(labs, eq(labSessions.labId, labs.id))
            .where(eq(labSessions.userId, userId))
            .orderBy(desc(labSessions.startedAt))
            .limit(8),

          db
            .select({
              higherCount: sql<number>`count(*)::int`,
            })
            .from(users)
            .where(and(eq(users.isBanned, false), sql`${users.xp} > ${currentXp}`)),
        ]);

        missionProgressMap = new Map(missionProgRows.map((m) => [m.missionId, m.status]));
        earnedAchievementIds = new Set(earnedRows.map((e) => e.achievementId));
        playerLabSessions = labSessionRows.map((s) => ({
          id: s.id,
          labId: s.labId,
          labTitle: s.labTitle,
          labCategory: s.labCategory,
          labDifficulty: s.labDifficulty,
          status: s.status,
          verified: s.verified,
          startedAt: s.startedAt.toISOString(),
        }));
        userRank = (higherXpRows[0]?.higherCount ?? 0) + 1;

        playerRawOpsReports = reportRows.map((r) => ({
          id: r.id,
          reportCode: r.reportCode,
          title: r.title,
          targetName: r.targetName,
          status: r.status,
          severity: r.assignedSeverity || r.selfAssessedSeverity,
          cvss4Score: r.cvss4Score !== null && r.cvss4Score !== undefined ? Number((r.cvss4Score / 10).toFixed(1)) : null,
          pointsAwarded: r.pointsAwarded,
          createdAt: r.createdAt.toISOString(),
        }));

        playerNotifications = notifRows.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          isRead: n.isRead,
          createdAt: n.createdAt.toISOString(),
        }));

        if (userTeamRows.length > 0) {
          const teamIds = userTeamRows.map((t) => t.teamId);
          const rosterRows = await db
            .select({
              teamId: teamMembers.teamId,
              roleInTeam: teamMembers.roleInTeam,
              userId: users.id,
              displayName: users.displayName,
              username: users.username,
              xp: users.xp,
            })
            .from(teamMembers)
            .innerJoin(users, eq(teamMembers.userId, users.id))
            .where(and(inArray(teamMembers.teamId, teamIds), eq(teamMembers.removalStatus, 'active')))
            .limit(12);

          squadMembers = userTeamRows.map((t) => ({
            teamId: t.teamId,
            teamName: t.teamName,
            teamScore: t.teamScore,
            members: rosterRows
              .filter((r) => r.teamId === t.teamId)
              .map((r) => {
                const safeHandle = sanitizePublicHandle(r.username, r.userId);
                return {
                  id: r.userId,
                  displayName: sanitizePublicDisplayName(r.displayName, safeHandle, r.userId),
                  username: safeHandle,
                  roleInTeam: r.roleInTeam,
                  xp: r.xp,
                };
              }),
          }));
        }
      }

      // Total & completed lesson counts per published course
      const totalLessonsByCourse = new Map<number, number>();
      const completedByCourse = new Map<number, number>();
      if (academyCoursesRows.length > 0) {
        const courseIds = academyCoursesRows.map((c) => c.id);
        const totalRows = await db
          .select({
            courseId: lessons.courseId,
            lessonCount: sql<number>`count(*)::int`,
          })
          .from(lessons)
          .where(inArray(lessons.courseId, courseIds))
          .groupBy(lessons.courseId);
        for (const r of totalRows) {
          totalLessonsByCourse.set(r.courseId, r.lessonCount);
        }

        if (userId) {
          const progRows = await db
            .select({
              courseId: lessons.courseId,
              doneCount: sql<number>`count(*)::int`,
            })
            .from(userLessonProgress)
            .innerJoin(lessons, eq(userLessonProgress.lessonId, lessons.id))
            .where(
              and(
                eq(userLessonProgress.userId, userId),
                eq(userLessonProgress.completed, true),
                inArray(lessons.courseId, courseIds),
              ),
            )
            .groupBy(lessons.courseId);
          for (const r of progRows) {
            completedByCourse.set(r.courseId, r.doneCount);
          }
        }
      }

      return res.json({
        leaderboard: topPlayers.map((p, idx) => {
          const safeHandle = sanitizePublicHandle(p.username, p.id);
          return {
            rank: idx + 1,
            id: p.id,
            username: safeHandle,
            displayName: sanitizePublicDisplayName(p.displayName, safeHandle, p.id),
            xp: p.xp,
            level: calculateLevelFromXp(p.xp).level,
            ctfPoints: p.ctfPoints,
            dailyStreak: getEffectiveStreakInfo({
              dailyStreak: p.dailyStreak,
              lastActiveDate: p.lastActiveDate,
            }).currentStreak,
            isCurrentUser: userId !== null && p.id === userId,
          };
        }),
        courses: academyCoursesRows.map((c) => ({
          id: c.id,
          slug: c.slug,
          stage: c.stage,
          subjectArea: c.subjectArea,
          title: c.titleEn,
          difficulty: c.difficulty,
          estimatedMinutes: c.estimatedMinutes,
          totalLessons: totalLessonsByCourse.get(c.id) ?? 0,
          completedLessons: completedByCourse.get(c.id) ?? 0,
        })),
        labs: cyberLabsRows.map((l) => ({
          id: l.id,
          slug: l.slug,
          category: l.category,
          title: l.title,
          difficulty: l.difficulty,
          timeLimitMinutes: l.timeLimitMinutes,
          runnerRequired: l.runnerRequired,
          xpReward: l.xpReward,
        })),
        runnerConnected: runnerStatus.configured,
        labSessions: labsAllowed ? playerLabSessions : [],
        booksCount: booksCountRows[0]?.totalCount ?? 0,
        userRank: leaderboardAllowed ? userRank : null,
        activeMissions: activeMissionsRows.map((m) => ({
          id: m.id,
          slug: m.slug,
          title: m.title,
          missionType: m.missionType,
          difficulty: m.difficulty,
          xpReward: m.xpReward,
          categorySlug: m.categorySlug,
          status: missionProgressMap.get(m.id) || 'available',
        })),
        recentFlagSolves: recentSolvesRows.map((s) => {
          const safeHandle = sanitizePublicHandle(s.username, s.userId);
          return {
            id: s.id,
            challengeId: s.challengeId,
            challengeTitle: s.challengeTitle,
            category: s.challengeCategory,
            pointsAwarded: s.pointsAwarded,
            solverName: sanitizePublicDisplayName(s.displayName, safeHandle, s.userId),
            solvedAt: s.createdAt.toISOString(),
          };
        }),
        featuredChallenges: topChallengesRows,
        rawOps: {
          platformReportsTotal: rawOpsTotalRow[0]?.totalCount ?? 0,
          platformValidReports: rawOpsTotalRow[0]?.validCount ?? 0,
          playerReports: playerRawOpsReports,
        },
        achievementCatalog: allAchievementsRows.map((a) => {
          const earnedViaXp = earnedAchievementIds.has(a.id);
          const accessState = resolveItemAccessState({
            earnedViaXp,
            adminUnlocked: adminPremium.unlockPlatformRewards,
          });
          return {
            ...a,
            earned: earnedViaXp || adminPremium.unlockPlatformRewards,
            earnedViaXp,
            adminUnlocked: accessState === 'admin_unlocked',
            accessState,
          };
        }),
        adminPremium,
        notifications: playerNotifications,
        squads: squadMembers,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      logStructuredError('dashboard.hud_feed_failed', err);
      return res.status(500).json({
        error: 'Failed to load Game HUD telemetry feed.',
      });
    }
  });

  // GET /api/dashboard/preferences — Global Super Admin dashboard config + personal cursor/theme preference
  router.get('/preferences', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const studio = await ensurePublishedDashboardStudioConfig();
      const isSuperAdmin = canManageDashboardStudio(req.dbUser?.role);
      let personalPref: Partial<PlayerDashboardPreference> | null = null;

      if (req.dbUser) {
        const rows = await db
          .select()
          .from(userDashboardPreferences)
          .where(eq(userDashboardPreferences.userId, req.dbUser.id))
          .limit(1);

        if (rows.length > 0) {
          const row = rows[0];
          // Consistent global dashboard for all users: never let non-owner rows override global layout/widgets!
          personalPref = {
            themeId: row.themeId as PlayerDashboardPreference['themeId'],
            layoutMode: studio.config.defaultLayoutMode,
            widgets: studio.config.defaultWidgets,
            cursorEnabled:
              typeof row.cursorEnabled === 'boolean'
                ? row.cursorEnabled
                : studio.config.defaultCursorEnabled,
            isCustomized: false,
          };
        }
      }

      const effective = resolveEffectivePlayerDashboard(personalPref, studio.config);

      return res.json({
        studioVersion: studio.version,
        studioLabel: studio.label,
        studioConfig: studio.config,
        preference: effective,
        // STRICT RBAC: Only the Super Admin (owner) can enter Dashboard Editing Mode!
        canCustomize: isSuperAdmin,
        canManageStudio: isSuperAdmin,
      });
    } catch (err) {
      logStructuredError('dashboard.preferences_get_failed', err);
      return res.status(500).json({
        error: 'Failed to load dashboard preferences.',
      });
    }
  });

  // PUT /api/dashboard/preferences — Personal cursor/theme preference ONLY.
  // Any layout/widget edit attempt by non-Super Admin is strictly rejected with 403 Forbidden!
  router.put('/preferences', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      const isSuperAdmin = canManageDashboardStudio(req.dbUser?.role);
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

      const attemptedLayoutMutation =
        body.widgets !== undefined ||
        body.layoutMode !== undefined ||
        body.defaultWidgets !== undefined ||
        body.enabledWidgetIds !== undefined;

      if (attemptedLayoutMutation && !isSuperAdmin) {
        return res.status(403).json({
          error:
            'Forbidden: Global dashboard layout, widgets, and presets can only be edited by the Super Admin (owner).',
        });
      }

      const studio = await ensurePublishedDashboardStudioConfig();
      const sanitized = sanitizePlayerDashboardPreference(
        {
          themeId: body.themeId ?? studio.config.defaultThemeId,
          layoutMode: studio.config.defaultLayoutMode,
          widgets: studio.config.defaultWidgets,
          cursorEnabled:
            typeof body.cursorEnabled === 'boolean'
              ? body.cursorEnabled
              : studio.config.defaultCursorEnabled,
        },
        studio.config,
      );

      await db
        .insert(userDashboardPreferences)
        .values({
          userId,
          themeId: sanitized.themeId,
          layoutMode: studio.config.defaultLayoutMode,
          widgetsJson: studio.config.defaultWidgets,
          cursorEnabled: sanitized.cursorEnabled,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userDashboardPreferences.userId,
          set: {
            themeId: sanitized.themeId,
            cursorEnabled: sanitized.cursorEnabled,
            updatedAt: new Date(),
          },
        });

      return res.json({
        ok: true,
        preference: sanitized,
        studioVersion: studio.version,
      });
    } catch (err) {
      logStructuredError('dashboard.preferences_put_failed', err);
      return res.status(500).json({
        error: 'Failed to save viewer preferences.',
      });
    }
  });

  // POST /api/dashboard/preferences/reset — Reset caller personal theme/cursor back to Super Admin default
  router.post('/preferences/reset', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.dbUser!.id;
      await db
        .delete(userDashboardPreferences)
        .where(eq(userDashboardPreferences.userId, userId));

      const studio = await ensurePublishedDashboardStudioConfig();
      const effective = resolveEffectivePlayerDashboard(null, studio.config);

      return res.json({
        ok: true,
        preference: effective,
        studioVersion: studio.version,
      });
    } catch (err) {
      logStructuredError('dashboard.preferences_reset_failed', err);
      return res.status(500).json({
        error: 'Failed to reset preferences.',
      });
    }
  });

  return router;
}

export function createDashboardStudioAdminRouter(): Router {
  const router = Router();

  router.use(requireAuth, requireSuperAdmin);

  // GET /api/admin/dashboard-studio — Current published default, latest draft, version history & audit trail
  router.get('/', async (_req: AuthRequest, res) => {
    try {
      const active = await ensurePublishedDashboardStudioConfig();

      const [versions, draftRows, logs] = await Promise.all([
        db
          .select({
            id: dashboardStudioConfigs.id,
            version: dashboardStudioConfigs.version,
            label: dashboardStudioConfigs.label,
            status: dashboardStudioConfigs.status,
            notes: dashboardStudioConfigs.notes,
            publishedAt: dashboardStudioConfigs.publishedAt,
            updatedAt: dashboardStudioConfigs.updatedAt,
          })
          .from(dashboardStudioConfigs)
          .orderBy(desc(dashboardStudioConfigs.version))
          .limit(15),

        db
          .select()
          .from(dashboardStudioConfigs)
          .where(eq(dashboardStudioConfigs.status, 'draft'))
          .orderBy(desc(dashboardStudioConfigs.updatedAt))
          .limit(1),

        db
          .select({
            id: auditLogs.id,
            actorEmail: auditLogs.actorEmail,
            action: auditLogs.action,
            resourceId: auditLogs.resourceId,
            previousStateJson: auditLogs.previousStateJson,
            newStateJson: auditLogs.newStateJson,
            createdAt: auditLogs.createdAt,
          })
          .from(auditLogs)
          .where(eq(auditLogs.resourceType, 'dashboard_studio'))
          .orderBy(desc(auditLogs.createdAt))
          .limit(25),
      ]);

      const latestDraft = draftRows[0]
        ? {
            id: draftRows[0].id,
            version: draftRows[0].version,
            label: draftRows[0].label,
            notes: draftRows[0].notes,
            updatedAt: draftRows[0].updatedAt.toISOString(),
            config: sanitizeDashboardStudioConfig(draftRows[0].configJson),
          }
        : null;

      return res.json({
        active,
        draft: latestDraft,
        versions: versions.map((v) => ({
          ...v,
          publishedAt: v.publishedAt ? v.publishedAt.toISOString() : null,
          updatedAt: v.updatedAt.toISOString(),
        })),
        auditLogs: logs.map((l) => ({
          id: l.id,
          actorEmail: l.actorEmail,
          action: l.action,
          resourceId: l.resourceId,
          previousState: l.previousStateJson,
          newState: l.newStateJson,
          createdAt: l.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      logStructuredError('dashboard.studio_get_failed', err);
      return res.status(500).json({
        error: 'Failed to load Dashboard Studio configuration.',
      });
    }
  });

  // POST /api/admin/dashboard-studio/draft — Save Super Admin draft for preview before publishing
  router.post('/draft', async (req: AuthRequest, res) => {
    try {
      const actor = req.dbUser!;
      const prev = await ensurePublishedDashboardStudioConfig();
      const sanitized = sanitizeDashboardStudioConfig(req.body?.config ?? req.body);
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim().length > 0
          ? req.body.label.trim().slice(0, 80)
          : `Draft HUD Config`;
      const notes =
        typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : sanitized.studioNotes;

      // Replace any previous draft row so there is one clean active draft
      await db
        .delete(dashboardStudioConfigs)
        .where(eq(dashboardStudioConfigs.status, 'draft'));

      const maxRow = await db
        .select({ maxV: sql<number>`coalesce(max(${dashboardStudioConfigs.version}), 0)::int` })
        .from(dashboardStudioConfigs);
      const draftVersion = (maxRow[0]?.maxV ?? prev.version) + 1;

      const [inserted] = await db
        .insert(dashboardStudioConfigs)
        .values({
          version: draftVersion,
          label,
          status: 'draft',
          configJson: sanitized,
          notes,
          updatedById: actor.id,
          publishedAt: null,
        })
        .returning();

      await logDashboardStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'DASHBOARD_STUDIO_DRAFT_SAVED',
        resourceId: `draft-v${draftVersion}`,
        previousState: { version: prev.version, config: prev.config },
        newState: { version: draftVersion, config: sanitized },
        ipAddress: req.ip,
      });

      return res.json({
        ok: true,
        draft: {
          id: inserted.id,
          version: inserted.version,
          label: inserted.label,
          notes: inserted.notes,
          updatedAt: inserted.updatedAt.toISOString(),
          config: sanitized,
        },
      });
    } catch (err) {
      logStructuredError('dashboard.studio_draft_failed', err);
      return res.status(500).json({
        error: 'Failed to save Dashboard Studio draft.',
      });
    }
  });

  // PUT /api/admin/dashboard-studio/default — Publish new global dashboard configuration
  router.put('/default', async (req: AuthRequest, res) => {
    try {
      const actor = req.dbUser!;
      const prev = await ensurePublishedDashboardStudioConfig();
      const sanitized = sanitizeDashboardStudioConfig(req.body?.config ?? req.body);
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim().length > 0
          ? req.body.label.trim().slice(0, 80)
          : `Global Dashboard v${prev.version + 1}`;
      const notes =
        typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : sanitized.studioNotes;

      await db
        .update(dashboardStudioConfigs)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(dashboardStudioConfigs.status, 'published'));

      await db
        .delete(dashboardStudioConfigs)
        .where(eq(dashboardStudioConfigs.status, 'draft'));

      const maxRow = await db
        .select({ maxV: sql<number>`coalesce(max(${dashboardStudioConfigs.version}), 0)::int` })
        .from(dashboardStudioConfigs);
      const nextVersion = (maxRow[0]?.maxV ?? prev.version) + 1;

      const [inserted] = await db
        .insert(dashboardStudioConfigs)
        .values({
          version: nextVersion,
          label,
          status: 'published',
          configJson: sanitized,
          notes,
          updatedById: actor.id,
          publishedAt: new Date(),
        })
        .returning();

      await logDashboardStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'DASHBOARD_STUDIO_PUBLISHED',
        resourceId: `v${nextVersion}`,
        previousState: { version: prev.version, label: prev.label, config: prev.config },
        newState: { version: nextVersion, label, config: sanitized },
        ipAddress: req.ip,
      });

      return res.json({
        ok: true,
        active: {
          id: inserted.id,
          version: inserted.version,
          label: inserted.label,
          publishedAt: inserted.publishedAt ? inserted.publishedAt.toISOString() : new Date().toISOString(),
          config: sanitized,
        },
      });
    } catch (err) {
      logStructuredError('dashboard.studio_publish_failed', err);
      return res.status(500).json({
        error: 'Failed to publish Dashboard Studio defaults.',
      });
    }
  });

  // POST /api/admin/dashboard-studio/rollback/:version — Roll back global dashboard to a prior version
  router.post('/rollback/:version', async (req: AuthRequest, res) => {
    try {
      const actor = req.dbUser!;
      const targetVersion = Number(req.params.version);
      if (!Number.isInteger(targetVersion) || targetVersion <= 0) {
        return res.status(400).json({ error: 'Invalid target dashboard version number.' });
      }

      const [targetRow] = await db
        .select()
        .from(dashboardStudioConfigs)
        .where(eq(dashboardStudioConfigs.version, targetVersion))
        .limit(1);

      if (!targetRow) {
        return res.status(404).json({ error: `Dashboard version v${targetVersion} was not found.` });
      }

      const prev = await ensurePublishedDashboardStudioConfig();
      const restoredConfig = sanitizeDashboardStudioConfig(targetRow.configJson);

      await db
        .update(dashboardStudioConfigs)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(dashboardStudioConfigs.status, 'published'));

      const maxRow = await db
        .select({ maxV: sql<number>`coalesce(max(${dashboardStudioConfigs.version}), 0)::int` })
        .from(dashboardStudioConfigs);
      const nextVersion = (maxRow[0]?.maxV ?? prev.version) + 1;

      const [inserted] = await db
        .insert(dashboardStudioConfigs)
        .values({
          version: nextVersion,
          label: `Rollback to v${targetVersion}`,
          status: 'published',
          configJson: restoredConfig,
          notes: `Rolled back global dashboard configuration to v${targetVersion} (${targetRow.label}).`,
          updatedById: actor.id,
          publishedAt: new Date(),
        })
        .returning();

      await logDashboardStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'DASHBOARD_STUDIO_ROLLBACK',
        resourceId: `v${nextVersion}`,
        previousState: { version: prev.version, config: prev.config },
        newState: { version: nextVersion, restoredFromVersion: targetVersion, config: restoredConfig },
        ipAddress: req.ip,
      });

      return res.json({
        ok: true,
        active: {
          id: inserted.id,
          version: inserted.version,
          label: inserted.label,
          publishedAt: inserted.publishedAt ? inserted.publishedAt.toISOString() : new Date().toISOString(),
          config: restoredConfig,
        },
      });
    } catch (err) {
      logStructuredError('dashboard.studio_rollback_failed', err);
      return res.status(500).json({
        error: 'Failed to roll back Dashboard Studio version.',
      });
    }
  });

  // POST /api/admin/dashboard-studio/reset — Restore factory White Cybersecurity Universe defaults
  router.post('/reset', async (req: AuthRequest, res) => {
    try {
      const actor = req.dbUser!;
      const prev = await ensurePublishedDashboardStudioConfig();
      const factory = getDefaultDashboardStudioConfig();

      await db
        .update(dashboardStudioConfigs)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(dashboardStudioConfigs.status, 'published'));

      await db
        .delete(dashboardStudioConfigs)
        .where(eq(dashboardStudioConfigs.status, 'draft'));

      const maxRow = await db
        .select({ maxV: sql<number>`coalesce(max(${dashboardStudioConfigs.version}), 0)::int` })
        .from(dashboardStudioConfigs);
      const nextVersion = (maxRow[0]?.maxV ?? prev.version) + 1;

      const [inserted] = await db
        .insert(dashboardStudioConfigs)
        .values({
          version: nextVersion,
          label: `Factory Reset v${nextVersion}`,
          status: 'published',
          configJson: factory,
          notes: 'Restored to Kali3977 White Cybersecurity Learning Universe factory defaults.',
          updatedById: actor.id,
          publishedAt: new Date(),
        })
        .returning();

      await logDashboardStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'DASHBOARD_STUDIO_RESET',
        resourceId: `v${nextVersion}`,
        previousState: { version: prev.version, config: prev.config },
        newState: { version: nextVersion, config: factory },
        ipAddress: req.ip,
      });

      return res.json({
        ok: true,
        active: {
          id: inserted.id,
          version: inserted.version,
          label: inserted.label,
          publishedAt: inserted.publishedAt ? inserted.publishedAt.toISOString() : new Date().toISOString(),
          config: factory,
        },
      });
    } catch (err) {
      logStructuredError('dashboard.studio_reset_failed', err);
      return res.status(500).json({
        error: 'Failed to reset Dashboard Studio defaults.',
      });
    }
  });

  return router;
}
