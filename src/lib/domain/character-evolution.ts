export type EvolutionStageKey =
  | 'baby'
  | 'growing'
  | 'young_warrior'
  | 'elder'
  | 'legendary';

export type DragonLifecycleForm = 'egg' | EvolutionStageKey;

export interface DragonLifecycleState {
  form: DragonLifecycleForm;
  isEgg: boolean;
  eggHatched: boolean;
  eggHatchedAt: string | null;
  /** True strictly once when player XP crosses from 0 to > 0 and hatch has not yet been acknowledged. */
  shouldTriggerHatching: boolean;
  /** Whether the user can switch into the Egg form (0 XP player or Super Admin with stage unlock). */
  canSelectEgg: boolean;
  /** Post-hatching dragon evolution stage (always resolved from XP / admin stage selection). */
  hatchedStageKey: EvolutionStageKey;
}

export type OperativeAnimationKey =
  | 'idle'
  | 'happy'
  | 'roar'
  | 'victory'
  | 'inspect'
  | 'cyber_scan';

export type DragonColorRegionKey =
  | 'body'
  | 'scales'
  | 'wings'
  | 'horns'
  | 'eyes'
  | 'claws'
  | 'tail'
  | 'belly'
  | 'markings';

export type CosmeticRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type DragonEquipmentSlotKey =
  | 'armor'
  | 'headgear'
  | 'neck'
  | 'back'
  | 'claws_tail'
  | 'aura_effect';

// Backward-compatible slot union
export type CosmeticSlotKey = DragonEquipmentSlotKey;

export interface DragonColorConfig {
  body: string;
  scales: string;
  wings: string;
  horns: string;
  eyes: string;
  claws: string;
  tail: string;
  belly: string;
  markings: string;
  presetKey?: string | null;
}

export interface DragonColorPreset {
  key: string;
  name: string;
  description: string;
  rarity: CosmeticRarity;
  minStageOrder: number;
  minXp: number;
  colors: Omit<DragonColorConfig, 'presetKey'>;
  enabled: boolean;
}

export interface EvolutionStageConfig {
  key: EvolutionStageKey;
  order: number; // 1..5
  name: string;
  title: string;
  minXp: number;
  summary: string;
  // Dragon anatomy proportions & visual progression
  bodyScale: number; // Overall dragon height/mass multiplier (0.72 -> 1.32)
  headProportion: number; // Cute large head on baby (1.28) -> fierce balanced on legendary (0.94)
  wingSpan: number; // Tiny buds (0.42) -> massive sweeping wings (1.55)
  hornLength: number; // Short nubs (0.35) -> grand crowned horns (1.48)
  tailLength: number; // Compact baby tail (0.68) -> long sculpted tail (1.42)
  eyeScale: number; // Huge expressive eyes on baby (1.32) -> keen elder eyes (0.95)
  scaleDensity: number; // 1..5 layered armor scale richness
  hasCrownedHorns: boolean;
  hasEnergyMarkings: boolean;
  hasFloatingEmbers: boolean;
  emissiveIntensity: number;
  // Stage default palette (used when player hasn't customized or resets colors)
  defaultColors: Omit<DragonColorConfig, 'presetKey'>;
  // Optional Super Admin uploaded GLB/GLTF asset slug
  customAssetSlug?: string | null;
  // Legacy-compatible visual aliases (kept in sync with defaultColors)
  armorColor: string;
  secondaryArmorColor: string;
  undersuitColor: string;
  accentColor: string;
  visorColor: string;
  metalness: number;
  roughness: number;
  auraRingCount: number;
}

export interface CharacterCosmeticAsset {
  key: string;
  name: string;
  slot: DragonEquipmentSlotKey;
  rarity: CosmeticRarity;
  minStageOrder: number; // 1..5
  minXp: number;
  compatibleStageOrders: number[]; // e.g., [1, 2, 3, 4, 5] or [3, 4, 5]
  description: string;
  primaryColor: string;
  secondaryColor?: string;
  metalness?: number;
  roughness?: number;
  styleVariant: string;
  customAssetSlug?: string | null;
  enabled: boolean;
}

export interface CharacterAnimationPreset {
  key: OperativeAnimationKey;
  label: string;
  description: string;
  speedMultiplier: number;
  enabled: boolean;
}

export interface CharacterStudioConfigPayload {
  schemaVersion: number;
  stages: EvolutionStageConfig[];
  colorPresets: DragonColorPreset[];
  assets: CharacterCosmeticAsset[];
  animations: CharacterAnimationPreset[];
  defaultAnimation: OperativeAnimationKey;
  studioNotes?: string;
}

export interface DragonEquipmentSelection {
  armor: string | null;
  headgear: string | null;
  neck: string | null;
  back: string | null;
  claws_tail: string | null;
  aura_effect: string | null;
}

export interface DragonSavedAppearanceSnapshot {
  colors: DragonColorConfig;
  equipment: DragonEquipmentSelection;
  savedAt: string;
}

export interface UserCharacterLoadoutSelection {
  colors: DragonColorConfig;
  equipment: DragonEquipmentSelection;
  preferredAnimation: OperativeAnimationKey;
  /** Optional selected dragon form ('egg' or evolution stage, honored strictly under XP/Admin rules). */
  preferredStageKey?: DragonLifecycleForm | null;
  /** Server-persisted one-time flag recording that this player's Dragon Egg has hatched after earning > 0 XP. */
  eggHatched?: boolean;
  eggHatchedAt?: string | null;
  lastSeenStageOrder?: number;
  previousAppearance?: DragonSavedAppearanceSnapshot | null;
  // Legacy optional keys retained only for backward-compatible parsing
  visor?: string | null;
  armor_finish?: string | null;
  accent_palette?: string | null;
  back_rig?: string | null;
  drone_companion?: string | null;
}

export interface ResolvedEvolutionProgress {
  xp: number;
  stage: EvolutionStageConfig;
  nextStage: EvolutionStageConfig | null;
  stageIndex: number; // 0..4
  stageNumber: number; // 1..5
  totalStages: number;
  xpIntoStage: number;
  xpNeededForNextStage: number;
  stageProgressPct: number;
  unlockedAssetKeys: string[];
  unlockedPresetKeys: string[];
}

export interface IncompatibleEquipmentNotice {
  slot: DragonEquipmentSlotKey;
  assetKey: string;
  assetName: string;
  compatibleStageOrders: number[];
  reason: string;
}

export interface ResolvedOperativeAppearance {
  stage: EvolutionStageConfig;
  animation: OperativeAnimationKey;
  colors: DragonColorConfig;
  equippedAssets: Record<DragonEquipmentSlotKey, CharacterCosmeticAsset | null>;
  incompatibleEquipped: IncompatibleEquipmentNotice[];
  customAssetSlug: string | null;
  // Legacy-compatible convenience fields
  armorColor: string;
  secondaryArmorColor: string;
  undersuitColor: string;
  accentColor: string;
  visorColor: string;
  metalness: number;
  roughness: number;
  emissiveIntensity: number;
}

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export const EVOLUTION_STAGE_ORDER: EvolutionStageKey[] = [
  'baby',
  'growing',
  'young_warrior',
  'elder',
  'legendary',
];

const LEGACY_STAGE_KEY_MAP: Record<string, EvolutionStageKey> = {
  beginner: 'baby',
  learner: 'growing',
  skilled: 'young_warrior',
  expert: 'elder',
  elite: 'legendary',
  baby: 'baby',
  growing: 'growing',
  young_warrior: 'young_warrior',
  elder: 'elder',
  legendary: 'legendary',
};

