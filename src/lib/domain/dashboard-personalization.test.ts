import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPersonalizedHomePlan,
  resolveLearnerStage,
  type HomeChallengeInput,
  type HomeCompetitionInput,
  type HomeCourseInput,
  type HomeLabInput,
} from './dashboard-personalization';

const SAMPLE_COURSES: HomeCourseInput[] = [
  {
    id: 1,
    slug: 'linux-essentials',
    title: 'Linux Command Line Basics',
    stage: 1,
    difficulty: 'beginner',
    description: 'Navigate filesystems, permissions, and shell basics.',
    lessonCount: 6,
    completedLessons: 0,
    progressPct: 0,
  },
  {
    id: 2,
    slug: 'network-foundations',
    title: 'Networking Foundations',
    stage: 2,
    difficulty: 'beginner',
    description: 'TCP/IP, DNS, HTTP, and packet inspection fundamentals.',
    lessonCount: 5,
    completedLessons: 0,
    progressPct: 0,
  },
  {
    id: 3,
    slug: 'web-exploitation-101',
    title: 'Web Security Essentials',
    stage: 3,
    difficulty: 'intermediate',
    description: 'Understand OWASP top web vulnerabilities safely.',
    lessonCount: 8,
    completedLessons: 0,
    progressPct: 0,
  },
  {
    id: 4,
    slug: 'privesc-mastery',
    title: 'Privilege Escalation Operations',
    stage: 5,
    difficulty: 'advanced',
    description: 'Linux and Windows privilege escalation methodology.',
    lessonCount: 7,
    completedLessons: 0,
    progressPct: 0,
  },
  {
    id: 5,
    slug: 'red-team-capstone',
    title: 'Red Team Simulation Capstone',
    stage: 7,
    difficulty: 'expert',
    description: 'Full-scope adversary emulation and defense evasion.',
    lessonCount: 6,
    completedLessons: 0,
    progressPct: 0,
  },
];

const SAMPLE_CHALLENGES: HomeChallengeInput[] = [
  {
    id: 10,
    title: 'Base64 Beacon',
    category: 'Crypto',
    difficulty: 'easy',
    currentPoints: 100,
    solvesCount: 42,
    solvedByMe: false,
  },
  {
    id: 11,
    title: 'Cookie Inspector',
    category: 'Web',
    difficulty: 'easy',
    currentPoints: 150,
    solvesCount: 28,
    solvedByMe: false,
  },
  {
    id: 12,
    title: 'JWT Forgery Lab',
    category: 'Web',
    difficulty: 'medium',
    currentPoints: 250,
    solvesCount: 15,
    solvedByMe: false,
  },
  {
    id: 13,
    title: 'Kernel Heap Escape',
    category: 'Pwn',
    difficulty: 'hard',
    currentPoints: 500,
    solvesCount: 3,
    solvedByMe: false,
  },
];

const SAMPLE_LABS: HomeLabInput[] = [
  {
    id: 20,
    title: 'Nmap Host Discovery',
    category: 'Recon',
    difficulty: 'beginner',
    xpReward: 120,
    timeLimitMinutes: 30,
  },
  {
    id: 21,
    title: 'Active Directory Kerberoasting',
    category: 'Red Team',
    difficulty: 'hard',
    xpReward: 380,
    timeLimitMinutes: 60,
  },
];

const SAMPLE_EVENTS: HomeCompetitionInput[] = [
  {
    id: 1,
    name: 'Cyber War Season 1',
    gameMode: 'cyber_war',
    status: 'registration_open',
    difficulty: 'mixed',
    totalCapacity: 100,
    startsAt: '2026-12-01T12:00:00.000Z',
  },
  {
    id: 2,
    name: 'Weekend Blue Team Sprint',
    gameMode: 'ctf',
    status: 'upcoming',
    difficulty: 'beginner',
    totalCapacity: 64,
    startsAt: '2026-12-05T15:00:00.000Z',
  },
  {
    id: 3,
    name: 'Archived Past Event',
    gameMode: 'ctf',
    status: 'completed',
    difficulty: 'hard',
    totalCapacity: 32,
    startsAt: '2025-10-01T15:00:00.000Z',
  },
];

