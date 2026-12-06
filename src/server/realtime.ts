import { Server as HttpServer } from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { db } from '../db/index.ts';
import { and, eq, gt } from 'drizzle-orm';
import {
  competitions,
  gamePlayers,
  gameRooms,
  teamMembers,
  userSessions,
  users,
  wsAuthTickets,
} from '../db/schema.ts';
import {
  isAdminRoleForPresence,
  isValidPresenceSessionId,
  isValidPresenceTabId,
} from '../lib/domain/presence.ts';
import {
  getOnlinePlayersConfig,
  handleTabClosed,
  presenceTracker,
  recordAuthenticatedHeartbeat,
  startPresencePruner,
} from './presence-store.ts';
import {
  isAllowedBrowserOrigin,
  logStructuredError,
} from '../lib/domain/security-hardening.ts';
import { isEventVisibleToParticipant } from '../lib/domain/cyber-war-lifecycle.ts';
import {
  canBypassMaintenance,
  isMaintenanceActiveNow,
  toPublicMaintenanceStatus,
  type MaintenanceConfig,
  type PublicMaintenanceStatus,
} from '../lib/domain/maintenance.ts';
import { getMaintenanceConfig } from './maintenance-store.ts';
import { createTerminalWsServer } from './terminal-ws.ts';
import { isSectionEnabledForRole } from '../middleware/section-guard.ts';
import { sanitizePublicHandle } from '../lib/domain/player-privacy.ts';

interface ClientMeta {
  ws: WebSocket;
  userId: number | null;
  username: string | null;
  role: string;
  sessionId: string | null;
  tabId: string | null;
  teamIds: number[];
  captainTeamIds: number[];
  competitionIds: number[];
  subscribedGameRooms: Set<string>;
}

const clients = new Set<ClientMeta>();

export function getOnlineUserIds(): number[] {
  const trackerIds = new Set(presenceTracker.getOnlineUserIds());
  for (const c of clients) {
    if (c.userId !== null && c.ws.readyState === WebSocket.OPEN) {
      trackerIds.add(c.userId);
    }
  }
  return Array.from(trackerIds);
}

export function disconnectUserSockets(userId: number, specificSessionId?: string): void {
  for (const c of clients) {
    if (c.userId !== userId) continue;
    if (specificSessionId && c.sessionId !== specificSessionId) continue;
    if (c.ws.readyState === WebSocket.OPEN || c.ws.readyState === WebSocket.CONNECTING) {
      try {
        c.ws.close(4001, 'Session terminated');
      } catch {
        // Ignore close errors
      }
    }
  }
}

export function enforceMaintenanceOnActiveSockets(
  config: MaintenanceConfig,
  publicStatus?: PublicMaintenanceStatus,
): { disconnected: number; keptAuthorized: number } {
  const maintenance = publicStatus ?? toPublicMaintenanceStatus(config);
  const blockPayload = JSON.stringify({
    type: 'maintenance:active',
    maintenance,
  });
  const staffPayload = JSON.stringify({
    type: 'maintenance:updated',
    maintenance,
  });

  let disconnected = 0;
  let keptAuthorized = 0;
  for (const c of clients) {
    if (c.ws.readyState !== WebSocket.OPEN && c.ws.readyState !== WebSocket.CONNECTING) continue;
    if (canBypassMaintenance(c.role, config)) {
      keptAuthorized += 1;
      if (c.ws.readyState === WebSocket.OPEN) {
        try {
          c.ws.send(staffPayload);
        } catch {
          // Ignore send errors
        }
      }
      continue;
    }
    disconnected += 1;
    try {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(blockPayload);
      }
      c.ws.close(4503, 'Platform under maintenance');
    } catch {
      // Ignore close errors
    }
  }
  return { disconnected, keptAuthorized };
}

export function broadcastMaintenanceStatusUpdate(publicStatus: PublicMaintenanceStatus): void {
  const payload = JSON.stringify({
    type: 'maintenance:updated',
    maintenance: publicStatus,
  });
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) {
      try {
        c.ws.send(payload);
      } catch {
        // Ignore send errors
      }
    }
  }
}

