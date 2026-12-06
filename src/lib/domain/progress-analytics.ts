import { calculateLevelFromXp } from './arena';

export type AnalyticsTimeRange = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'all';

export type AnalyticsVizId =
  | 'overview'
  | 'skills'
  | 'learning'
  | 'ctf'
  | 'activity'
  | 'labs'
  | 'xp'
  | 'achievements';

export type MetricDataStatus = 'measured' | 'estimated' | 'empty' | 'untracked' | 'guest';

export type AnalyticsNavTarget =
  | 'academy'
  | 'books'
  | 'labs'
  | 'ctf'
  | 'tournaments'
  | 'learn-kali'
  | 'profile';

export const ANALYTICS_TIME_RANGES: ReadonlyArray<{
  id: AnalyticsTimeRange;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { id: 'daily', label: 'Daily', shortLabel: '24h', description: 'Last 24 hours of verified activity' },
  { id: 'weekly', label: 'Weekly', shortLabel: '7d', description: 'Last 7 days of verified activity' },
  { id: 'monthly', label: 'Monthly', shortLabel: '30d', description: 'Last 30 days of verified activity' },
  { id: 'yearly', label: 'Yearly', shortLabel: '12m', description: 'Last 365 days of verified activity' },
  { id: 'all', label: 'All time', shortLabel: 'All', description: 'Full lifetime verified progression' },
];

export const ANALYTICS_VIZ_CATALOG: ReadonlyArray<{
  id: AnalyticsVizId;
  label: string;
  shortLabel: string;
  subtitle: string;
  vizType: string;
}> = [
  {
    id: 'overview',
    label: 'Overall Progress',
    shortLabel: 'Overview',
    subtitle: 'XP, level, solved challenges, verified labs, learning, and achievements',
    vizType: '3D Bar Graph',
  },
  {
    id: 'skills',
    label: 'Cybersecurity Skills',
    shortLabel: 'Skills',
    subtitle: '10-domain competency profile from verified activity and diagnostics',
    vizType: '3D Radar Sculpture',
  },
  {
    id: 'learning',
    label: 'Learning Progress',
    shortLabel: 'Learning',
    subtitle: 'Academy paths, lessons, and books milestone trajectory',
    vizType: '3D Timeline',
  },
  {
    id: 'ctf',
    label: 'CTF & Competitions',
    shortLabel: 'CTF & Events',
    subtitle: 'Attempted vs solved, accuracy, difficulty spread, and event history',
    vizType: '3D Performance Graph',
  },
  {
    id: 'activity',
    label: 'Activity & Consistency',
    shortLabel: 'Activity',
    subtitle: 'Verified study cadence, active streaks, and practice density',
    vizType: '3D Activity Heatmap',
  },
  {
    id: 'labs',
    label: 'Labs & Practical',
    shortLabel: 'Cyber Labs',
    subtitle: 'Started vs verified completed labs by category and duration',
    vizType: '3D Category Distribution',
  },
  {
    id: 'xp',
    label: 'XP Progression',
    shortLabel: 'XP Curve',
    subtitle: 'Cumulative verified XP trajectory over the selected range',
    vizType: '3D Growth Curve',
  },
  {
    id: 'achievements',
    label: 'Achievements',
    shortLabel: 'Milestones',
    subtitle: 'Unlocked vs locked platform badges and earned certificates',
    vizType: '3D Milestone Monuments',
  },
];

export const CYBERSECURITY_SKILL_DOMAINS = [
  'Linux',
  'Networking',
  'Web Security',
  'Cryptography',
  'Digital Forensics',
  'Reverse Engineering',
  'Programming',
  'Cloud Security',
  'System Security',
  'Security Analysis',
] as const;

export type CybersecuritySkillDomain = (typeof CYBERSECURITY_SKILL_DOMAINS)[number];

export interface OverviewBarMetric {
  id: string;
  label: string;
  shortLabel: string;
  value: number;
  maxReference: number;
  normalizedHeight: number;
  unit: string;
  status: MetricDataStatus;
  explanation: string;
  navTarget: AnalyticsNavTarget;
}

export interface SkillRadarMetric {
  domain: CybersecuritySkillDomain;
  shortLabel: string;
  measuredScorePct: number;
  diagnosticScorePct: number | null;
  diagnosticLevel: string | null;
  evidenceCount: number;
  availableCount: number;
  evidenceBreakdown: {
    ctfSolves: number;
    labsCompleted: number;
    lessonsCompleted: number;
    kaliToolsPracticed: number;
    missionsCompleted: number;
  };
  status: MetricDataStatus;
  calculationFormula: string;
  navTarget: AnalyticsNavTarget;
}

export interface LearningTimelineMilestone {
  id: string;
  title: string;
  kind: 'course' | 'book';
  stageOrCategory: string;
  completed: boolean;
  progressPct: number;
  completedLessons: number;
  totalLessons: number;
  updatedAt: string | null;
  navTarget: AnalyticsNavTarget;
  status: MetricDataStatus;
}

export interface CtfDifficultyBucket {
  difficulty: string;
  attempted: number;
  solved: number;
  available: number;
}

export interface CtfCategoryBucket {
  category: string;
  attempted: number;
  solved: number;
  pointsAwarded: number;
  available: number;
}

export interface PersonalCompetitionRecord {
  competitionId: number;
  name: string;
  status: string;
  difficulty: string;
  joinedAt: string;
  userSolvedCount: number;
  userPointsAwarded: number;
}

export interface ActivityHeatmapCell {
  key: string;
  label: string;
  dateIso: string;
  count: number;
  breakdown: {
    ctf: number;
    labs: number;
    lessons: number;
    books: number;
    missions: number;
    achievements: number;
  };
  intensity: number; // 0..4
}

export interface LabCategoryMetric {
  category: string;
  startedCount: number;
  verifiedCompletedCount: number;
  availableCount: number;
  recordedMinutes: number | null;
}

export interface LabDifficultyMetric {
  difficulty: string;
  startedCount: number;
  verifiedCompletedCount: number;
  availableCount: number;
}

export interface LabHistoryEntry {
  sessionId: number;
  labTitle: string;
  category: string;
  difficulty: string;
  status: string;
  verified: boolean;
  startedAt: string;
  completedAt: string | null;
  recordedMinutes: number | null;
}

export interface XpCurvePoint {
  key: string;
  label: string;
  dateIso: string;
  gainedXp: number;
  cumulativeXp: number;
  eventsCount: number;
  sourcesSummary: string;
}

export interface AchievementCategoryMonument {
  category: string;
  unlockedCount: number;
  totalCount: number;
  xpBonusEarned: number;
  completionPct: number;
}

export interface AchievementMilestoneItem {
  id: number;
  code: string;
  title: string;
  description: string;
  category: string;
  xpBonus: number;
  unlocked: boolean;
  earnedAt: string | null;
}

export interface ProgressAnalyticsPayload {
  authenticated: boolean;
  range: AnalyticsTimeRange;
  rangeLabel: string;
  generatedAt: string;
  userSummary: {
    displayName: string;
    username: string;
    xp: number;
    level: number;
    levelProgressPct: number;
    xpIntoLevel: number;
    xpNeededForNext: number;
    ctfPoints: number;
    dailyStreak: number;
    learningExperience: string;
  } | null;
  platformTotals: {
    publishedChallenges: number;
    publishedLabs: number;
    publishedCourses: number;
    publishedLessons: number;
    publishedBooks: number;
    totalAchievements: number;
  };
  overview: {
    status: MetricDataStatus;
    bars: OverviewBarMetric[];
    headlineNote: string;
  };
  skills: {
    status: MetricDataStatus;
    methodologyNote: string;
    domains: SkillRadarMetric[];
    hasDiagnostics: boolean;
  };
  learning: {
    status: MetricDataStatus;
    pathsStarted: number;
    pathsCompleted: number;
    totalPublishedPaths: number;
    lessonsCompleted: number;
    totalPublishedLessons: number;
    booksCompleted: number;
    booksInProgress: number;
    totalPublishedBooks: number;
    academyCompletionPct: number;
    milestones: LearningTimelineMilestone[];
  };
  ctf: {
    status: MetricDataStatus;
    totalSubmissions: number;
    attemptedChallenges: number;
    solvedChallenges: number;
    totalPublishedChallenges: number;
    successRatePct: number | null;
    pointsAwardedInRange: number;
    difficultyDistribution: CtfDifficultyBucket[];
    categoryPerformance: CtfCategoryBucket[];
    competitions: PersonalCompetitionRecord[];
    privacyNote: string;
  };
  activity: {
    status: MetricDataStatus;
    currentStreak: number;
    longestStreak: number;
    activePeriodsCount: number;
    totalActionsInRange: number;
    labSessionsInRange: number;
    bucketUnit: 'hour' | 'day';
    cells: ActivityHeatmapCell[];
    trackingNote: string;
  };
  labs: {
    status: MetricDataStatus;
    startedUniqueLabs: number;
    startedSessionsCount: number;
    verifiedCompletedLabs: number;
    verifiedCompletedSessions: number;
    totalPublishedLabs: number;
    recordedDurationMinutes: number | null;
    durationTrackingStatus: MetricDataStatus;
    categories: LabCategoryMetric[];
    difficultyDistribution: LabDifficultyMetric[];
    recentHistory: LabHistoryEntry[];
    integrityNote: string;
  };
  xp: {
    status: MetricDataStatus;
    startingXp: number;
    endingXp: number;
    deltaXpInRange: number;
    isBaselineAnchored: boolean;
    points: XpCurvePoint[];
    calculationNote: string;
  };
  achievements: {
    status: MetricDataStatus;
    unlockedCount: number;
    totalCount: number;
    unlockedInRangeCount: number;
    certificatesCount: number;
    totalXpBonusEarned: number;
    byCategory: AchievementCategoryMonument[];
    items: AchievementMilestoneItem[];
  };
}

