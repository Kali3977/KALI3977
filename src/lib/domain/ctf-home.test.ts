import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContinuePlayingItems,
  classifyCompetitionPhase,
  filterAndSortCtfChallenges,
  formatChallengePreview,
  formatCompetitionCountdown,
  formatCompetitionFormatLabel,
  mapToCoreCtfCategory,
  normalizeDifficultyTier,
  selectHomepageCtfChallenges,
  sortCompetitionsForDisplay,
  type CtfChallengeSummary,
  type NormalizedCompetitionItem,
} from './ctf-home';

const SAMPLE_CHALLENGES: CtfChallengeSummary[] = [
  {
    id: 1,
    slug: 'web-cookie-forge',
    title: 'Cookie Forgery',
    category: 'Web Exploitation',
    difficulty: 'Beginner',
    description: 'Inspect signed session cookies.',
    currentPoints: 100,
    solveCount: 42,
    solved: false,
    unlocked: true,
    createdAt: '2026-02-01T10:00:00Z',
  },
  {
    id: 2,
    slug: 'crypto-rsa-small',
    title: 'Small Exponent RSA',
    category: 'Cryptography',
    difficulty: 'Medium',
    description: 'Break low public exponent RSA.',
    currentPoints: 250,
    solveCount: 15,
    solved: true,
    unlocked: true,
    createdAt: '2026-02-05T10:00:00Z',
  },
  {
    id: 3,
    slug: 'forensics-pcap',
    title: 'Rogue DNS Exfil',
    category: 'Digital Forensics',
    difficulty: 'Hard',
    description: 'Recover hidden data from PCAP capture.',
    currentPoints: 400,
    solveCount: 5,
    solved: false,
    unlocked: true,
    createdAt: '2026-02-10T10:00:00Z',
  },
  {
    id: 4,
    slug: 'pwn-ret2win',
    title: 'Stack Overflow 101',
    category: 'Binary Exploitation',
    difficulty: 'Research Level',
    description: 'Control instruction pointer safely.',
    currentPoints: 500,
    solveCount: 2,
    solved: false,
    unlocked: true,
    createdAt: '2026-02-12T10:00:00Z',
  },
];

test('normalizeDifficultyTier maps database labels to Easy/Medium/Hard/Expert', () => {
  assert.equal(normalizeDifficultyTier('Beginner'), 'Easy');
  assert.equal(normalizeDifficultyTier('Easy'), 'Easy');
  assert.equal(normalizeDifficultyTier('Medium'), 'Medium');
  assert.equal(normalizeDifficultyTier('Hard'), 'Hard');
  assert.equal(normalizeDifficultyTier('Expert'), 'Expert');
  assert.equal(normalizeDifficultyTier('Research Level'), 'Expert');
});

test('mapToCoreCtfCategory maps canonical categories to the 7 core CTF categories', () => {
  assert.equal(mapToCoreCtfCategory('Web Exploitation'), 'Web');
  assert.equal(mapToCoreCtfCategory('Cryptography'), 'Cryptography');
  assert.equal(mapToCoreCtfCategory('Digital Forensics'), 'Forensics');
  assert.equal(mapToCoreCtfCategory('Reverse Engineering'), 'Reverse Engineering');
  assert.equal(mapToCoreCtfCategory('OSINT'), 'OSINT');
  assert.equal(mapToCoreCtfCategory('Binary Exploitation'), 'Pwn');
  assert.equal(mapToCoreCtfCategory('Linux'), 'Miscellaneous');
});

test('filterAndSortCtfChallenges supports search, difficulty, category, status, and sorting', () => {
  const newest = filterAndSortCtfChallenges(SAMPLE_CHALLENGES, { sortBy: 'newest' });
  assert.deepEqual(
    newest.map((c) => c.id),
    [4, 3, 2, 1],
  );

  const byDifficulty = filterAndSortCtfChallenges(SAMPLE_CHALLENGES, { sortBy: 'difficulty_asc' });
  assert.deepEqual(
    byDifficulty.map((c) => c.id),
    [1, 2, 3, 4],
  );

  const byXpDesc = filterAndSortCtfChallenges(SAMPLE_CHALLENGES, { sortBy: 'xp_desc' });
  assert.deepEqual(
    byXpDesc.map((c) => c.id),
    [4, 3, 2, 1],
  );

  const easyOnly = filterAndSortCtfChallenges(SAMPLE_CHALLENGES, { difficulty: 'Easy' });
  assert.deepEqual(
    easyOnly.map((c) => c.id),
    [1],
  );

  const pwnUnsolved = filterAndSortCtfChallenges(SAMPLE_CHALLENGES, {
    category: 'Pwn',
    status: 'unsolved',
  });
  assert.deepEqual(
    pwnUnsolved.map((c) => c.id),
    [4],
  );

  const searchPcap = filterAndSortCtfChallenges(SAMPLE_CHALLENGES, { search: 'pcap' });
  assert.deepEqual(
    searchPcap.map((c) => c.id),
    [3],
  );
});

