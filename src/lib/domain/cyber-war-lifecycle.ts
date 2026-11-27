export const COMPETITION_LIFECYCLE_STATES = [
  'Draft',
  'Testing',
  'Scheduled',
  'Ready',
  'Registration Open',
  'Live',
  'Paused',
  'Emergency',
  'Ended',
  'Under Review',
  'Completed',
  'Archived',
] as const;

export type CompetitionLifecycleState = (typeof COMPETITION_LIFECYCLE_STATES)[number];

export const REGISTRATION_STATUSES = [
  'hidden',
  'scheduled',
  'open',
  'closed',
  'reopened',
] as const;

export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const DEFAULT_EVENT_TIMEZONE = 'Asia/Kolkata';

export type RegistrationFieldPolicy = 'required' | 'optional' | 'disabled';

export interface CyberWarCustomRegistrationField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'checkbox';
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export interface CyberWarRegistrationConfig {
  fields: {
    fullName: RegistrationFieldPolicy;
    institution: RegistrationFieldPolicy;
    studentId: RegistrationFieldPolicy;
    academicCourseYear: RegistrationFieldPolicy;
    email: RegistrationFieldPolicy;
  };
  requireRoomCode: boolean;
  customFields: CyberWarCustomRegistrationField[];
}

export const DEFAULT_REGISTRATION_CONFIG: CyberWarRegistrationConfig = {
  fields: {
    fullName: 'required',
    institution: 'required',
    studentId: 'optional',
    academicCourseYear: 'optional',
    email: 'required',
  },
  requireRoomCode: true,
  customFields: [],
};

export const RETENTION_MIN_DAYS = 7;
export const RETENTION_MIN_MS = RETENTION_MIN_DAYS * 24 * 60 * 60 * 1000;

const ALLOWED_LIFECYCLE_TRANSITIONS: Record<CompetitionLifecycleState, CompetitionLifecycleState[]> = {
  Draft: ['Testing', 'Scheduled', 'Ready', 'Registration Open', 'Archived'],
  Testing: ['Draft', 'Scheduled', 'Ready', 'Registration Open', 'Archived'],
  Scheduled: ['Draft', 'Testing', 'Ready', 'Registration Open', 'Live', 'Paused', 'Ended', 'Archived'],
  Ready: ['Draft', 'Testing', 'Scheduled', 'Registration Open', 'Live', 'Paused', 'Ended', 'Archived'],
  'Registration Open': ['Scheduled', 'Ready', 'Testing', 'Live', 'Paused', 'Emergency', 'Ended', 'Archived'],
  Live: ['Paused', 'Emergency', 'Ended', 'Under Review', 'Completed'],
  Paused: ['Live', 'Emergency', 'Ended', 'Under Review', 'Completed'],
  Emergency: ['Paused', 'Live', 'Ended', 'Under Review', 'Completed'],
  Ended: ['Under Review', 'Completed', 'Archived'],
  'Under Review': ['Completed', 'Archived'],
  Completed: ['Under Review', 'Archived'],
  Archived: [],
};

export function validateCompetitionLifecycleTransition(params: {
  currentState: string;
  targetState: CompetitionLifecycleState;
}): { allowed: boolean; reason?: string } {
  const current = params.currentState as CompetitionLifecycleState;
  if (!COMPETITION_LIFECYCLE_STATES.includes(current)) {
    return { allowed: true };
  }
  if (current === params.targetState) {
    return { allowed: true };
  }
  const allowedNext = ALLOWED_LIFECYCLE_TRANSITIONS[current] ?? [];
  if (!allowedNext.includes(params.targetState)) {
    return {
      allowed: false,
      reason: `Invalid competition lifecycle transition from ${current} to ${params.targetState}.`,
    };
  }
  return { allowed: true };
}

export interface CompetitionValidationItem {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
}

export function buildCompetitionValidationChecklist(input: {
  name: string;
  participationMode: string;
  startsAt: Date | string;
  endsAt: Date | string;
  hasActiveRoomCode: boolean;
  publishedChallengeCount: number;
  speedBonusDisabled: boolean;
  rulesText: string;
}): { readyToPublish: boolean; items: CompetitionValidationItem[] } {
  const startMs = new Date(input.startsAt).getTime();
  const endMs = new Date(input.endsAt).getTime();

  const items: CompetitionValidationItem[] = [
    {
      key: 'basic_info',
      label: 'Event Title & Schedule Window',
      ok: Boolean(input.name.trim()) && Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs,
      detail:
        Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs
          ? `${input.name} window validated.`
          : 'Event name and valid start/end timestamps are required.',
    },
    {
      key: 'solo_mode',
      label: 'Individual / Solo Participation Mode',
      ok: input.participationMode === 'solo_only',
      detail:
        input.participationMode === 'solo_only'
          ? 'Team participation & Team Codes are strictly disabled.'
          : 'CYBER WAR events require participationMode = solo_only.',
    },
    {
      key: 'room_code',
      label: 'Super Admin Room Code Active',
      ok: input.hasActiveRoomCode,
      detail: input.hasActiveRoomCode
        ? 'Active competition Room Code provisioned.'
        : 'At least one active Room Code managed by Super Admin is required.',
    },
    {
      key: 'challenges',
      label: 'Verified Challenges Ready',
      ok: input.publishedChallengeCount >= 1,
      detail:
        input.publishedChallengeCount >= 1
          ? `${input.publishedChallengeCount} approved/published challenge(s) assigned.`
          : 'Assign at least 1 human-verified and test-passed challenge.',
    },
    {
      key: 'scoring_fairness',
      label: 'Scoring Integrity (No Speed Bonus)',
      ok: input.speedBonusDisabled === true,
      detail: input.speedBonusDisabled
        ? 'Speed bonus disabled; 6-tier deterministic tie-breaker active.'
        : 'Speed bonus must be disabled for CYBER WAR scoring integrity.',
    },
    {
      key: 'governance',
      label: 'Published Rules & Data-Collection Notice',
      ok: input.rulesText.trim().length >= 20,
      detail:
        input.rulesText.trim().length >= 20
          ? 'Competition rules and telemetry transparency notice present.'
          : 'Competition rules must be documented before publishing.',
    },
  ];

  return {
    readyToPublish: items.every((i) => i.ok),
    items,
  };
}

