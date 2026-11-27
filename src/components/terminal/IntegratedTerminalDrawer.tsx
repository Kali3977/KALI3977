import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Columns2,
  Copy,
  Download,
  Maximize2,
  Minimize2,
  Minus,
  PanelRight,
  PictureInPicture2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Terminal,
  Trash2,
  Type,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export interface TerminalRunnerHealthPayload {
  ok: boolean;
  reachable: boolean;
  authenticated: boolean;
  reason: 'ok' | 'missing_config' | 'invalid_url' | 'auth_failed' | 'unreachable' | 'timeout' | 'unhealthy';
  message: string;
  latencyMs: number | null;
  statusCode: number | null;
  checkedAt: string;
}

export interface TerminalStatusPayload {
  terminalEnabled?: boolean;
  interfaceAvailable?: boolean;
  connected: boolean;
  runnerConfigured: boolean;
  runnerUrlValid: boolean | null;
  runnerSource: string | null;
  executionMode: 'isolated_remote_runner' | 'runner_not_connected';
  runnerHealth?: TerminalRunnerHealthPayload;
  wsPath?: string;
  missingEnvVars: string[];
  requiredEnvVars: string[];
  limits: {
    maxConcurrentSessionsPerUser: number;
    maxTabsPerSession?: number;
    idleTimeoutMs: number;
    maxSessionDurationMs: number;
    maxCommandLength: number;
    commandTimeoutMs: number;
    commandsPerMinutePerUser: number;
    timeoutsByCategory?: {
      basicLinuxSec: number;
      programmingCompileSec: number;
      authorizedScanSec: number;
      longRunningMaxSec: number;
    };
    resources?: {
      cpuCores: number;
      ramMb: number;
      storageMb: number;
      maxProcesses: number;
    };
  };
  policySummary?: {
    allowPackageInstall: boolean;
    workspacePersistence: string;
    networkPolicy: string;
    approvedToolsCount: number;
  };
  securityControls: string[];
  authenticated: boolean;
  activeSessionsCount: number;
  activeSessions?: Array<{
    sessionId: string;
    prompt?: string;
    cwd?: string;
    createdAt: string;
    lastActivityAt: string;
    expiresAt: string;
    commandCount: number;
  }>;
}

interface TerminalLine {
  id: string;
  kind: 'system' | 'input' | 'stdout' | 'stderr' | 'warning';
  text: string;
  timestamp: string;
}

type SessionConnectionState = 'connecting' | 'active' | 'reconnecting' | 'disconnected';

interface ActiveSessionMeta {
  sessionId: string;
  label: string;
  prompt: string;
  cwd: string;
  createdAt: string;
  expiresAt: string;
  wsState: SessionConnectionState;
  transport?: 'ws' | 'http-fallback';
}

interface TerminalTabState {
  id: string;
  title: string;
  sessionId: string | null;
  lines: TerminalLine[];
  history: string[];
  historyIdx: number;
  input: string;
}

interface IntegratedTerminalDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
  activeSectionTitle: string;
}

const WIDTH_STORAGE_KEY = 'kali3977_terminal_width_px';
const FONT_STORAGE_KEY = 'kali3977_terminal_font_px';
const MIN_WIDTH = 360;
const MAX_WIDTH = 860;
const DEFAULT_WIDTH = 460;
const HEALTH_POLL_INTERVAL_MS = 30_000;
const WS_HEARTBEAT_INTERVAL_MS = 20_000;
const MAX_RECONNECT_ATTEMPTS = 3;
// Fatal close codes where client must NEVER silently reconnect
const FATAL_WS_CLOSE_CODES = new Set([1000, 4401, 4403, 4404, 4410]);

