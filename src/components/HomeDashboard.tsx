import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  Play,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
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
  type DashboardWidgetZone,
  type PlayerDashboardPreference,
} from '../lib/domain/dashboard-hud';
import {
  buildContinuePlayingItems,
  classifyCompetitionPhase,
  formatChallengePreview,
  formatCompetitionCountdown,
  formatCompetitionFormatLabel,
  mapToCoreCtfCategory,
  normalizeDifficultyTier,
  readRecentCtfIds,
  selectHomepageCtfChallenges,
  sortCompetitionsForDisplay,
  type CtfChallengeSummary,
  type NormalizedCompetitionItem,
} from '../lib/domain/ctf-home';
import { CharacterPreviewModal } from './character/CharacterPreviewModal';
import {
  HudModularWidget,
  type HudFeedPayload,
  type HudPlayerSnapshot,
} from './dashboard/DashboardHudWidgets';
import { DashboardEditDrawer } from './dashboard/DashboardEditDrawer';
import type { LearningPathTierId } from '../lib/domain/learning-paths';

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

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'TBA';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBA';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export interface CompetitionNavigationIntent {
  mode?: 'hub' | 'solo' | 'brackets' | 'leaderboard';
  phase?: 'all' | 'live' | 'upcoming' | 'completed';
  competitionId?: number;
}