export function computeVersionDiff(
  prevSnapshot: Record<string, unknown>,
  nextSnapshot: Record<string, unknown>,
): Array<{ field: string; before: unknown; after: unknown }> {
  const keys = new Set([...Object.keys(prevSnapshot), ...Object.keys(nextSnapshot)]);
  const diffs: Array<{ field: string; before: unknown; after: unknown }> = [];
  for (const key of Array.from(keys).sort()) {
    const a = prevSnapshot[key];
    const b = nextSnapshot[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diffs.push({ field: key, before: a ?? null, after: b ?? null });
    }
  }
  return diffs;
}

export interface SeparatedPlayerTimeMetrics {
  totalCompetitionElapsedMs: number;
  measuredActiveMs: number;
  challengeTimes: Array<{
    challengeId: number;
    openedAt: string;
    solvedAt: string | null;
    challengeElapsedMs: number;
  }>;
  submissionIntervalsMs: number[];
}

export function computeParticipantTimeMetrics(params: {
  competitionStartsAt: Date | string;
  competitionEndsAt: Date | string;
  now?: Date;
  measuredActiveMs: number;
  instances: Array<{ challengeId: number; openedAt: Date | string; solvedAt: Date | string | null }>;
  submissionTimestamps: Array<Date | string>;
}): SeparatedPlayerTimeMetrics {
  const nowMs = (params.now ?? new Date()).getTime();
  const startMs = new Date(params.competitionStartsAt).getTime();
  const endMs = new Date(params.competitionEndsAt).getTime();

  const totalCompetitionElapsedMs =
    Number.isFinite(startMs) && nowMs > startMs
      ? Math.min(nowMs - startMs, Number.isFinite(endMs) && endMs > startMs ? endMs - startMs : nowMs - startMs)
      : 0;

  const challengeTimes = params.instances.map((inst) => {
    const openMs = new Date(inst.openedAt).getTime();
    const stopMs = inst.solvedAt ? new Date(inst.solvedAt).getTime() : nowMs;
    const elapsed = Number.isFinite(openMs) && stopMs > openMs ? stopMs - openMs : 0;
    return {
      challengeId: inst.challengeId,
      openedAt: new Date(openMs).toISOString(),
      solvedAt: inst.solvedAt ? new Date(inst.solvedAt).toISOString() : null,
      challengeElapsedMs: elapsed,
    };
  });

  const sortedSubs = params.submissionTimestamps
    .map((t) => new Date(t).getTime())
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);

  const submissionIntervalsMs: number[] = [];
  for (let i = 1; i < sortedSubs.length; i++) {
    submissionIntervalsMs.push(Math.max(0, sortedSubs[i] - sortedSubs[i - 1]));
  }

  return {
    totalCompetitionElapsedMs: Math.max(0, totalCompetitionElapsedMs),
    measuredActiveMs: Math.max(0, Math.round(params.measuredActiveMs)),
    challengeTimes,
    submissionIntervalsMs,
  };
}

export interface RetentionCleanupEvaluation {
  eligible: boolean;
  blockingReasons: string[];
  retentionEndsAt: string | null;
  preservedCategories: string[];
  deletableCategories: string[];
}

export function evaluateRetentionCleanupEligibility(params: {
  lifecycleState: string;
  endsAt: Date | string;
  scoresFrozenAt: Date | string | null;
  openDisputesCount: number;
  legalHoldCount: number;
  now?: Date;
}): RetentionCleanupEvaluation {
  const nowMs = (params.now ?? new Date()).getTime();
  const endMs = new Date(params.endsAt).getTime();
  const retentionEndsMs = Number.isFinite(endMs) ? endMs + RETENTION_MIN_MS : Number.MAX_SAFE_INTEGER;
  const retentionEndsAt = Number.isFinite(endMs) ? new Date(retentionEndsMs).toISOString() : null;

  const blockingReasons: string[] = [];

  if (params.lifecycleState !== 'Completed' && params.lifecycleState !== 'Archived') {
    blockingReasons.push(`Competition must be Completed or Archived (currently ${params.lifecycleState}).`);
  }
  if (!params.scoresFrozenAt) {
    blockingReasons.push('Final competition scores and standings have not been frozen yet.');
  }
  if (nowMs < retentionEndsMs) {
    blockingReasons.push(
      `7-day post-event retention window has not elapsed yet (unlocks ${retentionEndsAt}).`,
    );
  }
  if (params.openDisputesCount > 0) {
    blockingReasons.push(`${params.openDisputesCount} unresolved incident/dispute case(s) block cleanup.`);
  }
  if (params.legalHoldCount > 0) {
    blockingReasons.push(`${params.legalHoldCount} legal hold(s) protect operational evidence from deletion.`);
  }

  return {
    eligible: blockingReasons.length === 0,
    blockingReasons,
    retentionEndsAt,
    preservedCategories: [
      'Final official leaderboard & ranks',
      'Competition score ledger events',
      'Verified challenge solve & submission verification records',
      'Audit logs, incident resolutions, and approved reports',
    ],
    deletableCategories: [
      'Temporary per-participant challenge instance evidence payloads',
      'Stale runtime scratch/instance seeds (after solves finalized)',
    ],
  };
}

