import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  EyeOff,
  Lock,
  Medal,
  Minus,
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureControls } from '../../context/FeatureControlContext';

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  playerId: string;
  username: string;
  score: number | null;
  solvedCount: number;
  advancedSolvedCount: number;
  tieBreakChallengeScore: number;
  earliestTimestampAtScore: string | null;
  isSelf?: boolean;
  scoreHidden?: boolean;
}

interface LeaderboardResponse {
  competitionId: number;
  freezeLeaderboard: boolean;
  scoresFrozenAt: string | null;
  totalParticipants: number;
  page: number;
  limit: number;
  totalPages: number;
  topThree: LeaderboardEntry[];
  entries: LeaderboardEntry[];
  myRow: LeaderboardEntry | null;
  privacyNotice: string;
}

export const CyberWarLeaderboard: React.FC<{ competitionId: number }> = ({ competitionId }) => {
  const { apiFetch, lastWsEvent } = useAuth();
  const { isFeatureEnabled } = useFeatureControls();
  const liveUpdatesEnabled = isFeatureEnabled('liveLeaderboardUpdates', competitionId);
  const rankAnimationsEnabled = isFeatureEnabled('rankAnimations', competitionId);

  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [highlightSelf, setHighlightSelf] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [rankDeltas, setRankDeltas] = useState<Record<number, number>>({});

  const prevRankMapRef = useRef<Map<number, number>>(new Map());

  const loadLeaderboard = async (targetPage = page, targetQuery = search) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(targetPage),
        limit: '25',
      });
      if (targetQuery.trim()) qs.set('q', targetQuery.trim());
      const res = await apiFetch<LeaderboardResponse>(
        `/api/cyber-war/events/${competitionId}/leaderboard?${qs.toString()}`,
      );

      // Compute rank movement deltas vs previous snapshot
      const prevMap = prevRankMapRef.current;
      const nextDeltas: Record<number, number> = {};
      if (prevMap.size > 0) {
        for (const row of res.entries) {
          const oldRank = prevMap.get(row.userId);
          if (oldRank !== undefined && oldRank !== row.rank) {
            nextDeltas[row.userId] = oldRank - row.rank; // positive = moved UP
          }
        }
      }
      const nextMap = new Map<number, number>();
      for (const row of res.entries) {
        nextMap.set(row.userId, row.rank);
      }
      prevRankMapRef.current = nextMap;
      if (Object.keys(nextDeltas).length > 0) {
        setRankDeltas(nextDeltas);
      }

      setData(res);
      setLastUpdatedAt(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CYBER WAR standings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    prevRankMapRef.current = new Map();
    setRankDeltas({});
    void loadLeaderboard(page, search);
  }, [competitionId, page]);

  useEffect(() => {
    if (!liveUpdatesEnabled) return;
    if (
      lastWsEvent &&
      (lastWsEvent.type === 'cyberwar:leaderboard' || lastWsEvent.type === 'cyberwar:control_state') &&
      Number(lastWsEvent.competitionId) === competitionId
    ) {
      void loadLeaderboard(page, search);
    }
  }, [lastWsEvent, liveUpdatesEnabled]);

  const handleJumpToSelf = () => {
    if (!data?.myRow) return;
    const targetPage = Math.max(1, Math.ceil(data.myRow.rank / 25));
    setPage(targetPage);
    setSearch('');
    setHighlightSelf(true);
    void loadLeaderboard(targetPage, '');
    setTimeout(() => setHighlightSelf(false), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Privacy, Live Status & Freeze Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-kali-accent shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-slate-900 dark:text-kali-text">
              Official Solo Standings · Server-Enforced Privacy &amp; 6-Tier Tie-Breaker
            </p>
            <p className="text-slate-600 dark:text-kali-muted">
              {data?.privacyNotice ||
                'Top 10 scores are public (username + Player ID only). Ranks beyond Top 10 keep scores private.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {lastUpdatedAt && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:text-kali-muted">
              <Clock className="h-3 w-3" />
              {liveUpdatesEnabled ? 'Live sync' : 'Manual refresh'} · {new Date(lastUpdatedAt).toLocaleTimeString()}
            </span>
          )}
          {data?.freezeLeaderboard && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Lock className="h-3.5 w-3.5" />
              Leaderboard Frozen
              {data.scoresFrozenAt ? ` (${new Date(data.scoresFrozenAt).toLocaleTimeString()})` : ''}
            </div>
          )}
        </div>
      </div>

      {/* Top 3 Podium */}
      {data && data.topThree.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {data.topThree.map((entry, idx) => {
            const accent =
              idx === 0
                ? 'border-emerald-500/50 bg-emerald-500/5'
                : idx === 1
                  ? 'border-cyan-500/40 bg-cyan-500/5'
                  : 'border-amber-500/40 bg-amber-500/5';
            return (
              <div
                key={entry.userId}
                className={`kali-card-interactive rounded-xl border ${accent} bg-white dark:bg-kali-surface p-5 flex items-center justify-between gap-4`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-kali-muted">
                    {idx === 0 ? (
                      <Trophy className="h-4 w-4 text-emerald-500 dark:text-kali-accent" />
                    ) : (
                      <Medal className="h-4 w-4 text-cyan-500 dark:text-kali-secondary" />
                    )}
                    Rank #{entry.rank}
                  </div>
                  <p className="mt-1 truncate font-display text-lg font-bold text-slate-900 dark:text-kali-text">
                    {entry.username}
                  </p>
                  <p className="font-mono text-xs text-slate-600 dark:text-kali-muted">
                    {entry.playerId} · {entry.solvedCount} solves
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-kali-accent">
                    {entry.score ?? '—'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-kali-muted">pts</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Search & Self Jump Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            void loadLeaderboard(1, search);
          }}
          className="flex flex-1 min-w-[220px] max-w-md items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search username or CW Player ID..."
              aria-label="Search solo leaderboard by username or Player ID"
              className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-kali-text"
            />
          </div>
          <button
            type="submit"
            className="kali-btn-press rounded-lg bg-emerald-500 dark:bg-kali-accent px-3.5 py-2 text-xs font-semibold text-slate-950 dark:text-kali-accent-ink hover:bg-emerald-400"
          >
            Find
          </button>
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPage(1);
                void loadLeaderboard(1, '');
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-kali-muted dark:hover:text-kali-text"
            >
              Reset
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {data?.myRow && (
            <button
              type="button"
              onClick={handleJumpToSelf}
              className="kali-btn-press inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-kali-accent hover:bg-emerald-500/20"
            >
              <Target className="h-3.5 w-3.5" />
              My Position (#{data.myRow.rank} · {data.myRow.score ?? 0} pts)
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadLeaderboard(page, search)}
            className="kali-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border px-3 py-2 text-xs font-medium text-slate-700 dark:text-kali-text hover:bg-slate-100 dark:hover:bg-kali-elevated"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Standings Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset text-slate-600 dark:text-kali-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Rank</th>
                <th className="px-4 py-3 font-semibold">Move</th>
                <th className="px-4 py-3 font-semibold">Player ID</th>
                <th className="px-4 py-3 font-semibold">Username</th>
                <th className="px-4 py-3 font-semibold text-right">Solves</th>
                <th className="px-4 py-3 font-semibold text-right">Advanced</th>
                <th className="px-4 py-3 font-semibold text-right">Tie-Break</th>
                <th className="px-4 py-3 font-semibold text-right">Last Update</th>
                <th className="px-4 py-3 font-semibold text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
              {!data || data.entries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500 dark:text-kali-muted">
                    {loading ? 'Loading official standings...' : 'No solo participants registered yet.'}
                  </td>
                </tr>
              ) : (
                data.entries.map((row) => {
                  const delta = rankDeltas[row.userId] ?? 0;
                  const animClass =
                    rankAnimationsEnabled && delta > 0
                      ? 'kali-rank-up'
                      : rankAnimationsEnabled && delta < 0
                        ? 'kali-rank-down'
                        : '';

                  return (
                    <tr
                      key={row.userId}
                      className={`${animClass} ${
                        row.isSelf
                          ? `bg-emerald-500/10 ${highlightSelf ? 'ring-2 ring-emerald-500' : ''}`
                          : 'hover:bg-slate-50 dark:hover:bg-kali-elevated/40'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-bold tabular-nums text-slate-900 dark:text-kali-text">
                        #{row.rank}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        {delta > 0 ? (
                          <span
                            title={`Moved up ${delta} rank${delta > 1 ? 's' : ''}`}
                            className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-kali-accent font-semibold"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />+{delta}
                          </span>
                        ) : delta < 0 ? (
                          <span
                            title={`Moved down ${Math.abs(delta)} rank${Math.abs(delta) > 1 ? 's' : ''}`}
                            className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400 font-semibold"
                          >
                            <ArrowDownRight className="h-3.5 w-3.5" />
                            {delta}
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 dark:text-kali-muted/60">
                            <Minus className="h-3 w-3" />
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 dark:text-kali-muted">
                        {row.playerId}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-kali-text">
                        {row.username}
                        {row.isSelf && (
                          <span className="ml-2 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-kali-accent">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-kali-muted">
                        {row.scoreHidden ? '—' : row.solvedCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-kali-muted">
                        {row.scoreHidden ? '—' : row.advancedSolvedCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-kali-muted">
                        {row.scoreHidden ? '—' : row.tieBreakChallengeScore}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-kali-muted">
                        {row.scoreHidden || !row.earliestTimestampAtScore
                          ? '—'
                          : new Date(row.earliestTimestampAtScore).toLocaleTimeString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                        {row.scoreHidden ? (
                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-kali-muted">
                            <EyeOff className="h-3.5 w-3.5" />
                            Private (&gt;#10)
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-kali-accent">{row.score} pts</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-kali-border px-4 py-3 text-xs text-slate-600 dark:text-kali-muted">
            <span>
              Page {data.page} of {data.totalPages} ({data.totalParticipants} total solo competitors)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-300 dark:border-kali-border px-3 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-300 dark:border-kali-border px-3 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
