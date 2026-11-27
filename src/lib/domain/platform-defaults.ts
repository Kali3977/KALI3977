import type {
  AppearanceTheme,
  LandingPageSection,
  LayoutPreference,
  LearningExperience,
  PlatformDefaults,
  PlatformDefaultsApplyScope,
  PlatformLanguage,
  ProfileVisibility,
  ProgressionMode,
  UserNotificationPrefs,
  UserPreferenceCustomizationFlags,
  UserPreferenceOverridesMeta,
} from '../../types/kali';

export const INITIAL_PLATFORM_DEFAULTS: Readonly<PlatformDefaults> = {
  defaultTheme: 'light',
  defaultLearningLevel: 'beginner',
  defaultLanguage: 'en',
  defaultLandingPage: 'home',
  defaultLayoutPreference: 'automatic',
  defaultProgressionMode: 'automatic',
  defaultProfileVisibility: 'public',
  autoShowOnboarding: true,
  defaultNotificationPrefs: {
    competitions: true,
    teamChat: true,
    securityAlerts: true,
    achievements: true,
  },
};

export const PLATFORM_LANGUAGE_OPTIONS: ReadonlyArray<{
  id: PlatformLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { id: 'en', label: 'English', nativeLabel: 'English (EN)' },
  { id: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी (Hindi)' },
];

export const LANDING_PAGE_OPTIONS: ReadonlyArray<{
  id: LandingPageSection;
  label: string;
  description: string;
}> = [
  { id: 'home', label: 'Home Dashboard', description: 'Overview, quick start & platform next steps' },
  { id: 'academy', label: 'Academy & Paths', description: 'Structured cybersecurity Stages 1–8' },
  { id: 'learn-kali', label: 'Learn KALI', description: 'Interactive Linux & Kali command simulator' },
  { id: 'labs', label: 'Cyber Labs', description: 'Hands-on isolated cybersecurity labs' },
  { id: 'ctf', label: 'CTF Arena', description: 'Capture The Flag challenges & scoreboard' },
  { id: 'games', label: 'Games Arena', description: 'Solo & team cyber training games' },
  { id: 'arena', label: 'Multiplayer & Teams', description: 'Room codes & live competitions' },
  { id: 'tournaments', label: 'Tournaments', description: 'Brackets & university championships' },
  { id: 'books', label: 'Books Library', description: 'Cybersecurity manuals & open references' },
  { id: 'mentor', label: 'AI Cyber Mentor', description: 'Guided bilingual cybersecurity coach' },
  { id: 'community', label: 'Community Hub', description: 'Campus channels, discussions & announcements' },
  { id: 'career', label: 'Career Hub', description: 'Cybersecurity career roadmaps & portfolios' },
];

export const APPLY_SCOPE_OPTIONS: ReadonlyArray<{
  id: PlatformDefaultsApplyScope;
  label: string;
  description: string;
  requiresConfirmation: boolean;
}> = [
  {
    id: 'new_users_only',
    label: 'New users & first-time visitors only',
    description: 'Applies updated defaults to newly registered accounts and uncustomized guests without altering existing accounts.',
    requiresConfirmation: false,
  },
  {
    id: 'uncustomized_users',
    label: 'All users who have not manually customized that setting',
    description: 'Safely updates existing users only for settings they have not personally modified; personal overrides stay untouched.',
    requiresConfirmation: false,
  },
  {
    id: 'all_users',
    label: 'All users (overwrite personal preferences)',
    description: 'Resets changed settings for every user on the platform, overriding personal choices. Explicit confirmation required.',
    requiresConfirmation: true,
  },
];

const VALID_THEMES: ReadonlySet<string> = new Set(['light', 'dark']);
const VALID_LEVELS: ReadonlySet<string> = new Set(['beginner', 'intermediate', 'expert']);
const VALID_LANGUAGES: ReadonlySet<string> = new Set(['en', 'hi']);
const VALID_LANDING_PAGES: ReadonlySet<string> = new Set(LANDING_PAGE_OPTIONS.map((o) => o.id));
const VALID_LAYOUTS: ReadonlySet<string> = new Set(['automatic', 'mobile', 'tablet', 'desktop']);
const VALID_PROGRESSION: ReadonlySet<string> = new Set(['automatic', 'manual']);
const VALID_VISIBILITY: ReadonlySet<string> = new Set(['public', 'private']);
const VALID_APPLY_SCOPES: ReadonlySet<string> = new Set([
  'new_users_only',
  'uncustomized_users',
  'all_users',
]);

export function normalizePlatformLanguage(
  value: unknown,
  fallback: PlatformLanguage = INITIAL_PLATFORM_DEFAULTS.defaultLanguage,
): PlatformLanguage {
  if (typeof value === 'string' && VALID_LANGUAGES.has(value)) {
    return value as PlatformLanguage;
  }
  return fallback;
}

export function normalizeLandingPage(
  value: unknown,
  fallback: LandingPageSection = INITIAL_PLATFORM_DEFAULTS.defaultLandingPage,
): LandingPageSection {
  if (typeof value === 'string' && VALID_LANDING_PAGES.has(value)) {
    return value as LandingPageSection;
  }
  return fallback;
}

export function normalizeApplyScope(
  value: unknown,
  fallback: PlatformDefaultsApplyScope = 'new_users_only',
): PlatformDefaultsApplyScope {
  if (typeof value === 'string' && VALID_APPLY_SCOPES.has(value)) {
    return value as PlatformDefaultsApplyScope;
  }
  return fallback;
}

export function mergePlatformDefaults(
  raw: Record<string, unknown> | null | undefined,
): PlatformDefaults {
  if (!raw || typeof raw !== 'object') {
    return {
      ...INITIAL_PLATFORM_DEFAULTS,
      defaultNotificationPrefs: { ...INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs },
    };
  }

  const rawNotifs =
    raw.defaultNotificationPrefs && typeof raw.defaultNotificationPrefs === 'object'
      ? (raw.defaultNotificationPrefs as Record<string, unknown>)
      : {};

  return {
    defaultTheme: VALID_THEMES.has(String(raw.defaultTheme))
      ? (raw.defaultTheme as AppearanceTheme)
      : INITIAL_PLATFORM_DEFAULTS.defaultTheme,
    defaultLearningLevel: VALID_LEVELS.has(String(raw.defaultLearningLevel))
      ? (raw.defaultLearningLevel as LearningExperience)
      : INITIAL_PLATFORM_DEFAULTS.defaultLearningLevel,
    defaultLanguage: normalizePlatformLanguage(raw.defaultLanguage, INITIAL_PLATFORM_DEFAULTS.defaultLanguage),
    defaultLandingPage: normalizeLandingPage(raw.defaultLandingPage, INITIAL_PLATFORM_DEFAULTS.defaultLandingPage),
    defaultLayoutPreference: VALID_LAYOUTS.has(String(raw.defaultLayoutPreference))
      ? (raw.defaultLayoutPreference as LayoutPreference)
      : INITIAL_PLATFORM_DEFAULTS.defaultLayoutPreference,
    defaultProgressionMode: VALID_PROGRESSION.has(String(raw.defaultProgressionMode))
      ? (raw.defaultProgressionMode as ProgressionMode)
      : INITIAL_PLATFORM_DEFAULTS.defaultProgressionMode,
    defaultProfileVisibility: VALID_VISIBILITY.has(String(raw.defaultProfileVisibility))
      ? (raw.defaultProfileVisibility as ProfileVisibility)
      : INITIAL_PLATFORM_DEFAULTS.defaultProfileVisibility,
    autoShowOnboarding:
      typeof raw.autoShowOnboarding === 'boolean'
        ? raw.autoShowOnboarding
        : INITIAL_PLATFORM_DEFAULTS.autoShowOnboarding,
    defaultNotificationPrefs: {
      competitions:
        typeof rawNotifs.competitions === 'boolean'
          ? rawNotifs.competitions
          : INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs.competitions,
      teamChat:
        typeof rawNotifs.teamChat === 'boolean'
          ? rawNotifs.teamChat
          : INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs.teamChat,
      securityAlerts:
        typeof rawNotifs.securityAlerts === 'boolean'
          ? rawNotifs.securityAlerts
          : INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs.securityAlerts,
      achievements:
        typeof rawNotifs.achievements === 'boolean'
          ? rawNotifs.achievements
          : INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs.achievements,
    },
  };
}

export function validatePlatformDefaultsInput(
  rawInput: unknown,
  currentDefaults: PlatformDefaults = INITIAL_PLATFORM_DEFAULTS,
): { ok: true; defaults: PlatformDefaults } | { ok: false; errors: string[] } {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return { ok: false, errors: ['Platform defaults payload must be a JSON object.'] };
  }

  const raw = rawInput as Record<string, unknown>;
  const errors: string[] = [];

  if (raw.defaultTheme !== undefined && !VALID_THEMES.has(String(raw.defaultTheme))) {
    errors.push('Default theme must be "light" or "dark".');
  }
  if (raw.defaultLearningLevel !== undefined && !VALID_LEVELS.has(String(raw.defaultLearningLevel))) {
    errors.push('Default learning level must be "beginner", "intermediate", or "expert".');
  }
  if (raw.defaultLanguage !== undefined && !VALID_LANGUAGES.has(String(raw.defaultLanguage))) {
    errors.push('Default language must be a supported language ("en" or "hi").');
  }
  if (raw.defaultLandingPage !== undefined && !VALID_LANDING_PAGES.has(String(raw.defaultLandingPage))) {
    errors.push('Default landing page must be a valid student-facing platform section.');
  }
  if (raw.defaultLayoutPreference !== undefined && !VALID_LAYOUTS.has(String(raw.defaultLayoutPreference))) {
    errors.push('Default layout preference must be "automatic", "mobile", "tablet", or "desktop".');
  }
  if (raw.defaultProgressionMode !== undefined && !VALID_PROGRESSION.has(String(raw.defaultProgressionMode))) {
    errors.push('Default progression mode must be "automatic" or "manual".');
  }
  if (raw.defaultProfileVisibility !== undefined && !VALID_VISIBILITY.has(String(raw.defaultProfileVisibility))) {
    errors.push('Default profile visibility must be "public" or "private".');
  }
  if (raw.autoShowOnboarding !== undefined && typeof raw.autoShowOnboarding !== 'boolean') {
    errors.push('Auto-show onboarding toggle must be a boolean.');
  }
  if (raw.defaultNotificationPrefs !== undefined) {
    if (
      !raw.defaultNotificationPrefs ||
      typeof raw.defaultNotificationPrefs !== 'object' ||
      Array.isArray(raw.defaultNotificationPrefs)
    ) {
      errors.push('Default notification preferences must be an object.');
    } else {
      const np = raw.defaultNotificationPrefs as Record<string, unknown>;
      for (const field of ['competitions', 'teamChat', 'securityAlerts', 'achievements'] as const) {
        if (np[field] !== undefined && typeof np[field] !== 'boolean') {
          errors.push(`Default notification preference "${field}" must be a boolean.`);
        }
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const merged = mergePlatformDefaults({
    ...currentDefaults,
    ...raw,
    defaultNotificationPrefs: {
      ...currentDefaults.defaultNotificationPrefs,
      ...(raw.defaultNotificationPrefs && typeof raw.defaultNotificationPrefs === 'object'
        ? (raw.defaultNotificationPrefs as Record<string, unknown>)
        : {}),
    },
  });

  return { ok: true, defaults: merged };
}

export type PlatformDefaultFieldKey = keyof PlatformDefaults;

export function getChangedPlatformDefaultKeys(
  prev: PlatformDefaults,
  next: PlatformDefaults,
): PlatformDefaultFieldKey[] {
  const changed: PlatformDefaultFieldKey[] = [];
  if (prev.defaultTheme !== next.defaultTheme) changed.push('defaultTheme');
  if (prev.defaultLearningLevel !== next.defaultLearningLevel) changed.push('defaultLearningLevel');
  if (prev.defaultLanguage !== next.defaultLanguage) changed.push('defaultLanguage');
  if (prev.defaultLandingPage !== next.defaultLandingPage) changed.push('defaultLandingPage');
  if (prev.defaultLayoutPreference !== next.defaultLayoutPreference) changed.push('defaultLayoutPreference');
  if (prev.defaultProgressionMode !== next.defaultProgressionMode) changed.push('defaultProgressionMode');
  if (prev.defaultProfileVisibility !== next.defaultProfileVisibility) changed.push('defaultProfileVisibility');
  if (prev.autoShowOnboarding !== next.autoShowOnboarding) changed.push('autoShowOnboarding');
  if (
    prev.defaultNotificationPrefs.competitions !== next.defaultNotificationPrefs.competitions ||
    prev.defaultNotificationPrefs.teamChat !== next.defaultNotificationPrefs.teamChat ||
    prev.defaultNotificationPrefs.securityAlerts !== next.defaultNotificationPrefs.securityAlerts ||
    prev.defaultNotificationPrefs.achievements !== next.defaultNotificationPrefs.achievements
  ) {
    changed.push('defaultNotificationPrefs');
  }
  return changed;
}

export interface UserSnapshotForDefaults {
  id: number;
  appearanceTheme: string;
  learningExperience: string;
  preferredLang: string;
  layoutPreference: string;
  progressionMode: string;
  profileVisibility: string;
  notificationPrefsJson: UserNotificationPrefs;
}

export function normalizeUserPrefMeta(
  raw: Record<string, unknown> | null | undefined,
): UserPreferenceOverridesMeta {
  if (!raw || typeof raw !== 'object') {
    return { landingPage: null, customized: {} };
  }
  const rawCust =
    raw.customized && typeof raw.customized === 'object'
      ? (raw.customized as Record<string, unknown>)
      : {};
  const customized: UserPreferenceCustomizationFlags = {};
  for (const key of [
    'theme',
    'learningLevel',
    'language',
    'landingPage',
    'layoutPreference',
    'progressionMode',
    'profileVisibility',
    'notificationPrefs',
  ] as const) {
    if (rawCust[key] === true) {
      customized[key] = true;
    }
  }
  return {
    landingPage: raw.landingPage ? normalizeLandingPage(raw.landingPage) : null,
    customized,
  };
}

function isNotificationPrefsEqual(a: UserNotificationPrefs, b: UserNotificationPrefs): boolean {
  return (
    Boolean(a.competitions) === Boolean(b.competitions) &&
    Boolean(a.teamChat) === Boolean(b.teamChat) &&
    Boolean(a.securityAlerts) === Boolean(b.securityAlerts) &&
    Boolean(a.achievements) === Boolean(b.achievements)
  );
}

/**
 * Pure propagation planner for updating existing users without silently overwriting personal choices.
 */
export function computeUserDefaultsPropagation(params: {
  user: UserSnapshotForDefaults;
  meta: UserPreferenceOverridesMeta | null | undefined;
  previousDefaults: PlatformDefaults;
  nextDefaults: PlatformDefaults;
  changedKeys: PlatformDefaultFieldKey[];
  applyScope: PlatformDefaultsApplyScope;
}): {
  userPatch: Partial<{
    appearanceTheme: AppearanceTheme;
    learningExperience: LearningExperience;
    preferredLang: PlatformLanguage;
    layoutPreference: LayoutPreference;
    progressionMode: ProgressionMode;
    profileVisibility: ProfileVisibility;
    notificationPrefsJson: UserNotificationPrefs;
  }>;
  nextMeta: UserPreferenceOverridesMeta;
  metaChanged: boolean;
  updatedFields: string[];
} | null {
  const { user, previousDefaults, nextDefaults, changedKeys, applyScope } = params;
  if (applyScope === 'new_users_only') return null;

  const targetKeys: PlatformDefaultFieldKey[] =
    changedKeys.length > 0
      ? changedKeys
      : [
          'defaultTheme',
          'defaultLearningLevel',
          'defaultLanguage',
          'defaultLandingPage',
          'defaultLayoutPreference',
          'defaultProgressionMode',
          'defaultProfileVisibility',
          'defaultNotificationPrefs',
        ];

  const existingMeta = params.meta ?? { landingPage: null, customized: {} };
  const hasExplicitMeta = Boolean(params.meta);
  const nextCustomized: UserPreferenceCustomizationFlags = { ...existingMeta.customized };
  let nextLandingPage = existingMeta.landingPage ?? null;
  let metaChanged = false;
  const userPatch: {
    appearanceTheme?: AppearanceTheme;
    learningExperience?: LearningExperience;
    preferredLang?: PlatformLanguage;
    layoutPreference?: LayoutPreference;
    progressionMode?: ProgressionMode;
    profileVisibility?: ProfileVisibility;
    notificationPrefsJson?: UserNotificationPrefs;
  } = {};
  const updatedFields: string[] = [];

  const forceAll = applyScope === 'all_users';

  const isLegacyCustomized = (
    currentValue: string,
    prevDefault: string,
    legacySystemBaseline: string,
  ): boolean => {
    if (hasExplicitMeta) return false;
    return currentValue !== prevDefault && currentValue !== legacySystemBaseline;
  };

  for (const key of targetKeys) {
    if (key === 'defaultTheme') {
      const customized =
        Boolean(existingMeta.customized.theme) ||
        isLegacyCustomized(user.appearanceTheme, previousDefaults.defaultTheme, 'dark');
      if (forceAll || !customized) {
        if (user.appearanceTheme !== nextDefaults.defaultTheme) {
          userPatch.appearanceTheme = nextDefaults.defaultTheme;
          updatedFields.push('defaultTheme');
        }
        if (forceAll && nextCustomized.theme) {
          delete nextCustomized.theme;
          metaChanged = true;
        }
      }
    } else if (key === 'defaultLearningLevel') {
      const customized =
        Boolean(existingMeta.customized.learningLevel) ||
        isLegacyCustomized(user.learningExperience, previousDefaults.defaultLearningLevel, 'beginner');
      if (forceAll || !customized) {
        if (user.learningExperience !== nextDefaults.defaultLearningLevel) {
          userPatch.learningExperience = nextDefaults.defaultLearningLevel;
          updatedFields.push('defaultLearningLevel');
        }
        if (forceAll && nextCustomized.learningLevel) {
          delete nextCustomized.learningLevel;
          metaChanged = true;
        }
      }
    } else if (key === 'defaultLanguage') {
      const customized =
        Boolean(existingMeta.customized.language) ||
        isLegacyCustomized(user.preferredLang, previousDefaults.defaultLanguage, 'en');
      if (forceAll || !customized) {
        if (user.preferredLang !== nextDefaults.defaultLanguage) {
          userPatch.preferredLang = nextDefaults.defaultLanguage;
          updatedFields.push('defaultLanguage');
        }
        if (forceAll && nextCustomized.language) {
          delete nextCustomized.language;
          metaChanged = true;
        }
      }
    } else if (key === 'defaultLandingPage') {
      const customized = Boolean(existingMeta.customized.landingPage);
      if (forceAll || !customized) {
        if (nextLandingPage !== nextDefaults.defaultLandingPage) {
          nextLandingPage = nextDefaults.defaultLandingPage;
          metaChanged = true;
          updatedFields.push('defaultLandingPage');
        }
        if (forceAll && nextCustomized.landingPage) {
          delete nextCustomized.landingPage;
          metaChanged = true;
        }
      }
    } else if (key === 'defaultLayoutPreference') {
      const customized =
        Boolean(existingMeta.customized.layoutPreference) ||
        isLegacyCustomized(user.layoutPreference, previousDefaults.defaultLayoutPreference, 'automatic');
      if (forceAll || !customized) {
        if (user.layoutPreference !== nextDefaults.defaultLayoutPreference) {
          userPatch.layoutPreference = nextDefaults.defaultLayoutPreference;
          updatedFields.push('defaultLayoutPreference');
        }
        if (forceAll && nextCustomized.layoutPreference) {
          delete nextCustomized.layoutPreference;
          metaChanged = true;
        }
      }
    } else if (key === 'defaultProgressionMode') {
      const customized =
        Boolean(existingMeta.customized.progressionMode) ||
        isLegacyCustomized(user.progressionMode, previousDefaults.defaultProgressionMode, 'automatic');
      if (forceAll || !customized) {
        if (user.progressionMode !== nextDefaults.defaultProgressionMode) {
          userPatch.progressionMode = nextDefaults.defaultProgressionMode;
          updatedFields.push('defaultProgressionMode');
        }
        if (forceAll && nextCustomized.progressionMode) {
          delete nextCustomized.progressionMode;
          metaChanged = true;
        }
      }
    } else if (key === 'defaultProfileVisibility') {
      const customized =
        Boolean(existingMeta.customized.profileVisibility) ||
        isLegacyCustomized(user.profileVisibility, previousDefaults.defaultProfileVisibility, 'public');
      if (forceAll || !customized) {
        if (user.profileVisibility !== nextDefaults.defaultProfileVisibility) {
          userPatch.profileVisibility = nextDefaults.defaultProfileVisibility;
          updatedFields.push('defaultProfileVisibility');
        }
        if (forceAll && nextCustomized.profileVisibility) {
          delete nextCustomized.profileVisibility;
          metaChanged = true;
        }
      }
    } else if (key === 'defaultNotificationPrefs') {
      const customized =
        Boolean(existingMeta.customized.notificationPrefs) ||
        (!hasExplicitMeta &&
          !isNotificationPrefsEqual(user.notificationPrefsJson, previousDefaults.defaultNotificationPrefs) &&
          !isNotificationPrefsEqual(
            user.notificationPrefsJson,
            INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs,
          ));
      if (forceAll || !customized) {
        if (!isNotificationPrefsEqual(user.notificationPrefsJson, nextDefaults.defaultNotificationPrefs)) {
          userPatch.notificationPrefsJson = { ...nextDefaults.defaultNotificationPrefs };
          updatedFields.push('defaultNotificationPrefs');
        }
        if (forceAll && nextCustomized.notificationPrefs) {
          delete nextCustomized.notificationPrefs;
          metaChanged = true;
        }
      }
    }
  }

  if (Object.keys(userPatch).length === 0 && !metaChanged) {
    return null;
  }

  return {
    userPatch,
    nextMeta: {
      landingPage: nextLandingPage,
      customized: nextCustomized,
    },
    metaChanged,
    updatedFields,
  };
}

export function getLandingPageLabel(section: LandingPageSection): string {
  return LANDING_PAGE_OPTIONS.find((o) => o.id === section)?.label ?? 'Home Dashboard';
}

export function getLanguageLabel(lang: PlatformLanguage): string {
  return PLATFORM_LANGUAGE_OPTIONS.find((o) => o.id === lang)?.nativeLabel ?? 'English (EN)';
}