export const DRAGON_COLOR_REGION_META: Array<{
  key: DragonColorRegionKey;
  label: string;
  hint: string;
}> = [
  { key: 'body', label: 'Primary Body', hint: 'Main dragon torso, neck, and limbs' },
  { key: 'scales', label: 'Dorsal Scales', hint: 'Armored back plates & spine ridges' },
  { key: 'wings', label: 'Wing Membranes', hint: 'Wing web tint and glow sheen' },
  { key: 'horns', label: 'Horns & Crests', hint: 'Brow horns, ear frills, and crown' },
  { key: 'eyes', label: 'Eye Irises', hint: 'Expressive cursor-tracking eye color' },
  { key: 'claws', label: 'Claws & Talons', hint: 'Forepaw and hindpaw claws' },
  { key: 'tail', label: 'Tail & Spade', hint: 'Articulated tail tip and fins' },
  { key: 'belly', label: 'Belly Plates', hint: 'Ribbed underbelly and chest plates' },
  { key: 'markings', label: 'Cyber Markings', hint: 'Glowing scale runes and accents' },
];

export const DRAGON_EQUIPMENT_SLOT_META: Array<{
  key: DragonEquipmentSlotKey;
  label: string;
  description: string;
}> = [
  { key: 'armor', label: 'Armor & Plating', description: 'Optional cyber-forged chest and shoulder plates' },
  { key: 'headgear', label: 'Headgear & Crowns', description: 'Helmets, visors, crowns, and horn rings' },
  { key: 'neck', label: 'Neck & Collar', description: 'Cyber-core medallions, collars, and scarves' },
  { key: 'back', label: 'Back & Wings', description: 'Field packs, stabilizers, and wing charms' },
  { key: 'claws_tail', label: 'Claw & Tail Gear', description: 'Gauntlet cuffs and glowing tail charms' },
  { key: 'aura_effect', label: 'Aura & Markings', description: 'Cosmetic ember rings and cyber sigil auras' },
];

export const COSMETIC_RARITY_META: Record<
  CosmeticRarity,
  { label: string; badgeBg: string; badgeText: string; border: string }
> = {
  common: {
    label: 'Common',
    badgeBg: '#f1f5f9',
    badgeText: '#334155',
    border: '#cbd5e1',
  },
  uncommon: {
    label: 'Uncommon',
    badgeBg: '#ecfdf5',
    badgeText: '#15803d',
    border: '#86efac',
  },
  rare: {
    label: 'Rare',
    badgeBg: '#eff6ff',
    badgeText: '#1d4ed8',
    border: '#93c5fd',
  },
  epic: {
    label: 'Epic',
    badgeBg: '#fff7ed',
    badgeText: '#c2410c',
    border: '#fdba74',
  },
  legendary: {
    label: 'Legendary',
    badgeBg: '#fefce8',
    badgeText: '#a16207',
    border: '#fde047',
  },
};

export const DEFAULT_DRAGON_COLORS: Omit<DragonColorConfig, 'presetKey'> = {
  body: '#141a26',
  scales: '#0a0e17',
  wings: '#10203b',
  horns: '#2d3748',
  eyes: '#38bdf8',
  claws: '#18202e',
  tail: '#0e131e',
  belly: '#1e2b42',
  markings: '#2563eb',
};

export const DEFAULT_DRAGON_EQUIPMENT: DragonEquipmentSelection = {
  armor: null,
  headgear: null,
  neck: null,
  back: null,
  claws_tail: null,
  aura_effect: null,
};

export const DEFAULT_EVOLUTION_STAGES: EvolutionStageConfig[] = [
  {
    key: 'baby',
    order: 1,
    name: 'Baby Dragon',
    title: 'Obsidian Hatchling Drake',
    minXp: 0,
    summary:
      'Young dark-obsidian Kali hatchling perched on volcanic basalt, with sculpted predatory brow ridges, swept slate nub-horns, compact midnight wings, and keen electric-blue slit eyes.',
    bodyScale: 0.84,
    headProportion: 1.04,
    wingSpan: 0.56,
    hornLength: 0.44,
    tailLength: 0.82,
    eyeScale: 1.02,
    scaleDensity: 1,
    hasCrownedHorns: false,
    hasEnergyMarkings: false,
    hasFloatingEmbers: false,
    emissiveIntensity: 0.28,
    defaultColors: {
      body: '#171e2c',
      scales: '#0c111c',
      wings: '#132544',
      horns: '#354154',
      eyes: '#38bdf8',
      claws: '#1c2433',
      tail: '#111724',
      belly: '#223049',
      markings: '#2563eb',
    },
    customAssetSlug: null,
    armorColor: '#171e2c',
    secondaryArmorColor: '#0c111c',
    undersuitColor: '#223049',
    accentColor: '#1d4ed8',
    visorColor: '#38bdf8',
    metalness: 0.26,
    roughness: 0.44,
    auraRingCount: 1,
  },
  {
    key: 'growing',
    order: 2,
    name: 'Awakened Dragon',
    title: 'Awakened Kali Drake',
    minXp: 400,
    summary:
      'Agile obsidian-scaled drake with elongated angular snout, swept keratin horns, unfolding midnight-blue veined wings, serrated dorsal plates, and restrained electric-blue seams.',
    bodyScale: 0.94,
    headProportion: 0.98,
    wingSpan: 0.88,
    hornLength: 0.78,
    tailLength: 1.0,
    eyeScale: 0.98,
    scaleDensity: 2,
    hasCrownedHorns: false,
    hasEnergyMarkings: true,
    hasFloatingEmbers: false,
    emissiveIntensity: 0.42,
    defaultColors: {
      body: '#141a26',
      scales: '#0a0e17',
      wings: '#10203b',
      horns: '#2d3748',
      eyes: '#38bdf8',
      claws: '#18202e',
      tail: '#0e131e',
      belly: '#1e2b42',
      markings: '#2563eb',
    },
    customAssetSlug: null,
    armorColor: '#141a26',
    secondaryArmorColor: '#0a0e17',
    undersuitColor: '#1e2b42',
    accentColor: '#1d4ed8',
    visorColor: '#38bdf8',
    metalness: 0.32,
    roughness: 0.38,
    auraRingCount: 1,
  },
  {
    key: 'young_warrior',
    order: 3,
    name: 'Battle Dragon',
    title: 'Obsidian War Wyvern',
    minXp: 1200,
    summary:
      'Broad-chested battle dragon armored in heavy volcanic osteoderms, swept twin war-horns, commanding midnight-blue veined wings, and a serrated obsidian tail spade.',
    bodyScale: 1.04,
    headProportion: 0.94,
    wingSpan: 1.16,
    hornLength: 1.06,
    tailLength: 1.16,
    eyeScale: 0.94,
    scaleDensity: 3,
    hasCrownedHorns: false,
    hasEnergyMarkings: true,
    hasFloatingEmbers: false,
    emissiveIntensity: 0.56,
    defaultColors: {
      body: '#121722',
      scales: '#080c14',
      wings: '#0e1c36',
      horns: '#293447',
      eyes: '#38bdf8',
      claws: '#141b27',
      tail: '#0c111b',
      belly: '#1b273d',
      markings: '#1d4ed8',
    },
    customAssetSlug: null,
    armorColor: '#121722',
    secondaryArmorColor: '#080c14',
    undersuitColor: '#1b273d',
    accentColor: '#2563eb',
    visorColor: '#38bdf8',
    metalness: 0.38,
    roughness: 0.34,
    auraRingCount: 2,
  },
  {
    key: 'elder',
    order: 4,
    name: 'Ancient Dragon',
    title: 'Ancient Obsidian Wyrm',
    minXp: 3000,
    summary:
      'Battle-scarred ancient wyrm crowned with branching swept horns, layered basalt dorsal spines, expansive midnight-blue wings, subtle cobalt scale runes, and drifting blue sparks.',
    bodyScale: 1.14,
    headProportion: 0.91,
    wingSpan: 1.38,
    hornLength: 1.34,
    tailLength: 1.3,
    eyeScale: 0.92,
    scaleDensity: 4,
    hasCrownedHorns: true,
    hasEnergyMarkings: true,
    hasFloatingEmbers: true,
    emissiveIntensity: 0.72,
    defaultColors: {
      body: '#101520',
      scales: '#070a12',
      wings: '#0d1a33',
      horns: '#334155',
      eyes: '#60a5fa',
      claws: '#121824',
      tail: '#0b0f18',
      belly: '#19253b',
      markings: '#3b82f6',
    },
    customAssetSlug: null,
    armorColor: '#101520',
    secondaryArmorColor: '#070a12',
    undersuitColor: '#19253b',
    accentColor: '#2563eb',
    visorColor: '#60a5fa',
    metalness: 0.44,
    roughness: 0.3,
    auraRingCount: 2,
  },
  {
    key: 'legendary',
    order: 5,
    name: 'Legendary Dragon',
    title: 'Kali Sovereign Apex',
    minXp: 6500,
    summary:
      'Apex obsidian-black Kali sovereign dragon with triple-swept obsidian-steel crown horns, cathedral-span midnight-blue wings, armored dorsal crest, halberd tail, and restrained electric-blue rift motes.',
    bodyScale: 1.24,
    headProportion: 0.89,
    wingSpan: 1.56,
    hornLength: 1.54,
    tailLength: 1.44,
    eyeScale: 0.9,
    scaleDensity: 5,
    hasCrownedHorns: true,
    hasEnergyMarkings: true,
    hasFloatingEmbers: true,
    emissiveIntensity: 0.88,
    defaultColors: {
      body: '#0e131d',
      scales: '#060910',
      wings: '#0c1933',
      horns: '#3b4a63',
      eyes: '#38bdf8',
      claws: '#111827',
      tail: '#090d16',
      belly: '#18243b',
      markings: '#38bdf8',
    },
    customAssetSlug: null,
    armorColor: '#0e131d',
    secondaryArmorColor: '#060910',
    undersuitColor: '#18243b',
    accentColor: '#38bdf8',
    visorColor: '#38bdf8',
    metalness: 0.48,
    roughness: 0.27,
    auraRingCount: 3,
  },
];

