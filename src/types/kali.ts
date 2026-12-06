import type { EffectiveAdminPremiumAccess } from '../lib/domain/admin-premium';

export type NavSection =
  | 'home'
  | 'academy'
  | 'books'
  | 'hardware'
  | 'labs'
  | 'learn-kali'
  | 'ctf'
  | 'arena'
  | 'games'
  | 'tournaments'
  | 'mentor'
  | 'community'
  | 'career'
  | 'analytics'
  | 'profile'
  | 'notifications'
  | 'settings'
  | 'legal'
  | 'admin';

export type PlatformModuleKey =
  | NavSection
  | 'terminal'
  | 'leaderboard'
  | 'discussions'
  | 'events';

export type SectionDisplayStatus = 'enabled' | 'disabled' | 'coming_soon' | 'maintenance';

export interface PlatformSectionState {
  sectionKey: PlatformModuleKey;
  sectionName: string;
  description: string;
  category: string;
  isLockable: boolean;
  enabledStatus: boolean;
  displayStatus: SectionDisplayStatus;
  maintenanceStatus: boolean;
  statusMessage: string;
  sortOrder: number;
  updatedByEmail?: string | null;
  updatedAt?: string;
}

export type PrimaryHub =
  | 'home'
  | 'learn'
  | 'practice'
  | 'play'
  | 'community'
  | 'career'
  | 'profile'
  | 'admin';

export type AppearanceTheme = 'dark' | 'light' | 'system';

export type LearningExperience = 'beginner' | 'intermediate' | 'expert';

export type ProgressionMode = 'automatic' | 'manual';

export type LayoutPreference = 'automatic' | 'mobile' | 'tablet' | 'desktop';

export type PlatformLanguage = 'en' | 'hi';

export type ProfileVisibility = 'public' | 'private';

export type LandingPageSection =
  | 'home'
  | 'academy'
  | 'learn-kali'
  | 'books'
  | 'mentor'
  | 'labs'
  | 'ctf'
  | 'games'
  | 'arena'
  | 'tournaments'
  | 'community'
  | 'career'
  | 'analytics';

export type PlatformDefaultsApplyScope =
  | 'new_users_only'
  | 'uncustomized_users'
  | 'all_users';

export interface UserNotificationPrefs {
  competitions: boolean;
  teamChat: boolean;
  securityAlerts: boolean;
  achievements: boolean;
}

export interface PlatformDefaults {
  defaultTheme: AppearanceTheme;
  defaultLearningLevel: LearningExperience;
  defaultLanguage: PlatformLanguage;
  defaultLandingPage: LandingPageSection;
  defaultLayoutPreference: LayoutPreference;
  defaultProgressionMode: ProgressionMode;
  defaultProfileVisibility: ProfileVisibility;
  autoShowOnboarding: boolean;
  defaultNotificationPrefs: UserNotificationPrefs;
}

export interface UserPreferenceCustomizationFlags {
  theme?: boolean;
  learningLevel?: boolean;
  language?: boolean;
  landingPage?: boolean;
  layoutPreference?: boolean;
  progressionMode?: boolean;
  profileVisibility?: boolean;
  notificationPrefs?: boolean;
}

export interface UserPreferenceOverridesMeta {
  landingPage?: LandingPageSection | null;
  customized: UserPreferenceCustomizationFlags;
}

export interface BookmarkItem {
  type: 'course' | 'tool' | 'lab' | 'ctf';
  slug: string;
  title: string;
  addedAt: string;
}

export interface LearningExperienceConfig {
  defaultLearningExperience: LearningExperience;
  autoProgressionEnabled: boolean;
  beginnerMaxXp: number;
  intermediateMaxXp: number;
  minLessonsForIntermediate: number;
  minPracticeForIntermediate: number;
  minLessonsForExpert: number;
  minPracticeForExpert: number;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  emailVerified: boolean;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  country: string;
  role: 'guest' | 'player' | 'team_captain' | 'moderator' | 'event_admin' | 'owner';
  campusId: number | null;
  campusName?: string | null;
  campusVerificationStatus?: 'unverified' | 'pending' | 'verified' | 'rejected' | string;
  campusVerificationMethod?: string | null;
  xp: number;
  level: number;
  levelProgress: {
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
    progressPct: number;
  };
  ctfPoints: number;
  dailyStreak: number;
  streakInfo?: {
    currentStreak: number;
    rawStreak: number;
    activeToday: boolean;
    lastActiveDate: string | null;
    timezonePolicy: 'UTC';
  };
  mfaEnabled: boolean;
  policyAcknowledgedAt?: string | null;
  profileVisibility: ProfileVisibility;
  preferredLang: PlatformLanguage;
  appearanceTheme: AppearanceTheme;
  learningExperience: LearningExperience;
  progressionMode: ProgressionMode;
  layoutPreference: LayoutPreference;
  landingPage?: LandingPageSection;
  customizedPreferences?: UserPreferenceCustomizationFlags;
  onboardingCompleted: boolean;
  onboardingGoal: string;
  pendingThemeUpgrade?: LearningExperience | null;
  dismissedThemeUpgrade?: LearningExperience | null;
  bookmarks?: BookmarkItem[];
  notificationPrefs: UserNotificationPrefs;
  adminPremium?: EffectiveAdminPremiumAccess;
}

export interface Campus {
  id: number;
  code: string;
  name: string;
  country: string;
  city: string;
  emailDomain?: string | null;
  verified: boolean;
}