export function initRealtimeServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 32 * 1024, // 32KB max WS frame size
  });

  const terminalWs = createTerminalWsServer();

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if (pathname === '/ws/terminal') {
      terminalWs.handleUpgrade(req, socket, head);
      return;
    }

    if (pathname === '/ws') {
      const origin = req.headers.origin;
      const requestHost =
        (typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host'].split(',')[0].trim()
          : undefined) || req.headers.host;

      if (!isAllowedBrowserOrigin({ origin, requestHost })) {
        socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
      return;
    }

    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
  });

  startPresencePruner(() => {
    void broadcastPresence();
  });

  wss.on('error', (err) => {
    logStructuredError('ws.server_error', err);
  });

  wss.on('connection', async (ws, req) => {
    const meta: ClientMeta = {
      ws,
      userId: null,
      username: null,
      role: 'guest',
      sessionId: null,
      tabId: null,
      teamIds: [],
      captainTeamIds: [],
      competitionIds: [],
      subscribedGameRooms: new Set<string>(),
    };
    clients.add(meta);

    // Note: Bearer tokens in URL query strings (?token=) are intentionally NOT accepted (H-05).
    // Clients authenticate over the established socket using a single-use ticket from POST /api/auth/ws-ticket.

    const config = await getOnlinePlayersConfig();
    const initialPresence = presenceTracker.buildPublicPayload(meta.role, config);

    if (ws.readyState !== WebSocket.OPEN) {
      clients.delete(meta);
      return;
    }

    ws.send(
      JSON.stringify({
        type: 'connected',
        authenticated: false,
        showOnlineCounter: initialPresence.showOnlineCounter,
        onlineCount: initialPresence.onlinePlayersCount,
        viewerCanSeeCounter: initialPresence.viewerCanSeeCounter,
        heartbeatIntervalSeconds: initialPresence.heartbeatIntervalSeconds,
      }),
    );

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type?: string;
          ticket?: string;
          roomCode?: string;
          sessionId?: string;
          tabId?: string;
          section?: string;
        };

        // Single-use WebSocket ticket authentication (H-05)
        if (msg.type === 'auth:authenticate' && typeof msg.ticket === 'string') {
          const cleanTicket = msg.ticket.trim();
          if (cleanTicket.length < 16 || cleanTicket.length > 256) {
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Invalid authentication ticket.' }));
            return;
          }
          const ticketHash = crypto.createHash('sha256').update(cleanTicket, 'utf8').digest('hex');
          const [consumed] = await db
            .update(wsAuthTickets)
            .set({ used: true })
            .where(
              and(
                eq(wsAuthTickets.ticketHash, ticketHash),
                eq(wsAuthTickets.used, false),
                gt(wsAuthTickets.expiresAt, new Date()),
              ),
            )
            .returning();

          if (!consumed) {
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Authentication ticket expired or already used.' }));
            return;
          }

          // Verify user account & active device session
          const [u] = await db.select().from(users).where(eq(users.id, consumed.userId)).limit(1);
          if (!u || u.isBanned || u.isSuspended) {
            ws.close(4003, 'Account unavailable');
            return;
          }
          const [sess] = await db
            .select()
            .from(userSessions)
            .where(
              and(
                eq(userSessions.sessionId, consumed.sessionId),
                eq(userSessions.userId, u.id),
              ),
            )
            .limit(1);
          if (!sess || sess.revoked || sess.expiresAt.getTime() < Date.now()) {
            ws.close(4001, 'Session revoked');
            return;
          }

          // Enforce platform-wide maintenance on WS authentication
          const mCfg = await getMaintenanceConfig();
          if (isMaintenanceActiveNow(mCfg) && !canBypassMaintenance(u.role, mCfg)) {
            ws.send(
              JSON.stringify({
                type: 'maintenance:active',
                maintenance: toPublicMaintenanceStatus(mCfg),
              }),
            );
            ws.close(4503, 'Platform under maintenance');
            return;
          }

          meta.userId = u.id;
          meta.username = sanitizePublicHandle(u.username, u.id);
          meta.role = u.role;
          const sid = consumed.sessionId;
          const tid = isValidPresenceTabId(msg.tabId)
            ? msg.tabId
            : `tab_${crypto.randomUUID()}`;

          const memberships = await db
            .select({
              teamId: teamMembers.teamId,
              competitionId: teamMembers.competitionId,
              roleInTeam: teamMembers.roleInTeam,
            })
            .from(teamMembers)
            .where(and(eq(teamMembers.userId, u.id), eq(teamMembers.removalStatus, 'active')));
          meta.teamIds = memberships.map((m) => m.teamId);
          meta.captainTeamIds = memberships
            .filter((m) => m.roleInTeam === 'captain' || m.roleInTeam === 'deputy')
            .map((m) => m.teamId);
          meta.competitionIds = memberships
            .map((m) => m.competitionId)
            .filter((id): id is number => id !== null);

          const reg = await recordAuthenticatedHeartbeat({
            user: u,
            sessionId: sid,
            tabId: tid,
            section: typeof msg.section === 'string' ? msg.section.slice(0, 64) : undefined,
            transport: 'ws',
            userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
            ipAddress: req.socket.remoteAddress || '0.0.0.0',
          });
          if (reg.ok) {
            meta.sessionId = sid;
            meta.tabId = tid;
          }

          const latestCfg = await getOnlinePlayersConfig();
          const authPresence = presenceTracker.buildPublicPayload(meta.role, latestCfg);
          ws.send(
            JSON.stringify({
              type: 'auth:authenticated',
              authenticated: true,
              showOnlineCounter: authPresence.showOnlineCounter,
              onlineCount: authPresence.onlinePlayersCount,
              viewerCanSeeCounter: authPresence.viewerCanSeeCounter,
              heartbeatIntervalSeconds: authPresence.heartbeatIntervalSeconds,
            }),
          );
          await broadcastPresence();
          return;
        }

        // Block non-authorized player realtime actions during active maintenance
        const liveMaintenanceCfg = await getMaintenanceConfig();
        if (
          isMaintenanceActiveNow(liveMaintenanceCfg) &&
          !canBypassMaintenance(meta.role, liveMaintenanceCfg)
        ) {
          ws.send(
            JSON.stringify({
              type: 'maintenance:active',
              maintenance: toPublicMaintenanceStatus(liveMaintenanceCfg),
            }),
          );
          ws.close(4503, 'Platform under maintenance');
          return;
        }

        if (
          (msg.type === 'presence:heartbeat' || msg.type === 'presence:section') &&
          meta.userId
        ) {
          const [u] = await db
            .select()
            .from(users)
            .where(eq(users.id, meta.userId))
            .limit(1);
          if (!u || u.isBanned || u.isSuspended) {
            ws.close(4003, 'Account unavailable');
            return;
          }
          // Re-verify session revocation on heartbeat (M-08)
          if (meta.sessionId) {
            const [sess] = await db
              .select()
              .from(userSessions)
              .where(
                and(
                  eq(userSessions.sessionId, meta.sessionId),
                  eq(userSessions.userId, u.id),
                ),
              )
              .limit(1);
            if (!sess || sess.revoked || sess.expiresAt.getTime() < Date.now()) {
              ws.close(4001, 'Session revoked');
              return;
            }
          }

          const sid = meta.sessionId || (isValidPresenceSessionId(msg.sessionId) ? msg.sessionId : null);
          const tid = isValidPresenceTabId(msg.tabId) ? msg.tabId : meta.tabId;
          if (!sid || !tid) return;

          const res = await recordAuthenticatedHeartbeat({
            user: u,
            sessionId: sid,
            tabId: tid,
            section: msg.section,
            transport: 'ws',
          });
          if (res.ok && (res.countChanged || msg.type === 'presence:section')) {
            await broadcastPresence();
          }
          return;
        }

        const roomCode =
          typeof msg.roomCode === 'string' ? msg.roomCode.trim().toUpperCase().slice(0, 32) : '';
        if (!roomCode) return;

        if (msg.type === 'games:subscribe_room') {
          // Require authenticated user + room authorization (H-08)
          if (!meta.userId) {
            ws.send(JSON.stringify({ type: 'games:error', error: 'Authentication required for game room subscriptions.' }));
            return;
          }
          if (!(await isSectionEnabledForRole('games', meta.role)).allowed) {
            ws.send(
              JSON.stringify({
                type: 'games:error',
                code: 'SECTION_UNAVAILABLE',
                error: 'Cyber Games & Arena is currently disabled by platform administration.',
              }),
            );
            return;
          }
          const [room] = await db.select().from(gameRooms).where(eq(gameRooms.roomCode, roomCode)).limit(1);
          if (!room) {
            ws.send(JSON.stringify({ type: 'games:error', error: 'Game room not found.' }));
            return;
          }
          const isStaff = meta.role === 'owner' || meta.role === 'event_admin' || meta.role === 'moderator';
          const [membership] = await db
            .select({ id: gamePlayers.id })
            .from(gamePlayers)
            .where(and(eq(gamePlayers.roomId, room.id), eq(gamePlayers.userId, meta.userId)))
            .limit(1);

          if (room.visibility !== 'public' && !isStaff && room.hostUserId !== meta.userId && !membership) {
            ws.send(JSON.stringify({ type: 'games:error', error: 'Access denied to private game room.' }));
            return;
          }

          meta.subscribedGameRooms.add(roomCode);
          if (membership) {
            await db
              .update(gamePlayers)
              .set({ connected: true, disconnectedAt: null, lastHeartbeatAt: new Date() })
              .where(and(eq(gamePlayers.roomId, room.id), eq(gamePlayers.userId, meta.userId)));
            broadcastGameRoomEvent(roomCode, 'games:player_reconnected', {
              userId: meta.userId,
              username: meta.username,
            });
          }
          ws.send(JSON.stringify({ type: 'games:subscribed', roomCode }));
        } else if (msg.type === 'games:unsubscribe_room') {
          meta.subscribedGameRooms.delete(roomCode);
        } else if (msg.type === 'games:heartbeat' && meta.userId) {
          if (!meta.subscribedGameRooms.has(roomCode)) return;
          if (!(await isSectionEnabledForRole('games', meta.role)).allowed) {
            meta.subscribedGameRooms.delete(roomCode);
            ws.send(
              JSON.stringify({
                type: 'games:error',
                code: 'SECTION_UNAVAILABLE',
                error: 'Cyber Games & Arena is currently disabled by platform administration.',
              }),
            );
            return;
          }
          const [room] = await db.select().from(gameRooms).where(eq(gameRooms.roomCode, roomCode)).limit(1);
          if (room) {
            await db
              .update(gamePlayers)
              .set({ connected: true, lastHeartbeatAt: new Date() })
              .where(and(eq(gamePlayers.roomId, room.id), eq(gamePlayers.userId, meta.userId)));
          }
        }
      } catch {
        // Ignore malformed client WS messages safely
      }
    });

    ws.on('close', async () => {
      const roomsLeft = Array.from(meta.subscribedGameRooms);
      const userId = meta.userId;
      const username = meta.username;
      const sessionId = meta.sessionId;
      const tabId = meta.tabId;
      clients.delete(meta);

      if (userId && sessionId && tabId) {
        handleTabClosed({ userId, sessionId, tabId });
      }
      await broadcastPresence();

      if (userId && roomsLeft.length > 0) {
        // Only mark disconnected if user has no other open socket in the same room
        for (const roomCode of roomsLeft) {
          const stillConnected = Array.from(clients).some(
            (c) =>
              c.userId === userId &&
              c.ws.readyState === WebSocket.OPEN &&
              c.subscribedGameRooms.has(roomCode),
          );
          if (!stillConnected) {
            try {
              const [room] = await db.select().from(gameRooms).where(eq(gameRooms.roomCode, roomCode)).limit(1);
              if (room) {
                await db
                  .update(gamePlayers)
                  .set({ connected: false, disconnectedAt: new Date() })
                  .where(and(eq(gamePlayers.roomId, room.id), eq(gamePlayers.userId, userId)));
                broadcastGameRoomEvent(roomCode, 'games:player_disconnected', {
                  userId,
                  username,
                });
              }
            } catch {
              // Ignore disconnect update failure on shutdown
            }
          }
        }
      }
    });

    ws.on('error', () => {
      clients.delete(meta);
    });
  });

  return wss;
}