export const DEFAULT_COLOR_PRESETS: DragonColorPreset[] = [
  {
    key: 'kali_obsidian',
    name: 'Kali Obsidian Midnight',
    description:
      'Signature Kali3977 obsidian-black scales, deep midnight-blue wing membranes, and restrained electric-blue predatory eyes.',
    rarity: 'common',
    minStageOrder: 1,
    minXp: 0,
    colors: { ...DEFAULT_DRAGON_COLORS },
    enabled: true,
  },
  {
    key: 'kali_emerald',
    name: 'Emerald Sentinel',
    description: 'Deep forest-emerald dragon scales with forged amber horns and warm sandstone belly plates.',
    rarity: 'common',
    minStageOrder: 1,
    minXp: 0,
    colors: {
      body: '#114a36',
      scales: '#08291d',
      wings: '#1c5e46',
      horns: '#d4a657',
      eyes: '#f59e0b',
      claws: '#1e293b',
      tail: '#0d3d2c',
      belly: '#cbb793',
      markings: '#f59e0b',
    },
    enabled: true,
  },
  {
    key: 'arctic_frost',
    name: 'Arctic Frost Byte',
    description: 'Crisp glacier-white and cobalt cyber scales built for bright white studios.',
    rarity: 'common',
    minStageOrder: 1,
    minXp: 0,
    colors: {
      body: '#3b82f6',
      scales: '#1d4ed8',
      wings: '#93c5fd',
      horns: '#f8fafc',
      eyes: '#f97316',
      claws: '#e2e8f0',
      tail: '#2563eb',
      belly: '#eff6ff',
      markings: '#38bdf8',
    },
    enabled: true,
  },
  {
    key: 'solar_ember',
    name: 'Solar Flare Drake',
    description: 'Vibrant volcanic orange and charcoal scales with golden eyes.',
    rarity: 'uncommon',
    minStageOrder: 2,
    minXp: 400,
    colors: {
      body: '#ea580c',
      scales: '#9a3412',
      wings: '#fb923c',
      horns: '#fef08a',
      eyes: '#22c55e',
      claws: '#1e293b',
      tail: '#c2410c',
      belly: '#ffedd5',
      markings: '#fbbf24',
    },
    enabled: true,
  },
  {
    key: 'obsidian_jade',
    name: 'Obsidian Cyber Jade',
    description: 'Deep carbon-obsidian armor scales streaked with bright emerald telemetry markings.',
    rarity: 'rare',
    minStageOrder: 3,
    minXp: 1200,
    colors: {
      body: '#1e293b',
      scales: '#0f172a',
      wings: '#10b981',
      horns: '#34d399',
      eyes: '#22c55e',
      claws: '#94a3b8',
      tail: '#1e293b',
      belly: '#cbd5e1',
      markings: '#10b981',
    },
    enabled: true,
  },
  {
    key: 'crimson_sentinel',
    name: 'Red-Team Crimson',
    description: 'Controlled crimson carapace with forged steel horns and glowing orange irises.',
    rarity: 'epic',
    minStageOrder: 4,
    minXp: 3000,
    colors: {
      body: '#b91c1c',
      scales: '#7f1d1d',
      wings: '#f87171',
      horns: '#f8fafc',
      eyes: '#fbbf24',
      claws: '#e2e8f0',
      tail: '#991b1b',
      belly: '#fee2e2',
      markings: '#fb923c',
    },
    enabled: true,
  },
  {
    key: 'sovereign_alabaster',
    name: 'Sovereign White & Gold',
    description: 'Pure pearl-white dragon scales accented in forged gold and emerald rune fire.',
    rarity: 'legendary',
    minStageOrder: 5,
    minXp: 6500,
    colors: {
      body: '#e2e8f0',
      scales: '#cbd5e1',
      wings: '#34d399',
      horns: '#f59e0b',
      eyes: '#16a34a',
      claws: '#d97706',
      tail: '#cbd5e1',
      belly: '#ffffff',
      markings: '#ea580c',
    },
    enabled: true,
  },
];

