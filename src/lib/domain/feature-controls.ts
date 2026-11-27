import type { EffectiveStaffContext } from './cyber-war-rbac';

export type FeatureControlCategory =
  | 'appearance'
  | 'ux'
  | 'competition'
  | 'eventManagement';

export type GlobalFeatureKey =
  // Appearance (8)
  | 'naturalDarkTheme'
  | 'animationSystem'
  | 'pageTransitions'
  | 'animatedDashboardStats'
  | 'animatedCharts'
  | 'backgroundNetworkEffects'
  | 'cardHoverEffects'
  | 'animatedNotifications'
  // User Experience (6)
  | 'activityFeed'
  | 'advancedSearch'
  | 'advancedFiltering'
  | 'profileAchievements'
  | 'progressTracking'
  | 'inAppNotificationCenter'
  // Competition (10)
  | 'competitionDiscoveryPage'
  | 'competitionCountdown'
  | 'waitingRoom'
  | 'liveCompetitionInterface'
  | 'liveLeaderboardUpdates'
  | 'rankAnimations'
  | 'competitionActivityFeed'
  | 'eventMilestones'
  | 'achievementSystem'
  | 'competitionResultsPage'
  // Event Management (6)
  | 'eventAnnouncements'
  | 'eventAnalytics'
  | 'eventManagerDashboard'
  | 'automaticEventScheduling'
  | 'participantActivityMonitoring'
  | 'eventExportFeatures';

export type EventOverrideMode = 'inherit' | 'enabled' | 'disabled';

export type GlobalFeatureControls = Record<GlobalFeatureKey, boolean>;
export type EventFeatureOverrides = Partial<Record<GlobalFeatureKey, EventOverrideMode>>;
export type AllEventFeatureOverridesMap = Record<string, EventFeatureOverrides>;

export interface FeatureControlDefinition {
  key: GlobalFeatureKey;
  label: string;
  description: string;
  category: FeatureControlCategory;
  defaultEnabled: boolean;
  perEventConfigurable: boolean;
  highImpact: boolean;
  requiresMasterAnimation?: boolean;
  associateDelegatable?: boolean;
}

export interface LockedSecurityControl {
  id: string;
  label: string;
  description: string;
  enforcedAt: 'Server & Database' | 'Server Middleware' | 'Auth & Session Layer';
}

export const LOCKED_SECURITY_CONTROLS: readonly LockedSecurityControl[] = [
  {
    id: 'authentication',
    label: 'Authentication Verification',
    description: 'Firebase ID token & verified session enforcement on all protected routes.',
    enforcedAt: 'Auth & Session Layer',
  },
  {
    id: 'authorization',
    label: 'Authorization & Resource Scoping',
    description: 'BOLA/IDOR ownership and scope checks on every user, team, and event record.',
    enforcedAt: 'Server Middleware',
  },
  {
    id: 'server_rbac',
    label: 'Server-Side Role-Based Access Control',
    description: 'Super Admin, Event Head, Event Associate, and Participant privilege boundaries.',
    enforcedAt: 'Server Middleware',
  },
  {
    id: 'session_security',
    label: 'Session Security & Token Integrity',
    description: 'Tab-scoped session IDs, session revocation, and MFA enforcement for privileged staff.',
    enforcedAt: 'Auth & Session Layer',
  },
  {
    id: 'rate_limiting',
    label: 'Persistent API & Submission Rate Limiting',
    description: 'Database-backed throttling on auth, flag submissions, and sensitive endpoints.',
    enforcedAt: 'Server & Database',
  },
  {
    id: 'input_validation',
    label: 'Strict Input Validation & XSS/SQLi Defense',
    description: 'Parameterized Drizzle queries, CSP headers, SSRF guardrails, and payload sanitization.',
    enforcedAt: 'Server Middleware',
  },
  {
    id: 'privileged_audit_logging',
    label: 'Privileged Audit Logging',
    description: 'Immutable audit trail for all administrative, role, score, and configuration changes.',
    enforcedAt: 'Server & Database',
  },
  {
    id: 'core_data_protection',
    label: 'Core Data & Competition Integrity Protection',
    description: 'Private Top-10 leaderboard privacy rules, unpublished event isolation, and CYBER WAR solo-only enforcement.',
    enforcedAt: 'Server & Database',
  },
  {
    id: 'security_monitoring',
    label: 'Security & Incident Monitoring',
    description: 'Automated anomaly tracking, anti-abuse guards, and incident escalation records.',
    enforcedAt: 'Server & Database',
  },
] as const;