export interface CompetitionAccessWindowState {
  serverNow: string;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string | null;
  registrationDeadline: string | null;
  timezone: string;
  registrationStatus: RegistrationStatus;
  registrationBadgeLabel: string;
  isBeforeStart: boolean;
  isPastDeadline: boolean;
  isRegistrationNotOpenYet: boolean;
  isRegistrationClosed: boolean;
  isPausedOrEmergency: boolean;
  canRegister: boolean;
  canSubmitFlags: boolean;
  canSaveProgress: boolean;
  submissionBlockReason: string | null;
  registrationBlockReason: string | null;
}

export function normalizeRegistrationStatus(
  rawStatus: string | null | undefined,
  registrationOpenFallback: boolean,
): RegistrationStatus {
  const cleaned = (rawStatus || '').trim().toLowerCase();
  if ((REGISTRATION_STATUSES as readonly string[]).includes(cleaned)) {
    return cleaned as RegistrationStatus;
  }
  return registrationOpenFallback ? 'open' : 'closed';
}

export function resolveRegistrationStatusBadge(status: RegistrationStatus): {
  status: RegistrationStatus;
  label: string;
  acceptingRegistrations: boolean;
} {
  switch (status) {
    case 'hidden':
      return { status, label: 'Hidden / Not Published', acceptingRegistrations: false };
    case 'scheduled':
      return { status, label: 'Registration Scheduled', acceptingRegistrations: false };
    case 'open':
      return { status, label: 'Registration Open', acceptingRegistrations: true };
    case 'reopened':
      return { status, label: 'Registration Reopened', acceptingRegistrations: true };
    case 'closed':
      return { status, label: 'Registration Closed', acceptingRegistrations: false };
  }
}

export function isEventVisibleToParticipant(params: {
  registrationStatus: string | null | undefined;
  registrationOpen: boolean;
  lifecycleState?: string;
  isRegisteredParticipant?: boolean;
  isStaff?: boolean;
}): boolean {
  if (params.isStaff) return true;
  const regStatus = normalizeRegistrationStatus(params.registrationStatus, params.registrationOpen);
  if (regStatus === 'hidden') return false;
  if (params.isRegisteredParticipant) return true;
  if (regStatus === 'scheduled') return false;
  return regStatus === 'open' || regStatus === 'reopened' || regStatus === 'closed';
}

