import React from 'react';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Flag,
  Flame,
  FlaskConical,
  GripVertical,
  Lock,
  Palette,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  Terminal,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import type { NavSection } from '../../types/kali';
import type {
  CharacterCosmeticAsset,
  DragonColorConfig,
  ResolvedEvolutionProgress,
} from '../../lib/domain/character-evolution';
import {
  getWidgetCatalogItem,
  type DashboardThemeSpec,
  type DashboardWidgetId,
  type DashboardWidgetPlacement,
  type DashboardWidgetSize,
} from '../../lib/domain/dashboard-hud';

export interface HudFeedPayload {
  leaderboard: Array<{
    rank: number;
    id: number;
    username: string;
    displayName: string;
    xp: number;
    level: number;
    ctfPoints: number;
    dailyStreak: number;
    isCurrentUser: boolean;
  }>;
  courses?: Array<{
    id: number;
    slug: string;
    stage: number;
    subjectArea: string;
    title: string;
    difficulty: string;
    estimatedMinutes: number;
    totalLessons?: number;
    completedLessons: number;
  }>;
  labs?: Array<{
    id: number;
    slug: string;
    category: string;
    title: string;
    difficulty: string;
    timeLimitMinutes: number;
    runnerRequired: boolean;
    xpReward: number;
  }>;
  runnerConnected?: boolean;
  labSessions?: Array<{
    id: number;
    labId: number;
    labTitle: string;
    labCategory: string;
    labDifficulty: string;
    status: string;
    verified: boolean;
    startedAt: string;
  }>;
  booksCount?: number;
  userRank?: number | null;
  activeMissions: Array<{
    id: number;
    slug: string;
    title: string;
    missionType: string;
    difficulty: string;
    xpReward: number;
    categorySlug: string;
    status: string;
  }>;
  recentFlagSolves: Array<{
    id: number;
    challengeId: number;
    challengeTitle: string;
    category: string;
    pointsAwarded: number;
    solverName: string;
    solvedAt: string;
  }>;
  featuredChallenges: Array<{
    id: number;
    slug: string;
    title: string;
    category: string;
    difficulty: string;
    currentPoints: number;
    solveCount: number;
  }>;
  rawOps: {
    platformReportsTotal: number;
    platformValidReports: number;
    playerReports: Array<{
      id: number;
      reportCode: string;
      title: string;
      targetName: string;
      status: string;
      severity: string;
      cvss4Score: number | null;
      pointsAwarded: number;
      createdAt: string;
    }>;
  };
  achievementCatalog: Array<{
    id: number;
    code: string;
    title: string;
    description: string;
    category: string;
    xpBonus: number;
    earned: boolean;
    earnedViaXp?: boolean;
    adminUnlocked?: boolean;
    accessState?: 'xp_unlocked' | 'admin_unlocked' | 'locked';
  }>;
  notifications: Array<{
    id: number;
    type: string;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
  }>;
  squads: Array<{
    teamId: number;
    teamName: string;
    teamScore: number;
    members: Array<{
      id: number;
      displayName: string;
      username: string;
      roleInTeam: string;
      xp: number;
    }>;
  }>;
  generatedAt: string;
}

export interface HudPlayerSnapshot {
  authenticated: boolean;
  displayName: string;
  username: string;
  role: string;
  xp: number;
  level: number;
  levelProgressPct: number;
  globalRank: number;
  skillRating: number;
  ctfPoints: number;
  dailyStreak: number;
  solvedChallengesCount: number;
  totalChallengesCount: number;
  completedLabsCount: number;
  firstBloodCount: number;
  evolution: ResolvedEvolutionProgress;
  dragonColors: DragonColorConfig;
  equippedItems: CharacterCosmeticAsset[];
  upcomingEvents: Array<{
    id: number;
    name: string;
    gameMode: string;
    participationMode?: string;
    status: string;
    difficulty: string;
    startsAt: string;
  }>;
  platformAnnouncement: string;
}