export const DEFAULT_CHARACTER_ASSETS: CharacterCosmeticAsset[] = [
  // NECK
  {
    key: 'neck_hatchling_collar',
    name: 'Kali3977 Core Tag',
    slot: 'neck',
    rarity: 'common',
    minStageOrder: 1,
    minXp: 0,
    compatibleStageOrders: [1, 2, 3, 4, 5],
    description: 'Lightweight emerald cyber-core collar medallion forged for every companion stage.',
    primaryColor: '#16a34a',
    secondaryColor: '#f8fafc',
    styleVariant: 'medallion',
    enabled: true,
  },
  {
    key: 'neck_amber_gorget',
    name: 'Sentinel Flame Gorget',
    slot: 'neck',
    rarity: 'rare',
    minStageOrder: 3,
    minXp: 1200,
    compatibleStageOrders: [2, 3, 4, 5],
    description: 'Articulated titanium neck guard with signal-orange energy trim.',
    primaryColor: '#ea580c',
    secondaryColor: '#334155',
    styleVariant: 'gorget',
    enabled: true,
  },
  // HEADGEAR
  {
    key: 'head_recon_visor',
    name: 'Optic Recon Goggles',
    slot: 'headgear',
    rarity: 'common',
    minStageOrder: 1,
    minXp: 0,
    compatibleStageOrders: [1, 2, 3],
    description: 'Sleek tactical cyber goggles perched neatly above the dragon brow (Stages 1–3).',
    primaryColor: '#16a34a',
    secondaryColor: '#1e293b',
    styleVariant: 'visor',
    enabled: true,
  },
  {
    key: 'head_horn_rings',
    name: 'Forged Horn Rings',
    slot: 'headgear',
    rarity: 'uncommon',
    minStageOrder: 2,
    minXp: 400,
    compatibleStageOrders: [2, 3, 4, 5],
    description: 'Brushed gold and titanium bands clasping both dragon horns.',
    primaryColor: '#f59e0b',
    secondaryColor: '#e2e8f0',
    styleVariant: 'horn_rings',
    enabled: true,
  },
  {
    key: 'head_sovereign_crown',
    name: 'Sovereign Cyber Crown',
    slot: 'headgear',
    rarity: 'legendary',
    minStageOrder: 4,
    minXp: 3000,
    compatibleStageOrders: [4, 5],
    description: 'Floating geometric emerald-gold crown reserved for Elder & Legendary dragons.',
    primaryColor: '#f59e0b',
    secondaryColor: '#10b981',
    styleVariant: 'crown',
    enabled: true,
  },
  // ARMOR
  {
    key: 'armor_recon_harness',
    name: 'Field Recon Harness',
    slot: 'armor',
    rarity: 'common',
    minStageOrder: 1,
    minXp: 0,
    compatibleStageOrders: [1, 2, 3, 4, 5],
    description: 'Optional lightweight tactical chest strap with Kali3977 emerald emblem.',
    primaryColor: '#334155',
    secondaryColor: '#16a34a',
    styleVariant: 'harness',
    enabled: true,
  },
  {
    key: 'armor_vanguard_plate',
    name: 'Vanguard Scale Plate',
    slot: 'armor',
    rarity: 'epic',
    minStageOrder: 3,
    minXp: 1200,
    compatibleStageOrders: [3, 4, 5],
    description: 'Layered white-titanium breastplate and shoulder guards for Warrior–Legendary stages.',
    primaryColor: '#f1f5f9',
    secondaryColor: '#ea580c',
    styleVariant: 'plate',
    enabled: true,
  },
  // BACK
  {
    key: 'back_cyber_pack',
    name: 'Compact Cyber-Pack',
    slot: 'back',
    rarity: 'uncommon',
    minStageOrder: 1,
    minXp: 0,
    compatibleStageOrders: [1, 2, 3, 4, 5],
    description: 'Streamlined telemetry field pack resting cleanly between the wings.',
    primaryColor: '#1e293b',
    secondaryColor: '#16a34a',
    styleVariant: 'pack',
    enabled: true,
  },
  {
    key: 'back_wing_fins',
    name: 'Holo Wing Stabilizers',
    slot: 'back',
    rarity: 'epic',
    minStageOrder: 4,
    minXp: 3000,
    compatibleStageOrders: [3, 4, 5],
    description: 'Translucent energy fins projecting along the wing spars.',
    primaryColor: '#22c55e',
    secondaryColor: '#f97316',
    styleVariant: 'wing_fins',
    enabled: true,
  },
  // CLAWS & TAIL
  {
    key: 'tail_rune_charm',
    name: 'Cyber Rune Tail Charm',
    slot: 'claws_tail',
    rarity: 'uncommon',
    minStageOrder: 1,
    minXp: 0,
    compatibleStageOrders: [1, 2, 3, 4, 5],
    description: 'Glowing geometric band and floating crystal charm clasped to the tail.',
    primaryColor: '#f97316',
    secondaryColor: '#16a34a',
    styleVariant: 'tail_charm',
    enabled: true,
  },
  {
    key: 'claw_titanium_cuffs',
    name: 'Titanium Talon Cuffs',
    slot: 'claws_tail',
    rarity: 'rare',
    minStageOrder: 3,
    minXp: 1200,
    compatibleStageOrders: [2, 3, 4, 5],
    description: 'Brushed metallic wrist and ankle rings with subtle emerald LEDs.',
    primaryColor: '#e2e8f0',
    secondaryColor: '#16a34a',
    styleVariant: 'claw_cuffs',
    enabled: true,
  },
  // AURA EFFECT
  {
    key: 'aura_emerald_motes',
    name: 'Emerald Data Motes',
    slot: 'aura_effect',
    rarity: 'rare',
    minStageOrder: 2,
    minXp: 400,
    compatibleStageOrders: [1, 2, 3, 4, 5],
    description: 'Soft rising emerald energy motes drifting gently around the sanctuary.',
    primaryColor: '#16a34a',
    secondaryColor: '#86efac',
    styleVariant: 'motes',
    enabled: true,
  },
  {
    key: 'aura_solar_halo',
    name: 'Sovereign Flame Halo',
    slot: 'aura_effect',
    rarity: 'legendary',
    minStageOrder: 5,
    minXp: 6500,
    compatibleStageOrders: [4, 5],
    description: 'Radiant twin geometric rune rings and warm solar embers circling behind the dragon.',
    primaryColor: '#f97316',
    secondaryColor: '#fbbf24',
    styleVariant: 'halo',
    enabled: true,
  },
];

export const DEFAULT_ANIMATION_PRESETS: CharacterAnimationPreset[] = [
  {
    key: 'idle',
    label: 'Living Idle',
    description: 'Natural breathing, periodic eye blinks, subtle wing shifts, and cursor-aware gaze.',
    speedMultiplier: 1.0,
    enabled: true,
  },
  {
    key: 'happy',
    label: 'Playful Flutter',
    description: 'Cheerful hop, happy eye squint, excited wing flutter, and lively tail wag.',
    speedMultiplier: 1.15,
    enabled: true,
  },
  {
    key: 'roar',
    label: 'Dragon Roar',
    description: 'Wings spread wide, chest rises, jaw opens in a commanding cyber-dragon flourish.',
    speedMultiplier: 1.2,
    enabled: true,
  },
  {
    key: 'victory',
    label: 'Evolution Triumph',
    description: 'Elevated wing showcase with energized markings and celebratory tail sweep.',
    speedMultiplier: 1.25,
    enabled: true,
  },
];

export function getDefaultCharacterStudioConfig(): CharacterStudioConfigPayload {
  return {
    schemaVersion: 3,
    stages: DEFAULT_EVOLUTION_STAGES.map((s) => ({
      ...s,
      defaultColors: { ...s.defaultColors },
    })),
    colorPresets: DEFAULT_COLOR_PRESETS.map((p) => ({
      ...p,
      colors: { ...p.colors },
    })),
    assets: DEFAULT_CHARACTER_ASSETS.map((a) => ({
      ...a,
      compatibleStageOrders: [...a.compatibleStageOrders],
    })),
    animations: DEFAULT_ANIMATION_PRESETS.map((a) => ({ ...a })),
    defaultAnimation: 'idle',
    studioNotes: 'Kali3977 5-Stage Living Obsidian-Midnight 3D Dragon Companion configuration.',
  };
}

export function getDefaultUserDragonLoadout(): UserCharacterLoadoutSelection {
  return {
    colors: {
      ...DEFAULT_DRAGON_COLORS,
      presetKey: 'kali_obsidian',
    },
    equipment: { ...DEFAULT_DRAGON_EQUIPMENT },
    preferredAnimation: 'idle',
    lastSeenStageOrder: 1,
    previousAppearance: null,
  };
}

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeDragonColors(
  raw: unknown,
  fallback: Omit<DragonColorConfig, 'presetKey'> = DEFAULT_DRAGON_COLORS,
): DragonColorConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pick = (key: DragonColorRegionKey): string =>
    isValidHexColor(obj[key]) ? (obj[key] as string).trim().toLowerCase() : fallback[key];

  return {
    body: pick('body'),
    scales: pick('scales'),
    wings: pick('wings'),
    horns: pick('horns'),
    eyes: pick('eyes'),
    claws: pick('claws'),
    tail: pick('tail'),
    belly: pick('belly'),
    markings: pick('markings'),
    presetKey:
      typeof obj.presetKey === 'string' && obj.presetKey.trim().length > 0
        ? obj.presetKey.trim().slice(0, 48)
        : null,
  };
}

