import {
  buildLearningPathSummaries,
  formatEstimatedHours,
  resolveTierForStage,
  type LearningPathCourseLike,
  type LearningPathTierId,
} from './learning-paths';

export type LearnerStage = 'new' | 'active' | 'advanced';

export interface HomeCourseInput extends LearningPathCourseLike {
  title: string;
  subjectArea?: string;
  description?: string;
  lessonCount?: number;
  progressPct?: number;
}

export interface HomeChallengeInput {
  id: number;
  title: string;
  category: string;
  difficulty: string;
  currentPoints: number;
  solveCount?: number;
  solvesCount?: number;
  solvedByMe?: boolean;
}

export interface HomeLabInput {
  id: number;
  title: string;
  category: string;
  difficulty: string;
  xpReward: number;
  timeLimitMinutes: number;
}

export interface HomeCompetitionInput {
  id: number;
  slug?: string;
  name: string;
  gameMode: string;
  participationMode?: string;
  status: string;
  difficulty: string;
  totalCapacity: number;
  startsAt: string;
}

export interface ContinueLearningTarget {
  kind: 'course' | 'path';
  id: string;
  tierId: LearningPathTierId;
  title: string;
  subtitle: string;
  difficultyLabel: string;
  progressPct: number;
  progressDetail: string;
  ctaLabel: 'Start Learning' | 'Continue';
  isBeginnerRecommendation: boolean;
}

export interface RecommendedLearningCard {
  id: string;
  kind: 'path' | 'course';
  tierId: LearningPathTierId;
  title: string;
  difficulty: string;
  description: string;
  progressPct: number;
  metaLabel: string;
}

export interface PracticeRecommendationItem {
  id: string;
  kind: 'ctf' | 'lab';
  title: string;
  category: string;
  difficulty: string;
  xpReward: number;
  solved: boolean;
  targetSection: 'ctf' | 'labs';
  metaLabel: string;
}

export interface PersonalizedHomePlan {
  learnerStage: LearnerStage;
  welcomeCtaLabel: 'Start Learning' | 'Continue Learning';
  continueTarget: ContinueLearningTarget;
  recommendedLearning: RecommendedLearningCard[];
  practiceItems: PracticeRecommendationItem[];
  activeCompetitions: HomeCompetitionInput[];
}

export interface PersonalizationInput {
  authenticated: boolean;
  xp: number;
  completedLessonsCount: number;
  completedLabsCount: number;
  solvedChallengesCount: number;
  courses: HomeCourseInput[];
  challenges: HomeChallengeInput[];
  labs: HomeLabInput[];
  upcomingEvents: HomeCompetitionInput[];
}

