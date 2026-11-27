export type LearningPathTierId = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export interface LearningPathSpec {
  id: LearningPathTierId;
  label: string;
  tagline: string;
  description: string;
  requiredKnowledge: string;
  stages: number[];
  xpPerLesson: number;
}

export interface LearningPathCourseLike {
  id: number;
  slug?: string;
  stage: number;
  difficulty?: string;
  estimatedMinutes?: number;
  completedLessons?: number;
  lessons?: Array<{
    id: number;
    progress?: { completed?: boolean } | null;
  }>;
}

export interface LearningPathSummary {
  spec: LearningPathSpec;
  totalModules: number;
  totalLessons: number;
  completedLessons: number;
  progressPct: number;
  estimatedMinutes: number;
  totalXpReward: number;
  nextCourseId: number | null;
  nextLessonIdx: number;
  hasStarted: boolean;
  isCompleted: boolean;
}

export const LEARNING_PATH_TIERS: LearningPathSpec[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    tagline: 'Foundations & Linux Basics',
    description: 'Start from zero with networking fundamentals, Linux command line, and core cybersecurity concepts.',
    requiredKnowledge: 'None — built for first-time learners',
    stages: [1, 2],
    xpPerLesson: 50,
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    tagline: 'Recon, Web & Defense Ops',
    description: 'Master reconnaissance, web application security, log analysis, and defensive hardening workflows.',
    requiredKnowledge: 'Basic Linux CLI & TCP/IP networking',
    stages: [3, 4],
    xpPerLesson: 50,
  },
  {
    id: 'advanced',
    label: 'Advanced',
    tagline: 'Exploitation & Threat Hunting',
    description: 'Dive into binary analysis, privilege escalation, SIEM detection engineering, and incident response.',
    requiredKnowledge: 'Web security, scripting & OS internals',
    stages: [5, 6],
    xpPerLesson: 50,
  },
  {
    id: 'expert',
    label: 'Expert',
    tagline: 'Red Team, Cloud & Research',
    description: 'Tackle adversary emulation, cloud security architecture, zero-day research, and enterprise defense.',
    requiredKnowledge: 'Advanced offensive & defensive operations',
    stages: [7, 8],
    xpPerLesson: 50,
  },
];

export function resolveTierForStage(stage: number): LearningPathTierId {
  if (stage <= 2) return 'beginner';
  if (stage <= 4) return 'intermediate';
  if (stage <= 6) return 'advanced';
  return 'expert';
}

export function buildLearningPathSummaries(courses: LearningPathCourseLike[]): LearningPathSummary[] {
  return LEARNING_PATH_TIERS.map((spec) => {
    const tierCourses = courses.filter((c) => spec.stages.includes(c.stage));
    let totalLessons = 0;
    let completedLessons = 0;
    let estimatedMinutes = 0;
    let nextCourseId: number | null = null;
    let nextLessonIdx = 0;

    for (const course of tierCourses) {
      estimatedMinutes += Math.max(0, Number(course.estimatedMinutes) || 0);
      if (Array.isArray(course.lessons) && course.lessons.length > 0) {
        totalLessons += course.lessons.length;
        course.lessons.forEach((lesson, idx) => {
          const done = Boolean(lesson.progress?.completed);
          if (done) {
            completedLessons += 1;
          } else if (nextCourseId === null) {
            nextCourseId = course.id;
            nextLessonIdx = idx;
          }
        });
      } else {
        // Fallback when dashboard summary only provides course-level counts
        totalLessons += 1;
        const done = (Number(course.completedLessons) || 0) > 0;
        if (done) {
          completedLessons += 1;
        } else if (nextCourseId === null) {
          nextCourseId = course.id;
          nextLessonIdx = 0;
        }
      }
    }

    if (nextCourseId === null && tierCourses.length > 0) {
      nextCourseId = tierCourses[0].id;
      nextLessonIdx = 0;
    }

    const progressPct =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

    return {
      spec,
      totalModules: tierCourses.length,
      totalLessons,
      completedLessons,
      progressPct,
      estimatedMinutes,
      totalXpReward: totalLessons * spec.xpPerLesson,
      nextCourseId,
      nextLessonIdx,
      hasStarted: completedLessons > 0,
      isCompleted: totalLessons > 0 && completedLessons >= totalLessons,
    };
  });
}

export function formatEstimatedHours(minutes: number): string {
  if (minutes <= 0) return 'Self-paced';
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem >= 15 ? `${hrs}h ${rem}m` : `${hrs}h`;
}