export function sanitizeDragonEquipmentSelection(raw: unknown): DragonEquipmentSelection {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pickSlot = (slot: DragonEquipmentSlotKey): string | null => {
    const val = obj[slot];
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 64) : null;
  };
  return {
    armor: pickSlot('armor'),
    headgear: pickSlot('headgear'),
    neck: pickSlot('neck'),
    back: pickSlot('back'),
    claws_tail: pickSlot('claws_tail'),
    aura_effect: pickSlot('aura_effect'),
  };
}

export function sanitizeCharacterStudioConfig(raw: unknown): CharacterStudioConfigPayload {
  const defaults = getDefaultCharacterStudioConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const input = raw as Partial<CharacterStudioConfigPayload> & { schemaVersion?: number };

  // Detect legacy v1 humanoid or pre-v3 emerald defaults: upgrade stage defaults cleanly
  // while preserving any custom XP thresholds, custom asset slugs, and custom assets.
  const isLegacyV1 =
    input.schemaVersion !== 2 &&
    input.schemaVersion !== 3 &&
    Array.isArray(input.stages) &&
    input.stages.some(
      (s) => s && typeof s.key === 'string' && String(s.key) === 'beginner',
    );
  const isPreV3EmeraldPalette = (input.schemaVersion ?? 0) < 3;

  const rawStagesMap = new Map<EvolutionStageKey, Partial<EvolutionStageConfig>>();
  if (Array.isArray(input.stages)) {
    for (const s of input.stages) {
      if (s && typeof s === 'object' && typeof s.key === 'string') {
        const mappedKey = LEGACY_STAGE_KEY_MAP[s.key];
        if (mappedKey) rawStagesMap.set(mappedKey, s);
      }
    }
  }

  let prevMinXp = 0;
  const stages: EvolutionStageConfig[] = defaults.stages.map((def, idx) => {
    const patch = rawStagesMap.get(def.key) || {};
    let minXp =
      idx === 0
        ? 0
        : Math.max(
            prevMinXp + 50,
            Math.floor(clampNumber(patch.minXp, 50, 1_000_000, def.minXp)),
          );
    if (idx === 0) minXp = 0;
    prevMinXp = minXp;

    if (isLegacyV1 || isPreV3EmeraldPalette) {
      return {
        ...def,
        minXp,
        customAssetSlug:
          typeof patch.customAssetSlug === 'string' && patch.customAssetSlug.trim().length > 0
            ? patch.customAssetSlug.trim().slice(0, 80)
            : null,
        defaultColors: { ...def.defaultColors },
      };
    }

    const defaultColors = sanitizeDragonColors(patch.defaultColors, def.defaultColors);
    const { presetKey: _ignored, ...cleanStageColors } = defaultColors;

    return {
      key: def.key,
      order: idx + 1,
      name:
        typeof patch.name === 'string' && patch.name.trim().length > 0
          ? patch.name.trim().slice(0, 36)
          : def.name,
      title:
        typeof patch.title === 'string' && patch.title.trim().length > 0
          ? patch.title.trim().slice(0, 48)
          : def.title,
      minXp,
      summary:
        typeof patch.summary === 'string' && patch.summary.trim().length > 0
          ? patch.summary.trim().slice(0, 240)
          : def.summary,
      bodyScale: clampNumber(patch.bodyScale, 0.55, 1.6, def.bodyScale),
      headProportion: clampNumber(patch.headProportion, 0.75, 1.45, def.headProportion),
      wingSpan: clampNumber(patch.wingSpan, 0.3, 1.8, def.wingSpan),
      hornLength: clampNumber(patch.hornLength, 0.2, 1.8, def.hornLength),
      tailLength: clampNumber(patch.tailLength, 0.5, 1.7, def.tailLength),
      eyeScale: clampNumber(patch.eyeScale, 0.75, 1.5, def.eyeScale),
      scaleDensity: Math.round(clampNumber(patch.scaleDensity, 1, 5, def.scaleDensity)),
      hasCrownedHorns:
        typeof patch.hasCrownedHorns === 'boolean' ? patch.hasCrownedHorns : def.hasCrownedHorns,
      hasEnergyMarkings:
        typeof patch.hasEnergyMarkings === 'boolean'
          ? patch.hasEnergyMarkings
          : def.hasEnergyMarkings,
      hasFloatingEmbers:
        typeof patch.hasFloatingEmbers === 'boolean'
          ? patch.hasFloatingEmbers
          : def.hasFloatingEmbers,
      emissiveIntensity: clampNumber(patch.emissiveIntensity, 0.15, 2.2, def.emissiveIntensity),
      defaultColors: cleanStageColors,
      customAssetSlug:
        typeof patch.customAssetSlug === 'string' && patch.customAssetSlug.trim().length > 0
          ? patch.customAssetSlug.trim().slice(0, 80)
          : null,
      armorColor: cleanStageColors.body,
      secondaryArmorColor: cleanStageColors.scales,
      undersuitColor: cleanStageColors.belly,
      accentColor: cleanStageColors.wings,
      visorColor: cleanStageColors.eyes,
      metalness: clampNumber(patch.metalness, 0.08, 0.85, def.metalness),
      roughness: clampNumber(patch.roughness, 0.15, 0.9, def.roughness),
      auraRingCount: Math.round(clampNumber(patch.auraRingCount, 1, 3, def.auraRingCount)),
    };
  });

  // Color presets
  const validRarities: CosmeticRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const seenPresetKeys = new Set<string>();
  const colorPresets: DragonColorPreset[] = [];
  if (!isLegacyV1 && !isPreV3EmeraldPalette && Array.isArray(input.colorPresets) && input.colorPresets.length > 0) {
    for (const p of input.colorPresets.slice(0, 24)) {
      if (!p || typeof p !== 'object') continue;
      const key =
        typeof p.key === 'string'
          ? p.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 48)
          : '';
      if (!key || seenPresetKeys.has(key)) continue;
      seenPresetKeys.add(key);
      const { presetKey: _pk, ...cleanColors } = sanitizeDragonColors(p.colors, DEFAULT_DRAGON_COLORS);
      colorPresets.push({
        key,
        name:
          typeof p.name === 'string' && p.name.trim().length > 0
            ? p.name.trim().slice(0, 48)
            : key,
        description: typeof p.description === 'string' ? p.description.trim().slice(0, 180) : '',
        rarity: validRarities.includes(p.rarity as CosmeticRarity)
          ? (p.rarity as CosmeticRarity)
          : 'common',
        minStageOrder: Math.round(clampNumber(p.minStageOrder, 1, 5, 1)),
        minXp: Math.max(0, Math.floor(clampNumber(p.minXp, 0, 1_000_000, 0))),
        colors: cleanColors,
        enabled: typeof p.enabled === 'boolean' ? p.enabled : true,
      });
    }
  }
  const finalColorPresets = colorPresets.length > 0 ? colorPresets : defaults.colorPresets;

  // Equipment & Accessories catalog
  const validSlots: DragonEquipmentSlotKey[] = [
    'armor',
    'headgear',
    'neck',
    'back',
    'claws_tail',
    'aura_effect',
  ];
  const seenAssetKeys = new Set<string>();
  const assets: CharacterCosmeticAsset[] = [];
  if (!isLegacyV1 && Array.isArray(input.assets) && input.assets.length > 0) {
    for (const item of input.assets.slice(0, 80)) {
      if (!item || typeof item !== 'object') continue;
      const key =
        typeof item.key === 'string'
          ? item.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 48)
          : '';
      if (!key || seenAssetKeys.has(key)) continue;
      if (!validSlots.includes(item.slot as DragonEquipmentSlotKey)) continue;
      seenAssetKeys.add(key);

      const compat = Array.isArray(item.compatibleStageOrders)
        ? Array.from(
            new Set(
              item.compatibleStageOrders
                .map((n) => Math.round(Number(n)))
                .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5),
            ),
          ).sort((a, b) => a - b)
        : [1, 2, 3, 4, 5];

      assets.push({
        key,
        name:
          typeof item.name === 'string' && item.name.trim().length > 0
            ? item.name.trim().slice(0, 48)
            : key,
        slot: item.slot as DragonEquipmentSlotKey,
        rarity: validRarities.includes(item.rarity as CosmeticRarity)
          ? (item.rarity as CosmeticRarity)
          : 'common',
        minStageOrder: Math.round(clampNumber(item.minStageOrder, 1, 5, 1)),
        minXp: Math.max(0, Math.floor(clampNumber(item.minXp, 0, 1_000_000, 0))),
        compatibleStageOrders: compat.length > 0 ? compat : [1, 2, 3, 4, 5],
        description:
          typeof item.description === 'string' ? item.description.trim().slice(0, 180) : '',
        primaryColor: isValidHexColor(item.primaryColor) ? item.primaryColor.trim() : '#16a34a',
        secondaryColor: isValidHexColor(item.secondaryColor)
          ? item.secondaryColor.trim()
          : undefined,
        metalness:
          typeof item.metalness === 'number'
            ? clampNumber(item.metalness, 0.08, 0.95, 0.45)
            : undefined,
        roughness:
          typeof item.roughness === 'number'
            ? clampNumber(item.roughness, 0.1, 0.92, 0.35)
            : undefined,
        styleVariant:
          typeof item.styleVariant === 'string' && item.styleVariant.trim().length > 0
            ? item.styleVariant.trim().slice(0, 32)
            : 'standard',
        customAssetSlug:
          typeof item.customAssetSlug === 'string' && item.customAssetSlug.trim().length > 0
            ? item.customAssetSlug.trim().slice(0, 80)
            : null,
        enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      });
    }
  }
  const finalAssets = assets.length > 0 ? assets : defaults.assets;

  // Animations
  const rawAnimMap = new Map<string, Partial<CharacterAnimationPreset>>();
  if (!isLegacyV1 && Array.isArray(input.animations)) {
    for (const a of input.animations) {
      if (a && typeof a === 'object' && typeof a.key === 'string') {
        rawAnimMap.set(a.key, a);
      }
    }
  }
  const animations: CharacterAnimationPreset[] = defaults.animations.map((def) => {
    const patch = rawAnimMap.get(def.key) || {};
    return {
      key: def.key,
      label:
        typeof patch.label === 'string' && patch.label.trim().length > 0
          ? patch.label.trim().slice(0, 36)
          : def.label,
      description:
        typeof patch.description === 'string' && patch.description.trim().length > 0
          ? patch.description.trim().slice(0, 160)
          : def.description,
      speedMultiplier: clampNumber(patch.speedMultiplier, 0.4, 2.2, def.speedMultiplier),
      enabled: def.key === 'idle' ? true : typeof patch.enabled === 'boolean' ? patch.enabled : def.enabled,
    };
  });

  const validAnimKeys: OperativeAnimationKey[] = ['idle', 'happy', 'roar', 'victory'];
  const defaultAnimation = validAnimKeys.includes(input.defaultAnimation as OperativeAnimationKey)
    ? (input.defaultAnimation as OperativeAnimationKey)
    : 'idle';

  const studioNotes =
    typeof input.studioNotes === 'string' && input.studioNotes.trim().length > 0
      ? input.studioNotes.trim().slice(0, 400)
      : defaults.studioNotes;

  return {
    schemaVersion: 3,
    stages,
    colorPresets: finalColorPresets,
    assets: finalAssets,
    animations,
    defaultAnimation,
    studioNotes,
  };
}