export async function broadcastPresence(): Promise<void> {
  const config = await getOnlinePlayersConfig();
  const uniqueOnlinePlayers = presenceTracker.getUniqueOnlineCount();

  const publicPayload = JSON.stringify({
    type: 'presence:update',
    showOnlineCounter: config.showOnlineCounter,
    onlineCount: config.showOnlineCounter ? uniqueOnlinePlayers : null,
    viewerCanSeeCounter: config.showOnlineCounter,
    heartbeatIntervalSeconds: config.heartbeatIntervalSeconds,
  });

  const adminPayload = JSON.stringify({
    type: 'presence:update',
    showOnlineCounter: config.showOnlineCounter,
    onlineCount: uniqueOnlinePlayers,
    viewerCanSeeCounter: true,
    heartbeatIntervalSeconds: config.heartbeatIntervalSeconds,
    adminPresenceRefresh: true,
  });

  for (const c of clients) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    if (isAdminRoleForPresence(c.role)) {
      c.ws.send(adminPayload);
    } else {
      c.ws.send(publicPayload);
    }
  }
}

export function broadcastGameRoomEvent(
  roomCode: string,
  type: string,
  data: Record<string, unknown> = {},
) {
  const normalizedCode = roomCode.trim().toUpperCase();
  const payload = JSON.stringify({ type, roomCode: normalizedCode, ...data });
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN && c.subscribedGameRooms.has(normalizedCode)) {
      c.ws.send(payload);
    }
  }
}

