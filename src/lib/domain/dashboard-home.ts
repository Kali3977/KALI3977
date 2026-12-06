/**
 * Pure domain orchestration helpers for the enhanced KALI3977 Dashboard.
 * Framework-agnostic and fully unit-tested via node:test.
 */

import {
  mapToCoreCtfCategory,
  normalizeDifficultyTier,
  type CtfChallengeSummary,
  type NormalizedCompetitionItem,
} from './ctf-home';

export interface DashboardLabSummary {
  id: number;
  slug: string;
  category: string;
  title: string;
  difficulty: string;
  timeLimitMinutes: number;
  runnerRequired: boolean;
  xpReward: number;
}

export interface DashboardLabSessionSummary {
  id: number;
  labId: number;
  labSlug: string;
  labTitle: string;
  labCategory: string;
  labDifficulty: string;
  status: string;
  completedAt: string | null;
  startedAt: string;
}

export interface DashboardCourseSummary {
  id: number;
  slug: string;
  stage: number;
  subjectArea: string;
  title: string;
  difficulty: string;
  estimatedMinutes: number;
  completedLessons: number;
  totalLessons?: number;
}

export interface DashboardMissionSummary {
  id: number;
  slug: string;
  title: string;
  missionType: string;
  difficulty: string;
  xpReward: number;
  categorySlug: string;
  status: string;
}

export type FeaturedCyberActivity =
  | {
      kind: 'competition';
      badge: 'Live Competition' | 'Upcoming Competition';
      competition: NormalizedCompetitionItem;
    }
  | {
      kind: 'ctf';
      badge: 'Featured CTF Challenge';
      challenge: CtfChallengeSummary;
    };

export type LabEnvironmentStatus =
  | {
      kind: 'runnable_guided';
      runnable: true;
      label: string;
      detail: string;
    }
  | {
      kind: 'runnable_isolated';
      runnable: true;
      label: string;
      detail: string;
    }
  | {
      kind: 'runner_disconnected';
      runnable: false;
      label: string;
      detail: string;
    };

export interface UnifiedContinueItem {
  key: string;
  kind: 'competition' | 'ctf' | 'lab' | 'learning';
  id: number;
  title: string;
  subtitle: string;
  statusLabel: string;
  metaLabel: string;
  ctaLabel: string;
  learningTier?: 'beginner' | 'intermediate' | 'advanced' | 'expert';
}

/**
 * Dynamically chooses the highest-priority Featured Cyber Activity based on actual
 * platform data: Live Competition > Upcoming Competition > Featured Unsolved CTF.
 */
export function selectFeaturedCyberActivity(params: {
  competitions: NormalizedCompetitionItem[];
  challenges: CtfChallengeSummary[];
}): FeaturedCyberActivity | null {
  const liveComp = params.competitions.find((c) => c.phase === 'live');
  if (liveComp) {
    return {
      kind: 'competition',
      badge: 'Live Competition',
      competition: liveComp,
    };
  }

  const upcomingComp = params.competitions.find((c) => c.phase === 'upcoming');
  if (upcomingComp) {
    return {
      kind: 'competition',
      badge: 'Upcoming Competition',
      competition: upcomingComp,
    };
  }

  const candidate =
    params.challenges.find((c) => !c.solved && c.unlocked !== false) ||
    params.challenges[0] ||
    null;

  if (candidate) {
    return {
      kind: 'ctf',
      badge: 'Featured CTF Challenge',
      challenge: candidate,
    };
  }

  return null;
}

/**
 * Honestly classifies whether a lab can actually be launched right now.
 * Never disguises a disconnected isolated container lab as immediately runnable.
 */
export function classifyLabRunnability(params: {
  runnerRequired: boolean;
  runnerConnected: boolean;
}): LabEnvironmentStatus {
  if (!params.runnerRequired) {
    return {
      kind: 'runnable_guided',
      runnable: true,
      label: 'Guided Interactive',
      detail: 'Runs in-browser with verified assessment',
    };
  }
  if (params.runnerConnected) {
    return {
      kind: 'runnable_isolated',
      runnable: true,
      label: 'Isolated Sandbox Ready',
      detail: 'Live Kali container runner online',
    };
  }
  return {
    kind: 'runner_disconnected',
    runnable: false,
    label: 'Runner Offline',
    detail: 'Walkthrough readable · Isolated container runner not connected',
  };
}

/**
 * Selects additional upcoming activities that are NOT already highlighted in the
 * primary Featured Cyber Activity slot so the Upcoming section never duplicates or shows empty.
 */
export function selectUpcomingActivities(params: {
  competitions: NormalizedCompetitionItem[];
  featured: FeaturedCyberActivity | null;
  limit?: number;
}): NormalizedCompetitionItem[] {
  const limit = params.limit ?? 3;
  const featuredCompKey =
    params.featured?.kind === 'competition' ? params.featured.competition.key : null;

  return params.competitions
    .filter((c) => (c.phase === 'live' || c.phase === 'upcoming') && c.key !== featuredCompKey)
    .slice(0, limit);
}

function stageToLearningTier(stage: number): 'beginner' | 'intermediate' | 'advanced' | 'expert' {
  if (stage <= 2) return 'beginner';
  if (stage <= 4) return 'intermediate';
  if (stage <= 6) return 'advanced';
  return 'expert';
}