export function evaluateCompetitionAccessWindow(params: {
  startsAt: Date | string;
  endsAt: Date | string;
  registrationOpensAt?: Date | string | null;
  registrationDeadline?: Date | string | null;
  timezone?: string;
  registrationOpen: boolean;
  registrationStatus?: string | null;
  manualRegOverride?: boolean;
  lifecycleState: string;
  status?: string;
  archivedAt?: Date | string | null;
  submissionsDisabled?: boolean;
  isStaff?: boolean;
  now?: Date;
}): CompetitionAccessWindowState {
  const nowDate = params.now ?? new Date();
  const nowMs = nowDate.getTime();
  const startDate = new Date(params.startsAt);
  const endDate = new Date(params.endsAt);
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();
  const regOpenDate = params.registrationOpensAt ? new Date(params.registrationOpensAt) : null;
  const regDeadlineDate = params.registrationDeadline ? new Date(params.registrationDeadline) : null;

  const regStatus = normalizeRegistrationStatus(params.registrationStatus, params.registrationOpen);
  const regBadge = resolveRegistrationStatusBadge(regStatus);
  const manualReopenActive = Boolean(params.manualRegOverride) && (regStatus === 'open' || regStatus === 'reopened');

  const isBeforeStart = Number.isFinite(startMs) && nowMs < startMs;
  const isCompletedOrArchived =
    Boolean(params.archivedAt) ||
    params.lifecycleState === 'Ended' ||
    params.lifecycleState === 'Completed' ||
    params.lifecycleState === 'Archived';
  const isPastDeadline = isCompletedOrArchived || (Number.isFinite(endMs) && nowMs > endMs);
  const isPausedOrEmergency = ['Paused', 'Emergency', 'Under Review'].includes(params.lifecycleState);

  const isRegistrationNotOpenYet =
    !manualReopenActive &&
    (regStatus === 'scheduled' ||
      (Boolean(regOpenDate) && Number.isFinite(regOpenDate!.getTime()) && nowMs < regOpenDate!.getTime()));
  const isRegistrationDeadlinePassed =
    !manualReopenActive &&
    Boolean(regDeadlineDate) &&
    Number.isFinite(regDeadlineDate!.getTime()) &&
    nowMs > regDeadlineDate!.getTime();

  const isRegistrationClosed =
    regStatus === 'hidden' ||
    regStatus === 'closed' ||
    !params.registrationOpen ||
    isCompletedOrArchived ||
    isPastDeadline ||
    isRegistrationDeadlinePassed;

  let registrationBlockReason: string | null = null;
  if (regStatus === 'hidden') {
    registrationBlockReason = 'This event is not published for participant registration.';
  } else if (isCompletedOrArchived || isPastDeadline) {
    registrationBlockReason = 'Competition has ended; registration is closed.';
  } else if (regStatus === 'closed' || !params.registrationOpen) {
    registrationBlockReason = 'Registration for this solo event is currently closed.';
  } else if (isRegistrationNotOpenYet && regOpenDate) {
    registrationBlockReason = `Registration opens on ${regOpenDate.toISOString()}.`;
  } else if (isRegistrationNotOpenYet) {
    registrationBlockReason = 'Registration has not opened yet.';
  } else if (isRegistrationDeadlinePassed && regDeadlineDate) {
    registrationBlockReason = `Registration closed at deadline ${regDeadlineDate.toISOString()}.`;
  }

  let submissionBlockReason: string | null = null;
  const staffOverride = Boolean(params.isStaff);

  if (params.submissionsDisabled && !staffOverride) {
    submissionBlockReason = 'Flag submissions are currently disabled by Control Room.';
  } else if (isPastDeadline) {
    submissionBlockReason = 'Official competition deadline has passed; late submissions are not accepted.';
  } else if (isPausedOrEmergency && !staffOverride) {
    submissionBlockReason = `Submissions are paused while competition state is "${params.lifecycleState}".`;
  } else if (
    !staffOverride &&
    !['Live', 'Testing', 'Registration Open'].includes(params.lifecycleState) &&
    params.status !== 'active'
  ) {
    submissionBlockReason = `Submissions are paused while competition state is "${params.lifecycleState}".`;
  }

  const canRegister = !isRegistrationNotOpenYet && !isRegistrationClosed;
  const canSubmitFlags = submissionBlockReason === null;
  const canSaveProgress = !isPastDeadline && (!isPausedOrEmergency || staffOverride);

  return {
    serverNow: nowDate.toISOString(),
    startsAt: Number.isFinite(startMs) ? startDate.toISOString() : nowDate.toISOString(),
    endsAt: Number.isFinite(endMs) ? endDate.toISOString() : nowDate.toISOString(),
    registrationOpensAt:
      regOpenDate && Number.isFinite(regOpenDate.getTime()) ? regOpenDate.toISOString() : null,
    registrationDeadline:
      regDeadlineDate && Number.isFinite(regDeadlineDate.getTime()) ? regDeadlineDate.toISOString() : null,
    timezone: params.timezone || 'UTC',
    registrationStatus: regStatus,
    registrationBadgeLabel: isPastDeadline && regStatus !== 'hidden' ? 'Registration Closed' : regBadge.label,
    isBeforeStart,
    isPastDeadline,
    isRegistrationNotOpenYet,
    isRegistrationClosed,
    isPausedOrEmergency,
    canRegister,
    canSubmitFlags,
    canSaveProgress,
    submissionBlockReason,
    registrationBlockReason,
  };
}

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export interface ScheduleUpdateValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  requiresConfirmation: boolean;
  requiresReason: boolean;
  requiresExpiredReopenConfirmation: boolean;
  normalized: {
    startsAt: string;
    endsAt: string;
    registrationOpensAt: string | null;
    registrationDeadline: string | null;
    timezone: string;
    durationMinutes: number;
  } | null;
}

