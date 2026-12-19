/**
 * Pure security hardening helpers for Standard CTF and Cyber War route boundaries.
 * Framework-agnostic and fully unit-tested.
 */

export interface SolverRowInput {
  userId: number;
  username: string;
  displayName: string;
  profileVisibility?: string | null;
  pointsAwarded: number;
  createdAt: Date | string;
}

export interface SanitizedSolverRow {
  rank: number;
  userId: number;
  username: string;
  displayName: string;
  pointsAwarded: number;
  solvedAt: Date | string;
  isFirstBlood: boolean;
}

/**
 * Masks solver handles and display names for non-public profiles so challenge detail
 * views honor the same privacy boundary as the global CTF scoreboard.
 */
export function sanitizeChallengeSolverRows(
  rows: SolverRowInput[],
  helpers: {
    sanitizeHandle: (username: string, userId: number) => string;
    sanitizeDisplayName: (displayName: string, safeHandle: string, userId: number) => string;
  },
): SanitizedSolverRow[] {
  return rows.map((row, idx) => {
    const isPublic = (row.profileVisibility ?? 'public').toLowerCase() === 'public';
    if (!isPublic) {
      const anonymousHandle = `operator_${row.userId}`;
      return {
        rank: idx + 1,
        userId: row.userId,
        username: anonymousHandle,
        displayName: 'Private Operator',
        pointsAwarded: row.pointsAwarded,
        solvedAt: row.createdAt,
        isFirstBlood: idx === 0,
      };
    }
    const safeUsername = helpers.sanitizeHandle(row.username, row.userId);
    return {
      rank: idx + 1,
      userId: row.userId,
      username: safeUsername,
      displayName: helpers.sanitizeDisplayName(row.displayName, safeUsername, row.userId),
      pointsAwarded: row.pointsAwarded,
      solvedAt: row.createdAt,
      isFirstBlood: idx === 0,
    };
  });
}

/**
 * Removes sensitive flag verification material from a challenge record before returning
 * it from admin APIs (including nested objective hashes and flag templates).
 */
export function stripSensitiveChallengeSecrets<T extends Record<string, unknown>>(
  challenge: T | null | undefined,
): Record<string, unknown> | null {
  if (!challenge) return null;
  const copy: Record<string, unknown> = { ...challenge };
  delete copy.flagHash;
  delete copy.flag_hash;
  delete copy.flagTemplate;
  delete copy.flag_template;
  if (Array.isArray(copy.objectivesJson)) {
    copy.objectivesJson = copy.objectivesJson.map((obj) => {
      if (!obj || typeof obj !== 'object') return obj;
      const sanitizedObj = { ...(obj as Record<string, unknown>) };
      delete sanitizedObj.flagHash;
      delete sanitizedObj.flag_hash;
      return sanitizedObj;
    });
  }
  return copy;
}

/**
 * Determines whether a Standard CTF submission is permitted given external
 * isolation runner availability.
 */
export function evaluateStandardCtfIsolationGate(params: {
  requiresIsolationInfra: boolean;
  runnerConfigured: boolean;
}): { allowed: boolean; status: number; reason?: string } {
  if (params.requiresIsolationInfra && !params.runnerConfigured) {
    return {
      allowed: false,
      status: 503,
      reason:
        'Isolated target runner infrastructure is not configured on this deployment; submissions for live isolated challenges are safely paused.',
    };
  }
  return { allowed: true, status: 200 };
}

/**
 * Evaluates whether a Cyber War hint unlock caller satisfies competition membership,
 * lifecycle, and prerequisite checks.
 */
export function evaluateCyberWarHintAccess(params: {
  isStaff: boolean;
  hasRegistration: boolean;
  registrationStatus?: string | null;
  competitionHintsEnabled: boolean;
  challengePublished: boolean;
  challengeLifecycleState?: string | null;
  canSubmitWindow: boolean;
  windowReason?: string | null;
  prerequisitesMet: boolean;
  missingPrerequisiteTitle?: string | null;
}): { allowed: boolean; status: number; error?: string } {
  if (!params.competitionHintsEnabled) {
    return { allowed: false, status: 400, error: 'Hints are disabled for this event.' };
  }
  if (!params.isStaff) {
    if (!params.challengePublished || (params.challengeLifecycleState && params.challengeLifecycleState !== 'Published')) {
      return { allowed: false, status: 404, error: 'Challenge is not currently published.' };
    }
    if (!params.hasRegistration) {
      return { allowed: false, status: 403, error: 'Register for this competition before unlocking hints.' };
    }
    if (params.registrationStatus && ['suspended', 'disqualified', 'pending_approval'].includes(params.registrationStatus)) {
      return { allowed: false, status: 403, error: `Cannot unlock hints while registration status is ${params.registrationStatus}.` };
    }
    if (!params.canSubmitWindow) {
      return {
        allowed: false,
        status: 403,
        error: params.windowReason || 'Hints can only be unlocked during the active competition window.',
      };
    }
    if (!params.prerequisitesMet) {
      return {
        allowed: false,
        status: 403,
        error: params.missingPrerequisiteTitle
          ? `Solve "${params.missingPrerequisiteTitle}" first to unlock hints for this challenge.`
          : 'Complete prerequisite challenges before unlocking hints.',
      };
    }
  }
  return { allowed: true, status: 200 };
}
