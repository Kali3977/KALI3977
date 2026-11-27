import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  Clock,
  Eye,
  EyeOff,
  MonitorCheck,
  RefreshCw,
  Search,
  Shield,
  Terminal,
  UserCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  MAX_HEARTBEAT_INTERVAL_SECONDS,
  MAX_INACTIVITY_TIMEOUT_SECONDS,
  MIN_HEARTBEAT_INTERVAL_SECONDS,
  MIN_INACTIVITY_TIMEOUT_SECONDS,
  type OnlinePlayersConfig,
  type SectionActivitySummary,
} from '../lib/domain/presence';

export interface AdminPresenceAnalyticsPayload {
  config: OnlinePlayersConfig;
  canToggleVisibility: boolean;
  overview: {
    uniqueOnlinePlayers: number;
    studentsOnline: number;
    adminsOnline: number;
    activeSessions: number;
    totalUsers: number;
    offlineUsersCount: number;
  };
  sectionActivity: SectionActivitySummary;
  retention: {
    activeLast24Hours: number;
    dailyActiveUsers: number;
    weeklyActiveUsers: number;
    monthlyActiveUsers: number;
  };
  campusBreakdown: Array<{
    campusId: number | null;
    campusName: string;
    onlineUsers: number;
    totalUsers: number;
    activeLast24h: number;
  }>;
  teamBreakdown: Array<{
    teamId: number;
    teamName: string;
    campusName: string | null;
    onlineUsers: number;
    memberCount: number;
  }>;
  onlineUsers: Array<{
    userId: number;
    displayName: string;
    username: string;
    role: string;
    currentSection: string;
    sectionLabel: string;
    activeSessionCount: number;
    campusId: number | null;
    campusName: string | null;
    teamIds: number[];
    lastActivityAt: string;
  }>;
  offlineUsers: Array<{
    userId: number;
    displayName: string;
    username: string;
    role: string;
    campusName: string | null;
    lastActivityAt: string | null;
  }>;
  generatedAt: string;
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'No recent activity';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export const OnlinePlayersAdminPanel: React.FC = () => {
  const { apiFetch, lastWsEvent } = useAuth();
  const [data, setData] = useState<AdminPresenceAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [userListView, setUserListView] = useState<'online' | 'offline'>('online');

  const [inactivityDraft, setInactivityDraft] = useState<number>(90);
  const [heartbeatDraft, setHeartbeatDraft] = useState<number>(25);

  const lastAutoRefreshRef = useRef<number>(0);

  const loadAnalytics = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiFetch<AdminPresenceAnalyticsPayload>('/api/admin/presence');
        setData(res);
        setInactivityDraft(res.config.inactivityTimeoutSeconds);
        setHeartbeatDraft(res.config.heartbeatIntervalSeconds);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load live online player analytics.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [apiFetch],
  );

  useEffect(() => {
    void loadAnalytics(false);
  }, [loadAnalytics]);

  // Auto-refresh live panel when WebSocket notifies a presence change (throttled)
  useEffect(() => {
    if (!lastWsEvent || lastWsEvent.type !== 'presence:update') return;
    const now = Date.now();
    if (now - lastAutoRefreshRef.current < 1500) return;
    lastAutoRefreshRef.current = now;
    void loadAnalytics(true);
  }, [lastWsEvent, loadAnalytics]);

