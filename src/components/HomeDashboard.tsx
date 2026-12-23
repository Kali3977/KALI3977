import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flag,
  RefreshCw,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFeatureControls } from '../context/FeatureControlContext';
import type { NavSection } from '../types/kali';
import { formatApiFailureMessage } from '../lib/api/overview-loader';
import {
  getDefaultCharacterStudioConfig,
  getDefaultUserDragonLoadout,
  resolveEvolutionStageFromXp,
  resolveOperativeAppearance,
  type CharacterStudioConfigPayload,
  type UserCharacterLoadoutSelection,
} from '../lib/domain/character-evolution';
import {
  getDisabledAdminPremiumAccess,
  type EffectiveAdminPremiumAccess,
} from '../lib/domain/admin-premium';
import {
  getDefaultDashboardStudioConfig,
  getDashboardThemeSpec,
  getPresetWidgetPlacements,
  moveWidgetWithinZone,
  reorderDashboardWidgets,
  resolveEffectivePlayerDashboard,
  type DashboardLayoutMode,
  type DashboardStudioConfig,
  type DashboardThemeId,
  type DashboardWidgetId,
  type DashboardWidgetPlacement,
  type DashboardWidgetSize,
  type PlayerDashboardPreference,
} from '../lib/domain/dashboard-hud';
import {
  CORE_CTF_CATEGORIES,
  classifyCompetitionPhase,
  formatChallengePreview,
  formatCompetitionFormatLabel,
  mapToCoreCtfCategory,
  normalizeDifficultyTier,
  readRecentCtfIds,
  selectHomepageCtfChallenges,
  sortCompetitionsForDisplay,
  type CoreCtfCategory,
  type CtfChallengeSummary,
  type NormalizedCompetitionItem,
} from '../lib/domain/ctf-home';
import {
  buildUnifiedContinueItems,
  selectFeaturedCyberActivity,
  selectHighlightedLabs,
} from '../lib/domain/dashboard-home';
import {
  buildLearningPathSummaries,
  type LearningPathTierId,
} from '../lib/domain/learning-paths';
import { DashboardAtmosphere } from './home/DashboardAtmosphere';
import {
  HudModularWidget,
  type HudFeedPayload,
  type HudPlayerSnapshot,
} from './dashboard/DashboardHudWidgets';
import { DashboardEditDrawer } from './dashboard/DashboardEditDrawer';
import { ScrollProgressBar } from './ui/CyberScrollMotion';
import { CyberScrollStory } from './home/CyberScrollStory';
import {
  CyberTiltCard,
  KineticMaskHeading,
} from './home/InteractiveMotionPrimitives';
import { HardwareDashboardCarousel } from './hardware/HardwareDashboardCarousel';
import type { HardwareModelId } from '../lib/domain/hardware-devices';
import { HackerMascotDashboard } from './home/HackerMascotDashboard';
import { BeginnerGlossaryBar } from './ui/BeginnerGlossaryBar';
import { DifficultyMeter } from './ui/DifficultyMeter';

const GUEST_DRAGON_LOADOUT_KEY = 'kali3977_guest_dragon_loadout_v1';

interface DiscoverySoloEvent {
  id: number;
  slug: string;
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
  rulesPreview: string;
  myRegistration: { status: string; playerId: string } | null;
}

interface TournamentItem {
  id: number;
  name: string;
  description?: string;
  format: string;
  recurrence: string;
  status: string;
  maxTeams: number;
  teamSize: number;
  startsAt: string;
}

function readGuestJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}

export interface CompetitionNavigationIntent {
  mode?: 'hub' | 'solo' | 'brackets' | 'leaderboard';
  phase?: 'all' | 'live' | 'upcoming' | 'completed';
  competitionId?: number;
}

/**
 * Scroll-scrubbed Learning Paths progression rail (Band 4).
 * Uses a continuous horizontal progress connector driven by viewport scroll position.
 */