export const HomeDashboard: React.FC<{
  onNavigate: (section: NavSection) => void;
  onOpenChallenge?: (challengeId: number) => void;
  onOpenCompetition?: (intent?: CompetitionNavigationIntent) => void;
  onOpenOnboarding?: () => void;
  onOpenHelp?: () => void;
  onOpenLearningPath?: (tier: LearningPathTierId) => void;
  onOpenTerminal?: () => void;
  openDragonStudioSignal?: number;
}> = ({ onNavigate, onOpenChallenge, onOpenCompetition, openDragonStudioSignal }) => {
  const { user, apiFetch } = useAuth();

  const [competitions, setCompetitions] = useState<NormalizedCompetitionItem[]>([]);
  const [challenges, setChallenges] = useState<CtfChallengeSummary[]>([]);
  const [recentCtfIds, setRecentCtfIds] = useState<number[]>(() => readRecentCtfIds());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Dragon modal & owner studio state (hidden from regular homepage UI)
  const [charConfig, setCharConfig] = useState<CharacterStudioConfigPayload>(() =>
    getDefaultCharacterStudioConfig(),
  );
  const [charLoadout, setCharLoadout] = useState<UserCharacterLoadoutSelection>(() =>
    getDefaultUserDragonLoadout(),
  );
  const [adminPremium, setAdminPremium] = useState<EffectiveAdminPremiumAccess>(() =>
    getDisabledAdminPremiumAccess(),
  );
  const [charModalOpen, setCharModalOpen] = useState(false);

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

  const lastDragonSignalRef = useRef<number>(openDragonStudioSignal ?? 0);

  useEffect(() => {
    if (
      typeof openDragonStudioSignal === 'number' &&
      openDragonStudioSignal > 0 &&
      openDragonStudioSignal !== lastDragonSignalRef.current
    ) {
      lastDragonSignalRef.current = openDragonStudioSignal;
      setCharModalOpen(true);
    }
  }, [openDragonStudioSignal]);

  // Refresh countdowns every 60s without visual jitter
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const fetchHomeData = useCallback(async () => {
    try {
      setLoadError(null);
      setRecentCtfIds(readRecentCtfIds());

      const [ctfRes, discRes, tournRes, prefRes, charRes] = await Promise.all([
        apiFetch<{ challenges: CtfChallengeSummary[] }>('/api/ctf'),
        apiFetch<{ soloEvents: DiscoverySoloEvent[] }>('/api/competitions/discovery').catch(() => ({
          soloEvents: [],
        })),
        apiFetch<{ tournaments: TournamentItem[] }>('/api/tournaments').catch(() => ({
          tournaments: [],
        })),
        fetch('/api/dashboard/preferences', { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch('/api/character/config', { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      setChallenges(Array.isArray(ctfRes.challenges) ? ctfRes.challenges : []);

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
        setCharConfig(charRes.config as CharacterStudioConfigPayload);
        const serverAdminPremium: EffectiveAdminPremiumAccess =
          user?.role === 'owner' && charRes.player?.adminPremium?.isOwner
            ? (charRes.player.adminPremium as EffectiveAdminPremiumAccess)
            : getDisabledAdminPremiumAccess();
        setAdminPremium(serverAdminPremium);
        if (user && charRes.player?.loadout) {
          setCharLoadout(charRes.player.loadout as UserCharacterLoadoutSelection);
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
      setLoadError(formatApiFailureMessage(err, 'Unable to load competitions and CTF challenges.'));
    } finally {
      setLoading(false);
    }
  }, [apiFetch, user]);

  useEffect(() => {
    void fetchHomeData();
  }, [fetchHomeData]);

  // Derived data for the 3 mandatory homepage sections
  const liveAndUpcomingCompetitions = useMemo(
    () => competitions.filter((c) => c.phase === 'live' || c.phase === 'upcoming').slice(0, 4),
    [competitions],
  );

  const featuredCtfChallenges = useMemo(
    () => selectHomepageCtfChallenges(challenges, 6),
    [challenges],
  );

  const joinedCompetitions = useMemo(
    () => competitions.filter((c) => c.isRegistered),
    [competitions],
  );

  const continueItems = useMemo(
    () =>
      buildContinuePlayingItems({
        recentChallengeIds: recentCtfIds,
        challenges,
        joinedCompetitions,
        limit: 4,
      }),
    [recentCtfIds, challenges, joinedCompetitions],
  );

  const firstChallengeCandidate = useMemo(() => {
    const easyUnsolved = challenges.find(
      (c) => !c.solved && c.unlocked !== false && normalizeDifficultyTier(c.difficulty) === 'Easy',
    );
    return easyUnsolved || challenges.find((c) => !c.solved && c.unlocked !== false) || challenges[0] || null;
  }, [challenges]);

  // Dragon & Super Admin studio helpers
  const liveXp = user?.xp ?? 0;
  const evolution = useMemo(
    () => resolveEvolutionStageFromXp(liveXp, charConfig),
    [liveXp, charConfig],
  );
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
      level: user?.level ?? 1,
      levelProgressPct: user?.levelProgress?.progressPct ?? evolution.stageProgressPct,
      globalRank: 0,
      skillRating: 1000,
      ctfPoints: user?.ctfPoints ?? 0,
      dailyStreak: user?.dailyStreak ?? 0,
      solvedChallengesCount: challenges.filter((c) => c.solved).length,
      totalChallengesCount: challenges.length,
      completedLabsCount: 0,
      firstBloodCount: 0,
      evolution,
      dragonColors: dragonAppearance.colors,
      equippedItems: equippedItemsList,
      upcomingEvents: [],
      platformAnnouncement: '',
    }),
    [user, liveXp, challenges, evolution, dragonAppearance.colors, equippedItemsList],
  );

  const handleToggleEditMode = async () => {
    if (!canManageStudio) return;
    if (!editMode) {
      if (!hudFeed) {
        const feed = await fetch('/api/dashboard/hud-feed', { credentials: 'include' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (feed) setHudFeed(feed as HudFeedPayload);
      }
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
        // Ignore storage write errors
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

  const openCompetition = (comp?: NormalizedCompetitionItem, modeOverride?: CompetitionNavigationIntent['mode']) => {
    if (onOpenCompetition) {
      const mode = modeOverride || (comp?.kind === 'solo' ? 'solo' : comp?.kind === 'team' ? 'brackets' : 'hub');
      onOpenCompetition({ mode, competitionId: comp?.id });
    } else {
      onNavigate('tournaments');
    }
  };

  if (loading && challenges.length === 0 && competitions.length === 0) {
    return (
      <div className="max-w-5xl mx-auto rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-10 text-center space-y-3">
        <RefreshCw className="mx-auto h-5 w-5 animate-spin text-emerald-600 dark:text-kali-accent" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Loading competitions and CTF challenges...
        </p>
      </div>
    );
  }

  if (loadError && challenges.length === 0 && competitions.length === 0) {
    return (
      <div className="max-w-5xl mx-auto rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-kali-surface p-6 space-y-3">
        <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-sm">
          <ShieldAlert className="h-4 w-4" />
          Unable to load dashboard
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
        <button
          type="button"
          onClick={() => void fetchHomeData()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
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
      onOpenCustomize={() => setCharModalOpen(true)}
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

  return (
    <div
      data-testid="kali3977-home-dashboard"
      className="max-w-5xl mx-auto space-y-10 pb-8"
    >
      {/* Discreet Super Admin-only Global Dashboard Editor trigger (hidden from regular players) */}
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
          SECTION A — LIVE COMPETITIONS (HIGHEST PRIORITY)
      ====================================================================== */}
      <section
        data-testid="home-competitions-section"
        aria-labelledby="home-competitions-heading"
        className="space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h1
              id="home-competitions-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Live Competitions
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Active and upcoming cybersecurity competitions open on Kali3977.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCompetition(undefined, 'hub')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-kali-accent hover:underline whitespace-nowrap shrink-0"
          >
            All Competitions
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {liveAndUpcomingCompetitions.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {liveAndUpcomingCompetitions.map((comp) => {
              const isLive = comp.phase === 'live';
              const countdown = isLive
                ? formatCompetitionCountdown(comp.endsAt, nowMs)
                : formatCompetitionCountdown(comp.startsAt, nowMs);

              return (
                <article
                  key={comp.key}
                  data-testid={`home-competition-card-${comp.key}`}
                  className={`flex flex-col justify-between rounded-xl border bg-white dark:bg-kali-surface p-5 space-y-4 ${
                    isLive
                      ? 'border-emerald-500/60 dark:border-kali-accent/60'
                      : 'border-slate-200 dark:border-kali-border'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-slate-600 dark:text-slate-400">
                        <span
                          className={`font-semibold ${
                            isLive
                              ? 'text-emerald-700 dark:text-kali-accent'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {isLive ? 'Live Now' : 'Upcoming'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{comp.modeLabel}</span>
                      </span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          comp.isRegistered
                            ? 'font-semibold text-emerald-700 dark:text-kali-accent'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {comp.registrationStatus}
                      </span>
                    </div>

                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                      {comp.name}
                    </h2>

                    {comp.description ? (
                      <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {comp.description}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {countdown ? (
                        <span className="inline-flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-semibold">
                          <Clock className="h-3.5 w-3.5 text-emerald-600 dark:text-kali-accent" />
                          {isLive ? `Ends in ${countdown}` : `Starts in ${countdown}`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatShortDate(comp.startsAt)}
                        </span>
                      )}
                      {comp.capacityLabel ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5" />
                          {comp.capacityLabel}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-kali-border">
                    <button
                      type="button"
                      onClick={() => openCompetition(comp, comp.kind === 'solo' ? 'solo' : 'brackets')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-2 text-xs font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 dark:hover:bg-kali-accent-hover transition-colors whitespace-nowrap min-h-[40px]"
                    >
                      <Trophy className="h-3.5 w-3.5 shrink-0" />
                      {comp.isRegistered ? 'Open Competition' : 'Join Competition'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openCompetition(comp, 'hub')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-elevated transition-colors whitespace-nowrap min-h-[40px]"
                    >
                      View Competition
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-5 py-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No live or upcoming competitions right now
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Practice in the CTF Challenges board below or review past competition results.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCompetition(undefined, 'hub')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-elevated whitespace-nowrap min-h-[40px]"
            >
              View Competitions
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION B — CTF CHALLENGES (SECOND PRIORITY)
      ====================================================================== */}
      <section
        data-testid="home-ctf-section"
        aria-labelledby="home-ctf-heading"
        className="space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2
              id="home-ctf-heading"
              className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              CTF Challenges
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Featured and recently added Capture The Flag challenges.
            </p>
          </div>
          <button
            type="button"
            data-testid="home-view-all-ctf"
            onClick={() => onNavigate('ctf')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-kali-accent hover:underline whitespace-nowrap shrink-0"
          >
            View All Challenges
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {featuredCtfChallenges.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredCtfChallenges.map((ch) => {
              const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
              const tier = normalizeDifficultyTier(ch.difficulty);
              const xpReward = ch.netPotentialPoints ?? ch.currentPoints;
              return (
                <button
                  key={ch.id}
                  type="button"
                  data-testid={`home-ctf-card-${ch.id}`}
                  onClick={() => openChallenge(ch.id)}
                  className="group flex flex-col justify-between text-left rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 hover:border-emerald-500/60 dark:hover:border-kali-accent/60 transition-colors h-full"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{coreCat}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{tier}</span>
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-kali-accent tabular-nums shrink-0">
                        +{xpReward} XP
                      </span>
                    </div>

                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-kali-accent transition-colors line-clamp-1">
                      {ch.title}
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {formatChallengePreview(ch.description)}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100 dark:border-kali-border flex items-center justify-between gap-2 text-xs">
                    {ch.solved ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-kali-accent">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Solved
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">Unsolved</span>
                    )}
                    <span className="font-medium text-slate-700 dark:text-slate-300 group-hover:text-emerald-700 dark:group-hover:text-kali-accent inline-flex items-center gap-1">
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No CTF challenges are published right now.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('ctf')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-elevated"
            >
              Open CTF Board
            </button>
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION C — CONTINUE PLAYING (THIRD PRIORITY)
      ====================================================================== */}
      <section
        data-testid="home-continue-section"
        aria-labelledby="home-continue-heading"
        className="space-y-4"
      >
        <div className="space-y-0.5">
          <h2
            id="home-continue-heading"
            className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            Continue Playing
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {continueItems.length > 0
              ? 'Jump right back into your recent challenges and joined competitions.'
              : 'Pick up your first challenge and capture your first flag.'}
          </p>
        </div>

        {continueItems.length > 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface divide-y divide-slate-100 dark:divide-kali-border">
            {continueItems.map((item) => (
              <div
                key={item.key}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-kali-inset text-slate-700 dark:text-slate-300">
                    {item.kind === 'competition' ? (
                      <Trophy className="h-4 w-4" />
                    ) : (
                      <Flag className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </h3>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {item.statusLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.subtitle}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-emerald-700 dark:text-kali-accent tabular-nums">
                        {item.metaLabel}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (item.kind === 'competition') {
                      const comp = competitions.find((c) => c.id === item.id);
                      openCompetition(comp);
                    } else {
                      openChallenge(item.id);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-kali-accent hover:bg-emerald-600 hover:text-white dark:hover:bg-kali-accent dark:hover:text-kali-accent-ink transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <Play className="h-3.5 w-3.5 shrink-0" />
                  {item.ctaLabel}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div
            data-testid="home-first-challenge-card"
            className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Start Your First Challenge
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {firstChallengeCandidate
                  ? `Begin with "${firstChallengeCandidate.title}" (${mapToCoreCtfCategory(
                      firstChallengeCandidate.normalizedCategory || firstChallengeCandidate.category,
                    )} · ${normalizeDifficultyTier(firstChallengeCandidate.difficulty)}) and earn +${
                      firstChallengeCandidate.netPotentialPoints ?? firstChallengeCandidate.currentPoints
                    } XP.`
                  : 'Open the CTF Challenges board, solve your first flag, and start earning XP.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="home-start-first-challenge"
              onClick={() => {
                if (firstChallengeCandidate) {
                  openChallenge(firstChallengeCandidate.id);
                } else {
                  onNavigate('ctf');
                }
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 dark:bg-kali-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-700 dark:hover:bg-kali-accent-hover transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <span>Start Your First Challenge</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        )}
      </section>

      {/* Dragon Companion Studio Modal — accessible from PROFILE -> Dragon without cluttering Homepage */}
      <CharacterPreviewModal
        open={charModalOpen}
        onClose={() => setCharModalOpen(false)}
        config={charConfig}
        evolution={evolution}
        loadout={charLoadout}
        authenticated={Boolean(user)}
        adminPremium={adminPremium}
        onSaved={handleDragonSaved}
      />
    </div>
  );
};