export function validateCompetitionScheduleUpdate(params: {
  current: {
    lifecycleState: string;
    startsAt: Date | string;
    endsAt: Date | string;
    registrationOpensAt?: Date | string | null;
    registrationDeadline?: Date | string | null;
    timezone?: string;
  };
  proposed: {
    startsAt: Date | string;
    endsAt: Date | string;
    registrationOpensAt?: Date | string | null;
    registrationDeadline?: Date | string | null;
    timezone?: string;
  };
  reason?: string;
  confirmed?: boolean;
  confirmExpiredReopen?: boolean;
  hasScheduledOrPublishedChallenges?: boolean;
  registeredCount?: number;
  now?: Date;
}): ScheduleUpdateValidationResult {
  const nowDate = params.now ?? new Date();
  const nowMs = nowDate.getTime();
  const errors: string[] = [];
  const warnings: string[] = [];

  const startDate = new Date(params.proposed.startsAt);
  const endDate = new Date(params.proposed.endsAt);
  const regOpenDate = params.proposed.registrationOpensAt
    ? new Date(params.proposed.registrationOpensAt)
    : null;
  const regCloseDate = params.proposed.registrationDeadline
    ? new Date(params.proposed.registrationDeadline)
    : null;
  const timezone = (params.proposed.timezone || params.current.timezone || 'UTC').trim();

  if (Number.isNaN(startDate.getTime())) {
    errors.push('Invalid competition start date/time.');
  }
  if (Number.isNaN(endDate.getTime())) {
    errors.push('Invalid competition end date/time.');
  }
  if (regOpenDate && Number.isNaN(regOpenDate.getTime())) {
    errors.push('Invalid registration opening date/time.');
  }
  if (regCloseDate && Number.isNaN(regCloseDate.getTime())) {
    errors.push('Invalid registration closing date/time.');
  }
  if (!isValidIanaTimezone(timezone)) {
    errors.push(`Unsupported timezone "${timezone}". Use a valid IANA timezone (e.g. UTC, Asia/Kolkata, America/New_York).`);
  }

  const datesValid = !Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime());
  if (datesValid) {
    if (endDate.getTime() <= startDate.getTime()) {
      errors.push('Competition end date/time must be strictly after start date/time.');
    }
    if (regOpenDate && !Number.isNaN(regOpenDate.getTime())) {
      if (regCloseDate && !Number.isNaN(regCloseDate.getTime()) && regCloseDate.getTime() <= regOpenDate.getTime()) {
        errors.push('Registration closing date/time must be strictly after registration opening date/time.');
      }
      if (regOpenDate.getTime() >= endDate.getTime()) {
        errors.push('Registration opening date/time cannot be at or after competition end time.');
      }
    }
  }

  const state = params.current.lifecycleState;
  const isCompletedOrArchived = state === 'Completed' || state === 'Archived';
  const currentEndMs = new Date(params.current.endsAt).getTime();
  const wasAlreadyExpired = isCompletedOrArchived || (Number.isFinite(currentEndMs) && currentEndMs < nowMs);
  const requiresExpiredReopenConfirmation =
    wasAlreadyExpired && Number.isFinite(endDate.getTime()) && endDate.getTime() > nowMs;

  if (requiresExpiredReopenConfirmation && !params.confirmExpiredReopen) {
    errors.push(
      `This event (${state}) has already ended/expired; extending the end time into the future requires explicit expired-event reactivation confirmation.`,
    );
  }

  if (errors.length === 0) {
    if (regCloseDate && regCloseDate.getTime() > endDate.getTime()) {
      warnings.push('Registration closing deadline is after the competition end time.');
    } else if (regCloseDate && regCloseDate.getTime() > startDate.getTime()) {
      warnings.push('Registration remains open after the competition start time (late join active).');
    }
    if (state === 'Live' && endDate.getTime() <= nowMs) {
      warnings.push('Moving end date/time into the past on a Live event will immediately expire participant submissions.');
    }
    if (params.hasScheduledOrPublishedChallenges && (params.registeredCount ?? 0) > 0) {
      warnings.push(
        `Event has ${params.registeredCount} registered solo competitor(s) and published challenges; updating schedule will notify participants and staff.`,
      );
    }
  }

  const isPublishedOrActive = [
    'Scheduled',
    'Registration Open',
    'Live',
    'Paused',
    'Emergency',
    'Under Review',
  ].includes(state);

  const requiresConfirmation =
    isPublishedOrActive || (params.registeredCount ?? 0) > 0 || warnings.length > 0;
  const requiresReason = isPublishedOrActive || (params.registeredCount ?? 0) > 0;
  const cleanReason = (params.reason ?? '').trim();

  if (errors.length === 0) {
    if (requiresReason && cleanReason.length < 5) {
      errors.push('A schedule change reason (minimum 5 characters) is required after event publication or registration.');
    }
    if (requiresConfirmation && !params.confirmed) {
      errors.push('Explicit confirmation is required before applying schedule changes to an active/published competition.');
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    requiresConfirmation,
    requiresReason,
    requiresExpiredReopenConfirmation,
    normalized:
      errors.length === 0 || Number.isFinite(startDate.getTime()) && Number.isFinite(endDate.getTime())
        ? {
            startsAt: startDate.toISOString(),
            endsAt: endDate.toISOString(),
            registrationOpensAt: regOpenDate && Number.isFinite(regOpenDate.getTime()) ? regOpenDate.toISOString() : null,
            registrationDeadline: regCloseDate && Number.isFinite(regCloseDate.getTime()) ? regCloseDate.toISOString() : null,
            timezone,
            durationMinutes: Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 60_000)),
          }
        : null,
  };
}

export function mergeIdempotentProgressCheckpoint(params: {
  serverSeq: number;
  clientSeq: number;
  serverDraft: string;
  clientDraft?: string;
  serverNotes: string;
  clientNotes?: string;
  serverCheckpoint: Record<string, unknown>;
  clientCheckpoint?: Record<string, unknown>;
  serverSolved: boolean;
}): {
  accepted: boolean;
  staleIgnored: boolean;
  nextSeq: number;
  mergedDraft: string;
  mergedNotes: string;
  mergedCheckpoint: Record<string, unknown>;
} {
  const safeClientSeq = Number.isFinite(params.clientSeq) ? Math.max(0, Math.round(params.clientSeq)) : 0;
  const safeServerSeq = Number.isFinite(params.serverSeq) ? Math.max(0, Math.round(params.serverSeq)) : 0;

  if (safeClientSeq > 0 && safeClientSeq < safeServerSeq) {
    return {
      accepted: false,
      staleIgnored: true,
      nextSeq: safeServerSeq,
      mergedDraft: params.serverDraft,
      mergedNotes: params.serverNotes,
      mergedCheckpoint: params.serverCheckpoint,
    };
  }

  const nextSeq = Math.max(safeServerSeq, safeClientSeq) + (safeClientSeq === safeServerSeq ? 1 : 0);
  return {
    accepted: true,
    staleIgnored: false,
    nextSeq,
    mergedDraft: params.serverSolved
      ? params.serverDraft
      : typeof params.clientDraft === 'string'
        ? params.clientDraft.slice(0, 500)
        : params.serverDraft,
    mergedNotes:
      typeof params.clientNotes === 'string'
        ? params.clientNotes.slice(0, 4000)
        : params.serverNotes,
    mergedCheckpoint:
      params.clientCheckpoint && typeof params.clientCheckpoint === 'object'
        ? { ...params.serverCheckpoint, ...params.clientCheckpoint }
        : params.serverCheckpoint,
  };
}