export const LOCKED_SECURITY_CONTROL_IDS: ReadonlySet<string> = new Set(
  LOCKED_SECURITY_CONTROLS.map((c) => c.id),
);

export const FEATURE_CONTROL_DEFINITIONS: readonly FeatureControlDefinition[] = [
  // Appearance
  {
    key: 'naturalDarkTheme',
    label: 'Natural Dark Theme',
    description: 'Uses the refined forest-charcoal & muted-sage dark theme tokens (light theme is always preserved).',
    category: 'appearance',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: true,
  },
  {
    key: 'animationSystem',
    label: 'Animation System (Master)',
    description: 'Master switch for UI motion, transitions, count-up metrics, and leaderboard animations.',
    category: 'appearance',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: true,
  },
  {
    key: 'pageTransitions',
    label: 'Page Transitions',
    description: 'Subtle fade and vertical entrance transitions when switching sections.',
    category: 'appearance',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
    requiresMasterAnimation: true,
  },
  {
    key: 'animatedDashboardStats',
    label: 'Animated Dashboard Stats',
    description: 'Smooth one-time count-up animation for dashboard metric values.',
    category: 'appearance',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
    requiresMasterAnimation: true,
  },
  {
    key: 'animatedCharts',
    label: 'Animated Charts & Progress Bars',
    description: 'Smooth entrance fill transitions on progress bars and analytics visual bars.',
    category: 'appearance',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
    requiresMasterAnimation: true,
  },
  {
    key: 'backgroundNetworkEffects',
    label: 'Background Network Effects',
    description: 'Restrained ambient connected-node visual on Home & Discovery headers (never on CTF solving screens).',
    category: 'appearance',
    defaultEnabled: false,
    perEventConfigurable: false,
    highImpact: false,
    requiresMasterAnimation: true,
  },
  {
    key: 'cardHoverEffects',
    label: 'Card Hover & Press Feedback',
    description: 'Subtle elevation and tactile press feedback on interactive cards and buttons.',
    category: 'appearance',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
    requiresMasterAnimation: true,
  },
  {
    key: 'animatedNotifications',
    label: 'Animated Toast Notifications',
    description: 'Smooth entrance animations for in-app status toasts and solve confirmations.',
    category: 'appearance',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
    requiresMasterAnimation: true,
  },

  // User Experience
  {
    key: 'activityFeed',
    label: 'User Activity Feed',
    description: 'Genuine database-backed timeline of recent logins, submissions, solves, and registrations in Profile.',
    category: 'ux',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
  },
  {
    key: 'advancedSearch',
    label: 'Advanced Search',
    description: 'Instant keyword search inputs across Competitions, CTF Arena, and Admin tables.',
    category: 'ux',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
  },
  {
    key: 'advancedFiltering',
    label: 'Advanced Filtering & Sorting',
    description: 'Multi-criteria status, category, difficulty, and sort controls with one-click reset.',
    category: 'ux',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
  },
  {
    key: 'profileAchievements',
    label: 'Profile Achievements & Badges',
    description: 'Display earned badges and verified milestones on user profiles.',
    category: 'ux',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
  },
  {
    key: 'progressTracking',
    label: 'Progress Tracking & Comparisons',
    description: 'XP level progression bars, completion percentages, and historical competition metrics.',
    category: 'ux',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
  },
  {
    key: 'inAppNotificationCenter',
    label: 'In-App Notification Center',
    description: 'Topbar notification dropdown and categorized alert center with non-essential preferences.',
    category: 'ux',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: false,
  },

  // Competition
  {
    key: 'competitionDiscoveryPage',
    label: 'Competition Discovery Hub',
    description: 'Unified filterable discovery hub showing open, upcoming, live, and completed competitions.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: true,
  },
  {
    key: 'competitionCountdown',
    label: 'Competition Countdown Timers',
    description: 'Server-synchronized countdown timers for registration deadlines, event start, and event end.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
  },
  {
    key: 'waitingRoom',
    label: 'Competition Waiting Room',
    description: 'Pre-start lobby with rules, announcements, readiness checks, and automatic live transition.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: true,
  },
  {
    key: 'liveCompetitionInterface',
    label: 'Live Competition Interface',
    description: 'Real-time challenge workspace, status banner, and instant solve updates without full reload.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: true,
  },
  {
    key: 'liveLeaderboardUpdates',
    label: 'Live Leaderboard Updates',
    description: 'Real-time WebSocket leaderboard refresh with tie-break metadata and last-updated timestamp.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: true,
  },
  {
    key: 'rankAnimations',
    label: 'Leaderboard Rank-Change Animations',
    description: 'Visual rank movement indicators (+N / -N) and subtle highlight transitions on live updates.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
    requiresMasterAnimation: true,
  },
  {
    key: 'competitionActivityFeed',
    label: 'Competition Activity Feed',
    description: 'Privacy-safe feed of verified solves, milestones, and organizer updates (never leaks flags or PII).',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
    associateDelegatable: true,
  },
  {
    key: 'eventMilestones',
    label: 'Event Milestones',
    description: 'Configurable milestone markers such as First Blood, Halfway Point, and Final Hour.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
    associateDelegatable: true,
  },
  {
    key: 'achievementSystem',
    label: 'Competition Achievements',
    description: 'Server-verified competition badges (First Blood, Speed Solver, Perfect Submission, Top Performer).',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
  },
  {
    key: 'competitionResultsPage',
    label: 'Competition Results & Summaries',
    description: 'Post-event results view distinguishing provisional vs finalized standings, stats, and certificates.',
    category: 'competition',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
  },

  // Event Management
  {
    key: 'eventAnnouncements',
    label: 'Organizer Announcements',
    description: 'Real-time categorized event notices (General, Important, Rule Update, Schedule, Emergency).',
    category: 'eventManagement',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
    associateDelegatable: true,
  },
  {
    key: 'eventAnalytics',
    label: 'Event Analytics',
    description: 'Database-backed registration, participation, solve rate, and difficulty analytics dashboards.',
    category: 'eventManagement',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
  },
  {
    key: 'eventManagerDashboard',
    label: 'Event Manager Dashboard',
    description: 'Dedicated operational command center for Event Heads and delegated staff.',
    category: 'eventManagement',
    defaultEnabled: true,
    perEventConfigurable: false,
    highImpact: true,
  },
  {
    key: 'automaticEventScheduling',
    label: 'Automatic Event Scheduling',
    description: 'Server-authoritative lifecycle transitions (Registration Open -> Closed -> Live -> Completed).',
    category: 'eventManagement',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: true,
  },
  {
    key: 'participantActivityMonitoring',
    label: 'Participant Activity Monitoring',
    description: 'Authorized staff visibility into live registration check-ins, heartbeats, and submission tempo.',
    category: 'eventManagement',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: false,
    associateDelegatable: true,
  },
  {
    key: 'eventExportFeatures',
    label: 'Authorized Event Exports',
    description: 'Permission-gated CSV/JSON exports for registrations, leaderboards, and event reports.',
    category: 'eventManagement',
    defaultEnabled: true,
    perEventConfigurable: true,
    highImpact: true,
  },
] as const;

