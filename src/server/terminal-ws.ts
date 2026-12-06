import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import {
  isAllowedBrowserOrigin,
  logStructuredError,
} from '../lib/domain/security-hardening.ts';
import {
  TERMINAL_LIMITS,
  classifyCommandTimeoutCategory,
  validateTerminalCommandInput,
} from '../lib/domain/terminal-session.ts';
import {
  TERMINAL_DISABLED_MESSAGE,
  defaultTerminalManager,
  type TerminalRuntimeManager,
} from './terminal-routes.ts';

interface TerminalClientState {
  ws: WebSocket;
  authenticated: boolean;
  sessionId: string | null;
  userId: number | null;
  username: string | null;
  role: string | null;
  ipAddress: string;
  alive: boolean;
  upstreamWs: WebSocket | null;
  upstreamAlive: boolean;
  upstreamMode: 'ws' | 'http-fallback';
  authDeadlineTimer: ReturnType<typeof setTimeout> | null;
}

export interface TerminalWsServerHandle {
  wss: WebSocketServer;
  handleUpgrade: (req: IncomingMessage, socket: Duplex, head: Buffer) => void;
  close: () => Promise<void>;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing socket
    }
  }
}

function closeWithError(
  ws: WebSocket,
  closeCode: number,
  errorCode: string,
  message: string,
): void {
  sendJson(ws, { type: 'error', code: errorCode, message, fatal: true });
  try {
    ws.close(closeCode, message.slice(0, 120));
  } catch {
    // Ignore close errors
  }
}

/**
 * Attempt to establish an authenticated upstream WebSocket connection to the isolated
 * Kali Linux execution runner (`ws(s)://{RUNNER_URL}/terminal/sessions/{remoteId}/ws`).
 * Returns the open WebSocket if the runner supports interactive WS streaming, or `null`
 * to fall back gracefully to runner HTTP `/exec` streaming (still 100% remote on the runner).
 */
function connectUpstreamRunnerWs(
  wsUrl: string,
  authToken: string,
  timeoutMs = 3_000,
): Promise<WebSocket | null> {
  return new Promise((resolve) => {
    let settled = false;
    let upstream: WebSocket;
    try {
      upstream = new WebSocket(wsUrl, {
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Terminal-Runner-Token': authToken,
        },
        handshakeTimeout: timeoutMs,
      });
    } catch {
      resolve(null);
      return;
    }

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          upstream.terminate();
        } catch {
          // ignore
        }
        resolve(null);
      }
    }, timeoutMs);

    upstream.once('open', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(upstream);
      }
    });

    upstream.once('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    });

    upstream.once('unexpected-response', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        try {
          upstream.terminate();
        } catch {
          // ignore
        }
        resolve(null);
      }
    });
  });
}

/**
 * Creates a `noServer` WebSocket server for `/ws/terminal` that authenticates every
 * connection via a single-use cryptographic ticket minted by `/api/terminal/sessions`
 * or `/api/terminal/sessions/:sessionId/ws-ticket`, verifies session ownership & liveness,
 * and bridges real-time interactive I/O strictly to the isolated external execution runner.
 */