function resolveValidTimezone(tz?: string | null): string {
  const candidate = (tz || 'UTC').trim();
  return isValidIanaTimezone(candidate) ? candidate : 'UTC';
}

export function toDatetimeLocalInTimezone(
  iso: Date | string | null | undefined,
  timezone?: string | null,
): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const tz = resolveValidTimezone(timezone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function fromDatetimeLocalInTimezone(
  localValue: string,
  timezone?: string | null,
): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const [, y, m, d, hh, mm, ss = '00'] = match;
  const tz = resolveValidTimezone(timezone);
  const targetUtcGuess = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));

  const formatPartsAsUtcMs = (ms: number): number => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(ms));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  };

  let candidateMs = targetUtcGuess;
  for (let i = 0; i < 3; i += 1) {
    const renderedMs = formatPartsAsUtcMs(candidateMs);
    const diff = targetUtcGuess - renderedMs;
    if (diff === 0) break;
    candidateMs += diff;
  }
  return new Date(candidateMs).toISOString();
}

export function formatScheduleTimestamp(
  iso: Date | string | null | undefined,
  timezone?: string | null,
): string {
  if (!iso) return 'Not set';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  const tz = resolveValidTimezone(timezone);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  }).format(date);
}

export function normalizeRegistrationConfig(
  raw: Partial<CyberWarRegistrationConfig> | null | undefined,
): CyberWarRegistrationConfig {
  const validPolicy = (p: unknown, fallback: RegistrationFieldPolicy): RegistrationFieldPolicy =>
    p === 'required' || p === 'optional' || p === 'disabled' ? p : fallback;

  const rawFields = (raw?.fields ?? {}) as Partial<CyberWarRegistrationConfig['fields']>;
  const customFields = Array.isArray(raw?.customFields)
    ? raw!.customFields
        .filter((f) => f && typeof f.id === 'string' && typeof f.label === 'string' && f.label.trim().length > 0)
        .slice(0, 12)
        .map((f) => ({
          id: f.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40),
          label: f.label.trim().slice(0, 80),
          type: (f.type === 'select' || f.type === 'checkbox' ? f.type : 'text') as 'text' | 'select' | 'checkbox',
          required: Boolean(f.required),
          placeholder: typeof f.placeholder === 'string' ? f.placeholder.trim().slice(0, 120) : undefined,
          options:
            f.type === 'select' && Array.isArray(f.options)
              ? f.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 20)
              : undefined,
        }))
    : [];

  return {
    fields: {
      fullName: validPolicy(rawFields.fullName, DEFAULT_REGISTRATION_CONFIG.fields.fullName),
      institution: validPolicy(rawFields.institution, DEFAULT_REGISTRATION_CONFIG.fields.institution),
      studentId: validPolicy(rawFields.studentId, DEFAULT_REGISTRATION_CONFIG.fields.studentId),
      academicCourseYear: validPolicy(
        rawFields.academicCourseYear,
        DEFAULT_REGISTRATION_CONFIG.fields.academicCourseYear,
      ),
      email: validPolicy(rawFields.email, DEFAULT_REGISTRATION_CONFIG.fields.email),
    },
    requireRoomCode: raw?.requireRoomCode !== false,
    customFields,
  };
}

export interface RegistrationSubmissionValidation {
  ok: boolean;
  errors: string[];
  sanitized: {
    fullName: string;
    institution: string;
    studentId: string;
    academicCourseYear: string;
    contactEmail: string;
    roomCode: string;
    customDetails: Record<string, string | boolean>;
  };
}

