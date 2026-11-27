import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  onIdTokenChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  ensureAuthPersistence,
  googleAuthProvider,
  usingSameOriginAuthProxy,
} from '../lib/firebase';
import {
  formatFirebaseAuthError,
  parseNavSectionFromHash,
  parsePendingRedirectRecord,
  selectGoogleAuthStrategy,
  serializePendingRedirectRecord,
  type GoogleAuthStrategy,
  type PendingRedirectRecord,
} from '../lib/auth-helpers';
import type {
  AppearanceTheme,
  BookmarkItem,
  LandingPageSection,
  LayoutPreference,
  LearningExperience,
  LearningExperienceConfig,
  PlatformDefaults,
  PlatformLanguage,
  ProgressionMode,
  UserProfile,
} from '../types/kali';
import {
  DEFAULT_LEARNING_EXPERIENCE_CONFIG,
  normalizeAppearanceTheme,
  normalizeLearningExperience,
  normalizeProgressionMode,
  resolveEffectiveAppearanceTheme,
  type ProgressionEvaluation,
} from '../lib/domain/learning-experience';
import {
  INITIAL_PLATFORM_DEFAULTS,
  mergePlatformDefaults,
  normalizeLandingPage,
  normalizePlatformLanguage,
} from '../lib/domain/platform-defaults';
import { normalizeLayoutPreference } from '../lib/domain/responsive-layout';
import {
  normalizeTrackedSection,
  type PublicPresencePayload,
  type TrackedActivitySection,
} from '../lib/domain/presence';

const REDIRECT_PENDING_KEY = 'kali3977_auth_redirect_pending';
const LS_DEVICE_SESSION_KEY = 'kali3977_device_session_id';
const LS_THEME_KEY = 'kali3977_theme';
const LS_THEME_DIRTY_KEY = 'kali3977_theme_dirty';
const LS_EXPERIENCE_KEY = 'kali3977_learning_experience';
const LS_EXPERIENCE_DIRTY_KEY = 'kali3977_learning_experience_dirty';
const LS_LANG_KEY = 'kali3977_preferred_lang';
const LS_LANG_DIRTY_KEY = 'kali3977_preferred_lang_dirty';
const LS_LANDING_PAGE_KEY = 'kali3977_landing_page';
const LS_LANDING_PAGE_DIRTY_KEY = 'kali3977_landing_page_dirty';
const LS_PROGRESSION_KEY = 'kali3977_progression_mode';
const LS_LAYOUT_PREF_KEY = 'kali3977_layout_preference';
const LS_LAYOUT_DIRTY_KEY = 'kali3977_layout_preference_dirty';
const LS_ONBOARDING_KEY = 'kali3977_onboarding_completed';
const LS_GOAL_KEY = 'kali3977_onboarding_goal';
const LS_BOOKMARKS_KEY = 'kali3977_bookmarks';

const DEFAULT_API_TIMEOUT_MS = 25_000;
const TOKEN_TIMEOUT_MS = 10_000;
const INIT_AUTH_FAILSAFE_MS = 10_000;
const SIGNIN_SLOW_THRESHOLD_MS = 8_000;
const SIGNIN_WATCHDOG_MS = 90_000;

class ApiFetchError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiFetchError';
    this.status = status;
    this.code = code;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new ApiFetchError(408, 'auth/timeout', timeoutMessage));
    }, ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function generateSafeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function getOrCreateDeviceSessionId(): string {
  if (typeof window === 'undefined') return generateSafeId('sess');
  try {
    // Store session identifier in sessionStorage (tab-scoped, cleared on browser close) instead of persistent localStorage (M-09)
    const existingSession = window.sessionStorage.getItem(LS_DEVICE_SESSION_KEY);
    if (existingSession && /^[a-zA-Z0-9_-]{12,128}$/.test(existingSession)) {
      return existingSession;
    }
    // Migrate/cleanup any legacy localStorage key cleanly
    window.localStorage.removeItem(LS_DEVICE_SESSION_KEY);
    const created = generateSafeId('sess');
    window.sessionStorage.setItem(LS_DEVICE_SESSION_KEY, created);
    return created;
  } catch {
    return generateSafeId('sess');
  }
}

function rotateDeviceSessionId(): string {
  const next = generateSafeId('sess');
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(LS_DEVICE_SESSION_KEY, next);
      window.localStorage.removeItem(LS_DEVICE_SESSION_KEY);
    } catch {
      // Ignore storage access errors
    }
  }
  return next;
}

function readPendingRedirectRecord(): PendingRedirectRecord | null {
  if (typeof window === 'undefined') return null;
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      const parsed = parsePendingRedirectRecord(storage.getItem(REDIRECT_PENDING_KEY));
      if (parsed) return parsed;
    } catch {
      // Ignore storage access restrictions
    }
  }
  return null;
}

function writePendingRedirectRecord(record: PendingRedirectRecord): void {
  if (typeof window === 'undefined') return;
  const serialized = serializePendingRedirectRecord(record);
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      storage.setItem(REDIRECT_PENDING_KEY, serialized);
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  }
}

function clearPendingRedirectRecord(): void {
  if (typeof window === 'undefined') return;
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      storage.removeItem(REDIRECT_PENDING_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }
}

function restoreReturnSection(record: PendingRedirectRecord | null): void {
  if (typeof window === 'undefined' || !record?.returnSection) return;
  const current = parseNavSectionFromHash(window.location.hash);
  if (current === record.returnSection) return;
  window.location.hash = `#${record.returnSection}`;
}

interface Membership {
  teamId: number;
  teamName: string;
  teamCode: string;
  roleInTeam: string;
  competitionId: number | null;
  campusId: number | null;
}

interface RemovedMembership {
  teamId: number;
  teamName: string;
  roleInTeam: string;
  removalStatus: string;
  removalReason: string | null;
  removalExpiresAt: string | null;
  competitionId: number | null;
}

interface SessionRecord {
  id: number;
  sessionId: string;
  userAgent: string;
  ipAddress: string;
  revoked: boolean;
  expiresAt: string;
  createdAt: string;
}

interface LoginRecord {
  id: number;
  ipAddress: string;
  userAgent: string;
  status: string;
  createdAt: string;
}

export interface ProgressionSummaryState extends ProgressionEvaluation {
  completedLessonsCount: number;
  completedLabsCount: number;
  solvedChallengesCount: number;
  completedMissionsCount: number;
}

