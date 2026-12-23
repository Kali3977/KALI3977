import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CYBER_DISCOVERIES,
  buildAchievementsCardData,
  buildLeaderboardCardData,
  buildPersonalProgressCardData,
  buildPlatformActivityCardData,
  computeMascotPose,
  getCyberDiscoveryByIndex,
} from './mascotState';
import type { HudFeedPayload } from '../../components/dashboard/DashboardHudWidgets';
import type { ResolvedEvolutionProgress } from '../domain/character-evolution';

test('computeMascotPose produces bounded natural motion and respects reducedMotion', () => {
  const reduced = computeMascotPose(12.5, 1.2, true);
  assert.equal(reduced.blinkAmount, 0);
  assert.equal(reduced.typingIntensity, 0);
  assert.equal(reduced.reactionStrength, 0);
  assert.equal(reduced.bodySwayZ, 0);

  // Check gaze shifts over the 16s cycle
  const viewerPose = computeMascotPose(1.5, 0, false);
  assert.equal(viewerPose.gazeTarget, 'viewer');

  const leftMonitorPose = computeMascotPose(6.0, 0, false);
  assert.equal(leftMonitorPose.gazeTarget, 'terminal-left');
  assert.ok(leftMonitorPose.headYaw < -0.1, 'head should turn left toward terminal monitor');

  const rightMonitorPose = computeMascotPose(13.8, 0, false);
  assert.equal(rightMonitorPose.gazeTarget, 'network-right');
  assert.ok(rightMonitorPose.headYaw > 0.1, 'head should turn right toward network monitor');

  // Check blink closes smoothly around 3.735s
  const blinkPeak = computeMascotPose(3.735, 0, false);
  assert.ok(blinkPeak.blinkAmount > 0.8, `expected blink peak > 0.8, got ${blinkPeak.blinkAmount}`);

  // Check reaction boosts smile and wave angle
  const reacting = computeMascotPose(2.0, 1.6, false);
  assert.ok(reacting.reactionStrength > 0.5);
  assert.ok(reacting.smileBoost > 0.7);
});

test('CYBER_DISCOVERIES catalog has rich verified entries and safe cyclic indexing', () => {
  assert.ok(CYBER_DISCOVERIES.length >= 10);
  for (const item of CYBER_DISCOVERIES) {
    assert.ok(item.title.length > 4);
    assert.ok(item.beginnerExplanation.length > 40);
    assert.ok(item.explanation.length > 40);
    assert.ok(item.practicalApplications.length >= 3);
    assert.ok(item.keyConcepts.length >= 4);
    assert.ok(item.example.label.length > 4);
    assert.ok(item.example.code.length > 10);
    assert.ok(item.example.explanation.length > 20);
    assert.ok(item.defenseTakeaway.length > 20);
  }
  const wireshark = CYBER_DISCOVERIES.find((d) => d.id === 'wireshark-dpi');
  assert.ok(wireshark);
  assert.match(wireshark.example.code, /dns\.qry\.name/);
  assert.equal(getCyberDiscoveryByIndex(-1).id, CYBER_DISCOVERIES[CYBER_DISCOVERIES.length - 1].id);
  assert.equal(getCyberDiscoveryByIndex(CYBER_DISCOVERIES.length).id, CYBER_DISCOVERIES[0].id);
});

test('buildLeaderboardCardData strictly uses real feed data with zero fabricated rows or private fields', () => {
  const empty = buildLeaderboardCardData(null);
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.hasLiveData, false);
  assert.equal(empty.currentUserRank, null);

  const mockFeed = {
    leaderboard: [
      {
        rank: 1,
        id: 42,
        username: 'sec_alice',
        displayName: 'Alice',
        xp: 2450,
        level: 6,
        ctfPoints: 900,
        dailyStreak: 4,
        isCurrentUser: true,
      },
    ],
    userRank: 1,
    generatedAt: new Date().toISOString(),
  } as unknown as HudFeedPayload;

  const populated = buildLeaderboardCardData(mockFeed, 4);
  assert.equal(populated.rows.length, 1);
  assert.equal(populated.hasLiveData, true);
  assert.equal(populated.rows[0].publicName, 'Alice');
  assert.equal(populated.rows[0].score, 2450);
  assert.equal('email' in populated.rows[0], false);
  assert.equal('id' in populated.rows[0], false);
});

