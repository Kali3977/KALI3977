import test from 'node:test';
import assert from 'node:assert/strict';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import type { AuthRequest, DbUser } from '../middleware/auth';
import { createPresenceRouter } from './presence-routes';
import { INITIAL_ONLINE_PLAYERS_CONFIG, PresenceTracker, type OnlinePlayersConfig } from '../lib/domain/presence';

function makeFakeUser(overrides: Partial<DbUser> = {}): DbUser {
  return {
    id: 1,
    uid: 'uid-presence-1',
    email: 'student@nfsu.ac.in',
    emailVerified: true,
    username: 'student_1',
    displayName: 'Student One',
    avatarUrl: null,
    bio: '',
    country: 'India',
    role: 'player',
    campusId: 1,
    campusVerificationStatus: 'verified',
    campusVerificationMethod: 'domain',
    xp: 120,
    level: 2,
    ctfPoints: 0,
    dailyStreak: 1,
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

async function withPresenceServer(
  fn: (baseUrl: string, state: { config: OnlinePlayersConfig; tracker: PresenceTracker }) => Promise<void>,
) {
  const tracker = new PresenceTracker(90, 4000);
  let config: OnlinePlayersConfig = { ...INITIAL_ONLINE_PLAYERS_CONFIG };

  tracker.registerOrHeartbeat({
    sessionId: 'sess_seeded_user_1',
    tabId: 'tab_seeded_1',
    userId: 1,
    role: 'player',
    displayName: 'Student One',
    username: 'student_1',
    campusId: 1,
    campusName: 'NFSU Gandhinagar',
    teamIds: [1],
    section: 'academy',
    expiresAtMs: Date.now() + 86_400_000,
    transport: 'ws',
  });

  const testAuthMw = (required: boolean) => (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthRequest;
    const hdr = req.headers['x-test-role'];
    if (hdr === 'player') {
      authReq.dbUser = makeFakeUser({ id: 20, role: 'player', email: 'p@nfsu.ac.in' });
    } else if (hdr === 'moderator') {
      authReq.dbUser = makeFakeUser({ id: 30, role: 'moderator', email: 'mod@nfsu.ac.in' });
    } else if (hdr === 'owner') {
      authReq.dbUser = makeFakeUser({ id: 40, role: 'owner', email: 'owner@kali3977.local', mfaEnabled: true });
      authReq.sessionMfaVerified = true;
    } else if (required) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    return next();
  };

  const router = createPresenceRouter({
    optionalAuthMw: testAuthMw(false),
    requireAuthMw: testAuthMw(true),
    getConfig: async () => config,
    updateConfig: async ({ nextConfig }) => {
      const prev = config;
      config = nextConfig;
      return { config, previousConfig: prev };
    },
    getPublicState: async (role) => tracker.buildPublicPayload(role, config),
    recordHeartbeat: async ({ user, sessionId, tabId, section, transport }) => {
      const res = tracker.registerOrHeartbeat({
        sessionId,
        tabId,
        userId: user.id,
        role: user.role as DbUser['role'] as never,
        displayName: user.displayName,
        username: user.username,
        campusId: user.campusId,
        campusName: 'NFSU Gandhinagar',
        teamIds: [],
        section: (section as never) || 'home',
        expiresAtMs: Date.now() + 86_400_000,
        transport,
      });
      if (!res.ok) return { ok: false, status: 400, error: res.reason };
      return { ok: true, countChanged: res.countChanged, config };
    },
    handleLogout: async ({ sessionId }) => tracker.removeSession(sessionId),
    handleTabClose: ({ sessionId, tabId }) => tracker.removeTab(sessionId, tabId).removedSession,
    getAdminAnalytics: async (canToggleVisibility) => {
      const live = tracker.buildAdminLiveSnapshot();
      return {
        config,
        canToggleVisibility,
        overview: {
          uniqueOnlinePlayers: live.uniqueOnlinePlayers,
          studentsOnline: live.studentsOnline,
          adminsOnline: live.adminsOnline,
          activeSessions: live.activeSessions,
          totalUsers: 10,
          offlineUsersCount: Math.max(0, 10 - live.uniqueOnlinePlayers),
        },
        sectionActivity: live.sectionActivity,
        retention: {
          activeLast24Hours: live.uniqueOnlinePlayers,
          dailyActiveUsers: live.uniqueOnlinePlayers,
          weeklyActiveUsers: 4,
          monthlyActiveUsers: 8,
        },
        campusBreakdown: [],
        teamBreakdown: [],
        onlineUsers: live.onlineUsers,
        offlineUsers: [],
        generatedAt: new Date().toISOString(),
      };
    },
    onPresenceChanged: () => {},
    onSessionRevoked: () => {},
  });

  const app = express();
  app.use(express.json());
  app.use('/api', router);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral test port');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl, { config, tracker });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Presence routes enforce privacy, RBAC, and admin public-visibility toggle', async () => {
  await withPresenceServer(async (baseUrl) => {
    // 1. Public endpoint exposes ONLY aggregate count when enabled, never PII
    const pubGuestRes = await fetch(`${baseUrl}/api/presence/public`);
    assert.equal(pubGuestRes.status, 200);
    const pubGuest = (await pubGuestRes.json()) as Record<string, unknown>;
    assert.equal(pubGuest.showOnlineCounter, true);
    assert.equal(pubGuest.onlinePlayersCount, 1);
    assert.equal(pubGuest.viewerCanSeeCounter, true);
    assert.equal('onlineUsers' in pubGuest, false);
    assert.equal('activeSessions' in pubGuest, false);

    // 2. Unauthorized users cannot access admin monitoring or change public visibility
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/presence`);
    assert.equal(unauthAdmin.status, 401);

    const playerAdmin = await fetch(`${baseUrl}/api/admin/presence`, {
      headers: { 'x-test-role': 'player' },
    });
    assert.equal(playerAdmin.status, 403);

    const modToggle = await fetch(`${baseUrl}/api/admin/presence/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'moderator' },
      body: JSON.stringify({ showOnlineCounter: false }),
    });
    assert.equal(modToggle.status, 403);

    // 3. Moderator CAN view monitoring analytics (read-only notice on toggle)
    const modView = await fetch(`${baseUrl}/api/admin/presence`, {
      headers: { 'x-test-role': 'moderator' },
    });
    assert.equal(modView.status, 200);
    const modBody = (await modView.json()) as { canToggleVisibility: boolean; overview: { uniqueOnlinePlayers: number } };
    assert.equal(modBody.canToggleVisibility, false);
    assert.equal(modBody.overview.uniqueOnlinePlayers, 1);

    // 4. Owner disables public counter -> visitors and students get null count, admins still see count
    const invalidToggle = await fetch(`${baseUrl}/api/admin/presence/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'owner' },
      body: JSON.stringify({ showOnlineCounter: 'nope' }),
    });
    assert.equal(invalidToggle.status, 400);

    const ownerDisable = await fetch(`${baseUrl}/api/admin/presence/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'owner' },
      body: JSON.stringify({ showOnlineCounter: false }),
    });
    assert.equal(ownerDisable.status, 200);

    const hiddenGuest = (await (await fetch(`${baseUrl}/api/presence/public`)).json()) as Record<string, unknown>;
    assert.equal(hiddenGuest.showOnlineCounter, false);
    assert.equal(hiddenGuest.viewerCanSeeCounter, false);
    assert.equal(hiddenGuest.onlinePlayersCount, null);

    const hiddenStudent = (await (
      await fetch(`${baseUrl}/api/presence/public`, { headers: { 'x-test-role': 'player' } })
    ).json()) as Record<string, unknown>;
    assert.equal(hiddenStudent.viewerCanSeeCounter, false);
    assert.equal(hiddenStudent.onlinePlayersCount, null);

    const visibleOwner = (await (
      await fetch(`${baseUrl}/api/presence/public`, { headers: { 'x-test-role': 'owner' } })
    ).json()) as Record<string, unknown>;
    assert.equal(visibleOwner.showOnlineCounter, false);
    assert.equal(visibleOwner.viewerCanSeeCounter, true);
    assert.equal(visibleOwner.onlinePlayersCount, 1);

    // 5. Heartbeat continues tracking in background even while public counter is OFF
    const unauthHb = await fetch(`${baseUrl}/api/presence/heartbeat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 'sess_player_20_new', tabId: 'tab_p20_1', section: 'labs' }),
    });
    assert.equal(unauthHb.status, 401);

    const authHb = await fetch(`${baseUrl}/api/presence/heartbeat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'player' },
      body: JSON.stringify({ sessionId: 'sess_player_20_new', tabId: 'tab_p20_1', section: 'labs' }),
    });
    assert.equal(authHb.status, 200);

    const ownerAdminCheck = (await (
      await fetch(`${baseUrl}/api/admin/presence`, { headers: { 'x-test-role': 'owner' } })
    ).json()) as { overview: { uniqueOnlinePlayers: number }; sectionActivity: { labs: number } };
    assert.equal(ownerAdminCheck.overview.uniqueOnlinePlayers, 2);
    assert.equal(ownerAdminCheck.sectionActivity.labs, 1);

    // 6. Logout removes player immediately
    await fetch(`${baseUrl}/api/presence/offline`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-test-role': 'player' },
      body: JSON.stringify({ sessionId: 'sess_player_20_new', reason: 'logout' }),
    });
    const afterLogout = (await (
      await fetch(`${baseUrl}/api/admin/presence`, { headers: { 'x-test-role': 'owner' } })
    ).json()) as { overview: { uniqueOnlinePlayers: number } };
    assert.equal(afterLogout.overview.uniqueOnlinePlayers, 1);
  });
});