interface AuthContextValue {
  firebaseUser: User | null;
  user: UserProfile | null;
  memberships: Membership[];
  removedMemberships: RemovedMembership[];
  sessions: SessionRecord[];
  loginHistory: LoginRecord[];
  unreadNotifications: number;
  loading: boolean;
  authPending: boolean;
  authSlow: boolean;
  authError: string | null;
  authErrorCode: string | null;
  canRetryWithPopup: boolean;
  canRetryWithRedirect: boolean;
  onlineCount: number | null;
  showOnlineCounter: boolean;
  viewerCanSeeOnlineCounter: boolean;
  setActivitySection: (section: TrackedActivitySection) => void;
  lastWsEvent: Record<string, unknown> | null;
  theme: AppearanceTheme;
  resolvedTheme: 'light' | 'dark';
  appearanceTheme: AppearanceTheme;
  learningExperience: LearningExperience;
  progressionMode: ProgressionMode;
  layoutPreference: LayoutPreference;
  preferredLang: PlatformLanguage;
  landingPage: LandingPageSection;
  platformDefaults: PlatformDefaults;
  onboardingCompleted: boolean;
  onboardingGoal: string;
  pendingThemeUpgrade: LearningExperience | null;
  learningConfig: LearningExperienceConfig;
  progressionSummary: ProgressionSummaryState | null;
  bookmarks: BookmarkItem[];
  toggleTheme: () => void;
  setAppearanceTheme: (next: AppearanceTheme) => Promise<void>;
  setLearningExperience: (next: LearningExperience) => Promise<void>;
  setProgressionMode: (next: ProgressionMode) => Promise<void>;
  setLayoutPreference: (next: LayoutPreference) => Promise<void>;
  setPreferredLang: (next: PlatformLanguage) => Promise<void>;
  setLandingPage: (next: LandingPageSection) => Promise<void>;
  resetPreferencesToDefaults: () => Promise<void>;
  completeOnboarding: (opts: { experience?: LearningExperience; goal?: string; skipped?: boolean }) => Promise<void>;
  respondToThemeUpgrade: (decision: 'accept' | 'decline') => Promise<void>;
  toggleBookmark: (item: { type: BookmarkItem['type']; slug: string; title: string }) => Promise<boolean>;
  hasBookmark: (type: BookmarkItem['type'], slug: string) => boolean;
  clearAuthError: () => void;
  cancelPendingSignIn: () => void;
  loginWithGoogle: (forceStrategy?: GoogleAuthStrategy | unknown) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  sendWsMessage: (payload: Record<string, unknown>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function detectIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [removedMemberships, setRemovedMemberships] = useState<RemovedMembership[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [authPending, setAuthPending] = useState(false);
  const [authSlow, setAuthSlow] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [canRetryWithPopup, setCanRetryWithPopup] = useState(false);
  const [canRetryWithRedirect, setCanRetryWithRedirect] = useState(false);
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [showOnlineCounter, setShowOnlineCounter] = useState<boolean>(true);
  const [viewerCanSeeOnlineCounter, setViewerCanSeeOnlineCounter] = useState<boolean>(false);
  const [heartbeatIntervalSeconds, setHeartbeatIntervalSeconds] = useState<number>(25);
  const [lastWsEvent, setLastWsEvent] = useState<Record<string, unknown> | null>(null);
  const [platformDefaults, setPlatformDefaults] = useState<PlatformDefaults>(INITIAL_PLATFORM_DEFAULTS);
  const [theme, setTheme] = useState<AppearanceTheme>(() => {
    if (typeof window !== 'undefined') {
      const dirty = window.localStorage.getItem(LS_THEME_DIRTY_KEY) === 'true';
      if (dirty) {
        return normalizeAppearanceTheme(window.localStorage.getItem(LS_THEME_KEY), INITIAL_PLATFORM_DEFAULTS.defaultTheme);
      }
      return normalizeAppearanceTheme(window.localStorage.getItem(LS_THEME_KEY), INITIAL_PLATFORM_DEFAULTS.defaultTheme);
    }
    return INITIAL_PLATFORM_DEFAULTS.defaultTheme;
  });
  const [learningExperience, setLearningExperienceState] = useState<LearningExperience>(() => {
    if (typeof window !== 'undefined') {
      return normalizeLearningExperience(window.localStorage.getItem(LS_EXPERIENCE_KEY), INITIAL_PLATFORM_DEFAULTS.defaultLearningLevel);
    }
    return INITIAL_PLATFORM_DEFAULTS.defaultLearningLevel;
  });
  const [progressionMode, setProgressionModeState] = useState<ProgressionMode>(() => {
    if (typeof window !== 'undefined') {
      return normalizeProgressionMode(window.localStorage.getItem(LS_PROGRESSION_KEY), INITIAL_PLATFORM_DEFAULTS.defaultProgressionMode);
    }
    return INITIAL_PLATFORM_DEFAULTS.defaultProgressionMode;
  });
  const [layoutPreference, setLayoutPreferenceState] = useState<LayoutPreference>(() => {
    if (typeof window !== 'undefined') {
      return normalizeLayoutPreference(window.localStorage.getItem(LS_LAYOUT_PREF_KEY), INITIAL_PLATFORM_DEFAULTS.defaultLayoutPreference);
    }
    return INITIAL_PLATFORM_DEFAULTS.defaultLayoutPreference;
  });
  const [preferredLang, setPreferredLangState] = useState<PlatformLanguage>(() => {
    if (typeof window !== 'undefined') {
      return normalizePlatformLanguage(window.localStorage.getItem(LS_LANG_KEY), INITIAL_PLATFORM_DEFAULTS.defaultLanguage);
    }
    return INITIAL_PLATFORM_DEFAULTS.defaultLanguage;
  });
  const [landingPage, setLandingPageState] = useState<LandingPageSection>(() => {
    if (typeof window !== 'undefined') {
      return normalizeLandingPage(window.localStorage.getItem(LS_LANDING_PAGE_KEY), INITIAL_PLATFORM_DEFAULTS.defaultLandingPage);
    }
    return INITIAL_PLATFORM_DEFAULTS.defaultLandingPage;
  });
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem(LS_ONBOARDING_KEY) === 'true';
    }
    return false;
  });
  const [onboardingGoal, setOnboardingGoal] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem(LS_GOAL_KEY) || '';
    }
    return '';
  });
  const [pendingThemeUpgrade, setPendingThemeUpgrade] = useState<LearningExperience | null>(null);
  const [learningConfig, setLearningConfig] = useState<LearningExperienceConfig>(DEFAULT_LEARNING_EXPERIENCE_CONFIG);
  const [progressionSummary, setProgressionSummary] = useState<ProgressionSummaryState | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(LS_BOOKMARKS_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  const tokenRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const authInFlightRef = useRef<boolean>(false);
  const signInAttemptIdRef = useRef<number>(0);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileSyncRef = useRef<Promise<void> | null>(null);
  const profileSyncUidRef = useRef<string>('guest');
  const profileSyncSeqRef = useRef<number>(0);
  const sessionIdRef = useRef<string>(getOrCreateDeviceSessionId());
  const tabIdRef = useRef<string>(generateSafeId('tab'));
  const activitySectionRef = useRef<TrackedActivitySection>('home');

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemPrefersDark(event.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = resolveEffectiveAppearanceTheme(theme, systemPrefersDark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('kali-theme-switching');
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.setAttribute('data-theme-mode', theme);
    root.setAttribute('data-resolved-theme', resolvedTheme);
    void root.offsetHeight;
    const rafId = window.requestAnimationFrame(() => {
      root.classList.remove('kali-theme-switching');
    });
    try {
      window.localStorage.setItem(LS_THEME_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      root.classList.remove('kali-theme-switching');
    };
  }, [theme, resolvedTheme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_EXPERIENCE_KEY, learningExperience);
    } catch {
      // Ignore storage access errors
    }
  }, [learningExperience]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_PROGRESSION_KEY, progressionMode);
    } catch {
      // Ignore storage access errors
    }
  }, [progressionMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_LAYOUT_PREF_KEY, layoutPreference);
    } catch {
      // Ignore storage access errors
    }
  }, [layoutPreference]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_LANG_KEY, preferredLang);
    } catch {
      // Ignore storage access errors
    }
  }, [preferredLang]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_LANDING_PAGE_KEY, landingPage);
    } catch {
      // Ignore storage access errors
    }
  }, [landingPage]);

  useEffect(() => {
    window.localStorage.setItem(LS_ONBOARDING_KEY, onboardingCompleted ? 'true' : 'false');
  }, [onboardingCompleted]);

  useEffect(() => {
    window.localStorage.setItem(LS_GOAL_KEY, onboardingGoal);
  }, [onboardingGoal]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookmarks]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
    setCanRetryWithPopup(false);
    setCanRetryWithRedirect(false);
  }, []);

  const clearSignInTimers = useCallback(() => {
    if (slowTimerRef.current) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    if (watchdogTimerRef.current) {
      clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
    setAuthSlow(false);
  }, []);

  const cancelPendingSignIn = useCallback(() => {
    signInAttemptIdRef.current += 1;
    clearSignInTimers();
    clearPendingRedirectRecord();
    authInFlightRef.current = false;
    setAuthPending(false);
    setAuthErrorCode('auth/user-cancelled');
    setAuthError('Sign-in was cancelled. Click Sign In to try again.');
    setCanRetryWithPopup(true);
    setCanRetryWithRedirect(!detectIframe());
  }, [clearSignInTimers]);

  const apiFetch = useCallback(async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiFetchError(
        0,
        'auth/offline',
        'You appear to be offline. Reconnect to the internet and try again.',
      );
    }

    const headers = new Headers(options.headers || {});
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
    }
    const current = auth.currentUser;
    if (current) {
      const freshToken = await withTimeout(
        current.getIdToken(),
        TOKEN_TIMEOUT_MS,
        'Timed out while refreshing your authentication token. Please try again.',
      );
      tokenRef.current = freshToken;
      headers.set('Authorization', `Bearer ${freshToken}`);
      headers.set('x-kali-session-id', sessionIdRef.current);
    } else if (tokenRef.current) {
      headers.set('Authorization', `Bearer ${tokenRef.current}`);
      headers.set('x-kali-session-id', sessionIdRef.current);
    }

    const controller = new AbortController();
    const externalSignal = options.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_API_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(url, { ...options, headers, signal: controller.signal });
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError') {
        throw new ApiFetchError(
          408,
          'auth/timeout',
          'The server took too long to respond. Check your connection and try again.',
        );
      }
      throw new ApiFetchError(
        0,
        'auth/network-request-failed',
        'Unable to reach the Kali3977 server. Check your internet connection and retry.',
      );
    } finally {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      if (!res.ok) {
        const code = res.status >= 500 ? 'auth/backend-unavailable' : 'auth/unknown';
        throw new ApiFetchError(
          res.status,
          code,
          res.status >= 500
            ? 'The authentication service is temporarily unavailable. Please retry in a moment.'
            : `Request failed (HTTP ${res.status})`,
        );
      }
      return (await res.text()) as unknown as T;
    }
    const data = (await res.json()) as { error?: string; code?: string };
    if (!res.ok) {
      const fallbackCode =
        res.status === 401
          ? 'auth/session-expired'
          : res.status === 403
            ? 'auth/account-suspended'
            : res.status >= 500
              ? 'auth/backend-unavailable'
              : 'auth/unknown';
      throw new ApiFetchError(
        res.status,
        typeof data.code === 'string' && data.code ? data.code : fallbackCode,
        data.error || `Request failed (${res.status})`,
      );
    }
    return data as T;
  }, []);

  const applyPublicPresence = useCallback((p?: Partial<PublicPresencePayload> | null) => {
    if (!p) return;
    if (typeof p.showOnlineCounter === 'boolean') {
      setShowOnlineCounter(p.showOnlineCounter);
    }
    if (typeof p.viewerCanSeeCounter === 'boolean') {
      setViewerCanSeeOnlineCounter(p.viewerCanSeeCounter);
    }
    if (p.onlinePlayersCount === null || typeof p.onlinePlayersCount === 'number') {
      setOnlineCount(p.onlinePlayersCount);
    }
    if (typeof p.heartbeatIntervalSeconds === 'number' && p.heartbeatIntervalSeconds >= 10) {
      setHeartbeatIntervalSeconds(p.heartbeatIntervalSeconds);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const currentUid = auth.currentUser?.uid ?? 'guest';
    // Only coalesce onto an in-flight sync for the SAME identity (never coalesce an authenticated sync onto a guest sync!)
    if (profileSyncRef.current && profileSyncUidRef.current === currentUid) {
      return profileSyncRef.current;
    }

    const seq = ++profileSyncSeqRef.current;
    profileSyncUidRef.current = currentUid;

    type AuthMePayload = {
      authenticated: boolean;
      user: UserProfile | null;
      learningExperienceConfig?: LearningExperienceConfig;
      platformDefaults?: PlatformDefaults;
      presence?: PublicPresencePayload;
      progressionSummary?: ProgressionSummaryState;
      memberships?: Membership[];
      removedMemberships?: RemovedMembership[];
      sessions?: SessionRecord[];
      loginHistory?: LoginRecord[];
      unreadNotifications?: number;
    };

    const fetchAuthMeWithRetry = async (): Promise<AuthMePayload> => {
      try {
        return await apiFetch<AuthMePayload>('/api/auth/me');
      } catch (err) {
        // If an authenticated user's Firebase token expired, force-refresh ONCE and retry
        if (
          err instanceof ApiFetchError &&
          err.status === 401 &&
          auth.currentUser &&
          err.code !== 'auth/session-revoked'
        ) {
          const refreshedToken = await withTimeout(
            auth.currentUser.getIdToken(true),
            TOKEN_TIMEOUT_MS,
            'Timed out while refreshing expired session token.',
          );
          tokenRef.current = refreshedToken;
          return await apiFetch<AuthMePayload>('/api/auth/me');
        }
        throw err;
      }
    };

    const syncTask = (async () => {
      try {
        const data = await fetchAuthMeWithRetry();
        if (seq !== profileSyncSeqRef.current) {
          return;
        }
        const resolvedDefaults = data.platformDefaults
          ? mergePlatformDefaults(data.platformDefaults as unknown as Record<string, unknown>)
          : INITIAL_PLATFORM_DEFAULTS;
        setPlatformDefaults(resolvedDefaults);
        if (data.presence) {
          applyPublicPresence(data.presence);
        }
        if (data.learningExperienceConfig) {
          setLearningConfig(data.learningExperienceConfig);
        }
        if (data.authenticated && data.user) {
          setUser(data.user);
          setMemberships(data.memberships || []);
          setRemovedMemberships(data.removedMemberships || []);
          setSessions(data.sessions || []);
          setLoginHistory(data.loginHistory || []);
          setUnreadNotifications(data.unreadNotifications ?? 0);
          setProgressionSummary(data.progressionSummary ?? null);

          if (data.user.appearanceTheme === 'light' || data.user.appearanceTheme === 'dark') {
            setTheme(data.user.appearanceTheme);
          } else {
            setTheme(resolvedDefaults.defaultTheme);
          }
          setLearningExperienceState(
            normalizeLearningExperience(data.user.learningExperience, resolvedDefaults.defaultLearningLevel),
          );
          setProgressionModeState(
            normalizeProgressionMode(data.user.progressionMode, resolvedDefaults.defaultProgressionMode),
          );
          setPreferredLangState(
            normalizePlatformLanguage(data.user.preferredLang, resolvedDefaults.defaultLanguage),
          );
          setLandingPageState(
            normalizeLandingPage(data.user.landingPage, resolvedDefaults.defaultLandingPage),
          );

          // Safely migrate a guest's explicit layout choice on sign-in, otherwise hydrate from user profile
          const serverLayout = normalizeLayoutPreference(
            data.user.layoutPreference,
            resolvedDefaults.defaultLayoutPreference,
          );
          let guestLayoutDirty = false;
          let guestLayout: LayoutPreference = resolvedDefaults.defaultLayoutPreference;
          try {
            guestLayoutDirty = window.localStorage.getItem(LS_LAYOUT_DIRTY_KEY) === 'true';
            guestLayout = normalizeLayoutPreference(
              window.localStorage.getItem(LS_LAYOUT_PREF_KEY),
              resolvedDefaults.defaultLayoutPreference,
            );
          } catch {
            guestLayoutDirty = false;
          }

          if (guestLayoutDirty) {
            setLayoutPreferenceState(guestLayout);
            try {
              window.localStorage.removeItem(LS_LAYOUT_DIRTY_KEY);
            } catch {
              // Ignore
            }
            if (guestLayout !== serverLayout) {
              try {
                await apiFetch('/api/profile/experience', {
                  method: 'POST',
                  body: JSON.stringify({ layoutPreference: guestLayout }),
                });
              } catch {
                // Local preference remains intact; next change syncs again
              }
            }
          } else {
            setLayoutPreferenceState(serverLayout);
          }

          setOnboardingCompleted(Boolean(data.user.onboardingCompleted));
          setOnboardingGoal(data.user.onboardingGoal || '');
          setPendingThemeUpgrade(data.user.pendingThemeUpgrade ?? null);
          if (Array.isArray(data.user.bookmarks)) {
            setBookmarks(data.user.bookmarks);
          }
        } else {
          setUser(null);
          setMemberships([]);
          setRemovedMemberships([]);
          setSessions([]);
          setLoginHistory([]);
          setUnreadNotifications(0);
          setPendingThemeUpgrade(null);
          setProgressionSummary(null);

          // First-time visitors and uncustomized guests follow Admin Platform Defaults automatically
          let guestThemeDirty = false;
          let guestExpDirty = false;
          let guestLayoutDirty = false;
          let guestLangDirty = false;
          let guestLandingDirty = false;
          try {
            guestThemeDirty = window.localStorage.getItem(LS_THEME_DIRTY_KEY) === 'true';
            guestExpDirty = window.localStorage.getItem(LS_EXPERIENCE_DIRTY_KEY) === 'true';
            guestLayoutDirty = window.localStorage.getItem(LS_LAYOUT_DIRTY_KEY) === 'true';
            guestLangDirty = window.localStorage.getItem(LS_LANG_DIRTY_KEY) === 'true';
            guestLandingDirty = window.localStorage.getItem(LS_LANDING_PAGE_DIRTY_KEY) === 'true';
          } catch {
            // Ignore storage errors
          }
          if (!guestThemeDirty) {
            setTheme(resolvedDefaults.defaultTheme);
          }
          if (!guestExpDirty) {
            setLearningExperienceState(resolvedDefaults.defaultLearningLevel);
          }
          if (!guestLayoutDirty) {
            setLayoutPreferenceState(resolvedDefaults.defaultLayoutPreference);
          }
          if (!guestLangDirty) {
            setPreferredLangState(resolvedDefaults.defaultLanguage);
          }
          if (!guestLandingDirty) {
            setLandingPageState(resolvedDefaults.defaultLandingPage);
          }
          setProgressionModeState(resolvedDefaults.defaultProgressionMode);
        }
      } catch (err) {
        if (seq !== profileSyncSeqRef.current) {
          return;
        }
        console.error('Failed to sync profile:', err);
        const status = err instanceof ApiFetchError ? err.status : 0;

        // If session expired/revoked (401) or account banned/suspended (403), cleanly terminate stale local auth state
        if (auth.currentUser && (status === 401 || status === 403)) {
          tokenRef.current = null;
          setUser(null);
          setFirebaseUser(null);
          setMemberships([]);
          setRemovedMemberships([]);
          setSessions([]);
          setLoginHistory([]);
          setUnreadNotifications(0);
          if (status === 401) {
            sessionIdRef.current = rotateDeviceSessionId();
          }
          await signOut(auth).catch(() => {});
        }

        if (auth.currentUser || status === 401 || status === 403 || status >= 500) {
          const formatted = formatFirebaseAuthError(err, {
            currentHost: typeof window !== 'undefined' ? window.location.hostname : undefined,
            isInIframe: detectIframe(),
          });
          setAuthErrorCode(formatted.code);
          setAuthError(formatted.message);
          setCanRetryWithPopup(formatted.canRetryWithPopup);
          setCanRetryWithRedirect(formatted.canRetryWithRedirect);
        }
      }
    })();

    profileSyncRef.current = syncTask;
    try {
      await syncTask;
    } finally {
      if (profileSyncRef.current === syncTask) {
        profileSyncRef.current = null;
      }
    }
  }, [apiFetch, applyPublicPresence]);

  const setAppearanceTheme = useCallback(
    async (next: AppearanceTheme) => {
      setTheme(next);
      if (auth.currentUser) {
        try {
          window.localStorage.removeItem(LS_THEME_DIRTY_KEY);
        } catch {
          // Ignore
        }
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({ appearanceTheme: next }),
          });
        } catch {
          // Local storage remains updated
        }
      } else {
        try {
          window.localStorage.setItem(LS_THEME_DIRTY_KEY, 'true');
        } catch {
          // Ignore
        }
      }
    },
    [apiFetch],
  );

  const toggleTheme = useCallback(() => {
    const next: AppearanceTheme =
      theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    void setAppearanceTheme(next);
  }, [setAppearanceTheme, theme]);

  const setLearningExperience = useCallback(
    async (next: LearningExperience) => {
      setLearningExperienceState(next);
      setPendingThemeUpgrade(null);
      if (auth.currentUser) {
        try {
          window.localStorage.removeItem(LS_EXPERIENCE_DIRTY_KEY);
        } catch {
          // Ignore
        }
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({ learningExperience: next }),
          });
          await refreshProfile();
        } catch {
          // Local fallback stays active
        }
      } else {
        try {
          window.localStorage.setItem(LS_EXPERIENCE_DIRTY_KEY, 'true');
        } catch {
          // Ignore
        }
      }
    },
    [apiFetch, refreshProfile],
  );

  const setProgressionMode = useCallback(
    async (next: ProgressionMode) => {
      setProgressionModeState(next);
      if (auth.currentUser) {
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({ progressionMode: next }),
          });
          await refreshProfile();
        } catch {
          // Local fallback stays active
        }
      }
    },
    [apiFetch, refreshProfile],
  );

  const setLayoutPreference = useCallback(
    async (nextInput: LayoutPreference) => {
      const next = normalizeLayoutPreference(nextInput, 'automatic');
      setLayoutPreferenceState(next);
      try {
        window.localStorage.setItem(LS_LAYOUT_PREF_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
      if (auth.currentUser) {
        try {
          window.localStorage.removeItem(LS_LAYOUT_DIRTY_KEY);
        } catch {
          // Ignore
        }
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({ layoutPreference: next }),
          });
        } catch {
          // Local fallback stays active
        }
      } else {
        try {
          window.localStorage.setItem(LS_LAYOUT_DIRTY_KEY, 'true');
        } catch {
          // Ignore
        }
      }
    },
    [apiFetch],
  );

  const setPreferredLang = useCallback(
    async (nextInput: PlatformLanguage) => {
      const next = normalizePlatformLanguage(nextInput, platformDefaults.defaultLanguage);
      setPreferredLangState(next);
      if (auth.currentUser) {
        try {
          window.localStorage.removeItem(LS_LANG_DIRTY_KEY);
        } catch {
          // Ignore
        }
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({ preferredLang: next }),
          });
          await refreshProfile();
        } catch {
          // Local fallback stays active
        }
      } else {
        try {
          window.localStorage.setItem(LS_LANG_DIRTY_KEY, 'true');
        } catch {
          // Ignore
        }
      }
    },
    [apiFetch, platformDefaults.defaultLanguage, refreshProfile],
  );

  const setLandingPage = useCallback(
    async (nextInput: LandingPageSection) => {
      const next = normalizeLandingPage(nextInput, platformDefaults.defaultLandingPage);
      setLandingPageState(next);
      if (auth.currentUser) {
        try {
          window.localStorage.removeItem(LS_LANDING_PAGE_DIRTY_KEY);
        } catch {
          // Ignore
        }
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({ landingPage: next }),
          });
          await refreshProfile();
        } catch {
          // Local fallback stays active
        }
      } else {
        try {
          window.localStorage.setItem(LS_LANDING_PAGE_DIRTY_KEY, 'true');
        } catch {
          // Ignore
        }
      }
    },
    [apiFetch, platformDefaults.defaultLandingPage, refreshProfile],
  );

  const resetPreferencesToDefaults = useCallback(async () => {
    try {
      for (const key of [
        LS_THEME_DIRTY_KEY,
        LS_EXPERIENCE_DIRTY_KEY,
        LS_LANG_DIRTY_KEY,
        LS_LANDING_PAGE_DIRTY_KEY,
        LS_LAYOUT_DIRTY_KEY,
      ]) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access restrictions
    }
    if (auth.currentUser) {
      await apiFetch('/api/profile/reset-defaults', { method: 'POST' });
      await refreshProfile();
    } else {
      setTheme(platformDefaults.defaultTheme);
      setLearningExperienceState(platformDefaults.defaultLearningLevel);
      setPreferredLangState(platformDefaults.defaultLanguage);
      setLandingPageState(platformDefaults.defaultLandingPage);
      setLayoutPreferenceState(platformDefaults.defaultLayoutPreference);
      setProgressionModeState(platformDefaults.defaultProgressionMode);
    }
  }, [apiFetch, platformDefaults, refreshProfile]);

  const completeOnboarding = useCallback(
    async (opts: { experience?: LearningExperience; goal?: string; skipped?: boolean }) => {
      setOnboardingCompleted(true);
      if (opts.experience) {
        setLearningExperienceState(opts.experience);
      }
      if (typeof opts.goal === 'string') {
        setOnboardingGoal(opts.goal);
      }
      if (auth.currentUser) {
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({
              onboardingCompleted: true,
              learningExperience: opts.experience,
              onboardingGoal: opts.goal,
            }),
          });
          await refreshProfile();
        } catch {
          // Local fallback stays active
        }
      }
    },
    [apiFetch, refreshProfile],
  );

  const respondToThemeUpgrade = useCallback(
    async (decision: 'accept' | 'decline') => {
      if (decision === 'accept' && pendingThemeUpgrade) {
        setLearningExperienceState(pendingThemeUpgrade);
      }
      setPendingThemeUpgrade(null);
      if (auth.currentUser) {
        try {
          await apiFetch('/api/profile/experience', {
            method: 'POST',
            body: JSON.stringify({ upgradeDecision: decision }),
          });
          await refreshProfile();
        } catch {
          // Ignore network glitches
        }
      }
    },
    [apiFetch, pendingThemeUpgrade, refreshProfile],
  );

  const toggleBookmark = useCallback(
    async (item: { type: BookmarkItem['type']; slug: string; title: string }): Promise<boolean> => {
      if (auth.currentUser) {
        const res = await apiFetch<{ bookmarked: boolean; bookmarks: BookmarkItem[] }>('/api/profile/bookmarks/toggle', {
          method: 'POST',
          body: JSON.stringify(item),
        });
        setBookmarks(res.bookmarks || []);
        return res.bookmarked;
      }
      let nextState = false;
      setBookmarks((prev) => {
        const exists = prev.some((b) => b.type === item.type && b.slug === item.slug);
        if (exists) {
          nextState = false;
          return prev.filter((b) => !(b.type === item.type && b.slug === item.slug));
        }
        nextState = true;
        return [{ ...item, addedAt: new Date().toISOString() }, ...prev].slice(0, 100);
      });
      return nextState;
    },
    [apiFetch],
  );

  const hasBookmark = useCallback(
    (type: BookmarkItem['type'], slug: string) => bookmarks.some((b) => b.type === type && b.slug === slug),
    [bookmarks],
  );

  useEffect(() => {
    let active = true;
    let unsubAuth: (() => void) | undefined;
    let unsubToken: (() => void) | undefined;

    // Failsafe: never allow initial auth bootstrap to spin indefinitely
    const failsafeTimer = setTimeout(() => {
      if (active) {
        setLoading(false);
      }
    }, INIT_AUTH_FAILSAFE_MS);

    const handlePageShow = (evt: PageTransitionEvent) => {
      if (!evt.persisted) return;
      // Mobile browser restored page from bfcache after redirect or Back navigation
      clearSignInTimers();
      authInFlightRef.current = false;
      setAuthPending(false);
      clearPendingRedirectRecord();
      if (auth.currentUser) {
        void refreshProfile();
      }
    };

    window.addEventListener('pageshow', handlePageShow);

    const initAuth = async () => {
      try {
        await withTimeout(
          ensureAuthPersistence(),
          6_000,
          'Auth persistence initialization timed out.',
        ).catch(() => {});

        const pendingRedirect = readPendingRedirectRecord();
        clearPendingRedirectRecord();

        try {
          const redirectResult = await withTimeout(
            getRedirectResult(auth),
            8_000,
            'Timed out waiting for Google redirect sign-in result.',
          );

          if (redirectResult?.user) {
            tokenRef.current = await withTimeout(
              redirectResult.user.getIdToken(),
              TOKEN_TIMEOUT_MS,
              'Timed out retrieving authentication token.',
            );
            restoreReturnSection(pendingRedirect);
            if (active) {
              setFirebaseUser(redirectResult.user);
              clearAuthError();
            }
          } else if (pendingRedirect) {
            await withTimeout(auth.authStateReady(), 5_000, 'Timed out waiting for auth state.');
            if (active && auth.currentUser) {
              tokenRef.current = await withTimeout(
                auth.currentUser.getIdToken(),
                TOKEN_TIMEOUT_MS,
                'Timed out retrieving authentication token.',
              );
              restoreReturnSection(pendingRedirect);
              clearAuthError();
            } else if (active && !auth.currentUser) {
              const urlParams = new URLSearchParams(window.location.search);
              const oauthErr = urlParams.get('error');
              const isInIframe = detectIframe();
              if (oauthErr === 'access_denied') {
                const formatted = formatFirebaseAuthError(
                  { code: 'auth/redirect-cancelled-by-user' },
                  { currentHost: window.location.hostname, method: 'redirect', isInIframe },
                );
                setAuthErrorCode(formatted.code);
                setAuthError(formatted.message);
                setCanRetryWithPopup(formatted.canRetryWithPopup);
                setCanRetryWithRedirect(formatted.canRetryWithRedirect);
              } else if (usingSameOriginAuthProxy) {
                setAuthErrorCode('auth/redirect-cancelled-by-user');
                setAuthError(
                  'Google redirect sign-in returned without an active session. If you cancelled or navigated back, please try again or use Popup Sign-In.',
                );
                setCanRetryWithPopup(true);
                setCanRetryWithRedirect(!isInIframe);
              } else {
                setAuthErrorCode('auth/redirect-storage-partitioned');
                setAuthError(
                  'Redirect sign-in returned without an active session on this browser origin. Click Retry Sign-In to sign in with Google Popup.',
                );
                setCanRetryWithPopup(true);
                setCanRetryWithRedirect(false);
              }
            }
          }
        } catch (redirectErr) {
          if (active) {
            const formatted = formatFirebaseAuthError(redirectErr, {
              currentHost: window.location.hostname,
              method: 'redirect',
              isInIframe: detectIframe(),
            });
            setAuthErrorCode(formatted.code);
            setAuthError(formatted.message);
            setCanRetryWithPopup(formatted.canRetryWithPopup);
            setCanRetryWithRedirect(formatted.canRetryWithRedirect);
          }
        }

        if (!active) return;

        unsubToken = onIdTokenChanged(auth, async (fbUser) => {
          if (!active) return;
          if (fbUser) {
            try {
              tokenRef.current = await withTimeout(
                fbUser.getIdToken(),
                TOKEN_TIMEOUT_MS,
                'Timed out refreshing token.',
              );
            } catch {
              tokenRef.current = null;
            }
          } else {
            tokenRef.current = null;
          }
        });

        unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
          if (!active) return;
          setFirebaseUser(fbUser);
          if (fbUser) {
            try {
              tokenRef.current = await withTimeout(
                fbUser.getIdToken(),
                TOKEN_TIMEOUT_MS,
                'Timed out retrieving authentication token.',
              );
              clearAuthError();
            } catch {
              tokenRef.current = null;
            }
          } else {
            tokenRef.current = null;
          }
          await refreshProfile();
          if (active) {
            clearSignInTimers();
            authInFlightRef.current = false;
            setAuthPending(false);
            setLoading(false);
          }
        });
      } catch (err) {
        console.error('Firebase Auth initialization error:', err);
        if (active) {
          const formatted = formatFirebaseAuthError(err, {
            currentHost: typeof window !== 'undefined' ? window.location.hostname : undefined,
            isInIframe: detectIframe(),
          });
          setAuthErrorCode(formatted.code);
          setAuthError(formatted.message);
          setLoading(false);
        }
      }
    };

    void initAuth();

    return () => {
      active = false;
      clearTimeout(failsafeTimer);
      clearSignInTimers();
      window.removeEventListener('pageshow', handlePageShow);
      unsubToken?.();
      unsubAuth?.();
    };
  }, [clearAuthError, clearSignInTimers, refreshProfile]);

  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      // Never send Firebase ID tokens in the WebSocket URL query string (H-05)
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (closed || !auth.currentUser) return;
        // Mint a single-use 30s WebSocket authentication ticket and send it inside a WS frame
        void (async () => {
          try {
            const ticketResp = await apiFetch<{ ticket?: string }>('/api/auth/ws-ticket', {
              method: 'POST',
            });
            if (
              !closed &&
              ws.readyState === WebSocket.OPEN &&
              typeof ticketResp?.ticket === 'string' &&
              ticketResp.ticket
            ) {
              ws.send(
                JSON.stringify({
                  type: 'auth:authenticate',
                  ticket: ticketResp.ticket,
                  sessionId: sessionIdRef.current,
                  tabId: tabIdRef.current,
                  section: activitySectionRef.current,
                }),
              );
            }
          } catch {
            // Fall back cleanly to HTTP presence heartbeats if ticket mint fails
          }
        })();
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (
            parsed.type === 'connected' ||
            parsed.type === 'auth:authenticated' ||
            parsed.type === 'presence:update'
          ) {
            if (typeof parsed.showOnlineCounter === 'boolean') {
              setShowOnlineCounter(parsed.showOnlineCounter);
            }
            if (typeof parsed.viewerCanSeeCounter === 'boolean') {
              setViewerCanSeeOnlineCounter(parsed.viewerCanSeeCounter);
            }
            if (parsed.onlineCount === null || typeof parsed.onlineCount === 'number') {
              setOnlineCount(parsed.onlineCount);
            }
            if (typeof parsed.heartbeatIntervalSeconds === 'number' && parsed.heartbeatIntervalSeconds >= 10) {
              setHeartbeatIntervalSeconds(parsed.heartbeatIntervalSeconds);
            }
          }
          if (parsed.type === 'notification:new') {
            setUnreadNotifications((n) => n + 1);
          }
          setLastWsEvent(parsed);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 4000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [firebaseUser?.uid, apiFetch]);

  const sendPresenceHeartbeat = useCallback(
    async (preferHttp = false) => {
      if (!auth.currentUser) return;
      const section = activitySectionRef.current;
      const ws = wsRef.current;
      if (!preferHttp && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'presence:heartbeat',
            sessionId: sessionIdRef.current,
            tabId: tabIdRef.current,
            section,
          }),
        );
        return;
      }
      try {
        const res = await apiFetch<{
          heartbeatIntervalSeconds?: number;
          showOnlineCounter?: boolean;
          onlinePlayersCount?: number | null;
          viewerCanSeeCounter?: boolean;
        }>('/api/presence/heartbeat', {
          method: 'POST',
          body: JSON.stringify({
            sessionId: sessionIdRef.current,
            tabId: tabIdRef.current,
            section,
          }),
        });
        applyPublicPresence(res);
      } catch {
        // Silent fallback when offline/disconnected; server inactivity timeout handles expiry
      }
    },
    [apiFetch, applyPublicPresence],
  );

  // Authenticated heartbeat timer, tab visibility refresh, and browser-close offline beacon
  useEffect(() => {
    if (!firebaseUser || !user) return;

    // Register immediately on auth/user hydration (guarantees tracking even before WS finishes)
    void sendPresenceHeartbeat(true);

    const intervalMs = Math.max(10_000, heartbeatIntervalSeconds * 1000);
    const timer = window.setInterval(() => {
      void sendPresenceHeartbeat(false);
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void sendPresenceHeartbeat(false);
      }
    };

    const handleUnload = () => {
      const token = tokenRef.current;
      if (!token) return;
      try {
        void fetch('/api/presence/offline', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'x-kali-session-id': sessionIdRef.current,
          },
          body: JSON.stringify({
            sessionId: sessionIdRef.current,
            tabId: tabIdRef.current,
            reason: 'tab_close',
          }),
        });
      } catch {
        // Ignore network errors on close
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleUnload);
    };
  }, [firebaseUser?.uid, user?.id, heartbeatIntervalSeconds, sendPresenceHeartbeat]);

  const setActivitySection = useCallback((sectionInput: TrackedActivitySection) => {
    const next = normalizeTrackedSection(sectionInput);
    if (activitySectionRef.current === next) return;
    activitySectionRef.current = next;
    if (!auth.currentUser) return;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'presence:section',
          sessionId: sessionIdRef.current,
          tabId: tabIdRef.current,
          section: next,
        }),
      );
    }
  }, []);

  const loginWithGoogle = useCallback(
    async (maybeStrategy?: GoogleAuthStrategy | unknown) => {
      if (authInFlightRef.current) {
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const formatted = formatFirebaseAuthError(
          { code: 'auth/offline' },
          {
            currentHost: typeof window !== 'undefined' ? window.location.hostname : undefined,
            isInIframe: detectIframe(),
          },
        );
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
        setCanRetryWithPopup(formatted.canRetryWithPopup);
        setCanRetryWithRedirect(formatted.canRetryWithRedirect);
        return;
      }

      const forceStrategy: GoogleAuthStrategy | undefined =
        maybeStrategy === 'popup' || maybeStrategy === 'redirect' ? maybeStrategy : undefined;

      const isInIframe = detectIframe();
      const strategy = selectGoogleAuthStrategy({
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
        maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
        isInIframe,
        forceStrategy,
        sameOriginProxyActive: usingSameOriginAuthProxy,
      });

      const attemptId = ++signInAttemptIdRef.current;
      authInFlightRef.current = true;
      setAuthPending(true);
      setAuthSlow(false);
      clearAuthError();

      slowTimerRef.current = setTimeout(() => {
        if (signInAttemptIdRef.current === attemptId && authInFlightRef.current) {
          setAuthSlow(true);
        }
      }, SIGNIN_SLOW_THRESHOLD_MS);

      watchdogTimerRef.current = setTimeout(() => {
        if (signInAttemptIdRef.current === attemptId && authInFlightRef.current) {
          signInAttemptIdRef.current += 1;
          clearSignInTimers();
          clearPendingRedirectRecord();
          authInFlightRef.current = false;
          setAuthPending(false);
          const formatted = formatFirebaseAuthError(
            { code: 'auth/timeout' },
            {
              currentHost: typeof window !== 'undefined' ? window.location.hostname : undefined,
              method: strategy,
              isInIframe,
            },
          );
          setAuthErrorCode(formatted.code);
          setAuthError(formatted.message);
          setCanRetryWithPopup(formatted.canRetryWithPopup);
          setCanRetryWithRedirect(formatted.canRetryWithRedirect);
        }
      }, SIGNIN_WATCHDOG_MS);

      let redirecting = false;
      try {
        if (strategy === 'redirect') {
          await withTimeout(
            ensureAuthPersistence(),
            5_000,
            'Timed out preparing browser storage for redirect sign-in.',
          ).catch(() => {});
          const returnSection =
            typeof window !== 'undefined'
              ? parseNavSectionFromHash(window.location.hash) ?? undefined
              : undefined;
          writePendingRedirectRecord({
            startedAt: Date.now(),
            strategy: 'redirect',
            returnSection,
          });
          redirecting = true;
          await signInWithRedirect(auth, googleAuthProvider);
          return;
        }

        // Invoke signInWithPopup directly inside the user click gesture (no preceding async await!)
        // so Safari / mobile browsers preserve transient user activation and allow the OAuth popup.
        const cred = await signInWithPopup(auth, googleAuthProvider);
        if (signInAttemptIdRef.current !== attemptId) {
          return;
        }
        tokenRef.current = await withTimeout(
          cred.user.getIdToken(),
          TOKEN_TIMEOUT_MS,
          'Timed out retrieving authentication token after Google Sign-In.',
        );
        setFirebaseUser(cred.user);
        await refreshProfile();
      } catch (err) {
        redirecting = false;
        clearPendingRedirectRecord();
        if (signInAttemptIdRef.current !== attemptId) {
          return;
        }
        const formatted = formatFirebaseAuthError(err, {
          currentHost: typeof window !== 'undefined' ? window.location.hostname : undefined,
          method: strategy,
          isInIframe,
        });
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
        setCanRetryWithPopup(formatted.canRetryWithPopup);
        setCanRetryWithRedirect(formatted.canRetryWithRedirect);
      } finally {
        if (!redirecting && signInAttemptIdRef.current === attemptId) {
          clearSignInTimers();
          authInFlightRef.current = false;
          setAuthPending(false);
        }
      }
    },
    [clearAuthError, clearSignInTimers, refreshProfile],
  );

  const logout = useCallback(async () => {
    const currentSessionId = sessionIdRef.current;
    const currentTabId = tabIdRef.current;
    try {
      if (auth.currentUser) {
        await Promise.allSettled([
          apiFetch('/api/presence/offline', {
            method: 'POST',
            body: JSON.stringify({
              sessionId: currentSessionId,
              tabId: currentTabId,
              reason: 'logout',
            }),
          }),
          apiFetch('/api/auth/logout', {
            method: 'POST',
            body: JSON.stringify({
              sessionId: currentSessionId,
            }),
          }),
        ]);
      }
      await signOut(auth);
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setAuthErrorCode(formatted.code);
      setAuthError(formatted.message);
    } finally {
      clearPendingRedirectRecord();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.clear();
        } catch {
          // Ignore storage restrictions
        }
        try {
          window.localStorage.removeItem(LS_DEVICE_SESSION_KEY);
          window.localStorage.removeItem(LS_THEME_DIRTY_KEY);
          window.localStorage.removeItem(LS_EXPERIENCE_DIRTY_KEY);
          window.localStorage.removeItem(LS_LANG_DIRTY_KEY);
          window.localStorage.removeItem(LS_LANDING_PAGE_DIRTY_KEY);
          window.localStorage.removeItem(LS_LAYOUT_DIRTY_KEY);
        } catch {
          // Ignore storage restrictions
        }
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.close(1000, 'user_logout');
        } catch {
          // Ignore ws close errors
        }
      }
      sessionIdRef.current = rotateDeviceSessionId();
      tokenRef.current = null;
      setFirebaseUser(null);
      setUser(null);
      setMemberships([]);
      setRemovedMemberships([]);
      setSessions([]);
      setLoginHistory([]);
      setUnreadNotifications(0);
      clearAuthError();
      try {
        const pub = await fetch('/api/presence/public').then((r) => (r.ok ? r.json() : null));
        applyPublicPresence(pub);
      } catch {
        // WS update also refreshes presence
      }
    }
  }, [apiFetch, applyPublicPresence, clearAuthError]);

  const sendWsMessage = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        memberships,
        removedMemberships,
        sessions,
        loginHistory,
        unreadNotifications,
        loading,
        authPending,
        authSlow,
        authError,
        authErrorCode,
        canRetryWithPopup,
        canRetryWithRedirect,
        onlineCount,
        showOnlineCounter,
        viewerCanSeeOnlineCounter,
        setActivitySection,
        lastWsEvent,
        theme,
        resolvedTheme,
        appearanceTheme: theme,
        learningExperience,
        progressionMode,
        layoutPreference,
        preferredLang,
        landingPage,
        platformDefaults,
        onboardingCompleted,
        onboardingGoal,
        pendingThemeUpgrade,
        learningConfig,
        progressionSummary,
        bookmarks,
        toggleTheme,
        setAppearanceTheme,
        setLearningExperience,
        setProgressionMode,
        setLayoutPreference,
        setPreferredLang,
        setLandingPage,
        resetPreferencesToDefaults,
        completeOnboarding,
        respondToThemeUpgrade,
        toggleBookmark,
        hasBookmark,
        clearAuthError,
        cancelPendingSignIn,
        loginWithGoogle,
        logout,
        refreshProfile,
        apiFetch,
        sendWsMessage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
