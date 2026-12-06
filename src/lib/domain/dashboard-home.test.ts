import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedContinueItems,
  classifyLabRunnability,
  selectFeaturedCyberActivity,
  selectHighlightedLabs,
  selectUpcomingActivities,
} from './dashboard-home.ts';
import type { CtfChallengeSummary, NormalizedCompetitionItem } from './ctf-home.ts';

const sampleCompLive: NormalizedCompetitionItem = {
  key: 'solo-1',
  id: 1,
  kind: 'solo',
  name: 'Autumn Cyber War 2026',
  description: 'Live timed solo CTF competition.',
  phase: 'live',
  statusLabel: 'Live Now',
  registrationStatus: 'Open',
  isRegistered: true,
  registeredBadge: 'Registered (P-01)',
  startsAt: '2026-12-01T10:00:00Z',
  endsAt: '2026-12-03T10:00:00Z',
  rulesPreview: '',
  participantCount: 42,
  capacityLabel: '42/100 players',
  modeLabel: 'Solo CTF',
};

const sampleCompUpcoming: NormalizedCompetitionItem = {
  ...sampleCompLive,
  key: 'team-2',
  id: 2,
  kind: 'team',
  name: 'Weekly SOC Triage Cup',
  phase: 'upcoming',
  statusLabel: 'Upcoming',
  isRegistered: false,
  registeredBadge: null,
  modeLabel: 'Team Tournament',
};

const sampleChallenges: CtfChallengeSummary[] = [
  {
    id: 10,
    slug: 'oauth-pkce',
    title: 'OAuth 2.1 PKCE Binding',
    category: 'Web',
    difficulty: 'Hard',
    description: 'Inspect OAuth state binding.',
    currentPoints: 340,
    solveCount: 12,
    solved: false,
    unlocked: true,
  },
  {
    id: 11,
    slug: 'prefetch-forensics',
    title: 'Windows Prefetch Execution',
    category: 'Forensics',
    difficulty: 'Easy',
    description: 'Inspect prefetch artifacts.',
    currentPoints: 190,
    solveCount: 25,
    solved: true,
    unlocked: true,
  },
];

test('selectFeaturedCyberActivity prioritizes Live Competition > Upcoming Competition > Unsolved CTF', () => {
  const livePick = selectFeaturedCyberActivity({
    competitions: [sampleCompUpcoming, sampleCompLive],
    challenges: sampleChallenges,
  });
  assert.equal(livePick?.kind, 'competition');
  assert.equal(livePick?.badge, 'Live Competition');
  if (livePick?.kind === 'competition') assert.equal(livePick.competition.id, 1);

  const upcomingPick = selectFeaturedCyberActivity({
    competitions: [sampleCompUpcoming],
    challenges: sampleChallenges,
  });
  assert.equal(upcomingPick?.kind, 'competition');
  assert.equal(upcomingPick?.badge, 'Upcoming Competition');

  const ctfPick = selectFeaturedCyberActivity({
    competitions: [],
    challenges: sampleChallenges,
  });
  assert.equal(ctfPick?.kind, 'ctf');
  if (ctfPick?.kind === 'ctf') assert.equal(ctfPick.challenge.id, 10);
});

test('selectUpcomingActivities omits already-featured competition and returns empty when none remain', () => {
  const featured = selectFeaturedCyberActivity({
    competitions: [sampleCompLive, sampleCompUpcoming],
    challenges: sampleChallenges,
  });
  const remaining = selectUpcomingActivities({
    competitions: [sampleCompLive, sampleCompUpcoming],
    featured,
  });
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].key, 'team-2');

  const noneLeft = selectUpcomingActivities({
    competitions: [sampleCompLive],
    featured,
  });
  assert.equal(noneLeft.length, 0);
});

test('classifyLabRunnability honestly distinguishes guided, connected isolated, and offline runner labs', () => {
  const guided = classifyLabRunnability({ runnerRequired: false, runnerConnected: false });
  assert.equal(guided.runnable, true);
  assert.equal(guided.kind, 'runnable_guided');

  const isolatedReady = classifyLabRunnability({ runnerRequired: true, runnerConnected: true });
  assert.equal(isolatedReady.runnable, true);
  assert.equal(isolatedReady.kind, 'runnable_isolated');

  const offline = classifyLabRunnability({ runnerRequired: true, runnerConnected: false });
  assert.equal(offline.runnable, false);
  assert.equal(offline.kind, 'runner_disconnected');
});

test('selectHighlightedLabs prioritizes runnable labs and distinct security categories', () => {
  const labs = [
    { id: 1, slug: 'a', category: 'Linux', title: 'Offline Linux Container', difficulty: 'Hard', timeLimitMinutes: 45, runnerRequired: true, xpReward: 300 },
    { id: 2, slug: 'b', category: 'Web Security', title: 'Guided Web Lab', difficulty: 'Easy', timeLimitMinutes: 20, runnerRequired: false, xpReward: 150 },
    { id: 3, slug: 'c', category: 'Forensics', title: 'Guided Forensics Lab', difficulty: 'Medium', timeLimitMinutes: 30, runnerRequired: false, xpReward: 200 },
    { id: 4, slug: 'd', category: 'Web Security', title: 'Guided Web Lab 2', difficulty: 'Medium', timeLimitMinutes: 25, runnerRequired: false, xpReward: 180 },
  ];

  const picked = selectHighlightedLabs(labs, false, 3);
  assert.equal(picked.length, 3);
  assert.equal(picked[0].envStatus.runnable, true);
  assert.equal(picked[1].envStatus.runnable, true);
  // Category diversity picks Linux before repeating Web Security
  assert.deepEqual(
    picked.map((l) => l.category),
    ['Web Security', 'Forensics', 'Linux'],
  );
});

test('buildUnifiedContinueItems merges competitions, active labs, recent CTFs, and in-progress courses without duplicates', () => {
  const items = buildUnifiedContinueItems({
    recentChallengeIds: [10, 11], // 11 is solved so it should be skipped
    challenges: sampleChallenges,
    joinedCompetitions: [sampleCompLive],
    labSessions: [
      {
        id: 100,
        labId: 8,
        labSlug: 'linux-perms',
        labTitle: 'Linux Permissions Lab',
        labCategory: 'Linux',
        labDifficulty: 'Beginner',
        status: 'running',
        completedAt: null,
        startedAt: '2026-12-01T12:00:00Z',
      },
      {
        id: 101,
        labId: 9,
        labSlug: 'done-lab',
        labTitle: 'Finished Lab',
        labCategory: 'Network',
        labDifficulty: 'Easy',
        status: 'completed',
        completedAt: '2026-12-01T10:00:00Z',
        startedAt: '2026-12-01T09:00:00Z',
      },
    ],
    courses: [
      {
        id: 5,
        slug: 'networking-101',
        stage: 2,
        subjectArea: 'Networking',
        title: 'TCP/IP Packet Foundations',
        difficulty: 'Beginner',
        estimatedMinutes: 60,
        completedLessons: 2,
        totalLessons: 5,
      },
    ],
    missions: [],
    limit: 4,
  });

  assert.deepEqual(
    items.map((i) => i.kind),
    ['competition', 'lab', 'ctf', 'learning'],
  );
  assert.equal(items[2].id, 10);
  assert.equal(items[3].metaLabel, '2/5 lessons');
});
