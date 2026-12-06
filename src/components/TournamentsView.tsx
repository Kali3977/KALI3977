import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Clock,
  RotateCcw,
  Search,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadErrorState, LoadingState } from './LoadingState';
import { CyberWarParticipantPortal } from './cyber-war/CyberWarParticipantPortal';
import { AnimatedProgressBar } from './ui/MotionPrimitives';
import { ScrollReveal } from './ui/CyberScrollMotion';
import {
  classifyCompetitionPhase,
  formatCompetitionCountdown,
  formatCompetitionFormatLabel,
  sortCompetitionsForDisplay,
  type CompetitionPhase,
  type NormalizedCompetitionItem,
} from '../lib/domain/ctf-home';
import type { CompetitionNavigationIntent } from './HomeDashboard';

interface TournamentItem {
  id: number;
  name: string;
  description?: string;
  format: string;
  recurrence: string;
  status: string;
  maxTeams: number;
  teamSize: number;
  registrationDeadline?: string | null;
  startsAt: string;
  bracketsJson: {
    rounds?: Array<{
      round: number;
      label: string;
      matches: Array<{
        matchId: string;
        teamA: { id: number; name: string } | null;
        teamB: { id: number; name: string } | null;
        status: string;
        winnerTeamId?: number | null;
        scoreSummary?: string | null;
      }>;
    }>;
  };
}

interface LeaderboardsPayload {
  individual: Array<{ id: number; username: string; displayName: string; country: string; xp: number; ctfPoints: number }>;
  teams: Array<{ id: number; name: string; score: number; campusName: string | null }>;
  campuses: Array<{ id: number; code: string; name: string; country: string; totalScore: number }>;
}

