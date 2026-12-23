import type { NavSection, PlatformModuleKey } from '../../types/kali';
import type { CompetitionPhase } from './ctf-home';

export type TopNavGroupId =
  | 'home'
  | 'play'
  | 'learn'
  | 'compete'
  | 'community'
  | 'tools'
  | 'my-space';

export type TopNavIconId =
  | 'home'
  | 'flag'
  | 'flask'
  | 'gamepad'
  | 'swords'
  | 'book-open'
  | 'graduation-cap'
  | 'library'
  | 'cpu'
  | 'radio'
  | 'calendar'
  | 'history'
  | 'bar-chart'
  | 'users'
  | 'message-square'
  | 'sparkles'
  | 'terminal'
  | 'bot'
  | 'user'
  | 'trending-up'
  | 'award'
  | 'flame'
  | 'briefcase';

export interface TopNavRouteItem {
  kind: 'route';
  key: string;
  label: string;
  description?: string;
  icon: TopNavIconId;
  section: NavSection;
  /** Optional granular module key (e.g. 'leaderboard', 'discussions', 'events') checked alongside `section` */
  moduleKey?: PlatformModuleKey;
  focusAnchor?: string;
  competitionMode?: 'hub' | 'leaderboard';
  competitionPhase?: 'all' | CompetitionPhase;
  communityView?: 'hub' | 'discussions' | 'events';
}

export interface TopNavActionItem {
  kind: 'action';
  key: string;
  label: string;
  description?: string;
  icon: TopNavIconId;
  actionId: 'terminal';
  moduleKey?: PlatformModuleKey;
}

export type TopNavSubItem = TopNavRouteItem | TopNavActionItem;

export interface TopNavGroup {
  id: TopNavGroupId;
  label: string;
  /** Direct link target for groups without submenus (e.g. Home) */
  directSection?: NavSection;
  items: readonly TopNavSubItem[];
}