export function resolveEvolutionStageFromXp(
  xp: number,
  config: CharacterStudioConfigPayload = getDefaultCharacterStudioConfig(),
): ResolvedEvolutionProgress {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const sortedStages = [...config.stages].sort((a, b) => a.order - b.order);

  let activeIdx = 0;
  for (let i = 0; i < sortedStages.length; i++) {
    if (safeXp >= sortedStages[i].minXp) {
      activeIdx = i;
    }
  }

  const stage = sortedStages[activeIdx] || DEFAULT_EVOLUTION_STAGES[0];
  const nextStage = sortedStages[activeIdx + 1] || null;
  const xpIntoStage = Math.max(0, safeXp - stage.minXp);
  const xpSpan = nextStage ? Math.max(1, nextStage.minXp - stage.minXp) : 1;
  const xpNeededForNextStage = nextStage ? Math.max(0, nextStage.minXp - safeXp) : 0;
  const stageProgressPct = nextStage
    ? Math.min(100, Math.max(0, Math.round((xpIntoStage / xpSpan) * 100)))
    : 100;

  const unlockedAssetKeys = config.assets
    .filter((a) => a.enabled && a.minStageOrder <= stage.order && safeXp >= a.minXp)
    .map((a) => a.key);

  const unlockedPresetKeys = config.colorPresets
    .filter((p) => p.enabled && p.minStageOrder <= stage.order && safeXp >= p.minXp)
    .map((p) => p.key);

  return {
    xp: safeXp,
    stage,
    nextStage,
    stageIndex: activeIdx,
    stageNumber: stage.order,
    totalStages: sortedStages.length,
    xpIntoStage,
    xpNeededForNextStage,
    stageProgressPct,
    unlockedAssetKeys,
    unlockedPresetKeys,
  };
}

export interface DragonAdminPremiumOverride {
  unlockDragonStages?: boolean;
  unlockDragonCosmetics?: boolean;
}