function normalizeDifficultyRank(difficulty: string): number {
  const d = (difficulty || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (d === 'beginner' || d === 'easy' || d === 'intro' || d === 'very_easy') return 1;
  if (d === 'intermediate' || d === 'medium') return 2;
  if (d === 'advanced' || d === 'hard') return 3;
  if (d === 'expert' || d === 'insane' || d.includes('research')) return 4;
  return 2;
}

function formatDifficultyLabel(difficulty?: string): string {
  const cleaned = (difficulty || 'beginner').trim().replace(/[_-]+/g, ' ');
  if (!cleaned) return 'Beginner';
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function resolveCourseProgressPct(course: HomeCourseInput): number {
  if (typeof course.progressPct === 'number' && Number.isFinite(course.progressPct)) {
    return Math.min(100, Math.max(0, Math.round(course.progressPct)));
  }
  const totalLessons = course.lessons?.length || course.lessonCount || 0;
  const doneLessons =
    course.lessons && course.lessons.length > 0
      ? course.lessons.filter((l) => Boolean(l.progress?.completed)).length
      : course.completedLessons ?? 0;
  if (totalLessons > 0) {
    return Math.min(100, Math.round((doneLessons / totalLessons) * 100));
  }
  // If we only know completedLessons > 0 without totalLessons, represent partial progress cleanly
  if (doneLessons > 0) {
    return Math.min(90, doneLessons * 25);
  }
  return 0;
}

function formatStageRange(stages: number[]): string {
  if (stages.length === 0) return 'Structured Path';
  if (stages.length === 1) return `Stage ${stages[0]}`;
  return `Stages ${stages[0]}–${stages[stages.length - 1]}`;
}

export function resolveLearnerStage(
  input: Pick<
    PersonalizationInput,
    'authenticated' | 'xp' | 'completedLessonsCount' | 'completedLabsCount' | 'solvedChallengesCount' | 'courses'
  >,
): LearnerStage {
  const hasCourseProgress = input.courses.some(
    (c) => resolveCourseProgressPct(c) > 0 || (c.completedLessons ?? 0) > 0,
  );

  if (
    !input.authenticated ||
    (input.xp <= 0 &&
      input.completedLessonsCount <= 0 &&
      input.completedLabsCount <= 0 &&
      input.solvedChallengesCount <= 0 &&
      !hasCourseProgress)
  ) {
    return 'new';
  }

  if (
    input.xp >= 1000 ||
    input.completedLessonsCount >= 6 ||
    input.solvedChallengesCount >= 6 ||
    input.completedLabsCount >= 4
  ) {
    return 'advanced';
  }

  return 'active';
}

export function buildPersonalizedHomePlan(input: PersonalizationInput): PersonalizedHomePlan {
  const learnerStage = resolveLearnerStage(input);
  const paths = buildLearningPathSummaries(input.courses);
  const sortedCourses = [...input.courses].sort((a, b) => a.stage - b.stage || a.id - b.id);

  // 1. Continue Learning target
  let continueTarget: ContinueLearningTarget;
  let excludedTierId: LearningPathTierId | null = null;
  let excludedCourseId: number | null = null;

  const inProgressCourses = sortedCourses
    .map((course) => ({ course, pct: resolveCourseProgressPct(course) }))
    .filter(({ pct }) => pct > 0 && pct < 100)
    .sort((a, b) => b.pct - a.pct || a.course.stage - b.course.stage);

  const nextUnstartedCourse = sortedCourses.find((c) => resolveCourseProgressPct(c) < 100);
  const beginnerPath = paths.find((p) => p.spec.id === 'beginner') || paths[0];

  if (learnerStage !== 'new' && inProgressCourses.length > 0) {
    const { course: activeCourse, pct } = inProgressCourses[0];
    const totalLessons = activeCourse.lessons?.length || activeCourse.lessonCount || 0;
    const doneLessons = activeCourse.completedLessons ?? 0;
    excludedCourseId = activeCourse.id;
    continueTarget = {
      kind: 'course',
      id: `course-${activeCourse.id}`,
      tierId: resolveTierForStage(activeCourse.stage),
      title: activeCourse.title,
      subtitle:
        activeCourse.description ||
        `Stage ${activeCourse.stage} · Pick up right where you left off to earn XP and finish this module.`,
      difficultyLabel: `Stage ${activeCourse.stage} · ${formatDifficultyLabel(activeCourse.difficulty)}`,
      progressPct: pct,
      progressDetail:
        totalLessons > 0
          ? `${Math.min(doneLessons, totalLessons)} of ${totalLessons} lessons completed`
          : `${doneLessons} lessons completed`,
      ctaLabel: 'Continue',
      isBeginnerRecommendation: false,
    };
  } else if (learnerStage !== 'new' && nextUnstartedCourse) {
    const totalLessons = nextUnstartedCourse.lessons?.length || nextUnstartedCourse.lessonCount || 0;
    excludedCourseId = nextUnstartedCourse.id;
    continueTarget = {
      kind: 'course',
      id: `course-${nextUnstartedCourse.id}`,
      tierId: resolveTierForStage(nextUnstartedCourse.stage),
      title: nextUnstartedCourse.title,
      subtitle:
        nextUnstartedCourse.description ||
        `Your next recommended module in Stage ${nextUnstartedCourse.stage}.`,
      difficultyLabel: `Stage ${nextUnstartedCourse.stage} · ${formatDifficultyLabel(nextUnstartedCourse.difficulty)}`,
      progressPct: 0,
      progressDetail: totalLessons > 0 ? `${totalLessons} lessons ready` : 'Ready to start',
      ctaLabel: 'Continue',
      isBeginnerRecommendation: false,
    };
  } else {
    // New learner or guest: clearly recommend the Beginner Learning Path as Step 1
    excludedTierId = 'beginner';
    const firstStarterCourse = sortedCourses.find((c) => c.stage <= 2) || sortedCourses[0];
    const firstStepHint = firstStarterCourse
      ? `Start with "${firstStarterCourse.title}" to learn Linux basics, networking, and core security skills.`
      : 'Start with Linux essentials, networking basics, and guided introductory cybersecurity lessons.';
    const totalLessons = beginnerPath?.totalLessons ?? 0;
    const moduleCount = beginnerPath?.totalModules ?? 0;
    continueTarget = {
      kind: 'path',
      id: 'path-beginner',
      tierId: 'beginner',
      title: 'Beginner Learning Path',
      subtitle: firstStepHint,
      difficultyLabel: `Beginner · ${formatStageRange(beginnerPath?.spec.stages || [1, 2])}`,
      progressPct: beginnerPath?.progressPct ?? 0,
      progressDetail:
        moduleCount > 0
          ? `${moduleCount} courses · ${totalLessons > 0 ? `${totalLessons} lessons · ` : ''}${formatEstimatedHours(beginnerPath.estimatedMinutes)}`
          : 'Guided foundation for first-time learners',
      ctaLabel: 'Start Learning',
      isBeginnerRecommendation: true,
    };
  }

  // 2. Recommended Learning (strictly max 3, never duplicating continueTarget)
  const preferredTierOrder: LearningPathTierId[] =
    learnerStage === 'advanced'
      ? ['advanced', 'expert', 'intermediate', 'beginner']
      : learnerStage === 'active'
        ? ['beginner', 'intermediate', 'advanced', 'expert']
        : ['intermediate', 'advanced', 'expert', 'beginner'];

  const recommendedLearning: RecommendedLearningCard[] = [];

  for (const tierId of preferredTierOrder) {
    if (recommendedLearning.length >= 3) break;
    if (excludedTierId && tierId === excludedTierId) continue;
    const path = paths.find((p) => p.spec.id === tierId);
    if (!path) continue;
    recommendedLearning.push({
      id: `path-${path.spec.id}`,
      kind: 'path',
      tierId: path.spec.id,
      title: `${path.spec.label} Path`,
      difficulty: path.spec.label,
      description: path.spec.description,
      progressPct: path.progressPct,
      metaLabel:
        path.totalModules > 0
          ? `${path.totalModules} courses · ${formatEstimatedHours(path.estimatedMinutes)}`
          : formatStageRange(path.spec.stages),
    });
  }

  if (recommendedLearning.length < 3) {
    for (const course of sortedCourses) {
      if (recommendedLearning.length >= 3) break;
      if (course.id === excludedCourseId) continue;
      recommendedLearning.push({
        id: `course-${course.id}`,
        kind: 'course',
        tierId: resolveTierForStage(course.stage),
        title: course.title,
        difficulty: formatDifficultyLabel(course.difficulty),
        description: course.description || `Hands-on cybersecurity module in Stage ${course.stage}.`,
        progressPct: resolveCourseProgressPct(course),
        metaLabel: `Stage ${course.stage}`,
      });
    }
  }

  // 3. Practice (strictly max 3 relevant CTF challenges / labs adapted to player level)
  const targetRank = learnerStage === 'new' ? 1 : learnerStage === 'active' ? 2 : 3;

  const scoredChallenges: Array<{ score: number; item: PracticeRecommendationItem }> =
    input.challenges.map((ch) => {
      const rank = normalizeDifficultyRank(ch.difficulty);
      const distance = Math.abs(rank - targetRank);
      const solved = Boolean(ch.solvedByMe);
      const solvedPenalty = solved ? 10 : 0;
      const beginnerBoost = learnerStage === 'new' && rank === 1 ? -1 : 0;
      return {
        score: distance + solvedPenalty + beginnerBoost,
        item: {
          id: `ctf-${ch.id}`,
          kind: 'ctf',
          title: ch.title,
          category: ch.category,
          difficulty: formatDifficultyLabel(ch.difficulty),
          xpReward: ch.currentPoints,
          solved,
          targetSection: 'ctf',
          metaLabel: `CTF · ${ch.category}`,
        },
      };
    });

  const scoredLabs: Array<{ score: number; item: PracticeRecommendationItem }> = input.labs.map(
    (lab) => {
      const rank = normalizeDifficultyRank(lab.difficulty);
      const distance = Math.abs(rank - targetRank);
      const beginnerBoost = learnerStage === 'new' && rank === 1 ? -0.5 : 0;
      return {
        score: distance + beginnerBoost,
        item: {
          id: `lab-${lab.id}`,
          kind: 'lab',
          title: lab.title,
          category: lab.category,
          difficulty: formatDifficultyLabel(lab.difficulty),
          xpReward: lab.xpReward,
          solved: false,
          targetSection: 'labs',
          metaLabel: `Lab · ${lab.timeLimitMinutes}m`,
        },
      };
    },
  );

  scoredChallenges.sort((a, b) => a.score - b.score || a.item.xpReward - b.item.xpReward);
  scoredLabs.sort((a, b) => a.score - b.score || a.item.xpReward - b.item.xpReward);

  const practiceItems: PracticeRecommendationItem[] = [];
  for (const entry of scoredChallenges.slice(0, 2)) {
    practiceItems.push(entry.item);
  }
  if (scoredLabs.length > 0 && practiceItems.length < 3) {
    practiceItems.push(scoredLabs[0].item);
  }
  for (const entry of scoredChallenges.slice(2)) {
    if (practiceItems.length >= 3) break;
    practiceItems.push(entry.item);
  }
  for (const entry of scoredLabs.slice(1)) {
    if (practiceItems.length >= 3) break;
    practiceItems.push(entry.item);
  }

  // 4. Competitions (compact up to 2 active/upcoming; empty array hides the section completely)
  const activeCompetitions = input.upcomingEvents
    .filter((ev) => {
      const st = (ev.status || '').trim().toLowerCase();
      return !['completed', 'ended', 'cancelled', 'archived', 'draft'].includes(st);
    })
    .slice(0, 2);

  return {
    learnerStage,
    welcomeCtaLabel: learnerStage === 'new' ? 'Start Learning' : 'Continue Learning',
    continueTarget,
    recommendedLearning: recommendedLearning.slice(0, 3),
    practiceItems: practiceItems.slice(0, 3),
    activeCompetitions,
  };
}
