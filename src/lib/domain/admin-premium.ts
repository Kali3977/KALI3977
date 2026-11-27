export const ADMIN_PREMIUM_SETTINGS_KEY = 'admin_premium_mode';

export interface AdminPremiumConfig {
  /** Master switch for Super Admin Premium Mode (enabled by default for owner). */
  enabled: boolean;
  /** Unlock all progression-gated learning paths, courses, CTF prerequisites, hints, and artifacts. */
  unlockAllContent: boolean;
  /** Unlock all five Dragon Evolution Stages (Baby through Legendary) without XP. */
  unlockDragonStages: boolean;
  /** Unlock all Dragon color palettes, cosmetic equipment, accessories, and aura effects without XP. */
  unlockDragonCosmetics: boolean;
  /** Unlock all platform achievements, badges, and milestone rewards for inspection/display without modifying XP/leaderboard. */
  unlockPlatformRewards: boolean;
  /** Display subtle Super Admin Premium Preview indicator across unlocked views. */
  previewAllUnlocks: boolean;
  updatedAt: string;
  updatedByEmail: string | null;
}

export interface EffectiveAdminPremiumAccess {
  /** Strictly true ONLY when the server verifies user.role === 'owner'. */
  isOwner: boolean;
  /** True only when isOwner === true AND config.enabled === true. */
  active: boolean;
  unlockAllContent: boolean;
  unlockDragonStages: boolean;
  unlockDragonCosmetics: boolean;
  unlockPlatformRewards: boolean;
  previewAllUnlocks: boolean;
}

export type ItemAccessState = 'xp_unlocked' | 'admin_unlocked' | 'locked';

export interface AdminPremiumCatalogItem {
  id: string;
  category:
    | 'dragon_stage'
    | 'dragon_palette'
    | 'dragon_cosmetic'
    | 'ctf_challenge'
    | 'academy_course'
    | 'platform_reward';
  name: string;
  requirementLabel: string;
  minXp?: number;
  minStageOrder?: number;
  prerequisiteSlug?: string | null;
  playerLockedByDefault: boolean;
  adminUnlockedNow: boolean;
  ownerEarnedViaXp: boolean;
  accessState: ItemAccessState;
}

export interface AdminPremiumCatalogSummary {
  totals: {
    totalItems: number;
    playerLockedItems: number;
    adminUnlockedNow: number;
    ownerEarnedViaXp: number;
  };
  categories: {
    dragonStages: AdminPremiumCatalogItem[];
    dragonPalettes: AdminPremiumCatalogItem[];
    dragonCosmetics: AdminPremiumCatalogItem[];
    ctfChallenges: AdminPremiumCatalogItem[];
    academyCourses: AdminPremiumCatalogItem[];
    platformRewards: AdminPremiumCatalogItem[];
  };
}

export function getDefaultAdminPremiumConfig(): AdminPremiumConfig {
  return {
    enabled: true,
    unlockAllContent: true,
    unlockDragonStages: true,
    unlockDragonCosmetics: true,
    unlockPlatformRewards: true,
    previewAllUnlocks: true,
    updatedAt: new Date(0).toISOString(),
    updatedByEmail: null,
  };
}

export function getDisabledAdminPremiumAccess(): EffectiveAdminPremiumAccess {
  return {
    isOwner: false,
    active: false,
    unlockAllContent: false,
    unlockDragonStages: false,
    unlockDragonCosmetics: false,
    unlockPlatformRewards: false,
    previewAllUnlocks: false,
  };
}

/**
 * Strictly authorizes Super Admin (owner) role only.
 * Regular players, moderators, team captains, and event admins are ALWAYS denied.
 */
export function canManageAdminPremium(role: string | null | undefined): boolean {
  return role === 'owner';
}

export function sanitizeAdminPremiumConfig(
  raw: unknown,
  fallback: AdminPremiumConfig = getDefaultAdminPremiumConfig(),
): AdminPremiumConfig {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const boolOr = (key: keyof AdminPremiumConfig, def: boolean): boolean =>
    typeof input[key] === 'boolean' ? (input[key] as boolean) : def;

  const updatedAt =
    typeof input.updatedAt === 'string' && !Number.isNaN(Date.parse(input.updatedAt))
      ? new Date(input.updatedAt).toISOString()
      : fallback.updatedAt;

  const updatedByEmail =
    typeof input.updatedByEmail === 'string' && input.updatedByEmail.trim().length > 0
      ? input.updatedByEmail.trim().slice(0, 120)
      : fallback.updatedByEmail;

  return {
    enabled: boolOr('enabled', fallback.enabled),
    unlockAllContent: boolOr('unlockAllContent', fallback.unlockAllContent),
    unlockDragonStages: boolOr('unlockDragonStages', fallback.unlockDragonStages),
    unlockDragonCosmetics: boolOr('unlockDragonCosmetics', fallback.unlockDragonCosmetics),
    unlockPlatformRewards: boolOr('unlockPlatformRewards', fallback.unlockPlatformRewards),
    previewAllUnlocks: boolOr('previewAllUnlocks', fallback.previewAllUnlocks),
    updatedAt,
    updatedByEmail,
  };
}

/**
 * Resolves effective Admin Premium privileges strictly from server-verified role + stored config.
 * INVARIANT: Any role other than 'owner' ALWAYS resolves to all-false, regardless of config.
 */
export function resolveEffectiveAdminPremium(
  role: string | null | undefined,
  config: AdminPremiumConfig | null | undefined,
): EffectiveAdminPremiumAccess {
  if (!canManageAdminPremium(role)) {
    return getDisabledAdminPremiumAccess();
  }
  const safeCfg = config ?? getDefaultAdminPremiumConfig();
  if (!safeCfg.enabled) {
    return {
      isOwner: true,
      active: false,
      unlockAllContent: false,
      unlockDragonStages: false,
      unlockDragonCosmetics: false,
      unlockPlatformRewards: false,
      previewAllUnlocks: false,
    };
  }
  return {
    isOwner: true,
    active: true,
    unlockAllContent: Boolean(safeCfg.unlockAllContent),
    unlockDragonStages: Boolean(safeCfg.unlockDragonStages),
    unlockDragonCosmetics: Boolean(safeCfg.unlockDragonCosmetics),
    unlockPlatformRewards: Boolean(safeCfg.unlockPlatformRewards),
    previewAllUnlocks: Boolean(safeCfg.previewAllUnlocks),
  };
}

/**
 * Classifies how an item is accessible to the viewer:
 * - 'xp_unlocked' when earned through normal XP/solve progression
 * - 'admin_unlocked' when unlocked exclusively via Super Admin Premium Mode
 * - 'locked' when neither earned nor admin-unlocked
 */
export function resolveItemAccessState(params: {
  earnedViaXp: boolean;
  adminUnlocked: boolean;
}): ItemAccessState {
  if (params.earnedViaXp) return 'xp_unlocked';
  if (params.adminUnlocked) return 'admin_unlocked';
  return 'locked';
}

export function classifyAdminPremiumAction(
  previous: AdminPremiumConfig,
  next: AdminPremiumConfig,
  isReset = false,
): string {
  if (isReset) return 'ADMIN_PREMIUM_RESET';
  if (!previous.enabled && next.enabled) return 'ADMIN_PREMIUM_ENABLED';
  if (previous.enabled && !next.enabled) return 'ADMIN_PREMIUM_DISABLED';
  return 'ADMIN_PREMIUM_UPDATED';
}
