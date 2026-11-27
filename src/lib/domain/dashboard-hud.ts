export type DashboardThemeId =
  | 'kali_white'
  | 'tactical_light'
  | 'cyber_green'
  | 'competitive_arena'
  | 'minimal_light';

export type DashboardLayoutMode =
  | 'default_lobby'
  | 'competitive'
  | 'mission_focus'
  | 'minimal'
  | 'dragon_showcase';

export type DashboardWidgetZone = 'left' | 'center' | 'right' | 'bottom';

export type DashboardWidgetSize = 'sm' | 'md' | 'lg';

export type DashboardWidgetId =
  | 'player_identity'
  | 'operative_stage'
  | 'dragon_summary'
  | 'xp_progression'
  | 'skill_rating'
  | 'continue_learning'
  | 'cyber_labs'
  | 'leaderboard'
  | 'active_missions'
  | 'recent_achievements'
  | 'ctf_activity'
  | 'raw_ops_activity'
  | 'competition_status'
  | 'recent_activity'
  | 'notifications';

export interface DashboardThemeSpec {
  id: DashboardThemeId;
  name: string;
  tagline: string;
  isDarkSurface: boolean;
  // Clean predominantly-white gaming dashboard palette tokens
  canvasBg: string;
  surfaceTint: string;
  panelBg: string;
  panelBorder: string;
  panelHeaderBg: string;
  primaryAccent: string; // Cybersecurity green
  highlightAccent: string; // Action orange
  alertAccent: string; // Controlled red
  textPrimary: string;
  textMuted: string;
  // Clean 3D Dragon Sanctuary studio atmosphere tokens (STRICTLY ZERO GRID LINES)
  sceneBgTop: string;
  sceneBgBottom: string;
  islandTop: string;
  islandStone: string;
  sceneRimColor: string;
  // Legacy-compatible aliases kept clean without grids
  sceneBg: string;
  sceneFloor: string;
  gridColor: string;
  sceneGridColor: string;
}

export interface DashboardWidgetCatalogItem {
  id: DashboardWidgetId;
  label: string;
  description: string;
  category: 'core' | 'dragon' | 'progression' | 'competition' | 'operations' | 'social';
  essential: boolean; // Cannot be disabled by player or admin
  resizable: boolean;
  supportedSizes: DashboardWidgetSize[];
  defaultZone: DashboardWidgetZone;
  defaultSize: DashboardWidgetSize;
  defaultOrder: number;
  defaultVisible: boolean;
}

export interface DashboardWidgetPlacement {
  id: DashboardWidgetId;
  visible: boolean;
  size: DashboardWidgetSize;
  zone: DashboardWidgetZone;
  order: number;
}

export interface DashboardStudioConfig {
  defaultThemeId: DashboardThemeId;
  enabledThemeIds: DashboardThemeId[];
  defaultLayoutMode: DashboardLayoutMode;
  enabledLayoutModes: DashboardLayoutMode[];
  enabledWidgetIds: DashboardWidgetId[];
  defaultWidgets: DashboardWidgetPlacement[];
  allowPlayerCustomization: boolean;
  defaultCursorEnabled: boolean;
  studioNotes: string;
}

export interface PlayerDashboardPreference {
  themeId: DashboardThemeId;
  layoutMode: DashboardLayoutMode;
  widgets: DashboardWidgetPlacement[];
  cursorEnabled: boolean;
  isCustomized: boolean;
}

