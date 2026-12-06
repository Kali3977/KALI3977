import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Box,
  Compass,
  ExternalLink,
  Flag,
  FlaskConical,
  Info,
  Layers,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { NavSection } from '../../types/kali';
import {
  ANALYTICS_TIME_RANGES,
  ANALYTICS_VIZ_CATALOG,
  type AnalyticsTimeRange,
  type AnalyticsVizId,
  type MetricDataStatus,
  type ProgressAnalyticsPayload,
} from '../../lib/domain/progress-analytics';
import type { AnalyticsInspectItem } from '../../lib/analytics3d/analyticsScenes';
import { useAuth } from '../../context/AuthContext';
import { ProgressAnalytics3DViewport } from './ProgressAnalytics3DViewport';
import { ProgressAnalytics2DFallback } from './ProgressAnalytics2DFallback';

interface ProgressAnalyticsHubProps {
  isDark: boolean;
  onNavigate: (section: NavSection) => void;
  onLogin: () => void;
}

const VIZ_ICONS: Record<AnalyticsVizId, React.ReactNode> = {
  overview: <BarChart3 className="w-4 h-4" />,
  skills: <Compass className="w-4 h-4" />,
  learning: <BookOpen className="w-4 h-4" />,
  ctf: <Flag className="w-4 h-4" />,
  activity: <Activity className="w-4 h-4" />,
  labs: <FlaskConical className="w-4 h-4" />,
  xp: <TrendingUp className="w-4 h-4" />,
  achievements: <Award className="w-4 h-4" />,
};

function statusBadgeLabel(status: MetricDataStatus): string {
  switch (status) {
    case 'measured':
      return 'Verified Data';
    case 'estimated':
      return 'Estimated';
    case 'untracked':
      return 'Not Tracked Yet';
    case 'guest':
      return 'Sign In Required';
    case 'empty':
    default:
      return 'No Activity in Range';
  }
}