export function validateDragonLoadoutUpdate(params: {
  playerXp: number;
  config: CharacterStudioConfigPayload;
  requestedColors?: unknown;
  requestedEquipment?: unknown;
  requestedAnimation?: unknown;
  requestedStageKey?: unknown;
  adminPremium?: DragonAdminPremiumOverride;
}):
  | {
      ok: true;
      colors: DragonColorConfig;
      equipment: DragonEquipmentSelection;
      preferredAnimation: OperativeAnimationKey;
      preferredStageKey: DragonLifecycleForm | null;
    }
  | { ok: false; error: string } {
  const {
    playerXp,
    config,
    requestedColors,
    requestedEquipment,
    requestedAnimation,
    requestedStageKey,
    adminPremium,
  } = params;
  const allowAdminStages = Boolean(adminPremium?.unlockDragonStages);
  const allowAdminCosmetics = Boolean(adminPremium?.unlockDragonCosmetics);

  const evolution = resolveEvolutionStageFromXp(playerXp, config);

  let preferredStageKey: DragonLifecycleForm | null = null;
  let effectiveStage = evolution.stage;

  if (typeof requestedStageKey === 'string' && requestedStageKey.trim().length > 0) {
    const trimmedKey = requestedStageKey.trim() as DragonLifecycleForm;
    if (trimmedKey === 'egg') {
      if (!allowAdminStages && playerXp > 0) {
        return {
          ok: false,
          error: 'Your Dragon Egg has already hatched. Only Super Admin Premium Mode can inspect the Egg form after hatching.',
        };
      }
      preferredStageKey = 'egg';
    } else {
      const targetStage = config.stages.find((s) => s.key === trimmedKey);
      if (!targetStage) {
        return { ok: false, error: `Unknown evolution stage "${trimmedKey}".` };
      }
      if (playerXp <= 0 && !allowAdminStages) {
        return {
          ok: false,
          error: 'Earn your first XP (> 0 XP) to hatch your Scaled Dragon Egg into a Baby Dragon.',
        };
      }
      if (!canSelectEvolutionStage(targetStage.order, evolution.stageNumber, allowAdminStages)) {
        return {
          ok: false,
          error: `"${targetStage.name}" unlocks at Stage ${targetStage.order} (${targetStage.minXp.toLocaleString()} XP).`,
        };
      }
      preferredStageKey = targetStage.key;
      effectiveStage = targetStage;
    }
  }

  const colors = sanitizeDragonColors(requestedColors, effectiveStage.defaultColors);
  if (colors.presetKey) {
    const preset = config.colorPresets.find((p) => p.key === colors.presetKey && p.enabled);
    if (!preset) {
      return { ok: false, error: `Color preset "${colors.presetKey}" is not available.` };
    }
    if (
      !allowAdminCosmetics &&
      (preset.minStageOrder > evolution.stage.order || evolution.xp < preset.minXp)
    ) {
      return {
        ok: false,
        error: `"${preset.name}" unlocks at Stage ${preset.minStageOrder} (${preset.minXp.toLocaleString()} XP).`,
      };
    }
  }

  const rawEquip = sanitizeDragonEquipmentSelection(requestedEquipment);
  const validatedEquipment: DragonEquipmentSelection = { ...DEFAULT_DRAGON_EQUIPMENT };
  const slots: DragonEquipmentSlotKey[] = [
    'armor',
    'headgear',
    'neck',
    'back',
    'claws_tail',
    'aura_effect',
  ];

  for (const slot of slots) {
    const key = rawEquip[slot];
    if (!key) {
      validatedEquipment[slot] = null;
      continue;
    }
    const asset = config.assets.find((a) => a.key === key && a.slot === slot && a.enabled);
    if (!asset) {
      return { ok: false, error: `Equipment item "${key}" is not available in slot ${slot}.` };
    }
    if (
      !allowAdminCosmetics &&
      (asset.minStageOrder > evolution.stage.order || evolution.xp < asset.minXp)
    ) {
      return {
        ok: false,
        error: `"${asset.name}" unlocks at Stage ${asset.minStageOrder} (${asset.minXp.toLocaleString()} XP).`,
      };
    }
    if (!allowAdminCosmetics && !asset.compatibleStageOrders.includes(effectiveStage.order)) {
      return {
        ok: false,
        error: `"${asset.name}" is compatible with Dragon Stage(s) ${asset.compatibleStageOrders.join(', ')} and cannot be worn on ${effectiveStage.name}.`,
      };
    }
    validatedEquipment[slot] = asset.key;
  }

  const validAnims: OperativeAnimationKey[] = ['idle', 'happy', 'roar', 'victory'];
  const preferredAnimation: OperativeAnimationKey =
    typeof requestedAnimation === 'string' &&
    validAnims.includes(requestedAnimation as OperativeAnimationKey) &&
    config.animations.some((a) => a.key === requestedAnimation && a.enabled)
      ? (requestedAnimation as OperativeAnimationKey)
      : config.defaultAnimation;

  return {
    ok: true,
    colors,
    equipment: validatedEquipment,
    preferredAnimation,
    preferredStageKey,
  };
}

export function resolveOperativeAppearance(params: {
  stage: EvolutionStageConfig;
  config: CharacterStudioConfigPayload;
  loadout?: Partial<UserCharacterLoadoutSelection> | null;
  allowLockedPreview?: boolean;
  animationOverride?: OperativeAnimationKey;
  playerXp?: number;
}): ResolvedOperativeAppearance {
  const { stage, config, loadout, allowLockedPreview = false, animationOverride, playerXp } = params;
  const enabledAssets = config.assets.filter((a) => a.enabled);
  const colors = sanitizeDragonColors(loadout?.colors, stage.defaultColors);
  const eqSelection = sanitizeDragonEquipmentSelection(loadout?.equipment);
  const incompatibleEquipped: IncompatibleEquipmentNotice[] = [];

  const pickAsset = (
    slot: DragonEquipmentSlotKey,
    key: string | null | undefined,
  ): CharacterCosmeticAsset | null => {
    if (!key) return null;
    const found = enabledAssets.find((a) => a.slot === slot && a.key === key);
    if (!found) return null;
    if (!allowLockedPreview) {
      if (found.minStageOrder > stage.order) return null;
      if (typeof playerXp === 'number' && playerXp < found.minXp) return null;
      if (!found.compatibleStageOrders.includes(stage.order)) {
        incompatibleEquipped.push({
          slot,
          assetKey: found.key,
          assetName: found.name,
          compatibleStageOrders: found.compatibleStageOrders,
          reason: `Compatible with Stage ${found.compatibleStageOrders.join(', ')} (stored safely while in ${stage.name}).`,
        });
        return null;
      }
    }
    return found;
  };

  const equippedAssets: Record<DragonEquipmentSlotKey, CharacterCosmeticAsset | null> = {
    armor: pickAsset('armor', eqSelection.armor),
    headgear: pickAsset('headgear', eqSelection.headgear),
    neck: pickAsset('neck', eqSelection.neck),
    back: pickAsset('back', eqSelection.back),
    claws_tail: pickAsset('claws_tail', eqSelection.claws_tail),
    aura_effect: pickAsset('aura_effect', eqSelection.aura_effect),
  };

  const requestedAnim = animationOverride || loadout?.preferredAnimation || config.defaultAnimation;
  const normalizedAnim: OperativeAnimationKey =
    requestedAnim === 'inspect'
      ? 'happy'
      : requestedAnim === 'cyber_scan'
        ? 'roar'
        : requestedAnim;
  const animEntry = config.animations.find((a) => a.key === normalizedAnim && a.enabled);
  const animation: OperativeAnimationKey = animEntry ? animEntry.key : 'idle';

  return {
    stage,
    animation,
    colors,
    equippedAssets,
    incompatibleEquipped,
    customAssetSlug: stage.customAssetSlug || null,
    armorColor: colors.body,
    secondaryArmorColor: colors.scales,
    undersuitColor: colors.belly,
    accentColor: colors.wings,
    visorColor: colors.eyes,
    metalness: stage.metalness,
    roughness: stage.roughness,
    emissiveIntensity: stage.emissiveIntensity,
  };
}

export const MAX_GLTF_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB strict ceiling

export interface GltfAssetValidationResult {
  valid: boolean;
  format?: 'glb' | 'gltf';
  mimeType?: 'model/gltf-binary' | 'model/gltf+json';
  byteSize?: number;
  summary?: string;
  error?: string;
}

/**
 * Strictly validates Super Admin uploaded 3D assets (.glb or .gltf).
 * Rejects executables, oversized files, invalid magic bytes, script payloads, and unsafe URIs.
 */