export const DASHBOARD_THEMES: DashboardThemeSpec[] = [
  {
    id: 'kali_white',
    name: 'Kali3977 White',
    tagline: 'Clean bright white gaming lobby with emerald cybersecurity accents and orange highlights.',
    isDarkSurface: false,
    canvasBg: '#f8fafc',
    surfaceTint: '#f1f5f9',
    panelBg: '#ffffff',
    panelBorder: '#e2e8f0',
    panelHeaderBg: '#f8fafc',
    primaryAccent: '#15803d',
    highlightAccent: '#ea580c',
    alertAccent: '#dc2626',
    textPrimary: '#0f172a',
    textMuted: '#475569',
    sceneBgTop: '#ffffff',
    sceneBgBottom: '#eef5f1',
    islandTop: '#d7ebe0',
    islandStone: '#94a3b8',
    sceneRimColor: '#16a34a',
    sceneBg: '#f4f8f6',
    sceneFloor: '#e8f1ec',
    gridColor: 'transparent',
    sceneGridColor: 'transparent',
  },
  {
    id: 'tactical_light',
    name: 'Tactical Light',
    tagline: 'Crisp warm alabaster operations studio with deep pine green telemetry and crisp dark ink.',
    isDarkSurface: false,
    canvasBg: '#f7f8f6',
    surfaceTint: '#eef1ec',
    panelBg: '#ffffff',
    panelBorder: '#dce2da',
    panelHeaderBg: '#f4f6f3',
    primaryAccent: '#166534',
    highlightAccent: '#ea580c',
    alertAccent: '#dc2626',
    textPrimary: '#111827',
    textMuted: '#4b5563',
    sceneBgTop: '#fafbf9',
    sceneBgBottom: '#e9efe8',
    islandTop: '#e3ece4',
    islandStone: '#c7d0c9',
    sceneRimColor: '#15803d',
    sceneBg: '#f3f6f2',
    sceneFloor: '#e5ece6',
    gridColor: 'transparent',
    sceneGridColor: 'transparent',
  },
  {
    id: 'cyber_green',
    name: 'Cyber Green',
    tagline: 'Bright mint-white studio with vibrant emerald accents and warm amber-orange highlights.',
    isDarkSurface: false,
    canvasBg: '#f3faf6',
    surfaceTint: '#e6f5ec',
    panelBg: '#ffffff',
    panelBorder: '#ccebd9',
    panelHeaderBg: '#effaf3',
    primaryAccent: '#059669',
    highlightAccent: '#d97706',
    alertAccent: '#dc2626',
    textPrimary: '#064e3b',
    textMuted: '#3f6255',
    sceneBgTop: '#f8fdf9',
    sceneBgBottom: '#e0f4e9',
    islandTop: '#d7f3e4',
    islandStone: '#b7d4c6',
    sceneRimColor: '#10b981',
    sceneBg: '#edf9f2',
    sceneFloor: '#dcf2e6',
    gridColor: 'transparent',
    sceneGridColor: 'transparent',
  },
  {
    id: 'competitive_arena',
    name: 'Competitive Arena',
    tagline: 'High-contrast tournament white & silver deck built for CTF, CYBER WAR, and speed runs.',
    isDarkSurface: false,
    canvasBg: '#f5f7fb',
    surfaceTint: '#eaeff7',
    panelBg: '#ffffff',
    panelBorder: '#d6deeb',
    panelHeaderBg: '#f3f6fc',
    primaryAccent: '#16a34a',
    highlightAccent: '#ea580c',
    alertAccent: '#e11d48',
    textPrimary: '#0b1220',
    textMuted: '#475569',
    sceneBgTop: '#ffffff',
    sceneBgBottom: '#eaeff8',
    islandTop: '#e6edf8',
    islandStone: '#c5cfdf',
    sceneRimColor: '#ea580c',
    sceneBg: '#f2f5fb',
    sceneFloor: '#e5ebf6',
    gridColor: 'transparent',
    sceneGridColor: 'transparent',
  },
  {
    id: 'minimal_light',
    name: 'Minimal Studio',
    tagline: 'Pure white gallery minimalism with ultra-subtle hairline borders and calm typography.',
    isDarkSurface: false,
    canvasBg: '#ffffff',
    surfaceTint: '#f8fafc',
    panelBg: '#ffffff',
    panelBorder: '#e5e7eb',
    panelHeaderBg: '#fafafa',
    primaryAccent: '#15803d',
    highlightAccent: '#f97316',
    alertAccent: '#dc2626',
    textPrimary: '#111827',
    textMuted: '#6b7280',
    sceneBgTop: '#ffffff',
    sceneBgBottom: '#f3f4f6',
    islandTop: '#f1f5f9',
    islandStone: '#d1d5db',
    sceneRimColor: '#15803d',
    sceneBg: '#fafafa',
    sceneFloor: '#f1f5f9',
    gridColor: 'transparent',
    sceneGridColor: 'transparent',
  },
];

