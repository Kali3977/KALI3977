/**
 * Pure UTC-day player activity streak logic for Kali3977.
 *
 * Policy:
 * - All streak dates are normalized to UTC calendar days (`YYYY-MM-DD`).
 * - Multiple qualifying actions on the same UTC day keep the streak unchanged.
 * - A qualifying action on the immediately following UTC day increments the streak by 1.
 * - Missing one or more full UTC days resets the streak (to 0 on read, or 1 on the new activity).
 */

export interface PlayerStreakInfo {
  currentStreak: number;
  rawStreak: number;
  activeToday: boolean;
  lastActiveDate: string | null;
  timezonePolicy: 'UTC';
}

export interface ActivityStreakUpdate {
  dailyStreak: number;
  lastActiveDate: string;
  incremented: boolean;
  resetFromExpired: boolean;
}

const UTC_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Format a Date into a UTC YYYY-MM-DD key. */
export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Return the UTC YYYY-MM-DD key for `daysOffset` days relative to `date`. */
export function shiftUtcDateKey(dateKey: string, daysOffset: number): string | null {
  if (!UTC_DATE_RE.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const ts = Date.UTC(y, m - 1, d + daysOffset);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toISOString().slice(0, 10);
}

/**
 * Compute whole UTC calendar days between two YYYY-MM-DD date keys (`toKey - fromKey`).
 * Returns `null` if either date key is invalid.
 */
export function diffUtcCalendarDays(fromKey: string | null | undefined, toKey: string): number | null {
  if (!fromKey || !UTC_DATE_RE.test(fromKey) || !UTC_DATE_RE.test(toKey)) {
    return null;
  }
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromTs = Date.UTC(fy, fm - 1, fd);
  const toTs = Date.UTC(ty, tm - 1, td);
  if (!Number.isFinite(fromTs) || !Number.isFinite(toTs)) return null;
  return Math.round((toTs - fromTs) / 86_400_000);
}

/**
 * Evaluate the updated streak when a player completes a qualifying activity
 * (e.g. solving a CTF challenge, completing a lab/lesson, finishing a game match).
 */
export function evaluateActivityStreak(params: {
  currentStreak: number | null | undefined;
  lastActiveDate: string | null | undefined;
  now?: Date;
}): ActivityStreakUpdate {
  const today = getUtcDateKey(params.now ?? new Date());
  const safeCurrent = Math.max(0, Math.floor(Number(params.currentStreak ?? 0) || 0));
  const lastDate = typeof params.lastActiveDate === 'string' && UTC_DATE_RE.test(params.lastActiveDate)
    ? params.lastActiveDate
    : null;

  if (!lastDate || safeCurrent === 0) {
    return {
      dailyStreak: 1,
      lastActiveDate: today,
      incremented: true,
      resetFromExpired: false,
    };
  }

  const dayDiff = diffUtcCalendarDays(lastDate, today);

  // Same UTC day (or clock slightly behind stored date): keep existing streak.
  if (dayDiff !== null && dayDiff <= 0) {
    return {
      dailyStreak: Math.max(1, safeCurrent),
      lastActiveDate: lastDate > today ? lastDate : today,
      incremented: false,
      resetFromExpired: false,
    };
  }

  // Consecutive UTC day: increment streak.
  if (dayDiff === 1) {
    return {
      dailyStreak: safeCurrent + 1,
      lastActiveDate: today,
      incremented: true,
      resetFromExpired: false,
    };
  }

  // Missed at least one full UTC day: reset to 1 for today's activity.
  return {
    dailyStreak: 1,
    lastActiveDate: today,
    incremented: true,
    resetFromExpired: true,
  };
}

/**
 * Read-time streak evaluation.
 * If the player's last active date is older than yesterday (UTC), their live
 * effective streak has expired and reads as 0 (without falsely displaying a stale streak).
 */
export function getEffectiveStreakInfo(params: {
  dailyStreak: number | null | undefined;
  lastActiveDate: string | null | undefined;
  now?: Date;
}): PlayerStreakInfo {
  const today = getUtcDateKey(params.now ?? new Date());
  const rawStreak = Math.max(0, Math.floor(Number(params.dailyStreak ?? 0) || 0));
  const lastDate = typeof params.lastActiveDate === 'string' && UTC_DATE_RE.test(params.lastActiveDate)
    ? params.lastActiveDate
    : null;

  if (!lastDate || rawStreak === 0) {
    return {
      currentStreak: 0,
      rawStreak,
      activeToday: false,
      lastActiveDate: lastDate,
      timezonePolicy: 'UTC',
    };
  }

  const dayDiff = diffUtcCalendarDays(lastDate, today);
  if (dayDiff === null || dayDiff > 1) {
    return {
      currentStreak: 0,
      rawStreak,
      activeToday: false,
      lastActiveDate: lastDate,
      timezonePolicy: 'UTC',
    };
  }

  return {
    currentStreak: rawStreak,
    rawStreak,
    activeToday: dayDiff <= 0,
    lastActiveDate: lastDate,
    timezonePolicy: 'UTC',
  };
}
