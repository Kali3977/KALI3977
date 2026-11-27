import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Clock,
  Flag,
  Lock,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeatureControls } from '../../context/FeatureControlContext';
import { AnimatedProgressBar } from '../ui/MotionPrimitives';
import type {
  CompetitionAchievementBadge,
  CompetitionMilestoneItem,
} from '../../lib/domain/feature-controls';

interface EngagementPayload {
  competitionId: number;
  serverNow: string;
  activityFeed: Array<{
    id: string;
    kind: 'solve' | 'announcement';
    title: string;
    detail: string;
    timestamp: string;
    priority?: string;
  }>;
  milestones: CompetitionMilestoneItem[];
  achievements: CompetitionAchievementBadge[];
  resultsSummary: {
    status: 'provisional' | 'finalized';
    lifecycleState: string;
    resultsPublished: boolean;
    totalParticipants: number;
    totalChallenges: number;
    totalVerifiedSolves: number;
    winners: Array<{
      rank: number;
      username: string;
      playerId: string;
      score: number;
      solves: number;
    }>;
    challengeStats: Array<{
      id: number;
      title: string;
      category: string;
      basePoints: number;
      solveCount: number;
      completionPct: number;
    }>;
    mySummary: {
      rank: number | null;
      score: number;
      solves: number;
      certificates: Array<{
        id: number;
        verificationId: string;
        title: string;
        issuedAt: string;
      }>;
    } | null;
  } | null;
}