// =========================================================================
// Raw DB input contracts for deterministic pure aggregation
// =========================================================================

export interface RawUserRow {
  id: number;
  displayName: string;
  username: string;
  xp: number;
  level: number;
  ctfPoints: number;
  dailyStreak: number;
  lastActiveDate: string | null;
  learningExperience: string;
  createdAt: Date | string;
}

export interface RawCtfChallengeCatalogRow {
  id: number;
  title: string;
  category: string;
  difficulty: string;
  currentPoints: number;
}

export interface RawCtfSubmissionRow {
  id: number;
  challengeId: number;
  competitionId: number | null;
  isCorrect: boolean;
  pointsAwarded: number;
  createdAt: Date | string;
}

export interface RawLabCatalogRow {
  id: number;
  slug: string;
  title: string;
  category: string;
  difficulty: string;
  xpReward: number;
}

export interface RawLabSessionRow {
  id: number;
  labId: number;
  status: string;
  verified: boolean;
  xpAwarded: boolean;
  startedAt: Date | string;
  completedAt: Date | string | null;
}

export interface RawCourseCatalogRow {
  id: number;
  slug: string;
  stage: number;
  stageTitle: string;
  subjectArea: string;
  titleEn: string;
  difficulty: string;
}

export interface RawLessonCatalogRow {
  id: number;
  courseId: number;
  titleEn: string;
}

export interface RawUserLessonProgressRow {
  lessonId: number;
  completed: boolean;
  quizScore: number;
  updatedAt: Date | string;
}

export interface RawBookCatalogRow {
  id: number;
  slug: string;
  title: string;
  category: string;
  difficulty: string;
}

export interface RawUserBookProgressRow {
  bookId: number;
  progressPct: number;
  updatedAt: Date | string;
}

export interface RawSkillAssessmentRow {
  subjectArea: string;
  verifiedLevel: string;
  scorePct: number;
  completedAt: Date | string;
}

export interface RawKaliToolProgressRow {
  toolId: number;
  toolName: string;
  categorySlug: string;
  masteryScore: number;
  xpAwardedTotal: number;
  lastPracticedAt: Date | string;
}

export interface RawKaliMissionProgressRow {
  missionId: number;
  title: string;
  categorySlug: string;
  status: string;
  xpReward: number;
  xpAwarded: boolean;
  completedAt: Date | string | null;
  updatedAt: Date | string;
}

export interface RawAchievementCatalogRow {
  id: number;
  code: string;
  title: string;
  description: string;
  category: string;
  xpBonus: number;
}

export interface RawUserAchievementRow {
  achievementId: number;
  earnedAt: Date | string;
}

export interface RawCertificateRow {
  id: number;
  title: string;
  category: string;
  isRevoked: boolean;
  issuedAt: Date | string;
}

export interface RawUserCompetitionRow {
  competitionId: number;
  name: string;
  status: string;
  difficulty: string;
  joinedAt: Date | string;
}

export interface ProgressAnalyticsInput {
  now: Date;
  range: AnalyticsTimeRange;
  user: RawUserRow | null;
  catalog: {
    challenges: RawCtfChallengeCatalogRow[];
    labs: RawLabCatalogRow[];
    courses: RawCourseCatalogRow[];
    lessons: RawLessonCatalogRow[];
    books: RawBookCatalogRow[];
    achievements: RawAchievementCatalogRow[];
  };
  userData: {
    ctfSubmissions: RawCtfSubmissionRow[];
    labSessions: RawLabSessionRow[];
    lessonProgress: RawUserLessonProgressRow[];
    bookProgress: RawUserBookProgressRow[];
    skillAssessments: RawSkillAssessmentRow[];
    kaliTools: RawKaliToolProgressRow[];
    kaliMissions: RawKaliMissionProgressRow[];
    userAchievements: RawUserAchievementRow[];
    certificates: RawCertificateRow[];
    competitions: RawUserCompetitionRow[];
  };
}

const VALID_RANGES: ReadonlySet<string> = new Set(['daily', 'weekly', 'monthly', 'yearly', 'all']);

export function parseAnalyticsTimeRange(raw: unknown): AnalyticsTimeRange {
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (VALID_RANGES.has(normalized)) {
      return normalized as AnalyticsTimeRange;
    }
  }
  return 'all';
}

export function getTimeRangeCutoffDate(range: AnalyticsTimeRange, now: Date): Date | null {
  const ms = now.getTime();
  switch (range) {
    case 'daily':
      return new Date(ms - 24 * 60 * 60 * 1000);
    case 'weekly':
      return new Date(ms - 7 * 24 * 60 * 60 * 1000);
    case 'monthly':
      return new Date(ms - 30 * 24 * 60 * 60 * 1000);
    case 'yearly':
      return new Date(ms - 365 * 24 * 60 * 60 * 1000);
    case 'all':
    default:
      return null;
  }
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isWithinRange(dateValue: Date | string | null | undefined, cutoff: Date | null): boolean {
  if (!cutoff) return true;
  const d = toDate(dateValue);
  if (!d) return false;
  return d.getTime() >= cutoff.getTime();
}

function toUtcDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function toUtcHourKey(d: Date): string {
  return d.toISOString().slice(0, 13);
}

export function mapTopicToSkillDomain(rawText: string): CybersecuritySkillDomain {
  const t = rawText.trim().toLowerCase();
  if (/linux|bash|shell|kali|terminal|privilege|posix|unix/.test(t)) return 'Linux';
  if (/network|packet|tcp|udp|dns|wifi|wireless|nmap|wireshark|pcap|sniff|routing|firewall/.test(t))
    return 'Networking';
  if (/web|xss|sql|sqli|http|owasp|api|csrf|ssrf|html|dom|burp|injection/.test(t))
    return 'Web Security';
  if (/crypto|cipher|hash|rsa|aes|stego|encoding|tls|ssl|pki|encryption/.test(t))
    return 'Cryptography';
  if (/forensic|memory|disk|malware|log|incident|artifact|volatility|autopsy|osint/.test(t))
    return 'Digital Forensics';
  if (/reverse|reversing|binary|pwn|elf|asm|assembly|ghidra|radare|decompile|exploit|buffer/.test(t))
    return 'Reverse Engineering';
  if (/program|python|script|code|c\+\+|rust|javascript|devsec|automation|algorithm/.test(t))
    return 'Programming';
  if (/cloud|aws|azure|gcp|kubernetes|k8s|docker|container|iam|serverless/.test(t))
    return 'Cloud Security';
  if (/system|kernel|os|windows|active directory|hardening|endpoint|hardware|firmware|iot/.test(t))
    return 'System Security';
  return 'Security Analysis';
}

const SKILL_SHORT_LABELS: Record<CybersecuritySkillDomain, string> = {
  Linux: 'Linux',
  Networking: 'Network',
  'Web Security': 'Web Sec',
  Cryptography: 'Crypto',
  'Digital Forensics': 'Forensics',
  'Reverse Engineering': 'Rev Eng',
  Programming: 'Coding',
  'Cloud Security': 'Cloud',
  'System Security': 'Systems',
  'Security Analysis': 'Analysis',
};

const SKILL_NAV_TARGETS: Record<CybersecuritySkillDomain, AnalyticsNavTarget> = {
  Linux: 'learn-kali',
  Networking: 'labs',
  'Web Security': 'ctf',
  Cryptography: 'ctf',
  'Digital Forensics': 'ctf',
  'Reverse Engineering': 'ctf',
  Programming: 'academy',
  'Cloud Security': 'academy',
  'System Security': 'labs',
  'Security Analysis': 'academy',
};

function computeStreaksFromDayKeys(dayKeys: string[], fallbackCurrentStreak: number): {
  currentStreak: number;
  longestStreak: number;
} {
  if (dayKeys.length === 0) {
    return {
      currentStreak: Math.max(0, fallbackCurrentStreak),
      longestStreak: Math.max(0, fallbackCurrentStreak),
    };
  }
  const uniqueSorted = Array.from(new Set(dayKeys)).sort();
  let longest = 1;
  let running = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    const prev = Date.parse(`${uniqueSorted[i - 1]}T00:00:00Z`);
    const curr = Date.parse(`${uniqueSorted[i]}T00:00:00Z`);
    const diffDays = Math.round((curr - prev) / (24 * 60 * 60 * 1000));
    if (diffDays === 1) {
      running += 1;
      if (running > longest) longest = running;
    } else if (diffDays > 1) {
      running = 1;
    }
  }
  return {
    currentStreak: Math.max(0, fallbackCurrentStreak),
    longestStreak: Math.max(longest, Math.max(0, fallbackCurrentStreak)),
  };
}

function isVerifiedCompletedLabSession(s: RawLabSessionRow): boolean {
  return s.status === 'completed' && s.verified === true;
}