export function broadcastPublicEvent(type: string, data: Record<string, unknown>) {
  const payload = JSON.stringify({ type, ...data });
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

export function broadcastChannelMessage(params: {
  channelType: string;
  teamId: number | null;
  message: Record<string, unknown>;
  eventType?: string;
}) {
  const payload = JSON.stringify({
    type: params.eventType || 'chat:message',
    message: params.message,
  });

  for (const c of clients) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;

    if (params.channelType === 'announcements') {
      c.ws.send(payload);
      continue;
    }

    if (c.userId === null) continue;

    if (params.channelType === 'team') {
      if (c.role === 'owner' || (params.teamId && c.teamIds.includes(params.teamId))) {
        c.ws.send(payload);
      }
    } else if (params.channelType === 'captain') {
      if (
        c.role === 'owner' ||
        c.role === 'event_admin' ||
        c.role === 'moderator' ||
        (params.teamId && c.captainTeamIds.includes(params.teamId))
      ) {
        c.ws.send(payload);
      }
    } else if (params.channelType === 'organizer') {
      if (c.role === 'owner' || c.role === 'event_admin' || c.role === 'moderator') {
        c.ws.send(payload);
      }
    }
  }
}

export function broadcastUserNotification(userId: number, notification: Record<string, unknown>) {
  const payload = JSON.stringify({
    type: 'notification:new',
    notification,
  });
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN && c.userId === userId) {
      c.ws.send(payload);
    }
  }
}