export const FEATURE_DEF_BY_KEY: ReadonlyMap<GlobalFeatureKey, FeatureControlDefinition> = new Map(
  FEATURE_CONTROL_DEFINITIONS.map((def) => [def.key, def]),
);

export const ALL_GLOBAL_FEATURE_KEYS: readonly GlobalFeatureKey[] = FEATURE_CONTROL_DEFINITIONS.map(
  (def) => def.key,
);

export const EVENT_OVERRIDABLE_FEATURE_KEYS: readonly GlobalFeatureKey[] = FEATURE_CONTROL_DEFINITIONS
  .filter((def) => def.perEventConfigurable)
  .map((def) => def.key);

export const ASSOCIATE_DELEGATABLE_FEATURE_KEYS: readonly GlobalFeatureKey[] = FEATURE_CONTROL_DEFINITIONS
  .filter((def) => def.perEventConfigurable && def.associateDelegatable)
  .map((def) => def.key);

export const DEFAULT_GLOBAL_FEATURE_CONTROLS: GlobalFeatureControls = FEATURE_CONTROL_DEFINITIONS.reduce(
  (acc, def) => {
    acc[def.key] = def.defaultEnabled;
    return acc;
  },
  {} as GlobalFeatureControls,
);

export function mergeGlobalFeatureControls(
  raw: Record<string, unknown> | null | undefined,
): GlobalFeatureControls {
  const merged: GlobalFeatureControls = { ...DEFAULT_GLOBAL_FEATURE_CONTROLS };
  if (!raw || typeof raw !== 'object') return merged;
  for (const key of ALL_GLOBAL_FEATURE_KEYS) {
    if (typeof raw[key] === 'boolean') {
      merged[key] = raw[key] as boolean;
    }
  }
  return merged;
}

