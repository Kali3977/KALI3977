import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  Network,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  TerminalAdminPolicy,
  TerminalNetworkPolicy,
  TerminalWorkspacePersistence,
} from '../lib/domain/terminal-session';

interface TerminalAdminOverview {
  policy: TerminalAdminPolicy;
  runner: {
    connected: boolean;
    configured: boolean;
    runnerSource: string | null;
    executionMode: 'isolated_remote_runner' | 'runner_not_connected';
    missingEnvVars: string[];
    requiredEnvVars: string[];
    health: {
      ok: boolean;
      latencyMs: number | null;
      statusCode?: number;
    };
  };
  activeSessions: Array<{
    sessionId: string;
    ownerUserId: number;
    ownerUsername: string;
    createdAt: string;
    lastActivityAt: string;
    expiresAt: string;
    commandCount: number;
    status: string;
  }>;
  observability: {
    totalSessionsCreated: number;
    sessionCreationFailures: number;
    commandExecutions: number;
    commandFailures: number;
    sessionsCleanedUp: number;
    activeSessionsCount: number;
    lastRunnerHealthCheckAt: string | null;
    lastRunnerHealthOk: boolean;
    lastRunnerHealthLatencyMs: number | null;
  };
  recentAuditEvents: Array<{
    id: number;
    actorEmail: string | null;
    action: string;
    resourceId: string | null;
    createdAt: string;
  }>;
}

