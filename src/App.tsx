import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { SectionProvider, useSections } from './context/SectionContext';
import { FeatureControlProvider } from './context/FeatureControlContext';
import { LayoutProvider, useLayout } from './context/LayoutContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopNavBar } from './components/TopNavBar';
import { HomeDashboard, type CompetitionNavigationIntent } from './components/HomeDashboard';
import { LoginView } from './components/LoginView';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { OnboardingModal } from './components/OnboardingModal';
import { GlobalSearchHelpModal } from './components/GlobalSearchHelpModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LoadingState } from './components/LoadingState';
import {
  SectionUnavailableView,
  getUnavailableSectionTitle,
} from './components/SectionUnavailableView';
import { IntegratedTerminalDrawer } from './components/terminal/IntegratedTerminalDrawer';
import { CyberCursor } from './components/cursor/CyberCursor';
import { PageTransition } from './components/ui/MotionPrimitives';
import type { CommunityNavigationIntent } from './components/CommunityCareerHub';
import type { LearningPathTierId } from './lib/domain/learning-paths';
import type { PublicMaintenanceStatus } from './lib/domain/maintenance';
import {
  parseShellRouteFromLocation,
  resolveGuardedRoute,
  type ShellRoute,
} from './lib/domain/route-guard';
import { isStaffAdminRole } from './lib/domain/sections';
import { getBreadcrumbForTopNav, type TopNavRouteItem } from './lib/domain/top-nav';
import {
  parseHardwareSlugFromLocation,
  type HardwareModelId,
} from './lib/domain/hardware-devices';
import { getHardwareDeviceBySlug } from './lib/domain/hardware-catalog';
import type { NavSection } from './types/kali';

const LearningAcademy = lazy(() =>
  import('./components/LearningAcademy').then((m) => ({ default: m.LearningAcademy })),
);
const LearnKaliHub = lazy(() =>
  import('./components/LearnKaliHub').then((m) => ({ default: m.LearnKaliHub })),
);
const BooksLibrary = lazy(() =>
  import('./components/BooksLibrary').then((m) => ({ default: m.BooksLibrary })),
);
const HardwareLibraryView = lazy(() =>
  import('./components/hardware/HardwareLibraryView').then((m) => ({
    default: m.HardwareLibraryView,
  })),
);
const HardwareDeviceDetailView = lazy(() =>
  import('./components/hardware/HardwareDeviceDetailView').then((m) => ({
    default: m.HardwareDeviceDetailView,
  })),
);
const CyberLabs = lazy(() =>
  import('./components/CyberLabs').then((m) => ({ default: m.CyberLabs })),
);
const CtfArena = lazy(() =>
  import('./components/CtfArena').then((m) => ({ default: m.CtfArena })),
);
const GamesArenaHub = lazy(() =>
  import('./components/games/GamesArenaHub').then((m) => ({ default: m.GamesArenaHub })),
);
const MultiplayerArena = lazy(() =>
  import('./components/MultiplayerArena').then((m) => ({ default: m.MultiplayerArena })),
);
const TournamentsView = lazy(() =>
  import('./components/TournamentsView').then((m) => ({ default: m.TournamentsView })),
);
const AiCyberMentor = lazy(() =>
  import('./components/AiCyberMentor').then((m) => ({ default: m.AiCyberMentor })),
);
const CommunityView = lazy(() =>
  import('./components/CommunityCareerHub').then((m) => ({ default: m.CommunityView })),
);
const CareerHubView = lazy(() =>
  import('./components/CommunityCareerHub').then((m) => ({ default: m.CareerHubView })),
);
const ProfileView = lazy(() =>
  import('./components/ProfileSettingsNotifications').then((m) => ({ default: m.ProfileView })),
);
const NotificationsView = lazy(() =>
  import('./components/ProfileSettingsNotifications').then((m) => ({ default: m.NotificationsView })),
);
const SettingsView = lazy(() =>
  import('./components/ProfileSettingsNotifications').then((m) => ({ default: m.SettingsView })),
);
const LegalIpHub = lazy(() =>
  import('./components/LegalIpHub').then((m) => ({ default: m.LegalIpHub })),
);
const OwnerControlCentre = lazy(() =>
  import('./components/OwnerControlCentre').then((m) => ({ default: m.OwnerControlCentre })),
);
const ProgressAnalyticsHub = lazy(() =>
  import('./components/analytics/ProgressAnalyticsHub').then((m) => ({
    default: m.ProgressAnalyticsHub,
  })),
);