  const updateConfig = async (patch: Partial<OnlinePlayersConfig>, successMessage: string) => {
    setSavingConfig(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; config: OnlinePlayersConfig }>(
        '/api/admin/presence/config',
        {
          method: 'POST',
          body: JSON.stringify(patch),
        },
      );
      setData((prev) => (prev ? { ...prev, config: res.config } : prev));
      setInactivityDraft(res.config.inactivityTimeoutSeconds);
      setHeartbeatDraft(res.config.heartbeatIntervalSeconds);
      setStatusMsg(successMessage);
      await loadAnalytics(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save online players configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTogglePublicVisibility = () => {
    if (!data?.canToggleVisibility) return;
    const nextValue = !data.config.showOnlineCounter;
    void updateConfig(
      { showOnlineCounter: nextValue },
      nextValue
        ? 'Public Online Players Counter turned ON for all visitors and students.'
        : 'Public Online Players Counter turned OFF. Counter is now hidden from visitors and students while admin live monitoring stays active.',
    );
  };

  const handleSaveTiming = (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.canToggleVisibility) return;
    void updateConfig(
      {
        inactivityTimeoutSeconds: inactivityDraft,
        heartbeatIntervalSeconds: heartbeatDraft,
      },
      'Heartbeat and inactivity timeout configuration saved.',
    );
  };

  const normalizedSearch = search.trim().toLowerCase();

  const filteredOnlineUsers = useMemo(() => {
    const list = data?.onlineUsers || [];
    if (!normalizedSearch) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(normalizedSearch) ||
        u.username.toLowerCase().includes(normalizedSearch) ||
        u.role.toLowerCase().includes(normalizedSearch) ||
        u.sectionLabel.toLowerCase().includes(normalizedSearch) ||
        (u.campusName || '').toLowerCase().includes(normalizedSearch),
    );
  }, [data?.onlineUsers, normalizedSearch]);