const LEGACY_THEME_MAP: Record<string, DashboardThemeId> = {
  tactical_operations: 'kali_white',
  cyberpunk_night: 'competitive_arena',
  digital_battlefield: 'tactical_light',
  minimal_competitive: 'minimal_light',
  kali_classic: 'cyber_green',
  kali_white: 'kali_white',
  tactical_light: 'tactical_light',
  cyber_green: 'cyber_green',
  competitive_arena: 'competitive_arena',
  minimal_light: 'minimal_light',
};

export const DASHBOARD_LAYOUT_MODES: Array<{
  id: DashboardLayoutMode;
  label: string;
  description: string;
}> = [
  {
    id: 'default_lobby',
    label: 'Default Game Lobby',
    description: 'Centered 3D Dragon sanctuary flanked by floating player identity, live leaderboard, and missions.',
  },
  {
    id: 'competitive',
    label: 'Competitive Player',
    description: 'Prioritizes live leaderboard, CYBER WAR status, CTF Arena feed, and skill telemetry beside the dragon.',
  },
  {
    id: 'mission_focus',
    label: 'Mission Focus',
    description: 'Highlights active Kali missions, XP evolution progress, Raw Ops CVSS 4.0, and daily streaks.',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    description: 'Clean white dragon lobby with only essential identity, XP progress, and security alerts.',
  },
  {
    id: 'dragon_showcase',
    label: 'Dragon Showcase',
    description: 'Expanded 3D Dragon hero sanctuary with customization summary, evolution milestones, and unlocks.',
  },
];

const LEGACY_LAYOUT_MAP: Record<string, DashboardLayoutMode> = {
  hud_arena: 'default_lobby',
  command_grid: 'competitive',
  focus_compact: 'minimal',
  default_lobby: 'default_lobby',
  competitive: 'competitive',
  mission_focus: 'mission_focus',
  minimal: 'minimal',
  dragon_showcase: 'dragon_showcase',
};