export const ProgressAnalyticsHub: React.FC<ProgressAnalyticsHubProps> = ({
  isDark,
  onNavigate,
  onLogin,
}) => {
  const { apiFetch, user } = useAuth();
  const [range, setRange] = useState<AnalyticsTimeRange>('all');
  const [activeViz, setActiveViz] = useState<AnalyticsVizId>('overview');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return '2d';
    }
    return '3d';
  });
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [resetCameraSignal, setResetCameraSignal] = useState(0);
  const [data, setData] = useState<ProgressAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<AnalyticsInspectItem | null>(null);

  const fetchAnalytics = useCallback(async (targetRange: AnalyticsTimeRange) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiFetch<ProgressAnalyticsPayload>(
        `/api/analytics/3d-progress?range=${encodeURIComponent(targetRange)}`,
      );
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load progress analytics.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void fetchAnalytics(range);
  }, [range, user?.id, fetchAnalytics]);

  const handleWebglUnavailable = useCallback(() => {
    setWebglUnavailable(true);
    setViewMode('2d');
  }, []);

  const activeMeta =
    ANALYTICS_VIZ_CATALOG.find((v) => v.id === activeViz) ?? ANALYTICS_VIZ_CATALOG[0];

  const surfaceCard = isDark
    ? 'bg-[#0f1c18] border-[#1f342d] text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const subtleText = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div className="space-y-6 pb-10" data-testid="progress-analytics-hub">
      {/* Header & Controls */}
      <div className={`rounded-2xl border p-5 sm:p-6 ${surfaceCard}`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-500">
              <ShieldCheck className="w-4 h-4" />
              <span>My Progress — Interactive 3D Analytics</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {data?.authenticated && data.userSummary
                ? `${data.userSummary.displayName}’s Learning & Practice Analytics`
                : 'Cybersecurity Progress & Analytics Studio'}
            </h1>
            <p className={`text-sm max-w-2xl ${subtleText}`}>
              Explore your server-verified XP, skill depth, learning milestones, CTF accuracy, lab
              completions, and study cadence in interactive 3D or lightweight 2D.
            </p>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* 3D / 2D Toggle */}
            <div
              role="group"
              aria-label="Visualization renderer mode"
              className={`inline-flex rounded-lg border p-0.5 ${
                isDark ? 'border-[#233a32] bg-[#0a1310]' : 'border-slate-200 bg-slate-100'
              }`}
            >
              <button
                type="button"
                disabled={webglUnavailable}
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                  viewMode === '3d' && !webglUnavailable
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : isDark
                      ? 'text-slate-300 hover:text-white disabled:opacity-40'
                      : 'text-slate-600 hover:text-slate-900 disabled:opacity-40'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                3D View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition ${
                  viewMode === '2d' || webglUnavailable
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                2D Fallback
              </button>
            </div>

            {viewMode === '3d' && !webglUnavailable && (
              <button
                type="button"
                onClick={() => setResetCameraSignal((c) => c + 1)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition ${
                  isDark
                    ? 'border-[#233a32] bg-[#12221d] text-slate-200 hover:border-emerald-500/50'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-500'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Camera
              </button>
            )}

            <button
              type="button"
              onClick={() => fetchAnalytics(range)}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition ${
                isDark
                  ? 'border-[#233a32] bg-[#12221d] text-slate-200 hover:border-emerald-500/50'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-500'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Time Range Selector + Cross-links to Existing Pages */}
        <div className="mt-5 pt-4 border-t border-emerald-500/15 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Time range filter">
            <span className={`text-xs font-medium mr-1 ${subtleText}`}>Time range:</span>
            {ANALYTICS_TIME_RANGES.map((r) => {
              const selected = range === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setRange(r.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                    selected
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : isDark
                        ? 'bg-[#0b1512] border-[#1f342d] text-slate-300 hover:border-emerald-600/60'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-500'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className={`inline-flex items-center gap-1 font-medium hover:text-emerald-500 transition ${subtleText}`}
            >
              Profile <ExternalLink className="w-3 h-3" />
            </button>
            <span className={subtleText}>·</span>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className={`inline-flex items-center gap-1 font-medium hover:text-emerald-500 transition ${subtleText}`}
            >
              Achievements <ExternalLink className="w-3 h-3" />
            </button>
            <span className={subtleText}>·</span>
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className={`inline-flex items-center gap-1 font-medium hover:text-emerald-500 transition ${subtleText}`}
            >
              Leaderboard <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Honest Guest Sign-in Notice (zero invented personal statistics) */}
      {data && !data.authenticated && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
            isDark
              ? 'bg-[#10211c] border-emerald-700/40 text-emerald-100'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <div className="font-semibold">Viewing Guest Reference Structure</div>
              <p className={`mt-0.5 text-xs ${isDark ? 'text-emerald-200/80' : 'text-emerald-900/80'}`}>
                Personal XP, skills, labs, and CTF history are private to signed-in operators. No
                sample or fake progress is displayed — sign in to populate all 8 visualizations
                from your verified records.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogin}
            className="shrink-0 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
          >
            Sign In to Track Progress
          </button>
        </div>
      )}

      {/* Key Summary Strip (Real Authenticated Metrics or Honest Platform Totals) */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`rounded-xl border p-4 ${surfaceCard}`}>
            <div className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
              {data.authenticated ? 'Verified XP & Level' : 'Published Challenges'}
            </div>
            <div className="mt-1 text-xl font-bold text-emerald-500 font-mono">
              {data.authenticated && data.userSummary
                ? `${data.userSummary.xp.toLocaleString()} XP`
                : data.platformTotals.publishedChallenges}
            </div>
            <div className={`mt-0.5 text-xs ${subtleText}`}>
              {data.authenticated && data.userSummary
                ? `Level ${data.userSummary.level} (${data.userSummary.levelProgressPct}% to next)`
                : 'Available in CTF Arena'}
            </div>
          </div>

          <div className={`rounded-xl border p-4 ${surfaceCard}`}>
            <div className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
              {data.authenticated ? `Solved CTF (${data.rangeLabel})` : 'Published Cyber Labs'}
            </div>
            <div className="mt-1 text-xl font-bold font-mono">
              {data.authenticated
                ? `${data.ctf.solvedChallenges} / ${data.platformTotals.publishedChallenges}`
                : data.platformTotals.publishedLabs}
            </div>
            <div className={`mt-0.5 text-xs ${subtleText}`}>
              {data.authenticated
                ? data.ctf.successRatePct !== null
                  ? `${data.ctf.successRatePct}% submission accuracy`
                  : 'No CTF attempts in range'
                : 'Hands-on verification labs'}
            </div>
          </div>

          <div className={`rounded-xl border p-4 ${surfaceCard}`}>
            <div className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
              {data.authenticated ? `Verified Labs (${data.rangeLabel})` : 'Academy Curriculum'}
            </div>
            <div className="mt-1 text-xl font-bold font-mono">
              {data.authenticated
                ? `${data.labs.verifiedCompletedLabs} / ${data.platformTotals.publishedLabs}`
                : `${data.platformTotals.publishedCourses} Paths`}
            </div>
            <div className={`mt-0.5 text-xs ${subtleText}`}>
              {data.authenticated
                ? `${data.labs.startedUniqueLabs} started · ${
                    data.labs.recordedDurationMinutes !== null
                      ? `${data.labs.recordedDurationMinutes}m recorded`
                      : 'Duration untracked'
                  }`
                : `${data.platformTotals.publishedLessons} lessons · ${data.platformTotals.publishedBooks} books`}
            </div>
          </div>

          <div className={`rounded-xl border p-4 ${surfaceCard}`}>
            <div className={`text-[11px] font-semibold uppercase tracking-wider ${subtleText}`}>
              {data.authenticated ? 'Streak & Badges' : 'Platform Milestones'}
            </div>
            <div className="mt-1 text-xl font-bold font-mono">
              {data.authenticated
                ? `${data.activity.currentStreak}d · ${data.achievements.unlockedCount}/${data.achievements.totalCount}`
                : `${data.platformTotals.totalAchievements} Badges`}
            </div>
            <div className={`mt-0.5 text-xs ${subtleText}`}>
              {data.authenticated
                ? `Longest streak: ${data.activity.longestStreak}d · ${data.achievements.certificatesCount} certs`
                : 'Verifiable progression badges'}
            </div>
          </div>
        </div>
      )}

      {/* 8 Visualization Selector Tabs (Single WebGL Canvas Active at a Time) */}
      <div
        role="tablist"
        aria-label="3D progress visualizations"
        className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2"
      >
        {ANALYTICS_VIZ_CATALOG.map((viz) => {
          const active = activeViz === viz.id;
          return (
            <button
              key={viz.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveViz(viz.id)}
              className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition ${
                active
                  ? isDark
                    ? 'bg-emerald-950/60 border-emerald-500 text-emerald-100 shadow-sm'
                    : 'bg-emerald-50 border-emerald-600 text-emerald-950 shadow-sm'
                  : isDark
                    ? 'bg-[#0e1916] border-[#1f332c] text-slate-300 hover:border-emerald-700/60'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400'
              }`}
            >
              <span className={active ? 'text-emerald-500' : subtleText}>{VIZ_ICONS[viz.id]}</span>
              <span className="text-xs font-semibold leading-tight">{viz.shortLabel}</span>
              <span className={`text-[10px] leading-tight ${subtleText}`}>{viz.vizType}</span>
            </button>
          );
        })}
      </div>

      {/* Main Visualization Stage + Interactive Inspector */}
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => fetchAnalytics(range)}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className={`rounded-2xl border p-12 text-center ${surfaceCard}`}>
          <div className="w-8 h-8 mx-auto rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <p className={`mt-3 text-sm ${subtleText}`}>
            Loading verified progress metrics from KALI3977…
          </p>
        </div>
      ) : (
        data && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Primary 3D / 2D Stage */}
            <div className={`lg:col-span-8 rounded-2xl border p-4 sm:p-5 space-y-3 ${surfaceCard}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold">{activeMeta.label}</h2>
                  <p className={`text-xs ${subtleText}`}>{activeMeta.subtitle}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                    isDark
                      ? 'bg-[#0b1512] border-[#1f342d] text-emerald-400'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  {viewMode === '3d' && !webglUnavailable ? activeMeta.vizType : '2D Interactive View'}
                </span>
              </div>

              {viewMode === '3d' && !webglUnavailable ? (
                <ProgressAnalytics3DViewport
                  vizId={activeViz}
                  data={data}
                  isDark={isDark}
                  resetCameraSignal={resetCameraSignal}
                  selectedId={selectedItem?.id ?? null}
                  onSelectItem={setSelectedItem}
                  onWebglUnavailable={handleWebglUnavailable}
                />
              ) : (
                <ProgressAnalytics2DFallback
                  vizId={activeViz}
                  data={data}
                  isDark={isDark}
                  selectedId={selectedItem?.id ?? null}
                  onSelectItem={setSelectedItem}
                />
              )}

              {/* Contextual Integrity Footnote */}
              <div
                className={`rounded-lg border px-3 py-2.5 text-xs flex items-start gap-2 ${
                  isDark
                    ? 'bg-[#0b1411] border-[#1b2e28] text-slate-300'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <Info className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  {activeViz === 'overview' && data.overview.headlineNote}
                  {activeViz === 'skills' && data.skills.methodologyNote}
                  {activeViz === 'learning' &&
                    `Tracks ${data.learning.pathsStarted} started and ${data.learning.pathsCompleted} completed Academy paths (${data.learning.academyCompletionPct}% lesson completion) plus ${data.learning.booksCompleted} completed books.`}
                  {activeViz === 'ctf' && data.ctf.privacyNote}
                  {activeViz === 'activity' && data.activity.trackingNote}
                  {activeViz === 'labs' && data.labs.integrityNote}
                  {activeViz === 'xp' && data.xp.calculationNote}
                  {activeViz === 'achievements' &&
                    `Showing ${data.achievements.unlockedCount} unlocked out of ${data.achievements.totalCount} total platform achievements (+${data.achievements.totalXpBonusEarned.toLocaleString()} XP bonus earned).`}
                </span>
              </div>
            </div>

            {/* Interactive Inspector & Detail Panel */}
            <div className="lg:col-span-4 space-y-4">
              <div className={`rounded-2xl border p-5 space-y-4 ${surfaceCard}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
                    Element Inspector
                  </span>
                  {selectedItem && (
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        selectedItem.status === 'measured'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : isDark
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {statusBadgeLabel(selectedItem.status)}
                    </span>
                  )}
                </div>

                {selectedItem ? (
                  <div className="space-y-3">
                    <div>
                      <div className={`text-xs ${subtleText}`}>{selectedItem.subtitle}</div>
                      <h3 className="text-lg font-bold mt-0.5">{selectedItem.label}</h3>
                    </div>

                    <div
                      className={`rounded-xl border p-3.5 ${
                        isDark ? 'bg-[#0a1310] border-[#1c3029]' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="text-xl font-bold font-mono text-emerald-500">
                        {selectedItem.primaryValue}
                      </div>
                      {selectedItem.secondaryValue && (
                        <div className={`mt-1 text-xs ${subtleText}`}>
                          {selectedItem.secondaryValue}
                        </div>
                      )}
                    </div>

                    <p className={`text-xs leading-relaxed ${subtleText}`}>
                      {selectedItem.explanation}
                    </p>

                    {selectedItem.navTarget && (
                      <button
                        type="button"
                        onClick={() => onNavigate(selectedItem.navTarget!)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                      >
                        <span>{selectedItem.navLabel ?? 'Open Section'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <p className={`text-xs ${subtleText}`}>
                    Hover or click any 3D bar, radar node, milestone, or heatmap block to inspect
                    its exact verified value and calculation formula.
                  </p>
                )}
              </div>

              {/* Contextual Live Breakdown Card per Active Visualization */}
              <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCard}`}>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
                  {activeViz === 'ctf'
                    ? 'Your Competition History'
                    : activeViz === 'labs'
                      ? 'Recent Lab Sessions'
                      : activeViz === 'achievements'
                        ? 'Milestone Ledger'
                        : 'Verified Range Summary'}
                </h3>

                {activeViz === 'ctf' && (
                  <div className="space-y-2 text-xs">
                    {data.ctf.competitions.length === 0 ? (
                      <p className={subtleText}>
                        No competition participations recorded in the {data.rangeLabel.toLowerCase()} window.
                      </p>
                    ) : (
                      data.ctf.competitions.slice(0, 5).map((c) => (
                        <div
                          key={c.competitionId}
                          className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                            isDark ? 'border-[#1d312a] bg-[#0a1310]' : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="font-semibold">{c.name}</div>
                            <div className={`text-[11px] ${subtleText}`}>
                              {c.difficulty} · {c.status}
                            </div>
                          </div>
                          <div className="text-right font-mono text-emerald-500">
                            <div>{c.userSolvedCount} solved</div>
                            <div className="text-[11px]">{c.userPointsAwarded} pts</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeViz === 'labs' && (
                  <div className="space-y-2 text-xs">
                    {data.labs.recentHistory.length === 0 ? (
                      <p className={subtleText}>
                        No lab sessions recorded in the {data.rangeLabel.toLowerCase()} window.
                      </p>
                    ) : (
                      data.labs.recentHistory.slice(0, 5).map((h) => (
                        <div
                          key={h.sessionId}
                          className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                            isDark ? 'border-[#1d312a] bg-[#0a1310]' : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div>
                            <div className="font-semibold">{h.labTitle}</div>
                            <div className={`text-[11px] ${subtleText}`}>
                              {h.category} · {h.difficulty}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              h.verified
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : isDark
                                  ? 'bg-slate-800 text-slate-300'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {h.verified ? 'Verified' : h.status}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeViz === 'achievements' && (
                  <div className="space-y-2 text-xs max-h-[240px] overflow-y-auto pr-1">
                    {data.achievements.items.slice(0, 8).map((ach) => (
                      <div
                        key={ach.id}
                        className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                          isDark ? 'border-[#1d312a] bg-[#0a1310]' : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">{ach.title}</div>
                          <div className={`text-[11px] ${subtleText}`}>{ach.category}</div>
                        </div>
                        <span
                          className={`text-[11px] font-mono font-semibold ${
                            ach.unlocked ? 'text-emerald-500' : subtleText
                          }`}
                        >
                          {ach.unlocked ? `+${ach.xpBonus} XP` : 'Locked'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeViz !== 'ctf' && activeViz !== 'labs' && activeViz !== 'achievements' && (
                  <dl className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className={subtleText}>Active filter</dt>
                      <dd className="font-semibold">{data.rangeLabel}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className={subtleText}>Verified actions in range</dt>
                      <dd className="font-mono font-semibold">
                        {data.activity.totalActionsInRange}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className={subtleText}>Academy lessons completed</dt>
                      <dd className="font-mono font-semibold">
                        {data.learning.lessonsCompleted} / {data.learning.totalPublishedLessons}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className={subtleText}>Diagnostic skill tests</dt>
                      <dd className="font-mono font-semibold">
                        {data.skills.hasDiagnostics ? 'Recorded (separate markers)' : 'None taken'}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
};