export const CompetitionWaitingRoomBanner: React.FC<{
  competitionId: number;
  eventName: string;
  startsAtIso: string;
  isRegistered: boolean;
  onAutoTransitionLive: () => void;
}> = ({ competitionId, eventName, startsAtIso, isRegistered, onAutoTransitionLive }) => {
  const { isFeatureEnabled } = useFeatureControls();
  const waitingRoomEnabled = isFeatureEnabled('waitingRoom', competitionId);
  const countdownEnabled = isFeatureEnabled('competitionCountdown', competitionId);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, new Date(startsAtIso).getTime() - Date.now()),
  );
  const [triggered, setTriggered] = useState(false);

  useEffect(() => {
    const startMs = new Date(startsAtIso).getTime();
    if (Number.isNaN(startMs)) return;

    const tick = () => {
      const diff = startMs - Date.now();
      setRemainingMs(Math.max(0, diff));
      if (diff <= 0 && !triggered) {
        setTriggered(true);
        onAutoTransitionLive();
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startsAtIso, triggered, onAutoTransitionLive]);

  if (!waitingRoomEnabled || remainingMs <= 0) return null;

  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  return (
    <div className="rounded-xl border border-emerald-500/35 bg-white dark:bg-kali-surface p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-kali-accent">
            <Clock className="h-4 w-4" />
            Competition Waiting Room · {eventName}
          </div>
          <p className="text-xs text-slate-600 dark:text-kali-muted">
            {isRegistered
              ? 'Your solo seat is confirmed. Stay on this page — the arena unlocks automatically at the server-authoritative start time.'
              : 'Review official rules and complete solo registration before the start countdown reaches zero.'}
          </p>
        </div>

        {countdownEnabled && (
          <div className="flex items-center gap-2 font-mono tabular-nums">
            {[
              { label: 'DAYS', val: String(days).padStart(2, '0') },
              { label: 'HRS', val: String(hrs).padStart(2, '0') },
              { label: 'MIN', val: String(mins).padStart(2, '0') },
              { label: 'SEC', val: String(secs).padStart(2, '0') },
            ].map((unit) => (
              <div
                key={unit.label}
                className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2.5 py-1.5 text-center min-w-[52px]"
              >
                <div className="text-sm font-bold text-slate-900 dark:text-kali-text">{unit.val}</div>
                <div className="text-[9px] tracking-wider text-slate-500 dark:text-kali-muted">
                  {unit.label}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const CyberWarEngagementPanel: React.FC<{ competitionId: number }> = ({ competitionId }) => {
  const { apiFetch, lastWsEvent } = useAuth();
  const { isFeatureEnabled } = useFeatureControls();
  const [data, setData] = useState<EngagementPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const showFeed = isFeatureEnabled('competitionActivityFeed', competitionId);
  const showMilestones = isFeatureEnabled('eventMilestones', competitionId);
  const showAchievements = isFeatureEnabled('achievementSystem', competitionId);
  const showResults = isFeatureEnabled('competitionResultsPage', competitionId);

  const loadEngagement = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<EngagementPayload>(
        `/api/cyber-war/events/${competitionId}/engagement`,
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load competition insights.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEngagement();
  }, [competitionId]);

  useEffect(() => {
    if (
      lastWsEvent &&
      (lastWsEvent.type === 'cyberwar:leaderboard' ||
        lastWsEvent.type === 'cyberwar:announcement' ||
        lastWsEvent.type === 'cyberwar:control_state') &&
      Number(lastWsEvent.competitionId) === competitionId
    ) {
      void loadEngagement();
    }
  }, [lastWsEvent, competitionId]);

  if (!showFeed && !showMilestones && !showAchievements && !showResults) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-xs text-slate-600 dark:text-kali-muted">
        Competition engagement panels (activity feed, milestones, achievements, and results summaries) are currently disabled by event administration.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-kali-text">
            Competition Insights, Milestones &amp; Results
          </h3>
          <p className="text-xs text-slate-600 dark:text-kali-muted">
            Privacy-safe live solves, server-verified achievements, event milestones, and standings summary.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadEngagement()}
          className="kali-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-kali-text hover:bg-slate-100 dark:hover:bg-kali-elevated"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Results Summary (Provisional vs Finalized) */}
      {showResults && data?.resultsSummary && (
        <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-kali-border pb-4">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-emerald-600 dark:text-kali-accent" />
              <div>
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-kali-text">
                  Competition Results &amp; Challenge Breakdown
                </h4>
                <p className="text-xs text-slate-500 dark:text-kali-muted">
                  {data.resultsSummary.totalParticipants} registered solo competitors ·{' '}
                  {data.resultsSummary.totalVerifiedSolves} verified solves across{' '}
                  {data.resultsSummary.totalChallenges} challenges
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                data.resultsSummary.status === 'finalized'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-kali-accent'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {data.resultsSummary.status === 'finalized' ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Finalized Official Results
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5" />
                  Provisional Standings ({data.resultsSummary.lifecycleState})
                </>
              )}
            </span>
          </div>

          {data.resultsSummary.mySummary && (
            <div className="grid gap-3 sm:grid-cols-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-xs">
              <div>
                <p className="text-slate-500 dark:text-kali-muted">Your Standing</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-kali-text">
                  {data.resultsSummary.mySummary.rank ? `#${data.resultsSummary.mySummary.rank}` : 'Unranked'}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-kali-muted">Verified Score / Solves</p>
                <p className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-kali-accent">
                  {data.resultsSummary.mySummary.score} pts · {data.resultsSummary.mySummary.solves} solved
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-kali-muted">Certificates</p>
                <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-kali-text">
                  {data.resultsSummary.mySummary.certificates.length > 0
                    ? `${data.resultsSummary.mySummary.certificates.length} issued`
                    : data.resultsSummary.status === 'finalized'
                      ? 'Check Profile Certificates'
                      : 'Issued after finalization'}
                </p>
              </div>
            </div>
          )}

          {data.resultsSummary.challengeStats.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-kali-text">
                Challenge Solve Completion Rates
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {data.resultsSummary.challengeStats.slice(0, 8).map((ch) => (
                  <div
                    key={ch.id}
                    className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-kali-text truncate">
                        {ch.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-kali-muted shrink-0">
                        {ch.solveCount} solves ({ch.completionPct}%)
                      </span>
                    </div>
                    <AnimatedProgressBar percent={ch.completionPct} label={`${ch.title} solve rate`} className="h-1.5" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Privacy-Safe Competition Activity Feed */}
        {showFeed && (
          <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600 dark:text-kali-accent" />
                <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-kali-text">
                  Live Competition Activity Feed
                </h4>
              </div>
              <span className="font-mono text-[10px] text-slate-500 dark:text-kali-muted">
                Privacy-Safe · No Flags or PII
              </span>
            </div>

            {!data || data.activityFeed.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-kali-muted py-4">
                No verified competition activity yet. Verified solves and organizer updates appear here automatically.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-kali-border max-h-[380px] overflow-y-auto pr-1">
                {data.activityFeed.map((item) => (
                  <div key={item.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {item.kind === 'solve' ? (
                        <Flag className="mt-0.5 h-3.5 w-3.5 text-emerald-600 dark:text-kali-accent shrink-0" />
                      ) : (
                        <Megaphone className="mt-0.5 h-3.5 w-3.5 text-amber-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-kali-text">{item.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-kali-muted">{item.detail}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 dark:text-kali-muted whitespace-nowrap shrink-0">
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Event Milestones */}
        {showMilestones && (
          <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-600 dark:text-kali-secondary" />
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-kali-text">
                Event Milestones
              </h4>
            </div>
            <ol className="space-y-3 text-xs">
              {(data?.milestones || []).map((m) => (
                <li
                  key={m.id}
                  className="flex items-start gap-3 rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset p-3"
                >
                  {m.status === 'reached' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 dark:text-kali-accent shrink-0" />
                  ) : m.status === 'active' ? (
                    <Clock className="mt-0.5 h-4 w-4 text-amber-500 shrink-0" />
                  ) : (
                    <Lock className="mt-0.5 h-4 w-4 text-slate-400 dark:text-kali-muted shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-kali-text">{m.label}</span>
                      <span className="font-mono text-[10px] uppercase text-slate-500 dark:text-kali-muted">
                        {m.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-kali-muted">{m.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {/* Server-Verified Competition Achievements */}
      {showAchievements && data && data.achievements.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-600 dark:text-kali-accent" />
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-kali-text">
                Verified Competition Achievements
              </h4>
            </div>
            <span className="font-mono text-xs text-emerald-700 dark:text-kali-accent">
              {data.achievements.filter((a) => a.earned).length}/{data.achievements.length} Earned
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.achievements.map((badge) => (
              <div
                key={badge.code}
                className={`rounded-xl border p-3.5 space-y-1.5 text-xs ${
                  badge.earned
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-kali-text">
                    {badge.title}
                  </span>
                  {badge.earned ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-kali-accent shrink-0" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-kali-muted">{badge.description}</p>
                {badge.metricLabel && (
                  <p className="font-mono text-[10px] text-emerald-700 dark:text-kali-accent">
                    {badge.metricLabel}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
