import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Crown,
  Flame,
  RefreshCw,
  Search,
  Trophy,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SkeletonTableRows } from './ui/MotionPrimitives';

interface ScoreboardEntry {
  rank: number;
  userId: number;
  username: string;
  displayName: string;
  country: string;
  ctfPoints: number;
  xp: number;
  solvedCount: number;
  firstBloodCount: number;
  lastSolveAt: string | null;
  recentSolves: Array<{
    challengeId: number;
    challengeTitle: string;
    category: string;
    solvedAt: string;
    isFirstBlood: boolean;
  }>;
}

interface ScoreboardFeedItem {
  id: number;
  challengeId: number;
  challengeTitle: string;
  category: string;
  username: string;
  pointsAwarded: number;
  isFirstBlood: boolean;
  solvedAt: string;
}

interface ScoreboardPayload {
  totalChallenges: number;
  topThree: ScoreboardEntry[];
  entries: ScoreboardEntry[];
  recentFeed: ScoreboardFeedItem[];
  updatedAt: string;
}

export const LiveScoreboard: React.FC = () => {
  const { user, apiFetch, lastWsEvent } = useAuth();
  const [data, setData] = useState<ScoreboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [onlyFirstBlood, setOnlyFirstBlood] = useState(false);

  const prevRankMapRef = useRef<Map<number, number>>(new Map());
  const [rankDeltas, setRankDeltas] = useState<Record<number, number>>({});
  const inFlightRef = useRef(false);

  const loadScoreboard = React.useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ScoreboardPayload>('/api/ctf/scoreboard');
      const nextDeltas: Record<number, number> = {};
      if (prevRankMapRef.current.size > 0) {
        for (const entry of res.entries) {
          const prev = prevRankMapRef.current.get(entry.userId);
          if (typeof prev === 'number' && prev !== entry.rank) {
            nextDeltas[entry.userId] = prev - entry.rank; // positive = moved up
          }
        }
      }
      prevRankMapRef.current = new Map(res.entries.map((e) => [e.userId, e.rank]));
      if (Object.keys(nextDeltas).length > 0) {
        setRankDeltas(nextDeltas);
      }
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live scoreboard.');
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadScoreboard(false);
  }, [loadScoreboard]);

  // WebSocket-driven real-time refresh (debounced, zero polling)
  useEffect(() => {
    if (!lastWsEvent) return;
    if (lastWsEvent.type === 'leaderboard:updated' || lastWsEvent.type === 'cyberwar:leaderboard') {
      const timer = window.setTimeout(() => {
        void loadScoreboard(true);
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [lastWsEvent, loadScoreboard]);

  const filteredEntries = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.entries.filter((e) => {
      if (onlyFirstBlood && e.firstBloodCount === 0) return false;
      if (!q) return true;
      return (
        e.username.toLowerCase().includes(q) ||
        e.displayName.toLowerCase().includes(q) ||
        e.country.toLowerCase().includes(q)
      );
    });
  }, [data, search, onlyFirstBlood]);

  const topThree = data?.topThree || [];
  const podiumOrder = [topThree[1], topThree[0], topThree[2]].filter(Boolean) as ScoreboardEntry[];

  return (
    <div className="space-y-6">
      {/* Header & Search Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-kali-text flex items-center gap-2">
            <Trophy className="h-5 w-5 text-emerald-700 dark:text-kali-accent" />
            Live CTF Scoreboard
          </h2>
          <p className="text-xs text-slate-600 dark:text-kali-muted mt-0.5">
            Real-time verified rankings updated automatically via WebSocket on every flag capture.
            {data ? ` · ${data.entries.length} ranked operators · ${data.totalChallenges} active challenges` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadScoreboard(false)}
          className="kali-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-kali-text hover:bg-slate-50 dark:hover:bg-kali-elevated"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Sync Now
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      ) : loading && !data ? (
        <SkeletonTableRows rows={6} cols={5} />
      ) : (
        <>
          {/* Top 3 Podium */}
          {podiumOrder.length > 0 ? (
            <section aria-label="Top Three Podium" className="grid gap-4 md:grid-cols-3 items-end">
              {podiumOrder.map((entry) => {
                const isFirst = entry.rank === 1;
                const isSecond = entry.rank === 2;
                return (
                  <div
                    key={entry.userId}
                    className={`kali-card-interactive rounded-2xl border p-5 ${
                      isFirst
                        ? 'border-amber-500/50 bg-amber-500/8 dark:bg-kali-surface md:order-2'
                        : isSecond
                          ? 'border-slate-300 dark:border-kali-border-strong bg-white dark:bg-kali-surface md:order-1'
                          : 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface md:order-3'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-xs font-bold ${
                          isFirst
                            ? 'text-amber-700 dark:text-amber-300'
                            : isSecond
                              ? 'text-slate-700 dark:text-slate-200'
                              : 'text-emerald-800 dark:text-kali-accent'
                        }`}
                      >
                        <Crown className="h-4 w-4" />
                        Rank #{entry.rank}
                      </span>
                      {entry.firstBloodCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                          <Flame className="h-3.5 w-3.5" />
                          {entry.firstBloodCount} FB
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3">
                      <div className="font-display text-lg font-bold text-slate-900 dark:text-kali-text truncate">
                        {entry.username}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-kali-muted truncate">
                        {entry.displayName} · {entry.country}
                      </div>
                    </div>
                    <div className="mt-4 flex items-baseline justify-between border-t border-slate-200 dark:border-kali-border pt-3">
                      <span className="font-mono text-2xl font-bold tabular-nums text-emerald-800 dark:text-kali-accent">
                        {entry.ctfPoints.toLocaleString()}
                        <span className="ml-1 text-xs font-normal text-slate-500 dark:text-kali-muted">pts</span>
                      </span>
                      <span className="font-mono text-xs text-slate-600 dark:text-kali-muted tabular-nums">
                        {entry.solvedCount} solves
                      </span>
                    </div>
                  </div>
                );
              })}
            </section>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Ranked Participant Table */}
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by username, name, or region..."
                    aria-label="Filter scoreboard participants"
                    className="w-full rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface pl-9 pr-3.5 py-2 text-sm text-slate-900 dark:text-kali-text placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyFirstBlood((v) => !v)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    onlyFirstBlood
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                      : 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface text-slate-700 dark:text-kali-muted hover:bg-slate-50 dark:hover:bg-kali-elevated'
                  }`}
                >
                  First Blood Holders Only
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset text-xs text-slate-600 dark:text-kali-muted">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Rank</th>
                      <th className="px-4 py-3 font-semibold">Operator</th>
                      <th className="px-4 py-3 font-semibold text-right">Points</th>
                      <th className="px-4 py-3 font-semibold text-right">Solves</th>
                      <th className="px-4 py-3 font-semibold text-right">First Blood</th>
                      <th className="px-4 py-3 font-semibold hidden sm:table-cell">Recent Solves</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500 dark:text-kali-muted">
                          No participants match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map((entry) => {
                        const delta = rankDeltas[entry.userId] || 0;
                        const isMe = user?.id === entry.userId;
                        const rowAnim =
                          delta > 0 ? 'kali-rank-up' : delta < 0 ? 'kali-rank-down' : '';
                        return (
                          <tr
                            key={entry.userId}
                            className={`${rowAnim} ${
                              isMe
                                ? 'bg-emerald-500/8 dark:bg-kali-accent/10'
                                : 'hover:bg-slate-50 dark:hover:bg-kali-elevated/30'
                            }`}
                          >
                            <td className="px-4 py-3 font-mono font-bold tabular-nums whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <span>#{entry.rank}</span>
                                {delta > 0 ? (
                                  <span className="inline-flex items-center text-[11px] text-emerald-700 dark:text-kali-accent">
                                    <ArrowUp className="h-3 w-3" />
                                    {delta}
                                  </span>
                                ) : delta < 0 ? (
                                  <span className="inline-flex items-center text-[11px] text-rose-600 dark:text-rose-400">
                                    <ArrowDown className="h-3 w-3" />
                                    {Math.abs(delta)}
                                  </span>
                                ) : null}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900 dark:text-kali-text">
                                {entry.username}
                                {isMe ? (
                                  <span className="ml-2 font-mono text-[11px] font-medium text-emerald-700 dark:text-kali-accent">
                                    (You)
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-kali-muted">
                                {entry.country}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-emerald-800 dark:text-kali-accent tabular-nums">
                              {entry.ctfPoints.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-kali-text">
                              {entry.solvedCount}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {entry.firstBloodCount > 0 ? (
                                <span className="inline-flex items-center justify-end gap-1 font-semibold text-amber-700 dark:text-amber-300">
                                  <Flame className="h-3.5 w-3.5" />
                                  {entry.firstBloodCount}
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-kali-muted">0</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-kali-muted hidden sm:table-cell">
                              {entry.recentSolves.length > 0 ? (
                                <span className="truncate block max-w-[210px]">
                                  {entry.recentSolves.map((s) => s.challengeTitle).join(' · ')}
                                </span>
                              ) : (
                                <span>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live Capture Stream */}
            <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-kali-text flex items-center gap-2">
                  <Zap className="h-4 w-4 text-cyan-700 dark:text-kali-secondary" />
                  Recent Verified Captures
                </h3>
                <span className="font-mono text-[11px] text-slate-500 dark:text-kali-muted">Live Feed</span>
              </div>

              {!data || data.recentFeed.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-kali-muted">
                  No verified captures recorded yet. Solve any challenge in the CTF Arena to claim First Blood.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-kali-border">
                  {data.recentFeed.map((item) => (
                    <li key={item.id} className="py-3 first:pt-0 last:pb-0 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-kali-text truncate">
                          {item.username}
                        </span>
                        <span className="font-mono font-semibold text-emerald-800 dark:text-kali-accent tabular-nums shrink-0">
                          +{item.pointsAwarded} pts
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-slate-600 dark:text-kali-muted">
                        <span className="truncate">
                          {item.challengeTitle} · {item.category}
                        </span>
                        {item.isFirstBlood ? (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                            <Flame className="h-3 w-3" /> FB
                          </span>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
};