export const DASHBOARD_WIDGET_CATALOG: DashboardWidgetCatalogItem[] = [
  {
    id: 'player_identity',
    label: 'Player Identity & Rank',
    description: 'Callsign, live global rank, account status, and quick navigation (essential).',
    category: 'core',
    essential: true,
    resizable: false,
    supportedSizes: ['md'],
    defaultZone: 'left',
    defaultSize: 'md',
    defaultOrder: 0,
    defaultVisible: true,
  },
  {
    id: 'operative_stage',
    label: '3D Dragon Companion Stage',
    description: 'Living cursor-aware 3D Dragon Companion integrated into the white game lobby (essential).',
    category: 'core',
    essential: true,
    resizable: true,
    supportedSizes: ['md', 'lg'],
    defaultZone: 'center',
    defaultSize: 'lg',
    defaultOrder: 0,
    defaultVisible: true,
  },
  {
    id: 'xp_progression',
    label: 'XP & Dragon Evolution',
    description: 'Live XP bar, 5-stage Dragon evolution tracker, and next milestone countdown.',
    category: 'progression',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md', 'lg'],
    defaultZone: 'left',
    defaultSize: 'md',
    defaultOrder: 1,
    defaultVisible: true,
  },
  {
    id: 'continue_learning',
    label: 'Continue Learning · Academy',
    description: 'Structured Cybersecurity Academy courses across Fundamentals, Linux, Networking, Web, Forensics & Crypto.',
    category: 'progression',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md', 'lg'],
    defaultZone: 'right',
    defaultSize: 'md',
    defaultOrder: 0,
    defaultVisible: true,
  },
  {
    id: 'cyber_labs',
    label: 'Available Cyber Labs',
    description: 'Hands-on security labs with objectives, difficulty badges, and live sandbox/simulation runner status.',
    category: 'operations',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md', 'lg'],
    defaultZone: 'bottom',
    defaultSize: 'md',
    defaultOrder: 0,
    defaultVisible: true,
  },
  {
    id: 'dragon_summary',
    label: 'Dragon Customization & Unlocks',
    description: 'Equipped cosmetic gear, active color palette, unlocked items count, and quick customizer.',
    category: 'dragon',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md'],
    defaultZone: 'left',
    defaultSize: 'sm',
    defaultOrder: 2,
    defaultVisible: true,
  },
  {
    id: 'skill_rating',
    label: 'Skill Rating & Telemetry',
    description: 'Skill rating, First Bloods, daily streak, solved flags, and completed labs.',
    category: 'progression',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md'],
    defaultZone: 'bottom',
    defaultSize: 'sm',
    defaultOrder: 4,
    defaultVisible: false,
  },
  {
    id: 'leaderboard',
    label: 'Live Leaderboard',
    description: 'Real-time top players ranked by live database XP and CTF points.',
    category: 'competition',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md', 'lg'],
    defaultZone: 'right',
    defaultSize: 'md',
    defaultOrder: 2,
    defaultVisible: false,
  },
  {
    id: 'active_missions',
    label: 'Active Missions & Practice',
    description: 'Live Kali CLI, Linux, Forensics, and Network Security missions from the platform database.',
    category: 'operations',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md', 'lg'],
    defaultZone: 'right',
    defaultSize: 'md',
    defaultOrder: 1,
    defaultVisible: true,
  },
  {
    id: 'competition_status',
    label: 'Competitions & CYBER WAR',
    description: 'Active and upcoming tournaments, solo CYBER WAR events, and live countdowns.',
    category: 'competition',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md', 'lg'],
    defaultZone: 'bottom',
    defaultSize: 'md',
    defaultOrder: 2,
    defaultVisible: true,
  },
  {
    id: 'ctf_activity',
    label: 'Recommended CTF Challenges',
    description: 'Hands-on CTF challenges across categories with live point pools and solve counts.',
    category: 'operations',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md', 'lg'],
    defaultZone: 'bottom',
    defaultSize: 'md',
    defaultOrder: 1,
    defaultVisible: true,
  },
  {
    id: 'raw_ops_activity',
    label: 'Raw Ops & CVSS 4.0',
    description: 'Live vulnerability report queue, CVSS 4.0 scoring summaries, and active targets.',
    category: 'operations',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md'],
    defaultZone: 'bottom',
    defaultSize: 'sm',
    defaultOrder: 3,
    defaultVisible: false,
  },
  {
    id: 'recent_achievements',
    label: 'Achievements & Unlocks',
    description: 'Earned platform badges, certificates, and next unlockable dragon rewards.',
    category: 'progression',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md'],
    defaultZone: 'right',
    defaultSize: 'sm',
    defaultOrder: 2,
    defaultVisible: false,
  },
  {
    id: 'recent_activity',
    label: 'Recent Activity & Squad Feed',
    description: 'Timeline of recent solves, lab completions, and active squad members.',
    category: 'social',
    essential: false,
    resizable: true,
    supportedSizes: ['sm', 'md'],
    defaultZone: 'right',
    defaultSize: 'sm',
    defaultOrder: 3,
    defaultVisible: false,
  },
  {
    id: 'notifications',
    label: 'Security Alerts & Notifications',
    description: 'Evolution milestones, flag verification notices, and platform security alerts (essential).',
    category: 'core',
    essential: true,
    resizable: true,
    supportedSizes: ['sm', 'md'],
    defaultZone: 'bottom',
    defaultSize: 'sm',
    defaultOrder: 4,
    defaultVisible: true,
  },
];

const THEME_ID_SET = new Set<DashboardThemeId>(DASHBOARD_THEMES.map((t) => t.id));
const LAYOUT_ID_SET = new Set<DashboardLayoutMode>(DASHBOARD_LAYOUT_MODES.map((l) => l.id));
const WIDGET_MAP = new Map<DashboardWidgetId, DashboardWidgetCatalogItem>(
  DASHBOARD_WIDGET_CATALOG.map((w) => [w.id, w]),
);
const ZONE_SET = new Set<DashboardWidgetZone>(['left', 'center', 'right', 'bottom']);
const SIZE_SET = new Set<DashboardWidgetSize>(['sm', 'md', 'lg']);

export function getDashboardThemeSpec(themeId: DashboardThemeId): DashboardThemeSpec {
  const mapped = LEGACY_THEME_MAP[themeId] || themeId;
  return DASHBOARD_THEMES.find((t) => t.id === mapped) || DASHBOARD_THEMES[0];
}

