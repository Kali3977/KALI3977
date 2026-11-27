import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_CTF_CATEGORIES,
  computeNetCtfSolvePoints,
  computePlayerSkillRating,
  estimateChallengeMinutes,
  getEventFormatCatalog,
  getHintPenaltyPoints,
  normalizeCtfCategory,
  resolveFirstBloodMap,
} from './ctf-arena';

test('normalizeCtfCategory maps legacy Windows and shorthand labels into canonical taxonomy', () => {
  assert.equal(normalizeCtfCategory('Windows'), 'Windows / Active Directory');
  assert.equal(normalizeCtfCategory('web'), 'Web Exploitation');
  assert.equal(normalizeCtfCategory('crypto'), 'Cryptography');
  assert.equal(normalizeCtfCategory('DFIR'), 'Digital Forensics');
  assert.equal(normalizeCtfCategory('pwn'), 'Binary Exploitation');
  assert.equal(CANONICAL_CTF_CATEGORIES.length, 13);
});

test('getHintPenaltyPoints respects configured penalties and computes safe defaults', () => {
  assert.equal(getHintPenaltyPoints(200, 0, [25, 50]), 25);
  assert.equal(getHintPenaltyPoints(200, 1, [25, 50]), 50);
  assert.equal(getHintPenaltyPoints(200, 0, []), 20);
  assert.equal(getHintPenaltyPoints(200, 1, []), 30);
});

test('computeNetCtfSolvePoints enforces 25% point floor after hint penalties', () => {
  assert.equal(computeNetCtfSolvePoints(200, 30), 170);
  assert.equal(computeNetCtfSolvePoints(200, 500), 50);
  assert.equal(computeNetCtfSolvePoints(100, 0), 100);
});

test('resolveFirstBloodMap selects the chronologically earliest solver per challenge', () => {
  const map = resolveFirstBloodMap([
    { challengeId: 10, userId: 2, username: 'late_player', createdAt: '2026-11-23T12:00:00Z' },
    { challengeId: 10, userId: 1, username: 'first_solver', createdAt: '2026-11-23T10:00:00Z' },
    { challengeId: 11, userId: 3, username: 'solo_solver', createdAt: '2026-11-23T11:00:00Z' },
  ]);
  assert.equal(map.get(10)?.username, 'first_solver');
  assert.equal(map.get(10)?.userId, 1);
  assert.equal(map.get(11)?.username, 'solo_solver');
});

test('computePlayerSkillRating stays bounded and rewards real progress', () => {
  const starter = computePlayerSkillRating({
    xp: 0,
    ctfPoints: 0,
    solvedChallengesCount: 0,
    completedLabsCount: 0,
    verifiedAssessmentAvgPct: 0,
    firstBloodCount: 0,
  });
  const experienced = computePlayerSkillRating({
    xp: 2500,
    ctfPoints: 1400,
    solvedChallengesCount: 8,
    completedLabsCount: 4,
    verifiedAssessmentAvgPct: 85,
    firstBloodCount: 2,
  });
  assert.equal(starter, 1000);
  assert.ok(experienced > starter && experienced <= 2600);
});

test('getEventFormatCatalog honestly gates infra-dependent formats when external runner is off', () => {
  const noRunner = getEventFormatCatalog(false);
  assert.equal(noRunner.find((f) => f.id === 'jeopardy_ctf')?.supportedNow, true);
  assert.equal(noRunner.find((f) => f.id === 'raw_ops')?.supportedNow, true);
  assert.equal(noRunner.find((f) => f.id === 'attack_defense')?.supportedNow, false);
  assert.equal(noRunner.find((f) => f.id === 'king_of_the_hill')?.supportedNow, false);
  assert.equal(noRunner.find((f) => f.id === 'soc_simulation')?.supportedNow, false);

  const withRunner = getEventFormatCatalog(true);
  assert.equal(withRunner.find((f) => f.id === 'attack_defense')?.supportedNow, true);
});

test('estimateChallengeMinutes returns realistic difficulty-based durations', () => {
  assert.equal(estimateChallengeMinutes('Beginner'), 10);
  assert.equal(estimateChallengeMinutes('Hard'), 45);
  assert.equal(estimateChallengeMinutes('Research Level'), 120);
});