export const TOP_NAV_GROUPS: readonly TopNavGroup[] = [
  {
    id: 'home',
    label: 'Home',
    directSection: 'home',
    items: [],
  },
  {
    id: 'play',
    label: 'Play',
    items: [
      {
        kind: 'route',
        key: 'play-ctf',
        label: 'CTF Challenges',
        description: 'Hands-on security puzzles with flags & XP',
        icon: 'flag',
        section: 'ctf',
      },
      {
        kind: 'route',
        key: 'play-labs',
        label: 'Practice Labs',
        description: 'Guided exercises in safe environments',
        icon: 'flask',
        section: 'labs',
      },
      {
        kind: 'route',
        key: 'play-games',
        label: 'Games',
        description: 'Fast skill drills and mini-games',
        icon: 'gamepad',
        section: 'games',
      },
      {
        kind: 'route',
        key: 'play-arena',
        label: 'Arena',
        description: 'Global rankings and live matches',
        icon: 'swords',
        section: 'arena',
      },
    ],
  },
  {
    id: 'learn',
    label: 'Learn',
    items: [
      {
        kind: 'route',
        key: 'learn-paths',
        label: 'Learning Paths',
        description: 'Step-by-step courses from zero to expert',
        icon: 'book-open',
        section: 'academy',
      },
      {
        kind: 'route',
        key: 'learn-academy',
        label: 'Academy',
        description: 'Interactive Linux & Kali tool training',
        icon: 'graduation-cap',
        section: 'learn-kali',
      },
      {
        kind: 'route',
        key: 'learn-books',
        label: 'Books',
        description: 'Structured security guides and manuals',
        icon: 'library',
        section: 'books',
      },
      {
        kind: 'route',
        key: 'learn-hardware',
        label: 'Hardware Lab',
        description: 'Explore 3D security devices & specs',
        icon: 'cpu',
        section: 'hardware',
      },
    ],
  },
  {
    id: 'compete',
    label: 'Compete',
    items: [
      {
        kind: 'route',
        key: 'compete-live',
        label: 'Live Competitions',
        description: 'Active solo and team events',
        icon: 'radio',
        section: 'tournaments',
        competitionMode: 'hub',
        competitionPhase: 'live',
      },
      {
        kind: 'route',
        key: 'compete-upcoming',
        label: 'Upcoming Competitions',
        description: 'Scheduled tournaments to join',
        icon: 'calendar',
        section: 'tournaments',
        competitionMode: 'hub',
        competitionPhase: 'upcoming',
      },
      {
        kind: 'route',
        key: 'compete-past',
        label: 'Past Competitions',
        description: 'Archives and final standings',
        icon: 'history',
        section: 'tournaments',
        competitionMode: 'hub',
        competitionPhase: 'completed',
      },
      {
        kind: 'route',
        key: 'compete-leaderboard',
        label: 'Leaderboard',
        description: 'Top players by verified points',
        icon: 'bar-chart',
        section: 'tournaments',
        moduleKey: 'leaderboard',
        competitionMode: 'leaderboard',
        focusAnchor: 'tournaments-leaderboard',
      },
    ],
  },
  {
    id: 'community',
    label: 'Community',
    items: [
      {
        kind: 'route',
        key: 'community-hub',
        label: 'Community Hub',
        description: 'Squads, updates, and collaboration',
        icon: 'users',
        section: 'community',
        communityView: 'hub',
      },
      {
        kind: 'route',
        key: 'community-discussions',
        label: 'Discussions',
        description: 'Q&A, tips, and learning threads',
        icon: 'message-square',
        section: 'community',
        moduleKey: 'discussions',
        communityView: 'discussions',
        focusAnchor: 'community-discussions',
      },
      {
        kind: 'route',
        key: 'community-events',
        label: 'Events',
        description: 'Workshops and community sessions',
        icon: 'calendar',
        section: 'community',
        moduleKey: 'events',
        communityView: 'events',
        focusAnchor: 'community-events',
      },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    items: [
      {
        kind: 'action',
        key: 'tools-terminal',
        label: 'Kali Terminal',
        description: 'Built-in safe Linux command drawer',
        icon: 'terminal',
        actionId: 'terminal',
        moduleKey: 'terminal',
      },
      {
        kind: 'route',
        key: 'tools-mentor',
        label: 'AI Mentor',
        description: 'Guided explanations without spoilers',
        icon: 'bot',
        section: 'mentor',
      },
    ],
  },
  {
    id: 'my-space',
    label: 'My Space',
    items: [
      {
        kind: 'route',
        key: 'space-profile',
        label: 'My Profile',
        description: 'Account details, badges, and bookmarks',
        icon: 'user',
        section: 'profile',
      },
      {
        kind: 'route',
        key: 'space-progress',
        label: 'My Progress',
        description: 'XP history, streaks, and skill map',
        icon: 'trending-up',
        section: 'analytics',
      },
      {
        kind: 'route',
        key: 'space-achievements',
        label: 'Achievements',
        description: 'Earned milestones and next rewards',
        icon: 'award',
        section: 'profile',
        focusAnchor: 'profile-achievements',
      },
      {
        kind: 'route',
        key: 'space-career',
        label: 'Career',
        description: 'Roles, certifications, and portfolios',
        icon: 'briefcase',
        section: 'career',
      },
    ],
  },
] as const;

export interface VisibleTopNavParams {
  isSectionVisibleInNav: (section: PlatformModuleKey) => boolean;
  isAuthenticated?: boolean;
  hideProtectedWhenGuest?: boolean;
}

const AUTH_PROTECTED_SECTIONS: ReadonlySet<NavSection> = new Set([
  'profile',
  'notifications',
  'settings',
  'admin',
]);

/**
 * Filters top-level groups and their submenus based on Super Admin module visibility settings
 * (and optional guest hiding for auth-protected items). Automatically omits any parent group
 * whose submenu items are all hidden.
 */
export function getVisibleTopNavGroups(params: VisibleTopNavParams): TopNavGroup[] {
  const { isSectionVisibleInNav, isAuthenticated = false, hideProtectedWhenGuest = false } = params;

  const result: TopNavGroup[] = [];

  for (const group of TOP_NAV_GROUPS) {
    if (group.directSection) {
      if (isSectionVisibleInNav(group.directSection)) {
        result.push({ ...group, items: [] });
      }
      continue;
    }

    const visibleItems = group.items.filter((item) => {
      if (item.kind === 'action') {
        if (item.moduleKey && !isSectionVisibleInNav(item.moduleKey)) return false;
        return true;
      }
      if (!isSectionVisibleInNav(item.section)) return false;
      if (item.moduleKey && !isSectionVisibleInNav(item.moduleKey)) return false;
      if (hideProtectedWhenGuest && !isAuthenticated && AUTH_PROTECTED_SECTIONS.has(item.section)) {
        return false;
      }
      return true;
    });

    if (visibleItems.length > 0) {
      result.push({
        ...group,
        items: visibleItems,
      });
    }
  }

  return result;
}

export function canShowAdminNav(params: {
  isStaff: boolean;
  previewAsStudent: boolean;
}): boolean {
  return Boolean(params.isStaff && !params.previewAsStudent);
}

export interface ActiveTopNavState {
  activeGroupId: TopNavGroupId | 'admin' | null;
  activeItemKey: string | null;
}

/**
 * Resolves both the active top-level section and exact active submenu item key
 * for highlighting in the top bar and mobile accordion drawer.
 */
export function resolveActiveTopNavState(params: {
  activeSection: NavSection;
  activeNavItemKey?: string | null;
  effectiveRoute?: NavSection | 'login';
}): ActiveTopNavState {
  const { activeSection, activeNavItemKey, effectiveRoute } = params;

  if (effectiveRoute === 'login') {
    return { activeGroupId: null, activeItemKey: null };
  }

  if (activeSection === 'admin') {
    return { activeGroupId: 'admin', activeItemKey: 'admin' };
  }

  if (activeSection === 'home') {
    return { activeGroupId: 'home', activeItemKey: 'home' };
  }

  if (activeSection === 'notifications' || activeSection === 'settings') {
    return { activeGroupId: 'my-space', activeItemKey: null };
  }

  // First try exact match via activeNavItemKey when it belongs to activeSection
  if (activeNavItemKey) {
    for (const group of TOP_NAV_GROUPS) {
      for (const item of group.items) {
        if (item.kind === 'route' && item.key === activeNavItemKey && item.section === activeSection) {
          return { activeGroupId: group.id, activeItemKey: item.key };
        }
      }
    }
  }

  // Fallback to default representative item for the active route section
  for (const group of TOP_NAV_GROUPS) {
    const match = group.items.find(
      (item): item is TopNavRouteItem => item.kind === 'route' && item.section === activeSection,
    );
    if (match) {
      return { activeGroupId: group.id, activeItemKey: match.key };
    }
  }

  return { activeGroupId: null, activeItemKey: null };
}

/**
 * Determines default horizontal alignment for a dropdown panel based on its position
 * in the top bar so trailing menus align right and avoid screen-edge overflow.
 */
export function getDefaultDropdownAlign(groupId: TopNavGroupId): 'left' | 'right' {
  return groupId === 'tools' || groupId === 'my-space' ? 'right' : 'left';
}

/**
 * Computes an optional horizontal pixel shift to clamp an open dropdown panel inside
 * the viewport with a guaranteed edge margin.
 */
export function computeDropdownViewportShift(params: {
  panelLeft: number;
  panelRight: number;
  viewportWidth: number;
  margin?: number;
}): number {
  const margin = params.margin ?? 12;
  const { panelLeft, panelRight, viewportWidth } = params;
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) return 0;

  if (panelRight > viewportWidth - margin) {
    const overflowRight = panelRight - (viewportWidth - margin);
    // Avoid pushing past left edge if panel is nearly as wide as viewport
    const maxLeftShift = Math.max(0, panelLeft - margin);
    return -Math.min(overflowRight, maxLeftShift);
  }

  if (panelLeft < margin) {
    return margin - panelLeft;
  }

  return 0;
}