export function broadcastCyberWarPublicEvent(
  competitionId: number,
  type:
    | 'cyberwar:leaderboard'
    | 'cyberwar:announcement'
    | 'cyberwar:control_state'
    | 'cyberwar:schedule_updated',
  data: Record<string, unknown> = {},
) {
  const payload = JSON.stringify({ type, competitionId, ...data });
  // Gate participant broadcasts by CYBER WAR visibility so hidden/draft events never leak over WebSockets
  void (async () => {
    let visibleToParticipants = false;
    try {
      const [ev] = await db
        .select({
          registrationStatus: competitions.registrationStatus,
          registrationOpen: competitions.registrationOpen,
          lifecycleState: competitions.lifecycleState,
        })
        .from(competitions)
        .where(eq(competitions.id, competitionId))
        .limit(1);
      if (ev) {
        visibleToParticipants = isEventVisibleToParticipant({
          registrationStatus: ev.registrationStatus,
          registrationOpen: ev.registrationOpen,
          lifecycleState: ev.lifecycleState,
        });
      }
    } catch {
      visibleToParticipants = false;
    }

    for (const c of clients) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      const isStaff =
        c.userId !== null &&
        (c.role === 'owner' || c.role === 'event_admin' || c.role === 'moderator');
      if (visibleToParticipants || isStaff) {
        c.ws.send(payload);
      }
    }
  })();
}

export function broadcastCyberWarStaffEvent(
  competitionId: number,
  type: 'cyberwar:staff_comm' | 'cyberwar:incident' | 'cyberwar:emergency_alert',
  data: Record<string, unknown> = {},
) {
  const payload = JSON.stringify({ type, competitionId, ...data });
  for (const c of clients) {
    if (
      c.ws.readyState === WebSocket.OPEN &&
      c.userId !== null &&
      (c.role === 'owner' || c.role === 'event_admin' || c.role === 'moderator')
    ) {
      c.ws.send(payload);
    }
  }
}