export function getWidgetCatalogItem(id: DashboardWidgetId): DashboardWidgetCatalogItem | undefined {
  return WIDGET_MAP.get(id);
}

export function getDefaultWidgetPlacements(): DashboardWidgetPlacement[] {
  return DASHBOARD_WIDGET_CATALOG.map((item) => ({
    id: item.id,
    visible: item.defaultVisible,
    size: item.defaultSize,
    zone: item.defaultZone,
    order: item.defaultOrder,
  }));
}

/**
 * Returns tailored widget placements for each of the 5 built-in layout presets.
 */
export function getPresetWidgetPlacements(layoutMode: DashboardLayoutMode): DashboardWidgetPlacement[] {
  const base = getDefaultWidgetPlacements();
  const byId = new Map(base.map((w) => [w.id, { ...w }]));

  if (layoutMode === 'competitive') {
    byId.get('leaderboard')!.visible = true;
    byId.get('leaderboard')!.zone = 'right';
    byId.get('leaderboard')!.order = 0;
    byId.get('competition_status')!.visible = true;
    byId.get('competition_status')!.zone = 'right';
    byId.get('competition_status')!.order = 1;
    byId.get('ctf_activity')!.visible = true;
    byId.get('ctf_activity')!.zone = 'bottom';
    byId.get('ctf_activity')!.order = 0;
    byId.get('skill_rating')!.visible = true;
    byId.get('skill_rating')!.zone = 'left';
    byId.get('skill_rating')!.order = 1;
    byId.get('dragon_summary')!.visible = false;
  } else if (layoutMode === 'mission_focus') {
    byId.get('active_missions')!.visible = true;
    byId.get('active_missions')!.zone = 'right';
    byId.get('active_missions')!.order = 0;
    byId.get('raw_ops_activity')!.visible = true;
    byId.get('raw_ops_activity')!.zone = 'right';
    byId.get('raw_ops_activity')!.order = 1;
    byId.get('xp_progression')!.visible = true;
    byId.get('xp_progression')!.zone = 'left';
    byId.get('xp_progression')!.order = 1;
    byId.get('leaderboard')!.visible = false;
  } else if (layoutMode === 'minimal') {
    for (const item of byId.values()) {
      const spec = WIDGET_MAP.get(item.id);
      item.visible = Boolean(spec?.essential || item.id === 'xp_progression');
    }
  } else if (layoutMode === 'dragon_showcase') {
    byId.get('dragon_summary')!.visible = true;
    byId.get('dragon_summary')!.zone = 'right';
    byId.get('dragon_summary')!.order = 0;
    byId.get('recent_achievements')!.visible = true;
    byId.get('recent_achievements')!.zone = 'right';
    byId.get('recent_achievements')!.order = 1;
    byId.get('xp_progression')!.visible = true;
    byId.get('xp_progression')!.zone = 'left';
    byId.get('xp_progression')!.order = 1;
    byId.get('raw_ops_activity')!.visible = false;
    byId.get('leaderboard')!.zone = 'bottom';
  }

  return Array.from(byId.values());
}

export function getDefaultDashboardStudioConfig(): DashboardStudioConfig {
  return {
    defaultThemeId: 'kali_white',
    enabledThemeIds: DASHBOARD_THEMES.map((t) => t.id),
    defaultLayoutMode: 'default_lobby',
    enabledLayoutModes: DASHBOARD_LAYOUT_MODES.map((l) => l.id),
    enabledWidgetIds: DASHBOARD_WIDGET_CATALOG.map((w) => w.id),
    defaultWidgets: getDefaultWidgetPlacements(),
    allowPlayerCustomization: false, // Global dashboard editing is strictly Super Admin-only
    defaultCursorEnabled: true,
    studioNotes: 'Kali3977 White Cybersecurity Learning Universe — balanced Academy, Labs, CTF, Missions & 3D Dragon.',
  };
}

export function canManageDashboardStudio(role: string | null | undefined): boolean {
  return String(role || '').toLowerCase() === 'owner';
}

