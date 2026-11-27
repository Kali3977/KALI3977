import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLearningPathSummaries,
  formatEstimatedHours,
  resolveTierForStage,
} from './learning-paths';

test('resolveTierForStage maps Stages 1-8 to the four TryHackMe-inspired tiers', () => {
  assert.equal(resolveTierForStage(1), 'beginner');
  assert.equal(resolveTierForStage(2), 'beginner');
  assert.equal(resolveTierForStage(3), 'intermediate');
  assert.equal(resolveTierForStage(4), 'intermediate');
  assert.equal(resolveTierForStage(5), 'advanced');
  assert.equal(resolveTierForStage(6), 'advanced');
  assert.equal(resolveTierForStage(7), 'expert');
  assert.equal(resolveTierForStage(8), 'expert');
});

test('buildLearningPathSummaries computes module counts, progress, XP rewards, and next unfinished lesson', () => {
  const summaries = buildLearningPathSummaries([
    {
      id: 101,
      stage: 1,
      estimatedMinutes: 45,
      lessons: [
        { id: 1, progress: { completed: true } },
        { id: 2, progress: { completed: false } },
      ],
    },
    {
      id: 102,
      stage: 2,
      estimatedMinutes: 35,
      lessons: [{ id: 3, progress: { completed: false } }],
    },
    {
      id: 201,
      stage: 3,
      estimatedMinutes: 60,
      lessons: [{ id: 4, progress: { completed: true } }],
    },
  ]);

  const beginner = summaries.find((s) => s.spec.id === 'beginner')!;
  assert.equal(beginner.totalModules, 2);
  assert.equal(beginner.totalLessons, 3);
  assert.equal(beginner.completedLessons, 1);
  assert.equal(beginner.progressPct, 33);
  assert.equal(beginner.estimatedMinutes, 80);
  assert.equal(beginner.totalXpReward, 150);
  assert.equal(beginner.nextCourseId, 101);
  assert.equal(beginner.nextLessonIdx, 1);
  assert.equal(beginner.hasStarted, true);
  assert.equal(beginner.isCompleted, false);

  const intermediate = summaries.find((s) => s.spec.id === 'intermediate')!;
  assert.equal(intermediate.totalModules, 1);
  assert.equal(intermediate.progressPct, 100);
  assert.equal(intermediate.isCompleted, true);
  assert.equal(intermediate.nextCourseId, 201);

  const expert = summaries.find((s) => s.spec.id === 'expert')!;
  assert.equal(expert.totalModules, 0);
  assert.equal(expert.progressPct, 0);
  assert.equal(expert.nextCourseId, null);
});

test('formatEstimatedHours formats durations clearly', () => {
  assert.equal(formatEstimatedHours(0), 'Self-paced');
  assert.equal(formatEstimatedHours(45), '45 min');
  assert.equal(formatEstimatedHours(65), '1h');
  assert.equal(formatEstimatedHours(90), '1h 30m');
});
