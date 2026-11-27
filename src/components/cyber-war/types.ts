export type RegistrationStatus = 'hidden' | 'scheduled' | 'open' | 'closed' | 'reopened';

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

export interface CyberWarRulesHistoryEntry {
  version: number;
  rulesText: string;
  changeSummary: string;
  materialChange: boolean;
  updatedByEmail: string | null;
  updatedAt: string;
}

export interface CyberWarEventAdminItem {
  id: number;
  slug: string;
  eventCode: string;
  name: string;
  description: string;
  instructions: string;
  participationMode: string;
  lifecycleState: string;
  status: string;
  totalCapacity: number;
  registeredCount: number;
  registrationOpen: boolean;
  registrationStatus: RegistrationStatus;
  registrationBadgeLabel?: string;
  registrationConfigJson?: CyberWarRegistrationConfig;
  rulesHistoryJson?: CyberWarRulesHistoryEntry[];
  manualRegOverride?: boolean;
  manualLifecycleOverride?: boolean;
  manuallyEndedAt?: string | null;
  overrideReason?: string | null;
  overrideAt?: string | null;
  approvalRequired: boolean;
  eligibilityNotes: string;
  freezeLeaderboard: boolean;
  submissionsDisabled: boolean;
  scoresFrozenAt: string | null;
  governanceVersion: number;
  version?: number;
  scoringConfigJson: {
    pointsMode: 'fixed' | 'dynamic';
    partialCreditEnabled: boolean;
    hintPenaltyMode: 'fixed' | 'percentage' | 'none';
    wrongFlagPenalty: number;
    bonusEnabled: boolean;
    speedBonusDisabled: boolean;
    tieBreakChallengeId: number | null;
  };
  rulesText: string;
  timezone: string;
  registrationOpensAt: string | null;
  registrationDeadline: string | null;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  room: {
    id: number;
    name: string;
    isActive: boolean;
    isLocked: boolean;
    maxParticipants: number;
    usageCount: number;
    roomCode: string;
  } | null;
}

export interface CompetitionScheduleSnapshot {
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string | null;
  registrationDeadline: string | null;
  timezone: string;
  durationMinutes: number;
}

export interface CompetitionScheduleHistoryItem {
  id: number;
  competitionId?: number;
  previousScheduleJson: CompetitionScheduleSnapshot;
  newScheduleJson: CompetitionScheduleSnapshot;
  warningsJson?: string[];
  reason: string;
  changedById?: number | null;
  changedByEmail?: string | null;
  notificationsSentCount?: number;
  notificationStatus?: string;
  createdAt: string;
}

export interface CompetitionAccessWindowState {
  serverNow: string;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string | null;
  registrationDeadline: string | null;
  timezone: string;
  registrationStatus?: RegistrationStatus;
  registrationBadgeLabel?: string;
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

export interface CyberWarCategoryItem {
  id: number;
  slug: string;
  name: string;
  description: string;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface CyberWarTemplateItem {
  id: number;
  slug: string;
  name: string;
  description: string;
  participationMode: string;
  configJson: Record<string, unknown>;
  createdAt: string;
}

export interface CyberWarStaffItem {
  id: number;
  userId: number;
  staffCode: string;
  internalRole: 'EVENT_HEAD' | 'EVENT_ASSOCIATE';
  status: 'Active' | 'Suspended' | 'Revoked';
  assignedEventIdsJson: number[];
  permissionsJson: string[];
  notes: string;
  hiredAt: string;
  revokedAt: string | null;
  username: string;
  displayName: string;
  email: string;
  platformRole: string;
}

export interface CyberWarAdminChallenge {
  id: number;
  slug: string;
  title: string;
  category: string;
  difficulty: string;
  cyberWarDifficulty: string | null;
  pool: string;
  lifecycleState: string;
  creationMethod: string;
  aiAssistedDraft: boolean;
  humanVerified: boolean;
  humanVerifiedAt: string | null;
  randomizedPerParticipant: boolean;
  flagTemplate: string | null;
  partialCreditEnabled: boolean;
  isTieBreaker: boolean;
  isAdvanced: boolean;
  objectivesCount: number;
  dependenciesJson: string[];
  hintsJson: string[];
  hintPenaltiesJson: number[];
  referenceWalkthrough: string;
  testHarnessStatus: string;
  lastTestedAt: string | null;
  requiresIsolationInfra: boolean;
  description: string;
  basePoints: number;
  flagFormat: string;
  attachmentName: string | null;
  solveCount: number;
  published: boolean;
  recentTestRun: {
    id: number;
    passed: boolean;
    summary: string;
    createdAt: string;
  } | null;
  versionsCount: number;
}

export interface CyberWarBootstrapPayload {
  staffContext: {
    effectiveRole: 'SUPER_ADMIN' | 'EVENT_HEAD' | 'EVENT_ASSOCIATE' | 'NONE';
    capabilities: string[];
    assignedEventIds: number[];
    delegatableCapabilities?: string[];
  };
  events: CyberWarEventAdminItem[];
  categories: CyberWarCategoryItem[];
  templates: CyberWarTemplateItem[];
  staff: CyberWarStaffItem[];
  backupChecks: Array<{
    id: number;
    checkType: string;
    status: string;
    detailsJson: Record<string, unknown>;
    createdAt: string;
  }>;
  externalRunner: {
    configured: boolean;
    mode: string;
    runnerUrlPresent: boolean;
  };
  difficulties: string[];
  pools: string[];
  lifecycleStates: string[];
  registrationStatuses?: RegistrationStatus[];
  reportTypes: string[];
}
