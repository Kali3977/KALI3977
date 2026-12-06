import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProgressAnalytics,
  CYBERSECURITY_SKILL_DOMAINS,
  getTimeRangeCutoffDate,
  mapTopicToSkillDomain,
  parseAnalyticsTimeRange,
  type ProgressAnalyticsInput,
} from './progress-analytics';

const BASE_NOW = new Date('2026-05-15T12:00:00.000Z');

function createSampleCatalog(): ProgressAnalyticsInput['catalog'] {
  return {
    challenges: [
      { id: 1, title: 'SQLi Login Bypass', category: 'Web', difficulty: 'Easy', currentPoints: 150 },
      { id: 2, title: 'RSA Small Exponent', category: 'Crypto', difficulty: 'Medium', currentPoints: 250 },
      { id: 3, title: 'PCAP Beacon Hunt', category: 'Forensics', difficulty: 'Hard', currentPoints: 400 },
    ],
    labs: [
      { id: 10, slug: 'linux-priv-esc', title: 'Linux SUID Audit', category: 'Linux', difficulty: 'Beginner', xpReward: 150 },
      { id: 11, slug: 'nmap-recon', title: 'Network Port Recon', category: 'Networking', difficulty: 'Intermediate', xpReward: 200 },
    ],
    courses: [
      { id: 100, slug: 'linux-basics', stage: 1, stageTitle: 'Foundations', subjectArea: 'Linux', titleEn: 'Linux Security Basics', difficulty: 'Beginner' },
      { id: 101, slug: 'web-owasp', stage: 2, stageTitle: 'Web', subjectArea: 'Web Security', titleEn: 'OWASP Web Defense', difficulty: 'Intermediate' },
    ],
    lessons: [
      { id: 1001, courseId: 100, titleEn: 'Permissions & Users' },
      { id: 1002, courseId: 100, titleEn: 'Process Inspection' },
      { id: 1003, courseId: 101, titleEn: 'SQL Injection Prevention' },
    ],
    books: [
      { id: 200, slug: 'netsec-handbook', title: 'Network Security Handbook', category: 'Networking', difficulty: 'Beginner' },
    ],
    achievements: [
      { id: 300, code: 'first_flag', title: 'First Flag', description: 'Solve your first challenge', category: 'CTF', xpBonus: 100 },
      { id: 301, code: 'lab_verified', title: 'Lab Verified', description: 'Complete a verified lab', category: 'Labs', xpBonus: 150 },
    ],
  };
}

function createEmptyUserData(): ProgressAnalyticsInput['userData'] {
  return {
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
  };
}

test('parseAnalyticsTimeRange strictly allowlists valid ranges and defaults to all', () => {
  assert.equal(parseAnalyticsTimeRange('daily'), 'daily');
  assert.equal(parseAnalyticsTimeRange('WEEKLY'), 'weekly');
  assert.equal(parseAnalyticsTimeRange('monthly'), 'monthly');
  assert.equal(parseAnalyticsTimeRange('yearly'), 'yearly');
  assert.equal(parseAnalyticsTimeRange('all'), 'all');
  assert.equal(parseAnalyticsTimeRange('invalid; DROP TABLE'), 'all');
  assert.equal(parseAnalyticsTimeRange(undefined), 'all');
});

test('getTimeRangeCutoffDate computes accurate lookback cutoffs', () => {
  const daily = getTimeRangeCutoffDate('daily', BASE_NOW)!;
  assert.equal(BASE_NOW.getTime() - daily.getTime(), 24 * 60 * 60 * 1000);
  const weekly = getTimeRangeCutoffDate('weekly', BASE_NOW)!;
  assert.equal(BASE_NOW.getTime() - weekly.getTime(), 7 * 24 * 60 * 60 * 1000);
  assert.equal(getTimeRangeCutoffDate('all', BASE_NOW), null);
});

test('guest mode never fabricates user metrics and surfaces honest guest status with real catalog totals', () => {
  const payload = buildProgressAnalytics({
    now: BASE_NOW,
    range: 'all',
    user: null,
    catalog: createSampleCatalog(),
    userData: createEmptyUserData(),
  });

  assert.equal(payload.authenticated, false);
  assert.equal(payload.userSummary, null);
  assert.equal(payload.overview.status, 'guest');
  assert.equal(payload.skills.status, 'guest');
  assert.equal(payload.ctf.successRatePct, null);
  assert.equal(payload.platformTotals.publishedChallenges, 3);
  assert.equal(payload.platformTotals.publishedLabs, 2);
  assert.equal(payload.skills.domains.length, CYBERSECURITY_SKILL_DOMAINS.length);
  for (const bar of payload.overview.bars) {
    assert.equal(bar.value, 0);
    assert.equal(bar.status, 'guest');
  }
});

