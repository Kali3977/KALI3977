import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { useDialogA11y } from '../../hooks/useDialogA11y';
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
  const discoveryPanelRef = useRef<HTMLDivElement | null>(null);
  const discoveryCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogA11y(discoveryPanelRef, {
    open: Boolean(openDiscovery),
    onClose: () => setOpenDiscovery(null),
    closeOnEscape: true,
    initialFocusRef: discoveryCloseBtnRef,
  });

  // Lock background page scroll while the technical brief modal is open
  useEffect(() => {
    if (!openDiscovery || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [openDiscovery]);

  // Rotate cybersecurity discovery gently every 28s while modal is closed
  useEffect(() => {
    if (openDiscovery) return;
    const id = window.setInterval(() => {
      setDiscoveryIdx((prev) => (prev + 1) % CYBER_DISCOVERIES.length);
    }, 28_000);
    return () => window.clearInterval(id);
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

  const cellBase =
    'bg-kali-surface p-5 sm:p-6 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kali-accent';

  return (
    <section
      data-testid="home-hero-section"
      aria-labelledby="home-welcome-heading"
      className="space-y-8"
    >
      {/* Open Editorial Hero — rests directly on page background, zero wrapping card */}
      <div className="pt-2 sm:pt-4 pb-2 flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-4 min-w-0 max-w-3xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-kali-accent font-medium">
            Kali3977 · Practical Cybersecurity Workspace
          </p>
          <h1
            id="home-welcome-heading"
            className="font-display text-[2.5rem] sm:text-[3.5rem] lg:text-[4.25rem] font-bold tracking-[-0.04em] text-kali-text leading-[0.98] [text-wrap:balance]"
          >
            {authenticated ? `Welcome back, ${displayName}.` : 'Learn security by doing.'}
          </h1>
          <p className="text-[15px] sm:text-base text-kali-muted leading-relaxed max-w-2xl">
            Build practical offensive and defensive instincts through guided Linux labs, interactive Capture The Flag puzzles, and live competitions—from first command to real incident triage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {topContinueItem && (
            <button
              type="button"
              data-testid="home-quick-resume"
              onClick={() => onResumeContinue(topContinueItem)}
              className="inline-flex items-center gap-2 rounded-[2px] border border-kali-accent/50 bg-kali-accent/10 px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-accent hover:bg-kali-accent/18 transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[190px] truncate normal-case tracking-normal font-sans text-xs font-semibold">
                Resume: {topContinueItem.title}
              </span>
            </button>
          )}
          <MagneticButton
            type="button"
            onClick={() => onNavigate('ctf')}
            className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-kali-accent px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-kali-accent-ink hover:bg-kali-accent-hover whitespace-nowrap min-h-[42px] cursor-pointer"
          >
            <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Explore CTF Arena
          </MagneticButton>
          <button
            type="button"
            onClick={onOpenTerminal}
            className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-kali-border-strong bg-kali-surface px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-kali-text hover:bg-kali-elevated transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
          >
            <Terminal className="h-3.5 w-3.5 shrink-0 text-kali-accent" aria-hidden="true" />
            Kali Terminal
          </button>
        </div>
      </div>

      {/* 4-Column Hairline Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-kali-border gap-px bg-kali-border">
        <div className="bg-kali-bg px-4 sm:px-5 py-4 space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
            01 · XP Earned
          </div>
          <div className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.03em] text-kali-text tabular-nums leading-none">
            {personalProgress.xp.toLocaleString()}
          </div>
          <div className="font-mono text-[11px] text-kali-accent tabular-nums">
            Level {personalProgress.level} · {evolution.stage.name}
          </div>
        </div>

        <div className="bg-kali-bg px-4 sm:px-5 py-4 space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
            02 · Flags Solved
          </div>
          <div className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.03em] text-kali-text tabular-nums leading-none">
            {personalProgress.challengesCompleted}
            <span className="text-base font-normal text-kali-muted">
              /{personalProgress.totalChallenges}
            </span>
          </div>
          <div className="font-mono text-[11px] text-kali-muted tabular-nums">
            {personalProgress.skillsExplored} domains active
          </div>
        </div>

        <div className="bg-kali-bg px-4 sm:px-5 py-4 space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
            03 · Learning Path
          </div>
          <div className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.03em] text-kali-text tabular-nums leading-none">
            {personalProgress.learningProgressPct}%
          </div>
          <div className="font-mono text-[11px] text-kali-muted tabular-nums">
            {completedLabsCount} labs verified
          </div>
        </div>

        <div className="bg-kali-bg px-4 sm:px-5 py-4 space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
            04 · Daily Streak
          </div>
          <div
            data-testid="home-streak-counter"
            className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.03em] text-kali-text tabular-nums leading-none inline-flex items-baseline gap-1.5"
          >
            <Flame className="h-4 w-4 text-kali-accent self-center shrink-0" aria-hidden="true" />
            <span>{personalProgress.dailyStreak}</span>
            <span className="font-mono text-xs font-normal text-kali-muted">days</span>
          </div>
          <div className="font-mono text-[11px] text-kali-muted tabular-nums">
            {achievementsData.earnedCount}/{achievementsData.totalCount} badges unlocked
          </div>
        </div>
      </div>

      {/* =====================================================================
          SEAMLESS 1px SHARED-HAIRLINE BENTO MATRIX (5 Real-Data Panels)
          Zero nested rounded boxes — flat cells separated only by 1px rules.
      ====================================================================== */}
      <div className="border border-kali-border gap-px bg-kali-border grid grid-cols-1 lg:grid-cols-12">
        {/* 01. PERSONAL PROGRESS (5 cols) */}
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
          className={`${cellBase} lg:col-span-5 cursor-pointer flex flex-col justify-between gap-6 hover:bg-kali-elevated/65`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-kali-border">
              <div className="space-y-0.5 min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
                  01 · Analytics
                </div>
                <h2 className="font-display text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-kali-text flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 shrink-0 text-kali-accent" aria-hidden="true" />
                  <span>Personal Progress</span>
                </h2>
              </div>
              <span className="font-mono text-[11px] text-kali-accent tabular-nums shrink-0 mt-1">
                {Math.round(personalProgress.levelProgressPct)}% to next Lv
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-3xl font-bold tracking-[-0.03em] text-kali-text tabular-nums">
                  {personalProgress.xp.toLocaleString()}
                  <span className="ml-1.5 font-mono text-xs font-medium text-kali-accent">XP</span>
                </span>
                <span className="font-mono text-[11px] text-kali-muted tabular-nums">
                  Lv. {personalProgress.level} · {evolution.stage.name}
                </span>
              </div>

              <div className="h-1 w-full bg-kali-border overflow-hidden">
                <div
                  className="h-full bg-kali-accent transition-all duration-500"
                  style={{ width: `${Math.max(3, personalProgress.levelProgressPct)}%` }}
                />
              </div>
            </div>

            <dl className="grid grid-cols-3 divide-x divide-kali-border pt-1">
              <div className="pr-3">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-kali-muted">Flags</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-kali-text tabular-nums">
                  {personalProgress.challengesCompleted}/{personalProgress.totalChallenges}
                </dd>
              </div>
              <div className="px-3">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-kali-muted">Learning</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-kali-text tabular-nums">
                  {personalProgress.learningProgressPct}%
                </dd>
              </div>
              <div className="pl-3">
                <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-kali-muted">Domains</dt>
                <dd className="mt-1 font-mono text-base font-semibold text-kali-text tabular-nums">
                  {personalProgress.skillsExplored}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-kali-border text-xs">
            <span className="truncate text-kali-muted">
              Next:{' '}
              <strong className="font-medium text-kali-text">
                {personalProgress.nextMilestoneTitle}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-kali-accent shrink-0">
              View <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </article>

        {/* 02. LIVE LEADERBOARD (4 cols) */}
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
          className={`${cellBase} lg:col-span-4 cursor-pointer flex flex-col justify-between gap-5 hover:bg-kali-elevated/65`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-kali-border">
              <div className="space-y-0.5 min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
                  02 · Rankings
                </div>
                <h2 className="font-display text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-kali-text flex items-center gap-2">
                  <Trophy className="h-4 w-4 shrink-0 text-kali-accent" aria-hidden="true" />
                  <span>Leaderboard</span>
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-kali-accent shrink-0 mt-1">
                {leaderboardData.hasLiveData ? 'Live' : 'Arena'}
              </span>
            </div>

            {leaderboardData.rows.length === 0 ? (
              <p className="text-xs text-kali-muted leading-relaxed py-4">
                No ranked scores recorded yet. Solve your first CTF challenge to claim #1.
              </p>
            ) : (
              <ul className="divide-y divide-kali-border">
                {leaderboardData.rows.map((row) => (
                  <li
                    key={`${row.rank}-${row.publicName}`}
                    className={`flex items-center justify-between gap-3 py-2.5 text-xs ${
                      row.isCurrentUser ? 'text-kali-accent font-semibold' : 'text-kali-text'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono text-[11px] font-semibold w-6 shrink-0 tabular-nums ${
                          row.rank === 1 ? 'text-kali-accent' : 'text-kali-muted'
                        }`}
                      >
                        {String(row.rank).padStart(2, '0')}
                      </span>
                      <span className="truncate font-medium">{row.publicName}</span>
                    </div>
                    <span className="font-mono text-xs font-medium text-kali-text tabular-nums shrink-0">
                      {row.score.toLocaleString()} <span className="text-kali-muted">XP</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-kali-border text-xs">
            <span className="font-mono text-[11px] text-kali-muted truncate">
              {leaderboardData.updatedLabel}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-kali-accent shrink-0">
              Rankings <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </article>

        {/* 03. SECURITY DISCOVERY (3 cols) */}
        <article
          data-testid="floating-card-discovery"
          className={`${cellBase} lg:col-span-3 flex flex-col justify-between gap-5`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-kali-border">
              <div className="space-y-0.5 min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
                  03 · Brief {String(discoveryIdx + 1).padStart(2, '0')}/{CYBER_DISCOVERIES.length}
                </div>
                <h2 className="font-display text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-kali-text flex items-center gap-2">
                  <Compass className="h-4 w-4 shrink-0 text-kali-accent" aria-hidden="true" />
                  <span>Discovery</span>
                </h2>
              </div>
              <div className="flex items-center border border-kali-border shrink-0">
                <button
                  type="button"
                  aria-label="Previous cybersecurity discovery"
                  onClick={() =>
                    setDiscoveryIdx(
                      (prev) => (prev - 1 + CYBER_DISCOVERIES.length) % CYBER_DISCOVERIES.length,
                    )
                  }
                  className="p-1.5 text-kali-muted hover:text-kali-text hover:bg-kali-elevated transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next cybersecurity discovery"
                  onClick={() =>
                    setDiscoveryIdx((prev) => (prev + 1) % CYBER_DISCOVERIES.length)
                  }
                  className="border-l border-kali-border p-1.5 text-kali-muted hover:text-kali-text hover:bg-kali-elevated transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="open-discovery-modal"
              onClick={() => setOpenDiscovery(activeDiscovery)}
              className="block w-full text-left group space-y-2 cursor-pointer"
            >
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-kali-accent">
                {activeDiscovery.category}
              </div>
              <div className="font-display text-base font-semibold tracking-[-0.015em] text-kali-text group-hover:text-kali-accent transition-colors leading-snug">
                {activeDiscovery.title}
              </div>
              <p className="text-[13px] text-kali-muted leading-relaxed line-clamp-4">
                {activeDiscovery.summary}
              </p>
            </button>
          </div>

          <button
            type="button"
            data-testid="read-discovery-brief-btn"
            onClick={() => setOpenDiscovery(activeDiscovery)}
            className="flex items-center justify-between pt-3 border-t border-kali-border font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-kali-accent hover:opacity-80 w-full cursor-pointer"
          >
            <span>Read technical brief</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </article>

        {/* 04. ACHIEVEMENTS (6 cols) */}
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
          className={`${cellBase} lg:col-span-6 cursor-pointer space-y-4 hover:bg-kali-elevated/65`}
        >
          <div className="space-y-3 pb-3 border-b border-kali-border">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
                  04 · Milestones
                </div>
                <h2 className="font-display text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-kali-text flex items-center gap-2">
                  <Award className="h-4 w-4 shrink-0 text-kali-accent" aria-hidden="true" />
                  <span>Achievements</span>
                </h2>
              </div>
              <span className="font-mono text-[11px] text-kali-muted tabular-nums shrink-0 mt-1">
                {achievementsData.earnedCount}/{achievementsData.totalCount} unlocked
              </span>
            </div>
            {achievementsData.totalCount > 0 && (
              <div className="h-1 w-full bg-kali-border overflow-hidden">
                <div
                  className="h-full bg-kali-accent transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.round((achievementsData.earnedCount / achievementsData.totalCount) * 100))}%`,
                  }}
                />
              </div>
            )}
          </div>

          {achievementsData.items.length === 0 ? (
            <p className="text-xs text-kali-muted">
              Complete challenges and labs to unlock verified badges and XP bonuses.
            </p>
          ) : (
            <ul className="divide-y divide-kali-border">
              {achievementsData.items.map((badge) => (
                <li
                  key={badge.id}
                  className="flex items-center justify-between gap-4 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-kali-text truncate">
                      {badge.title}
                    </div>
                    <div className="text-[11px] text-kali-muted truncate">
                      {badge.earned ? 'Unlocked' : badge.description || badge.category}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-medium shrink-0 tabular-nums ${
                      badge.earned ? 'text-kali-accent' : 'text-kali-muted'
                    }`}
                  >
                    {badge.earned ? 'EARNED' : `+${badge.xpBonus} XP`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        {/* 05. RECENT ACTIVITY (6 cols) */}
        <article
          data-testid="floating-card-activity"
          className={`${cellBase} lg:col-span-6 space-y-4`}
        >
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-kali-border">
            <div className="space-y-0.5 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
                05 · Feed
              </div>
              <h2 className="font-display text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-kali-text flex items-center gap-2">
                <Activity className="h-4 w-4 shrink-0 text-kali-accent" aria-hidden="true" />
                <span>Recent Activity</span>
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-kali-muted shrink-0 mt-1">
              Updates
            </span>
          </div>

          {activityItems.length === 0 ? (
            <p className="text-xs text-kali-muted">
              Competitions, verified CTF flag solves, and squad updates appear here as they happen.
            </p>
          ) : (
            <ul className="divide-y divide-kali-border">
              {activityItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    data-testid={`activity-row-${item.id}`}
                    onClick={() => onNavigate(item.targetSection)}
                    className="group flex w-full items-center justify-between gap-4 py-2.5 text-left text-xs hover:text-kali-accent transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kali-accent"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-kali-text group-hover:text-kali-accent truncate transition-colors">
                        {item.headline}
                      </div>
                      <div className="font-mono text-[11px] text-kali-muted truncate">
                        {item.detail}
                      </div>
                    </div>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-kali-muted group-hover:text-kali-accent transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>

      {/* =====================================================================
          CYBERSECURITY DISCOVERY TECHNICAL BRIEF MODAL (PORTALED TO BODY)
      ====================================================================== */}
      {openDiscovery &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="discovery-detail-modal"
            role="presentation"
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-3 sm:p-5 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpenDiscovery(null);
            }}
          >
            <div
              ref={discoveryPanelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="discovery-modal-title"
              className="kali-modal-enter flex w-full max-w-2xl max-h-[88dvh] flex-col overflow-hidden rounded-[2px] border border-kali-border-strong bg-kali-surface text-kali-text shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sticky header */}
              <div className="flex items-start justify-between gap-4 border-b border-kali-border px-5 py-4 sm:px-6 shrink-0">
                <div className="space-y-1 min-w-0">
                  <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-kali-accent font-medium">
                    Technical Brief · {openDiscovery.category} · {String(discoveryIdx + 1).padStart(2, '0')}/{CYBER_DISCOVERIES.length}
                  </div>
                  <h2
                    id="discovery-modal-title"
                    className="font-display text-xl sm:text-2xl font-bold tracking-[-0.03em] text-kali-text leading-tight"
                  >
                    {openDiscovery.title}
                  </h2>
                </div>
                <button
                  ref={discoveryCloseBtnRef}
                  type="button"
                  data-testid="discovery-modal-close-btn"
                  onClick={() => setOpenDiscovery(null)}
                  aria-label="Close technical brief"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border border-kali-border bg-kali-inset text-kali-muted hover:text-kali-text hover:border-kali-border-strong transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Scrollable technical brief body */}
              <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5 text-sm">
                <p className="text-[15px] font-medium text-kali-text leading-relaxed">
                  {openDiscovery.summary}
                </p>

                {/* Beginner-friendly explanation */}
                <div className="border-y border-kali-border bg-kali-inset/50 px-4 py-3.5 space-y-1.5">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-kali-accent">
                    Plain-English Guide
                  </h3>
                  <p className="text-sm text-kali-muted leading-relaxed">
                    {openDiscovery.beginnerExplanation}
                  </p>
                </div>

                {/* How it works */}
                <div className="space-y-1.5">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-kali-muted">
                    How It Works
                  </h3>
                  <p className="text-sm text-kali-text/90 leading-relaxed">
                    {openDiscovery.explanation}
                  </p>
                </div>

                {/* Practical applications */}
                <div className="space-y-2">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-kali-muted">
                    Practical Cybersecurity Applications
                  </h3>
                  <ul className="space-y-1.5 list-disc pl-5 text-sm text-kali-text/90 leading-relaxed">
                    {openDiscovery.practicalApplications.map((app) => (
                      <li key={app}>{app}</li>
                    ))}
                  </ul>
                </div>

                {/* Key protocols & concepts */}
                <div className="space-y-2">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-kali-muted">
                    Key Protocols &amp; Concepts
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {openDiscovery.keyConcepts.map((concept) => (
                      <span
                        key={concept}
                        className="rounded-[2px] border border-kali-border bg-kali-inset px-2.5 py-1 font-mono text-[11px] text-kali-text"
                      >
                        {concept}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Useful example */}
                <div className="space-y-2">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-kali-muted">
                    {openDiscovery.example.label}
                  </h3>
                  <pre className="overflow-x-auto rounded-[2px] border border-kali-border bg-kali-inset p-3.5 font-mono text-xs leading-relaxed text-kali-text">
                    <code>{openDiscovery.example.code}</code>
                  </pre>
                  <p className="text-xs text-kali-muted leading-relaxed">
                    {openDiscovery.example.explanation}
                  </p>
                </div>

                {/* Real-world impact */}
                <div className="space-y-1.5">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-kali-muted">
                    Real-World Security Impact
                  </h3>
                  <p className="text-sm text-kali-text/90 leading-relaxed">
                    {openDiscovery.realWorldImpact}
                  </p>
                </div>

                {/* Defensive takeaway */}
                <div className="rounded-[2px] border border-kali-accent/35 bg-kali-accent/[0.06] p-4 space-y-1">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-kali-accent">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Defensive Takeaway
                  </div>
                  <p className="text-xs text-kali-text leading-relaxed">
                    {openDiscovery.defenseTakeaway}
                  </p>
                </div>
              </div>

              {/* Sticky footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-kali-border px-5 py-3.5 sm:px-6 bg-kali-surface shrink-0">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="discovery-modal-back-btn"
                    onClick={() => setOpenDiscovery(null)}
                    className="inline-flex items-center gap-1 rounded-[2px] border border-kali-border bg-kali-elevated px-3 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-kali-text hover:border-kali-border-strong transition-colors cursor-pointer"
                  >
                    Back to Dashboard
                  </button>
                  <button
                    type="button"
                    data-testid="discovery-modal-prev-btn"
                    onClick={() => {
                      const nextIdx =
                        (discoveryIdx - 1 + CYBER_DISCOVERIES.length) % CYBER_DISCOVERIES.length;
                      setDiscoveryIdx(nextIdx);
                      setOpenDiscovery(getCyberDiscoveryByIndex(nextIdx));
                    }}
                    aria-label="Previous technical brief"
                    className="inline-flex items-center gap-1 rounded-[2px] border border-kali-border px-2.5 py-2 font-mono text-[11px] font-medium text-kali-muted hover:text-kali-text hover:bg-kali-elevated transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>
                  <button
                    type="button"
                    data-testid="discovery-modal-next-btn"
                    onClick={() => {
                      const nextIdx = (discoveryIdx + 1) % CYBER_DISCOVERIES.length;
                      setDiscoveryIdx(nextIdx);
                      setOpenDiscovery(getCyberDiscoveryByIndex(nextIdx));
                    }}
                    aria-label="Next technical brief"
                    className="inline-flex items-center gap-1 rounded-[2px] border border-kali-border px-2.5 py-2 font-mono text-[11px] font-medium text-kali-muted hover:text-kali-text hover:bg-kali-elevated transition-colors cursor-pointer"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="discovery-modal-cta-btn"
                  onClick={() => {
                    const target = openDiscovery.relatedSection;
                    setOpenDiscovery(null);
                    onNavigate(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[2px] bg-kali-accent px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-accent-ink hover:bg-kali-accent-hover transition-colors cursor-pointer"
                >
                  {openDiscovery.relatedActionLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
};

export default HackerMascotDashboard;
