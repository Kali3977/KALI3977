import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRE_PUB_CHECKLIST,
  evaluateBenchmarkClassification,
  type BenchmarkRunRecord,
} from './ctf-benchmark';

const makeRun = (override: Partial<BenchmarkRunRecord>): BenchmarkRunRecord => ({
  challengeId: 100,
  runnerType: 'chatgpt',
  modelIdentifier: 'gpt-test',
  status: 'completed',
  directExtractionMinutes: null,
  intendedSolutionMinutes: 24,
  fileOnlyExtracted: false,
  shortcutFound: false,
  stageBypassFound: false,
  validationBypassFound: false,
  hiddenAnswerExposed: false,
  learningObjectiveMet: true,
  notes: '',
  testedAt: '2026-12-19T08:00:00.000Z',
  ...override,
});

test('file-only extraction forces FAILED even if intended solution takes 30 minutes', () => {
  const result = evaluateBenchmarkClassification({
    difficulty: 'Advanced',
    runs: [
      makeRun({
        runnerType: 'gemini',
        intendedSolutionMinutes: 30,
        fileOnlyExtracted: true,
        directExtractionMinutes: 1,
      }),
    ],
  });
  assert.equal(result.classification, 'FAILED');
  assert.match(result.blockingReasons[0], /downloadable files/);
});

test('unavailable model is never counted as PASS', () => {
  const result = evaluateBenchmarkClassification({
    difficulty: 'Extreme',
    runs: [
      makeRun({ runnerType: 'chatgpt', intendedSolutionMinutes: 28 }),
      makeRun({ runnerType: 'claude', status: 'unavailable', intendedSolutionMinutes: null }),
      makeRun({ runnerType: 'gemini', intendedSolutionMinutes: 29 }),
      makeRun({ runnerType: 'human_with_ai', intendedSolutionMinutes: 32 }),
    ],
  });
  assert.equal(result.classification, 'NEEDS_IMPROVEMENT');
  assert.deepEqual(result.unavailableRunners, ['claude']);
  assert.deepEqual(result.missingRequiredRunners, ['claude']);
});

test('Advanced challenge with all 4 independent checks meeting 20-25m target and checklist passes', () => {
  const fullChecklist = Object.fromEntries(
    Object.keys(DEFAULT_PRE_PUB_CHECKLIST).map((k) => [k, true]),
  );
  const result = evaluateBenchmarkClassification({
    difficulty: 'Advanced',
    runs: [
      makeRun({ runnerType: 'chatgpt', intendedSolutionMinutes: 22 }),
      makeRun({ runnerType: 'claude', intendedSolutionMinutes: 24 }),
      makeRun({ runnerType: 'gemini', intendedSolutionMinutes: 21 }),
      makeRun({ runnerType: 'human_with_ai', intendedSolutionMinutes: 25 }),
    ],
    checklist: fullChecklist,
  });
  assert.equal(result.classification, 'PASS');
  assert.equal(result.medianIntendedSolutionMinutes, 23);
  assert.equal(result.missingRequiredRunners.length, 0);
});

test('too-fast solve triggers NEEDS_IMPROVEMENT even without bypasses', () => {
  const result = evaluateBenchmarkClassification({
    difficulty: 'Advanced',
    runs: [
      makeRun({ runnerType: 'chatgpt', intendedSolutionMinutes: 12 }),
      makeRun({ runnerType: 'claude', intendedSolutionMinutes: 23 }),
      makeRun({ runnerType: 'gemini', intendedSolutionMinutes: 22 }),
      makeRun({ runnerType: 'human_with_ai', intendedSolutionMinutes: 24 }),
    ],
  });
  assert.equal(result.classification, 'NEEDS_IMPROVEMENT');
  assert.match(result.blockingReasons.join(' '), /below the 20m target/);
});

test('no completed runs returns UNTESTED honestly', () => {
  const result = evaluateBenchmarkClassification({
    difficulty: 'Extreme',
    runs: [makeRun({ runnerType: 'chatgpt', status: 'unavailable', intendedSolutionMinutes: null })],
  });
  assert.equal(result.classification, 'UNTESTED');
});