type LegalPolicyTab = 'terms' | 'privacy' | 'copyright' | 'aup' | 'report';

function scrollToAnchor(anchorId: string) {
  if (typeof window === 'undefined' || !anchorId) return;
  let attempts = 0;
  const tryScroll = () => {
    const el = document.getElementById(anchorId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    attempts += 1;
    if (attempts < 12) {
      window.setTimeout(tryScroll, 120);
    }
  };
  window.setTimeout(tryScroll, 90);
}

const KaliShell: React.FC = () => {
  const {
    user,
    loading: authLoading,
    authPending,
    authSlow,
    unreadNotifications,
    theme,
    learningExperience,
    layoutPreference,
    landingPage,
    platformDefaults,
    onboardingCompleted,
    onboardingGoal,
    lastWsEvent,
    setActivitySection,
    setAppearanceTheme,
    setLearningExperience,
    setLayoutPreference,
    completeOnboarding,
    loginWithGoogle,
    cancelPendingSignIn,
    logout,
  } = useAuth();

  const {
    getSection,
    isSectionVisibleInNav,
    evaluateAccess,
    previewAsStudent,
    setPreviewAsStudent,
  } = useSections();

  const { effectiveLayout } = useLayout();
  const { notify } = useToast();

  const isStaff = isStaffAdminRole(user?.role);

  const [requestedRoute, setRequestedRoute] = useState<ShellRoute>(() => {
    if (typeof window !== 'undefined') {
      const parsed = parseShellRouteFromLocation(window.location);
      if (parsed) return parsed;
    }
    return 'home';
  });

  const [activeNavItemKey, setActiveNavItemKey] = useState<string | null>(null);
  const [loggedOutNotice, setLoggedOutNotice] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [searchModalMode, setSearchModalMode] = useState<'search' | 'help' | null>(null);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [onboardingManualOpen, setOnboardingManualOpen] = useState(false);
  const [onboardingAutoDismissed, setOnboardingAutoDismissed] = useState(false);

  // Contextual deep-link / sub-view intents
  const [pendingChallengeId, setPendingChallengeId] = useState<number | null>(null);
  const [competitionIntent, setCompetitionIntent] = useState<
    (CompetitionNavigationIntent & { nonce: number }) | null
  >(null);
  const [communityIntent, setCommunityIntent] = useState<CommunityNavigationIntent | null>(null);
  const [learningPathTier, setLearningPathTier] = useState<LearningPathTierId | null>(null);
  const [selectedHardwareSlug, setSelectedHardwareSlug] = useState<HardwareModelId | null>(() => {
    if (typeof window !== 'undefined') {
      return parseHardwareSlugFromLocation(window.location);
    }
    return null;
  });
  const [legalTab, setLegalTab] = useState<LegalPolicyTab>('copyright');
  const [resolvedIsDark, setResolvedIsDark] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return true;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncTheme = () => {
      if (theme === 'dark') {
        setResolvedIsDark(true);
      } else if (theme === 'light') {
        setResolvedIsDark(false);
      } else {
        setResolvedIsDark(
          document.documentElement.classList.contains('dark') ||
            window.matchMedia('(prefers-color-scheme: dark)').matches,
        );
      }
    };
    syncTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', syncTheme);
    return () => mq.removeEventListener?.('change', syncTheme);
  }, [theme]);

  // Maintenance status
  const [maintenanceState, setMaintenanceState] = useState<{
    active: boolean;
    canBypass: boolean;
    maintenance: PublicMaintenanceStatus;
  } | null>(null);
  const [maintenanceBypassPreview, setMaintenanceBypassPreview] = useState(false);

  // Cyber cursor toggle synced with HomeDashboard/localStorage
  const [cursorEnabled, setCursorEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const stored = window.localStorage.getItem('kali3977_cyber_cursor_enabled');
      return stored === 'true';
    } catch {
      return false;
    }
  });

  const landingAppliedRef = useRef(false);

  // Apply configured landing page once when user visits root URL without hash/path
  useEffect(() => {
    if (landingAppliedRef.current || authLoading) return;
    landingAppliedRef.current = true;
    if (typeof window !== 'undefined') {
      const parsed = parseShellRouteFromLocation(window.location);
      if (!parsed && landingPage && landingPage !== 'home') {
        setRequestedRoute(landingPage);
      }
    }
  }, [authLoading, landingPage]);

  // Listen to browser hashchange & popstate
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseShellRouteFromLocation(window.location);
      const hwSlug = parseHardwareSlugFromLocation(window.location);
      setSelectedHardwareSlug(hwSlug);
      if (parsed) {
        setRequestedRoute(parsed);
      } else {
        setRequestedRoute('home');
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, []);

  // Poll/refresh maintenance mode status
  const refreshMaintenance = useCallback(async () => {
    try {
      const res = await fetch('/api/maintenance/status', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        active?: boolean;
        canBypass?: boolean;
        maintenance?: PublicMaintenanceStatus;
      };
      if (data.maintenance) {
        setMaintenanceState({
          active: Boolean(data.active ?? data.maintenance.active),
          canBypass: Boolean(data.canBypass),
          maintenance: data.maintenance,
        });
      }
    } catch {
      // Ignore transient offline fetch errors
    }
  }, []);

  useEffect(() => {
    void refreshMaintenance();
    const onCustomUpdate = () => void refreshMaintenance();
    window.addEventListener('kali3977:maintenance-updated', onCustomUpdate);
    return () => window.removeEventListener('kali3977:maintenance-updated', onCustomUpdate);
  }, [refreshMaintenance, user?.id]);

  useEffect(() => {
    if (lastWsEvent && lastWsEvent.type === 'maintenance:updated') {
      void refreshMaintenance();
    }
  }, [lastWsEvent, refreshMaintenance]);

  // Listen to cursor toggle storage/custom changes
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'kali3977_cyber_cursor_enabled') {
        setCursorEnabled(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K (Search) & Ctrl+` (Integrated Terminal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalMode((prev) => (prev === 'search' ? null : 'search'));
        return;
      }
      if (e.ctrlKey && e.key === '`') {
        e.preventDefault();
        setTerminalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const guard = useMemo(
    () =>
      resolveGuardedRoute({
        requestedRoute,
        isAuthenticated: Boolean(user),
        authLoading,
      }),
    [requestedRoute, user, authLoading],
  );

  const activeSection: NavSection =
    guard.effectiveRoute === 'login' ? 'home' : guard.effectiveRoute;

  // Report live active section to presence tracker
  useEffect(() => {
    setActivitySection(terminalOpen ? 'terminal' : activeSection);
  }, [activeSection, terminalOpen, setActivitySection]);

  // Redirect away from login view automatically once authenticated
  useEffect(() => {
    if (user && requestedRoute === 'login') {
      setRequestedRoute('home');
      setLoggedOutNotice(false);
      if (typeof window !== 'undefined' && window.location.hash === '#login') {
        window.history.replaceState(null, '', '#home');
      }
    }
  }, [user, requestedRoute]);

  const navigateTo = useCallback(
    (section: NavSection, e?: React.MouseEvent<HTMLAnchorElement>) => {
      if (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
      }
      setLoggedOutNotice(false);
      setRequestedRoute(section);
      setSelectedHardwareSlug(null);
      setActiveNavItemKey(null);
      setMobileMenuOpen(false);
      if (typeof window !== 'undefined') {
        const nextHash = `#${section}`;
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [],
  );

  const handleOpenHardwareDevice = useCallback((slug: HardwareModelId) => {
    setLoggedOutNotice(false);
    setRequestedRoute('hardware');
    setSelectedHardwareSlug(slug);
    setActiveNavItemKey('learn-hardware');
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      const nextHash = `#hardware/${slug}`;
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleSelectRouteItem = useCallback(
    (item: TopNavRouteItem, e?: React.MouseEvent<HTMLAnchorElement>) => {
      if (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
      }
      setLoggedOutNotice(false);
      setRequestedRoute(item.section);
      setSelectedHardwareSlug(null);
      setActiveNavItemKey(item.key);
      setMobileMenuOpen(false);

      if (item.section === 'tournaments') {
        setCompetitionIntent({
          mode: item.competitionMode ?? 'hub',
          phase: item.competitionPhase ?? 'all',
          nonce: Date.now(),
        });
      } else if (item.section === 'community' && item.communityView) {
        setCommunityIntent({
          view: item.communityView,
          nonce: Date.now(),
        });
      }

      if (typeof window !== 'undefined') {
        const nextHash = `#${item.section}`;
        if (window.location.hash !== nextHash) {
          window.history.pushState(null, '', nextHash);
        }
        if (item.focusAnchor) {
          scrollToAnchor(item.focusAnchor);
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    },
    [],
  );

  const handleSelectActionItem = useCallback((actionId: 'terminal') => {
    setMobileMenuOpen(false);
    if (actionId === 'terminal') {
      setTerminalOpen((prev) => !prev);
    }
  }, []);

  const handleOpenChallenge = useCallback(
    (challengeId: number) => {
      setPendingChallengeId(challengeId);
      navigateTo('ctf');
    },
    [navigateTo],
  );

  const handleOpenCompetition = useCallback(
    (intent?: CompetitionNavigationIntent) => {
      setCompetitionIntent({
        mode: intent?.mode ?? 'hub',
        phase: intent?.phase ?? 'all',
        competitionId: intent?.competitionId,
        nonce: Date.now(),
      });
      navigateTo('tournaments');
    },
    [navigateTo],
  );

  const handleOpenLearningPath = useCallback(
    (tier: LearningPathTierId) => {
      setLearningPathTier(tier);
      navigateTo('academy');
    },
    [navigateTo],
  );

  const openLegalSection = useCallback(
    (tab: LegalPolicyTab) => {
      setLegalTab(tab);
      navigateTo('legal');
    },
    [navigateTo],
  );

  const handleConfirmLogout = useCallback(async () => {
    setLogoutDialogOpen(false);
    await logout();
    setLoggedOutNotice(true);
    setRequestedRoute('home');
    setActiveNavItemKey(null);
    notify({
      title: 'Signed out',
      description: 'You have been securely signed out of KALI3977.',
      variant: 'info',
    });
  }, [logout, notify]);

  const activeHardwareDevice = useMemo(
    () => (activeSection === 'hardware' && selectedHardwareSlug ? getHardwareDeviceBySlug(selectedHardwareSlug) : null),
    [activeSection, selectedHardwareSlug],
  );

  const breadcrumb = useMemo(
    () =>
      getBreadcrumbForTopNav({
        activeSection,
        activeNavItemKey,
      }),
    [activeSection, activeNavItemKey],
  );

  const activeSectionTitle = activeHardwareDevice
    ? `Hardware Lab · ${activeHardwareDevice.name}`
    : breadcrumb.groupLabel
      ? `${breadcrumb.groupLabel} · ${breadcrumb.itemLabel}`
      : breadcrumb.itemLabel;

  const showDesktopNav = effectiveLayout === 'desktop';

  // Full-screen maintenance block for non-bypass users
  const shouldShowMaintenance = Boolean(
    maintenanceState?.active && !maintenanceState.canBypass && !maintenanceBypassPreview,
  );

  if (shouldShowMaintenance && maintenanceState) {
    return (
      <MaintenanceScreen
        maintenance={maintenanceState.maintenance}
        onRefreshStatus={refreshMaintenance}
        onAdminLogin={() => void loginWithGoogle()}
        previewMode={previewAsStudent}
        onExitPreview={() => {
          setPreviewAsStudent(false);
          setMaintenanceBypassPreview(true);
        }}
      />
    );
  }

  const showAutoOnboarding = Boolean(
    user &&
      !onboardingCompleted &&
      !onboardingAutoDismissed &&
      platformDefaults.autoShowOnboarding,
  );

  const renderActiveSection = () => {
    if (guard.shouldWaitForAuth) {
      return <LoadingState title="Verifying your KALI3977 session..." />;
    }

    if (guard.effectiveRoute === 'login') {
      return (
        <LoginView
          redirectedFrom={guard.redirectedFrom}
          loggedOutNotice={loggedOutNotice}
          onContinuePublic={() => navigateTo('home')}
        />
      );
    }

    const access = evaluateAccess(activeSection);
    if (!access.allowed) {
      const sectionMeta = getSection(activeSection);
      return (
        <SectionUnavailableView
          sectionName={sectionMeta?.sectionName || getUnavailableSectionTitle(activeSection)}
          status={access.effectiveStatus}
          message={access.reason || 'This section is currently unavailable.'}
          onNavigateHome={() => navigateTo('home')}
          previewAsStudent={previewAsStudent}
          onExitPreview={() => setPreviewAsStudent(false)}
        />
      );
    }

    switch (activeSection) {
      case 'home':
        return (
          <HomeDashboard
            onNavigate={navigateTo}
            onOpenChallenge={handleOpenChallenge}
            onOpenCompetition={handleOpenCompetition}
            onOpenOnboarding={() => setOnboardingManualOpen(true)}
            onOpenHelp={() => setSearchModalMode('help')}
            onOpenLearningPath={handleOpenLearningPath}
            onOpenHardwareDevice={handleOpenHardwareDevice}
            onOpenTerminal={() => setTerminalOpen(true)}
          />
        );
      case 'academy':
        return (
          <LearningAcademy
            onNavigate={navigateTo}
            onOpenTerminal={() => setTerminalOpen(true)}
            initialTier={learningPathTier}
          />
        );
      case 'learn-kali':
        return <LearnKaliHub />;
      case 'books':
        return <BooksLibrary />;
      case 'hardware':
        return selectedHardwareSlug ? (
          <HardwareDeviceDetailView
            slug={selectedHardwareSlug}
            onBackToLibrary={() => navigateTo('hardware')}
            onSelectDevice={handleOpenHardwareDevice}
          />
        ) : (
          <HardwareLibraryView onSelectDevice={handleOpenHardwareDevice} />
        );
      case 'labs':
        return <CyberLabs />;
      case 'ctf':
        return (
          <CtfArena
            initialChallengeId={pendingChallengeId}
            onClearInitialChallenge={() => setPendingChallengeId(null)}
            onOpenTerminal={() => setTerminalOpen(true)}
          />
        );
      case 'games':
        return <GamesArenaHub />;
      case 'arena':
        return <MultiplayerArena />;
      case 'tournaments':
        return <TournamentsView navigationTarget={competitionIntent} />;
      case 'mentor':
        return <AiCyberMentor />;
      case 'community':
        return <CommunityView navigationIntent={communityIntent} />;
      case 'career':
        return <CareerHubView />;
      case 'analytics':
        return (
          <ProgressAnalyticsHub
            isDark={resolvedIsDark}
            onNavigate={navigateTo}
            onLogin={() => void loginWithGoogle()}
          />
        );
      case 'profile':
        return <ProfileView onNavigate={navigateTo} />;
      case 'notifications':
        return <NotificationsView />;
      case 'settings':
        return <SettingsView onOpenOnboarding={() => setOnboardingManualOpen(true)} />;
      case 'legal':
        return <LegalIpHub key={legalTab} initialTab={legalTab} />;
      case 'admin':
        return <OwnerControlCentre />;
      default:
        return (
          <HomeDashboard
            onNavigate={navigateTo}
            onOpenChallenge={handleOpenChallenge}
            onOpenCompetition={handleOpenCompetition}
            onOpenHardwareDevice={handleOpenHardwareDevice}
            onOpenTerminal={() => setTerminalOpen(true)}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-kali-bg dark:text-kali-text">
      <TopNavBar
        showDesktopNav={showDesktopNav}
        activeSection={activeSection}
        effectiveRoute={guard.effectiveRoute}
        activeNavItemKey={activeNavItemKey}
        isSectionVisibleInNav={isSectionVisibleInNav}
        isStaff={isStaff}
        previewAsStudent={previewAsStudent}
        user={user}
        unreadNotifications={unreadNotifications}
        terminalOpen={terminalOpen}
        theme={theme}
        authPending={authPending}
        authSlow={authSlow}
        layoutPreference={layoutPreference}
        effectiveLayout={effectiveLayout}
        learningExperience={learningExperience}
        mobileMenuOpen={mobileMenuOpen}
        onSetMobileMenuOpen={setMobileMenuOpen}
        onSelectRouteItem={handleSelectRouteItem}
        onSelectActionItem={handleSelectActionItem}
        onNavigateDirect={navigateTo}
        onToggleTerminal={() => setTerminalOpen((prev) => !prev)}
        onOpenSearch={() => setSearchModalMode('search')}
        onSetTheme={(next) => void setAppearanceTheme(next)}
        onLogin={() => void loginWithGoogle()}
        onCancelPendingSignIn={cancelPendingSignIn}
        onRequestLogout={() => setLogoutDialogOpen(true)}
        onSetLayoutPreference={(pref) => void setLayoutPreference(pref)}
        onSetLearningExperience={(exp) => void setLearningExperience(exp)}
      />

      {/* Staff Student-Preview Banner */}
      {isStaff && previewAsStudent && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span>
              Student Preview Mode is active — hidden or locked sections appear as students see them.
            </span>
            <button
              type="button"
              onClick={() => setPreviewAsStudent(false)}
              className="rounded-md border border-amber-500/40 px-2.5 py-1 font-semibold hover:bg-amber-500/15"
            >
              Exit Preview
            </button>
          </div>
        </div>
      )}

      {/* Main Content Workspace + Docked Integrated Terminal */}
      <div className="flex flex-1 min-w-0">
        <div className="flex-1 min-w-0 flex flex-col">
          <main className="kali-shell-main mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6">
            {guard.effectiveRoute !== 'home' && guard.effectiveRoute !== 'login' && (
              <nav
                aria-label="Breadcrumb"
                className="mb-4 flex items-center gap-1.5 text-xs text-slate-500 dark:text-kali-muted"
              >
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="hover:text-slate-900 dark:hover:text-kali-text transition-colors"
                >
                  Home
                </button>
                {breadcrumb.groupLabel && (
                  <>
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                    <span>{breadcrumb.groupLabel}</span>
                  </>
                )}
                <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                {activeHardwareDevice ? (
                  <>
                    <button
                      type="button"
                      onClick={() => navigateTo('hardware')}
                      className="hover:text-slate-900 dark:hover:text-kali-text transition-colors"
                    >
                      {breadcrumb.itemLabel}
                    </button>
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                    <span className="font-semibold text-slate-900 dark:text-kali-text">
                      {activeHardwareDevice.name}
                    </span>
                  </>
                ) : (
                  <span className="font-semibold text-slate-900 dark:text-kali-text">
                    {breadcrumb.itemLabel}
                  </span>
                )}
              </nav>
            )}

            <ErrorBoundary
              resetKey={`${guard.effectiveRoute}-${selectedHardwareSlug ?? ''}-${activeNavItemKey ?? ''}`}
              sectionLabel={activeSectionTitle}
              onNavigateHome={() => navigateTo('home')}
            >
              <PageTransition routeKey={`${guard.effectiveRoute}-${selectedHardwareSlug ?? ''}`}>
                <Suspense fallback={<LoadingState title={`Loading ${activeSectionTitle}...`} />}>
                  {renderActiveSection()}
                </Suspense>
              </PageTransition>
            </ErrorBoundary>
          </main>

          {/* Platform Footer */}
          <footer className="mt-auto border-t border-slate-200 dark:border-kali-border bg-white/70 dark:bg-kali-sidebar/70 px-4 sm:px-6 lg:px-8 py-5 text-xs text-slate-500 dark:text-kali-muted">
            <div className="mx-auto max-w-7xl space-y-2">
              <p>
                © 2026 KALI3977. All rights reserved for original platform software, KALI3977
                branding, courses, and CTF challenges. Not an official Kali Linux product.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <button
                  type="button"
                  onClick={() => setSearchModalMode('help')}
                  className="hover:text-slate-900 dark:hover:text-kali-text transition-colors"
                >
                  Help &amp; Glossary
                </button>
                <button
                  type="button"
                  onClick={() => openLegalSection('terms')}
                  className="hover:text-slate-900 dark:hover:text-kali-text transition-colors"
                >
                  Terms &amp; Policies
                </button>
                <button
                  type="button"
                  onClick={() => openLegalSection('copyright')}
                  className="hover:text-slate-900 dark:hover:text-kali-text transition-colors"
                >
                  Copyright &amp; Licensing
                </button>
                <button
                  type="button"
                  onClick={() => openLegalSection('report')}
                  className="text-amber-600 dark:text-amber-400 hover:underline transition-colors"
                >
                  Report IP Violation / Dispute
                </button>
              </div>
            </div>
          </footer>
        </div>

        {/* Persistent Docked Integrated Kali Terminal */}
        <IntegratedTerminalDrawer
          open={terminalOpen}
          onClose={() => setTerminalOpen(false)}
          onOpen={() => setTerminalOpen(true)}
          activeSectionTitle={activeSectionTitle}
        />
      </div>

      {/* Onboarding Modal */}
      <OnboardingModal
        open={onboardingManualOpen || showAutoOnboarding}
        initialExperience={learningExperience}
        initialGoal={onboardingGoal}
        onComplete={async (opts) => {
          await completeOnboarding(opts);
          setOnboardingManualOpen(false);
          setOnboardingAutoDismissed(true);
        }}
        onSkip={async () => {
          await completeOnboarding({ skipped: true });
          setOnboardingManualOpen(false);
          setOnboardingAutoDismissed(true);
        }}
        onNavigate={(section) => {
          setOnboardingManualOpen(false);
          setOnboardingAutoDismissed(true);
          navigateTo(section);
        }}
      />

      {/* Global Search & Help / Glossary Modal */}
      <GlobalSearchHelpModal
        open={searchModalMode !== null}
        initialMode={searchModalMode === 'help' ? 'help' : 'search'}
        onClose={() => setSearchModalMode(null)}
        onNavigate={(section) => {
          setSearchModalMode(null);
          navigateTo(section);
        }}
        onOpenTerminal={() => {
          setSearchModalMode(null);
          setTerminalOpen(true);
        }}
      />

      {/* Logout Confirmation */}
      <ConfirmDialog
        open={logoutDialogOpen}
        title="Sign out of KALI3977?"
        description="Your active session on this device will be closed. Your progress, XP, and solved challenges remain saved to your account."
        confirmLabel="Sign Out"
        destructive={false}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => setLogoutDialogOpen(false)}
      />

      {/* Optional Cyber Cursor */}
      <CyberCursor enabled={cursorEnabled} />
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <SectionProvider>
            <FeatureControlProvider>
              <LayoutProvider>
                <KaliShell />
              </LayoutProvider>
            </FeatureControlProvider>
          </SectionProvider>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