/**
 * Builds the unified "Continue Where You Left Off" queue across real platform activity:
 * 1. Joined active/upcoming competitions
 * 2. Active unfinished cyber labs
 * 3. Recently opened unfinished CTF challenges
 * 4. In-progress Academy courses or Learn Kali missions
 * Returns an empty array for brand-new users so the UI shows clean starter actions.
 */
export function buildUnifiedContinueItems(params: {
  recentChallengeIds: number[];
  challenges: CtfChallengeSummary[];
  joinedCompetitions: NormalizedCompetitionItem[];
  labSessions: DashboardLabSessionSummary[];
  courses: DashboardCourseSummary[];
  missions: DashboardMissionSummary[];
  limit?: number;
}): UnifiedContinueItem[] {
  const limit = params.limit ?? 4;
  const items: UnifiedContinueItem[] = [];
  const challengeById = new Map(params.challenges.map((c) => [c.id, c]));

  // 1. Joined live/upcoming competitions
  for (const comp of params.joinedCompetitions) {
    if (comp.phase === 'completed') continue;
    items.push({
      key: `comp-${comp.key}`,
      kind: 'competition',
      id: comp.id,
      title: comp.name,
      subtitle: comp.phase === 'live' ? 'Live competition in progress' : 'Registered competition',
      statusLabel: comp.phase === 'live' ? 'Live' : 'Joined',
      metaLabel: comp.modeLabel,
      ctaLabel: 'Resume',
    });
    if (items.length >= limit) return items;
  }

  // 2. Active unfinished labs
  const seenLabIds = new Set<number>();
  for (const sess of params.labSessions) {
    if (sess.completedAt || sess.status === 'completed' || seenLabIds.has(sess.labId)) continue;
    seenLabIds.add(sess.labId);
    items.push({
      key: `lab-${sess.labId}`,
      kind: 'lab',
      id: sess.labId,
      title: sess.labTitle,
      subtitle: `${sess.labCategory} · ${sess.labDifficulty}`,
      statusLabel: 'Active Lab',
      metaLabel: sess.status === 'running' ? 'Session active' : 'In progress',
      ctaLabel: 'Resume Lab',
    });
    if (items.length >= limit) return items;
  }

  // 3. Recently opened unfinished CTF challenges
  for (const id of params.recentChallengeIds) {
    const ch = challengeById.get(id);
    if (!ch || ch.solved) continue;
    const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
    const tier = normalizeDifficultyTier(ch.difficulty);
    items.push({
      key: `ctf-${ch.id}`,
      kind: 'ctf',
      id: ch.id,
      title: ch.title,
      subtitle: `${coreCat} · ${tier}`,
      statusLabel: 'CTF Challenge',
      metaLabel: `+${ch.netPotentialPoints ?? ch.currentPoints} XP`,
      ctaLabel: 'Continue',
    });
    if (items.length >= limit) return items;
  }

  // 4. In-progress Academy courses (partially completed)
  for (const course of params.courses) {
    const total = Math.max(1, course.totalLessons ?? 1);
    if (course.completedLessons > 0 && course.completedLessons < total) {
      items.push({
        key: `course-${course.id}`,
        kind: 'learning',
        id: course.id,
        title: course.title,
        subtitle: `${course.subjectArea} · Stage ${course.stage}`,
        statusLabel: 'Learning Path',
        metaLabel: `${course.completedLessons}/${total} lessons`,
        ctaLabel: 'Resume Lesson',
        learningTier: stageToLearningTier(course.stage),
      });
      if (items.length >= limit) return items;
    }
  }

  // 5. In-progress Learn Kali missions
  for (const mission of params.missions) {
    if (mission.status === 'in_progress') {
      items.push({
        key: `mission-${mission.id}`,
        kind: 'learning',
        id: mission.id,
        title: mission.title,
        subtitle: `Kali Mission · ${mission.difficulty}`,
        statusLabel: 'In Progress',
        metaLabel: `+${mission.xpReward} XP`,
        ctaLabel: 'Resume',
      });
      if (items.length >= limit) return items;
    }
  }

  return items;
}

/**
 * Selects a balanced set of practice labs prioritizing topic diversity (Linux, Networking,
 * Web Security, Forensics, etc.) and immediately runnable environments first.
 */
export function selectHighlightedLabs(
  labs: DashboardLabSummary[],
  runnerConnected: boolean,
  limit = 4,
): Array<DashboardLabSummary & { envStatus: LabEnvironmentStatus }> {
  if (labs.length === 0 || limit <= 0) return [];

  const enriched = labs.map((lab) => ({
    ...lab,
    envStatus: classifyLabRunnability({
      runnerRequired: lab.runnerRequired,
      runnerConnected,
    }),
  }));

  // Runnable labs first, then preserve topic diversity
  const ordered = [...enriched].sort((a, b) => {
    if (a.envStatus.runnable !== b.envStatus.runnable) {
      return a.envStatus.runnable ? -1 : 1;
    }
    return a.id - b.id;
  });

  const picked: Array<DashboardLabSummary & { envStatus: LabEnvironmentStatus }> = [];
  const seenCategories = new Set<string>();
  const deferred: Array<DashboardLabSummary & { envStatus: LabEnvironmentStatus }> = [];

  for (const item of ordered) {
    const catKey = item.category.trim().toLowerCase();
    if (!seenCategories.has(catKey) && picked.length < limit) {
      picked.push(item);
      seenCategories.add(catKey);
    } else {
      deferred.push(item);
    }
  }

  for (const item of deferred) {
    if (picked.length >= limit) break;
    picked.push(item);
  }

  return picked;
}
