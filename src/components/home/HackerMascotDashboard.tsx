import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flag,
  Flame,
  Play,
  ShieldCheck,
  Terminal,
  Trophy,
  X,
} from 'lucide-react';
import type { NavSection } from '../../types/kali';
import type { HudFeedPayload } from '../dashboard/DashboardHudWidgets';
import type { ResolvedEvolutionProgress } from '../../lib/domain/character-evolution';
import type { NormalizedCompetitionItem } from '../../lib/domain/ctf-home';
import type { UnifiedContinueItem } from '../../lib/domain/dashboard-home';
import {
  CYBER_DISCOVERIES,
  buildAchievementsCardData,
  buildLeaderboardCardData,
  buildPersonalProgressCardData,
  buildPlatformActivityCardData,
  getCyberDiscoveryByIndex,
  type CyberDiscoveryItem,
} from '../../lib/mascot3d/mascotState';
import { MagneticButton } from './InteractiveMotionPrimitives';

export interface HackerMascotDashboardProps {
  authenticated: boolean;
  displayName: string;
  liveXp: number;
  playerLevel: number;
  levelProgressPct: number;
  streakCount: number;
  solvedChallengesCount: number;
  totalChallengesCount: number;
  completedLabsCount: number;
  challenges: Array<{ solved?: boolean; category?: string; normalizedCategory?: string }>;
  competitions: NormalizedCompetitionItem[];
  hudFeed: HudFeedPayload | null;
  evolution: ResolvedEvolutionProgress;
  topContinueItem: UnifiedContinueItem | null;
  onNavigate: (section: NavSection) => void;
  onOpenTerminal: () => void;
  onResumeContinue: (item: UnifiedContinueItem) => void;
}

/**
 * Band 1 Home Dashboard Overview:
 * Clean editorial hero command header + 5 real-data interactive dashboard cards
 * (Personal Progress, Live Leaderboard, Security Discovery, Achievements, Platform Activity).
 */
