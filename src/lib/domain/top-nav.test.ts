import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TOP_NAV_GROUPS,
  canShowAdminNav,
  computeDropdownViewportShift,
  getBreadcrumbForTopNav,
  getDefaultDropdownAlign,
  getVisibleTopNavGroups,
  resolveActiveTopNavState,
} from './top-nav';
import type { PlatformModuleKey } from '../../types/kali';

describe('TOP_NAV_GROUPS structure', () => {
  it('defines the exact 7 primary sections in order', () => {
    assert.deepEqual(
      TOP_NAV_GROUPS.map((g) => g.label),
      ['Home', 'Play', 'Learn', 'Compete', 'Community', 'Tools', 'My Space'],
    );
  });

  it('defines the exact submenu items under each dropdown section', () => {
    const byId = new Map(TOP_NAV_GROUPS.map((g) => [g.id, g.items.map((i) => i.label)]));
    assert.deepEqual(byId.get('home'), []);
    assert.deepEqual(byId.get('play'), ['CTF Challenges', 'Practice Labs', 'Games', 'Arena']);
    assert.deepEqual(byId.get('learn'), ['Learning Paths', 'Academy', 'Books', 'Hardware Lab']);
    assert.deepEqual(byId.get('compete'), [
      'Live Competitions',
      'Upcoming Competitions',
      'Past Competitions',
      'Leaderboard',
    ]);
    assert.deepEqual(byId.get('community'), ['Community Hub', 'Discussions', 'Events']);
    assert.deepEqual(byId.get('tools'), ['Kali Terminal', 'AI Mentor']);
    assert.deepEqual(byId.get('my-space'), [
      'My Profile',
      'My Progress',
      'Achievements',
      'Career',
    ]);
  });
});

describe('getVisibleTopNavGroups & permissions', () => {
  it('respects Super Admin module visibility settings and hides empty parent groups', () => {
    const hidden = new Set<PlatformModuleKey>(['academy', 'learn-kali', 'books', 'hardware', 'games']);
    const groups = getVisibleTopNavGroups({
      isSectionVisibleInNav: (sec) => !hidden.has(sec),
    });

    assert.equal(
      groups.some((g) => g.id === 'learn'),
      false,
      'Learn group should disappear when all its modules are disabled',
    );
    const playGroup = groups.find((g) => g.id === 'play');
    assert.ok(playGroup);
    assert.deepEqual(
      playGroup.items.map((i) => i.label),
      ['CTF Challenges', 'Practice Labs', 'Arena'],
    );
  });

  it('never exposes admin controls to non-staff or during student preview', () => {
    assert.equal(canShowAdminNav({ isStaff: false, previewAsStudent: false }), false);
    assert.equal(canShowAdminNav({ isStaff: true, previewAsStudent: true }), false);
    assert.equal(canShowAdminNav({ isStaff: true, previewAsStudent: false }), true);
  });

  it('can filter auth-protected items for guests when requested', () => {
    const groups = getVisibleTopNavGroups({
      isSectionVisibleInNav: () => true,
      isAuthenticated: false,
      hideProtectedWhenGuest: true,
    });
    const mySpace = groups.find((g) => g.id === 'my-space');
    assert.ok(mySpace);
    assert.deepEqual(
      mySpace.items.map((i) => i.label),
      ['My Progress', 'Career'],
    );
  });
});

describe('resolveActiveTopNavState & breadcrumbs', () => {
  it('highlights parent section and exact submenu item for shared routes like tournaments and profile', () => {
    assert.deepEqual(
      resolveActiveTopNavState({
        activeSection: 'tournaments',
        activeNavItemKey: 'compete-upcoming',
      }),
      { activeGroupId: 'compete', activeItemKey: 'compete-upcoming' },
    );

    assert.deepEqual(
      resolveActiveTopNavState({
        activeSection: 'tournaments',
        activeNavItemKey: 'compete-leaderboard',
      }),
      { activeGroupId: 'compete', activeItemKey: 'compete-leaderboard' },
    );

    assert.deepEqual(
      resolveActiveTopNavState({
        activeSection: 'profile',
        activeNavItemKey: 'space-achievements',
      }),
      { activeGroupId: 'my-space', activeItemKey: 'space-achievements' },
    );

    assert.deepEqual(
      resolveActiveTopNavState({
        activeSection: 'community',
        activeNavItemKey: 'community-events',
      }),
      { activeGroupId: 'community', activeItemKey: 'community-events' },
    );
  });

  it('falls back cleanly to default route item when activeNavItemKey is omitted or belongs to another route', () => {
    assert.deepEqual(
      resolveActiveTopNavState({
        activeSection: 'ctf',
        activeNavItemKey: 'compete-live',
      }),
      { activeGroupId: 'play', activeItemKey: 'play-ctf' },
    );

    assert.deepEqual(
      resolveActiveTopNavState({
        activeSection: 'home',
        effectiveRoute: 'login',
      }),
      { activeGroupId: null, activeItemKey: null },
    );
  });

  it('produces clean breadcrumbs for top nav items', () => {
    assert.deepEqual(
      getBreadcrumbForTopNav({ activeSection: 'tournaments', activeNavItemKey: 'compete-leaderboard' }),
      { groupLabel: 'Compete', itemLabel: 'Leaderboard' },
    );
    assert.deepEqual(
      getBreadcrumbForTopNav({ activeSection: 'ctf' }),
      { groupLabel: 'Play', itemLabel: 'CTF Challenges' },
    );
  });
});

describe('Dropdown alignment & viewport clamping', () => {
  it('right-aligns trailing dropdowns to prevent edge overflow', () => {
    assert.equal(getDefaultDropdownAlign('play'), 'left');
    assert.equal(getDefaultDropdownAlign('compete'), 'left');
    assert.equal(getDefaultDropdownAlign('tools'), 'right');
    assert.equal(getDefaultDropdownAlign('my-space'), 'right');
  });

  it('computes negative shift when a dropdown overflows the right viewport edge', () => {
    const shift = computeDropdownViewportShift({
      panelLeft: 1120,
      panelRight: 1340,
      viewportWidth: 1280,
      margin: 12,
    });
    assert.equal(shift, -72);
  });

  it('computes positive shift when a dropdown overflows the left viewport edge', () => {
    const shift = computeDropdownViewportShift({
      panelLeft: -20,
      panelRight: 200,
      viewportWidth: 1280,
      margin: 12,
    });
    assert.equal(shift, 32);
  });

  it('returns 0 when dropdown fits safely inside viewport bounds', () => {
    const shift = computeDropdownViewportShift({
      panelLeft: 200,
      panelRight: 420,
      viewportWidth: 1280,
      margin: 12,
    });
    assert.equal(shift, 0);
  });
});
