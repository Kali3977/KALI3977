import test from 'node:test';
import assert from 'node:assert/strict';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { requirePermission, type AuthRequest, type DbUser } from '../middleware/auth';
import { hasPermission, type UserRole } from '../lib/domain/rbac';
import {
  INITIAL_PLATFORM_DEFAULTS,
  computeUserDefaultsPropagation,
  getChangedPlatformDefaultKeys,
  normalizeApplyScope,
  validatePlatformDefaultsInput,
  type UserSnapshotForDefaults,
} from '../lib/domain/platform-defaults';
import { getPlatformDefaults } from './platform-defaults-store';
import type { PlatformDefaults, UserPreferenceOverridesMeta } from '../types/kali';

function makeUser(overrides: Partial<DbUser> = {}): DbUser {
  return {
    id: 1,
    uid: 'uid-pd-1',
    email: 'student@nfsu.ac.in',
    emailVerified: true,
    username: 'student_pd',
    displayName: 'Student PD',
    avatarUrl: null,
    bio: '',
    country: 'India',
    role: 'player',
    campusId: 1,
    campusVerificationStatus: 'verified',
    campusVerificationMethod: 'domain',
    xp: 0,
    level: 1,
    ctfPoints: 0,
    dailyStreak: 0,
    lastActiveDate: null,
    mfaEnabled: false,
    mfaSecret: null,
    mfaLastUsedStep: null,
    isSuspended: false,
    isBanned: false,
    suspensionReason: null,
    profileVisibility: 'public',
    preferredLang: 'en',
    appearanceTheme: 'light',
    learningExperience: 'beginner',
    progressionMode: 'automatic',
    layoutPreference: 'automatic',
    onboardingCompleted: false,
    onboardingGoal: '',
    pendingThemeUpgrade: null,
    dismissedThemeUpgrade: null,
    bookmarksJson: [],
    permissionsJson: { eventIds: [], expiresAt: null },
    notificationPrefsJson: {
      competitions: true,
      teamChat: true,
      securityAlerts: true,
      achievements: true,
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    policyAcknowledgedAt: null,
    ...overrides,
  };
}

async function withDefaultsApiServer(
  fn: (baseUrl: string, state: { defaults: PlatformDefaults; users: Array<UserSnapshotForDefaults & { meta: UserPreferenceOverridesMeta | null }> }) => Promise<void>,
) {
  const state: {
    defaults: PlatformDefaults;
    users: Array<UserSnapshotForDefaults & { meta: UserPreferenceOverridesMeta | null }>;
  } = {
    defaults: {
      ...INITIAL_PLATFORM_DEFAULTS,
      defaultNotificationPrefs: { ...INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs },
    },
    users: [
      {
        id: 101,
        appearanceTheme: 'light',
        learningExperience: 'beginner',
        preferredLang: 'en',
        layoutPreference: 'automatic',
        progressionMode: 'automatic',
        profileVisibility: 'public',
        notificationPrefsJson: { ...INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs },
        meta: null,
      },
      {
        id: 102,
        appearanceTheme: 'dark',
        learningExperience: 'expert',
        preferredLang: 'hi',
        layoutPreference: 'mobile',
        progressionMode: 'manual',
        profileVisibility: 'private',
        notificationPrefsJson: { ...INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs },
        meta: {
          landingPage: 'labs',
          customized: {
            theme: true,
            learningLevel: true,
            language: true,
            landingPage: true,
            layoutPreference: true,
            progressionMode: true,
            profileVisibility: true,
          },
        },
      },
    ],
  };

  const app = express();
  app.use(express.json());
  app.use((req: AuthRequest, _res, next) => {
    const hdr = req.headers['x-test-role'];
    if (hdr === 'player') {
      req.dbUser = makeUser({ id: 20, role: 'player', email: 'player@nfsu.ac.in' });
    } else if (hdr === 'moderator') {
      req.dbUser = makeUser({ id: 30, role: 'moderator', email: 'mod@nfsu.ac.in' });
    } else if (hdr === 'owner') {
      req.dbUser = makeUser({ id: 40, role: 'owner', email: 'owner@kali3977.local', mfaEnabled: true });
      req.sessionMfaVerified = true;
    }
    next();
  });

  const requireTestAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) return res.status(401).json({ error: 'Authentication required.' });
    return next();
  };

  app.get('/api/platform-defaults', (_req, res) => {
    res.json({ defaults: state.defaults });
  });

  app.get(
    '/api/admin/platform-defaults',
    requireTestAuth,
    requirePermission('admin:view_analytics'),
    (req: AuthRequest, res) => {
      const actor = req.dbUser!;
      const canEdit = hasPermission(
        {
          id: actor.id,
          role: actor.role as UserRole,
          isSuspended: actor.isSuspended,
          isBanned: actor.isBanned,
          mfaEnabled: actor.mfaEnabled,
          permissionsJson: actor.permissionsJson,
        },
        'admin:platform_settings',
      );
      res.json({
        defaults: state.defaults,
        initialDefaults: INITIAL_PLATFORM_DEFAULTS,
        canEdit,
        auditLogs: [],
      });
    },
  );

  app.post(
    '/api/admin/platform-defaults',
    requireTestAuth,
    requirePermission('admin:platform_settings'),
    (req: AuthRequest, res) => {
      const rawDefaults =
        req.body && typeof req.body === 'object' && 'defaults' in req.body
          ? req.body.defaults
          : req.body;
      const validation = validatePlatformDefaultsInput(rawDefaults, state.defaults);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.errors.join(' ') });
      }
      const applyScope = normalizeApplyScope(req.body?.applyScope, 'new_users_only');
      if (applyScope === 'all_users' && req.body?.confirmGlobalOverwrite !== true) {
        return res.status(400).json({
          error: 'Explicit confirmation is required before applying changes to all users.',
        });
      }
      const prev = state.defaults;
      const changedKeys = getChangedPlatformDefaultKeys(prev, validation.defaults);
      let affectedUsersCount = 0;
      for (const user of state.users) {
        const plan = computeUserDefaultsPropagation({
          user,
          meta: user.meta,
          previousDefaults: prev,
          nextDefaults: validation.defaults,
          changedKeys,
          applyScope,
        });
        if (plan) {
          Object.assign(user, plan.userPatch);
          user.meta = plan.nextMeta;
          affectedUsersCount += 1;
        }
      }
      state.defaults = validation.defaults;
      return res.json({
        ok: true,
        defaults: state.defaults,
        applyScope,
        changedKeys,
        affectedUsersCount,
      });
    },
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral port');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl, state);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Admin platform defaults routes enforce RBAC, require confirmation for all_users, and preserve customized preferences', async () => {
  await withDefaultsApiServer(async (baseUrl, state) => {
    // 1. Unauthenticated access blocked on admin route
    const unauth = await fetch(`${baseUrl}/api/admin/platform-defaults`);
    assert.equal(unauth.status, 401);

    // 2. Regular player gets 403 Forbidden
    const playerGet = await fetch(`${baseUrl}/api/admin/platform-defaults`, {
      headers: { 'x-test-role': 'player' },
    });
    assert.equal(playerGet.status, 403);

    const playerPost = await fetch(`${baseUrl}/api/admin/platform-defaults`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'player' },
      body: JSON.stringify({ defaults: { defaultTheme: 'dark' }, applyScope: 'new_users_only' }),
    });
    assert.equal(playerPost.status, 403);

    // 3. Moderator has read-only analytics view (canEdit: false) and 403 on write
    const modGet = await fetch(`${baseUrl}/api/admin/platform-defaults`, {
      headers: { 'x-test-role': 'moderator' },
    });
    assert.equal(modGet.status, 200);
    const modJson = (await modGet.json()) as { canEdit: boolean };
    assert.equal(modJson.canEdit, false);

    // 4. Owner partial update with uncustomized_users updates user 101 but preserves customized user 102
    const uncustomUpdate = await fetch(`${baseUrl}/api/admin/platform-defaults`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'owner' },
      body: JSON.stringify({
        defaults: { defaultTheme: 'dark' },
        applyScope: 'uncustomized_users',
      }),
    });
    assert.equal(uncustomUpdate.status, 200);
    const uncustomJson = (await uncustomUpdate.json()) as {
      defaults: PlatformDefaults;
      affectedUsersCount: number;
    };
    assert.equal(uncustomJson.defaults.defaultTheme, 'dark');
    assert.equal(uncustomJson.affectedUsersCount, 1);
    assert.equal(state.users[0].appearanceTheme, 'dark');
    assert.equal(state.users[1].appearanceTheme, 'dark'); // already customized dark

    // 5. Reset back to light without confirmGlobalOverwrite on all_users must be rejected with 400
    const missingConfirm = await fetch(`${baseUrl}/api/admin/platform-defaults`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'owner' },
      body: JSON.stringify({
        defaults: { defaultTheme: 'light' },
        applyScope: 'all_users',
        confirmGlobalOverwrite: false,
      }),
    });
    assert.equal(missingConfirm.status, 400);

    // 6. Confirmed all_users overwrite updates BOTH uncustomized and customized users
    const confirmedAll = await fetch(`${baseUrl}/api/admin/platform-defaults`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'owner' },
      body: JSON.stringify({
        defaults: { defaultTheme: 'light' },
        applyScope: 'all_users',
        confirmGlobalOverwrite: true,
      }),
    });
    assert.equal(confirmedAll.status, 200);
    const confirmedJson = (await confirmedAll.json()) as { affectedUsersCount: number };
    assert.equal(confirmedJson.affectedUsersCount, 2);
    assert.equal(state.users[0].appearanceTheme, 'light');
    assert.equal(state.users[1].appearanceTheme, 'light');
  });
});