export function validateRegistrationSubmission(params: {
  config: CyberWarRegistrationConfig;
  verifiedEmail: string;
  input: {
    roomCode?: string;
    teamCode?: string;
    fullName?: string;
    institution?: string;
    studentId?: string;
    academicCourseYear?: string;
    contactEmail?: string;
    customDetails?: Record<string, unknown>;
    rulesAccepted?: boolean;
    dataCollectionNoticeAccepted?: boolean;
  };
}): RegistrationSubmissionValidation {
  const errors: string[] = [];
  const cfg = normalizeRegistrationConfig(params.config);
  const inp = params.input || {};

  if (inp.teamCode && String(inp.teamCode).trim()) {
    errors.push('CYBER WAR is strictly Individual / Solo only. Team Codes are disabled.');
  }

  const roomCode = String(inp.roomCode || '').trim().toUpperCase();
  if (cfg.requireRoomCode && !roomCode) {
    errors.push('Official Super Admin Room Code is required to register.');
  }

  const fullName = String(inp.fullName || '').trim().slice(0, 120);
  const institution = String(inp.institution || '').trim().slice(0, 160);
  const studentId = String(inp.studentId || '').trim().slice(0, 80);
  const academicCourseYear = String(inp.academicCourseYear || '').trim().slice(0, 80);
  const rawEmail = String(inp.contactEmail || params.verifiedEmail || '').trim().slice(0, 160);

  if (cfg.fields.fullName === 'required' && fullName.length < 2) {
    errors.push('Full name is required (at least 2 characters).');
  }
  if (cfg.fields.institution === 'required' && institution.length < 2) {
    errors.push('Campus / University / Institution is required.');
  }
  if (cfg.fields.studentId === 'required' && studentId.length < 2) {
    errors.push('Student ID / Enrollment number is required.');
  }
  if (cfg.fields.academicCourseYear === 'required' && academicCourseYear.length < 2) {
    errors.push('Academic year / course is required.');
  }
  if (cfg.fields.email !== 'disabled') {
    if (cfg.fields.email === 'required' && !rawEmail) {
      errors.push('Email address is required.');
    } else if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      errors.push('Enter a valid email address.');
    }
  }

  const customDetails: Record<string, string | boolean> = {};
  const rawCustom = inp.customDetails && typeof inp.customDetails === 'object' ? inp.customDetails : {};
  for (const field of cfg.customFields) {
    const val = rawCustom[field.id];
    if (field.type === 'checkbox') {
      const checked = Boolean(val);
      if (field.required && !checked) {
        errors.push(`"${field.label}" must be confirmed.`);
      }
      customDetails[field.id] = checked;
    } else if (field.type === 'select') {
      const str = String(val ?? '').trim().slice(0, 120);
      if (field.required && !str) {
        errors.push(`"${field.label}" is required.`);
      } else if (str && field.options && field.options.length > 0 && !field.options.includes(str)) {
        errors.push(`Invalid option selected for "${field.label}".`);
      }
      if (str) customDetails[field.id] = str;
    } else {
      const str = String(val ?? '').trim().slice(0, 200);
      if (field.required && !str) {
        errors.push(`"${field.label}" is required.`);
      }
      if (str) customDetails[field.id] = str;
    }
  }

  if (!inp.rulesAccepted) {
    errors.push('You must read and accept the official CYBER WAR rules before registering.');
  }
  if (!inp.dataCollectionNoticeAccepted) {
    errors.push('You must acknowledge the official data-collection & fairness monitoring notice.');
  }

  return {
    ok: errors.length === 0,
    errors,
    sanitized: {
      fullName: cfg.fields.fullName === 'disabled' ? '' : fullName,
      institution: cfg.fields.institution === 'disabled' ? '' : institution,
      studentId: cfg.fields.studentId === 'disabled' ? '' : studentId,
      academicCourseYear: cfg.fields.academicCourseYear === 'disabled' ? '' : academicCourseYear,
      contactEmail: cfg.fields.email === 'disabled' ? params.verifiedEmail : rawEmail || params.verifiedEmail,
      roomCode,
      customDetails,
    },
  };
}

export interface AutoReconciliationEvent {
  key: string;
  type:
    | 'registration_auto_opened'
    | 'registration_auto_closed'
    | 'competition_auto_started'
    | 'competition_auto_ended';
  title: string;
  body: string;
  priority: 'info' | 'warning';
}

export interface ScheduleReconciliationResult {
  changed: boolean;
  nextRegistrationStatus: RegistrationStatus;
  nextRegistrationOpen: boolean;
  nextLifecycleState: CompetitionLifecycleState;
  nextStatus: string;
  nextSubmissionsDisabled: boolean;
  events: AutoReconciliationEvent[];
}

/**
 * Deterministic server-side scheduler & startup reconciliation logic.
 * Enforces manual override precedence and never auto-restarts manually ended events.
 */
