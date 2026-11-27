import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  optionalAuth,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import { hasPermission, type UserRole } from '../lib/domain/rbac.ts';
import {
  validateOnlinePlayersConfigInput,
  type OnlinePlayersConfig,
  type PublicPresencePayload,
} from '../lib/domain/presence.ts';
import {
  getAdminPresenceAnalytics,
  getOnlinePlayersConfig,
  getPublicPresenceState,
  handleSessionLogout,
  handleTabClosed,
  recordAuthenticatedHeartbeat,
  updateOnlinePlayersConfig,
} from './presence-store.ts';
import { broadcastPresence, disconnectUserSockets } from './realtime.ts';
import { patchRouterAsyncErrors } from '../lib/domain/security-hardening.ts';

export interface PresenceRouterDeps {
  optionalAuthMw?: (req: Request, res: Response, next: NextFunction) => unknown;
  requireAuthMw?: (req: Request, res: Response, next: NextFunction) => unknown;
  getPublicState?: (viewerRole: string | null | undefined) => Promise<PublicPresencePayload>;
  getConfig?: () => Promise<OnlinePlayersConfig>;
  updateConfig?: (params: {
    actorId: number;
    actorEmail: string;
    nextConfig: OnlinePlayersConfig;
    ipAddress?: string;
  }) => Promise<{ config: OnlinePlayersConfig; previousConfig: OnlinePlayersConfig }>;
  recordHeartbeat?: typeof recordAuthenticatedHeartbeat;
  handleLogout?: typeof handleSessionLogout;
  handleTabClose?: typeof handleTabClosed;
  getAdminAnalytics?: typeof getAdminPresenceAnalytics;
  onPresenceChanged?: () => Promise<void> | void;
  onSessionRevoked?: (userId: number, sessionId?: string) => void;
}

export function createPresenceRouter(deps: PresenceRouterDeps = {}): Router {
  const router = patchRouterAsyncErrors(Router());
  const optAuth = deps.optionalAuthMw ?? optionalAuth;
  const reqAuth = deps.requireAuthMw ?? requireAuth;
  const getPublic = deps.getPublicState ?? getPublicPresenceState;
  const getConfig = deps.getConfig ?? getOnlinePlayersConfig;
  const saveConfig = deps.updateConfig ?? updateOnlinePlayersConfig;
  const recordHeartbeat = deps.recordHeartbeat ?? recordAuthenticatedHeartbeat;
  const handleLogout = deps.handleLogout ?? handleSessionLogout;
  const handleTabClose = deps.handleTabClose ?? handleTabClosed;
  const getAdminAnalytics = deps.getAdminAnalytics ?? getAdminPresenceAnalytics;
  const notifyChange = deps.onPresenceChanged ?? broadcastPresence;
  const notifyRevoke = deps.onSessionRevoked ?? disconnectUserSockets;

  // Public (privacy-strict): returns ONLY aggregate unique online player count when enabled (or to admins)
  router.get('/presence/public', optAuth, async (req: AuthRequest, res) => {
    const payload = await getPublic(req.dbUser?.role ?? 'guest');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      showOnlineCounter: payload.showOnlineCounter,
      onlinePlayersCount: payload.onlinePlayersCount,
      viewerCanSeeCounter: payload.viewerCanSeeCounter,
      heartbeatIntervalSeconds: payload.heartbeatIntervalSeconds,
    });
  });

  // Authenticated heartbeat (validated against user_sessions & server-verified Firebase identity)
  router.post('/presence/heartbeat', reqAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser!;
    const rawSessionId =
      typeof req.body?.sessionId === 'string'
        ? req.body.sessionId.trim()
        : typeof req.headers['x-kali-session-id'] === 'string'
          ? req.headers['x-kali-session-id'].trim()
          : '';
    const rawTabId = typeof req.body?.tabId === 'string' ? req.body.tabId.trim() : '';
    const section = typeof req.body?.section === 'string' ? req.body.section : undefined;

    const result = await recordHeartbeat({
      user: u,
      sessionId: rawSessionId,
      tabId: rawTabId,
      section,
      transport: 'http',
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
      ipAddress: (req.ip || req.socket.remoteAddress || '0.0.0.0').slice(0, 64),
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    if (result.countChanged) {
      await notifyChange();
    }

    const payload = await getPublic(u.role);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      serverTime: new Date().toISOString(),
      heartbeatIntervalSeconds: result.config.heartbeatIntervalSeconds,
      inactivityTimeoutSeconds: result.config.inactivityTimeoutSeconds,
      showOnlineCounter: payload.showOnlineCounter,
      onlinePlayersCount: payload.onlinePlayersCount,
      viewerCanSeeCounter: payload.viewerCanSeeCounter,
    });
  });

  // Explicit logout or tab-close beacon
  router.post('/presence/offline', optAuth, async (req: AuthRequest, res) => {
    const u = req.dbUser;
    if (!u) {
      return res.json({ ok: true });
    }

    const sessionId =
      typeof req.body?.sessionId === 'string'
        ? req.body.sessionId.trim()
        : typeof req.headers['x-kali-session-id'] === 'string'
          ? req.headers['x-kali-session-id'].trim()
          : '';
    const tabId = typeof req.body?.tabId === 'string' ? req.body.tabId.trim() : '';
    const reason = req.body?.reason === 'logout' ? 'logout' : 'tab_close';

    if (sessionId) {
      if (reason === 'logout') {
        await handleLogout({ userId: u.id, sessionId });
        notifyRevoke(u.id, sessionId);
        await notifyChange();
      } else if (tabId) {
        const removed = handleTabClose({ userId: u.id, sessionId, tabId });
        if (removed) {
          await notifyChange();
        }
      }
    }

    res.json({ ok: true });
  });

  // Admin Live Monitoring Dashboard (always accessible to authorized admins regardless of public toggle)
  router.get(
    '/admin/presence',
    reqAuth,
    requirePermission('admin:view_analytics'),
    async (req: AuthRequest, res) => {
      const actor = req.dbUser!;
      const canToggleVisibility = hasPermission(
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
      const snapshot = await getAdminAnalytics(canToggleVisibility);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.json(snapshot);
    },
  );

  // Admin visibility & tracking configuration (Owner / admin:platform_settings only)
  router.post(
    '/admin/presence/config',
    reqAuth,
    requirePermission('admin:platform_settings'),
    async (req: AuthRequest, res) => {
      const actor = req.dbUser!;
      const currentConfig = await getConfig();
      const validation = validateOnlinePlayersConfigInput(req.body, currentConfig);
      if (!validation.ok) {
        return res.status(400).json({
          error: validation.errors.join(' '),
          validationErrors: validation.errors,
        });
      }

      const { config } = await saveConfig({
        actorId: actor.id,
        actorEmail: actor.email,
        nextConfig: validation.config,
        ipAddress: req.ip,
      });

      await notifyChange();

      res.json({ ok: true, config });
    },
  );

  return router;
}