export const TerminalAdminPanel: React.FC = () => {
  const { apiFetch } = useAuth();
  const [data, setData] = useState<TerminalAdminOverview | null>(null);
  const [draft, setDraft] = useState<TerminalAdminPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const res = await apiFetch<TerminalAdminOverview>('/api/terminal/admin/overview');
      setData(res);
      setDraft(res.policy);
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load terminal administration telemetry.',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSavePolicy = async () => {
    if (!draft) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; policy: TerminalAdminPolicy }>(
        '/api/terminal/admin/policy',
        {
          method: 'PUT',
          body: JSON.stringify(draft),
        },
      );
      setDraft(res.policy);
      setMsg({
        type: 'ok',
        text: 'Terminal sandbox policy saved and enforced across all backend endpoints.',
      });
      await loadOverview();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save terminal sandbox policy.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTerminateSession = async (sessionId: string) => {
    try {
      await apiFetch(`/api/terminal/admin/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      setMsg({ type: 'ok', text: `Terminated session ${sessionId}.` });
      await loadOverview();
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to terminate terminal session.',
      });
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center text-xs text-slate-500">
        <RefreshCw className="mx-auto h-5 w-5 animate-spin text-sky-600 mb-2" />
        Loading Terminal &amp; Sandbox Control Centre...
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="terminal-admin-panel">
      {/* Header & Runner Health */}
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Workspace Terminal &amp; Isolated Runner Administration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Super Admin-only controls for Kali Linux sandbox limits, category timeouts, network isolation, and live session governance.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-elevated px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Health
          </button>
        </div>

        {/* Runner Status Banner */}
        {data && (
          <div
            className={`rounded-xl border p-3.5 text-xs ${
              data.runner.connected
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                : 'border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                {data.runner.connected ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                )}
                <span>
                  External Isolated Runner:{' '}
                  {data.runner.connected
                    ? `Connected (${data.runner.health.ok ? `Healthy · ${data.runner.health.latencyMs}ms` : 'Health probe failed'})`
                    : 'Not Connected (Execution Disabled for Cloud Run Safety)'}
                </span>
              </div>
              <span className="font-mono text-[11px]">
                Active Sessions: {data.observability.activeSessionsCount}
              </span>
            </div>
            {!data.runner.connected && (
              <p className="mt-1.5 text-[11px] opacity-90">
                Set backend environment variables{' '}
                <code className="font-mono font-bold">TERMINAL_RUNNER_URL</code> and{' '}
                <code className="font-mono font-bold">TERMINAL_RUNNER_AUTH_TOKEN</code> on Cloud Run to connect your isolated Kali Linux runner service. Tokens are never exposed to browsers.
              </p>
            )}
          </div>
        )}

        {/* Observability Counters */}
        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
            {[
              { label: 'Active Sessions', value: data.observability.activeSessionsCount },
              { label: 'Sessions Created', value: data.observability.totalSessionsCreated },
              { label: 'Creation Failures', value: data.observability.sessionCreationFailures },
              { label: 'Commands Executed', value: data.observability.commandExecutions },
              { label: 'Exec Failures', value: data.observability.commandFailures },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50/70 dark:bg-kali-elevated/50 px-3 py-2"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {m.label}
                </p>
                <p className="font-mono text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {m.value}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Policy Configuration Form */}
      {draft && (
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-kali-border pb-3">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Cpu className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              Sandbox Quotas, Tiered Timeouts &amp; Security Policy
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                className="rounded border-slate-300 text-sky-600"
              />
              Terminal Access Enabled
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Session & Rate Limits */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-kali-border p-3 bg-slate-50/60 dark:bg-kali-elevated/40">
              <p className="font-bold uppercase tracking-wider text-[10px] text-slate-500">
                Session &amp; Rate Limits
              </p>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Max Independent Sessions / Player (1–4)
                </span>
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={draft.maxConcurrentSessionsPerUser}
                  onChange={(e) =>
                    setDraft({ ...draft, maxConcurrentSessionsPerUser: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Max Shared Tabs / Session (1–8)
                </span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={draft.maxTabsPerSession}
                  onChange={(e) => setDraft({ ...draft, maxTabsPerSession: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Idle Timeout (minutes, 5–60)
                </span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={draft.idleTimeoutMinutes}
                  onChange={(e) => setDraft({ ...draft, idleTimeoutMinutes: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Command Rate Limit (cmds/min, 5–60)
                </span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={draft.commandsPerMinutePerUser}
                  onChange={(e) =>
                    setDraft({ ...draft, commandsPerMinutePerUser: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
            </div>

            {/* Category Execution Timeouts */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-kali-border p-3 bg-slate-50/60 dark:bg-kali-elevated/40">
              <p className="font-bold uppercase tracking-wider text-[10px] text-slate-500">
                Configurable Execution Timeouts (sec)
              </p>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Basic Linux Commands (5–30s)
                </span>
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={draft.timeoutsByCategory.basicLinuxSec}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      timeoutsByCategory: {
                        ...draft.timeoutsByCategory,
                        basicLinuxSec: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Programming &amp; Compilation (15–120s)
                </span>
                <input
                  type="number"
                  min={15}
                  max={120}
                  value={draft.timeoutsByCategory.programmingCompileSec}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      timeoutsByCategory: {
                        ...draft.timeoutsByCategory,
                        programmingCompileSec: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Authorized Scanning &amp; Analysis (30–180s)
                </span>
                <input
                  type="number"
                  min={30}
                  max={180}
                  value={draft.timeoutsByCategory.authorizedScanSec}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      timeoutsByCategory: {
                        ...draft.timeoutsByCategory,
                        authorizedScanSec: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Long-Running Hard Ceiling (60–300s)
                </span>
                <input
                  type="number"
                  min={60}
                  max={300}
                  value={draft.timeoutsByCategory.longRunningMaxSec}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      timeoutsByCategory: {
                        ...draft.timeoutsByCategory,
                        longRunningMaxSec: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono"
                />
              </label>
            </div>

            {/* Resource, Network & Package Isolation */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-kali-border p-3 bg-slate-50/60 dark:bg-kali-elevated/40">
              <p className="font-bold uppercase tracking-wider text-[10px] text-slate-500 flex items-center gap-1">
                <HardDrive className="h-3 w-3" /> Resource &amp; Network Isolation
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">RAM (MB)</span>
                  <input
                    type="number"
                    min={256}
                    max={2048}
                    step={128}
                    value={draft.resources.ramMb}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        resources: { ...draft.resources, ramMb: Number(e.target.value) },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2 py-1.5 font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Storage (MB)</span>
                  <input
                    type="number"
                    min={128}
                    max={2048}
                    step={128}
                    value={draft.resources.storageMb}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        resources: { ...draft.resources, storageMb: Number(e.target.value) },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2 py-1.5 font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <Network className="h-3 w-3" /> Network Egress Policy
                </span>
                <select
                  value={draft.networkPolicy}
                  onChange={(e) =>
                    setDraft({ ...draft, networkPolicy: e.target.value as TerminalNetworkPolicy })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2 py-1.5"
                >
                  <option value="isolated_lab_targets_only">Isolated Lab Targets Only</option>
                  <option value="restricted_ctf_and_labs">Restricted CTF &amp; Lab Networks</option>
                  <option value="allowlisted_training">Allowlisted External Training Targets</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Workspace Persistence
                </span>
                <select
                  value={draft.workspacePersistence}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      workspacePersistence: e.target.value as TerminalWorkspacePersistence,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2 py-1.5"
                >
                  <option value="ephemeral">Ephemeral Per-Session Storage</option>
                  <option value="persistent_quota">Persistent Quota-Limited Workspace</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pt-1 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.allowPackageInstall}
                  onChange={(e) => setDraft({ ...draft, allowPackageInstall: e.target.checked })}
                  className="rounded border-slate-300 text-sky-600"
                />
                Allow Sandbox-Only Package Installs
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-[11px] text-slate-500">
              Approved Kali tools: <span className="font-mono">{draft.approvedTools.join(', ')}</span>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSavePolicy()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving Policy...' : 'Save Sandbox Policy'}
            </button>
          </div>

          {msg && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                msg.type === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200'
                  : 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-200'
              }`}
            >
              {msg.text}
            </div>
          )}
        </div>
      )}

      {/* Active Sessions & Recent Audit Log */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-600" />
              Active Isolated Sessions ({data.activeSessions.length})
            </h3>
            {data.activeSessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No active remote terminal sessions right now.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-kali-border text-xs">
                {data.activeSessions.map((s) => (
                  <div key={s.sessionId} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-slate-900 dark:text-white truncate">
                        @{s.ownerUsername} · {s.sessionId}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {s.commandCount} cmds · Expires {new Date(s.expiresAt).toLocaleTimeString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleTerminateSession(s.sessionId)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 shrink-0"
                    >
                      <Trash2 className="h-3 w-3" /> Kill
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Recent Terminal Security Audit Events
            </h3>
            {data.recentAuditEvents.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No terminal security audit events recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-kali-border text-xs max-h-60 overflow-y-auto">
                {data.recentAuditEvents.map((ev) => (
                  <div key={ev.id} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {ev.action}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {ev.actorEmail || 'system'} · {ev.resourceId || 'terminal'}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