interface DiscoverySoloEvent {
  id: number;
  slug: string;
  eventCode: string | null;
  name: string;
  description: string;
  participationMode: string;
  isSoloOnly: boolean;
  lifecycleState: string;
  discoveryStatus: 'registration_open' | 'upcoming' | 'live' | 'completed';
  registrationStatus: string;
  registrationBadgeLabel: string;
  registeredCount: number;
  totalCapacity: number;
  difficulty: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  rulesPreview: string;
  myRegistration: { status: string; playerId: string } | null;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'TBA';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBA';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TournamentsView: React.FC<{
  navigationTarget?: (CompetitionNavigationIntent & { nonce: number }) | null;
}> = ({ navigationTarget }) => {
  const { user, memberships, loginWithGoogle, apiFetch, lastWsEvent } = useAuth();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useState<'hub' | 'solo' | 'brackets' | 'leaderboard'>('hub');
  const [phaseFilter, setPhaseFilter] = useState<'all' | CompetitionPhase>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'solo' | 'team'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [soloEvents, setSoloEvents] = useState<DiscoverySoloEvent[]>([]);
  const [tournaments, setTournaments] = useState<TournamentItem[]>([]);
  const [boards, setBoards] = useState<LeaderboardsPayload | null>(null);
  const [boardTab, setBoardTab] = useState<'individual' | 'teams' | 'campuses'>('individual');
  const [regMessage, setRegMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!navigationTarget) return;
    if (navigationTarget.mode) {
      setViewMode(navigationTarget.mode);
    }
    if (navigationTarget.phase) {
      setPhaseFilter(navigationTarget.phase);
    } else if (navigationTarget.mode === 'hub') {
      setPhaseFilter('all');
    }
  }, [navigationTarget?.mode, navigationTarget?.phase, navigationTarget?.nonce]);

  const loadTournaments = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [tRes, lRes, discRes] = await Promise.all([
        apiFetch<{ tournaments: TournamentItem[] }>('/api/tournaments'),
        apiFetch<LeaderboardsPayload>('/api/leaderboards'),
        apiFetch<{ soloEvents: DiscoverySoloEvent[] }>('/api/competitions/discovery').catch(() => ({
          soloEvents: [],
        })),
      ]);
      setTournaments(tRes.tournaments || []);
      setBoards(lRes);
      setSoloEvents(Array.isArray(discRes.soloEvents) ? discRes.soloEvents : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load competitions and leaderboards.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadTournaments();
  }, [user?.id, loadTournaments]);

  // Real-time leaderboard refresh via WebSocket
  useEffect(() => {
    if (!lastWsEvent) return;
    if (lastWsEvent.type === 'leaderboard:updated' || lastWsEvent.type === 'cyberwar:leaderboard') {
      const timer = window.setTimeout(() => {
        void apiFetch<LeaderboardsPayload>('/api/leaderboards')
          .then((lRes) => setBoards(lRes))
          .catch(() => {});
      }, 400);
      return () => window.clearTimeout(timer);
    }
  }, [lastWsEvent, apiFetch]);

  const handleRegisterTeam = async (tournamentId: number) => {
    if (!user) return loginWithGoogle();
    const myTeam = memberships[0];
    if (!myTeam) {
      const msg = 'Join or create a team in Community / Arena before registering for a team competition.';
      setRegMessage(msg);
      notify({ title: 'Team required', description: msg, variant: 'warning' });
      return;
    }
    try {
      const res = await apiFetch<{ status: string }>(`/api/tournaments/${tournamentId}/register`, {
        method: 'POST',
        body: JSON.stringify({ teamId: myTeam.teamId }),
      });
      const msg = `Registered ${myTeam.teamName} (${res.status}).`;
      setRegMessage(msg);
      notify({ title: 'Registration Confirmed', description: msg, variant: 'success' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration error';
      setRegMessage(msg);
      notify({ title: 'Registration failed', description: msg, variant: 'error' });
    }
  };

  const allCompetitions = useMemo(() => {
    const soloItems: NormalizedCompetitionItem[] = soloEvents.map((ev) => {
      const phase = classifyCompetitionPhase({
        discoveryStatus: ev.discoveryStatus,
        lifecycleState: ev.lifecycleState,
        startsAt: ev.startsAt,
        endsAt: ev.endsAt,
      });
      return {
        key: `solo-${ev.id}`,
        id: ev.id,
        kind: 'solo',
        name: ev.name,
        description: ev.description,
        phase,
        statusLabel: phase === 'live' ? 'Live Now' : phase === 'upcoming' ? 'Upcoming' : 'Completed',
        registrationStatus: ev.myRegistration
          ? `Registered (${ev.myRegistration.playerId})`
          : ev.registrationBadgeLabel || ev.registrationStatus || 'Registration Open',
        isRegistered: Boolean(ev.myRegistration),
        registeredBadge: ev.myRegistration ? `Registered (${ev.myRegistration.playerId})` : null,
        startsAt: ev.startsAt,
        endsAt: ev.endsAt || null,
        rulesPreview: ev.rulesPreview || '',
        participantCount: ev.registeredCount,
        capacityLabel: `${ev.registeredCount} / ${ev.totalCapacity} participants`,
        modeLabel: ev.isSoloOnly ? 'Solo Competition' : 'Individual',
      };
    });

    const teamItems: NormalizedCompetitionItem[] = tournaments.map((t) => {
      const phase = classifyCompetitionPhase({
        status: t.status,
        startsAt: t.startsAt,
      });
      const cleanStatus = (t.status || '').replace(/_/g, ' ');
      return {
        key: `team-${t.id}`,
        id: t.id,
        kind: 'team',
        name: t.name,
        description: t.description || `${formatCompetitionFormatLabel(t.format)} team competition.`,
        phase,
        statusLabel: phase === 'live' ? 'Live Now' : phase === 'upcoming' ? 'Upcoming' : 'Completed',
        registrationStatus:
          phase === 'completed'
            ? 'Closed'
            : cleanStatus
              ? cleanStatus.replace(/\b\w/g, (ch) => ch.toUpperCase())
              : 'Registration Open',
        isRegistered: false,
        registeredBadge: null,
        startsAt: t.startsAt,
        endsAt: t.registrationDeadline || null,
        rulesPreview: `${formatCompetitionFormatLabel(t.format)} · ${t.teamSize} players per team`,
        participantCount: null,
        capacityLabel: `Up to ${t.maxTeams} teams (${t.teamSize}/team)`,
        modeLabel: 'Team Tournament',
      };
    });

    return sortCompetitionsForDisplay([...soloItems, ...teamItems]);
  }, [soloEvents, tournaments]);

  const filteredCompetitions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCompetitions.filter((item) => {
      if (phaseFilter !== 'all' && item.phase !== phaseFilter) return false;
      if (modeFilter !== 'all' && item.kind !== modeFilter) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.modeLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allCompetitions, phaseFilter, modeFilter, searchQuery]);

  const grouped = useMemo(
    () => ({
      live: filteredCompetitions.filter((c) => c.phase === 'live'),
      upcoming: filteredCompetitions.filter((c) => c.phase === 'upcoming'),
      completed: filteredCompetitions.filter((c) => c.phase === 'completed'),
    }),
    [filteredCompetitions],
  );

  const phaseCounts = useMemo(
    () => ({
      all: allCompetitions.length,
      live: allCompetitions.filter((c) => c.phase === 'live').length,
      upcoming: allCompetitions.filter((c) => c.phase === 'upcoming').length,
      completed: allCompetitions.filter((c) => c.phase === 'completed').length,
    }),
    [allCompetitions],
  );

  const primarySoloEvent = soloEvents[0] || null;

  const renderCompetitionCard = (item: NormalizedCompetitionItem) => {
    const isLive = item.phase === 'live';
    const isUpcoming = item.phase === 'upcoming';
    const countdown = isLive
      ? formatCompetitionCountdown(item.endsAt, nowMs)
      : isUpcoming
        ? formatCompetitionCountdown(item.startsAt, nowMs)
        : null;

    return (
      <ScrollReveal key={item.key} variant="fade-up" className="h-full">
      <article
        data-testid={`competition-card-${item.key}`}
        className={`kali-cyber-card flex h-full flex-col justify-between rounded-xl border bg-white dark:bg-kali-surface p-5 space-y-4 ${
          isLive
            ? 'border-emerald-500/60 dark:border-kali-accent/60'
            : 'border-slate-200 dark:border-kali-border'
        }`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <span
                className={`font-semibold ${
                  isLive
                    ? 'text-emerald-700 dark:text-kali-accent'
                    : isUpcoming
                      ? 'text-slate-800 dark:text-slate-200'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.statusLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span>{item.modeLabel}</span>
            </span>
            <span
              className={`font-mono text-xs ${
                item.isRegistered
                  ? 'font-semibold text-emerald-700 dark:text-kali-accent'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.registrationStatus}
            </span>
          </div>

          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
            {item.name}
          </h3>

          {item.description ? (
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {item.description}
            </p>
          ) : null}

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Start: {formatDateTime(item.startsAt)}</span>
            </div>
            {item.endsAt ? (
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>End: {formatDateTime(item.endsAt)}</span>
              </div>
            ) : null}
            <div className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>{item.capacityLabel}</span>
            </div>
            {countdown ? (
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-kali-accent">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>{isLive ? `Ends in ${countdown}` : `Starts in ${countdown}`}</span>
              </div>
            ) : null}
          </dl>

          {item.rulesPreview ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-kali-border pt-2.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Rules: </span>
              {item.rulesPreview}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 dark:border-kali-border pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {item.phase !== 'completed' ? (
              item.kind === 'solo' ? (
                <button
                  type="button"
                  onClick={() => setViewMode('solo')}
                  className="rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-2 text-xs font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 dark:hover:bg-kali-accent-hover transition-colors whitespace-nowrap min-h-[38px]"
                >
                  {item.isRegistered ? 'Open Portal' : 'Join Competition'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleRegisterTeam(item.id)}
                  className="rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-2 text-xs font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 dark:hover:bg-kali-accent-hover transition-colors whitespace-nowrap min-h-[38px]"
                >
                  Join Competition
                </button>
              )
            ) : null}

            <button
              type="button"
              onClick={() => setViewMode(item.kind === 'solo' ? 'solo' : 'brackets')}
              className="rounded-lg border border-slate-200 dark:border-kali-border px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-elevated transition-colors whitespace-nowrap min-h-[38px]"
            >
              View Competition
            </button>
          </div>

          <button
            type="button"
            onClick={() => setViewMode('leaderboard')}
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-kali-accent hover:underline whitespace-nowrap"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Leaderboard
          </button>
        </div>
      </article>
      </ScrollReveal>
    );
  };

  return (
    <div data-testid="competitions-page" className="max-w-6xl mx-auto space-y-6">
      {/* Clean Header & Navigation Tabs */}
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {viewMode === 'leaderboard' ? 'Leaderboard' : 'Competitions'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {viewMode === 'leaderboard'
              ? 'Official player, team, and campus rankings verified by Kali3977.'
              : 'Live, upcoming, and completed cybersecurity competitions and official brackets.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Competitions Views"
          className="inline-flex flex-wrap rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'hub'}
            onClick={() => setViewMode('hub')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'hub'
                ? 'bg-emerald-600 dark:bg-kali-accent text-white dark:text-kali-accent-ink'
                : 'text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            All Competitions
          </button>
          {primarySoloEvent ? (
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'solo'}
              onClick={() => setViewMode('solo')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'solo'
                  ? 'bg-emerald-600 dark:bg-kali-accent text-white dark:text-kali-accent-ink'
                  : 'text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Solo Event Portal
            </button>
          ) : null}
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'brackets'}
            onClick={() => setViewMode('brackets')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'brackets'
                ? 'bg-emerald-600 dark:bg-kali-accent text-white dark:text-kali-accent-ink'
                : 'text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Team Brackets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'leaderboard'}
            onClick={() => setViewMode('leaderboard')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'leaderboard'
                ? 'bg-emerald-600 dark:bg-kali-accent text-white dark:text-kali-accent-ink'
                : 'text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Leaderboard
          </button>
        </div>
      </div>

      {regMessage && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          {regMessage}
        </div>
      )}

      {viewMode === 'solo' && primarySoloEvent ? (
        <CyberWarParticipantPortal />
      ) : viewMode === 'leaderboard' ? (
        <section
          id="tournaments-leaderboard"
          data-testid="competitions-leaderboard-section"
          className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-kali-text">
              Official Rankings
            </h2>
            <div className="flex gap-1 rounded-lg border border-slate-200 dark:border-kali-border p-1">
              {(['individual', 'teams', 'campuses'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setBoardTab(tab)}
                  className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    boardTab === tab
                      ? 'bg-emerald-600 text-white dark:bg-kali-accent dark:text-kali-accent-ink font-semibold'
                      : 'text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {!boards ? (
            <LoadingState
              title="Loading Leaderboard..."
              subtitle="Fetching verified player and team scores."
              onRetry={() => void loadTournaments()}
            />
          ) : boardTab === 'individual' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-kali-border text-slate-500 dark:text-kali-muted">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Rank</th>
                    <th className="py-2 pr-4 font-medium">Player</th>
                    <th className="py-2 pr-4 font-medium">Country</th>
                    <th className="py-2 pr-4 font-medium text-right">CTF Pts</th>
                    <th className="py-2 font-medium text-right">Total XP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-kali-border tabular-nums">
                  {boards.individual.map((p, i) => (
                    <tr key={p.id} className="h-10">
                      <td className="pr-4 font-mono">#{i + 1}</td>
                      <td className="pr-4 font-medium text-slate-900 dark:text-slate-100">
                        {p.displayName}{' '}
                        <span className="font-mono text-slate-500 dark:text-kali-muted">@{p.username}</span>
                      </td>
                      <td className="pr-4 text-slate-500 dark:text-kali-muted">{p.country}</td>
                      <td className="pr-4 text-right font-mono">{p.ctfPoints}</td>
                      <td className="text-right font-mono font-semibold text-emerald-700 dark:text-kali-accent">
                        {p.xp.toLocaleString()} XP
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : boardTab === 'teams' ? (
            <div className="space-y-3">
              {boards.teams.map((t, idx) => {
                const maxScore = Math.max(1, boards.teams[0]?.score || 100);
                const pct = Math.max(4, Math.round((t.score / maxScore) * 100));
                return (
                  <div key={t.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-slate-400 mr-2">#{idx + 1}</span>
                        {t.name}
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-kali-accent tabular-nums">
                        {t.score} pts
                      </span>
                    </div>
                    <AnimatedProgressBar percent={pct} label={`${t.name} score`} className="h-1.5" />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-kali-border text-slate-500 dark:text-kali-muted">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Campus</th>
                    <th className="py-2 pr-4 font-medium">Country</th>
                    <th className="py-2 font-medium text-right">Aggregate Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-kali-border tabular-nums">
                  {boards.campuses.map((c) => (
                    <tr key={c.id} className="h-10">
                      <td className="pr-4 font-medium text-slate-900 dark:text-slate-100">{c.name}</td>
                      <td className="pr-4 text-slate-500 dark:text-kali-muted">{c.country}</td>
                      <td className="text-right font-mono font-semibold text-emerald-700 dark:text-kali-accent">
                        {c.totalScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : viewMode === 'brackets' ? (
        loading && tournaments.length === 0 ? (
          <LoadingState
            title="Loading Team Brackets..."
            subtitle="Fetching official team tournament pairings."
            onRetry={() => void loadTournaments()}
          />
        ) : loadError && tournaments.length === 0 ? (
          <LoadErrorState
            title="Unable to load Team Brackets"
            message={loadError}
            onRetry={() => void loadTournaments()}
          />
        ) : tournaments.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center text-sm text-slate-600 dark:text-slate-400">
            No team tournament brackets are currently scheduled.
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {tournaments.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500 dark:text-kali-muted">
                      {t.format.replace(/_/g, ' ')} · {t.status.replace(/_/g, ' ')} · Max {t.maxTeams} teams ({t.teamSize}/team)
                    </p>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-kali-text">
                      {t.name}
                    </h2>
                    {t.description ? (
                      <p className="text-xs text-slate-600 dark:text-kali-muted">{t.description}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRegisterTeam(t.id)}
                    className="rounded-lg bg-emerald-600 dark:bg-kali-accent px-3.5 py-2 text-xs font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    Register Team
                  </button>
                </div>

                {t.bracketsJson?.rounds && t.bracketsJson.rounds.length > 0 ? (
                  <div className="space-y-2 border-t border-slate-100 dark:border-kali-border pt-3.5">
                    {t.bracketsJson.rounds.map((rnd) => (
                      <div key={rnd.round} className="space-y-1">
                        <p className="text-xs font-semibold text-emerald-700 dark:text-kali-accent">{rnd.label}</p>
                        <div className="divide-y divide-slate-100 dark:divide-kali-border">
                          {rnd.matches.map((m) => (
                            <div key={m.matchId} className="flex items-center justify-between py-2 text-xs gap-2">
                              <span>
                                <span className={m.winnerTeamId && m.teamA?.id === m.winnerTeamId ? 'font-bold text-emerald-700 dark:text-kali-accent' : ''}>
                                  {m.teamA?.name || 'TBD'}
                                </span>{' '}
                                <span className="text-slate-400">vs</span>{' '}
                                <span className={m.winnerTeamId && m.teamB?.id === m.winnerTeamId ? 'font-bold text-emerald-700 dark:text-kali-accent' : ''}>
                                  {m.teamB?.name || 'TBD'}
                                </span>
                              </span>
                              <span className="font-mono text-slate-600 dark:text-kali-muted tabular-nums">
                                {m.scoreSummary ? `${m.scoreSummary} · ` : ''}
                                {m.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-kali-muted border-t border-slate-100 dark:border-kali-border pt-3.5">
                    Brackets populate automatically once registered teams are seeded.
                  </p>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        /* MAIN COMPETITIONS HUB — CLEARLY SEPARATED INTO LIVE / UPCOMING / COMPLETED */
        <div className="space-y-6">
          {/* Phase Filter Tabs & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all' as const, label: 'All', count: phaseCounts.all },
                  { id: 'live' as const, label: 'Live', count: phaseCounts.live },
                  { id: 'upcoming' as const, label: 'Upcoming', count: phaseCounts.upcoming },
                  { id: 'completed' as const, label: 'Completed', count: phaseCounts.completed },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`competitions-phase-${p.id}`}
                  onClick={() => setPhaseFilter(p.id)}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                    phaseFilter === p.id
                      ? 'bg-emerald-600 text-white dark:bg-kali-accent dark:text-kali-accent-ink font-semibold'
                      : 'border border-slate-200 dark:border-kali-border text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-kali-elevated'
                  }`}
                >
                  <span>{p.label}</span>
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">{p.count}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
              <div className="relative min-w-[200px] flex-1 sm:w-60 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search competitions..."
                  aria-label="Search competitions"
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <select
                aria-label="Filter competition format"
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as typeof modeFilter)}
                className="min-h-[38px] rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">Format: All</option>
                <option value="solo">Solo</option>
                <option value="team">Team</option>
              </select>
              {(searchQuery || phaseFilter !== 'all' || modeFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPhaseFilter('all');
                    setModeFilter('all');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-kali-accent hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {loading && allCompetitions.length === 0 ? (
            <LoadingState
              title="Loading Competitions..."
              subtitle="Checking live, upcoming, and completed events."
              onRetry={() => void loadTournaments()}
            />
          ) : loadError && allCompetitions.length === 0 ? (
            <LoadErrorState
              title="Unable to load Competitions"
              message={loadError}
              onRetry={() => void loadTournaments()}
            />
          ) : filteredCompetitions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No competitions found
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Check back soon for new competitions or adjust your filters.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {/* LIVE COMPETITIONS */}
              {(phaseFilter === 'all' || phaseFilter === 'live') && grouped.live.length > 0 && (
                <section data-testid="competitions-group-live" className="space-y-3">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Live Competitions ({grouped.live.length})
                  </h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    {grouped.live.map(renderCompetitionCard)}
                  </div>
                </section>
              )}

              {/* UPCOMING COMPETITIONS */}
              {(phaseFilter === 'all' || phaseFilter === 'upcoming') && grouped.upcoming.length > 0 && (
                <section data-testid="competitions-group-upcoming" className="space-y-3">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Upcoming Competitions ({grouped.upcoming.length})
                  </h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    {grouped.upcoming.map(renderCompetitionCard)}
                  </div>
                </section>
              )}

              {/* COMPLETED COMPETITIONS */}
              {(phaseFilter === 'all' || phaseFilter === 'completed') && grouped.completed.length > 0 && (
                <section data-testid="competitions-group-completed" className="space-y-3">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Completed Competitions ({grouped.completed.length})
                  </h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    {grouped.completed.map(renderCompetitionCard)}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