test('buildPersonalProgressCardData computes real learning progress, skills explored, and milestones', () => {
  const evolution = {
    stageNumber: 2,
    totalStages: 5,
    stageProgressPct: 45,
    xpNeededForNextStage: 350,
    stage: { name: 'Recon Operative' },
    nextStage: { name: 'Packet Analyst' },
    unlockedAssetKeys: [],
  } as unknown as ResolvedEvolutionProgress;

  const progress = buildPersonalProgressCardData({
    authenticated: true,
    displayName: 'Operator',
    xp: 650,
    level: 3,
    levelProgressPct: 65,
    dailyStreak: 5,
    solvedChallengesCount: 3,
    totalChallengesCount: 24,
    completedLabsCount: 2,
    challenges: [
      { solved: true, normalizedCategory: 'Web' },
      { solved: true, normalizedCategory: 'Cryptography' },
      { solved: false, normalizedCategory: 'Pwn' },
    ],
    courses: [
      {
        id: 1,
        slug: 'linux-basics',
        stage: 1,
        subjectArea: 'Linux',
        title: 'Linux Fundamentals',
        difficulty: 'Beginner',
        estimatedMinutes: 30,
        totalLessons: 4,
        completedLessons: 2,
      },
    ],
    achievementCatalog: [
      {
        id: 10,
        code: 'first_flag',
        title: 'First Flag Captured',
        description: 'Solve your first CTF challenge',
        category: 'CTF',
        xpBonus: 100,
        earned: true,
      },
      {
        id: 11,
        code: 'streak_7',
        title: '7-Day Streak',
        description: 'Train 7 days in a row',
        category: 'Consistency',
        xpBonus: 250,
        earned: false,
      },
    ],
    evolution,
  });

  assert.equal(progress.learningProgressPct, 50);
  assert.equal(progress.skillsExplored, 3); // web, cryptography, linux
  assert.equal(progress.nextMilestoneTitle, '7-Day Streak');
  assert.equal(progress.nextMilestoneDetail, '+250 XP reward');
});

test('buildAchievementsCardData prioritizes earned badges and handles empty catalogs honestly', () => {
  const empty = buildAchievementsCardData(undefined);
  assert.equal(empty.earnedCount, 0);
  assert.equal(empty.items.length, 0);

  const populated = buildAchievementsCardData([
    {
      id: 1,
      code: 'locked_a',
      title: 'Deep Forensics',
      description: 'Solve 5 Forensics flags',
      category: 'CTF',
      xpBonus: 300,
      earned: false,
    },
    {
      id: 2,
      code: 'earned_a',
      title: 'Shell Starter',
      description: 'Complete your first Kali mission',
      category: 'Labs',
      xpBonus: 120,
      earned: true,
    },
  ]);

  assert.equal(populated.earnedCount, 1);
  assert.equal(populated.totalCount, 2);
  assert.equal(populated.items[0].title, 'Shell Starter');
  assert.equal(populated.items[0].earned, true);
});

test('buildPlatformActivityCardData merges real competitions, solves, and squads cleanly', () => {
  const items = buildPlatformActivityCardData({
    competitions: [
      {
        key: 'solo-1',
        id: 1,
        kind: 'solo',
        name: 'Autumn Cyber Sprint',
        description: 'Solo sprint',
        phase: 'live',
        statusLabel: 'Live Now',
        registrationStatus: 'Open',
        isRegistered: false,
        registeredBadge: null,
        startsAt: new Date().toISOString(),
        endsAt: null,
        rulesPreview: '',
        participantCount: 12,
        capacityLabel: '12/50 players',
        modeLabel: 'Solo CTF',
      },
    ],
    recentFlagSolves: [
      {
        id: 7,
        challengeId: 3,
        challengeTitle: 'Cipher Gate',
        category: 'Cryptography',
        pointsAwarded: 200,
        solverName: 'nova',
        solvedAt: new Date().toISOString(),
      },
    ],
    squads: [
      {
        teamId: 5,
        teamName: 'BlueShell',
        teamScore: 1400,
        members: [],
      },
    ],
    limit: 3,
  });

  assert.equal(items.length, 3);
  assert.equal(items[0].kind, 'competition');
  assert.equal(items[1].kind, 'solve');
  assert.equal(items[2].kind, 'squad');
});
