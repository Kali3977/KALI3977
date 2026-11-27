import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canBypassMaintenance,
  getDefaultMaintenanceConfig,
  isMaintenanceActiveNow,
  isMaintenanceExemptApiPath,
  sanitizeMaintenanceConfig,
  toPublicMaintenanceStatus,
} from './maintenance.ts';

test('default maintenance config is inactive and denies player/guest bypass', () => {
  const cfg = getDefaultMaintenanceConfig();
  assert.equal(cfg.enabled, false);
  assert.equal(isMaintenanceActiveNow(cfg), false);
  assert.equal(canBypassMaintenance('owner', cfg), true);
  assert.equal(canBypassMaintenance('event_admin', cfg), false);
  assert.equal(canBypassMaintenance('moderator', cfg), false);
  assert.equal(canBypassMaintenance('player', cfg), false);
  assert.equal(canBypassMaintenance(null, cfg), false);
  assert.equal(canBypassMaintenance(undefined, cfg), false);
});

test('manual toggle immediately activates maintenance and respects staff bypass allowlist', () => {
  const cfg = sanitizeMaintenanceConfig({
    enabled: true,
    title: 'Database Hardening',
    message: 'Upgrading PostgreSQL cluster.',
    allowStaffRoles: ['event_admin', 'player', 'invalid_role'],
  });
  assert.equal(isMaintenanceActiveNow(cfg), true);
  assert.deepEqual(cfg.allowStaffRoles, ['event_admin']);
  assert.equal(canBypassMaintenance('owner', cfg), true);
  assert.equal(canBypassMaintenance('event_admin', cfg), true);
  assert.equal(canBypassMaintenance('moderator', cfg), false);
  assert.equal(canBypassMaintenance('player', cfg), false);
});

test('scheduled maintenance activates only within scheduled start..end window', () => {
  const start = '2026-12-01T10:00:00.000Z';
  const end = '2026-12-01T12:00:00.000Z';
  const cfg = sanitizeMaintenanceConfig({
    enabled: false,
    scheduledStartTime: start,
    scheduledEndTime: end,
  });

  const beforeMs = Date.parse('2026-12-01T09:59:59.000Z');
  const insideMs = Date.parse('2026-12-01T11:00:00.000Z');
  const afterMs = Date.parse('2026-12-01T12:00:00.000Z');

  assert.equal(isMaintenanceActiveNow(cfg, beforeMs), false);
  assert.equal(toPublicMaintenanceStatus(cfg, beforeMs).upcomingSchedule?.startTime, start);

  assert.equal(isMaintenanceActiveNow(cfg, insideMs), true);
  const insideStatus = toPublicMaintenanceStatus(cfg, insideMs);
  assert.equal(insideStatus.active, true);
  assert.equal(insideStatus.reason, 'scheduled');

  assert.equal(isMaintenanceActiveNow(cfg, afterMs), false);
});

test('invalid scheduled end time before start time is discarded safely', () => {
  const cfg = sanitizeMaintenanceConfig({
    scheduledStartTime: '2026-12-01T12:00:00.000Z',
    scheduledEndTime: '2026-12-01T11:00:00.000Z',
  });
  assert.equal(cfg.scheduledStartTime, '2026-12-01T12:00:00.000Z');
  assert.equal(cfg.scheduledEndTime, null);
});

test('API path exemptions allow auth/admin/health/status and block player/gameplay/learning endpoints', () => {
  assert.equal(isMaintenanceExemptApiPath('/health'), true);
  assert.equal(isMaintenanceExemptApiPath('/maintenance/status'), true);
  assert.equal(isMaintenanceExemptApiPath('/me'), true);
  assert.equal(isMaintenanceExemptApiPath('/auth/google'), true);
  assert.equal(isMaintenanceExemptApiPath('/auth/mfa/verify'), true);
  assert.equal(isMaintenanceExemptApiPath('/admin/maintenance'), true);
  assert.equal(isMaintenanceExemptApiPath('/admin/overview'), true);

  assert.equal(isMaintenanceExemptApiPath('/dashboard/hud-feed'), false);
  assert.equal(isMaintenanceExemptApiPath('/courses'), false);
  assert.equal(isMaintenanceExemptApiPath('/labs'), false);
  assert.equal(isMaintenanceExemptApiPath('/challenges'), false);
  assert.equal(isMaintenanceExemptApiPath('/games/sessions'), false);
  assert.equal(isMaintenanceExemptApiPath('/character/me'), false);
  assert.equal(isMaintenanceExemptApiPath('/ws-ticket'), false);
});