function sanitizeWidgetPlacements(
  rawList: unknown,
  fallback: DashboardWidgetPlacement[],
  enabledWidgetIds: Set<DashboardWidgetId>,
): DashboardWidgetPlacement[] {
  const byId = new Map<DashboardWidgetId, DashboardWidgetPlacement>();
  for (const item of fallback) {
    byId.set(item.id, { ...item });
  }

  if (Array.isArray(rawList)) {
    for (const raw of rawList) {
      if (!raw || typeof raw !== 'object') continue;
      const obj = raw as Record<string, unknown>;
      const id = obj.id as DashboardWidgetId;
      const spec = WIDGET_MAP.get(id);
      if (!spec) continue;

      const existing = byId.get(id) || {
        id: spec.id,
        visible: spec.defaultVisible,
        size: spec.defaultSize,
        zone: spec.defaultZone,
        order: spec.defaultOrder,
      };

      const isEnabledByAdmin = spec.essential || enabledWidgetIds.has(id);
      const requestedVisible = typeof obj.visible === 'boolean' ? obj.visible : existing.visible;
      const visible = spec.essential ? true : isEnabledByAdmin ? requestedVisible : false;

      const requestedSize = obj.size as DashboardWidgetSize;
      const size =
        SIZE_SET.has(requestedSize) && spec.supportedSizes.includes(requestedSize)
          ? requestedSize
          : existing.size;

      const requestedZone = obj.zone as DashboardWidgetZone;
      const zone = ZONE_SET.has(requestedZone) ? requestedZone : existing.zone;

      const rawOrder = Number(obj.order);
      const order = Number.isFinite(rawOrder)
        ? Math.max(0, Math.min(99, Math.round(rawOrder)))
        : existing.order;

      byId.set(id, { id, visible, size, zone, order });
    }
  }

  // Enforce essential visibility & admin disables on all catalog widgets
  for (const spec of DASHBOARD_WIDGET_CATALOG) {
    const cur = byId.get(spec.id) || {
      id: spec.id,
      visible: spec.defaultVisible,
      size: spec.defaultSize,
      zone: spec.defaultZone,
      order: spec.defaultOrder,
    };
    if (spec.essential) {
      cur.visible = true;
    } else if (!enabledWidgetIds.has(spec.id)) {
      cur.visible = false;
    }
    byId.set(spec.id, cur);
  }

  const result = Array.from(byId.values());
  const zones: DashboardWidgetZone[] = ['left', 'center', 'right', 'bottom'];
  for (const z of zones) {
    const inZone = result.filter((w) => w.zone === z).sort((a, b) => a.order - b.order);
    inZone.forEach((w, idx) => {
      w.order = idx;
    });
  }
  return result;
}