interface HudWidgetShellProps {
  placement: DashboardWidgetPlacement;
  theme: DashboardThemeSpec;
  editMode: boolean;
  isDragging?: boolean;
  onDragStart?: (id: DashboardWidgetId) => void;
  onDragOver?: (e: React.DragEvent, id: DashboardWidgetId) => void;
  onDrop?: (id: DashboardWidgetId) => void;
  onDragEnd?: () => void;
  onResize?: (id: DashboardWidgetId, nextSize: DashboardWidgetSize) => void;
  onHide?: (id: DashboardWidgetId) => void;
  onMove?: (id: DashboardWidgetId, dir: -1 | 1) => void;
  title: string;
  icon: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
}

const HudWidgetShell: React.FC<HudWidgetShellProps> = ({
  placement,
  theme,
  editMode,
  isDragging,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onResize,
  onHide,
  onMove,
  title,
  icon,
  actionLabel,
  onAction,
  children,
}) => {
  const catalog = getWidgetCatalogItem(placement.id);
  const canHide = !catalog?.essential;
  const supportedSizes = catalog?.supportedSizes || ['md'];

  return (
    <article
      data-testid={`hud-widget-${placement.id}`}
      data-widget-size={placement.size}
      data-cursor-mode={editMode ? 'drag' : undefined}
      draggable={editMode}
      onDragStart={() => onDragStart?.(placement.id)}
      onDragOver={(e) => {
        if (!editMode) return;
        e.preventDefault();
        onDragOver?.(e, placement.id);
      }}
      onDrop={(e) => {
        if (!editMode) return;
        e.preventDefault();
        onDrop?.(placement.id);
      }}
      onDragEnd={() => onDragEnd?.()}
      className={`rounded-xl border transition-all overflow-hidden shadow-xs ${
        editMode ? 'ring-1 ring-dashed ring-orange-400/70' : 'hover:shadow-sm'
      } ${isDragging ? 'opacity-50 scale-[0.99]' : 'opacity-100'}`}
      style={{
        backgroundColor: theme.panelBg,
        borderColor: editMode ? theme.highlightAccent : theme.panelBorder,
        color: theme.textPrimary,
      }}
    >
      <header
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b"
        style={{
          backgroundColor: theme.panelHeaderBg,
          borderColor: theme.panelBorder,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {editMode && (
            <GripVertical
              className="h-3.5 w-3.5 shrink-0 cursor-grab"
              style={{ color: theme.highlightAccent }}
            />
          )}
          <span className="shrink-0" style={{ color: theme.primaryAccent }}>
            {icon}
          </span>
          <h3 className="font-display text-[11px] font-bold uppercase tracking-wider truncate">
            {title}
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {editMode ? (
            <>
              <button
                type="button"
                aria-label={`Move ${title} up`}
                onClick={() => onMove?.(placement.id, -1)}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
              >
                <ChevronUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={`Move ${title} down`}
                onClick={() => onMove?.(placement.id, 1)}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
              >
                <ChevronDown className="h-3 w-3" />
              </button>
              {supportedSizes.length > 1 && (
                <div className="flex items-center rounded border border-slate-200 bg-white overflow-hidden">
                  {supportedSizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      aria-label={`Set ${title} size ${sz}`}
                      onClick={() => onResize?.(placement.id, sz)}
                      className="px-1.5 py-0.5 text-[10px] font-mono uppercase transition-colors"
                      style={
                        placement.size === sz
                          ? { backgroundColor: theme.highlightAccent, color: '#ffffff', fontWeight: 700 }
                          : { color: theme.textMuted }
                      }
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              )}
              {canHide ? (
                <button
                  type="button"
                  aria-label={`Hide ${title}`}
                  onClick={() => onHide?.(placement.id)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white hover:bg-red-50 text-slate-500 hover:text-red-600"
                  title="Hide widget"
                >
                  <EyeOff className="h-3 w-3" />
                </button>
              ) : (
                <span
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400"
                  title="Essential module (cannot be hidden)"
                >
                  <Lock className="h-3 w-3" />
                </span>
              )}
            </>
          ) : (
            actionLabel &&
            onAction && (
              <button
                type="button"
                onClick={onAction}
                className="text-[11px] font-bold transition-opacity hover:opacity-80"
                style={{ color: theme.highlightAccent }}
              >
                {actionLabel} →
              </button>
            )
          )}
        </div>
      </header>

      <div className={placement.size === 'sm' ? 'p-3' : 'p-3.5'}>{children}</div>
    </article>
  );
};

export interface HudModularWidgetProps {
  placement: DashboardWidgetPlacement;
  theme: DashboardThemeSpec;
  player: HudPlayerSnapshot;
  feed: HudFeedPayload | null;
  editMode: boolean;
  draggingWidgetId: DashboardWidgetId | null;
  onNavigate: (section: NavSection) => void;
  onOpenCustomize: () => void;
  onDragStart: (id: DashboardWidgetId) => void;
  onDragOver: (e: React.DragEvent, id: DashboardWidgetId) => void;
  onDrop: (id: DashboardWidgetId) => void;
  onDragEnd: () => void;
  onResize: (id: DashboardWidgetId, nextSize: DashboardWidgetSize) => void;
  onHide: (id: DashboardWidgetId) => void;
  onMove: (id: DashboardWidgetId, dir: -1 | 1) => void;
}

export const HudModularWidget: React.FC<HudModularWidgetProps> = ({
  placement,
  theme,
  player,
  feed,
  editMode,
  draggingWidgetId,
  onNavigate,
  onOpenCustomize,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onResize,
  onHide,
  onMove,
}) => {
  const shared = {
    placement,
    theme,
    editMode,
    isDragging: draggingWidgetId === placement.id,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    onResize,
    onHide,
    onMove,
  };

  switch (placement.id) {
    case 'player_identity':
      return (
        <HudWidgetShell
          {...shared}
          title="Player Identity"
          icon={<Target className="h-3.5 w-3.5" />}
          actionLabel="Profile"
          onAction={() => onNavigate('profile')}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display text-base font-bold truncate" style={{ color: theme.textPrimary }}>
                  {player.displayName}
                </div>
                <div className="text-xs font-mono truncate" style={{ color: theme.textMuted }}>
                  @{player.username} · {player.evolution.stage.name}
                </div>
              </div>
              <span
                className="rounded-lg border px-2.5 py-1 text-[11px] font-mono font-bold shrink-0"
                style={{
                  borderColor: theme.primaryAccent,
                  color: theme.primaryAccent,
                  backgroundColor: theme.surfaceTint,
                }}
              >
                LVL {player.level}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border p-2" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
                <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                  Rank
                </div>
                <div className="font-mono text-sm font-bold" style={{ color: theme.textPrimary }}>
                  {player.globalRank > 0 ? `#${player.globalRank}` : '--'}
                </div>
              </div>
              <div className="rounded-lg border p-2" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
                <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                  Rating
                </div>
                <div className="font-mono text-sm font-bold" style={{ color: theme.primaryAccent }}>
                  {player.skillRating}
                </div>
              </div>
              <div className="rounded-lg border p-2" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
                <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                  Streak
                </div>
                <div className="font-mono text-sm font-bold flex items-center justify-center gap-0.5" style={{ color: theme.highlightAccent }}>
                  <Flame className="h-3.5 w-3.5" />
                  {player.dailyStreak}d
                </div>
              </div>
            </div>
          </div>
        </HudWidgetShell>
      );

    case 'xp_progression':
      return (
        <HudWidgetShell
          {...shared}
          title="XP & Evolution"
          icon={<Zap className="h-3.5 w-3.5" />}
          actionLabel="Customize"
          onAction={onOpenCustomize}
        >
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="font-mono text-lg font-extrabold tabular-nums" style={{ color: theme.primaryAccent }}>
                  {player.xp.toLocaleString()} XP
                </div>
                <div className="text-[11px] font-medium" style={{ color: theme.textMuted }}>
                  Stage {player.evolution.stageNumber}/5 · {player.evolution.stage.name}
                </div>
              </div>
              <span className="font-mono text-xs font-bold" style={{ color: theme.highlightAccent }}>
                {player.evolution.stageProgressPct}%
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100 border border-slate-200/70">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${player.evolution.stageProgressPct}%`,
                  backgroundColor: theme.primaryAccent,
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px]" style={{ color: theme.textMuted }}>
              <span>
                {player.evolution.nextStage
                  ? `${player.evolution.xpNeededForNextStage.toLocaleString()} XP to ${player.evolution.nextStage.name}`
                  : 'Tier 5 Operator Mastery Reached'}
              </span>
              <span className="font-mono font-semibold text-slate-700">
                {player.evolution.unlockedAssetKeys.length} upgrades unlocked
              </span>
            </div>
          </div>
        </HudWidgetShell>
      );

    case 'dragon_summary':
      return (
        <HudWidgetShell
          {...shared}
          title="3D Progress Analytics"
          icon={<Sparkles className="h-3.5 w-3.5" />}
          actionLabel="Open 3D Hub"
          onAction={onOpenCustomize}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: theme.textMuted }}>Active Palette</span>
              <div className="flex items-center gap-1">
                {[
                  player.dragonColors.body,
                  player.dragonColors.scales,
                  player.dragonColors.wings,
                  player.dragonColors.horns,
                  player.dragonColors.eyes,
                ].map((hex, i) => (
                  <span
                    key={i}
                    className="h-3.5 w-3.5 rounded-full border border-slate-300"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="rounded-lg border p-2 text-xs space-y-1" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold" style={{ color: theme.textMuted }}>
                  Equipped Cosmetics
                </span>
                <span className="font-mono text-[11px] font-bold" style={{ color: theme.primaryAccent }}>
                  {player.equippedItems.length} / {player.evolution.unlockedAssetKeys.length} unlocked
                </span>
              </div>
              {player.equippedItems.length === 0 ? (
                <p className="text-[11px]" style={{ color: theme.textMuted }}>
                  Open 3D Progress Analytics to inspect verified skills, labs, and CTF history.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {player.equippedItems.slice(0, 4).map((item) => (
                    <span
                      key={item.key}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                    >
                      {item.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenCustomize}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors hover:bg-slate-50"
              style={{ borderColor: theme.panelBorder, color: theme.textPrimary }}
            >
              <Palette className="h-3.5 w-3.5" style={{ color: theme.highlightAccent }} />
              Customize Colors &amp; Gear
            </button>
          </div>
        </HudWidgetShell>
      );

    case 'skill_rating':
      return (
        <HudWidgetShell
          {...shared}
          title="Skill Telemetry"
          icon={<Activity className="h-3.5 w-3.5" />}
          actionLabel="CTF Arena"
          onAction={() => onNavigate('ctf')}
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border p-2.5" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
              <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                CTF Points
              </div>
              <div className="font-mono text-sm font-bold" style={{ color: theme.primaryAccent }}>
                {player.ctfPoints.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border p-2.5" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
              <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                Flags Solved
              </div>
              <div className="font-mono text-sm font-bold">
                {player.solvedChallengesCount}
                <span className="text-[11px] font-normal" style={{ color: theme.textMuted }}>
                  /{player.totalChallengesCount}
                </span>
              </div>
            </div>
            <div className="rounded-lg border p-2.5" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
              <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                Labs Cleared
              </div>
              <div className="font-mono text-sm font-bold">{player.completedLabsCount}</div>
            </div>
            <div className="rounded-lg border p-2.5" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
              <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                First Bloods
              </div>
              <div className="font-mono text-sm font-bold" style={{ color: theme.highlightAccent }}>
                {player.firstBloodCount}
              </div>
            </div>
          </div>
        </HudWidgetShell>
      );

    case 'continue_learning': {
      const limit = placement.size === 'sm' ? 3 : placement.size === 'lg' ? 6 : 4;
      const coursesList = (feed?.courses || []).slice(0, limit);
      return (
        <HudWidgetShell
          {...shared}
          title="Continue Learning"
          icon={<BookOpen className="h-3.5 w-3.5" />}
          actionLabel="Academy"
          onAction={() => onNavigate('academy')}
        >
          {coursesList.length === 0 ? (
            <p className="text-xs" style={{ color: theme.textMuted }}>
              Explore structured cybersecurity tracks from networking fundamentals to exploitation labs.
            </p>
          ) : (
            <div className="space-y-1.5">
              {coursesList.map((course) => (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => onNavigate('academy')}
                  className="w-full text-left flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors hover:bg-emerald-50/50"
                  style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{course.title}</div>
                    <div className="text-[10px] uppercase font-medium" style={{ color: theme.textMuted }}>
                      {course.subjectArea} · {course.difficulty} · {course.estimatedMinutes}m
                    </div>
                  </div>
                  <span
                    className="font-mono text-[10px] font-bold shrink-0 rounded px-1.5 py-0.5 border"
                    style={{
                      borderColor: theme.panelBorder,
                      color: course.completedLessons > 0 ? theme.primaryAccent : theme.textMuted,
                      backgroundColor: '#ffffff',
                    }}
                  >
                    {course.completedLessons > 0 ? `${course.completedLessons} done` : `Stage ${course.stage}`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </HudWidgetShell>
      );
    }

    case 'cyber_labs': {
      const limit = placement.size === 'sm' ? 3 : placement.size === 'lg' ? 6 : 4;
      const labsList = (feed?.labs || []).slice(0, limit);
      return (
        <HudWidgetShell
          {...shared}
          title="Available Cyber Labs"
          icon={<FlaskConical className="h-3.5 w-3.5" />}
          actionLabel="Open Labs"
          onAction={() => onNavigate('labs')}
        >
          {labsList.length === 0 ? (
            <p className="text-xs" style={{ color: theme.textMuted }}>
              Launch hands-on defensive &amp; offensive cybersecurity labs inside Cyber Labs.
            </p>
          ) : (
            <div className="space-y-1.5">
              {labsList.map((lab) => (
                <button
                  key={lab.id}
                  type="button"
                  onClick={() => onNavigate('labs')}
                  className="w-full text-left flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors hover:bg-emerald-50/50"
                  style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{lab.title}</div>
                    <div className="text-[10px] uppercase font-medium" style={{ color: theme.textMuted }}>
                      {lab.category} · {lab.difficulty} · {lab.runnerRequired ? 'Runner Required' : 'Guided Sandbox'}
                    </div>
                  </div>
                  <span
                    className="font-mono text-[11px] font-bold shrink-0"
                    style={{ color: theme.primaryAccent }}
                  >
                    +{lab.xpReward} XP
                  </span>
                </button>
              ))}
            </div>
          )}
        </HudWidgetShell>
      );
    }

    case 'leaderboard': {
      const limit = placement.size === 'sm' ? 4 : placement.size === 'lg' ? 8 : 5;
      const rows = (feed?.leaderboard || []).slice(0, limit);
      return (
        <HudWidgetShell
          {...shared}
          title="Live Leaderboard"
          icon={<Trophy className="h-3.5 w-3.5" />}
          actionLabel="Arena"
          onAction={() => onNavigate('arena')}
        >
          {rows.length === 0 ? (
            <p className="text-xs" style={{ color: theme.textMuted }}>
              No ranked players yet. Complete a mission or CTF challenge to claim #1.
            </p>
          ) : (
            <div className="space-y-1.5">
              {rows.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor: entry.isCurrentUser ? theme.primaryAccent : theme.panelBorder,
                    backgroundColor: entry.isCurrentUser ? '#ecfdf5' : theme.surfaceTint,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="font-mono text-[11px] font-extrabold w-5 text-center shrink-0"
                      style={{
                        color: entry.rank === 1 ? theme.highlightAccent : theme.textMuted,
                      }}
                    >
                      #{entry.rank}
                    </span>
                    <span className="font-semibold truncate">{entry.displayName || entry.username}</span>
                  </div>
                  <div className="font-mono text-[11px] font-bold shrink-0" style={{ color: theme.primaryAccent }}>
                    {entry.xp.toLocaleString()} XP
                  </div>
                </div>
              ))}
            </div>
          )}
        </HudWidgetShell>
      );
    }

    case 'active_missions': {
      const limit = placement.size === 'sm' ? 3 : placement.size === 'lg' ? 6 : 4;
      const missions = (feed?.activeMissions || []).slice(0, limit);
      return (
        <HudWidgetShell
          {...shared}
          title="Active Missions"
          icon={<Terminal className="h-3.5 w-3.5" />}
          actionLabel="Kali CLI"
          onAction={() => onNavigate('learn-kali')}
        >
          {missions.length === 0 ? (
            <p className="text-xs" style={{ color: theme.textMuted }}>
              Open Kali CLI Academy to start your next operational mission.
            </p>
          ) : (
            <div className="space-y-1.5">
              {missions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onNavigate('learn-kali')}
                  className="w-full text-left flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors hover:bg-emerald-50/50"
                  style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{m.title}</div>
                    <div className="text-[10px] uppercase font-medium" style={{ color: theme.textMuted }}>
                      {m.difficulty} · {m.status}
                    </div>
                  </div>
                  <span
                    className="font-mono text-[11px] font-bold shrink-0"
                    style={{ color: theme.highlightAccent }}
                  >
                    +{m.xpReward} XP
                  </span>
                </button>
              ))}
            </div>
          )}
        </HudWidgetShell>
      );
    }

    case 'competition_status': {
      const events = player.upcomingEvents.slice(0, placement.size === 'sm' ? 2 : 3);
      return (
        <HudWidgetShell
          {...shared}
          title="Competitions & CYBER WAR"
          icon={<Swords className="h-3.5 w-3.5" />}
          actionLabel="Enter Arena"
          onAction={() => onNavigate('arena')}
        >
          {events.length === 0 ? (
            <p className="text-xs" style={{ color: theme.textMuted }}>
              No scheduled events right now. Practice in CTF Arena or Cyber Games.
            </p>
          ) : (
            <div className="space-y-2">
              {events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onNavigate('arena')}
                  className="w-full text-left rounded-lg border p-2.5 transition-colors hover:bg-slate-50"
                  style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate">{ev.name}</span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-mono uppercase font-bold shrink-0"
                      style={{
                        backgroundColor: ev.status === 'active' ? '#dcfce7' : '#ffedd5',
                        color: ev.status === 'active' ? theme.primaryAccent : theme.highlightAccent,
                      }}
                    >
                      {ev.status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]" style={{ color: theme.textMuted }}>
                    <span>
                      {ev.gameMode} · {ev.participationMode === 'solo' ? 'Solo Only' : ev.difficulty}
                    </span>
                    <span className="font-mono">{new Date(ev.startsAt).toLocaleDateString()}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </HudWidgetShell>
      );
    }

    case 'ctf_activity': {
      const items = (feed?.featuredChallenges || []).slice(0, placement.size === 'sm' ? 3 : 4);
      return (
        <HudWidgetShell
          {...shared}
          title="Recommended CTF Challenges"
          icon={<Flag className="h-3.5 w-3.5" />}
          actionLabel="Solve Flags"
          onAction={() => onNavigate('ctf')}
        >
          <div className="space-y-1.5">
            {items.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onNavigate('ctf')}
                className="w-full text-left flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-emerald-50/50 transition-colors"
                style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{c.title}</div>
                  <div className="text-[10px]" style={{ color: theme.textMuted }}>
                    {c.category} · {c.difficulty} · {c.solveCount} solves
                  </div>
                </div>
                <span className="font-mono text-xs font-bold shrink-0" style={{ color: theme.primaryAccent }}>
                  {c.currentPoints} pts
                </span>
              </button>
            ))}
          </div>
        </HudWidgetShell>
      );
    }

    case 'raw_ops_activity':
      return (
        <HudWidgetShell
          {...shared}
          title="Raw Ops CVSS"
          icon={<ShieldAlert className="h-3.5 w-3.5" />}
          actionLabel="Open Raw Ops"
          onAction={() => onNavigate('arena')}
        >
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg border p-2" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
                <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                  Reports
                </div>
                <div className="font-mono text-base font-bold">
                  {feed?.rawOps.platformReportsTotal ?? 0}
                </div>
              </div>
              <div className="rounded-lg border p-2" style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}>
                <div className="text-[10px] uppercase font-semibold" style={{ color: theme.textMuted }}>
                  Validated
                </div>
                <div className="font-mono text-base font-bold" style={{ color: theme.primaryAccent }}>
                  {feed?.rawOps.platformValidReports ?? 0}
                </div>
              </div>
            </div>
            {feed?.rawOps.playerReports && feed.rawOps.playerReports.length > 0 ? (
              <div className="space-y-1">
                {feed.rawOps.playerReports.slice(0, 2).map((rep) => (
                  <div
                    key={rep.id}
                    className="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-[11px]"
                    style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
                  >
                    <span className="truncate font-semibold">{rep.title}</span>
                    <span className="font-mono shrink-0 font-bold" style={{ color: theme.highlightAccent }}>
                      {rep.cvss4Score !== null ? `CVSS ${rep.cvss4Score}` : rep.severity}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px]" style={{ color: theme.textMuted }}>
                Submit real vulnerability findings with live CVSS 4.0 scoring inside Competition Arena.
              </p>
            )}
          </div>
        </HudWidgetShell>
      );

    case 'recent_achievements': {
      const catalog = (feed?.achievementCatalog || []).slice(0, placement.size === 'sm' ? 3 : 4);
      return (
        <HudWidgetShell
          {...shared}
          title="Achievements & Unlocks"
          icon={<Award className="h-3.5 w-3.5" />}
          actionLabel="All Badges"
          onAction={() => onNavigate('profile')}
        >
          <div className="space-y-1.5">
            {catalog.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                style={{
                  borderColor: a.earned ? theme.primaryAccent : theme.panelBorder,
                  backgroundColor: a.earned ? '#ecfdf5' : theme.surfaceTint,
                }}
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{a.title}</div>
                  <div className="text-[10px] truncate" style={{ color: theme.textMuted }}>
                    {a.description}
                  </div>
                </div>
                <span
                  className="font-mono text-[10px] font-bold shrink-0"
                  style={{ color: a.earned ? theme.primaryAccent : theme.highlightAccent }}
                >
                  {a.adminUnlocked ? 'ADMIN UNLOCKED' : a.earned ? 'EARNED' : `+${a.xpBonus} XP`}
                </span>
              </div>
            ))}
          </div>
        </HudWidgetShell>
      );
    }

    case 'recent_activity': {
      const solves = (feed?.recentFlagSolves || []).slice(0, 3);
      return (
        <HudWidgetShell
          {...shared}
          title="Activity & Squad"
          icon={<Users className="h-3.5 w-3.5" />}
          actionLabel="Community"
          onAction={() => onNavigate('community')}
        >
          <div className="space-y-1.5">
            {solves.length === 0 ? (
              <p className="text-xs" style={{ color: theme.textMuted }}>
                Recent verified flag captures and team updates will stream here live.
              </p>
            ) : (
              solves.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px]"
                  style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
                >
                  <span className="truncate">
                    <strong>{s.solverName}</strong> solved {s.challengeTitle}
                  </span>
                  <span className="font-mono font-bold shrink-0" style={{ color: theme.primaryAccent }}>
                    +{s.pointsAwarded}
                  </span>
                </div>
              ))
            )}
          </div>
        </HudWidgetShell>
      );
    }

    case 'notifications': {
      const list = (feed?.notifications || []).slice(0, 3);
      return (
        <HudWidgetShell
          {...shared}
          title="Security Alerts"
          icon={<Bell className="h-3.5 w-3.5" />}
          actionLabel="Inbox"
          onAction={() => onNavigate('notifications')}
        >
          <div className="space-y-1.5">
            {player.platformAnnouncement && (
              <div
                className="rounded-lg border px-2.5 py-2 text-[11px] font-medium"
                style={{
                  borderColor: '#fecaca',
                  backgroundColor: '#fef2f2',
                  color: '#991b1b',
                }}
              >
                {player.platformAnnouncement}
              </div>
            )}
            {list.length === 0 ? (
              <p className="text-[11px]" style={{ color: theme.textMuted }}>
                All platform telemetry clear. Evolution milestones and security notices appear here.
              </p>
            ) : (
              list.map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg border px-2.5 py-1.5 text-[11px]"
                  style={{ borderColor: theme.panelBorder, backgroundColor: theme.surfaceTint }}
                >
                  <div className="font-semibold truncate">{n.title}</div>
                  <div className="truncate" style={{ color: theme.textMuted }}>
                    {n.body}
                  </div>
                </div>
              ))
            )}
          </div>
        </HudWidgetShell>
      );
    }

    default:
      return null;
  }
};