test('classifyCompetitionPhase separates live, upcoming, and completed events accurately', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  assert.equal(
    classifyCompetitionPhase({ discoveryStatus: 'live', startsAt: '2026-06-01T10:00:00Z' }, now),
    'live',
  );
  assert.equal(
    classifyCompetitionPhase(
      { status: 'registration_open', startsAt: '2026-06-05T10:00:00Z', endsAt: '2026-06-06T10:00:00Z' },
      now,
    ),
    'upcoming',
  );
  assert.equal(
    classifyCompetitionPhase(
      { status: 'completed', startsAt: '2026-05-01T10:00:00Z', endsAt: '2026-05-02T10:00:00Z' },
      now,
    ),
    'completed',
  );
  assert.equal(
    classifyCompetitionPhase(
      { startsAt: '2026-06-01T11:00:00Z', endsAt: '2026-06-01T15:00:00Z' },
      now,
    ),
    'live',
  );
});

test('formatCompetitionCountdown returns clean countdown strings and null for past timestamps', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  assert.equal(formatCompetitionCountdown('2026-06-03T15:00:00Z', now), '2d 3h');
  assert.equal(formatCompetitionCountdown('2026-06-01T14:30:00Z', now), '2h 30m');
  assert.equal(formatCompetitionCountdown('2026-06-01T12:15:00Z', now), '15m');
  assert.equal(formatCompetitionCountdown('2026-06-01T11:00:00Z', now), null);
});

test('selectHomepageCtfChallenges prioritizes unsolved challenges and category diversity', () => {
  const picked = selectHomepageCtfChallenges(SAMPLE_CHALLENGES, 3);
  assert.equal(picked.length, 3);
  assert.equal(picked.every((c) => !c.solved), true);
  assert.equal(picked[0].id, 4); // newest unsolved
});

test('buildContinuePlayingItems returns empty array for new user with no activity', () => {
  const unsolvedOnly = SAMPLE_CHALLENGES.map((c) => ({ ...c, solved: false }));
  const items = buildContinuePlayingItems({
    recentChallengeIds: [],
    challenges: unsolvedOnly,
    joinedCompetitions: [],
  });
  assert.equal(items.length, 0);
});

test('buildContinuePlayingItems surfaces joined competitions and recently opened unfinished challenges', () => {
  const joinedComp: NormalizedCompetitionItem = {
    key: 'solo-1',
    id: 1,
    kind: 'solo',
    name: 'Cyber War Season 1',
    description: 'Live solo CTF',
    phase: 'live',
    statusLabel: 'Live Now',
    registrationStatus: 'Registered',
    isRegistered: true,
    registeredBadge: 'Registered (CW-001)',
    startsAt: '2026-06-01T10:00:00Z',
    endsAt: '2026-06-01T18:00:00Z',
    rulesPreview: 'Standard Jeopardy rules',
    participantCount: 40,
    capacityLabel: '40/100 seats',
    modeLabel: 'Solo CTF',
  };

  const items = buildContinuePlayingItems({
    recentChallengeIds: [3, 2, 1],
    challenges: SAMPLE_CHALLENGES,
    joinedCompetitions: [joinedComp],
    limit: 3,
  });

  assert.equal(items.length, 3);
  assert.equal(items[0].kind, 'competition');
  assert.equal(items[1].id, 3); // unfinished recently opened
  assert.equal(items[2].id, 1); // skips solved #2, picks unfinished #1
});

test('sortCompetitionsForDisplay orders live first, then upcoming, then completed', () => {
  const list: NormalizedCompetitionItem[] = [
    {
      key: 'c',
      id: 3,
      kind: 'team',
      name: 'Past Cup',
      description: '',
      phase: 'completed',
      statusLabel: 'Completed',
      registrationStatus: 'Closed',
      isRegistered: false,
      registeredBadge: null,
      startsAt: '2026-01-01T00:00:00Z',
      endsAt: '2026-01-02T00:00:00Z',
      rulesPreview: '',
      participantCount: null,
      capacityLabel: '',
      modeLabel: 'Team',
    },
    {
      key: 'u',
      id: 2,
      kind: 'solo',
      name: 'Next Cup',
      description: '',
      phase: 'upcoming',
      statusLabel: 'Upcoming',
      registrationStatus: 'Registration Open',
      isRegistered: false,
      registeredBadge: null,
      startsAt: '2026-07-01T00:00:00Z',
      endsAt: null,
      rulesPreview: '',
      participantCount: 10,
      capacityLabel: '10/50',
      modeLabel: 'Solo',
    },
    {
      key: 'l',
      id: 1,
      kind: 'solo',
      name: 'Active Cup',
      description: '',
      phase: 'live',
      statusLabel: 'Live',
      registrationStatus: 'Live',
      isRegistered: false,
      registeredBadge: null,
      startsAt: '2026-06-01T00:00:00Z',
      endsAt: null,
      rulesPreview: '',
      participantCount: 25,
      capacityLabel: '25/50',
      modeLabel: 'Solo',
    },
  ];
  const sorted = sortCompetitionsForDisplay(list);
  assert.deepEqual(
    sorted.map((x) => x.phase),
    ['live', 'upcoming', 'completed'],
  );
});

test('formatChallengePreview strips markdown backticks and formatCompetitionFormatLabel title-cases formats', () => {
  assert.equal(
    formatChallengePreview('Inspect `seccomp_profile.json` denying `ptrace` syscalls.'),
    'Inspect seccomp_profile.json denying ptrace syscalls.',
  );
  assert.equal(formatCompetitionFormatLabel('round_robin'), 'Round Robin');
  assert.equal(formatCompetitionFormatLabel('knockout'), 'Knockout');
});