export function sanitizeDashboardStudioConfig(raw: unknown): DashboardStudioConfig {
  const defaults = getDefaultDashboardStudioConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const mappedEnabledThemes = Array.isArray(obj.enabledThemeIds)
    ? obj.enabledThemeIds
        .map((t) => (typeof t === 'string' ? LEGACY_THEME_MAP[t] : undefined))
        .filter((t): t is DashboardThemeId => Boolean(t && THEME_ID_SET.has(t)))
    : defaults.enabledThemeIds;
  const enabledThemeIds: DashboardThemeId[] =
    mappedEnabledThemes.length > 0 ? Array.from(new Set(mappedEnabledThemes)) : defaults.enabledThemeIds;

  const mappedReqTheme =
    typeof obj.defaultThemeId === 'string' ? LEGACY_THEME_MAP[obj.defaultThemeId] : undefined;
  const defaultThemeId: DashboardThemeId =
    mappedReqTheme && enabledThemeIds.includes(mappedReqTheme) ? mappedReqTheme : enabledThemeIds[0];

  const hasLegacyLayouts =
    Array.isArray(obj.enabledLayoutModes) &&
    obj.enabledLayoutModes.some(
      (l) => l === 'hud_arena' || l === 'command_grid' || l === 'focus_compact',
    );
  const mappedEnabledLayouts = Array.isArray(obj.enabledLayoutModes)
    ? obj.enabledLayoutModes
        .map((l) => (typeof l === 'string' ? LEGACY_LAYOUT_MAP[l] : undefined))
        .filter((l): l is DashboardLayoutMode => Boolean(l && LAYOUT_ID_SET.has(l)))
    : defaults.enabledLayoutModes;
  const enabledLayoutModes: DashboardLayoutMode[] = hasLegacyLayouts
    ? defaults.enabledLayoutModes
    : mappedEnabledLayouts.length > 0
      ? Array.from(new Set(mappedEnabledLayouts))
      : defaults.enabledLayoutModes;

  const mappedReqLayout =
    typeof obj.defaultLayoutMode === 'string' ? LEGACY_LAYOUT_MAP[obj.defaultLayoutMode] : undefined;
  const defaultLayoutMode: DashboardLayoutMode =
    mappedReqLayout && enabledLayoutModes.includes(mappedReqLayout)
      ? mappedReqLayout
      : enabledLayoutModes[0];

  const enabledWidgetSet = new Set<DashboardWidgetId>();
  if (Array.isArray(obj.enabledWidgetIds)) {
    for (const id of obj.enabledWidgetIds) {
      if (WIDGET_MAP.has(id as DashboardWidgetId)) {
        enabledWidgetSet.add(id as DashboardWidgetId);
      }
    }
    // Automatically enable newly introduced learning-universe widgets when upgrading older studio configs
    for (const autoId of ['dragon_summary', 'continue_learning', 'cyber_labs'] as DashboardWidgetId[]) {
      if (!obj.enabledWidgetIds.includes(autoId)) {
        enabledWidgetSet.add(autoId);
      }
    }
  } else {
    for (const id of defaults.enabledWidgetIds) enabledWidgetSet.add(id);
  }
  for (const spec of DASHBOARD_WIDGET_CATALOG) {
    if (spec.essential) enabledWidgetSet.add(spec.id);
  }

  // Upgrade older configs that lacked continue_learning/cyber_labs to the balanced learning-universe defaults
  const hasLearningUniverseWidgets =
    Array.isArray(obj.defaultWidgets) &&
    obj.defaultWidgets.some(
      (w) => w && typeof w === 'object' && (w as { id?: string }).id === 'continue_learning',
    );

  const defaultWidgets = sanitizeWidgetPlacements(
    hasLearningUniverseWidgets ? obj.defaultWidgets : defaults.defaultWidgets,
    defaults.defaultWidgets,
    enabledWidgetSet,
  );

  // Global dashboard editing is strictly Super Admin-only (never allow non-owner global layout edits)
  const allowPlayerCustomization = false;

  const defaultCursorEnabled =
    typeof obj.defaultCursorEnabled === 'boolean' ? obj.defaultCursorEnabled : true;

  const studioNotes =
    typeof obj.studioNotes === 'string' ? obj.studioNotes.trim().slice(0, 400) : defaults.studioNotes;

  return {
    defaultThemeId,
    enabledThemeIds,
    defaultLayoutMode,
    enabledLayoutModes,
    enabledWidgetIds: Array.from(enabledWidgetSet),
    defaultWidgets,
    allowPlayerCustomization,
    defaultCursorEnabled,
    studioNotes,
  };
}

export function sanitizePlayerDashboardPreference(
  raw: unknown,
  studioConfig: DashboardStudioConfig,
): PlayerDashboardPreference {
  const safeStudio = sanitizeDashboardStudioConfig(studioConfig);
  const enabledWidgets = new Set<DashboardWidgetId>(safeStudio.enabledWidgetIds);

  if (!raw || typeof raw !== 'object') {
    return {
      themeId: safeStudio.defaultThemeId,
      layoutMode: safeStudio.defaultLayoutMode,
      widgets: safeStudio.defaultWidgets.map((w) => ({ ...w })),
      cursorEnabled: safeStudio.defaultCursorEnabled,
      isCustomized: false,
    };
  }

  const obj = raw as Record<string, unknown>;
  const mappedTheme = typeof obj.themeId === 'string' ? LEGACY_THEME_MAP[obj.themeId] : undefined;
  const themeId =
    mappedTheme && safeStudio.enabledThemeIds.includes(mappedTheme)
      ? mappedTheme
      : safeStudio.defaultThemeId;

  const mappedLayout =
    typeof obj.layoutMode === 'string' ? LEGACY_LAYOUT_MAP[obj.layoutMode] : undefined;
  const layoutMode =
    mappedLayout && safeStudio.enabledLayoutModes.includes(mappedLayout)
      ? mappedLayout
      : safeStudio.defaultLayoutMode;

  const widgets = sanitizeWidgetPlacements(obj.widgets, safeStudio.defaultWidgets, enabledWidgets);
  const cursorEnabled =
    typeof obj.cursorEnabled === 'boolean' ? obj.cursorEnabled : safeStudio.defaultCursorEnabled;

  return {
    themeId,
    layoutMode,
    widgets,
    cursorEnabled,
    isCustomized: true,
  };
}

