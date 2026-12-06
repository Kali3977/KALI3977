import { Router, type Response } from 'express';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  achievements,
  books,
  certificates,
  competitionRegistrations,
  competitions,
  courses,
  ctfChallenges,
  ctfSubmissions,
  kaliMissions,
  kaliTools,
  kaliUserMissionProgress,
  kaliUserToolProgress,
  labSessions,
  labs,
  lessons,
  roomParticipations,
  userAchievements,
  userBookProgress,
  userLessonProgress,
  userSkillAssessments,
} from '../db/schema.ts';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import { requireSectionEnabled } from '../middleware/section-guard.ts';
import {
  buildProgressAnalytics,
  parseAnalyticsTimeRange,
  type RawUserCompetitionRow,
} from '../lib/domain/progress-analytics.ts';
import { getEffectiveStreakInfo } from '../lib/domain/streak.ts';

export function createAnalyticsRouter(): Router {
  const router = Router();

  // GET /api/analytics/3d-progress?range=daily|weekly|monthly|yearly|all
  // Returns strictly user-isolated verified progress data (or honest guest catalog-only view).
  router.get('/3d-progress', optionalAuth, requireSectionEnabled('analytics'), async (req: AuthRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      const range = parseAnalyticsTimeRange(req.query.range);
      const user = req.dbUser ?? null;

      const [
        publishedChallenges,
        publishedLabs,
        publishedCourses,
        publishedLessons,
        publishedBooks,
        allAchievements,
      ] = await Promise.all([
        db
          .select({
            id: ctfChallenges.id,
            title: ctfChallenges.title,
            category: ctfChallenges.category,
            difficulty: ctfChallenges.difficulty,
            currentPoints: ctfChallenges.currentPoints,
          })
          .from(ctfChallenges)
          .where(eq(ctfChallenges.published, true)),
        db
          .select({
            id: labs.id,
            slug: labs.slug,
            title: labs.title,
            category: labs.category,
            difficulty: labs.difficulty,
            xpReward: labs.xpReward,
          })
          .from(labs)
          .where(and(eq(labs.published, true), eq(labs.enabled, true))),
        db
          .select({
            id: courses.id,
            slug: courses.slug,
            stage: courses.stage,
            stageTitle: courses.stageTitle,
            subjectArea: courses.subjectArea,
            titleEn: courses.titleEn,
            difficulty: courses.difficulty,
          })
          .from(courses)
          .where(eq(courses.published, true))
          .orderBy(courses.stage, courses.orderIndex),
        db
          .select({
            id: lessons.id,
            courseId: lessons.courseId,
            titleEn: lessons.titleEn,
          })
          .from(lessons)
          .where(eq(lessons.published, true)),
        db
          .select({
            id: books.id,
            slug: books.slug,
            title: books.title,
            category: books.category,
            difficulty: books.difficulty,
          })
          .from(books)
          .where(eq(books.status, 'published')),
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
          .orderBy(achievements.id),
      ]);

      if (!user) {
        const payload = buildProgressAnalytics({
          now: new Date(),
          range,
          user: null,
          catalog: {
            challenges: publishedChallenges,
            labs: publishedLabs,
            courses: publishedCourses,
            lessons: publishedLessons,
            books: publishedBooks,
            achievements: allAchievements,
          },
          userData: {
            ctfSubmissions: [],
            labSessions: [],
            lessonProgress: [],
            bookProgress: [],
            skillAssessments: [],
            kaliTools: [],
            kaliMissions: [],
            userAchievements: [],
            certificates: [],
            competitions: [],
          },
        });
        return res.json(payload);
      }

      // Strictly scoped to req.dbUser.id — zero cross-user or private competition leakage
      const [
        userCtfSubs,
        userLabSess,
        userLessons,
        userBooks,
        userAssessments,
        userKaliTools,
        userKaliMissions,
        userAchRows,
        userCerts,
        userRoomComps,
        userSoloComps,
      ] = await Promise.all([
        db
          .select({
            id: ctfSubmissions.id,
            challengeId: ctfSubmissions.challengeId,
            competitionId: ctfSubmissions.competitionId,
            isCorrect: ctfSubmissions.isCorrect,
            pointsAwarded: ctfSubmissions.pointsAwarded,
            createdAt: ctfSubmissions.createdAt,
          })
          .from(ctfSubmissions)
          .where(eq(ctfSubmissions.userId, user.id)),
        db
          .select({
            id: labSessions.id,
            labId: labSessions.labId,
            status: labSessions.status,
            verified: labSessions.verified,
            xpAwarded: labSessions.xpAwarded,
            startedAt: labSessions.startedAt,
            completedAt: labSessions.completedAt,
          })
          .from(labSessions)
          .where(eq(labSessions.userId, user.id)),
        db
          .select({
            lessonId: userLessonProgress.lessonId,
            completed: userLessonProgress.completed,
            quizScore: userLessonProgress.quizScore,
            updatedAt: userLessonProgress.updatedAt,
          })
          .from(userLessonProgress)
          .where(eq(userLessonProgress.userId, user.id)),
        db
          .select({
            bookId: userBookProgress.bookId,
            progressPct: userBookProgress.progressPct,
            updatedAt: userBookProgress.updatedAt,
          })
          .from(userBookProgress)
          .where(eq(userBookProgress.userId, user.id)),
        db
          .select({
            subjectArea: userSkillAssessments.subjectArea,
            verifiedLevel: userSkillAssessments.verifiedLevel,
            scorePct: userSkillAssessments.scorePct,
            completedAt: userSkillAssessments.completedAt,
          })
          .from(userSkillAssessments)
          .where(eq(userSkillAssessments.userId, user.id)),
        db
          .select({
            toolId: kaliUserToolProgress.toolId,
            toolName: kaliTools.name,
            categorySlug: kaliTools.categorySlug,
            masteryScore: kaliUserToolProgress.masteryScore,
            xpAwardedTotal: kaliUserToolProgress.xpAwardedTotal,
            lastPracticedAt: kaliUserToolProgress.lastPracticedAt,
          })
          .from(kaliUserToolProgress)
          .innerJoin(kaliTools, eq(kaliUserToolProgress.toolId, kaliTools.id))
          .where(eq(kaliUserToolProgress.userId, user.id)),
        db
          .select({
            missionId: kaliUserMissionProgress.missionId,
            title: kaliMissions.title,
            categorySlug: kaliMissions.categorySlug,
            status: kaliUserMissionProgress.status,
            xpReward: kaliMissions.xpReward,
            xpAwarded: kaliUserMissionProgress.xpAwarded,
            completedAt: kaliUserMissionProgress.completedAt,
            updatedAt: kaliUserMissionProgress.updatedAt,
          })
          .from(kaliUserMissionProgress)
          .innerJoin(kaliMissions, eq(kaliUserMissionProgress.missionId, kaliMissions.id))
          .where(eq(kaliUserMissionProgress.userId, user.id)),
        db
          .select({
            achievementId: userAchievements.achievementId,
            earnedAt: userAchievements.earnedAt,
          })
          .from(userAchievements)
          .where(eq(userAchievements.userId, user.id)),
        db
          .select({
            id: certificates.id,
            title: certificates.title,
            category: certificates.category,
            isRevoked: certificates.isRevoked,
            issuedAt: certificates.issuedAt,
          })
          .from(certificates)
          .where(eq(certificates.userId, user.id)),
        db
          .select({
            competitionId: competitions.id,
            name: competitions.name,
            status: competitions.status,
            difficulty: competitions.difficulty,
            joinedAt: roomParticipations.joinedAt,
          })
          .from(roomParticipations)
          .innerJoin(competitions, eq(roomParticipations.competitionId, competitions.id))
          .where(eq(roomParticipations.userId, user.id)),
        db
          .select({
            competitionId: competitions.id,
            name: competitions.name,
            status: competitions.status,
            difficulty: competitions.difficulty,
            joinedAt: competitionRegistrations.createdAt,
          })
          .from(competitionRegistrations)
          .innerJoin(competitions, eq(competitionRegistrations.competitionId, competitions.id))
          .where(eq(competitionRegistrations.userId, user.id)),
      ]);

      // Deduplicate user's own competition records across team room & solo registrations
      const compMap = new Map<number, RawUserCompetitionRow>();
      for (const c of [...userRoomComps, ...userSoloComps]) {
        if (!compMap.has(c.competitionId)) {
          compMap.set(c.competitionId, c);
        }
      }

      const effectiveStreak = getEffectiveStreakInfo({
        dailyStreak: user.dailyStreak,
        lastActiveDate: user.lastActiveDate,
      }).currentStreak;

      const payload = buildProgressAnalytics({
        now: new Date(),
        range,
        user: {
          id: user.id,
          displayName: user.displayName,
          username: user.username,
          xp: user.xp,
          level: user.level,
          ctfPoints: user.ctfPoints,
          dailyStreak: effectiveStreak,
          lastActiveDate: user.lastActiveDate,
          learningExperience: user.learningExperience,
          createdAt: user.createdAt,
        },
        catalog: {
          challenges: publishedChallenges,
          labs: publishedLabs,
          courses: publishedCourses,
          lessons: publishedLessons,
          books: publishedBooks,
          achievements: allAchievements,
        },
        userData: {
          ctfSubmissions: userCtfSubs,
          labSessions: userLabSess,
          lessonProgress: userLessons,
          bookProgress: userBooks,
          skillAssessments: userAssessments,
          kaliTools: userKaliTools,
          kaliMissions: userKaliMissions,
          userAchievements: userAchRows,
          certificates: userCerts,
          competitions: Array.from(compMap.values()),
        },
      });

      return res.json(payload);
    } catch (err) {
      console.error('[analytics] GET /3d-progress failed:', err);
      return res.status(500).json({
        error: 'Unable to load 3D progress analytics right now. Please retry.',
      });
    }
  });

  return router;
}