/**
 * Returns the breadcrumb label pair for a given active section & optional active sub-item key.
 */
export function getBreadcrumbForTopNav(params: {
  activeSection: NavSection;
  activeNavItemKey?: string | null;
}): { groupLabel: string | null; itemLabel: string } {
  const { activeSection, activeNavItemKey } = params;
  if (activeSection === 'admin') {
    return { groupLabel: null, itemLabel: 'Admin Control Centre' };
  }
  if (activeSection === 'notifications') {
    return { groupLabel: 'My Space', itemLabel: 'Notifications' };
  }
  if (activeSection === 'settings') {
    return { groupLabel: 'My Space', itemLabel: 'Settings' };
  }
  if (activeSection === 'legal') {
    return { groupLabel: null, itemLabel: 'IP & Legal Policies' };
  }

  const resolved = resolveActiveTopNavState({ activeSection, activeNavItemKey });
  for (const group of TOP_NAV_GROUPS) {
    if (group.id === resolved.activeGroupId) {
      const item = group.items.find((i) => i.key === resolved.activeItemKey);
      if (item) {
        return { groupLabel: group.label, itemLabel: item.label };
      }
      return { groupLabel: null, itemLabel: group.label };
    }
  }

  return { groupLabel: null, itemLabel: activeSection };
}