test('distinguishes started labs from server-verified completed labs and never inflates completions', () => {
  const payload = buildProgressAnalytics({
    now: BASE_NOW,
    range: 'all',
    user: {
      id: 7,
      displayName: 'Aria Chen',
      username: 'aria',
      xp: 350,
      level: 2,
      ctfPoints: 0,
      dailyStreak: 3,
      lastActiveDate: '2026-05-15',
      learningExperience: 'intermediate',
      createdAt: '2026-05-01T00:00:00.000Z',
    },
    catalog: createSampleCatalog(),
    userData: {
      ...createEmptyUserData(),
      labSessions: [
        // Incomplete / unverified lab session (should count as started ONLY)
        {
          id: 1,
          labId: 10,
          status: 'in_progress',
          verified: false,
          xpAwarded: false,
          startedAt: '2026-05-14T10:00:00.000Z',
          completedAt: null,
        },
        // Status marked completed but NOT server verified (must NOT count as verified completed!)
        {
          id: 2,
          labId: 10,
          status: 'completed',
          verified: false,
          xpAwarded: false,
          startedAt: '2026-05-14T11:00:00.000Z',
          completedAt: '2026-05-14T11:25:00.000Z',
        },
        // Truly server-verified completed lab session
        {
          id: 3,
          labId: 11,
          status: 'completed',
          verified: true,
          xpAwarded: true,
          startedAt: '2026-05-15T09:00:00.000Z',
          completedAt: '2026-05-15T09:35:00.000Z',
        },
      ],
    },
  });

  assert.equal(payload.labs.startedUniqueLabs, 2);
  assert.equal(payload.labs.startedSessionsCount, 3);
  assert.equal(payload.labs.verifiedCompletedLabs, 1);
  assert.equal(payload.labs.verifiedCompletedSessions, 1);
  assert.equal(payload.labs.recordedDurationMinutes, 35);
  assert.equal(payload.labs.durationTrackingStatus, 'measured');
});

test('separates diagnostic skill assessments from measured activity scores and applies time filtering accurately', () => {
  const user = {
    id: 9,
    displayName: 'Devon Patel',
    username: 'devon',
    xp: 650,
    level: 3,
    ctfPoints: 400,
    dailyStreak: 4,
    lastActiveDate: '2026-05-15',
    learningExperience: 'intermediate',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const userData: ProgressAnalyticsInput['userData'] = {
    ...createEmptyUserData(),
    ctfSubmissions: [
      // Recent solve inside daily & weekly range
      {
        id: 1,
        challengeId: 1,
        competitionId: null,
        isCorrect: false,
        pointsAwarded: 0,
        createdAt: '2026-05-15T08:00:00.000Z',
      },
      {
        id: 2,
        challengeId: 1,
        competitionId: null,
        isCorrect: true,
        pointsAwarded: 150,
        createdAt: '2026-05-15T08:15:00.000Z',
      },
      // Duplicate correct solve of same challenge (must NOT double count)
      {
        id: 3,
        challengeId: 1,
        competitionId: null,
        isCorrect: true,
        pointsAwarded: 150,
        createdAt: '2026-05-15T08:20:00.000Z',
      },
      // Older solve (outside daily/weekly, inside monthly/all)
      {
        id: 4,
        challengeId: 2,
        competitionId: null,
        isCorrect: true,
        pointsAwarded: 250,
        createdAt: '2026-04-28T10:00:00.000Z',
      },
    ],
    skillAssessments: [
      {
        subjectArea: 'Cryptography',
        verifiedLevel: 'Intermediate',
        scorePct: 82,
        completedAt: '2026-05-15T07:00:00.000Z',
      },
    ],
    lessonProgress: [
      { lessonId: 1001, completed: true, quizScore: 100, updatedAt: '2026-05-15T09:00:00.000Z' },
      { lessonId: 1002, completed: true, quizScore: 90, updatedAt: '2026-05-15T09:30:00.000Z' },
    ],
    userAchievements: [
      { achievementId: 300, earnedAt: '2026-05-15T08:16:00.000Z' },
    ],
  };

  const daily = buildProgressAnalytics({
    now: BASE_NOW,
    range: 'daily',
    user,
    catalog: createSampleCatalog(),
    userData,
  });

  // Daily range sees only challenge 1 (not challenge 2 from April 28)
  assert.equal(daily.ctf.solvedChallenges, 1);
  assert.equal(daily.ctf.attemptedChallenges, 1);
  assert.equal(daily.ctf.pointsAwardedInRange, 150);

  // Crypto has diagnosticScorePct 82%, but measuredScorePct 0% in daily range (strictly separated!)
  const cryptoDaily = daily.skills.domains.find((d) => d.domain === 'Cryptography')!;
  assert.equal(cryptoDaily.diagnosticScorePct, 82);
  assert.equal(cryptoDaily.measuredScorePct, 0);
  assert.equal(cryptoDaily.status, 'empty');

  // Linux course 100 has 2/2 lessons completed -> path completed!
  assert.equal(daily.learning.pathsCompleted, 1);
  assert.equal(daily.learning.lessonsCompleted, 2);

  // All-time range sees BOTH challenge 1 and challenge 2
  const allTime = buildProgressAnalytics({
    now: BASE_NOW,
    range: 'all',
    user,
    catalog: createSampleCatalog(),
    userData,
  });

  assert.equal(allTime.ctf.solvedChallenges, 2);
  assert.equal(allTime.ctf.pointsAwardedInRange, 400);
  const cryptoAll = allTime.skills.domains.find((d) => d.domain === 'Cryptography')!;
  assert.ok(cryptoAll.measuredScorePct > 0);
  assert.equal(cryptoAll.diagnosticScorePct, 82);
  assert.equal(allTime.xp.endingXp, 650);
  assert.equal(allTime.achievements.unlockedCount, 1);
});

test('mapTopicToSkillDomain maps cybersecurity categories deterministically', () => {
  assert.equal(mapTopicToSkillDomain('Linux Fundamentals'), 'Linux');
  assert.equal(mapTopicToSkillDomain('Web OWASP SQLi'), 'Web Security');
  assert.equal(mapTopicToSkillDomain('RSA Cryptography'), 'Cryptography');
  assert.equal(mapTopicToSkillDomain('PCAP Network Forensics'), 'Networking');
  assert.equal(mapTopicToSkillDomain('Memory Forensics'), 'Digital Forensics');
  assert.equal(mapTopicToSkillDomain('ELF Binary Reversing'), 'Reverse Engineering');
  assert.equal(mapTopicToSkillDomain('Kubernetes IAM'), 'Cloud Security');
});
