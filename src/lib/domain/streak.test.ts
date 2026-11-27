import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diffUtcCalendarDays,
  evaluateActivityStreak,
  getEffectiveStreakInfo,
  getUtcDateKey,
  shiftUtcDateKey,
} from './streak.ts';

test('getUtcDateKey and shiftUtcDateKey handle UTC boundaries accurately', () => {
  const d = new Date('2026-03-01T00:05:00.000Z');
  assert.equal(getUtcDateKey(d), '2026-03-01');
  assert.equal(shiftUtcDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(diffUtcCalendarDays('2026-02-28', '2026-03-01'), 1);
  assert.equal(diffUtcCalendarDays('2026-02-26', '2026-03-01'), 3);
});

test('evaluateActivityStreak starts at 1 for first-ever qualifying activity', () => {
  const res = evaluateActivityStreak({
    currentStreak: 0,
    lastActiveDate: null,
    now: new Date('2026-11-25T10:00:00.000Z'),
  });
  assert.equal(res.dailyStreak, 1);
  assert.equal(res.lastActiveDate, '2026-11-25');
  assert.equal(res.incremented, true);
  assert.equal(res.resetFromExpired, false);
});

test('evaluateActivityStreak preserves streak for repeated activity on the same UTC day', () => {
  const res = evaluateActivityStreak({
    currentStreak: 4,
    lastActiveDate: '2026-11-25',
    now: new Date('2026-11-25T23:59:59.000Z'),
  });
  assert.equal(res.dailyStreak, 4);
  assert.equal(res.lastActiveDate, '2026-11-25');
  assert.equal(res.incremented, false);
  assert.equal(res.resetFromExpired, false);
});

test('evaluateActivityStreak increments streak on consecutive UTC day', () => {
  const res = evaluateActivityStreak({
    currentStreak: 4,
    lastActiveDate: '2026-11-25',
    now: new Date('2026-11-26T00:01:00.000Z'),
  });
  assert.equal(res.dailyStreak, 5);
  assert.equal(res.lastActiveDate, '2026-11-26');
  assert.equal(res.incremented, true);
  assert.equal(res.resetFromExpired, false);
});

test('evaluateActivityStreak resets streak to 1 after missing one or more full UTC days', () => {
  const res = evaluateActivityStreak({
    currentStreak: 9,
    lastActiveDate: '2026-11-20',
    now: new Date('2026-11-25T12:00:00.000Z'),
  });
  assert.equal(res.dailyStreak, 1);
  assert.equal(res.lastActiveDate, '2026-11-25');
  assert.equal(res.incremented, true);
  assert.equal(res.resetFromExpired, true);
});

test('getEffectiveStreakInfo reports active today, valid yesterday, and expired >1 day gap as 0', () => {
  const now = new Date('2026-11-25T14:00:00.000Z');

  const todayInfo = getEffectiveStreakInfo({ dailyStreak: 6, lastActiveDate: '2026-11-25', now });
  assert.equal(todayInfo.currentStreak, 6);
  assert.equal(todayInfo.activeToday, true);
  assert.equal(todayInfo.timezonePolicy, 'UTC');

  const yesterdayInfo = getEffectiveStreakInfo({ dailyStreak: 6, lastActiveDate: '2026-11-24', now });
  assert.equal(yesterdayInfo.currentStreak, 6);
  assert.equal(yesterdayInfo.activeToday, false);

  const expiredInfo = getEffectiveStreakInfo({ dailyStreak: 6, lastActiveDate: '2026-11-23', now });
  assert.equal(expiredInfo.currentStreak, 0);
  assert.equal(expiredInfo.rawStreak, 6);
  assert.equal(expiredInfo.activeToday, false);
});