export function validateUploadedGltfAsset(params: {
  fileName: string;
  bytes: Uint8Array;
}): GltfAssetValidationResult {
  const { fileName, bytes } = params;
  const cleanName = String(fileName || '').trim();
  const lower = cleanName.toLowerCase();

  if (!cleanName || cleanName.includes('..') || cleanName.includes('/') || cleanName.includes('\\')) {
    return { valid: false, error: 'Invalid file name. Use a plain .glb or .gltf filename.' };
  }

  const isGlb = lower.endsWith('.glb');
  const isGltf = lower.endsWith('.gltf');
  if (!isGlb && !isGltf) {
    return { valid: false, error: 'Only validated .glb or .gltf 3D model files are permitted.' };
  }

  if (!bytes || bytes.byteLength < 20) {
    return { valid: false, error: 'Uploaded 3D file is empty or truncated.' };
  }

  if (bytes.byteLength > MAX_GLTF_UPLOAD_BYTES) {
    return {
      valid: false,
      error: `3D model exceeds the ${(MAX_GLTF_UPLOAD_BYTES / (1024 * 1024)).toFixed(0)} MB maximum size limit.`,
    };
  }

  // Reject executable signatures (ELF, PE/MZ, Mach-O, Shebang, HTML/SVG)
  if (
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) || // ELF
    (bytes[0] === 0x4d && bytes[1] === 0x5a) || // MZ / PE
    (bytes[0] === 0x23 && bytes[1] === 0x21) || // #! script
    bytes[0] === 0x3c // '<' HTML/XML/SVG
  ) {
    return { valid: false, error: 'Rejected: executable or script file signature detected.' };
  }

  if (isGlb) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = view.getUint32(0, true);
    const version = view.getUint32(4, true);
    const declaredLength = view.getUint32(8, true);

    // 0x46546C67 === 'glTF' in little-endian ASCII
    if (magic !== 0x46546c67) {
      return { valid: false, error: 'Invalid GLB header: missing glTF binary magic bytes.' };
    }
    if (version !== 2) {
      return { valid: false, error: `Unsupported GLB version (${version}). Only glTF 2.0 is supported.` };
    }
    if (declaredLength !== bytes.byteLength) {
      return { valid: false, error: 'Corrupted GLB payload: declared length does not match file size.' };
    }
    if (bytes.byteLength < 28) {
      return { valid: false, error: 'GLB payload missing mandatory JSON chunk.' };
    }
    const chunk0Length = view.getUint32(12, true);
    const chunk0Type = view.getUint32(16, true);
    if (chunk0Type !== 0x4e4f534a || 20 + chunk0Length > bytes.byteLength) {
      return { valid: false, error: 'Invalid GLB structure: first chunk must be a valid JSON chunk.' };
    }
    const jsonSlice = bytes.subarray(20, 20 + chunk0Length);
    try {
      const jsonText = new TextDecoder('utf-8', { fatal: false }).decode(jsonSlice);
      const parsed = JSON.parse(jsonText) as { asset?: { version?: string }; meshes?: unknown[] };
      if (!parsed || typeof parsed !== 'object' || !parsed.asset?.version) {
        return { valid: false, error: 'GLB JSON metadata missing required glTF asset.version.' };
      }
      const meshCount = Array.isArray(parsed.meshes) ? parsed.meshes.length : 0;
      return {
        valid: true,
        format: 'glb',
        mimeType: 'model/gltf-binary',
        byteSize: bytes.byteLength,
        summary: `glTF ${parsed.asset.version} binary (.glb) · ${meshCount} mesh(es) · ${(bytes.byteLength / 1024).toFixed(1)} KB`,
      };
    } catch {
      return { valid: false, error: 'GLB JSON chunk failed strict JSON parsing.' };
    }
  }

  // .gltf JSON validation
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (/<script|javascript:|file:\/\/|https?:\/\//i.test(text)) {
      return {
        valid: false,
        error: 'Rejected: external network URIs or script tokens are prohibited inside uploaded .gltf files. Embed buffers or use .glb.',
      };
    }
    const parsed = JSON.parse(text) as { asset?: { version?: string }; meshes?: unknown[] };
    if (!parsed || typeof parsed !== 'object' || !parsed.asset?.version) {
      return { valid: false, error: 'Invalid .gltf file: missing required glTF asset.version property.' };
    }
    const meshCount = Array.isArray(parsed.meshes) ? parsed.meshes.length : 0;
    return {
      valid: true,
      format: 'gltf',
      mimeType: 'model/gltf+json',
      byteSize: bytes.byteLength,
      summary: `glTF ${parsed.asset.version} JSON (.gltf) · ${meshCount} mesh(es) · ${(bytes.byteLength / 1024).toFixed(1)} KB`,
    };
  } catch {
    return { valid: false, error: 'Uploaded .gltf file is not valid UTF-8 JSON.' };
  }
}

export function canAccessCharacterStudio(role: string | null | undefined): boolean {
  return role === 'owner';
}

export function canSelectEvolutionStage(
  requestedStageOrder: number,
  unlockedStageNumber: number,
  isSuperAdminPreview = false,
): boolean {
  if (isSuperAdminPreview) return requestedStageOrder >= 1 && requestedStageOrder <= 5;
  return requestedStageOrder >= 1 && requestedStageOrder <= unlockedStageNumber;
}

/**
 * Exact Dragon Egg & First-XP Hatching Lifecycle Rules:
 * - XP === 0 -> Scaled Dragon Egg (never hatches at 0 XP)
 * - XP > 0 -> Baby Dragon (or higher XP-resolved stage) immediately
 * - First transition from 0 XP to > 0 XP with `eggHatched !== true` sets
 *   `shouldTriggerHatching: true` strictly once until acknowledged server-side.
 * - Super Admin with `adminUnlockStages` can freely view the Egg or any stage 1..5
 *   without requiring XP or mutating progression.
 */
export function resolveDragonLifecycleState(params: {
  xp: number;
  config?: CharacterStudioConfigPayload;
  eggHatched?: boolean | null;
  eggHatchedAt?: string | null;
  preferredForm?: DragonLifecycleForm | null;
  adminUnlockStages?: boolean;
}): DragonLifecycleState {
  const safeXp = Math.max(0, Math.floor(Number(params.xp) || 0));
  const cfg = params.config || getDefaultCharacterStudioConfig();
  const evolution = resolveEvolutionStageFromXp(safeXp, cfg);
  const adminUnlockStages = Boolean(params.adminUnlockStages);
  const eggHatched = Boolean(params.eggHatched);
  const eggHatchedAt = typeof params.eggHatchedAt === 'string' ? params.eggHatchedAt : null;

  // Determine post-hatch target stage key
  let hatchedStageKey: EvolutionStageKey = evolution.stage.key;
  if (params.preferredForm && params.preferredForm !== 'egg') {
    const matched = cfg.stages.find((s) => s.key === params.preferredForm);
    if (matched && canSelectEvolutionStage(matched.order, evolution.stageNumber, adminUnlockStages)) {
      hatchedStageKey = matched.key;
    }
  }

  // Super Admin explicit stage/egg override (no XP required)
  if (adminUnlockStages) {
    if (params.preferredForm === 'egg') {
      return {
        form: 'egg',
        isEgg: true,
        eggHatched,
        eggHatchedAt,
        shouldTriggerHatching: false,
        canSelectEgg: true,
        hatchedStageKey,
      };
    }
    if (params.preferredForm) {
      return {
        form: hatchedStageKey,
        isEgg: false,
        eggHatched: true,
        eggHatchedAt,
        shouldTriggerHatching: false,
        canSelectEgg: true,
        hatchedStageKey,
      };
    }
    // Default for Owner with Admin Premium Mode enabled and no explicit form selected:
    // if 0 XP and not explicitly hatched, show Egg unless they switch; if XP > 0, show their stage.
    if (safeXp <= 0) {
      return {
        form: 'egg',
        isEgg: true,
        eggHatched: false,
        eggHatchedAt: null,
        shouldTriggerHatching: false,
        canSelectEgg: true,
        hatchedStageKey,
      };
    }
    return {
      form: hatchedStageKey,
      isEgg: false,
      eggHatched,
      eggHatchedAt,
      shouldTriggerHatching: !eggHatched,
      canSelectEgg: true,
      hatchedStageKey,
    };
  }

  // Regular player & guest progression rules:
  if (safeXp <= 0) {
    return {
      form: 'egg',
      isEgg: true,
      eggHatched: false,
      eggHatchedAt: null,
      shouldTriggerHatching: false,
      canSelectEgg: true,
      hatchedStageKey: 'baby',
    };
  }

  // XP > 0: immediately eligible for Baby Dragon (or higher earned stage)
  return {
    form: hatchedStageKey,
    isEgg: false,
    eggHatched,
    eggHatchedAt,
    shouldTriggerHatching: !eggHatched,
    canSelectEgg: false,
    hatchedStageKey,
  };
}