test('Live database platform_defaults row defaults to Light, Beginner, English, Home Dashboard', async () => {
  const res = await getPlatformDefaults();
  assert.equal(res.defaults.defaultTheme, 'light');
  assert.equal(res.defaults.defaultLearningLevel, 'beginner');
  assert.equal(res.defaults.defaultLanguage, 'en');
  assert.equal(res.defaults.defaultLandingPage, 'home');
});

test('OwnerControlCentre exposes Appearance & Theme Settings in G. Security & Settings and N. Manage Defaults after M', () => {
  const ownerCtrlSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/components/OwnerControlCentre.tsx'),
    'utf8',
  );
  const idxM = ownerCtrlSrc.indexOf("id: 'online_players', label: 'M. Live Online Players'");
  const idxN = ownerCtrlSrc.indexOf("id: 'manage_defaults', label: 'N. Manage Defaults'");
  assert.ok(idxM !== -1 && idxN !== -1 && idxN > idxM, 'N. Manage Defaults must immediately follow M. Live Online Players');
  assert.ok(ownerCtrlSrc.includes('<AppearanceThemeDefaultsCard />'), 'Appearance & Theme Settings card must be rendered in Section G');
  assert.ok(ownerCtrlSrc.includes('<ManageDefaultsAdminPanel />'), 'ManageDefaultsAdminPanel must be rendered for tab manage_defaults');

  const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('<html lang="en" class="dark">'), 'index.html must not hardcode dark mode class before hydration');
});
