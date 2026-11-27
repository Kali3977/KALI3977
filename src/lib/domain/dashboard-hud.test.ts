import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageDashboardStudio,
  DASHBOARD_LAYOUT_MODES,
  DASHBOARD_THEMES,
  getDashboardThemeSpec,
  getDefaultDashboardStudioConfig,
  getPresetWidgetPlacements,
  moveWidgetWithinZone,
  reorderDashboardWidgets,
  resolveEffectivePlayerDashboard,
  sanitizeDashboardStudioConfig,
  sanitizePlayerDashboardPreference,
} from './dashboard-hud.ts';

test('Default dashboard theme is predominantly WHITE Kali3977 White with Super Admin-only layout lock', () => {
  const studio = getDefaultDashboardStudioConfig();
  assert.equal(studio.defaultThemeId, 'kali_white');
  assert.equal(studio.defaultLayoutMode, 'default_lobby');
  assert.equal(studio.defaultCursorEnabled, true);
  assert.equal(studio.allowPlayerCustomization, false);
  assert.equal(DASHBOARD_THEMES.length, 5);
  assert.equal(DASHBOARD_LAYOUT_MODES.length, 5);

  for (const theme of DASHBOARD_THEMES) {
    assert.equal(theme.isDarkSurface, false, `Theme ${theme.id} should be a light/white surface`);
    assert.equal(theme.gridColor, 'transparent', `Theme ${theme.id} must have zero grid lines`);
    assert.equal(theme.sceneGridColor, 'transparent', `Theme ${theme.id} must have zero 3D grid lines`);
  }

  const white = getDashboardThemeSpec('kali_white');
  assert.equal(white.panelBg, '#ffffff');
});

test('Legacy dark theme & layout IDs upgrade to balanced white learning universe defaults', () => {
  const upgradedStudio = sanitizeDashboardStudioConfig({
    defaultThemeId: 'tactical_operations',
    enabledThemeIds: ['tactical_operations', 'cyberpunk_night', 'kali_classic'],
    defaultLayoutMode: 'hud_arena',
    enabledLayoutModes: ['hud_arena', 'command_grid', 'focus_compact'],
    allowPlayerCustomization: true,
  });
  assert.equal(upgradedStudio.defaultThemeId, 'kali_white');
  assert.equal(upgradedStudio.defaultLayoutMode, 'default_lobby');
  assert.equal(upgradedStudio.allowPlayerCustomization, false);
  assert.ok(upgradedStudio.enabledThemeIds.includes('kali_white'));
  assert.ok(upgradedStudio.enabledWidgetIds.includes('continue_learning'));
  assert.ok(upgradedStudio.enabledWidgetIds.includes('cyber_labs'));
  assert.ok(upgradedStudio.enabledWidgetIds.includes('dragon_summary'));

  const visibleIds = upgradedStudio.defaultWidgets.filter((w) => w.visible).map((w) => w.id);
  assert.ok(visibleIds.includes('continue_learning'));
  assert.ok(visibleIds.includes('cyber_labs'));
  assert.ok(visibleIds.includes('active_missions'));
  assert.ok(visibleIds.includes('ctf_activity'));
  assert.ok(visibleIds.includes('competition_status'));
});

test('5 layout presets preserve all essential widgets and tailor optional widgets', () => {
  for (const preset of DASHBOARD_LAYOUT_MODES) {
    const placements = getPresetWidgetPlacements(preset.id);
    const stage = placements.find((w) => w.id === 'operative_stage');
    const identity = placements.find((w) => w.id === 'player_identity');
    const notif = placements.find((w) => w.id === 'notifications');
    assert.equal(stage?.visible, true, `Preset ${preset.id} must keep 3D Dragon stage visible`);
    assert.equal(identity?.visible, true, `Preset ${preset.id} must keep identity visible`);
    assert.equal(notif?.visible, true, `Preset ${preset.id} must keep notifications visible`);
  }
});

test('Essential widgets cannot be disabled and non-owner layout overrides are ignored when Super Admin lock is active', () => {
  const studio = sanitizeDashboardStudioConfig({
    enabledWidgetIds: ['leaderboard'],
  });
  assert.ok(studio.enabledWidgetIds.includes('operative_stage'));
  assert.ok(studio.enabledWidgetIds.includes('player_identity'));
  assert.ok(studio.enabledWidgetIds.includes('notifications'));

  const pref = sanitizePlayerDashboardPreference(
    {
      themeId: 'cyber_green',
      layoutMode: 'dragon_showcase',
      cursorEnabled: false,
      widgets: [
        { id: 'operative_stage', visible: false, size: 'lg', zone: 'center', order: 0 },
        { id: 'notifications', visible: false, size: 'sm', zone: 'bottom', order: 0 },
        { id: 'leaderboard', visible: false, size: 'md', zone: 'right', order: 0 },
      ],
    },
    getDefaultDashboardStudioConfig(),
  );

  assert.equal(pref.themeId, 'cyber_green');
  assert.equal(pref.layoutMode, 'dragon_showcase');
  assert.equal(pref.cursorEnabled, false);
  assert.equal(pref.widgets.find((w) => w.id === 'operative_stage')?.visible, true);
  assert.equal(pref.widgets.find((w) => w.id === 'notifications')?.visible, true);

  // resolveEffectivePlayerDashboard enforces global Super Admin layout & widgets while preserving personal theme/cursor
  const eff = resolveEffectivePlayerDashboard(pref, getDefaultDashboardStudioConfig());
  assert.equal(eff.themeId, 'cyber_green');
  assert.equal(eff.cursorEnabled, false);
  assert.equal(eff.layoutMode, 'default_lobby');
  assert.equal(eff.widgets.find((w) => w.id === 'continue_learning')?.visible, true);
});

test('Widget reordering, zone moves, and strict Super Admin RBAC work deterministically', () => {
  const studio = getDefaultDashboardStudioConfig();
  const eff = resolveEffectivePlayerDashboard(null, studio);
  assert.equal(eff.themeId, 'kali_white');

  const reordered = reorderDashboardWidgets(eff.widgets, 'leaderboard', 'xp_progression', 'left');
  assert.equal(reordered.find((w) => w.id === 'leaderboard')?.zone, 'left');

  const moved = moveWidgetWithinZone(reordered, 'leaderboard', 1);
  assert.ok(moved.length === eff.widgets.length);

  assert.equal(canManageDashboardStudio('owner'), true);
  assert.equal(canManageDashboardStudio('event_admin'), false);
  assert.equal(canManageDashboardStudio('moderator'), false);
  assert.equal(canManageDashboardStudio('player'), false);
  assert.equal(canManageDashboardStudio('guest'), false);
  assert.equal(canManageDashboardStudio('admin'), false);
  assert.equal(canManageDashboardStudio(undefined), false);
});