function nowTimeStr() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function createInitialTab(index = 1, sessionId: string | null = null): TerminalTabState {
  return {
    id: `tab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `bash-${index}`,
    sessionId,
    lines: [
      {
        id: `init-banner-${index}`,
        kind: 'system',
        text: 'Kali3977 Integrated Workspace Terminal — persistent side-window ready.',
        timestamp: nowTimeStr(),
      },
    ],
    history: [],
    historyIdx: -1,
    input: '',
  };
}

function buildTerminalWsUrl(wsPath = '/ws/terminal'): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const cleanPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  return `${protocol}//${window.location.host}${cleanPath}`;
}

function shortRunnerReasonLabel(health?: TerminalRunnerHealthPayload): string {
  if (!health) return 'Not checked';
  switch (health.reason) {
    case 'ok':
      return health.latencyMs !== null ? `Connected (${health.latencyMs}ms)` : 'Connected';
    case 'missing_config':
      return 'Missing Configuration';
    case 'invalid_url':
      return 'Invalid Runner URL';
    case 'auth_failed':
      return 'Authentication Failed';
    case 'timeout':
      return 'Health Check Timed Out';
    case 'unhealthy':
      return `Unhealthy (HTTP ${health.statusCode ?? 503})`;
    case 'unreachable':
    default:
      return 'Runner Unreachable';
  }
}

export const IntegratedTerminalDrawer: React.FC<IntegratedTerminalDrawerProps> = ({
  open,
  onClose,
  activeSectionTitle,
}) => {
  const { user, apiFetch, loginWithGoogle, authPending } = useAuth();
  const [status, setStatus] = useState<TerminalStatusPayload | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Up to 2 independent isolated environments per player; multiple tabs may share 1 environment
  const [sessions, setSessions] = useState<ActiveSessionMeta[]>([]);
  const [tabs, setTabs] = useState<TerminalTabState[]>(() => [createInitialTab(1, null)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => '');
  const [splitMode, setSplitMode] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [execBusy, setExecBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [fontSizePx, setFontSizePx] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem(FONT_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 10 && saved <= 18) return saved;
    } catch {
      // ignore
    }
    return 12;
  });

  // Window state: docked side-window, floating window, maximized, or minimized bottom bar
  const [windowMode, setWindowMode] = useState<'docked' | 'floating' | 'maximized' | 'minimized'>('docked');
  const [panelWidth, setPanelWidth] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem(WIDTH_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= MIN_WIDTH && saved <= MAX_WIDTH) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_WIDTH;
  });
  const [resizing, setResizing] = useState(false);

  const outputEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const tabCounterRef = useRef<number>(1);

  // Active WebSockets and timers keyed by sessionId
  const socketsRef = useRef<Map<string, WebSocket>>(new Map());
  const heartbeatTimersRef = useRef<Map<string, number>>(new Map());
  const reconnectTimersRef = useRef<Map<string, number>>(new Map());
  const intentionalCloseRef = useRef<Set<string>>(new Set());
  const activeTabIdRef = useRef<string>('');
  const wsPathRef = useRef<string>('/ws/terminal');

  // Ensure activeTabId always points to an existing tab
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const secondaryTab =
    splitMode && tabs.length > 1
      ? tabs.find((t) => t.id !== activeTab.id) || null
      : null;
  const activeSession = activeTab.sessionId
    ? sessions.find((s) => s.sessionId === activeTab.sessionId) || null
    : sessions[0] || null;

  useEffect(() => {
    activeTabIdRef.current = activeTab.id;
  }, [activeTab.id]);

  useEffect(() => {
    if (!activeTabId && tabs[0]) {
      setActiveTabId(tabs[0].id);
    }
  }, [activeTabId, tabs]);

  const updateTab = useCallback(
    (tabId: string, updater: (prev: TerminalTabState) => TerminalTabState) => {
      setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
    },
    [],
  );

  const appendLineToTab = useCallback(
    (tabId: string, kind: TerminalLine['kind'], text: string) => {
      updateTab(tabId, (tab) => ({
        ...tab,
        lines: [
          ...tab.lines.slice(-260),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            kind,
            text,
            timestamp: nowTimeStr(),
          },
        ],
      }));
    },
    [updateTab],
  );

  const appendLineToSessionTabs = useCallback(
    (sessionId: string, kind: TerminalLine['kind'], text: string) => {
      setTabs((prev) => {
        const hasMatch = prev.some((t) => t.sessionId === sessionId);
        return prev.map((tab) => {
          if (hasMatch ? tab.sessionId !== sessionId : tab.id !== activeTabIdRef.current) {
            return tab;
          }
          return {
            ...tab,
            lines: [
              ...tab.lines.slice(-260),
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                kind,
                text,
                timestamp: nowTimeStr(),
              },
            ],
          };
        });
      });
    },
    [],
  );

  const closeSessionSocket = useCallback((sessionId: string, markIntentional = true) => {
    if (markIntentional) {
      intentionalCloseRef.current.add(sessionId);
    }
    const hb = heartbeatTimersRef.current.get(sessionId);
    if (hb !== undefined) {
      window.clearInterval(hb);
      heartbeatTimersRef.current.delete(sessionId);
    }
    const rt = reconnectTimersRef.current.get(sessionId);
    if (rt !== undefined) {
      window.clearTimeout(rt);
      reconnectTimersRef.current.delete(sessionId);
    }
    const sock = socketsRef.current.get(sessionId);
    if (sock) {
      try {
        sock.close(1000, 'Client closed session');
      } catch {
        // ignore
      }
      socketsRef.current.delete(sessionId);
    }
  }, []);

  const removeSessionLocally = useCallback(
    (sessionId: string) => {
      closeSessionSocket(sessionId, true);
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
      setTabs((prev) =>
        prev.map((t) => (t.sessionId === sessionId ? { ...t, sessionId: null } : t)),
      );
    },
    [closeSessionSocket],
  );

  const connectSessionSocket = useCallback(
    async (sessionId: string, initialTicket?: string, attempt = 0): Promise<boolean> => {
      closeSessionSocket(sessionId, false);
      intentionalCloseRef.current.delete(sessionId);

      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === sessionId
            ? { ...s, wsState: attempt > 0 ? 'reconnecting' : 'connecting' }
            : s,
        ),
      );

      let ticket = initialTicket;
      let wsPath = wsPathRef.current || '/ws/terminal';

      if (!ticket) {
        try {
          const res = await apiFetch<{
            wsTicket: string;
            wsPath?: string;
            cwd?: string;
            prompt?: string;
          }>(`/api/terminal/sessions/${encodeURIComponent(sessionId)}/ws-ticket`, {
            method: 'POST',
          });
          ticket = res.wsTicket;
          if (res.wsPath) wsPath = res.wsPath;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Session is no longer valid.';
          // Session was expired, terminated, or unauthorized — stop reconnecting immediately
          appendLineToSessionTabs(
            sessionId,
            'warning',
            `Cannot connect to session ${sessionId}: ${msg}`,
          );
          removeSessionLocally(sessionId);
          return false;
        }
      }

      return new Promise<boolean>((resolve) => {
        let handshakeCompleted = false;
        let resolved = false;
        const finish = (ok: boolean) => {
          if (!resolved) {
            resolved = true;
            resolve(ok);
          }
        };

        let ws: WebSocket;
        try {
          ws = new WebSocket(buildTerminalWsUrl(wsPath));
        } catch {
          setSessions((prev) =>
            prev.map((s) => (s.sessionId === sessionId ? { ...s, wsState: 'disconnected' } : s)),
          );
          appendLineToSessionTabs(
            sessionId,
            'stderr',
            'Unable to open WebSocket connection to /ws/terminal.',
          );
          finish(false);
          return;
        }

        socketsRef.current.set(sessionId, ws);

        ws.addEventListener('open', () => {
          try {
            ws.send(JSON.stringify({ type: 'auth', sessionId, ticket }));
          } catch {
            ws.close();
          }
        });

        ws.addEventListener('message', (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type?: string;
              sessionId?: string;
              cwd?: string;
              prompt?: string;
              transport?: 'ws' | 'http-fallback';
              data?: string;
              exitCode?: number;
              code?: string;
              message?: string;
              reason?: string;
            };

            if (msg.type === 'connected') {
              handshakeCompleted = true;
              setSessions((prev) =>
                prev.map((s) =>
                  s.sessionId === sessionId
                    ? {
                        ...s,
                        wsState: 'active',
                        cwd: msg.cwd || s.cwd,
                        prompt: msg.prompt || s.prompt,
                        transport: msg.transport,
                      }
                    : s,
                ),
              );
              // Start application heartbeat
              const hb = window.setInterval(() => {
                if (ws.readyState === WebSocket.OPEN) {
                  try {
                    ws.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
                  } catch {
                    // ignore
                  }
                }
              }, WS_HEARTBEAT_INTERVAL_MS);
              heartbeatTimersRef.current.set(sessionId, hb);
              if (attempt > 0) {
                appendLineToSessionTabs(
                  sessionId,
                  'system',
                  `Reconnected to isolated Kali Linux session ${sessionId}.`,
                );
              }
              finish(true);
              return;
            }

            if (msg.type === 'stdout' && typeof msg.data === 'string') {
              appendLineToSessionTabs(sessionId, 'stdout', msg.data);
              return;
            }

            if (msg.type === 'stderr' && typeof msg.data === 'string') {
              appendLineToSessionTabs(sessionId, 'stderr', msg.data);
              return;
            }

            if (msg.type === 'exit') {
              setExecBusy(false);
              if (typeof msg.cwd === 'string' && msg.cwd.trim()) {
                setSessions((prev) =>
                  prev.map((s) => (s.sessionId === sessionId ? { ...s, cwd: msg.cwd! } : s)),
                );
              }
              if (typeof msg.exitCode === 'number' && msg.exitCode !== 0) {
                appendLineToSessionTabs(
                  sessionId,
                  'warning',
                  `Process exited with code ${msg.exitCode}`,
                );
              }
              return;
            }

            if (msg.type === 'session_ended') {
              setExecBusy(false);
              appendLineToSessionTabs(
                sessionId,
                'warning',
                msg.reason || 'Isolated Kali Linux session ended.',
              );
              removeSessionLocally(sessionId);
              finish(false);
              return;
            }

            if (msg.type === 'error') {
              setExecBusy(false);
              appendLineToSessionTabs(
                sessionId,
                'stderr',
                msg.message || 'Isolated terminal runner reported an error.',
              );
            }
          } catch {
            // Ignore malformed JSON frames
          }
        });

        ws.addEventListener('close', (ev) => {
          const hb = heartbeatTimersRef.current.get(sessionId);
          if (hb !== undefined) {
            window.clearInterval(hb);
            heartbeatTimersRef.current.delete(sessionId);
          }
          if (socketsRef.current.get(sessionId) === ws) {
            socketsRef.current.delete(sessionId);
          }
          setExecBusy(false);

          if (!handshakeCompleted) {
            finish(false);
          }

          if (intentionalCloseRef.current.has(sessionId)) {
            intentionalCloseRef.current.delete(sessionId);
            return;
          }

          // Fatal close codes: invalid, expired, unauthorized, or terminated session -> NEVER reconnect silently
          if (FATAL_WS_CLOSE_CODES.has(ev.code)) {
            appendLineToSessionTabs(
              sessionId,
              'warning',
              ev.reason || `Terminal session closed (${ev.code}). Start a new session when ready.`,
            );
            removeSessionLocally(sessionId);
            return;
          }

          // Transient network/proxy drop -> bounded safe reconnection via fresh server-validated ticket
          if (attempt < MAX_RECONNECT_ATTEMPTS) {
            const delayMs = 1500 * Math.pow(2, attempt);
            setSessions((prev) =>
              prev.map((s) =>
                s.sessionId === sessionId ? { ...s, wsState: 'reconnecting' } : s,
              ),
            );
            appendLineToSessionTabs(
              sessionId,
              'warning',
              `Shell connection interrupted. Reconnecting (${attempt + 1}/${MAX_RECONNECT_ATTEMPTS})...`,
            );
            const timerId = window.setTimeout(() => {
              reconnectTimersRef.current.delete(sessionId);
              void connectSessionSocket(sessionId, undefined, attempt + 1);
            }, delayMs);
            reconnectTimersRef.current.set(sessionId, timerId);
          } else {
            setSessions((prev) =>
              prev.map((s) =>
                s.sessionId === sessionId ? { ...s, wsState: 'disconnected' } : s,
              ),
            );
            appendLineToSessionTabs(
              sessionId,
              'stderr',
              'Unable to re-establish WebSocket connection to isolated session. Click Refresh or Start Isolated Session.',
            );
          }
        });

        ws.addEventListener('error', () => {
          // Close handler manages state transitions & bounded reconnection
        });
      });
    },
    [apiFetch, appendLineToSessionTabs, closeSessionSocket, removeSessionLocally],
  );

  const fetchStatus = useCallback(
    async (opts: { forceRefresh?: boolean; silent?: boolean } = {}) => {
      if (!opts.silent) {
        setStatusLoading(true);
      }
      setStatusError(null);
      try {
        const endpoint = opts.forceRefresh
          ? '/api/terminal/status?refresh=1'
          : '/api/terminal/status';
        const data = await apiFetch<TerminalStatusPayload>(endpoint);
        setStatus(data);
        if (data.wsPath) {
          wsPathRef.current = data.wsPath;
        }

        // Sync local session metadata with authoritative server activeSessions list
        const serverSessions = data.activeSessions ?? [];
        const serverIds = new Set(serverSessions.map((s) => s.sessionId));
        setSessions((prev) => {
          // Drop sessions that no longer exist on the server
          const kept = prev.filter((s) => {
            if (!serverIds.has(s.sessionId)) {
              closeSessionSocket(s.sessionId, true);
              return false;
            }
            return true;
          });
          // Hydrate any server-active sessions not yet tracked locally (e.g. after reload)
          const existingIds = new Set(kept.map((s) => s.sessionId));
          const hydrated: ActiveSessionMeta[] = [...kept];
          for (const srv of serverSessions) {
            if (!existingIds.has(srv.sessionId)) {
              hydrated.push({
                sessionId: srv.sessionId,
                label: `Env #${hydrated.length + 1}`,
                prompt: srv.prompt || 'kali@sandbox:~$',
                cwd: srv.cwd || '~',
                createdAt: srv.createdAt,
                expiresAt: srv.expiresAt,
                wsState: 'disconnected',
              });
            }
          }
          return hydrated;
        });
      } catch (err) {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to probe isolated terminal status.',
        );
      } finally {
        if (!opts.silent) {
          setStatusLoading(false);
        }
      }
    },
    [apiFetch, closeSessionSocket],
  );

  // Initial fetch on open or auth user change + periodic 30s health refresh only while visible & open
  useEffect(() => {
    if (!open) return;
    void fetchStatus();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchStatus({ silent: true });
      }
    }, HEALTH_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [open, fetchStatus, user?.id]);

  // Clean up all sockets on unmount
  useEffect(() => {
    return () => {
      for (const sid of Array.from(socketsRef.current.keys())) {
        closeSessionSocket(sid, true);
      }
    };
  }, [closeSessionSocket]);

  // Auto-scroll active terminal pane
  useEffect(() => {
    outputEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeTab.lines.length, activeTab.id]);

  // Persist font size
  useEffect(() => {
    try {
      window.localStorage.setItem(FONT_STORAGE_KEY, String(fontSizePx));
    } catch {
      // ignore
    }
  }, [fontSizePx]);

  // Drag resize handler for desktop docked panel
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      const next = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, window.innerWidth - e.clientX));
      setPanelWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      try {
        window.localStorage.setItem(WIDTH_STORAGE_KEY, String(panelWidth));
      } catch {
        // ignore
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizing, panelWidth]);

  // Cleanup active sessions & sockets if user logs out
  useEffect(() => {
    if (!user && sessions.length > 0) {
      for (const s of sessions) {
        closeSessionSocket(s.sessionId, true);
      }
      setSessions([]);
      setTabs((prev) => prev.map((t) => ({ ...t, sessionId: null })));
    }
  }, [user, sessions, closeSessionSocket]);

  const maxSessions = status?.limits?.maxConcurrentSessionsPerUser ?? 2;
  const maxTabsPerSession = status?.limits?.maxTabsPerSession ?? 4;
  const interfaceAvailable = status ? status.terminalEnabled !== false && status.interfaceAvailable !== false : true;
  const runnerConnected = Boolean(status?.connected && (status?.runnerHealth ? status.runnerHealth.ok : true));
  const liveActiveSessions = sessions.filter((s) => s.wsState === 'active');

  const handleStartSession = async () => {
    if (!user) {
      appendLineToTab(
        activeTab.id,
        'warning',
        'Sign in with your Kali3977 account to launch an isolated Kali Linux session.',
      );
      return;
    }
    if (!interfaceAvailable) {
      appendLineToTab(
        activeTab.id,
        'warning',
        'Workspace terminal is currently disabled by platform administration.',
      );
      return;
    }
    if (sessions.length >= maxSessions) {
      appendLineToTab(
        activeTab.id,
        'warning',
        `Session limit reached (${sessions.length}/${maxSessions} independent environments). Use "+ Tab" to open another shell tab sharing an active session, or stop an existing session first.`,
      );
      return;
    }
    setSessionBusy(true);
    try {
      const res = await apiFetch<{
        session: {
          sessionId: string;
          createdAt: string;
          expiresAt: string;
          prompt: string;
          cwd?: string;
          banner: string;
        };
        wsPath?: string;
        wsTicket?: string;
      }>('/api/terminal/sessions', { method: 'POST' });

      if (res.wsPath) {
        wsPathRef.current = res.wsPath;
      }

      const nextSession: ActiveSessionMeta = {
        sessionId: res.session.sessionId,
        label: `Env #${sessions.length + 1}`,
        prompt: res.session.prompt,
        cwd: res.session.cwd || '~',
        createdAt: res.session.createdAt,
        expiresAt: res.session.expiresAt,
        wsState: 'connecting',
      };
      setSessions((prev) => [...prev, nextSession]);
      updateTab(activeTab.id, (t) => ({ ...t, sessionId: nextSession.sessionId }));
      appendLineToTab(
        activeTab.id,
        'system',
        `Provisioned isolated session ${nextSession.sessionId}. Establishing interactive shell channel...`,
      );

      // Step 7 & 8: Only mark session Active after WebSocket handshake confirms connection
      const wsOk = await connectSessionSocket(nextSession.sessionId, res.wsTicket);
      if (wsOk) {
        appendLineToTab(activeTab.id, 'system', res.session.banner);
        setTimeout(() => inputRef.current?.focus(), 60);
      } else {
        appendLineToTab(
          activeTab.id,
          'stderr',
          'Session was provisioned on the runner, but the interactive WebSocket channel could not be established.',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start isolated terminal session.';
      appendLineToTab(activeTab.id, 'stderr', msg);
      void fetchStatus({ forceRefresh: true });
    } finally {
      setSessionBusy(false);
    }
  };

  const handleTerminateSession = async (targetSessionId: string) => {
    setSessionBusy(true);
    try {
      closeSessionSocket(targetSessionId, true);
      await apiFetch(`/api/terminal/sessions/${encodeURIComponent(targetSessionId)}`, {
        method: 'DELETE',
      });
      removeSessionLocally(targetSessionId);
      appendLineToTab(activeTab.id, 'system', `Isolated session ${targetSessionId} terminated cleanly.`);
      void fetchStatus({ silent: true });
    } catch (err) {
      appendLineToTab(
        activeTab.id,
        'stderr',
        err instanceof Error ? err.message : 'Failed to terminate session.',
      );
    } finally {
      setSessionBusy(false);
    }
  };

  const handleResetWorkspace = async () => {
    if (!activeSession || activeSession.wsState !== 'active') {
      appendLineToTab(
        activeTab.id,
        'warning',
        'No active isolated session to reset. Connect the isolated runner and start a session first.',
      );
      return;
    }
    setSessionBusy(true);
    try {
      await apiFetch(`/api/terminal/sessions/${encodeURIComponent(activeSession.sessionId)}/reset`, {
        method: 'POST',
      });
      appendLineToTab(activeTab.id, 'system', 'Personal isolated workspace reset to clean initial state.');
    } catch (err) {
      appendLineToTab(
        activeTab.id,
        'stderr',
        err instanceof Error ? err.message : 'Unable to reset isolated workspace.',
      );
    } finally {
      setSessionBusy(false);
    }
  };

  const handleInterruptCommand = async () => {
    if (!activeSession || activeSession.wsState !== 'active') {
      appendLineToTab(activeTab.id, 'warning', '^C (no active remote process)');
      return;
    }
    appendLineToTab(activeTab.id, 'warning', '^C — sending SIGINT to isolated session...');
    const sock = socketsRef.current.get(activeSession.sessionId);
    if (sock && sock.readyState === WebSocket.OPEN) {
      sock.send(JSON.stringify({ type: 'interrupt' }));
      return;
    }
    try {
      await apiFetch(`/api/terminal/sessions/${encodeURIComponent(activeSession.sessionId)}/interrupt`, {
        method: 'POST',
      });
    } catch (err) {
      appendLineToTab(
        activeTab.id,
        'stderr',
        err instanceof Error ? err.message : 'Unable to send interrupt signal.',
      );
    }
  };

  const handleAddTab = () => {
    const maxTotalTabs = Math.max(maxTabsPerSession, maxSessions * maxTabsPerSession);
    if (tabs.length >= maxTotalTabs) {
      appendLineToTab(
        activeTab.id,
        'warning',
        `Maximum of ${maxTotalTabs} open tabs reached. Close an unused tab first.`,
      );
      return;
    }
    tabCounterRef.current += 1;
    const sharedSessionId = activeSession ? activeSession.sessionId : null;
    const nextTab = createInitialTab(tabCounterRef.current, sharedSessionId);
    if (sharedSessionId) {
      nextTab.lines.push({
        id: `shared-${Date.now()}`,
        kind: 'system',
        text: `Attached to existing isolated session ${sharedSessionId} (shared environment — does not consume an extra session slot).`,
        timestamp: nowTimeStr(),
      });
    }
    setTabs((prev) => [...prev, nextTab]);
    setActiveTabId(nextTab.id);
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleCloseTab = (tabId: string) => {
    if (tabs.length <= 1) return;
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);
    if (activeTab.id === tabId && remaining[0]) {
      setActiveTabId(remaining[0].id);
    }
    if (remaining.length < 2) {
      setSplitMode(false);
    }
  };

  const handleExecuteCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = activeTab.input.trim();
    if (!trimmed) return;

    updateTab(activeTab.id, (t) => ({
      ...t,
      history: [trimmed, ...t.history.filter((h) => h !== trimmed)].slice(0, 80),
      historyIdx: -1,
      input: '',
    }));

    // Built-in local UI convenience only for clearing the display buffer (never simulates shell commands)
    if (trimmed === 'clear') {
      updateTab(activeTab.id, (t) => ({ ...t, lines: [] }));
      return;
    }

    appendLineToTab(activeTab.id, 'input', `${activeSession?.prompt || 'sandbox:~$'} ${trimmed}`);

    if (!user) {
      appendLineToTab(
        activeTab.id,
        'warning',
        'Authentication required: sign in before executing commands in an isolated runner.',
      );
      return;
    }

    if (!runnerConnected) {
      appendLineToTab(
        activeTab.id,
        'warning',
        `Execution blocked: ${status?.runnerHealth?.message || 'Isolated Execution Runner is disconnected. Commands are never executed on the main Cloud Run server or simulated.'}`,
      );
      return;
    }

    if (!activeSession) {
      appendLineToTab(
        activeTab.id,
        'warning',
        'No active isolated session. Click "Start Isolated Session" above to provision your Kali Linux environment first.',
      );
      return;
    }

    if (activeSession.wsState !== 'active') {
      appendLineToTab(
        activeTab.id,
        'warning',
        activeSession.wsState === 'reconnecting'
          ? 'Shell WebSocket is currently reconnecting. Wait a moment and retry.'
          : 'Interactive shell channel is not connected. Click "Reconnect" or start a new isolated session.',
      );
      return;
    }

    const sock = socketsRef.current.get(activeSession.sessionId);
    if (sock && sock.readyState === WebSocket.OPEN) {
      setExecBusy(true);
      try {
        sock.send(JSON.stringify({ type: 'exec', command: trimmed }));
      } catch {
        setExecBusy(false);
        appendLineToTab(
          activeTab.id,
          'stderr',
          'Failed to send command over terminal WebSocket.',
        );
      }
      return;
    }

    // Authenticated HTTP fallback if WS closed right as user hit Enter
    setExecBusy(true);
    try {
      const res = await apiFetch<{
        stdout: string;
        stderr: string;
        exitCode: number;
        cwd: string;
      }>(`/api/terminal/sessions/${encodeURIComponent(activeSession.sessionId)}/exec`, {
        method: 'POST',
        body: JSON.stringify({ command: trimmed }),
      });

      if (res.stdout) appendLineToTab(activeTab.id, 'stdout', res.stdout);
      if (res.stderr) appendLineToTab(activeTab.id, 'stderr', res.stderr);
      if (!res.stdout && !res.stderr && res.exitCode !== 0) {
        appendLineToTab(activeTab.id, 'stderr', `Process exited with code ${res.exitCode}`);
      }
      if (res.cwd) {
        setSessions((prev) =>
          prev.map((s) => (s.sessionId === activeSession.sessionId ? { ...s, cwd: res.cwd } : s)),
        );
      }
    } catch (err) {
      appendLineToTab(
        activeTab.id,
        'stderr',
        err instanceof Error ? err.message : 'Command execution failed.',
      );
    } finally {
      setExecBusy(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (activeTab.history.length === 0) return;
      const nextIdx = Math.min(activeTab.history.length - 1, activeTab.historyIdx + 1);
      updateTab(activeTab.id, (t) => ({
        ...t,
        historyIdx: nextIdx,
        input: t.history[nextIdx] || '',
      }));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (activeTab.historyIdx <= 0) {
        updateTab(activeTab.id, (t) => ({ ...t, historyIdx: -1, input: '' }));
      } else {
        const nextIdx = activeTab.historyIdx - 1;
        updateTab(activeTab.id, (t) => ({
          ...t,
          historyIdx: nextIdx,
          input: t.history[nextIdx] || '',
        }));
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      updateTab(activeTab.id, (t) => ({ ...t, lines: [] }));
    } else if (e.ctrlKey && e.key.toLowerCase() === 'c' && !window.getSelection()?.toString()) {
      e.preventDefault();
      void handleInterruptCommand();
    }
  };

  const handleCopyTranscript = async () => {
    const text = activeTab.lines.map((l) => l.text).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId('all');
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      appendLineToTab(activeTab.id, 'warning', 'Clipboard copy unavailable in this browser context.');
    }
  };

  const handlePasteInput = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        updateTab(activeTab.id, (t) => ({ ...t, input: `${t.input}${clip}` }));
        inputRef.current?.focus();
      }
    } catch {
      appendLineToTab(
        activeTab.id,
        'warning',
        'Clipboard paste requires browser permission; use Ctrl+V directly in the prompt.',
      );
    }
  };

  const handleDownloadOutput = () => {
    const text = [
      `# Kali3977 Workspace Terminal Transcript (${activeTab.title})`,
      `# Active Page: ${activeSectionTitle}`,
      `# Exported: ${new Date().toISOString()}`,
      '',
      ...activeTab.lines.map((l) => `[${l.timestamp}] ${l.text}`),
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kali3977-terminal-${activeTab.title}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!open) return null;

  const sessionStateLabel =
    activeSession?.wsState === 'active'
      ? `Active (${liveActiveSessions.length}/${maxSessions})`
      : activeSession?.wsState === 'connecting'
        ? 'Connecting...'
        : activeSession?.wsState === 'reconnecting'
          ? 'Reconnecting...'
          : liveActiveSessions.length > 0
            ? `Active (${liveActiveSessions.length}/${maxSessions})`
            : `Inactive (0/${maxSessions})`;

  const headerStateLabel =
    activeSession?.wsState === 'active'
      ? 'Active'
      : activeSession?.wsState === 'connecting'
        ? 'Connecting'
        : activeSession?.wsState === 'reconnecting'
          ? 'Reconnecting'
          : runnerConnected
            ? 'Runner Ready'
            : 'Offline';

  // Minimized bottom bar mode
  if (windowMode === 'minimized') {
    return (
      <div
        data-testid="integrated-terminal-minimized"
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950/95 px-3.5 py-2 text-xs text-slate-100 shadow-2xl backdrop-blur"
      >
        <Terminal className="h-4 w-4 text-sky-400" />
        <span className="font-mono font-semibold">Workspace Terminal</span>
        <span
          className={`inline-block h-2 w-2 rounded-full ${
            liveActiveSessions.length > 0
              ? 'bg-emerald-400'
              : runnerConnected
                ? 'bg-sky-400'
                : 'bg-amber-400'
          }`}
        />
        <button
          type="button"
          onClick={() => setWindowMode('docked')}
          aria-label="Restore terminal side-window"
          className="rounded-md bg-slate-800 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-slate-700"
        >
          Restore
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close terminal"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const isMaximized = windowMode === 'maximized';
  const isFloating = windowMode === 'floating';

  const containerClass = isMaximized
    ? 'fixed inset-2 sm:inset-4 z-50 flex flex-col rounded-xl border border-slate-700/90 bg-[#070b14] text-slate-100 shadow-2xl overflow-hidden'
    : isFloating
      ? 'fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[560px] h-[70dvh] max-h-[660px] flex flex-col rounded-xl border border-slate-700/90 bg-[#070b14] text-slate-100 shadow-2xl overflow-hidden'
      : 'fixed inset-0 z-50 md:static md:inset-auto md:z-20 md:h-[calc(100dvh-4rem)] md:sticky md:top-16 flex flex-col border-l border-slate-200 dark:border-slate-800 bg-[#070b14] text-slate-100 shadow-2xl md:shadow-none shrink-0 overflow-hidden';

  const inlineStyle =
    !isMaximized && !isFloating
      ? ({ '--kali-terminal-w': `${panelWidth}px` } as React.CSSProperties)
      : undefined;

  return (
    <aside
      aria-label="Integrated Workspace Terminal"
      data-testid="integrated-terminal-drawer"
      data-window-mode={windowMode}
      style={inlineStyle}
      className={`${containerClass} ${
        !isMaximized && !isFloating ? 'md:w-[var(--kali-terminal-w)]' : ''
      }`}
    >
      {/* Desktop horizontal drag-resize handle (docked mode only) */}
      {!isMaximized && !isFloating && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize integrated terminal width"
          data-testid="terminal-resize-handle"
          onMouseDown={(e) => {
            e.preventDefault();
            setResizing(true);
          }}
          className={`hidden md:block absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-30 transition-colors ${
            resizing ? 'bg-sky-400' : 'hover:bg-sky-500/60'
          }`}
        />
      )}

      {/* Window Title Bar & Controls */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#0b1120] px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="h-4 w-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-100 truncate">
                Workspace Terminal
              </span>
              <span
                data-testid="terminal-connection-badge"
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                  activeSession?.wsState === 'active'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : runnerConnected
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    activeSession?.wsState === 'active'
                      ? 'bg-emerald-400'
                      : runnerConnected
                        ? 'bg-sky-400'
                        : 'bg-amber-400'
                  }`}
                />
                {headerStateLabel}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 truncate">
              Active page: {activeSectionTitle} · Shortcut: Ctrl + `
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => void fetchStatus({ forceRefresh: true })}
            disabled={statusLoading}
            title="Probe live execution runner health"
            aria-label="Refresh isolated runner status"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setWindowMode(isFloating ? 'docked' : 'floating')}
            title={isFloating ? 'Dock side-window' : 'Undock floating window'}
            aria-label={isFloating ? 'Dock terminal side-window' : 'Undock floating terminal window'}
            className="hidden md:inline-flex rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            {isFloating ? (
              <PanelRight className="h-3.5 w-3.5" />
            ) : (
              <PictureInPicture2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setWindowMode('minimized')}
            title="Minimize terminal"
            aria-label="Minimize terminal"
            data-testid="terminal-minimize-btn"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setWindowMode(isMaximized ? 'docked' : 'maximized')}
            title={isMaximized ? 'Restore side-window' : 'Maximize terminal'}
            aria-label={isMaximized ? 'Restore terminal' : 'Maximize terminal'}
            data-testid="terminal-maximize-btn"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            {isMaximized ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close terminal (Ctrl+`)"
            aria-label="Close integrated terminal"
            data-testid="terminal-close-btn"
            className="rounded p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Explicit 3-State Live Status Strip: Terminal Interface / Execution Runner / Isolated Session */}
      <div
        data-testid="terminal-three-state-bar"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#090e1a] px-3 py-1.5 font-mono text-[10px] shrink-0"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-slate-400" data-testid="terminal-status-interface">
            Terminal Interface:{' '}
            <strong className={interfaceAvailable ? 'text-emerald-400' : 'text-rose-400'}>
              {interfaceAvailable ? 'Available' : 'Unavailable'}
            </strong>
          </span>
          <span className="text-slate-400 inline-flex items-center gap-1" data-testid="terminal-status-runner">
            {runnerConnected ? (
              <Wifi className="h-3 w-3 text-sky-400 shrink-0" />
            ) : (
              <WifiOff className="h-3 w-3 text-amber-400 shrink-0" />
            )}
            Execution Runner:{' '}
            <strong className={runnerConnected ? 'text-sky-400' : 'text-amber-400'}>
              {runnerConnected
                ? status?.runnerHealth?.latencyMs !== null &&
                  status?.runnerHealth?.latencyMs !== undefined
                  ? `Connected (${status.runnerHealth.latencyMs}ms)`
                  : 'Connected'
                : 'Disconnected'}
            </strong>
          </span>
          <span className="text-slate-400" data-testid="terminal-status-session">
            Isolated Session:{' '}
            <strong
              className={
                activeSession?.wsState === 'active'
                  ? 'text-emerald-400'
                  : activeSession?.wsState === 'connecting' ||
                      activeSession?.wsState === 'reconnecting'
                    ? 'text-sky-300'
                    : 'text-slate-300'
              }
            >
              {sessionStateLabel}
            </strong>
          </span>
        </div>
        <span className="text-slate-500">Tabs share session</span>
      </div>

      {/* Multi-Tab Bar + Split Toggle + Font Size */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0b1120]/90 px-2 py-1 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          {tabs.map((tab) => {
            const isCurrent = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] shrink-0 ${
                  isCurrent
                    ? 'border-sky-500/50 bg-slate-900 text-sky-200 font-semibold'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  className="truncate max-w-[92px]"
                >
                  {tab.title}
                </button>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close tab ${tab.title}`}
                    onClick={() => handleCloseTab(tab.id)}
                    className="rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleAddTab}
            data-testid="terminal-add-tab-btn"
            title="Open another shell tab sharing the active session"
            aria-label="New terminal tab"
            className="inline-flex items-center gap-0.5 rounded-md border border-slate-800 bg-slate-900/70 px-1.5 py-1 text-[10px] font-semibold text-slate-300 hover:border-sky-500/40 hover:text-white shrink-0"
          >
            <Plus className="h-3 w-3" /> Tab
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {tabs.length > 1 && (
            <button
              type="button"
              onClick={() => setSplitMode((v) => !v)}
              title="Toggle split terminal panes"
              aria-label="Toggle split terminal panes"
              className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-semibold ${
                splitMode
                  ? 'bg-sky-600/30 text-sky-200 border border-sky-500/40'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              Split
            </button>
          )}
          <div className="inline-flex items-center rounded border border-slate-800 bg-slate-950/70 px-1 py-0.5 text-[10px] text-slate-300">
            <Type className="h-2.5 w-2.5 text-slate-400 mr-1" />
            <button
              type="button"
              aria-label="Decrease terminal font size"
              onClick={() => setFontSizePx((n) => Math.max(10, n - 1))}
              className="px-1 hover:text-white"
            >
              -
            </button>
            <span className="font-mono px-0.5 tabular-nums">{fontSizePx}</span>
            <button
              type="button"
              aria-label="Increase terminal font size"
              onClick={() => setFontSizePx((n) => Math.min(18, n + 1))}
              className="px-1 hover:text-white"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/50 px-3 py-1.5 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {activeSession ? (
            <>
              {activeSession.wsState === 'disconnected' && runnerConnected && (
                <button
                  type="button"
                  disabled={sessionBusy}
                  onClick={() => void connectSessionSocket(activeSession.sessionId)}
                  className="inline-flex items-center gap-1 rounded bg-sky-500/15 border border-sky-500/40 px-2 py-1 font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reconnect
                </button>
              )}
              <button
                type="button"
                disabled={sessionBusy}
                onClick={() => void handleTerminateSession(activeSession.sessionId)}
                className="inline-flex items-center gap-1 rounded bg-rose-500/15 border border-rose-500/40 px-2 py-1 font-semibold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
              >
                <Square className="h-2.5 w-2.5" />
                Stop Session
              </button>
              {sessions.length < maxSessions && (
                <button
                  type="button"
                  disabled={sessionBusy || !runnerConnected}
                  onClick={() => void handleStartSession()}
                  className="inline-flex items-center gap-1 rounded bg-sky-500/15 border border-sky-500/40 px-2 py-1 font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                  2nd Env
                </button>
              )}
              <button
                type="button"
                disabled={sessionBusy || activeSession.wsState !== 'active'}
                onClick={() => void handleResetWorkspace()}
                title="Reset personal workspace directory"
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="terminal-start-session-btn"
              disabled={sessionBusy || !runnerConnected || !interfaceAvailable}
              onClick={() => void handleStartSession()}
              className="inline-flex items-center gap-1 rounded bg-sky-500/15 border border-sky-500/40 px-2 py-1 font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play className="h-3 w-3" />
              {sessionBusy ? 'Starting...' : 'Start Isolated Session'}
            </button>
          )}
          {!user && (
            <button
              type="button"
              disabled={authPending}
              onClick={() => void loginWithGoogle()}
              className="rounded bg-slate-800 px-2 py-1 font-semibold text-slate-200 hover:bg-slate-700"
            >
              Sign In
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleCopyTranscript()}
            title="Copy terminal output"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-slate-300 hover:bg-slate-800"
          >
            {copiedId === 'all' ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePasteInput()}
            title="Paste into prompt"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-slate-300 hover:bg-slate-800"
          >
            <ClipboardPaste className="h-3 w-3" />
            <span>Paste</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadOutput}
            title="Download terminal transcript (.txt)"
            aria-label="Download terminal output"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-slate-300 hover:bg-slate-800"
          >
            <Download className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => updateTab(activeTab.id, (t) => ({ ...t, lines: [] }))}
            title="Clear terminal buffer (Ctrl+L)"
            data-testid="terminal-clear-btn"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-slate-300 hover:bg-slate-800"
          >
            <Trash2 className="h-3 w-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Honest Security & Live Runner Diagnostics Banner when isolated runner is disconnected */}
      {status && !runnerConnected && (
        <div
          data-testid="terminal-runner-notice"
          className="border-b border-amber-500/30 bg-amber-950/30 px-3 py-2.5 text-[11px] text-amber-100 space-y-1.5 shrink-0"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="font-semibold text-amber-200">
                Isolated Execution Runner Not Connected · {shortRunnerReasonLabel(status.runnerHealth)}
              </p>
              <p className="text-amber-200/85 leading-relaxed">
                {status.runnerHealth?.message ||
                  'For platform security, Kali3977 never executes player shell commands on the main Cloud Run server and never simulates fake output. Configure an external isolated Kali Linux execution runner to enable live command execution.'}
              </p>
              {status.missingEnvVars.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 font-mono text-[10px]">
                  <span className="text-amber-300/80">Missing:</span>
                  {status.missingEnvVars.map((envVar) => (
                    <span
                      key={envVar}
                      className="rounded bg-slate-900/90 border border-amber-500/30 px-1.5 py-0.5 text-amber-300"
                    >
                      {envVar}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {statusError && (
        <div className="border-b border-rose-500/30 bg-rose-950/40 px-3 py-2 text-[11px] text-rose-200 shrink-0">
          {statusError}
        </div>
      )}

      {/* Scrollable Terminal Output Buffer (Single or Split View) */}
      <div
        className={`flex-1 min-h-0 overflow-hidden bg-[#060911] ${
          secondaryTab
            ? 'grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-800'
            : 'flex flex-col'
        }`}
      >
        {/* Primary Active Pane */}
        <div
          role="log"
          aria-live="polite"
          onClick={() => inputRef.current?.focus()}
          style={{ fontSize: `${fontSizePx}px` }}
          className="flex-1 overflow-y-auto px-3 py-2.5 font-mono leading-relaxed space-y-1.5"
        >
          {activeTab.lines.map((line) => (
            <div
              key={line.id}
              className={`whitespace-pre-wrap break-words ${
                line.kind === 'input'
                  ? 'text-emerald-300 font-semibold'
                  : line.kind === 'stderr'
                    ? 'text-rose-400'
                    : line.kind === 'warning'
                      ? 'text-amber-300'
                      : line.kind === 'system'
                        ? 'text-sky-300/90'
                        : 'text-slate-200'
              }`}
            >
              {line.text}
            </div>
          ))}
          {status && (
            <div className="pt-2 border-t border-slate-800/70 text-[10px] text-slate-400 space-y-0.5">
              <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
                <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
                <span>Enforced Sandbox Controls</span>
              </div>
              <p>
                Max {status.limits.maxConcurrentSessionsPerUser} independent sessions/user (multiple tabs share 1 session) ·{' '}
                {Math.round(status.limits.idleTimeoutMs / 60_000)}m idle timeout ·{' '}
                {status.limits.commandsPerMinutePerUser} cmds/min ·{' '}
                {status.limits.timeoutsByCategory
                  ? `${status.limits.timeoutsByCategory.basicLinuxSec}s/${status.limits.timeoutsByCategory.programmingCompileSec}s/${status.limits.timeoutsByCategory.authorizedScanSec}s tiered exec caps`
                  : `${Math.round(status.limits.commandTimeoutMs / 1000)}s exec cap`}
              </p>
            </div>
          )}
          <div ref={outputEndRef} />
        </div>

        {/* Optional Split Secondary Pane */}
        {secondaryTab && (
          <div
            onClick={() => setActiveTabId(secondaryTab.id)}
            style={{ fontSize: `${fontSizePx}px` }}
            className="overflow-y-auto px-3 py-2.5 font-mono leading-relaxed space-y-1.5 bg-[#080d18] cursor-pointer"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400 border-b border-slate-800 pb-1 mb-1.5">
              Split Pane · {secondaryTab.title} (click to focus)
            </div>
            {secondaryTab.lines.map((line) => (
              <div
                key={line.id}
                className={`whitespace-pre-wrap break-words ${
                  line.kind === 'input'
                    ? 'text-emerald-300 font-semibold'
                    : line.kind === 'stderr'
                      ? 'text-rose-400'
                      : line.kind === 'warning'
                        ? 'text-amber-300'
                        : line.kind === 'system'
                          ? 'text-sky-300/90'
                          : 'text-slate-200'
                }`}
              >
                {line.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Prompt Input Bar */}
      <form
        onSubmit={(e) => void handleExecuteCommand(e)}
        className="flex items-center gap-2 border-t border-slate-800 bg-[#0b1120] px-3 py-2 shrink-0"
      >
        <span className="font-mono text-xs font-bold text-sky-400 shrink-0">
          {activeSession?.wsState === 'active' ? `${activeSession.cwd} $` : '$'}
        </span>
        <input
          ref={inputRef}
          type="text"
          value={activeTab.input}
          onChange={(e) => updateTab(activeTab.id, (t) => ({ ...t, input: e.target.value }))}
          onKeyDown={handleKeyDown}
          disabled={execBusy}
          placeholder={
            runnerConnected
              ? activeSession?.wsState === 'active'
                ? 'Enter command (↑/↓ history, Ctrl+C interrupt, Ctrl+L clear)...'
                : 'Start an isolated session above to execute real Kali Linux commands...'
              : 'Connect isolated runner to execute live commands (type "clear" to clear buffer)...'
          }
          aria-label="Integrated terminal command input"
          data-testid="terminal-command-input"
          className="flex-1 min-w-0 bg-transparent font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={execBusy || !activeTab.input.trim()}
          className="rounded-md bg-sky-500 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40 shrink-0"
        >
          {execBusy ? '...' : 'Run'}
        </button>
      </form>
    </aside>
  );
};