function computeSessionDurationMinutes(s: RawLabSessionRow): number | null {
  if (!s.completedAt) return null;
  const start = toDate(s.startedAt);
  const end = toDate(s.completedAt);
  if (!start || !end) return null;
  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) return null;
  // Cap single session duration at 8 hours to prevent abandoned browser tabs from inflating stats
  const minutes = Math.round(Math.min(diffMs, 8 * 60 * 60 * 1000) / 60_000);
  return Math.max(1, minutes);
}

export function buildProgressAnalytics(input: ProgressAnalyticsInput): ProgressAnalyticsPayload {
  const { now, range, user, catalog, userData } = input;
  const cutoff = getTimeRangeCutoffDate(range, now);
  const rangeMeta =
    ANALYTICS_TIME_RANGES.find((r) => r.id === range) ?? ANALYTICS_TIME_RANGES[ANALYTICS_TIME_RANGES.length - 1];

  const platformTotals = {
    publishedChallenges: catalog.challenges.length,
    publishedLabs: catalog.labs.length,
    publishedCourses: catalog.courses.length,
    publishedLessons: catalog.lessons.length,
    publishedBooks: catalog.books.length,
    totalAchievements: catalog.achievements.length,
  };

  const challengeById = new Map(catalog.challenges.map((c) => [c.id, c]));
  const labById = new Map(catalog.labs.map((l) => [l.id, l]));
  const courseById = new Map(catalog.courses.map((c) => [c.id, c]));
  const lessonById = new Map(catalog.lessons.map((l) => [l.id, l]));
  const bookById = new Map(catalog.books.map((b) => [b.id, b]));
  const achievementById = new Map(catalog.achievements.map((a) => [a.id, a]));

  // Guest mode: strictly zero fabricated personal progress
  if (!user) {
    const emptyOverviewBars: OverviewBarMetric[] = [
      {
        id: 'xp',
        label: 'Verified XP',
        shortLabel: 'XP',
        value: 0,
        maxReference: 1000,
        normalizedHeight: 0,
        unit: 'XP',
        status: 'guest',
        explanation: 'Sign in to earn and track verified XP across lessons, labs, and challenges.',
        navTarget: 'academy',
      },
      {
        id: 'level',
        label: 'Operator Level',
        shortLabel: 'Level',
        value: 0,
        maxReference: 20,
        normalizedHeight: 0,
        unit: 'LVL',
        status: 'guest',
        explanation: 'Sign in to track your server-verified operator level.',
        navTarget: 'profile',
      },
      {
        id: 'ctf',
        label: 'Challenges Solved',
        shortLabel: 'CTF',
        value: 0,
        maxReference: Math.max(1, platformTotals.publishedChallenges),
        normalizedHeight: 0,
        unit: `of ${platformTotals.publishedChallenges}`,
        status: 'guest',
        explanation: `${platformTotals.publishedChallenges} published CTF challenges available once signed in.`,
        navTarget: 'ctf',
      },
      {
        id: 'labs',
        label: 'Verified Labs',
        shortLabel: 'Labs',
        value: 0,
        maxReference: Math.max(1, platformTotals.publishedLabs),
        normalizedHeight: 0,
        unit: `of ${platformTotals.publishedLabs}`,
        status: 'guest',
        explanation: `${platformTotals.publishedLabs} hands-on labs available for verified completion.`,
        navTarget: 'labs',
      },
      {
        id: 'learning',
        label: 'Learning Activities',
        shortLabel: 'Learning',
        value: 0,
        maxReference: Math.max(1, platformTotals.publishedLessons + platformTotals.publishedBooks),
        normalizedHeight: 0,
        unit: `of ${platformTotals.publishedLessons + platformTotals.publishedBooks}`,
        status: 'guest',
        explanation: `${platformTotals.publishedCourses} courses, ${platformTotals.publishedLessons} lessons, and ${platformTotals.publishedBooks} books available.`,
        navTarget: 'academy',
      },
      {
        id: 'achievements',
        label: 'Achievements',
        shortLabel: 'Badges',
        value: 0,
        maxReference: Math.max(1, platformTotals.totalAchievements),
        normalizedHeight: 0,
        unit: `of ${platformTotals.totalAchievements}`,
        status: 'guest',
        explanation: `${platformTotals.totalAchievements} verifiable milestone badges available.`,
        navTarget: 'profile',
      },
    ];

    const guestSkills: SkillRadarMetric[] = CYBERSECURITY_SKILL_DOMAINS.map((domain) => ({
      domain,
      shortLabel: SKILL_SHORT_LABELS[domain],
      measuredScorePct: 0,
      diagnosticScorePct: null,
      diagnosticLevel: null,
      evidenceCount: 0,
      availableCount: 0,
      evidenceBreakdown: {
        ctfSolves: 0,
        labsCompleted: 0,
        lessonsCompleted: 0,
        kaliToolsPracticed: 0,
        missionsCompleted: 0,
      },
      status: 'guest',
      calculationFormula: 'Sign in and complete verified labs, CTF challenges, or Academy lessons to measure this skill.',
      navTarget: SKILL_NAV_TARGETS[domain],
    }));

    const guestMilestones: LearningTimelineMilestone[] = catalog.courses.slice(0, 12).map((c) => {
      const totalCourseLessons = catalog.lessons.filter((l) => l.courseId === c.id).length;
      return {
        id: `course-${c.id}`,
        title: c.titleEn,
        kind: 'course',
        stageOrCategory: `Stage ${c.stage} · ${c.subjectArea}`,
        completed: false,
        progressPct: 0,
        completedLessons: 0,
        totalLessons: totalCourseLessons,
        updatedAt: null,
        navTarget: 'academy',
        status: 'guest',
      };
    });

    const difficultyOrder = ['Easy', 'Medium', 'Hard', 'Insane'];
    const guestCtfDiff: CtfDifficultyBucket[] = difficultyOrder.map((diff) => ({
      difficulty: diff,
      attempted: 0,
      solved: 0,
      available: catalog.challenges.filter((c) => c.difficulty.toLowerCase() === diff.toLowerCase()).length,
    }));

    const catMap = new Map<string, number>();
    for (const ch of catalog.challenges) {
      catMap.set(ch.category, (catMap.get(ch.category) ?? 0) + 1);
    }
    const guestCtfCats: CtfCategoryBucket[] = Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([category, available]) => ({
        category,
        attempted: 0,
        solved: 0,
        pointsAwarded: 0,
        available,
      }));

    const labCatMap = new Map<string, number>();
    for (const lb of catalog.labs) {
      labCatMap.set(lb.category, (labCatMap.get(lb.category) ?? 0) + 1);
    }
    const guestLabCats: LabCategoryMetric[] = Array.from(labCatMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([category, availableCount]) => ({
        category,
        startedCount: 0,
        verifiedCompletedCount: 0,
        availableCount,
        recordedMinutes: null,
      }));

    const achCatMap = new Map<string, number>();
    for (const a of catalog.achievements) {
      achCatMap.set(a.category, (achCatMap.get(a.category) ?? 0) + 1);
    }
    const guestAchMonuments: AchievementCategoryMonument[] = Array.from(achCatMap.entries()).map(
      ([category, totalCount]) => ({
        category,
        unlockedCount: 0,
        totalCount,
        xpBonusEarned: 0,
        completionPct: 0,
      }),
    );

    const guestCells = buildEmptyActivityGrid(range, now);

    return {
      authenticated: false,
      range,
      rangeLabel: rangeMeta.label,
      generatedAt: now.toISOString(),
      userSummary: null,
      platformTotals,
      overview: {
        status: 'guest',
        bars: emptyOverviewBars,
        headlineNote:
          'Sign in to populate your personal 3D analytics from verified platform records. Platform catalog capacities are shown for reference only.',
      },
      skills: {
        status: 'guest',
        methodologyNote:
          'Skill radar combines verified CTF solves, completed labs, Academy lessons, and Kali missions separately from optional diagnostic skill assessments.',
        domains: guestSkills,
        hasDiagnostics: false,
      },
      learning: {
        status: 'guest',
        pathsStarted: 0,
        pathsCompleted: 0,
        totalPublishedPaths: platformTotals.publishedCourses,
        lessonsCompleted: 0,
        totalPublishedLessons: platformTotals.publishedLessons,
        booksCompleted: 0,
        booksInProgress: 0,
        totalPublishedBooks: platformTotals.publishedBooks,
        academyCompletionPct: 0,
        milestones: guestMilestones,
      },
      ctf: {
        status: 'guest',
        totalSubmissions: 0,
        attemptedChallenges: 0,
        solvedChallenges: 0,
        totalPublishedChallenges: platformTotals.publishedChallenges,
        successRatePct: null,
        pointsAwardedInRange: 0,
        difficultyDistribution: guestCtfDiff,
        categoryPerformance: guestCtfCats,
        competitions: [],
        privacyNote: 'Only your own verified submissions and non-private competition records appear after sign-in.',
      },
      activity: {
        status: 'guest',
        currentStreak: 0,
        longestStreak: 0,
        activePeriodsCount: 0,
        totalActionsInRange: 0,
        labSessionsInRange: 0,
        bucketUnit: range === 'daily' ? 'hour' : 'day',
        cells: guestCells,
        trackingNote:
          'Only verified actions (flag submissions, lab runs, completed lessons, books, missions, and achievements) count toward activity.',
      },
      labs: {
        status: 'guest',
        startedUniqueLabs: 0,
        startedSessionsCount: 0,
        verifiedCompletedLabs: 0,
        verifiedCompletedSessions: 0,
        totalPublishedLabs: platformTotals.publishedLabs,
        recordedDurationMinutes: null,
        durationTrackingStatus: 'guest',
        categories: guestLabCats,
        difficultyDistribution: ['Beginner', 'Intermediate', 'Advanced'].map((difficulty) => ({
          difficulty,
          startedCount: 0,
          verifiedCompletedCount: 0,
          availableCount: catalog.labs.filter((l) => l.difficulty.toLowerCase() === difficulty.toLowerCase()).length,
        })),
        recentHistory: [],
        integrityNote:
          'Started lab sessions and server-verified completions are tracked separately so incomplete runs are never inflated.',
      },
      xp: {
        status: 'guest',
        startingXp: 0,
        endingXp: 0,
        deltaXpInRange: 0,
        isBaselineAnchored: false,
        points: [],
        calculationNote: 'Sign in to view your verified cumulative XP curve across time filters.',
      },
      achievements: {
        status: 'guest',
        unlockedCount: 0,
        totalCount: platformTotals.totalAchievements,
        unlockedInRangeCount: 0,
        certificatesCount: 0,
        totalXpBonusEarned: 0,
        byCategory: guestAchMonuments,
        items: catalog.achievements.map((a) => ({
          id: a.id,
          code: a.code,
          title: a.title,
          description: a.description,
          category: a.category,
          xpBonus: a.xpBonus,
          unlocked: false,
          earnedAt: null,
        })),
      },
    };
  }

  // =========================================================================
  // Authenticated User Real Data Aggregation (100% filtered by range)
  // =========================================================================
  const levelInfo = calculateLevelFromXp(user.xp);

  // Filter user events by time range
  const rangeSubmissions = userData.ctfSubmissions.filter((s) => isWithinRange(s.createdAt, cutoff));
  const rangeLabSessions = userData.labSessions.filter((s) =>
    isWithinRange(s.completedAt ?? s.startedAt, cutoff),
  );
  const rangeLessons = userData.lessonProgress.filter(
    (lp) => lp.completed && isWithinRange(lp.updatedAt, cutoff),
  );
  const rangeBooks = userData.bookProgress.filter(
    (bp) => bp.progressPct > 0 && isWithinRange(bp.updatedAt, cutoff),
  );
  const rangeKaliTools = userData.kaliTools.filter((kt) => isWithinRange(kt.lastPracticedAt, cutoff));
  const rangeKaliMissions = userData.kaliMissions.filter(
    (km) => km.status === 'completed' && isWithinRange(km.completedAt ?? km.updatedAt, cutoff),
  );
  const rangeUserAchievements = userData.userAchievements.filter((ua) =>
    isWithinRange(ua.earnedAt, cutoff),
  );
  const activeCertificates = userData.certificates.filter((c) => !c.isRevoked);

  // Deduplicated unique solves/completions inside range
  const solvedChallengeIdsInRange = new Set<number>();
  const attemptedChallengeIdsInRange = new Set<number>();
  let ctfPointsInRange = 0;

  // Deduplicate points per challenge if multiple correct rows ever existed
  const awardedPointsByChallenge = new Map<number, number>();
  for (const sub of rangeSubmissions) {
    attemptedChallengeIdsInRange.add(sub.challengeId);
    if (sub.isCorrect) {
      solvedChallengeIdsInRange.add(sub.challengeId);
      const prev = awardedPointsByChallenge.get(sub.challengeId) ?? 0;
      awardedPointsByChallenge.set(sub.challengeId, Math.max(prev, sub.pointsAwarded));
    }
  }
  for (const pts of awardedPointsByChallenge.values()) {
    ctfPointsInRange += pts;
  }

  const startedLabIdsInRange = new Set<number>();
  const verifiedLabIdsInRange = new Set<number>();
  let verifiedLabSessionsCount = 0;
  let totalRecordedLabMinutes = 0;
  let recordedDurationSessionsCount = 0;

  for (const sess of rangeLabSessions) {
    startedLabIdsInRange.add(sess.labId);
    if (isVerifiedCompletedLabSession(sess)) {
      verifiedLabIdsInRange.add(sess.labId);
      verifiedLabSessionsCount += 1;
      const mins = computeSessionDurationMinutes(sess);
      if (mins !== null) {
        totalRecordedLabMinutes += mins;
        recordedDurationSessionsCount += 1;
      }
    }
  }

  const completedLessonIdsInRange = new Set(rangeLessons.map((l) => l.lessonId));
  const completedBooksInRange = rangeBooks.filter((b) => b.progressPct >= 100);
  const inProgressBooksInRange = rangeBooks.filter((b) => b.progressPct > 0 && b.progressPct < 100);

  // XP events inside range for cumulative XP curve and range delta
  interface XpEvent {
    at: Date;
    xp: number;
    source: string;
  }
  const xpEventsInRange: XpEvent[] = [];

  // CTF first-solve XP in range
  const firstSolveDateByChallenge = new Map<number, { at: Date; xp: number }>();
  for (const sub of rangeSubmissions) {
    if (!sub.isCorrect) continue;
    const at = toDate(sub.createdAt);
    if (!at) continue;
    const existing = firstSolveDateByChallenge.get(sub.challengeId);
    if (!existing || at.getTime() < existing.at.getTime()) {
      firstSolveDateByChallenge.set(sub.challengeId, {
        at,
        xp: Math.max(0, sub.pointsAwarded),
      });
    }
  }
  for (const ev of firstSolveDateByChallenge.values()) {
    if (ev.xp > 0) xpEventsInRange.push({ at: ev.at, xp: ev.xp, source: 'CTF Solve' });
  }

  // Verified lab XP in range (deduplicated per lab)
  const firstLabAwardByLab = new Map<number, { at: Date; xp: number }>();
  for (const sess of rangeLabSessions) {
    if (!isVerifiedCompletedLabSession(sess) || !sess.xpAwarded) continue;
    const at = toDate(sess.completedAt ?? sess.startedAt);
    if (!at) continue;
    const lab = labById.get(sess.labId);
    const reward = lab?.xpReward ?? 150;
    const existing = firstLabAwardByLab.get(sess.labId);
    if (!existing || at.getTime() < existing.at.getTime()) {
      firstLabAwardByLab.set(sess.labId, { at, xp: reward });
    }
  }
  for (const ev of firstLabAwardByLab.values()) {
    xpEventsInRange.push({ at: ev.at, xp: ev.xp, source: 'Verified Lab' });
  }

  // Completed lessons in range (Academy standard +50 XP per verified lesson)
  for (const lp of rangeLessons) {
    const at = toDate(lp.updatedAt);
    if (!at) continue;
    xpEventsInRange.push({ at, xp: 50, source: 'Academy Lesson' });
  }

  // Completed Kali missions in range
  for (const km of rangeKaliMissions) {
    if (!km.xpAwarded) continue;
    const at = toDate(km.completedAt ?? km.updatedAt);
    if (!at) continue;
    xpEventsInRange.push({ at, xp: Math.max(0, km.xpReward), source: 'Kali Mission' });
  }

  // Kali tools practiced XP in range
  for (const kt of rangeKaliTools) {
    if (kt.xpAwardedTotal <= 0) continue;
    const at = toDate(kt.lastPracticedAt);
    if (!at) continue;
    xpEventsInRange.push({ at, xp: kt.xpAwardedTotal, source: 'Kali Tool Practice' });
  }

  // Achievement bonus XP in range
  for (const ua of rangeUserAchievements) {
    const at = toDate(ua.earnedAt);
    const ach = achievementById.get(ua.achievementId);
    if (!at || !ach || ach.xpBonus <= 0) continue;
    xpEventsInRange.push({ at, xp: ach.xpBonus, source: 'Achievement Bonus' });
  }

  xpEventsInRange.sort((a, b) => a.at.getTime() - b.at.getTime());

  const totalEventXpInRange = xpEventsInRange.reduce((acc, e) => acc + e.xp, 0);
  const displayedRangeXp = range === 'all' ? user.xp : Math.min(user.xp, totalEventXpInRange);

  // =========================================================================
  // 1. OVERALL PROGRESS — 3D BAR GRAPH
  // =========================================================================
  const learningActivitiesCount =
    completedLessonIdsInRange.size + completedBooksInRange.length + rangeKaliMissions.length;
  const totalLearningCapacity = Math.max(
    1,
    platformTotals.publishedLessons + platformTotals.publishedBooks,
  );
  const xpIntoLevel = Math.max(0, user.xp - levelInfo.currentLevelXp);
  const xpLevelSpan = Math.max(1, levelInfo.nextLevelXp - levelInfo.currentLevelXp);
  const xpRemainingToNext = Math.max(0, levelInfo.nextLevelXp - user.xp);
  const xpTargetReference =
    range === 'all'
      ? Math.max(1000, user.xp + xpRemainingToNext)
      : Math.max(500, displayedRangeXp * 1.25);

  const overviewBars: OverviewBarMetric[] = [
    {
      id: 'xp',
      label: range === 'all' ? 'Total Verified XP' : `XP Earned (${rangeMeta.label})`,
      shortLabel: 'XP',
      value: displayedRangeXp,
      maxReference: Math.round(xpTargetReference),
      normalizedHeight: Math.min(1, displayedRangeXp / Math.max(1, xpTargetReference)),
      unit: 'XP',
      status: displayedRangeXp > 0 ? 'measured' : 'empty',
      explanation:
        range === 'all'
          ? `Server-verified lifetime XP (${user.xp.toLocaleString()} XP) across all KALI3977 activities.`
          : `${displayedRangeXp.toLocaleString()} XP reconstructed from verified events in the ${rangeMeta.label.toLowerCase()} window (lifetime total: ${user.xp.toLocaleString()} XP).`,
      navTarget: 'profile',
    },
    {
      id: 'level',
      label: 'Operator Level',
      shortLabel: 'Level',
      value: levelInfo.level,
      maxReference: Math.max(10, Math.ceil(levelInfo.level / 5) * 5 + 5),
      normalizedHeight: Math.min(
        1,
        levelInfo.level / Math.max(10, Math.ceil(levelInfo.level / 5) * 5 + 5),
      ),
      unit: `LVL (${levelInfo.progressPct}%)`,
      status: user.xp > 0 ? 'measured' : 'empty',
      explanation: `Level ${levelInfo.level} with ${xpIntoLevel}/${xpLevelSpan} XP toward Level ${levelInfo.level + 1}.`,
      navTarget: 'profile',
    },
    {
      id: 'ctf',
      label: 'Challenges Solved',
      shortLabel: 'CTF',
      value: solvedChallengeIdsInRange.size,
      maxReference: Math.max(1, platformTotals.publishedChallenges),
      normalizedHeight: Math.min(
        1,
        solvedChallengeIdsInRange.size / Math.max(1, platformTotals.publishedChallenges),
      ),
      unit: `of ${platformTotals.publishedChallenges}`,
      status: solvedChallengeIdsInRange.size > 0 ? 'measured' : 'empty',
      explanation: `${solvedChallengeIdsInRange.size} unique CTF challenges solved out of ${platformTotals.publishedChallenges} published (${attemptedChallengeIdsInRange.size} attempted in range).`,
      navTarget: 'ctf',
    },
    {
      id: 'labs',
      label: 'Verified Labs',
      shortLabel: 'Labs',
      value: verifiedLabIdsInRange.size,
      maxReference: Math.max(1, platformTotals.publishedLabs),
      normalizedHeight: Math.min(
        1,
        verifiedLabIdsInRange.size / Math.max(1, platformTotals.publishedLabs),
      ),
      unit: `of ${platformTotals.publishedLabs}`,
      status: verifiedLabIdsInRange.size > 0 ? 'measured' : 'empty',
      explanation: `${verifiedLabIdsInRange.size} unique labs with server-verified completion (${startedLabIdsInRange.size} unique labs started in range).`,
      navTarget: 'labs',
    },
    {
      id: 'learning',
      label: 'Learning Activities',
      shortLabel: 'Learning',
      value: learningActivitiesCount,
      maxReference: totalLearningCapacity,
      normalizedHeight: Math.min(1, learningActivitiesCount / totalLearningCapacity),
      unit: 'items',
      status: learningActivitiesCount > 0 ? 'measured' : 'empty',
      explanation: `${completedLessonIdsInRange.size} lessons, ${completedBooksInRange.length} completed books, and ${rangeKaliMissions.length} Kali missions completed in range.`,
      navTarget: 'academy',
    },
    {
      id: 'achievements',
      label: 'Achievements Unlocked',
      shortLabel: 'Badges',
      value: range === 'all' ? userData.userAchievements.length : rangeUserAchievements.length,
      maxReference: Math.max(1, platformTotals.totalAchievements),
      normalizedHeight: Math.min(
        1,
        (range === 'all' ? userData.userAchievements.length : rangeUserAchievements.length) /
          Math.max(1, platformTotals.totalAchievements),
      ),
      unit: `of ${platformTotals.totalAchievements}`,
      status:
        (range === 'all' ? userData.userAchievements.length : rangeUserAchievements.length) > 0
          ? 'measured'
          : 'empty',
      explanation: `${rangeUserAchievements.length} badges unlocked in ${rangeMeta.label.toLowerCase()} (${userData.userAchievements.length} of ${platformTotals.totalAchievements} lifetime).`,
      navTarget: 'profile',
    },
  ];

  const hasAnyOverviewActivity =
    user.xp > 0 ||
    solvedChallengeIdsInRange.size > 0 ||
    verifiedLabIdsInRange.size > 0 ||
    learningActivitiesCount > 0 ||
    rangeUserAchievements.length > 0;

  // =========================================================================
  // 2. CYBERSECURITY SKILLS — 3D RADAR VISUALIZATION
  // =========================================================================
  const domainBuckets = new Map<
    CybersecuritySkillDomain,
    {
      available: number;
      ctfSolves: number;
      labsCompleted: number;
      lessonsCompleted: number;
      kaliToolsPracticed: number;
      missionsCompleted: number;
      diagnosticScorePct: number | null;
      diagnosticLevel: string | null;
    }
  >();

  for (const d of CYBERSECURITY_SKILL_DOMAINS) {
    domainBuckets.set(d, {
      available: 0,
      ctfSolves: 0,
      labsCompleted: 0,
      lessonsCompleted: 0,
      kaliToolsPracticed: 0,
      missionsCompleted: 0,
      diagnosticScorePct: null,
      diagnosticLevel: null,
    });
  }

  // Count available published items per domain so scores reflect real completion depth
  for (const ch of catalog.challenges) {
    const dom = mapTopicToSkillDomain(`${ch.category} ${ch.title}`);
    domainBuckets.get(dom)!.available += 1;
  }
  for (const lb of catalog.labs) {
    const dom = mapTopicToSkillDomain(`${lb.category} ${lb.title}`);
    domainBuckets.get(dom)!.available += 1;
  }
  for (const ls of catalog.lessons) {
    const course = courseById.get(ls.courseId);
    const dom = mapTopicToSkillDomain(
      `${course?.subjectArea ?? ''} ${course?.titleEn ?? ''} ${ls.titleEn}`,
    );
    domainBuckets.get(dom)!.available += 1;
  }

  // Populate verified user completions inside selected range
  for (const chId of solvedChallengeIdsInRange) {
    const ch = challengeById.get(chId);
    if (!ch) continue;
    const dom = mapTopicToSkillDomain(`${ch.category} ${ch.title}`);
    domainBuckets.get(dom)!.ctfSolves += 1;
  }
  for (const labId of verifiedLabIdsInRange) {
    const lb = labById.get(labId);
    if (!lb) continue;
    const dom = mapTopicToSkillDomain(`${lb.category} ${lb.title}`);
    domainBuckets.get(dom)!.labsCompleted += 1;
  }
  for (const lessonId of completedLessonIdsInRange) {
    const ls = lessonById.get(lessonId);
    if (!ls) continue;
    const course = courseById.get(ls.courseId);
    const dom = mapTopicToSkillDomain(
      `${course?.subjectArea ?? ''} ${course?.titleEn ?? ''} ${ls.titleEn}`,
    );
    domainBuckets.get(dom)!.lessonsCompleted += 1;
  }
  for (const kt of rangeKaliTools) {
    if (kt.masteryScore <= 0 && kt.xpAwardedTotal <= 0) continue;
    const dom = mapTopicToSkillDomain(`${kt.categorySlug} ${kt.toolName} linux kali`);
    domainBuckets.get(dom)!.kaliToolsPracticed += 1;
  }
  for (const km of rangeKaliMissions) {
    const dom = mapTopicToSkillDomain(`${km.categorySlug} ${km.title} linux kali`);
    domainBuckets.get(dom)!.missionsCompleted += 1;
  }

  // Separate diagnostic assessments (distinct from measured activity!)
  let hasDiagnostics = false;
  for (const sa of userData.skillAssessments) {
    if (!isWithinRange(sa.completedAt, cutoff)) continue;
    const dom = mapTopicToSkillDomain(sa.subjectArea);
    const bucket = domainBuckets.get(dom)!;
    if (bucket.diagnosticScorePct === null || sa.scorePct > bucket.diagnosticScorePct) {
      bucket.diagnosticScorePct = Math.max(0, Math.min(100, Math.round(sa.scorePct)));
      bucket.diagnosticLevel = sa.verifiedLevel;
      hasDiagnostics = true;
    }
  }

  const skillDomains: SkillRadarMetric[] = CYBERSECURITY_SKILL_DOMAINS.map((domain) => {
    const b = domainBuckets.get(domain)!;
    const evidenceCount =
      b.ctfSolves + b.labsCompleted + b.lessonsCompleted + b.kaliToolsPracticed + b.missionsCompleted;
    // Weighted verified evidence points (labs & CTFs carry higher practical weight than single lessons)
    const weightedPoints =
      b.ctfSolves * 20 +
      b.labsCompleted * 25 +
      b.missionsCompleted * 20 +
      b.lessonsCompleted * 10 +
      b.kaliToolsPracticed * 12;
    const denominator = Math.max(100, b.available * 15);
    const measuredScorePct =
      evidenceCount === 0 ? 0 : Math.min(100, Math.round((weightedPoints / denominator) * 100));

    const status: MetricDataStatus = evidenceCount > 0 ? 'measured' : 'empty';
    const parts: string[] = [];
    if (b.ctfSolves > 0) parts.push(`${b.ctfSolves} CTF solve${b.ctfSolves === 1 ? '' : 's'}`);
    if (b.labsCompleted > 0)
      parts.push(`${b.labsCompleted} verified lab${b.labsCompleted === 1 ? '' : 's'}`);
    if (b.lessonsCompleted > 0)
      parts.push(`${b.lessonsCompleted} lesson${b.lessonsCompleted === 1 ? '' : 's'}`);
    if (b.missionsCompleted > 0)
      parts.push(`${b.missionsCompleted} Kali mission${b.missionsCompleted === 1 ? '' : 's'}`);
    if (b.kaliToolsPracticed > 0)
      parts.push(`${b.kaliToolsPracticed} Kali tool${b.kaliToolsPracticed === 1 ? '' : 's'}`);

    const calculationFormula =
      evidenceCount > 0
        ? `Measured ${measuredScorePct}% from ${parts.join(', ')} (${weightedPoints} verified competency pts / ${denominator} target).${
            b.diagnosticScorePct !== null
              ? ` Diagnostic placement assessment (separate): ${b.diagnosticScorePct}% (${b.diagnosticLevel}).`
              : ''
          }`
        : b.diagnosticScorePct !== null
          ? `No verified practical completions in range yet (measured 0%). Separate diagnostic placement score: ${b.diagnosticScorePct}% (${b.diagnosticLevel}).`
          : `No verified ${domain} activity recorded in the ${rangeMeta.label.toLowerCase()} window.`;

    return {
      domain,
      shortLabel: SKILL_SHORT_LABELS[domain],
      measuredScorePct,
      diagnosticScorePct: b.diagnosticScorePct,
      diagnosticLevel: b.diagnosticLevel,
      evidenceCount,
      availableCount: b.available,
      evidenceBreakdown: {
        ctfSolves: b.ctfSolves,
        labsCompleted: b.labsCompleted,
        lessonsCompleted: b.lessonsCompleted,
        kaliToolsPracticed: b.kaliToolsPracticed,
        missionsCompleted: b.missionsCompleted,
      },
      status,
      calculationFormula,
      navTarget: SKILL_NAV_TARGETS[domain],
    };
  });

  const anySkillMeasured = skillDomains.some((s) => s.evidenceCount > 0);

  // =========================================================================
  // 3. LEARNING PROGRESS — 3D TIMELINE
  // =========================================================================
  const lessonsByCourse = new Map<number, RawLessonCatalogRow[]>();
  for (const ls of catalog.lessons) {
    const arr = lessonsByCourse.get(ls.courseId) ?? [];
    arr.push(ls);
    lessonsByCourse.set(ls.courseId, arr);
  }
  const lessonProgressById = new Map<number, RawUserLessonProgressRow>();
  for (const lp of rangeLessons) {
    lessonProgressById.set(lp.lessonId, lp);
  }

  let pathsStarted = 0;
  let pathsCompleted = 0;
  const courseMilestones: LearningTimelineMilestone[] = catalog.courses.map((course) => {
    const courseLessons = lessonsByCourse.get(course.id) ?? [];
    let done = 0;
    let latestUpdate: Date | null = null;
    for (const ls of courseLessons) {
      const prog = lessonProgressById.get(ls.id);
      if (prog && prog.completed) {
        done += 1;
        const d = toDate(prog.updatedAt);
        if (d && (!latestUpdate || d.getTime() > latestUpdate.getTime())) {
          latestUpdate = d;
        }
      }
    }
    const total = courseLessons.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const completed = total > 0 && done >= total;
    if (done > 0) pathsStarted += 1;
    if (completed) pathsCompleted += 1;
    return {
      id: `course-${course.id}`,
      title: course.titleEn,
      kind: 'course',
      stageOrCategory: `Stage ${course.stage} · ${course.subjectArea}`,
      completed,
      progressPct: pct,
      completedLessons: done,
      totalLessons: total,
      updatedAt: latestUpdate ? latestUpdate.toISOString() : null,
      navTarget: 'academy',
      status: done > 0 ? 'measured' : 'empty',
    };
  });

  const bookMilestones: LearningTimelineMilestone[] = rangeBooks.slice(0, 6).map((bp) => {
    const book = bookById.get(bp.bookId);
    const updated = toDate(bp.updatedAt);
    return {
      id: `book-${bp.bookId}`,
      title: book?.title ?? `Book #${bp.bookId}`,
      kind: 'book',
      stageOrCategory: `Book · ${book?.category ?? 'Reference'}`,
      completed: bp.progressPct >= 100,
      progressPct: Math.max(0, Math.min(100, bp.progressPct)),
      completedLessons: bp.progressPct >= 100 ? 1 : 0,
      totalLessons: 1,
      updatedAt: updated ? updated.toISOString() : null,
      navTarget: 'books',
      status: 'measured',
    };
  });

  const timelineMilestones = [...courseMilestones.slice(0, 12), ...bookMilestones];
  const academyCompletionPct =
    platformTotals.publishedLessons > 0
      ? Math.round((completedLessonIdsInRange.size / platformTotals.publishedLessons) * 100)
      : 0;

  // =========================================================================
  // 4. CTF & COMPETITION PERFORMANCE — 3D PERFORMANCE GRAPH
  // =========================================================================
  const totalSubmissions = rangeSubmissions.length;
  const correctSubmissions = rangeSubmissions.filter((s) => s.isCorrect).length;
  const successRatePct =
    totalSubmissions > 0 ? Math.round((correctSubmissions / totalSubmissions) * 100) : null;

  const difficultyOrder = ['Easy', 'Medium', 'Hard', 'Insane'];
  const diffStats = new Map<string, { attempted: Set<number>; solved: Set<number>; available: number }>();
  for (const d of difficultyOrder) {
    diffStats.set(d, { attempted: new Set(), solved: new Set(), available: 0 });
  }
  for (const ch of catalog.challenges) {
    const key =
      difficultyOrder.find((d) => d.toLowerCase() === ch.difficulty.toLowerCase()) ?? ch.difficulty;
    if (!diffStats.has(key)) {
      diffStats.set(key, { attempted: new Set(), solved: new Set(), available: 0 });
    }
    diffStats.get(key)!.available += 1;
  }
  for (const sub of rangeSubmissions) {
    const ch = challengeById.get(sub.challengeId);
    if (!ch) continue;
    const key =
      difficultyOrder.find((d) => d.toLowerCase() === ch.difficulty.toLowerCase()) ?? ch.difficulty;
    const bucket = diffStats.get(key);
    if (!bucket) continue;
    bucket.attempted.add(ch.id);
    if (sub.isCorrect) bucket.solved.add(ch.id);
  }
  const difficultyDistribution: CtfDifficultyBucket[] = Array.from(diffStats.entries()).map(
    ([difficulty, s]) => ({
      difficulty,
      attempted: s.attempted.size,
      solved: s.solved.size,
      available: s.available,
    }),
  );

  const catStats = new Map<
    string,
    { attempted: Set<number>; solved: Set<number>; pointsByChallenge: Map<number, number>; available: number }
  >();
  for (const ch of catalog.challenges) {
    if (!catStats.has(ch.category)) {
      catStats.set(ch.category, {
        attempted: new Set(),
        solved: new Set(),
        pointsByChallenge: new Map(),
        available: 0,
      });
    }
    catStats.get(ch.category)!.available += 1;
  }
  for (const sub of rangeSubmissions) {
    const ch = challengeById.get(sub.challengeId);
    if (!ch) continue;
    if (!catStats.has(ch.category)) {
      catStats.set(ch.category, {
        attempted: new Set(),
        solved: new Set(),
        pointsByChallenge: new Map(),
        available: 0,
      });
    }
    const st = catStats.get(ch.category)!;
    st.attempted.add(ch.id);
    if (sub.isCorrect) {
      st.solved.add(ch.id);
      const prev = st.pointsByChallenge.get(ch.id) ?? 0;
      st.pointsByChallenge.set(ch.id, Math.max(prev, sub.pointsAwarded));
    }
  }
  const categoryPerformance: CtfCategoryBucket[] = Array.from(catStats.entries())
    .map(([category, st]) => ({
      category,
      attempted: st.attempted.size,
      solved: st.solved.size,
      pointsAwarded: Array.from(st.pointsByChallenge.values()).reduce((a, b) => a + b, 0),
      available: st.available,
    }))
    .sort((a, b) => b.solved - a.solved || b.available - a.available)
    .slice(0, 8);

  // Personal competition participation (filtered to range, zero exposure of other players or private flags)
  const personalCompetitions: PersonalCompetitionRecord[] = userData.competitions
    .filter((comp) => isWithinRange(comp.joinedAt, cutoff))
    .map((comp) => {
      const compSolves = new Set<number>();
      let compPoints = 0;
      for (const sub of rangeSubmissions) {
        if (sub.competitionId === comp.competitionId && sub.isCorrect && !compSolves.has(sub.challengeId)) {
          compSolves.add(sub.challengeId);
          compPoints += sub.pointsAwarded;
        }
      }
      return {
        competitionId: comp.competitionId,
        name: comp.name,
        status: comp.status,
        difficulty: comp.difficulty,
        joinedAt: toDate(comp.joinedAt)?.toISOString() ?? now.toISOString(),
        userSolvedCount: compSolves.size,
        userPointsAwarded: compPoints,
      };
    });

  // =========================================================================
  // 5. ACTIVITY & CONSISTENCY — 3D ACTIVITY HEATMAP
  // =========================================================================
  const activityCells = buildPopulatedActivityGrid({
    range,
    now,
    submissions: rangeSubmissions,
    labSessions: rangeLabSessions,
    lessons: rangeLessons,
    books: rangeBooks,
    missions: rangeKaliMissions,
    achievements: rangeUserAchievements,
  });

  // Compute all-time active days for accurate longest streak calculation
  const allActiveDayKeys: string[] = [];
  for (const s of userData.ctfSubmissions) {
    const d = toDate(s.createdAt);
    if (d) allActiveDayKeys.push(toUtcDayKey(d));
  }
  for (const s of userData.labSessions) {
    const d = toDate(s.completedAt ?? s.startedAt);
    if (d) allActiveDayKeys.push(toUtcDayKey(d));
  }
  for (const l of userData.lessonProgress) {
    if (!l.completed) continue;
    const d = toDate(l.updatedAt);
    if (d) allActiveDayKeys.push(toUtcDayKey(d));
  }
  for (const b of userData.bookProgress) {
    if (b.progressPct <= 0) continue;
    const d = toDate(b.updatedAt);
    if (d) allActiveDayKeys.push(toUtcDayKey(d));
  }
  for (const m of userData.kaliMissions) {
    if (m.status !== 'completed') continue;
    const d = toDate(m.completedAt ?? m.updatedAt);
    if (d) allActiveDayKeys.push(toUtcDayKey(d));
  }
  const streaks = computeStreaksFromDayKeys(allActiveDayKeys, user.dailyStreak);

  const totalActionsInRange = activityCells.reduce((acc, c) => acc + c.count, 0);
  const activePeriodsCount = activityCells.filter((c) => c.count > 0).length;

  // =========================================================================
  // 6. LAB & PRACTICAL EXPERIENCE — 3D CATEGORY DISTRIBUTION
  // =========================================================================
  const labCatMap = new Map<
    string,
    { started: Set<number>; completed: Set<number>; available: number; minutes: number; hasMinutes: boolean }
  >();
  for (const lb of catalog.labs) {
    if (!labCatMap.has(lb.category)) {
      labCatMap.set(lb.category, {
        started: new Set(),
        completed: new Set(),
        available: 0,
        minutes: 0,
        hasMinutes: false,
      });
    }
    labCatMap.get(lb.category)!.available += 1;
  }

  const labDiffMap = new Map<string, { started: Set<number>; completed: Set<number>; available: number }>();
  for (const lb of catalog.labs) {
    if (!labDiffMap.has(lb.difficulty)) {
      labDiffMap.set(lb.difficulty, { started: new Set(), completed: new Set(), available: 0 });
    }
    labDiffMap.get(lb.difficulty)!.available += 1;
  }

  for (const sess of rangeLabSessions) {
    const lb = labById.get(sess.labId);
    if (!lb) continue;
    const cat = labCatMap.get(lb.category);
    if (cat) {
      cat.started.add(lb.id);
      if (isVerifiedCompletedLabSession(sess)) {
        cat.completed.add(lb.id);
        const mins = computeSessionDurationMinutes(sess);
        if (mins !== null) {
          cat.minutes += mins;
          cat.hasMinutes = true;
        }
      }
    }
    const diff = labDiffMap.get(lb.difficulty);
    if (diff) {
      diff.started.add(lb.id);
      if (isVerifiedCompletedLabSession(sess)) {
        diff.completed.add(lb.id);
      }
    }
  }

  const labCategories: LabCategoryMetric[] = Array.from(labCatMap.entries())
    .map(([category, v]) => ({
      category,
      startedCount: v.started.size,
      verifiedCompletedCount: v.completed.size,
      availableCount: v.available,
      recordedMinutes: v.hasMinutes ? v.minutes : null,
    }))
    .sort((a, b) => b.verifiedCompletedCount - a.verifiedCompletedCount || b.availableCount - a.availableCount);

  const labDifficultyDistribution: LabDifficultyMetric[] = Array.from(labDiffMap.entries()).map(
    ([difficulty, v]) => ({
      difficulty,
      startedCount: v.started.size,
      verifiedCompletedCount: v.completed.size,
      availableCount: v.available,
    }),
  );

  const recentLabHistory: LabHistoryEntry[] = [...rangeLabSessions]
    .sort((a, b) => {
      const da = toDate(a.completedAt ?? a.startedAt)?.getTime() ?? 0;
      const db = toDate(b.completedAt ?? b.startedAt)?.getTime() ?? 0;
      return db - da;
    })
    .slice(0, 8)
    .map((s) => {
      const lb = labById.get(s.labId);
      return {
        sessionId: s.id,
        labTitle: lb?.title ?? `Lab #${s.labId}`,
        category: lb?.category ?? 'Cyber Lab',
        difficulty: lb?.difficulty ?? 'Intermediate',
        status: s.status,
        verified: isVerifiedCompletedLabSession(s),
        startedAt: toDate(s.startedAt)?.toISOString() ?? now.toISOString(),
        completedAt: toDate(s.completedAt)?.toISOString() ?? null,
        recordedMinutes: computeSessionDurationMinutes(s),
      };
    });

  // =========================================================================
  // 7. XP PROGRESSION — 3D GROWTH CURVE
  // =========================================================================
  const xpCurve = buildXpGrowthCurve({
    range,
    now,
    userTotalXp: user.xp,
    eventsInRange: xpEventsInRange,
  });

  // =========================================================================
  // 8. ACHIEVEMENTS — 3D MILESTONE VISUALIZATION
  // =========================================================================
  const earnedByAchId = new Map<number, string>();
  for (const ua of userData.userAchievements) {
    const d = toDate(ua.earnedAt);
    earnedByAchId.set(ua.achievementId, d ? d.toISOString() : now.toISOString());
  }

  const achCategoryMap = new Map<
    string,
    { unlockedCount: number; totalCount: number; xpBonusEarned: number }
  >();
  let totalXpBonusEarned = 0;

  const achievementItems: AchievementMilestoneItem[] = catalog.achievements.map((a) => {
    const earnedAt = earnedByAchId.get(a.id) ?? null;
    const unlocked = earnedAt !== null;
    if (!achCategoryMap.has(a.category)) {
      achCategoryMap.set(a.category, { unlockedCount: 0, totalCount: 0, xpBonusEarned: 0 });
    }
    const bucket = achCategoryMap.get(a.category)!;
    bucket.totalCount += 1;
    if (unlocked) {
      bucket.unlockedCount += 1;
      bucket.xpBonusEarned += a.xpBonus;
      totalXpBonusEarned += a.xpBonus;
    }
    return {
      id: a.id,
      code: a.code,
      title: a.title,
      description: a.description,
      category: a.category,
      xpBonus: a.xpBonus,
      unlocked,
      earnedAt,
    };
  });

  const achievementsByCategory: AchievementCategoryMonument[] = Array.from(
    achCategoryMap.entries(),
  ).map(([category, v]) => ({
    category,
    unlockedCount: v.unlockedCount,
    totalCount: v.totalCount,
    xpBonusEarned: v.xpBonusEarned,
    completionPct: v.totalCount > 0 ? Math.round((v.unlockedCount / v.totalCount) * 100) : 0,
  }));

  return {
    authenticated: true,
    range,
    rangeLabel: rangeMeta.label,
    generatedAt: now.toISOString(),
    userSummary: {
      displayName: user.displayName,
      username: user.username,
      xp: user.xp,
      level: levelInfo.level,
      levelProgressPct: levelInfo.progressPct,
      xpIntoLevel,
      xpNeededForNext: xpLevelSpan,
      ctfPoints: user.ctfPoints,
      dailyStreak: streaks.currentStreak,
      learningExperience: user.learningExperience,
    },
    platformTotals,
    overview: {
      status: hasAnyOverviewActivity ? 'measured' : 'empty',
      bars: overviewBars,
      headlineNote: hasAnyOverviewActivity
        ? `Showing server-verified metrics for ${user.displayName} (${rangeMeta.description.toLowerCase()}).`
        : `No verified progress recorded in the ${rangeMeta.label.toLowerCase()} window yet. Complete a lesson, lab, or challenge to populate your 3D chart.`,
    },
    skills: {
      status: anySkillMeasured ? 'measured' : 'empty',
      methodologyNote:
        'Measured skill bars compute strictly from verified CTF solves (20 pts), verified labs (25 pts), Kali missions (20 pts), Kali tools (12 pts), and completed lessons (10 pts). Optional diagnostic assessment scores are rendered as distinct elevated markers.',
      domains: skillDomains,
      hasDiagnostics,
    },
    learning: {
      status:
        completedLessonIdsInRange.size > 0 || rangeBooks.length > 0 ? 'measured' : 'empty',
      pathsStarted,
      pathsCompleted,
      totalPublishedPaths: platformTotals.publishedCourses,
      lessonsCompleted: completedLessonIdsInRange.size,
      totalPublishedLessons: platformTotals.publishedLessons,
      booksCompleted: completedBooksInRange.length,
      booksInProgress: inProgressBooksInRange.length,
      totalPublishedBooks: platformTotals.publishedBooks,
      academyCompletionPct,
      milestones: timelineMilestones,
    },
    ctf: {
      status: totalSubmissions > 0 || personalCompetitions.length > 0 ? 'measured' : 'empty',
      totalSubmissions,
      attemptedChallenges: attemptedChallengeIdsInRange.size,
      solvedChallenges: solvedChallengeIdsInRange.size,
      totalPublishedChallenges: platformTotals.publishedChallenges,
      successRatePct,
      pointsAwardedInRange: ctfPointsInRange,
      difficultyDistribution,
      categoryPerformance,
      competitions: personalCompetitions,
      privacyNote:
        'Displays strictly your own verified CTF submissions and competition registrations. Other participants’ scores and private event rules are never exposed.',
    },
    activity: {
      status: totalActionsInRange > 0 ? 'measured' : 'empty',
      currentStreak: streaks.currentStreak,
      longestStreak: streaks.longestStreak,
      activePeriodsCount,
      totalActionsInRange,
      labSessionsInRange: rangeLabSessions.length,
      bucketUnit: range === 'daily' ? 'hour' : 'day',
      cells: activityCells,
      trackingNote:
        'Only verified learning and practice actions (submissions, lab sessions, completed lessons, book progress, missions, and unlocked badges) count. Passive page visits are never counted.',
    },
    labs: {
      status: startedLabIdsInRange.size > 0 ? 'measured' : 'empty',
      startedUniqueLabs: startedLabIdsInRange.size,
      startedSessionsCount: rangeLabSessions.length,
      verifiedCompletedLabs: verifiedLabIdsInRange.size,
      verifiedCompletedSessions: verifiedLabSessionsCount,
      totalPublishedLabs: platformTotals.publishedLabs,
      recordedDurationMinutes:
        recordedDurationSessionsCount > 0 ? totalRecordedLabMinutes : null,
      durationTrackingStatus:
        recordedDurationSessionsCount > 0
          ? 'measured'
          : rangeLabSessions.length > 0
            ? 'untracked'
            : 'empty',
      categories: labCategories,
      difficultyDistribution: labDifficultyDistribution,
      recentHistory: recentLabHistory,
      integrityNote:
        'Outer rings show started labs; solid inner cores show server-verified completions only. Incomplete or unverified sessions never count as completed.',
    },
    xp: xpCurve,
    achievements: {
      status: userData.userAchievements.length > 0 ? 'measured' : 'empty',
      unlockedCount: userData.userAchievements.length,
      totalCount: platformTotals.totalAchievements,
      unlockedInRangeCount: rangeUserAchievements.length,
      certificatesCount: activeCertificates.length,
      totalXpBonusEarned,
      byCategory: achievementsByCategory,
      items: achievementItems,
    },
  };
}