test('new guest learner receives Beginner Path first step, 3 non-duplicate recommendations, and beginner practice', () => {
  const plan = buildPersonalizedHomePlan({
    authenticated: false,
    xp: 0,
    completedLessonsCount: 0,
    completedLabsCount: 0,
    solvedChallengesCount: 0,
    courses: SAMPLE_COURSES,
    challenges: SAMPLE_CHALLENGES,
    labs: SAMPLE_LABS,
    upcomingEvents: SAMPLE_EVENTS,
  });

  assert.equal(plan.learnerStage, 'new');
  assert.equal(plan.welcomeCtaLabel, 'Start Learning');
  assert.equal(plan.continueTarget.isBeginnerRecommendation, true);
  assert.equal(plan.continueTarget.tierId, 'beginner');
  assert.equal(plan.continueTarget.ctaLabel, 'Start Learning');
  assert.match(plan.continueTarget.subtitle, /Linux Command Line Basics/);

  // Strictly 3 recommended learning cards, none duplicating Beginner Path
  assert.equal(plan.recommendedLearning.length, 3);
  assert.ok(plan.recommendedLearning.every((c) => c.tierId !== 'beginner'));

  // Strictly 3 practice items, prioritizing beginner/easy challenges and lab
  assert.equal(plan.practiceItems.length, 3);
  assert.equal(plan.practiceItems[0].difficulty, 'Easy');
  assert.ok(plan.practiceItems.some((p) => p.kind === 'lab' && p.title === 'Nmap Host Discovery'));

  // Competitions capped at 2 and excludes completed events
  assert.equal(plan.activeCompetitions.length, 2);
  assert.ok(plan.activeCompetitions.every((e) => e.status !== 'completed'));
});

test('active learner resumes unfinished course and avoids duplicate recommendations', () => {
  const activeCourses = SAMPLE_COURSES.map((c) =>
    c.id === 1 ? { ...c, completedLessons: 3, progressPct: 50 } : c,
  );

  const plan = buildPersonalizedHomePlan({
    authenticated: true,
    xp: 250,
    completedLessonsCount: 3,
    completedLabsCount: 1,
    solvedChallengesCount: 1,
    courses: activeCourses,
    challenges: SAMPLE_CHALLENGES,
    labs: SAMPLE_LABS,
    upcomingEvents: [],
  });

  assert.equal(plan.learnerStage, 'active');
  assert.equal(plan.welcomeCtaLabel, 'Continue Learning');
  assert.equal(plan.continueTarget.kind, 'course');
  assert.equal(plan.continueTarget.title, 'Linux Command Line Basics');
  assert.equal(plan.continueTarget.progressPct, 50);
  assert.equal(plan.continueTarget.ctaLabel, 'Continue');
  assert.equal(plan.recommendedLearning.length, 3);
  assert.equal(plan.practiceItems.length, 3);
  // Empty competitions hides section
  assert.equal(plan.activeCompetitions.length, 0);
});

test('advanced learner receives advanced/expert paths and harder practice challenges first', () => {
  const stage = resolveLearnerStage({
    authenticated: true,
    xp: 2400,
    completedLessonsCount: 12,
    completedLabsCount: 5,
    solvedChallengesCount: 8,
    courses: SAMPLE_COURSES,
  });
  assert.equal(stage, 'advanced');

  const plan = buildPersonalizedHomePlan({
    authenticated: true,
    xp: 2400,
    completedLessonsCount: 12,
    completedLabsCount: 5,
    solvedChallengesCount: 8,
    courses: SAMPLE_COURSES.map((c) =>
      c.id === 4 ? { ...c, completedLessons: 2, progressPct: 29 } : c,
    ),
    challenges: SAMPLE_CHALLENGES,
    labs: SAMPLE_LABS,
    upcomingEvents: [SAMPLE_EVENTS[2]], // only completed -> hidden
  });

  assert.equal(plan.learnerStage, 'advanced');
  assert.equal(plan.continueTarget.title, 'Privilege Escalation Operations');
  assert.equal(plan.recommendedLearning[0].tierId, 'advanced');
  assert.equal(plan.recommendedLearning[1].tierId, 'expert');
  assert.equal(plan.practiceItems[0].title, 'Kernel Heap Escape');
  assert.ok(plan.practiceItems.some((p) => p.title === 'Active Directory Kerberoasting'));
  assert.equal(plan.activeCompetitions.length, 0);
});