  const filteredOfflineUsers = useMemo(() => {
    const list = data?.offlineUsers || [];
    if (!normalizedSearch) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(normalizedSearch) ||
        u.username.toLowerCase().includes(normalizedSearch) ||
        u.role.toLowerCase().includes(normalizedSearch) ||
        (u.campusName || '').toLowerCase().includes(normalizedSearch),
    );
  }, [data?.offlineUsers, normalizedSearch]);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-xs text-slate-600 dark:text-kali-muted">
        Loading live online player monitoring and retention analytics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Visibility Control Banner */}
      <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Live Online Players &amp; Activity Monitoring
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-kali-muted">
              Real-time session-verified player count, multi-tab deduplication, active sections, and platform retention metrics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {data && (
              <button
                type="button"
                role="switch"
                aria-checked={data.config.showOnlineCounter}
                disabled={!data.canToggleVisibility || savingConfig}
                onClick={handleTogglePublicVisibility}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors min-h-[40px] disabled:opacity-60 ${
                  data.config.showOnlineCounter
                    ? 'border-emerald-600/35 bg-emerald-50 text-emerald-950 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200'
                    : 'border-amber-600/35 bg-amber-50 text-amber-950 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200'
                }`}
              >
                {data.config.showOnlineCounter ? (
                  <>
                    <Eye className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Show Online Players Counter: ON</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>Show Online Players Counter: OFF (Admins Only)</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAnalytics(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated min-h-[40px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {data && !data.canToggleVisibility && (
          <div className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3.5 py-2 text-xs text-slate-600 dark:text-kali-muted">
            Live monitoring is enabled for your administrative role. Only the Platform Owner can change public counter visibility or heartbeat timing.
          </div>
        )}

        {data && data.canToggleVisibility && (
          <form
            onSubmit={handleSaveTiming}
            className="grid gap-3 sm:grid-cols-3 items-end pt-2 border-t border-slate-200 dark:border-kali-border"
          >
            <div>
              <label
                htmlFor="presence-inactivity-timeout"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
              >
                Inactivity Timeout ({MIN_INACTIVITY_TIMEOUT_SECONDS}–{MAX_INACTIVITY_TIMEOUT_SECONDS}s)
              </label>
              <input
                id="presence-inactivity-timeout"
                type="number"
                min={MIN_INACTIVITY_TIMEOUT_SECONDS}
                max={MAX_INACTIVITY_TIMEOUT_SECONDS}
                value={inactivityDraft}
                onChange={(e) => setInactivityDraft(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="presence-heartbeat-interval"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
              >
                Heartbeat Interval ({MIN_HEARTBEAT_INTERVAL_SECONDS}–{MAX_HEARTBEAT_INTERVAL_SECONDS}s)
              </label>
              <input
                id="presence-heartbeat-interval"
                type="number"
                min={MIN_HEARTBEAT_INTERVAL_SECONDS}
                max={MAX_HEARTBEAT_INTERVAL_SECONDS}
                value={heartbeatDraft}
                onChange={(e) => setHeartbeatDraft(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={savingConfig}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 min-h-[38px]"
            >
              {savingConfig ? 'Saving...' : 'Save Timing Config'}
            </button>
          </form>
        )}
      </section>

      {data && (
        <>
          {/* Live Overview */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Unique Players Online',
                value: data.overview.uniqueOnlinePlayers,
                sub: 'Deduplicated across tabs & devices',
                icon: Users,
              },
              {
                label: 'Students Online Now',
                value: data.overview.studentsOnline,
                sub: 'Players & team captains',
                icon: UserCheck,
              },
              {
                label: 'Admins Online Now',
                value: data.overview.adminsOnline,
                sub: 'Owner, event admins & moderators',
                icon: Shield,
              },
              {
                label: 'Active Browser Sessions',
                value: data.overview.activeSessions,
                sub: `Across ${data.overview.uniqueOnlinePlayers} unique accounts`,
                icon: MonitorCheck,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600 dark:text-kali-muted">
                      {card.label}
                    </span>
                    <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {card.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-kali-muted">{card.sub}</p>
                </div>
              );
            })}
          </section>

          {/* Section Activity + Retention */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Live Section Activity
                </h3>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                {[
                  { key: 'academy', label: 'Academy', count: data.sectionActivity.academy },
                  { key: 'labs', label: 'Cyber Labs', count: data.sectionActivity.labs },
                  { key: 'learn-kali', label: 'Learn KALI', count: data.sectionActivity['learn-kali'] },
                  { key: 'terminal', label: 'Interactive Terminal', count: data.sectionActivity.terminal },
                  { key: 'ctf', label: 'CTF Arena', count: data.sectionActivity.ctf },
                  { key: 'competitions', label: 'Competitions & Games', count: data.sectionActivity.competitions },
                  { key: 'other', label: 'Other Sections', count: data.sectionActivity.other },
                ].map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2"
                  >
                    <span className="font-medium text-slate-700 dark:text-slate-200">{row.label}</span>
                    <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  User Activity &amp; Retention Windows
                </h3>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                {[
                  { label: 'Currently Online', value: data.overview.uniqueOnlinePlayers },
                  { label: 'Offline Users', value: data.overview.offlineUsersCount },
                  { label: 'Active in Last 24 Hours', value: data.retention.activeLast24Hours },
                  { label: 'Daily Active Users (DAU)', value: data.retention.dailyActiveUsers },
                  { label: 'Weekly Active Users (WAU)', value: data.retention.weeklyActiveUsers },
                  { label: 'Monthly Active Users (MAU)', value: data.retention.monthlyActiveUsers },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2"
                  >
                    <span className="font-medium text-slate-700 dark:text-slate-200">{metric.label}</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {metric.value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Campus & Team Breakdowns */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Campus Activity Breakdown
                </h3>
              </div>
              {data.campusBreakdown.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-kali-muted">No campus user records available yet.</p>
              ) : (
                <div className="max-h-60 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-kali-border text-slate-600 dark:text-kali-muted">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Campus</th>
                        <th className="py-2 pr-3 font-medium text-right">Online</th>
                        <th className="py-2 pr-3 font-medium text-right">24h</th>
                        <th className="py-2 font-medium text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                      {data.campusBreakdown.map((c) => (
                        <tr key={c.campusName}>
                          <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                            {c.campusName}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {c.onlineUsers}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {c.activeLast24h}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-600 dark:text-kali-muted">
                            {c.totalUsers}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Team Activity Breakdown
                </h3>
              </div>
              {data.teamBreakdown.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-kali-muted">No active team rosters recorded yet.</p>
              ) : (
                <div className="max-h-60 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-kali-border text-slate-600 dark:text-kali-muted">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Team</th>
                        <th className="py-2 pr-3 font-medium">Campus</th>
                        <th className="py-2 pr-3 font-medium text-right">Online</th>
                        <th className="py-2 font-medium text-right">Members</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                      {data.teamBreakdown.map((t) => (
                        <tr key={t.teamId}>
                          <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                            {t.teamName}
                          </td>
                          <td className="py-2 pr-3 text-slate-600 dark:text-kali-muted">
                            {t.campusName || 'Independent'}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {t.onlineUsers}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-600 dark:text-kali-muted">
                            {t.memberCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Online & Offline User Directory */}
          <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUserListView('online')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    userListView === 'online'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>Currently Online ({data.onlineUsers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUserListView('offline')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    userListView === 'offline'
                      ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Offline Users ({data.overview.offlineUsersCount})</span>
                </button>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by user, role, campus, section..."
                  aria-label="Filter online or offline users"
                  className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {userListView === 'online' ? (
              filteredOnlineUsers.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-kali-muted">
                  {data.onlineUsers.length === 0
                    ? 'No authenticated users are currently online.'
                    : 'No online users match your filter.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-kali-border text-slate-600 dark:text-kali-muted">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Player</th>
                        <th className="py-2 pr-4 font-medium">Role</th>
                        <th className="py-2 pr-4 font-medium">Active Section</th>
                        <th className="py-2 pr-4 font-medium">Sessions</th>
                        <th className="py-2 pr-4 font-medium">Campus</th>
                        <th className="py-2 font-medium text-right">Last Heartbeat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                      {filteredOnlineUsers.map((u) => (
                        <tr key={u.userId} className="h-11">
                          <td className="py-2 pr-4">
                            <p className="font-medium text-slate-900 dark:text-slate-100">{u.displayName}</p>
                            <p className="font-mono text-[11px] text-slate-600 dark:text-kali-muted">
                              @{u.username}
                            </p>
                          </td>
                          <td className="py-2 pr-4 font-mono text-emerald-700 dark:text-emerald-400">
                            {u.role}
                          </td>
                          <td className="py-2 pr-4 font-medium text-slate-800 dark:text-slate-200">
                            {u.sectionLabel}
                          </td>
                          <td className="py-2 pr-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {u.activeSessionCount}
                          </td>
                          <td className="py-2 pr-4 text-slate-600 dark:text-kali-muted">
                            {u.campusName || 'Independent'}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums text-slate-600 dark:text-kali-muted">
                            {formatRelativeTime(u.lastActivityAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredOfflineUsers.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-kali-muted">
                No offline users match your filter.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-kali-border text-slate-600 dark:text-kali-muted">
                    <tr>
                      <th className="py-2 pr-4 font-medium">User</th>
                      <th className="py-2 pr-4 font-medium">Role</th>
                      <th className="py-2 pr-4 font-medium">Campus</th>
                      <th className="py-2 font-medium text-right">Last Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                    {filteredOfflineUsers.map((u) => (
                      <tr key={u.userId} className="h-10">
                        <td className="py-2 pr-4">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{u.displayName}</p>
                          <p className="font-mono text-[11px] text-slate-600 dark:text-kali-muted">
                            @{u.username}
                          </p>
                        </td>
                        <td className="py-2 pr-4 font-mono text-slate-700 dark:text-slate-300">{u.role}</td>
                        <td className="py-2 pr-4 text-slate-600 dark:text-kali-muted">
                          {u.campusName || 'Independent'}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-slate-600 dark:text-kali-muted">
                          {formatRelativeTime(u.lastActivityAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