export function normalizeEventOverrides(
  raw: Record<string, unknown> | null | undefined,
): EventFeatureOverrides {
  const result: EventFeatureOverrides = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const key of EVENT_OVERRIDABLE_FEATURE_KEYS) {
    const val = raw[key];
    if (val === 'inherit' || val === 'enabled' || val === 'disabled') {
      result[key] = val;
    }
  }
  return result;
}

export function normalizeAllEventOverridesMap(
  raw: Record<string, unknown> | null | undefined,
): AllEventFeatureOverridesMap {
  const result: AllEventFeatureOverridesMap = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [compId, value] of Object.entries(raw)) {
    if (!/^\d+$/.test(compId)) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const normalized = normalizeEventOverrides(value as Record<string, unknown>);
      if (Object.keys(normalized).length > 0) {
        result[compId] = normalized;
      }
    }
  }
  return result;
}

export interface EffectiveFeatureResolution {
  key: GlobalFeatureKey;
  effective: boolean;
  source: 'global' | 'event_override' | 'global_disabled' | 'animation_master_disabled';
  overrideMode: EventOverrideMode;
}

/**
 * Pure resolver enforcing:
 * 1. Global OFF always overrides event ON (no event can bypass a global kill switch).
 * 2. Master animationSystem OFF disables dependent animation flags.
 * 3. When global is ON, event override 'disabled' turns it OFF and 'enabled'/'inherit' keeps it ON.
 */
export function resolveSingleFeature(
  globalControls: GlobalFeatureControls,
  key: GlobalFeatureKey,
  eventOverrides?: EventFeatureOverrides | null,
): EffectiveFeatureResolution {
  const def = FEATURE_DEF_BY_KEY.get(key);
  const overrideMode: EventOverrideMode =
    def?.perEventConfigurable && eventOverrides?.[key] ? eventOverrides[key]! : 'inherit';

  if (def?.requiresMasterAnimation && !globalControls.animationSystem) {
    return {
      key,
      effective: false,
      source: 'animation_master_disabled',
      overrideMode,
    };
  }

  if (!globalControls[key]) {
    return {
      key,
      effective: false,
      source: 'global_disabled',
      overrideMode,
    };
  }

  if (def?.perEventConfigurable && overrideMode === 'disabled') {
    return {
      key,
      effective: false,
      source: 'event_override',
      overrideMode,
    };
  }

  if (def?.perEventConfigurable && overrideMode === 'enabled') {
    return {
      key,
      effective: true,
      source: 'event_override',
      overrideMode,
    };
  }

  return {
    key,
    effective: true,
    source: 'global',
    overrideMode: 'inherit',
  };
}

export function resolveEffectiveFeatureMap(
  globalControls: GlobalFeatureControls,
  eventOverrides?: EventFeatureOverrides | null,
): GlobalFeatureControls {
  const out = {} as GlobalFeatureControls;
  for (const key of ALL_GLOBAL_FEATURE_KEYS) {
    out[key] = resolveSingleFeature(globalControls, key, eventOverrides).effective;
  }
  return out;
}

/**
 * CYBER WAR Solo-Only invariant guard:
 * Regardless of any feature toggle or event override payload, solo_only competitions
 * (including CYBER WAR) NEVER permit team participation.
 */
export function isTeamParticipationAllowedForCompetition(comp: {
  participationMode?: string | null;
  slug?: string | null;
  name?: string | null;
}): boolean {
  if (comp.participationMode === 'solo_only') return false;
  const slugLower = (comp.slug || '').toLowerCase();
  const nameLower = (comp.name || '').toLowerCase();
  if (slugLower.includes('cyber-war') || nameLower.includes('cyber war')) {
    return false;
  }
  return true;
}