export function createTerminalWsServer(
  manager: TerminalRuntimeManager = defaultTerminalManager,
): TerminalWsServerHandle {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
  });

  const clients = new Set<TerminalClientState>();

  const unsubscribeEnded = manager.onSessionEnded((endedSessionId, reason, closeCode) => {
    const effectiveCode = closeCode ?? 4410;
    for (const c of clients) {
      if (c.sessionId !== endedSessionId) continue;
      if (effectiveCode === 4403) {
        sendJson(c.ws, {
          type: 'error',
          code: 'TERMINAL_DISABLED',
          message: reason,
          fatal: true,
        });
      }
      sendJson(c.ws, {
        type: 'session_ended',
        sessionId: endedSessionId,
        reason,
      });
      if (c.upstreamWs && c.upstreamWs.readyState === WebSocket.OPEN) {
        try {
          c.upstreamWs.close(1000, 'Session terminated');
        } catch {
          // ignore
        }
      }
      try {
        c.ws.close(effectiveCode, reason.slice(0, 120));
      } catch {
        // ignore
      }
    }
  });

  // Server-side WS keepalive ping/pong every 25s (both browser <-> backend and backend <-> runner)
  const heartbeatTimer = setInterval(() => {
    for (const c of clients) {
      if (!c.alive) {
        try {
          c.ws.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      c.alive = false;
      try {
        if (c.ws.readyState === WebSocket.OPEN) {
          c.ws.ping();
        }
      } catch {
        // ignore
      }

      if (c.upstreamWs && c.upstreamWs.readyState === WebSocket.OPEN) {
        if (!c.upstreamAlive) {
          try {
            c.upstreamWs.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        c.upstreamAlive = false;
        try {
          c.upstreamWs.ping();
        } catch {
          // ignore
        }
      }
    }
  }, 25_000);
  heartbeatTimer.unref();

  wss.on('error', (err) => {
    logStructuredError('ws.terminal_server_error', err);
  });

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const state: TerminalClientState = {
      ws,
      authenticated: false,
      sessionId: null,
      userId: null,
      username: null,
      role: null,
      ipAddress: req.socket.remoteAddress || '0.0.0.0',
      alive: true,
      upstreamWs: null,
      upstreamAlive: true,
      upstreamMode: 'http-fallback',
      authDeadlineTimer: null,
    };
    clients.add(state);

    // Require authentication within 5 seconds of upgrade
    state.authDeadlineTimer = setTimeout(() => {
      if (!state.authenticated && ws.readyState === WebSocket.OPEN) {
        closeWithError(ws, 4401, 'AUTH_TIMEOUT', 'WebSocket authentication timed out.');
      }
    }, 5_000);

    ws.on('pong', () => {
      state.alive = true;
    });

    const cleanupClient = () => {
      if (state.authDeadlineTimer) {
        clearTimeout(state.authDeadlineTimer);
        state.authDeadlineTimer = null;
      }
      if (state.upstreamWs) {
        try {
          state.upstreamWs.close(1000, 'Client disconnected');
        } catch {
          // ignore
        }
        state.upstreamWs = null;
      }
      clients.delete(state);
    };

    ws.on('close', cleanupClient);
    ws.on('error', cleanupClient);

    ws.on('message', async (raw) => {
      state.alive = true;
      let msg: {
        type?: string;
        sessionId?: string;
        ticket?: string;
        command?: unknown;
        cols?: unknown;
        rows?: unknown;
        ts?: unknown;
      };
      try {
        msg = JSON.parse(String(raw)) as typeof msg;
      } catch {
        sendJson(ws, { type: 'error', code: 'BAD_JSON', message: 'Malformed terminal WebSocket payload.' });
        return;
      }

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : Date.now() });
        return;
      }

      // 1. Authentication handshake (mandatory first message before any terminal traffic)
      if (!state.authenticated) {
        if (msg.type !== 'auth') {
          closeWithError(
            ws,
            4401,
            'AUTH_REQUIRED',
            'Authenticate with a valid terminal WebSocket ticket before sending commands.',
          );
          return;
        }

        const sessionId = typeof msg.sessionId === 'string' ? msg.sessionId.trim() : '';
        const ticket = typeof msg.ticket === 'string' ? msg.ticket.trim() : '';
        if (!sessionId || !ticket) {
          closeWithError(ws, 4401, 'INVALID_AUTH', 'Missing sessionId or authentication ticket.');
          return;
        }

        const consumed = manager.consumeWsTicket(ticket, sessionId);
        if (!consumed) {
          closeWithError(
            ws,
            4401,
            'INVALID_TICKET',
            'Terminal WebSocket ticket is invalid, expired, or already used.',
          );
          return;
        }

        const policy = await manager.loadPolicy();
        if (!policy.enabled && consumed.role !== 'owner') {
          closeWithError(
            ws,
            4403,
            'TERMINAL_DISABLED',
            'Workspace terminal access is disabled by platform administration.',
          );
          return;
        }

        const access = manager.validateSessionAccess({
          sessionId,
          requesterId: consumed.userId,
          requesterRole: consumed.role,
          action: 'exec',
          policy,
        });
        if (!access.ok) {
          const code = access.status === 410 ? 4410 : access.status === 403 ? 4403 : 4404;
          closeWithError(ws, code, access.code, access.error);
          return;
        }

        const health = await manager.probeRunnerHealth();
        if (!health.ok) {
          closeWithError(ws, 4503, 'RUNNER_DISCONNECTED', health.message);
          return;
        }

        if (state.authDeadlineTimer) {
          clearTimeout(state.authDeadlineTimer);
          state.authDeadlineTimer = null;
        }

        state.authenticated = true;
        state.sessionId = sessionId;
        state.userId = consumed.userId;
        state.username = consumed.username;
        state.role = consumed.role;

        // Try connecting upstream interactive WebSocket to the isolated runner
        const runnerWsUrl = manager.buildRunnerWsUrl(access.session.remoteSessionId);
        if (runnerWsUrl) {
          const upstream = await connectUpstreamRunnerWs(
            runnerWsUrl,
            manager.getRunnerAuthToken(),
            5_000,
          );
          if (ws.readyState !== WebSocket.OPEN) {
            if (upstream) {
              try {
                upstream.close();
              } catch {
                // ignore
              }
            }
            return;
          }
          if (upstream) {
            state.upstreamWs = upstream;
            state.upstreamAlive = true;
            state.upstreamMode = 'ws';

            upstream.on('pong', () => {
              state.upstreamAlive = true;
            });

            upstream.on('message', (data) => {
              state.upstreamAlive = true;
              try {
                const frame = JSON.parse(String(data)) as {
                  type?: string;
                  data?: string;
                  stdout?: string;
                  stderr?: string;
                  exitCode?: number;
                  cwd?: string;
                  durationMs?: number;
                  message?: string;
                  code?: string;
                  reason?: string;
                };
                if (typeof frame.cwd === 'string' && frame.cwd.trim()) {
                  access.session.cwd = frame.cwd;
                }
                access.session.lastActivityAtMs = Date.now();
                if (frame.type === 'stdout' && typeof frame.data === 'string') {
                  sendJson(ws, {
                    type: 'stdout',
                    data: frame.data.slice(0, TERMINAL_LIMITS.maxOutputBytes),
                  });
                } else if (frame.type === 'stderr' && typeof frame.data === 'string') {
                  sendJson(ws, {
                    type: 'stderr',
                    data: frame.data.slice(0, TERMINAL_LIMITS.maxOutputBytes),
                  });
                } else if (frame.type === 'exit') {
                  sendJson(ws, {
                    type: 'exit',
                    exitCode: typeof frame.exitCode === 'number' ? frame.exitCode : 0,
                    cwd: access.session.cwd,
                    durationMs: typeof frame.durationMs === 'number' ? frame.durationMs : 0,
                  });
                } else if (frame.type === 'session_ended') {
                  access.session.status = 'terminated';
                  manager.activeSessions.delete(sessionId);
                  sendJson(ws, {
                    type: 'session_ended',
                    sessionId,
                    reason: frame.reason || 'Isolated runner session ended.',
                  });
                  ws.close(4410, 'Remote session ended');
                } else if (frame.type === 'error') {
                  sendJson(ws, {
                    type: 'error',
                    code: frame.code || 'RUNNER_ERROR',
                    message: frame.message || 'Runner reported an error.',
                  });
                }
              } catch {
                // Ignore malformed upstream frames
              }
            });

            upstream.on('close', (code) => {
              state.upstreamWs = null;
              if (ws.readyState === WebSocket.OPEN) {
                if (code === 4410 || code === 4404) {
                  access.session.status = 'terminated';
                  manager.activeSessions.delete(sessionId);
                  sendJson(ws, {
                    type: 'session_ended',
                    sessionId,
                    reason: 'Isolated execution runner terminated the session.',
                  });
                  ws.close(4410, 'Remote session ended');
                } else {
                  // Allow browser safe reconnect logic to verify session & re-establish
                  ws.close(1011, 'Upstream runner stream disconnected');
                }
              }
            });

            upstream.on('error', () => {
              state.upstreamWs = null;
            });
          }
        }

        sendJson(ws, {
          type: 'connected',
          sessionId: access.session.sessionId,
          cwd: access.session.cwd,
          prompt: access.session.prompt,
          transport: state.upstreamMode,
        });
        return;
      }

      // 2. Authenticated interactive commands
      if (!state.sessionId || state.userId === null || !state.role) {
        closeWithError(ws, 4401, 'UNAUTHENTICATED', 'Session authentication context missing.');
        return;
      }

      if (msg.type === 'exec') {
        const policy = await manager.loadPolicy();
        if (!policy.enabled && state.role !== 'owner') {
          closeWithError(ws, 4403, 'TERMINAL_DISABLED', TERMINAL_DISABLED_MESSAGE);
          return;
        }
        const access = manager.validateSessionAccess({
          sessionId: state.sessionId,
          requesterId: state.userId,
          requesterRole: state.role,
          action: 'exec',
          policy,
        });
        if (!access.ok) {
          const code =
            access.status === 410
              ? 4410
              : access.status === 403 || access.status === 503
                ? 4403
                : 4404;
          closeWithError(ws, code, access.code, access.error);
          return;
        }

        const validated = validateTerminalCommandInput(msg.command);
        if (!validated.ok || !validated.command) {
          sendJson(ws, {
            type: 'error',
            code: 'INVALID_COMMAND',
            message: validated.error || 'Invalid command input.',
          });
          return;
        }

        // Fast path: stream directly over upstream runner WebSocket if open
        if (state.upstreamWs && state.upstreamWs.readyState === WebSocket.OPEN) {
          const rateCheck = manager.checkUserCommandRateLimit(
            state.userId,
            policy.commandsPerMinutePerUser,
          );
          if (!rateCheck.allowed) {
            sendJson(ws, {
              type: 'error',
              code: 'RATE_LIMITED',
              message: `Command rate limit exceeded (${policy.commandsPerMinutePerUser}/min). Retry in ${rateCheck.retryAfterSec}s.`,
            });
            return;
          }

          const { category, timeoutMs } = classifyCommandTimeoutCategory(validated.command, policy);
          access.session.lastActivityAtMs = Date.now();
          access.session.commandCount += 1;
          manager.observabilityMetrics.commandExecutions += 1;

          void manager.recordAudit({
            actorId: state.userId,
            actorEmail: access.session.ownerEmail,
            action: 'terminal.command_executed',
            resourceId: state.sessionId,
            newState: {
              category,
              timeoutMs,
              commandLength: validated.command.length,
              transport: 'ws',
            },
            ipAddress: state.ipAddress,
          });

          state.upstreamWs.send(
            JSON.stringify({
              type: 'exec',
              command: validated.command,
              category,
              timeoutMs,
              maxOutputBytes: TERMINAL_LIMITS.maxOutputBytes,
              allowPackageInstall: policy.allowPackageInstall,
            }),
          );
          return;
        }

        // Fallback: execute via authenticated remote runner HTTP `/exec` and stream frames over browser WS
        const execResult = await manager.executeCommandInSession({
          sessionId: state.sessionId,
          userId: state.userId,
          userEmail: access.session.ownerEmail,
          userRole: state.role,
          rawCommand: validated.command,
          ipAddress: state.ipAddress,
        });

        if (!execResult.ok) {
          if (execResult.status === 410 || execResult.status === 404) {
            closeWithError(ws, execResult.status === 410 ? 4410 : 4404, execResult.code, execResult.error);
          } else {
            sendJson(ws, {
              type: 'error',
              code: execResult.code,
              message: execResult.error,
            });
          }
          return;
        }

        if (execResult.stdout) {
          sendJson(ws, { type: 'stdout', data: execResult.stdout });
        }
        if (execResult.stderr) {
          sendJson(ws, { type: 'stderr', data: execResult.stderr });
        }
        sendJson(ws, {
          type: 'exit',
          exitCode: execResult.exitCode,
          cwd: execResult.cwd,
          durationMs: execResult.durationMs,
        });
        return;
      }

      if (msg.type === 'interrupt') {
        const policy = await manager.loadPolicy();
        if (!policy.enabled && state.role !== 'owner') {
          closeWithError(ws, 4403, 'TERMINAL_DISABLED', TERMINAL_DISABLED_MESSAGE);
          return;
        }
        if (state.upstreamWs && state.upstreamWs.readyState === WebSocket.OPEN) {
          state.upstreamWs.send(JSON.stringify({ type: 'interrupt' }));
          return;
        }
        const intRes = await manager.interruptSession({
          sessionId: state.sessionId,
          userId: state.userId,
          userRole: state.role,
        });
        if (!intRes.ok) {
          if (intRes.status === 503 && intRes.code === 'TERMINAL_DISABLED') {
            closeWithError(ws, 4403, intRes.code, intRes.error);
          } else {
            sendJson(ws, { type: 'error', code: intRes.code, message: intRes.error });
          }
        }
        return;
      }

      if (msg.type === 'resize') {
        const policy = await manager.loadPolicy();
        if (!policy.enabled && state.role !== 'owner') {
          closeWithError(ws, 4403, 'TERMINAL_DISABLED', TERMINAL_DISABLED_MESSAGE);
          return;
        }
        const cols = typeof msg.cols === 'number' && Number.isFinite(msg.cols) ? Math.max(20, Math.min(300, Math.round(msg.cols))) : 100;
        const rows = typeof msg.rows === 'number' && Number.isFinite(msg.rows) ? Math.max(8, Math.min(120, Math.round(msg.rows))) : 30;
        if (state.upstreamWs && state.upstreamWs.readyState === WebSocket.OPEN) {
          state.upstreamWs.send(JSON.stringify({ type: 'resize', cols, rows }));
        }
      }
    });
  });

  const handleUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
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
  };

  const close = async () => {
    clearInterval(heartbeatTimer);
    unsubscribeEnded();
    for (const c of clients) {
      if (c.authDeadlineTimer) clearTimeout(c.authDeadlineTimer);
      if (c.upstreamWs) {
        try {
          c.upstreamWs.terminate();
        } catch {
          // ignore
        }
      }
      try {
        c.ws.terminate();
      } catch {
        // ignore
      }
    }
    clients.clear();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
  };

  return { wss, handleUpgrade, close };
}