const LearningPathsRail: React.FC<{
  paths: ReturnType<typeof buildLearningPathSummaries>;
  onOpenTier: (tier: LearningPathTierId) => void;
  onNavigate: (section: NavSection) => void;
}> = ({ paths, onOpenTier, onNavigate }) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const railRef = useRef<HTMLElement | null>(null);
  const enableScrollLine = !reducedMotion && isFeatureEnabled('animationSystem');
  const { scrollYProgress } = useScroll({
    target: railRef,
    offset: ['start end', 'center center'],
  });
  const lineScale = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });

  return (
    <section
      ref={railRef}
      data-testid="home-learning-section"
      aria-labelledby="home-learning-heading"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-kali-border">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-kali-accent font-medium">
            05 · Structured Curriculum
          </p>
          <KineticMaskHeading
            as="h2"
            id="home-learning-heading"
            className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-kali-text leading-tight"
          >
            Learning Paths
          </KineticMaskHeading>
        </div>

        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => onNavigate('books')}
            className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] font-medium text-kali-muted hover:text-kali-text transition-colors whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Security Manuals
          </button>
          <button
            type="button"
            onClick={() => onNavigate('academy')}
            className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-kali-accent hover:opacity-80 whitespace-nowrap cursor-pointer"
          >
            Open Academy
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Continuous scroll-scrubbed connector line */}
      <div className="relative hidden lg:block h-px w-full bg-kali-border overflow-hidden">
        {enableScrollLine ? (
          <motion.div
            style={{ scaleX: lineScale }}
            className="h-full w-full origin-left bg-kali-accent"
          />
        ) : (
          <div className="h-full w-full bg-kali-accent/70" />
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-kali-border gap-px bg-kali-border">
        {paths.map((path, idx) => (
          <button
            key={path.spec.id}
            type="button"
            onClick={() => onOpenTier(path.spec.id)}
            className="group flex flex-col justify-between bg-kali-surface p-5 sm:p-6 text-left hover:bg-kali-elevated/65 transition-colors space-y-5 cursor-pointer"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between font-mono text-[11px] text-kali-muted">
                <span className="text-kali-accent font-semibold">
                  0{idx + 1}.
                </span>
                <span className="tabular-nums">
                  {path.completedLessons}/{path.totalLessons} lessons
                </span>
              </div>
              <h3 className="font-display text-lg font-semibold tracking-[-0.02em] text-kali-text group-hover:text-kali-accent transition-colors">
                {path.spec.label}
              </h3>
              <p className="text-xs text-kali-muted leading-relaxed line-clamp-2">
                {path.spec.tagline}
              </p>
              <p className="font-mono text-[10px] text-kali-muted leading-snug">
                {idx === 0 ? 'Start here · No prerequisites' : `Prereq: ${path.spec.requiredKnowledge}`}
              </p>
            </div>

            <div className="space-y-3 w-full">
              <ScrollProgressBar
                percent={path.progressPct}
                label={`${path.spec.label} learning path progress`}
                tone="accent"
              />
              <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.06em] font-medium text-kali-text group-hover:text-kali-accent">
                {path.hasStarted ? 'Continue Path' : 'Start Path'}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

export const HomeDashboard: React.FC<{
  onNavigate: (section: NavSection) => void;
  onOpenChallenge?: (challengeId: number) => void;
  onOpenCompetition?: (intent?: CompetitionNavigationIntent) => void;
  onOpenOnboarding?: () => void;
  onOpenHelp?: () => void;
  onOpenLearningPath?: (tier: LearningPathTierId) => void;
  onOpenHardwareDevice?: (slug: HardwareModelId) => void;
  onOpenTerminal?: () => void;
}> = ({
  onNavigate,
  onOpenChallenge,
  onOpenCompetition,
  onOpenLearningPath,
  onOpenHardwareDevice,
  onOpenTerminal,
}) => {
  const { user, apiFetch } = useAuth();
  const ctfSectionRef = useRef<HTMLElement | null>(null);

  const [competitions, setCompetitions] = useState<NormalizedCompetitionItem[]>([]);
  const [challenges, setChallenges] = useState<CtfChallengeSummary[]>([]);
  const [recentCtfIds, setRecentCtfIds] = useState<number[]>(() => readRecentCtfIds());
  const [selectedCtfCategory, setSelectedCtfCategory] = useState<'All' | CoreCtfCategory>('All');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Progression & Super Admin preview state
  const [charConfig, setCharConfig] = useState<CharacterStudioConfigPayload>(() =>
    getDefaultCharacterStudioConfig(),
  );
  const [charLoadout, setCharLoadout] = useState<UserCharacterLoadoutSelection>(() =>
    getDefaultUserDragonLoadout(),
  );
  const [adminPremium, setAdminPremium] = useState<EffectiveAdminPremiumAccess>(() =>
    getDisabledAdminPremiumAccess(),
  );

  const [studioConfig, setStudioConfig] = useState<DashboardStudioConfig>(() =>
    getDefaultDashboardStudioConfig(),
  );
  const [preference, setPreference] = useState<PlayerDashboardPreference>(() =>
    resolveEffectivePlayerDashboard(null, getDefaultDashboardStudioConfig()),
  );
  const [hudFeed, setHudFeed] = useState<HudFeedPayload | null>(null);
  const [canManageStudio, setCanManageStudio] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [draftThemeId, setDraftThemeId] = useState<DashboardThemeId>('kali_white');
  const [draftLayoutMode, setDraftLayoutMode] = useState<DashboardLayoutMode>('default_lobby');
  const [draftWidgets, setDraftWidgets] = useState<DashboardWidgetPlacement[]>(preference.widgets);
  const [draftCursorEnabled, setDraftCursorEnabled] = useState<boolean>(true);
  const [draggingWidgetId, setDraggingWidgetId] = useState<DashboardWidgetId | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [editStatusMsg, setEditStatusMsg] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const fetchHomeData = useCallback(async () => {
    try {
      setLoadError(null);
      setRecentCtfIds(readRecentCtfIds());

      const [ctfRes, discRes, tournRes, feedRes, prefRes, charRes] = await Promise.all([
        apiFetch<{ challenges: CtfChallengeSummary[] }>('/api/ctf'),
        apiFetch<{ soloEvents: DiscoverySoloEvent[] }>('/api/competitions/discovery').catch(() => ({
          soloEvents: [],
        })),
        apiFetch<{ tournaments: TournamentItem[] }>('/api/tournaments').catch(() => ({
          tournaments: [],
        })),
        apiFetch<HudFeedPayload>('/api/dashboard/hud-feed').catch(() => null),
        apiFetch<{
          studioConfig?: DashboardStudioConfig;
          canManageStudio?: boolean;
          preference?: PlayerDashboardPreference;
        }>('/api/dashboard/preferences').catch(() => null),
        apiFetch<{
          config?: CharacterStudioConfigPayload;
          player?: {
            loadout?: UserCharacterLoadoutSelection;
            adminPremium?: EffectiveAdminPremiumAccess;
          };
        }>('/api/character/config').catch(() => null),
      ]);

      setChallenges(Array.isArray(ctfRes.challenges) ? ctfRes.challenges : []);
      if (feedRes) {
        setHudFeed(feedRes);
      }

      const soloItems: NormalizedCompetitionItem[] = (discRes.soloEvents || []).map((ev) => {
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
            ? 'Registered'
            : ev.registrationBadgeLabel || ev.registrationStatus || 'Open',
          isRegistered: Boolean(ev.myRegistration),
          registeredBadge: ev.myRegistration ? `Registered (${ev.myRegistration.playerId})` : null,
          startsAt: ev.startsAt,
          endsAt: ev.endsAt || null,
          rulesPreview: ev.rulesPreview || '',
          participantCount: ev.registeredCount,
          capacityLabel: `${ev.registeredCount}/${ev.totalCapacity} players`,
          modeLabel: ev.isSoloOnly ? 'Solo CTF' : 'Individual',
        };
      });

      const teamItems: NormalizedCompetitionItem[] = (tournRes.tournaments || []).map((t) => {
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
              ? 'Registration Closed'
              : cleanStatus
                ? cleanStatus.replace(/\b\w/g, (ch) => ch.toUpperCase())
                : 'Registration Open',
          isRegistered: false,
          registeredBadge: null,
          startsAt: t.startsAt,
          endsAt: null,
          rulesPreview: '',
          participantCount: null,
          capacityLabel: `Up to ${t.maxTeams} teams (${t.teamSize}/team)`,
          modeLabel: 'Team Tournament',
        };
      });

      setCompetitions(sortCompetitionsForDisplay([...soloItems, ...teamItems]));

      if (charRes && charRes.config) {
        setCharConfig(charRes.config);
        const serverAdminPremium: EffectiveAdminPremiumAccess =
          user?.role === 'owner' && charRes.player?.adminPremium?.isOwner
            ? charRes.player.adminPremium
            : getDisabledAdminPremiumAccess();
        setAdminPremium(serverAdminPremium);
        if (user && charRes.player?.loadout) {
          setCharLoadout(charRes.player.loadout);
        } else {
          const guestDragon = readGuestJson<UserCharacterLoadoutSelection>(GUEST_DRAGON_LOADOUT_KEY);
          if (guestDragon?.colors) setCharLoadout(guestDragon);
        }
      }

      const nextStudio: DashboardStudioConfig =
        prefRes?.studioConfig || getDefaultDashboardStudioConfig();
      setStudioConfig(nextStudio);
      const isOwnerStudio = Boolean(prefRes?.canManageStudio && user?.role === 'owner');
      setCanManageStudio(isOwnerStudio);
      if (!isOwnerStudio) setEditMode(false);
      const effectivePref = prefRes?.preference || resolveEffectivePlayerDashboard(null, nextStudio);
      setPreference(effectivePref);
      setDraftThemeId(effectivePref.themeId);
      setDraftLayoutMode(nextStudio.defaultLayoutMode);
      setDraftWidgets(nextStudio.defaultWidgets);
      setDraftCursorEnabled(nextStudio.defaultCursorEnabled);
    } catch (err) {
      setLoadError(formatApiFailureMessage(err, 'Unable to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, [apiFetch, user]);

  useEffect(() => {
    void fetchHomeData();
  }, [fetchHomeData]);

  // Derived real platform & player data
  const featuredActivity = useMemo(
    () => selectFeaturedCyberActivity({ competitions, challenges }),
    [competitions, challenges],
  );

  const joinedCompetitions = useMemo(
    () => competitions.filter((c) => c.isRegistered),
    [competitions],
  );

  const unifiedContinueItems = useMemo(() => {
    const labSessionsForContinue = (hudFeed?.labSessions || []).map((s) => ({
      id: s.id,
      labId: s.labId,
      labSlug: String(s.labId),
      labTitle: s.labTitle,
      labCategory: s.labCategory,
      labDifficulty: s.labDifficulty,
      status: s.status,
      completedAt: s.verified || s.status === 'completed' ? s.startedAt : null,
      startedAt: s.startedAt,
    }));

    return buildUnifiedContinueItems({
      recentChallengeIds: recentCtfIds,
      challenges,
      joinedCompetitions,
      labSessions: labSessionsForContinue,
      courses: hudFeed?.courses || [],
      missions: hudFeed?.activeMissions || [],
      limit: 2,
    });
  }, [recentCtfIds, challenges, joinedCompetitions, hudFeed]);

  const availableCtfCategories = useMemo(() => {
    const present = new Set<CoreCtfCategory>();
    for (const ch of challenges) {
      present.add(mapToCoreCtfCategory(ch.normalizedCategory || ch.category));
    }
    return CORE_CTF_CATEGORIES.filter((cat) => present.has(cat));
  }, [challenges]);

  const featuredCtfChallenges = useMemo(() => {
    const filtered =
      selectedCtfCategory === 'All'
        ? challenges
        : challenges.filter(
            (ch) => mapToCoreCtfCategory(ch.normalizedCategory || ch.category) === selectedCtfCategory,
          );
    return selectHomepageCtfChallenges(filtered, 6);
  }, [challenges, selectedCtfCategory]);

  const highlightedLabs = useMemo(
    () => selectHighlightedLabs(hudFeed?.labs || [], Boolean(hudFeed?.runnerConnected), 2),
    [hudFeed?.labs, hudFeed?.runnerConnected],
  );

  const learningPaths = useMemo(() => {
    const mappedCourses = (hudFeed?.courses || []).map((c) => {
      const total = Math.max(1, c.totalLessons ?? 1);
      const done = Math.min(total, Math.max(0, c.completedLessons ?? 0));
      return {
        id: c.id,
        slug: c.slug,
        stage: c.stage,
        difficulty: c.difficulty,
        estimatedMinutes: c.estimatedMinutes,
        completedLessons: done,
        lessons: Array.from({ length: total }, (_, idx) => ({
          id: c.id * 1000 + idx,
          progress: { completed: idx < done },
        })),
      };
    });
    return buildLearningPathSummaries(mappedCourses);
  }, [hudFeed?.courses]);

  // Player stats & progression
  const liveXp = user?.xp ?? 0;
  const playerLevel = user?.level ?? 1;
  const streakCount = user?.dailyStreak ?? 0;
  const solvedChallengesCount = useMemo(() => challenges.filter((c) => c.solved).length, [challenges]);
  const playerRank = hudFeed?.userRank ?? null;

  const evolution = useMemo(
    () => resolveEvolutionStageFromXp(liveXp, charConfig),
    [liveXp, charConfig],
  );

  const levelProgressPct = user?.levelProgress?.progressPct ?? evolution.stageProgressPct;

  // Super Admin studio helpers
  const activeThemeId = editMode ? draftThemeId : preference.themeId;
  const activeTheme = useMemo(() => getDashboardThemeSpec(activeThemeId), [activeThemeId]);
  const dragonAppearance = useMemo(
    () =>
      resolveOperativeAppearance({
        stage: evolution.stage,
        config: charConfig,
        playerXp: liveXp,
        loadout: charLoadout,
        allowLockedPreview: Boolean(user?.role === 'owner' && adminPremium.unlockDragonCosmetics),
      }),
    [evolution.stage, charConfig, liveXp, charLoadout, user?.role, adminPremium.unlockDragonCosmetics],
  );
  const equippedItemsList = useMemo(
    () =>
      Object.values(dragonAppearance.equippedAssets).filter(
        (item): item is NonNullable<typeof item> => Boolean(item),
      ),
    [dragonAppearance.equippedAssets],
  );

  const playerSnapshot: HudPlayerSnapshot = useMemo(
    () => ({
      authenticated: Boolean(user),
      displayName: user?.displayName || 'Player',
      username: user?.username || 'guest',
      role: user?.role || 'guest',
      xp: liveXp,
      level: playerLevel,
      levelProgressPct,
      globalRank: playerRank ?? 0,
      skillRating: 1000,
      ctfPoints: user?.ctfPoints ?? 0,
      dailyStreak: streakCount,
      solvedChallengesCount,
      totalChallengesCount: challenges.length,
      completedLabsCount: (hudFeed?.labSessions || []).filter((s) => s.verified || s.status === 'completed').length,
      firstBloodCount: 0,
      evolution,
      dragonColors: dragonAppearance.colors,
      equippedItems: equippedItemsList,
      upcomingEvents: [],
      platformAnnouncement: '',
    }),
    [
      user,
      liveXp,
      playerLevel,
      levelProgressPct,
      playerRank,
      streakCount,
      solvedChallengesCount,
      challenges.length,
      hudFeed?.labSessions,
      evolution,
      dragonAppearance.colors,
      equippedItemsList,
    ],
  );

  const handleToggleEditMode = async () => {
    if (!canManageStudio) return;
    if (!editMode) {
      setDraftThemeId(studioConfig.defaultThemeId);
      setDraftLayoutMode(studioConfig.defaultLayoutMode);
      setDraftWidgets(studioConfig.defaultWidgets);
      setDraftCursorEnabled(studioConfig.defaultCursorEnabled);
      setEditStatusMsg(null);
      setEditMode(true);
    } else {
      setEditMode(false);
      setEditStatusMsg(null);
    }
  };

  const buildGlobalStudioDraftPayload = (): DashboardStudioConfig => ({
    ...studioConfig,
    defaultThemeId: draftThemeId,
    defaultLayoutMode: draftLayoutMode,
    defaultWidgets: draftWidgets,
    defaultCursorEnabled: draftCursorEnabled,
    allowPlayerCustomization: false,
  });

  const handleSaveGlobalDraft = async () => {
    if (!canManageStudio) return;
    try {
      setSavingPrefs(true);
      setEditStatusMsg(null);
      const res = await fetch('/api/admin/dashboard-studio/draft', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: `Global Draft (${draftLayoutMode})`,
          notes: 'Saved from Super Admin Global Dashboard Editor.',
          config: buildGlobalStudioDraftPayload(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setEditStatusMsg(`Saved global draft v${json.draft.version}.`);
    } catch (err) {
      setEditStatusMsg(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handlePublishGlobalLayout = async () => {
    if (!canManageStudio) return;
    try {
      setSavingPrefs(true);
      setEditStatusMsg(null);
      const res = await fetch('/api/admin/dashboard-studio/default', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: `Global Dashboard (${draftLayoutMode})`,
          notes: 'Published globally from Super Admin Dashboard Editor.',
          config: buildGlobalStudioDraftPayload(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setEditStatusMsg(`Published Global Dashboard v${json.active.version}.`);
      await fetchHomeData();
    } catch (err) {
      setEditStatusMsg(err instanceof Error ? err.message : 'Unable to publish layout.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleResetGlobalLayout = async () => {
    if (!canManageStudio) return;
    try {
      setSavingPrefs(true);
      setEditStatusMsg(null);
      const res = await fetch('/api/admin/dashboard-studio/reset', {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setEditStatusMsg(`Restored default configuration (v${json.active.version}).`);
      await fetchHomeData();
    } catch (err) {
      setEditStatusMsg(err instanceof Error ? err.message : 'Failed to reset.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleDragonSaved = (next: UserCharacterLoadoutSelection) => {
    setCharLoadout(next);
    if (!user) {
      try {
        window.localStorage.setItem(GUEST_DRAGON_LOADOUT_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    }
  };

  const openChallenge = (challengeId: number) => {
    if (onOpenChallenge) {
      onOpenChallenge(challengeId);
    } else {
      onNavigate('ctf');
    }
  };

  const openCompetition = (
    comp?: NormalizedCompetitionItem,
    modeOverride?: CompetitionNavigationIntent['mode'],
  ) => {
    if (onOpenCompetition) {
      const mode =
        modeOverride || (comp?.kind === 'solo' ? 'solo' : comp?.kind === 'team' ? 'brackets' : 'hub');
      onOpenCompetition({ mode, competitionId: comp?.id });
    } else {
      onNavigate('tournaments');
    }
  };

  const openLearningTier = (tier: LearningPathTierId) => {
    if (onOpenLearningPath) {
      onOpenLearningPath(tier);
    } else {
      onNavigate('academy');
    }
  };

  const openTerminal = () => {
    if (onOpenTerminal) {
      onOpenTerminal();
    } else {
      onNavigate('learn-kali');
    }
  };

  if (loading && challenges.length === 0 && competitions.length === 0) {
    return (
      <div className="max-w-6xl mx-auto rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-10 text-center space-y-3">
        <RefreshCw className="mx-auto h-5 w-5 animate-spin text-emerald-600 dark:text-kali-accent" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Loading your Kali3977 cybersecurity workspace...
        </p>
      </div>
    );
  }

  if (loadError && challenges.length === 0 && competitions.length === 0) {
    return (
      <div className="max-w-6xl mx-auto rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-kali-surface p-6 space-y-3">
        <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-sm">
          <ShieldAlert className="h-4 w-4" />
          Unable to load dashboard
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
        <button
          type="button"
          onClick={() => void fetchHomeData()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-2 text-sm font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 dark:hover:bg-kali-accent-hover"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  const leftWidgets = draftWidgets
    .filter((w) => w.visible && w.zone === 'left' && w.id !== 'operative_stage')
    .sort((a, b) => a.order - b.order);
  const rightWidgets = draftWidgets
    .filter((w) => w.visible && w.zone === 'right' && w.id !== 'operative_stage')
    .sort((a, b) => a.order - b.order);

  const renderEditWidget = (placement: DashboardWidgetPlacement) => (
    <HudModularWidget
      key={placement.id}
      placement={placement}
      theme={activeTheme}
      player={playerSnapshot}
      feed={hudFeed}
      editMode={editMode && canManageStudio}
      draggingWidgetId={draggingWidgetId}
      onNavigate={onNavigate}
      onOpenCustomize={() => onNavigate('analytics')}
      onResize={(id: DashboardWidgetId, nextSize: DashboardWidgetSize) =>
        setDraftWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, size: nextSize } : w)))
      }
      onHide={(id: DashboardWidgetId) =>
        setDraftWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, visible: false } : w)))
      }
      onMove={(id: DashboardWidgetId, dir: -1 | 1) =>
        setDraftWidgets((prev) => moveWidgetWithinZone(prev, id, dir))
      }
      onDragStart={(id) => setDraggingWidgetId(id)}
      onDragOver={(e) => e.preventDefault()}
      onDragEnd={() => setDraggingWidgetId(null)}
      onDrop={(targetId) => {
        if (!draggingWidgetId || draggingWidgetId === targetId) return;
        setDraftWidgets((prev) => reorderDashboardWidgets(prev, draggingWidgetId, targetId));
        setDraggingWidgetId(null);
      }}
    />
  );

  const topContinueItem = unifiedContinueItems[0] || null;

  return (
    <div
      data-testid="kali3977-home-dashboard"
      className="relative isolate max-w-7xl mx-auto space-y-14 pb-12"
    >
      {/* Subtle animated ambient atmosphere + desktop-only cursor-reactive ambient light */}
      <DashboardAtmosphere />
      {/* Discreet Super Admin-only Global Dashboard Editor trigger */}
      {canManageStudio && user?.role === 'owner' && (
        <div className="flex justify-end">
          <button
            type="button"
            data-testid="toggle-dashboard-edit"
            onClick={() => void handleToggleEditMode()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-elevated whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5" />
            {editMode ? 'Exit Global Editor' : 'Edit Global Dashboard'}
          </button>
        </div>
      )}

      {canManageStudio && user?.role === 'owner' && (
        <>
          <DashboardEditDrawer
            open={editMode}
            theme={activeTheme}
            studioConfig={studioConfig}
            draftThemeId={draftThemeId}
            draftLayoutMode={draftLayoutMode}
            draftWidgets={draftWidgets}
            draftCursorEnabled={draftCursorEnabled}
            saving={savingPrefs}
            statusMessage={editStatusMsg}
            onChangeTheme={setDraftThemeId}
            onChangeLayout={(mode: DashboardLayoutMode) => {
              setDraftLayoutMode(mode);
              setDraftWidgets(getPresetWidgetPlacements(mode));
            }}
            onToggleWidget={(id: DashboardWidgetId) =>
              setDraftWidgets((prev) =>
                prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
              )
            }
            onToggleCursor={() => setDraftCursorEnabled((v) => !v)}
            onSaveDraft={handleSaveGlobalDraft}
            onSave={handlePublishGlobalLayout}
            onReset={handleResetGlobalLayout}
            onClose={() => setEditMode(false)}
          />

          {editMode && (
            <section className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/40 dark:bg-amber-950/20 p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                Super Admin Global Dashboard Configuration
              </p>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div
                  className="lg:col-span-6 grid grid-cols-1 md:grid-cols-2 gap-3"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!draggingWidgetId) return;
                    setDraftWidgets((prev) => reorderDashboardWidgets(prev, draggingWidgetId, null, 'left'));
                    setDraggingWidgetId(null);
                  }}
                >
                  {leftWidgets.map(renderEditWidget)}
                </div>
                <div
                  className="lg:col-span-6 grid grid-cols-1 md:grid-cols-2 gap-3"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!draggingWidgetId) return;
                    setDraftWidgets((prev) => reorderDashboardWidgets(prev, draggingWidgetId, null, 'right'));
                    setDraggingWidgetId(null);
                  }}
                >
                  {rightWidgets.map(renderEditWidget)}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {/* =====================================================================
          BAND 1 — HOME DASHBOARD OVERVIEW & REAL-DATA STATUS CARDS
      ====================================================================== */}
      <HackerMascotDashboard
        authenticated={Boolean(user)}
        displayName={user?.displayName || user?.username || 'Player'}
        liveXp={liveXp}
        playerLevel={playerLevel}
        levelProgressPct={levelProgressPct}
        streakCount={streakCount}
        solvedChallengesCount={solvedChallengesCount}
        totalChallengesCount={challenges.length}
        completedLabsCount={playerSnapshot.completedLabsCount}
        challenges={challenges}
        competitions={competitions}
        hudFeed={hudFeed}
        evolution={evolution}
        topContinueItem={topContinueItem}
        onNavigate={onNavigate}
        onOpenTerminal={openTerminal}
        onResumeContinue={(item) => {
          if (item.kind === 'competition') {
            const comp = competitions.find((c) => c.id === item.id);
            openCompetition(comp);
          } else if (item.kind === 'lab') {
            onNavigate('labs');
          } else if (item.kind === 'learning') {
            if (item.learningTier) openLearningTier(item.learningTier);
            else onNavigate('learn-kali');
          } else {
            openChallenge(item.id);
          }
        }}
      />

      {/* =====================================================================
          OPTIONAL BEGINNER STARTING POINT, 6-STEP ROADMAP & GLOSSARY
      ====================================================================== */}
      <BeginnerGlossaryBar
        onNavigate={onNavigate}
        onOpenLearningPath={openLearningTier}
      />

      {/* =====================================================================
          BAND 2 — SCROLL-DRIVEN STORYTELLING (RECON -> LABS -> EVOLUTION)
      ====================================================================== */}
      <CyberScrollStory
        featuredActivity={featuredActivity}
        highlightedLabs={highlightedLabs}
        evolutionStageName={evolution.stage.name}
        evolutionStageNumber={evolution.stageNumber}
        evolutionTotalStages={evolution.totalStages}
        evolutionNextStageName={evolution.nextStage ? evolution.nextStage.name : null}
        evolutionProgressPct={evolution.stageProgressPct}
        evolutionXpNeeded={evolution.xpNeededForNextStage}
        liveXp={liveXp}
        coursesCount={hudFeed?.courses?.length ?? 0}
        booksCount={hudFeed?.booksCount ?? 0}
        nowMs={nowMs}
        onOpenCompetition={openCompetition}
        onOpenChallenge={openChallenge}
        onNavigate={onNavigate}
        onOpenTerminal={openTerminal}
        onOpenAnalytics={() => onNavigate('analytics')}
      />

      {/* =====================================================================
          INTERACTIVE 3D CYBERSECURITY HARDWARE CAROUSEL (20 DEVICES)
      ====================================================================== */}
      <div className="kali-section-band-teal">
        <HardwareDashboardCarousel
          onOpenDevice={(slug) => {
            if (onOpenHardwareDevice) {
              onOpenHardwareDevice(slug);
            } else {
              onNavigate('hardware');
            }
          }}
          onExploreAll={() => onNavigate('hardware')}
        />
      </div>

      {/* =====================================================================
          BAND 3 — CTF CHALLENGES (KINETIC MASK + 3D PERSPECTIVE TILT CARDS)
      ====================================================================== */}
      <section
        ref={ctfSectionRef}
        data-testid="home-ctf-section"
        aria-labelledby="home-ctf-heading"
        className="space-y-5 scroll-mt-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-kali-border">
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-kali-accent font-medium">
              04 · Capture The Flag
            </p>
            <KineticMaskHeading
              as="h2"
              id="home-ctf-heading"
              className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-kali-text leading-tight"
            >
              Featured Challenges
            </KineticMaskHeading>
          </div>
          <div className="flex items-center gap-5">
            <span className="font-mono text-[11px] text-kali-muted tabular-nums">
              {solvedChallengesCount}/{challenges.length} solved
            </span>
            <button
              type="button"
              data-testid="home-view-all-ctf"
              onClick={() => onNavigate('ctf')}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-kali-accent hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore All Challenges
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {availableCtfCategories.length > 1 && (
          <div
            role="tablist"
            aria-label="Filter CTF challenges by category"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(['All', ...availableCtfCategories] as const).map((cat) => {
              const active = selectedCtfCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCtfCategory(cat)}
                  className={`rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-kali-accent bg-kali-accent text-kali-accent-ink font-semibold'
                      : 'border-kali-border bg-kali-surface text-kali-muted hover:text-kali-text hover:border-kali-border-strong'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {featuredCtfChallenges.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border border-kali-border gap-px bg-kali-border">
            {featuredCtfChallenges.map((ch) => {
              const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
              const tier = normalizeDifficultyTier(ch.difficulty);
              const xpReward = ch.netPotentialPoints ?? ch.currentPoints;
              return (
                <CyberTiltCard
                  key={ch.id}
                  testId={`home-ctf-card-${ch.id}`}
                  onClick={() => openChallenge(ch.id)}
                  className="bg-kali-surface p-5 sm:p-6 hover:bg-kali-elevated/65 h-full w-full rounded-none border-0"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-kali-muted">
                      <span className="truncate font-medium text-kali-text">
                        {coreCat}
                      </span>
                      <span className="font-semibold text-kali-accent tabular-nums shrink-0">
                        +{xpReward} XP
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <DifficultyMeter difficulty={tier} compact />
                      {typeof ch.estimatedMinutes === 'number' && ch.estimatedMinutes > 0 && (
                        <>
                          <span className="text-kali-border-strong" aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-kali-muted tabular-nums">
                            ~{ch.estimatedMinutes} min
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-kali-text group-hover:text-kali-accent transition-colors line-clamp-1">
                      {ch.title}
                    </h3>

                    <p className="text-xs text-kali-muted leading-relaxed line-clamp-2">
                      {formatChallengePreview(ch.description)}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-kali-border flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.06em]">
                    {ch.solved ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-kali-accent">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Solved
                      </span>
                    ) : (
                      <span className="text-kali-muted">Unsolved</span>
                    )}
                    <span className="font-medium text-kali-text group-hover:text-kali-accent inline-flex items-center gap-1">
                      Open
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </CyberTiltCard>
              );
            })}
          </div>
        ) : (
          <div className="border border-kali-border bg-kali-surface p-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-kali-muted">
              No published CTF challenges match this filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCtfCategory('All');
                onNavigate('ctf');
              }}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-kali-border-strong px-4 py-2 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-kali-text hover:bg-kali-elevated cursor-pointer"
            >
              Open CTF Board
            </button>
          </div>
        )}
      </section>

      {/* =====================================================================
          BAND 4 — LEARNING PATHS PROGRESSION RAIL (SCROLL-SCRUBBED CONNECTOR)
      ====================================================================== */}
      <LearningPathsRail
        paths={learningPaths}
        onOpenTier={openLearningTier}
        onNavigate={onNavigate}
      />
    </div>
  );
};