export function validateGlobalFeaturePatch(
  rawPatch: unknown,
): { ok: true; patch: Partial<GlobalFeatureControls>; highImpactKeys: GlobalFeatureKey[] } | { ok: false; errors: string[] } {
  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
    return { ok: false, errors: ['Request payload must be a JSON object of feature flags.'] };
  }

  const errors: string[] = [];
  const patch: Partial<GlobalFeatureControls> = {};
  const highImpactKeys: GlobalFeatureKey[] = [];

  for (const [k, v] of Object.entries(rawPatch as Record<string, unknown>)) {
    if (LOCKED_SECURITY_CONTROL_IDS.has(k)) {
      errors.push(`Security control "${k}" is mandatory and cannot be modified or disabled.`);
      continue;
    }
    const def = FEATURE_DEF_BY_KEY.get(k as GlobalFeatureKey);
    if (!def) {
      errors.push(`Unknown feature control key "${k}".`);
      continue;
    }
    if (typeof v !== 'boolean') {
      errors.push(`Feature "${k}" must be a boolean value.`);
      continue;
    }
    patch[def.key] = v;
    if (def.highImpact) {
      highImpactKeys.push(def.key);
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  if (Object.keys(patch).length === 0) {
    return { ok: false, errors: ['No valid feature control changes provided.'] };
  }
  return { ok: true, patch, highImpactKeys };
}

export function validateEventOverridePatch(
  rawPatch: unknown,
): { ok: true; patch: EventFeatureOverrides; highImpactKeys: GlobalFeatureKey[] } | { ok: false; errors: string[] } {
  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
    return { ok: false, errors: ['Event override payload must be a JSON object.'] };
  }

  const errors: string[] = [];
  const patch: EventFeatureOverrides = {};
  const highImpactKeys: GlobalFeatureKey[] = [];

  for (const [k, v] of Object.entries(rawPatch as Record<string, unknown>)) {
    if (LOCKED_SECURITY_CONTROL_IDS.has(k)) {
      errors.push(`Security control "${k}" is mandatory and cannot be overridden.`);
      continue;
    }
    if (k === 'teamParticipation' || k === 'allowTeams') {
      errors.push('Participation mode cannot be altered via feature controls; CYBER WAR remains Solo Only.');
      continue;
    }
    const def = FEATURE_DEF_BY_KEY.get(k as GlobalFeatureKey);
    if (!def) {
      errors.push(`Unknown feature control key "${k}".`);
      continue;
    }
    if (!def.perEventConfigurable) {
      errors.push(`Feature "${k}" is a global-only setting and cannot be overridden per event.`);
      continue;
    }
    if (v !== 'inherit' && v !== 'enabled' && v !== 'disabled') {
      errors.push(`Event override for "${k}" must be "inherit", "enabled", or "disabled".`);
      continue;
    }
    patch[def.key] = v;
    if (def.highImpact) {
      highImpactKeys.push(def.key);
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  if (Object.keys(patch).length === 0) {
    return { ok: false, errors: ['No valid event feature overrides provided.'] };
  }
  return { ok: true, patch, highImpactKeys };
}

export interface FeatureControlPermissionCheck {
  allowed: boolean;
  reason?: string;
  allowedEventKeys: GlobalFeatureKey[];
  canEditGlobal: boolean;
}

/**
 * Server-side RBAC check for Feature Control Center mutations:
 * - Super Admin (owner / SUPER_ADMIN): Full global + all events.
 * - Event Head (EVENT_HEAD): All per-event configurable keys for assigned events only.
 * - Event Associate (EVENT_ASSOCIATE): Only explicitly delegated operational keys for assigned events.
 * - Participants / Suspended / Banned: Strictly denied.
 */
export function evaluateFeatureControlPermission(params: {
  staffCtx: EffectiveStaffContext;
  scope: 'global' | 'event';
  competitionId?: number;
  requestedKeys?: GlobalFeatureKey[];
  explicitDelegatedKeys?: string[];
}): FeatureControlPermissionCheck {
  const { staffCtx, scope, competitionId, requestedKeys = [], explicitDelegatedKeys = [] } = params;

  if (!staffCtx.isActive || staffCtx.effectiveRole === 'NONE') {
    return {
      allowed: false,
      reason: 'Participants and inactive accounts cannot manage feature controls.',
      allowedEventKeys: [],
      canEditGlobal: false,
    };
  }

  if (staffCtx.effectiveRole === 'SUPER_ADMIN') {
    return {
      allowed: true,
      allowedEventKeys: [...EVENT_OVERRIDABLE_FEATURE_KEYS],
      canEditGlobal: true,
    };
  }

  if (scope === 'global') {
    return {
      allowed: false,
      reason: 'Only Super Admin may modify global platform feature controls.',
      allowedEventKeys: [],
      canEditGlobal: false,
    };
  }

  // Event-scoped authorization: check assignment boundaries
  if (competitionId !== undefined && staffCtx.assignedEventIds.length > 0) {
    if (!staffCtx.assignedEventIds.includes(competitionId)) {
      return {
        allowed: false,
        reason: 'Access denied: you are not assigned to manage feature controls for this competition.',
        allowedEventKeys: [],
        canEditGlobal: false,
      };
    }
  }

  if (staffCtx.effectiveRole === 'EVENT_HEAD') {
    const allowedSet = new Set<GlobalFeatureKey>(EVENT_OVERRIDABLE_FEATURE_KEYS);
    const forbidden = requestedKeys.filter((k) => !allowedSet.has(k));
    if (forbidden.length > 0) {
      return {
        allowed: false,
        reason: `Event Head cannot modify global-only settings: ${forbidden.join(', ')}.`,
        allowedEventKeys: [...EVENT_OVERRIDABLE_FEATURE_KEYS],
        canEditGlobal: false,
      };
    }
    return {
      allowed: true,
      allowedEventKeys: [...EVENT_OVERRIDABLE_FEATURE_KEYS],
      canEditGlobal: false,
    };
  }

  // EVENT_ASSOCIATE: only explicitly delegated operational controls
  const delegatableSet = new Set<GlobalFeatureKey>(ASSOCIATE_DELEGATABLE_FEATURE_KEYS);
  const grantedSet = new Set<GlobalFeatureKey>();

  if (staffCtx.capabilities.has('manage_schedule') || staffCtx.capabilities.has('manage_competition_builder')) {
    for (const k of ASSOCIATE_DELEGATABLE_FEATURE_KEYS) {
      grantedSet.add(k);
    }
  }
  for (const rawKey of explicitDelegatedKeys) {
    if (delegatableSet.has(rawKey as GlobalFeatureKey)) {
      grantedSet.add(rawKey as GlobalFeatureKey);
    }
  }

  const allowedEventKeys = Array.from(grantedSet);
  if (allowedEventKeys.length === 0) {
    return {
      allowed: false,
      reason: 'Event Associate has no delegated operational feature control permissions.',
      allowedEventKeys: [],
      canEditGlobal: false,
    };
  }

  const unauthorized = requestedKeys.filter((k) => !grantedSet.has(k));
  if (unauthorized.length > 0) {
    return {
      allowed: false,
      reason: `Event Associate is not delegated to modify: ${unauthorized.join(', ')}.`,
      allowedEventKeys,
      canEditGlobal: false,
    };
  }

  return {
    allowed: true,
    allowedEventKeys,
    canEditGlobal: false,
  };
}

export interface CompetitionAchievementBadge {
  code:
    | 'first_blood'
    | 'first_solve'
    | 'perfect_submission'
    | 'speed_solver'
    | 'consistent_performer'
    | 'event_champion'
    | 'top_performer';
  title: string;
  description: string;
  earned: boolean;
  earnedAt: string | null;
  metricLabel?: string;
}

export interface CompetitionMilestoneItem {
  id: string;
  label: string;
  detail: string;
  status: 'reached' | 'active' | 'upcoming';
  timestamp: string | null;
}

/**
 * Pure server-side competition achievement calculation from verified database records.
 */
export function computeCompetitionAchievements(params: {
  userId: number;
  eventStartsAt: string;
  lifecycleState: string;
  userRank: number | null;
  totalParticipants: number;
  allEventSubmissions: Array<{
    userId: number;
    challengeId: number;
    isCorrect: boolean;
    createdAt: string;
  }>;
}): CompetitionAchievementBadge[] {
  const { userId, eventStartsAt, lifecycleState, userRank, totalParticipants, allEventSubmissions } = params;
  const startMs = new Date(eventStartsAt).getTime();

  // First solver per challenge across the entire event
  const firstSolverByChallenge = new Map<number, { userId: number; createdAt: string }>();
  const sortedCorrect = allEventSubmissions
    .filter((s) => s.isCorrect)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  for (const sub of sortedCorrect) {
    if (!firstSolverByChallenge.has(sub.challengeId)) {
      firstSolverByChallenge.set(sub.challengeId, {
        userId: sub.userId,
        createdAt: sub.createdAt,
      });
    }
  }

  const mySubs = allEventSubmissions
    .filter((s) => s.userId === userId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const myCorrect = mySubs.filter((s) => s.isCorrect);
  const myUniqueSolved = new Set(myCorrect.map((s) => s.challengeId));

  // 1. First Blood
  let firstBloodAt: string | null = null;
  let firstBloodCount = 0;
  for (const winner of firstSolverByChallenge.values()) {
    if (winner.userId === userId) {
      firstBloodCount += 1;
      if (!firstBloodAt || winner.createdAt < firstBloodAt) {
        firstBloodAt = winner.createdAt;
      }
    }
  }

  // 2. First Challenge Solved
  const firstSolveAt = myCorrect[0]?.createdAt ?? null;

  // 3. Perfect Submission (at least 1 solve with 100% accuracy — zero wrong attempts before solve)
  const wrongCountsByChallenge = new Map<number, number>();
  let perfectChallengeAt: string | null = null;
  for (const sub of mySubs) {
    if (!sub.isCorrect) {
      wrongCountsByChallenge.set(sub.challengeId, (wrongCountsByChallenge.get(sub.challengeId) || 0) + 1);
    } else if (!perfectChallengeAt && (wrongCountsByChallenge.get(sub.challengeId) || 0) === 0) {
      perfectChallengeAt = sub.createdAt;
    }
  }

  // 4. Speed Solver (solved a challenge within 15 minutes of event start)
  let speedSolveAt: string | null = null;
  if (!Number.isNaN(startMs)) {
    for (const sub of myCorrect) {
      const elapsedMs = new Date(sub.createdAt).getTime() - startMs;
      if (elapsedMs >= 0 && elapsedMs <= 15 * 60 * 1000) {
        speedSolveAt = sub.createdAt;
        break;
      }
    }
  }

  // 5. Consistent Performer (3+ distinct solved challenges with >= 60% accuracy)
  const accuracyPct = mySubs.length > 0 ? Math.round((myCorrect.length / mySubs.length) * 100) : 0;
  const consistentEarned = myUniqueSolved.size >= 3 && accuracyPct >= 60;

  // 6. Event Champion (#1 on finalized/ended/completed event)
  const isFinished = ['Ended', 'Completed', 'Archived'].includes(lifecycleState);
  const championEarned = isFinished && userRank === 1;

  // 7. Top Performer (Top 3 or Top 10%)
  const topThreshold = Math.max(3, Math.ceil(totalParticipants * 0.1));
  const topPerformerEarned = userRank !== null && userRank >= 1 && userRank <= topThreshold && myUniqueSolved.size > 0;

  return [
    {
      code: 'first_blood',
      title: 'First Blood',
      description: 'First competitor to submit a verified solution for a challenge.',
      earned: firstBloodCount > 0,
      earnedAt: firstBloodAt,
      metricLabel: firstBloodCount > 0 ? `${firstBloodCount} first blood${firstBloodCount > 1 ? 's' : ''}` : undefined,
    },
    {
      code: 'first_solve',
      title: 'First Challenge Solved',
      description: 'Completed and verified your first challenge in this competition.',
      earned: Boolean(firstSolveAt),
      earnedAt: firstSolveAt,
    },
    {
      code: 'perfect_submission',
      title: 'Perfect Submission',
      description: 'Solved a challenge on the very first attempt without an incorrect flag.',
      earned: Boolean(perfectChallengeAt),
      earnedAt: perfectChallengeAt,
    },
    {
      code: 'speed_solver',
      title: 'Speed Solver',
      description: 'Submitted a verified solution within the opening 15 minutes of the live window.',
      earned: Boolean(speedSolveAt),
      earnedAt: speedSolveAt,
    },
    {
      code: 'consistent_performer',
      title: 'Consistent Performer',
      description: 'Solved 3 or more distinct challenges while maintaining at least 60% accuracy.',
      earned: consistentEarned,
      earnedAt: consistentEarned ? myCorrect[myCorrect.length - 1]?.createdAt ?? null : null,
      metricLabel: `${myUniqueSolved.size} solved · ${accuracyPct}% accuracy`,
    },
    {
      code: 'top_performer',
      title: 'Top Performer',
      description: 'Ranked within the top 3 or top 10% of active solo competitors.',
      earned: topPerformerEarned,
      earnedAt: topPerformerEarned ? myCorrect[myCorrect.length - 1]?.createdAt ?? null : null,
      metricLabel: userRank ? `Rank #${userRank}` : undefined,
    },
    {
      code: 'event_champion',
      title: 'Event Champion',
      description: 'Finished #1 overall when competition results are finalized.',
      earned: championEarned,
      earnedAt: championEarned ? myCorrect[myCorrect.length - 1]?.createdAt ?? null : null,
    },
  ];
}

export function computeEventMilestones(params: {
  startsAt: string;
  endsAt: string;
  nowMs?: number;
  firstBloodAt: string | null;
  firstBloodUsername: string | null;
  totalSolves: number;
  lifecycleState: string;
}): CompetitionMilestoneItem[] {
  const nowMs = params.nowMs ?? Date.now();
  const startMs = new Date(params.startsAt).getTime();
  const endMs = new Date(params.endsAt).getTime();
  const validWindow = !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs;
  const halfwayMs = validWindow ? startMs + Math.floor((endMs - startMs) / 2) : NaN;
  const finalHourMs = validWindow ? Math.max(startMs, endMs - 60 * 60 * 1000) : NaN;
  const isFinished = ['Ended', 'Completed', 'Archived'].includes(params.lifecycleState) || (validWindow && nowMs >= endMs);

  return [
    {
      id: 'event_start',
      label: 'Competition Launch',
      detail: validWindow && nowMs >= startMs ? 'Live window opened on server schedule.' : 'Scheduled launch time.',
      status: validWindow && nowMs >= startMs ? 'reached' : 'upcoming',
      timestamp: params.startsAt,
    },
    {
      id: 'first_blood',
      label: 'First Blood Claimed',
      detail: params.firstBloodAt
        ? `Claimed by ${params.firstBloodUsername || 'verified competitor'} (${params.totalSolves} total solves).`
        : 'Awaiting the first verified challenge solve.',
      status: params.firstBloodAt ? 'reached' : validWindow && nowMs >= startMs && !isFinished ? 'active' : 'upcoming',
      timestamp: params.firstBloodAt,
    },
    {
      id: 'halfway_point',
      label: 'Halfway Checkpoint',
      detail: validWindow && nowMs >= halfwayMs ? 'Competition passed the midpoint.' : 'Midpoint of the competition duration.',
      status: !validWindow
        ? 'upcoming'
        : nowMs >= halfwayMs
          ? 'reached'
          : nowMs >= startMs
            ? 'active'
            : 'upcoming',
      timestamp: validWindow ? new Date(halfwayMs).toISOString() : null,
    },
    {
      id: 'final_hour',
      label: 'Final Hour Sprint',
      detail: validWindow && nowMs >= finalHourMs && !isFinished
        ? 'Final 60 minutes active — submit remaining flags before lock.'
        : isFinished
          ? 'Final sprint window concluded.'
          : 'Last 60 minutes before submission lock.',
      status: !validWindow
        ? 'upcoming'
        : isFinished
          ? 'reached'
          : nowMs >= finalHourMs
            ? 'active'
            : 'upcoming',
      timestamp: validWindow ? new Date(finalHourMs).toISOString() : null,
    },
    {
      id: 'results_finalization',
      label: 'Event Conclusion & Finalization',
      detail:
        params.lifecycleState === 'Completed' || params.lifecycleState === 'Archived'
          ? 'Official final standings published.'
          : isFinished
            ? 'Submissions closed; provisional standings under final review.'
            : 'Submissions close at scheduled end time.',
      status:
        params.lifecycleState === 'Completed' || params.lifecycleState === 'Archived'
          ? 'reached'
          : isFinished
            ? 'active'
            : 'upcoming',
      timestamp: params.endsAt,
    },
  ];
}