export function resolveEffectivePlayerDashboard(
  savedPreference: Partial<PlayerDashboardPreference> | null | undefined,
  studioConfig: DashboardStudioConfig,
): PlayerDashboardPreference {
  const safeStudio = sanitizeDashboardStudioConfig(studioConfig);
  if (!savedPreference) {
    return {
      themeId: safeStudio.defaultThemeId,
      layoutMode: safeStudio.defaultLayoutMode,
      widgets: safeStudio.defaultWidgets.map((w) => ({ ...w })),
      cursorEnabled: safeStudio.defaultCursorEnabled,
      isCustomized: false,
    };
  }
  const reconciled = sanitizePlayerDashboardPreference(savedPreference, safeStudio);
  if (!safeStudio.allowPlayerCustomization) {
    // Global layout and widgets remain strictly governed by the Super Admin;
    // regular users only retain their personal allowed light theme and Cyber Cursor toggle.
    return {
      themeId: reconciled.themeId,
      layoutMode: safeStudio.defaultLayoutMode,
      widgets: safeStudio.defaultWidgets.map((w) => ({ ...w })),
      cursorEnabled: reconciled.cursorEnabled,
      isCustomized: false,
    };
  }
  return {
    ...reconciled,
    isCustomized: Boolean(savedPreference.isCustomized),
  };
}

export function reorderDashboardWidgets(
  widgets: DashboardWidgetPlacement[],
  sourceId: DashboardWidgetId,
  targetId: DashboardWidgetId | null,
  targetZone?: DashboardWidgetZone,
): DashboardWidgetPlacement[] {
  const cloned = widgets.map((w) => ({ ...w }));
  const source = cloned.find((w) => w.id === sourceId);
  if (!source) return cloned;

  const destZone: DashboardWidgetZone =
    targetZone ||
    (targetId ? cloned.find((w) => w.id === targetId)?.zone : undefined) ||
    source.zone;

  const prevZone = source.zone;
  source.zone = destZone;

  const destItems = cloned
    .filter((w) => w.zone === destZone && w.id !== sourceId)
    .sort((a, b) => a.order - b.order);

  if (targetId && targetId !== sourceId) {
    const targetIdx = destItems.findIndex((w) => w.id === targetId);
    if (targetIdx >= 0) {
      destItems.splice(targetIdx, 0, source);
    } else {
      destItems.push(source);
    }
  } else {
    destItems.push(source);
  }

  destItems.forEach((w, idx) => {
    w.order = idx;
  });

  if (prevZone !== destZone) {
    const prevItems = cloned
      .filter((w) => w.zone === prevZone)
      .sort((a, b) => a.order - b.order);
    prevItems.forEach((w, idx) => {
      w.order = idx;
    });
  }

  return cloned;
}

export function moveWidgetWithinZone(
  widgets: DashboardWidgetPlacement[],
  widgetId: DashboardWidgetId,
  direction: -1 | 1,
): DashboardWidgetPlacement[] {
  const cloned = widgets.map((w) => ({ ...w }));
  const target = cloned.find((w) => w.id === widgetId);
  if (!target) return cloned;

  const siblings = cloned
    .filter((w) => w.zone === target.zone && w.visible)
    .sort((a, b) => a.order - b.order);
  const idx = siblings.findIndex((w) => w.id === widgetId);
  const swapIdx = idx + direction;
  if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return cloned;

  const tempOrder = siblings[idx].order;
  siblings[idx].order = siblings[swapIdx].order;
  siblings[swapIdx].order = tempOrder;

  return cloned;
}