function buildEmptyActivityGrid(range: AnalyticsTimeRange, now: Date): ActivityHeatmapCell[] {
  const cells: ActivityHeatmapCell[] = [];
  if (range === 'daily') {
    for (let h = 23; h >= 0; h--) {
      const d = new Date(now.getTime() - h * 60 * 60 * 1000);
      const key = toUtcHourKey(d);
      cells.push({
        key,
        label: `${String(d.getUTCHours()).padStart(2, '0')}:00 UTC`,
        dateIso: d.toISOString(),
        count: 0,
        breakdown: { ctf: 0, labs: 0, lessons: 0, books: 0, missions: 0, achievements: 0 },
        intensity: 0,
      });
    }
    return cells;
  }

  const days = range === 'weekly' ? 7 : range === 'monthly' ? 30 : 42;
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = toUtcDayKey(d);
    cells.push({
      key,
      label: key,
      dateIso: `${key}T00:00:00.000Z`,
      count: 0,
      breakdown: { ctf: 0, labs: 0, lessons: 0, books: 0, missions: 0, achievements: 0 },
      intensity: 0,
    });
  }
  return cells;
}

function buildPopulatedActivityGrid(params: {
  range: AnalyticsTimeRange;
  now: Date;
  submissions: RawCtfSubmissionRow[];
  labSessions: RawLabSessionRow[];
  lessons: RawUserLessonProgressRow[];
  books: RawUserBookProgressRow[];
  missions: RawKaliMissionProgressRow[];
  achievements: RawUserAchievementRow[];
}): ActivityHeatmapCell[] {
  const cells = buildEmptyActivityGrid(params.range, params.now);
  const byKey = new Map(cells.map((c) => [c.key, c]));
  const keyFn = params.range === 'daily' ? toUtcHourKey : toUtcDayKey;

  const bump = (
    dateVal: Date | string | null | undefined,
    field: keyof ActivityHeatmapCell['breakdown'],
  ) => {
    const d = toDate(dateVal);
    if (!d) return;
    const cell = byKey.get(keyFn(d));
    if (!cell) return;
    cell.count += 1;
    cell.breakdown[field] += 1;
  };

  for (const s of params.submissions) bump(s.createdAt, 'ctf');
  for (const s of params.labSessions) bump(s.completedAt ?? s.startedAt, 'labs');
  for (const l of params.lessons) bump(l.updatedAt, 'lessons');
  for (const b of params.books) bump(b.updatedAt, 'books');
  for (const m of params.missions) bump(m.completedAt ?? m.updatedAt, 'missions');
  for (const a of params.achievements) bump(a.earnedAt, 'achievements');

  const maxCount = Math.max(1, ...cells.map((c) => c.count));
  for (const cell of cells) {
    if (cell.count === 0) {
      cell.intensity = 0;
    } else {
      const ratio = cell.count / maxCount;
      cell.intensity = ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;
    }
  }
  return cells;
}