export function reconcileEventScheduleAndOverrides(params: {
  id: number;
  name: string;
  timezone?: string | null;
  registrationStatus: string | null | undefined;
  registrationOpen: boolean;
  registrationOpensAt: Date | string | null | undefined;
  registrationDeadline: Date | string | null | undefined;
  lifecycleState: string;
  status: string;
  submissionsDisabled: boolean;
  startsAt: Date | string;
  endsAt: Date | string;
  manualRegOverride: boolean;
  manualLifecycleOverride: boolean;
  manuallyEndedAt: Date | string | null | undefined;
  now?: Date;
}): ScheduleReconciliationResult {
  const nowDate = params.now ?? new Date();
  const nowMs = nowDate.getTime();
  const tz = resolveValidTimezone(params.timezone || DEFAULT_EVENT_TIMEZONE);

  const startMs = new Date(params.startsAt).getTime();
  const endMs = new Date(params.endsAt).getTime();
  const regOpenMs = params.registrationOpensAt ? new Date(params.registrationOpensAt).getTime() : NaN;
  const regCloseMs = params.registrationDeadline ? new Date(params.registrationDeadline).getTime() : NaN;

  let nextRegistrationStatus = normalizeRegistrationStatus(params.registrationStatus, params.registrationOpen);
  let nextRegistrationOpen = nextRegistrationStatus === 'open' || nextRegistrationStatus === 'reopened';
  let nextLifecycleState = (COMPETITION_LIFECYCLE_STATES.includes(params.lifecycleState as CompetitionLifecycleState)
    ? params.lifecycleState
    : 'Scheduled') as CompetitionLifecycleState;
  let nextStatus = params.status;
  let nextSubmissionsDisabled = Boolean(params.submissionsDisabled);
  const events: AutoReconciliationEvent[] = [];

  const isTerminalLifecycle =
    Boolean(params.manuallyEndedAt) ||
    ['Ended', 'Completed', 'Archived'].includes(nextLifecycleState);

  // 1. Automatic registration transitions (only when Super Admin has NOT set a manual registration override)
  if (!params.manualRegOverride) {
    if (nextRegistrationStatus === 'scheduled' && Number.isFinite(regOpenMs) && nowMs >= regOpenMs) {
      const regAlreadyClosed =
        isTerminalLifecycle ||
        (Number.isFinite(regCloseMs) && nowMs >= regCloseMs) ||
        (Number.isFinite(endMs) && nowMs >= endMs);

      if (regAlreadyClosed) {
        nextRegistrationStatus = 'closed';
        nextRegistrationOpen = false;
        events.push({
          key: `auto_reg_close:${params.id}:${Number.isFinite(regCloseMs) ? regCloseMs : endMs}`,
          type: 'registration_auto_closed',
          title: `${params.name} — Registration Closed`,
          body: `Scheduled registration deadline reached (${formatScheduleTimestamp(
            Number.isFinite(regCloseMs) ? new Date(regCloseMs) : new Date(endMs),
            tz,
          )}). Existing registered participants retain full access.`,
          priority: 'info',
        });
      } else {
        nextRegistrationStatus = 'open';
        nextRegistrationOpen = true;
        events.push({
          key: `auto_reg_open:${params.id}:${regOpenMs}`,
          type: 'registration_auto_opened',
          title: `${params.name} — Registration Is Now Open`,
          body: `Official solo registration opened automatically on schedule (${formatScheduleTimestamp(
            new Date(regOpenMs),
            tz,
          )}).`,
          priority: 'info',
        });
      }
    } else if (
      (nextRegistrationStatus === 'open' || nextRegistrationStatus === 'reopened') &&
      (isTerminalLifecycle ||
        (Number.isFinite(regCloseMs) && nowMs >= regCloseMs) ||
        (Number.isFinite(endMs) && nowMs >= endMs))
    ) {
      nextRegistrationStatus = 'closed';
      nextRegistrationOpen = false;
      events.push({
        key: `auto_reg_close:${params.id}:${Number.isFinite(regCloseMs) ? regCloseMs : endMs}`,
        type: 'registration_auto_closed',
        title: `${params.name} — Registration Closed`,
        body: `Scheduled registration closing time reached (${formatScheduleTimestamp(
          Number.isFinite(regCloseMs) ? new Date(regCloseMs) : new Date(endMs),
          tz,
        )}). New registrations are disabled while registered participants retain access.`,
        priority: 'info',
      });
    }
  }

  // 2. Automatic competition start (strictly blocked if manually ended or manual lifecycle override active)
  if (
    !params.manualLifecycleOverride &&
    !isTerminalLifecycle &&
    ['Scheduled', 'Ready', 'Registration Open'].includes(nextLifecycleState) &&
    Number.isFinite(startMs) &&
    Number.isFinite(endMs) &&
    nowMs >= startMs &&
    nowMs < endMs
  ) {
    nextLifecycleState = 'Live';
    nextStatus = 'active';
    nextSubmissionsDisabled = false;
    events.push({
      key: `auto_comp_start:${params.id}:${startMs}`,
      type: 'competition_auto_started',
      title: `${params.name} — Competition Is Now LIVE`,
      body: `Official solo competition started automatically at ${formatScheduleTimestamp(new Date(startMs), tz)}. Challenge arena and flag submissions are active.`,
      priority: 'info',
    });
  }

  // 3. Automatic competition end at endsAt (if currently Live and not already manually ended)
  if (
    !params.manuallyEndedAt &&
    nextLifecycleState === 'Live' &&
    Number.isFinite(endMs) &&
    nowMs >= endMs
  ) {
    nextLifecycleState = 'Ended';
    nextStatus = 'ended';
    nextSubmissionsDisabled = true;
    if (!params.manualRegOverride && (nextRegistrationStatus === 'open' || nextRegistrationStatus === 'reopened')) {
      nextRegistrationStatus = 'closed';
      nextRegistrationOpen = false;
    }
    events.push({
      key: `auto_comp_end:${params.id}:${endMs}`,
      type: 'competition_auto_ended',
      title: `${params.name} — Competition Ended`,
      body: `Official competition end time reached (${formatScheduleTimestamp(new Date(endMs), tz)}). Flag submissions are now closed while verified progress and scores are preserved.`,
      priority: 'warning',
    });
  }

  const changed =
    nextRegistrationStatus !== normalizeRegistrationStatus(params.registrationStatus, params.registrationOpen) ||
    nextRegistrationOpen !== params.registrationOpen ||
    nextLifecycleState !== params.lifecycleState ||
    nextStatus !== params.status ||
    nextSubmissionsDisabled !== Boolean(params.submissionsDisabled);

  return {
    changed,
    nextRegistrationStatus,
    nextRegistrationOpen,
    nextLifecycleState,
    nextStatus,
    nextSubmissionsDisabled,
    events,
  };
}