export const HackerMascotDashboard: React.FC<HackerMascotDashboardProps> = ({
  authenticated,
  displayName,
  liveXp,
  playerLevel,
  levelProgressPct,
  streakCount,
  solvedChallengesCount,
  totalChallengesCount,
  completedLabsCount,
  challenges,
  competitions,
  hudFeed,
  evolution,
  topContinueItem,
  onNavigate,
  onOpenTerminal,
  onResumeContinue,
}) => {
  const [discoveryIdx, setDiscoveryIdx] = useState<number>(0);
  const [openDiscovery, setOpenDiscovery] = useState<CyberDiscoveryItem | null>(null);

  // Rotate cybersecurity discovery gently every 28s while modal is closed
  useEffect(() => {
    if (openDiscovery) return;
    const id = window.setInterval(() => {
      setDiscoveryIdx((prev) => (prev + 1) % CYBER_DISCOVERIES.length);
    }, 28_000);
    return () => window.clearInterval(id);
  }, [openDiscovery]);

  // Escape closes discovery modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openDiscovery) {
        setOpenDiscovery(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDiscovery]);

  const activeDiscovery = useMemo(
    () => getCyberDiscoveryByIndex(discoveryIdx),
    [discoveryIdx],
  );

  // Strictly real-data dashboard cards (zero fabricated rankings or stats)
  const leaderboardData = useMemo(() => buildLeaderboardCardData(hudFeed, 4), [hudFeed]);

  const personalProgress = useMemo(
    () =>
      buildPersonalProgressCardData({
        authenticated,
        displayName,
        xp: liveXp,
        level: playerLevel,
        levelProgressPct,
        dailyStreak: streakCount,
        solvedChallengesCount,
        totalChallengesCount,
        completedLabsCount,
        challenges,
        courses: hudFeed?.courses,
        achievementCatalog: hudFeed?.achievementCatalog,
        evolution,
      }),
    [
      authenticated,
      displayName,
      liveXp,
      playerLevel,
      levelProgressPct,
      streakCount,
      solvedChallengesCount,
      totalChallengesCount,
      completedLabsCount,
      challenges,
      hudFeed?.courses,
      hudFeed?.achievementCatalog,
      evolution,
    ],
  );

  const achievementsData = useMemo(
    () => buildAchievementsCardData(hudFeed?.achievementCatalog, 3),
    [hudFeed?.achievementCatalog],
  );

  const activityItems = useMemo(
    () =>
      buildPlatformActivityCardData({
        competitions,
        recentFlagSolves: hudFeed?.recentFlagSolves,
        squads: hudFeed?.squads,
        limit: 3,
      }),
    [competitions, hudFeed?.recentFlagSolves, hudFeed?.squads],
  );

  const cardSurface =
    'rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-elevated/55 p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm hover:border-emerald-500/50 dark:hover:border-kali-accent/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:focus-visible:ring-kali-accent';

  return (
    <section
      data-testid="home-hero-section"
      aria-labelledby="home-welcome-heading"
      className="kali-hero-atmosphere rounded-2xl border border-slate-200 dark:border-kali-border bg-white/95 dark:bg-kali-surface/95 p-5 sm:p-7 shadow-sm space-y-6"
    >
      {/* Clean Command Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between pb-5 border-b border-slate-200/80 dark:border-kali-border">
        <div className="space-y-1.5 min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-700 dark:text-kali-accent">
            Kali3977 Security Platform
          </p>
          <h1
            id="home-welcome-heading"
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]"
          >
            {authenticated ? `Welcome back, ${displayName}` : 'Learn. Hack. Compete.'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
            Master offensive and defensive security through real CTF challenges, hands-on Linux labs, and live competitions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {topContinueItem && (
            <button
              type="button"
              data-testid="home-quick-resume"
              onClick={() => onResumeContinue(topContinueItem)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-kali-accent/35 bg-emerald-50/80 dark:bg-kali-accent/10 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-kali-accent hover:bg-emerald-100 dark:hover:bg-kali-accent/20 transition-colors whitespace-nowrap min-h-[42px]"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[180px] truncate">Resume: {topContinueItem.title}</span>
            </button>
          )}
          <MagneticButton
            type="button"
            onClick={() => onNavigate('ctf')}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-2.5 text-sm font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 dark:hover:bg-kali-accent-hover whitespace-nowrap min-h-[42px]"
          >
            <Flag className="h-4 w-4 shrink-0" />
            Explore CTF Arena
          </MagneticButton>
          <button
            type="button"
            onClick={onOpenTerminal}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-elevated px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-border transition-colors whitespace-nowrap min-h-[42px]"
          >
            <Terminal className="h-4 w-4 shrink-0 text-emerald-600 dark:text-kali-accent" />
            Kali Terminal
          </button>
        </div>
      </div>

      {/* =====================================================================
          PRIMARY BENTO ROW: PERSONAL PROGRESS · LIVE LEADERBOARD · DISCOVERY
      ====================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* PERSONAL PROGRESS (5 cols) */}
        <article
          data-testid="floating-card-progress"
          onClick={() => onNavigate('analytics')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigate('analytics');
            }
          }}
          role="button"
          tabIndex={0}
          className={`${cardSurface} lg:col-span-5 cursor-pointer flex flex-col justify-between gap-4`}
        >
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-kali-border/80">
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-kali-accent" />
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
                  Personal Progress
                </h2>
              </div>
              <span className="font-mono text-xs font-bold text-emerald-700 dark:text-kali-accent shrink-0 tabular-nums">
                Lv. {personalProgress.level} · {evolution.stage.name}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {personalProgress.xp.toLocaleString()}{' '}
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-kali-accent">
                  XP
                </span>
              </div>
              <span
                data-testid="home-streak-counter"
                className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums"
              >
                <Flame className="h-3.5 w-3.5" />
                {personalProgress.dailyStreak}d streak
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-kali-inset">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-kali-accent transition-all duration-500"
                style={{ width: `${Math.max(4, personalProgress.levelProgressPct)}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="rounded-lg bg-slate-50 dark:bg-kali-inset/80 px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Flags</div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {personalProgress.challengesCompleted}/{personalProgress.totalChallenges}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-kali-inset/80 px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Learning</div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {personalProgress.learningProgressPct}%
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-kali-inset/80 px-3 py-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Skills</div>
                <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {personalProgress.skillsExplored}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-kali-border/80 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">
              Next milestone:{' '}
              <strong className="font-semibold text-slate-800 dark:text-slate-200">
                {personalProgress.nextMilestoneTitle}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-kali-accent shrink-0">
              Analytics <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </article>

        {/* LIVE LEADERBOARD (4 cols) */}
        <article
          data-testid="floating-card-leaderboard"
          onClick={() => onNavigate('arena')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigate('arena');
            }
          }}
          role="button"
          tabIndex={0}
          className={`${cardSurface} lg:col-span-4 cursor-pointer flex flex-col justify-between gap-3`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-kali-border/80">
              <div className="flex items-center gap-2 min-w-0">
                <Trophy className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" />
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
                  Live Leaderboard
                </h2>
              </div>
              <span className="font-mono text-[11px] text-emerald-700 dark:text-kali-accent shrink-0">
                {leaderboardData.hasLiveData ? 'Synced' : 'Arena'}
              </span>
            </div>

            {leaderboardData.rows.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed py-4">
                No ranked scores recorded yet. Solve your first CTF challenge to claim #1.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {leaderboardData.rows.map((row) => (
                  <li
                    key={`${row.rank}-${row.publicName}`}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs ${
                      row.isCurrentUser
                        ? 'bg-emerald-50 dark:bg-kali-accent/15 text-emerald-950 dark:text-white font-semibold'
                        : 'bg-slate-50 dark:bg-kali-inset/80 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-mono text-xs font-bold w-6 shrink-0 ${
                          row.rank === 1
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        #{row.rank}
                      </span>
                      <span className="truncate font-medium">{row.publicName}</span>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-700 dark:text-kali-accent tabular-nums shrink-0">
                      {row.score.toLocaleString()} XP
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-kali-border/80">
            <span className="truncate">{leaderboardData.updatedLabel}</span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-kali-accent shrink-0">
              Full Rankings <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </article>

        {/* SECURITY DISCOVERY (3 cols) */}
        <article
          data-testid="floating-card-discovery"
          className={`${cardSurface} lg:col-span-3 flex flex-col justify-between gap-3`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-kali-border/80">
              <div className="flex items-center gap-2 min-w-0">
                <Compass className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
                  Security Discovery
                </h2>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  aria-label="Previous cybersecurity discovery"
                  onClick={() =>
                    setDiscoveryIdx(
                      (prev) => (prev - 1 + CYBER_DISCOVERIES.length) % CYBER_DISCOVERIES.length,
                    )
                  }
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-kali-elevated"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Next cybersecurity discovery"
                  onClick={() =>
                    setDiscoveryIdx((prev) => (prev + 1) % CYBER_DISCOVERIES.length)
                  }
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-kali-elevated"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="open-discovery-modal"
              onClick={() => setOpenDiscovery(activeDiscovery)}
              className="block w-full text-left group space-y-1.5"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                {activeDiscovery.category} · {discoveryIdx + 1}/{CYBER_DISCOVERIES.length}
              </div>
              <div className="font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-kali-accent transition-colors leading-snug">
                {activeDiscovery.title}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                {activeDiscovery.summary}
              </p>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOpenDiscovery(activeDiscovery)}
            className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-kali-border/80 text-xs font-semibold text-emerald-700 dark:text-kali-accent hover:opacity-85 w-full"
          >
            <span>Read technical brief</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </article>
      </div>

      {/* =====================================================================
          SECONDARY ROW: ACHIEVEMENTS · PLATFORM ACTIVITY
      ====================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* ACHIEVEMENTS */}
        <article
          data-testid="floating-card-achievements"
          onClick={() => onNavigate('profile')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigate('profile');
            }
          }}
          role="button"
          tabIndex={0}
          className={`${cardSurface} cursor-pointer space-y-3`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-kali-border/80">
            <div className="flex items-center gap-2 min-w-0">
              <Award className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" />
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
                Achievements
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {achievementsData.earnedCount}/{achievementsData.totalCount} unlocked
            </span>
          </div>

          {achievementsData.items.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Complete challenges and labs to unlock verified badges and XP bonuses.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {achievementsData.items.map((badge) => (
                <li
                  key={badge.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-kali-inset/80 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {badge.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {badge.earned ? 'Unlocked' : badge.description || badge.category}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-bold shrink-0 ${
                      badge.earned
                        ? 'text-emerald-700 dark:text-kali-accent'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {badge.earned ? 'EARNED' : `+${badge.xpBonus} XP`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* PLATFORM ACTIVITY */}
        <article
          data-testid="floating-card-activity"
          onClick={() => onNavigate(activityItems[0]?.targetSection || 'tournaments')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigate(activityItems[0]?.targetSection || 'tournaments');
            }
          }}
          role="button"
          tabIndex={0}
          className={`${cardSurface} cursor-pointer space-y-3`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-kali-border/80">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="h-4 w-4 shrink-0 text-emerald-600 dark:text-kali-accent" />
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
                Platform Activity
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              Live Feed
            </span>
          </div>

          {activityItems.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Competitions, verified CTF flag solves, and squad updates appear here as they happen.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {activityItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-kali-inset/80 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.headline}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.detail}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      {/* =====================================================================
          CYBERSECURITY DISCOVERY EXPLANATION MODAL
      ====================================================================== */}
      {openDiscovery && (
        <div
          data-testid="discovery-detail-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discovery-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setOpenDiscovery(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 shadow-xl space-y-4 kali-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="font-mono text-[11px] uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                  Cybersecurity Discovery · {openDiscovery.category}
                </div>
                <h2
                  id="discovery-modal-title"
                  className="font-display text-xl font-bold text-slate-900 dark:text-white"
                >
                  {openDiscovery.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenDiscovery(null)}
                aria-label="Close discovery explanation"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-kali-elevated"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
              {openDiscovery.summary}
            </p>

            <div className="space-y-3 border-t border-slate-200 dark:border-kali-border pt-3 text-sm">
              <div>
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  How It Works
                </h3>
                <p className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {openDiscovery.explanation}
                </p>
              </div>

              <div>
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Real-World Security Impact
                </h3>
                <p className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {openDiscovery.realWorldImpact}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200/80 dark:border-kali-accent/30 bg-emerald-50/60 dark:bg-kali-accent/10 p-3">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-kali-accent">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Defensive Takeaway
                </div>
                <p className="mt-1 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                  {openDiscovery.defenseTakeaway}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-kali-border">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx =
                      (discoveryIdx - 1 + CYBER_DISCOVERIES.length) % CYBER_DISCOVERIES.length;
                    setDiscoveryIdx(nextIdx);
                    setOpenDiscovery(getCyberDiscoveryByIndex(nextIdx));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-kali-border px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-elevated"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (discoveryIdx + 1) % CYBER_DISCOVERIES.length;
                    setDiscoveryIdx(nextIdx);
                    setOpenDiscovery(getCyberDiscoveryByIndex(nextIdx));
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-kali-border px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-elevated"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const target = openDiscovery.relatedSection;
                  setOpenDiscovery(null);
                  onNavigate(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-2 text-xs font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 dark:hover:bg-kali-accent-hover transition-colors"
              >
                {openDiscovery.relatedActionLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default HackerMascotDashboard;