function buildXpGrowthCurve(params: {
  range: AnalyticsTimeRange;
  now: Date;
  userTotalXp: number;
  eventsInRange: Array<{ at: Date; xp: number; source: string }>;
}): ProgressAnalyticsPayload['xp'] {
  const { range, now, userTotalXp, eventsInRange } = params;
  const bucketCount = range === 'daily' ? 8 : range === 'weekly' ? 7 : range === 'monthly' ? 10 : 12;
  const spanMs =
    range === 'daily'
      ? 24 * 60 * 60 * 1000
      : range === 'weekly'
        ? 7 * 24 * 60 * 60 * 1000
        : range === 'monthly'
          ? 30 * 24 * 60 * 60 * 1000
          : range === 'yearly'
            ? 365 * 24 * 60 * 60 * 1000
            : Math.max(
                7 * 24 * 60 * 60 * 1000,
                eventsInRange.length > 0
                  ? now.getTime() - eventsInRange[0].at.getTime() + 24 * 60 * 60 * 1000
                  : 30 * 24 * 60 * 60 * 1000,
              );

  const startMs = now.getTime() - spanMs;
  const stepMs = spanMs / bucketCount;

  const rawDelta = eventsInRange.reduce((sum, e) => sum + e.xp, 0);
  const clampedDelta = Math.min(userTotalXp, rawDelta);
  const baselineXp = Math.max(0, userTotalXp - clampedDelta);

  const points: XpCurvePoint[] = [];
  let running = baselineXp;

  for (let i = 0; i < bucketCount; i++) {
    const bStart = startMs + i * stepMs;
    const bEnd = i === bucketCount - 1 ? now.getTime() + 1000 : startMs + (i + 1) * stepMs;
    const bucketEvents = eventsInRange.filter(
      (e) => e.at.getTime() >= bStart && e.at.getTime() < bEnd,
    );
    const gained = bucketEvents.reduce((s, e) => s + e.xp, 0);
    running = Math.min(userTotalXp, running + gained);

    // On the final point of the curve, align exactly to verified user.xp when baseline-anchored
    if (i === bucketCount - 1 && userTotalXp > 0) {
      running = userTotalXp;
    }

    const bucketDate = new Date(Math.min(now.getTime(), bEnd));
    const label =
      range === 'daily'
        ? `${String(bucketDate.getUTCHours()).padStart(2, '0')}:00`
        : bucketDate.toISOString().slice(5, 10);

    const uniqueSources = Array.from(new Set(bucketEvents.map((e) => e.source)));
    points.push({
      key: `xp-b-${i}`,
      label,
      dateIso: bucketDate.toISOString(),
      gainedXp: gained,
      cumulativeXp: running,
      eventsCount: bucketEvents.length,
      sourcesSummary:
        uniqueSources.length > 0 ? uniqueSources.join(', ') : 'No XP events in bucket',
    });
  }

  const hasXpData = userTotalXp > 0 || eventsInRange.length > 0;

  return {
    status: hasXpData ? 'measured' : 'empty',
    startingXp: baselineXp,
    endingXp: userTotalXp,
    deltaXpInRange: clampedDelta,
    isBaselineAnchored: baselineXp > 0,
    points,
    calculationNote:
      eventsInRange.length > 0
        ? `Cumulative curve starts at ${baselineXp.toLocaleString()} XP and tracks +${clampedDelta.toLocaleString()} verified XP across ${eventsInRange.length} timestamped events, ending at your current ${userTotalXp.toLocaleString()} XP.`
        : userTotalXp > 0
          ? `Lifetime verified balance is ${userTotalXp.toLocaleString()} XP with 0 new timestamped XP events recorded inside this ${range} window.`
          : 'No verified XP earned yet. Complete a challenge, lab, or Academy lesson to begin your growth curve.',
  };
}
