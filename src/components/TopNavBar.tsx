import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  Cpu,
  Flag,
  Flame,
  FlaskConical,
  Gamepad2,
  GraduationCap,
  History,
  Home,
  Library,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Radio,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Terminal,
  TrendingUp,
  User,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { LiveOnlineCounter } from './LiveOnlineCounter';
import { useDialogA11y } from '../hooks/useDialogA11y';
import type { AppearanceTheme, LayoutPreference, LearningExperience, NavSection, PlatformModuleKey, UserProfile } from '../types/kali';
import { LAYOUT_OPTIONS } from '../lib/domain/responsive-layout';
import {
  canShowAdminNav,
  computeDropdownViewportShift,
  getDefaultDropdownAlign,
  getVisibleTopNavGroups,
  resolveActiveTopNavState,
  type TopNavGroup,
  type TopNavGroupId,
  type TopNavIconId,
  type TopNavRouteItem,
  type TopNavSubItem,
} from '../lib/domain/top-nav';

const ICON_MAP: Record<TopNavIconId, React.ComponentType<{ className?: string }>> = {
  home: Home,
  flag: Flag,
  flask: FlaskConical,
  gamepad: Gamepad2,
  swords: Swords,
  'book-open': BookOpen,
  'graduation-cap': GraduationCap,
  library: Library,
  cpu: Cpu,
  radio: Radio,
  calendar: Calendar,
  history: History,
  'bar-chart': BarChart3,
  users: Users,
  'message-square': MessageSquare,
  sparkles: Sparkles,
  terminal: Terminal,
  bot: Bot,
  user: User,
  'trending-up': TrendingUp,
  award: Award,
  flame: Flame,
  briefcase: Briefcase,
};

export interface TopNavBarProps {
  showDesktopNav: boolean;
  activeSection: NavSection;
  effectiveRoute: NavSection | 'login';
  activeNavItemKey: string | null;
  isSectionVisibleInNav: (section: PlatformModuleKey) => boolean;
  isStaff: boolean;
  previewAsStudent: boolean;
  user: UserProfile | null;
  unreadNotifications: number;
  terminalOpen: boolean;
  theme: AppearanceTheme;
  authPending: boolean;
  authSlow: boolean;
  layoutPreference: LayoutPreference;
  effectiveLayout: 'mobile' | 'tablet' | 'desktop';
  learningExperience: LearningExperience;
  mobileMenuOpen: boolean;
  onSetMobileMenuOpen: (open: boolean) => void;
  onSelectRouteItem: (item: TopNavRouteItem, e?: React.MouseEvent<HTMLAnchorElement>) => void;
  onSelectActionItem: (actionId: 'terminal') => void;
  onNavigateDirect: (section: NavSection, e?: React.MouseEvent<HTMLAnchorElement>) => void;
  onToggleTerminal: () => void;
  onOpenSearch: () => void;
  onSetTheme: (theme: AppearanceTheme) => void;
  onLogin: () => void;
  onCancelPendingSignIn: () => void;
  onRequestLogout: () => void;
  onSetLayoutPreference: (pref: LayoutPreference) => void;
  onSetLearningExperience: (exp: LearningExperience) => void;
}

const HOVER_CLOSE_DELAY_MS = 140;

export const TopNavBar: React.FC<TopNavBarProps> = ({
  showDesktopNav,
  activeSection,
  effectiveRoute,
  activeNavItemKey,
  isSectionVisibleInNav,
  isStaff,
  previewAsStudent,
  user,
  unreadNotifications,
  terminalOpen,
  theme,
  authPending,
  authSlow,
  layoutPreference,
  effectiveLayout,
  learningExperience,
  mobileMenuOpen,
  onSetMobileMenuOpen,
  onSelectRouteItem,
  onSelectActionItem,
  onNavigateDirect,
  onToggleTerminal,
  onOpenSearch,
  onSetTheme,
  onLogin,
  onCancelPendingSignIn,
  onRequestLogout,
  onSetLayoutPreference,
  onSetLearningExperience,
}) => {
  const [openGroupId, setOpenGroupId] = useState<TopNavGroupId | null>(null);
  const [dropdownShiftX, setDropdownShiftX] = useState<number>(0);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<TopNavGroupId | null>(null);

  const navRootRef = useRef<HTMLDivElement | null>(null);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const triggerRefs = useRef<Partial<Record<TopNavGroupId, HTMLButtonElement | null>>>({});
  const panelRefs = useRef<Partial<Record<TopNavGroupId, HTMLDivElement | null>>>({});
  const closeTimerRef = useRef<number | null>(null);
  const hoverOpenedRef = useRef<{ groupId: TopNavGroupId; at: number } | null>(null);
  const pendingFocusRef = useRef<{ groupId: TopNavGroupId; index: number } | null>(null);

  const visibleGroups = useMemo(
    () =>
      getVisibleTopNavGroups({
        isSectionVisibleInNav,
        isAuthenticated: Boolean(user),
      }),
    [isSectionVisibleInNav, user],
  );

  const showAdmin = canShowAdminNav({ isStaff, previewAsStudent });

  const activeState = useMemo(
    () =>
      resolveActiveTopNavState({
        activeSection,
        activeNavItemKey,
        effectiveRoute,
      }),
    [activeSection, activeNavItemKey, effectiveRoute],
  );

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeAllMenus = useCallback(() => {
    clearCloseTimer();
    setOpenGroupId(null);
    setThemeMenuOpen(false);
    setAccountMenuOpen(false);
  }, [clearCloseTimer]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  // Keep mobile accordion synced to currently active group when opening drawer
  useEffect(() => {
    if (mobileMenuOpen) {
      if (
        activeState.activeGroupId &&
        activeState.activeGroupId !== 'home' &&
        activeState.activeGroupId !== 'admin'
      ) {
        setExpandedMobileGroup(activeState.activeGroupId);
      } else {
        setExpandedMobileGroup('play');
      }
    }
  }, [mobileMenuOpen, activeState.activeGroupId]);

  // Close open dropdowns when switching routes or opening mobile drawer
  useEffect(() => {
    setOpenGroupId(null);
    setAccountMenuOpen(false);
  }, [activeSection, activeNavItemKey, showDesktopNav]);

  // Outside click / Escape dismissal for desktop dropdowns, theme menu, and account menu
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (navRootRef.current && !navRootRef.current.contains(target)) {
        setOpenGroupId(null);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setThemeMenuOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openGroupId) {
          const trigger = triggerRefs.current[openGroupId];
          setOpenGroupId(null);
          trigger?.focus();
        }
        setThemeMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openGroupId]);

  // Dynamically prevent dropdown clipping against left/right viewport edges
  useLayoutEffect(() => {
    if (!openGroupId) {
      setDropdownShiftX(0);
      return;
    }
    const panel = panelRefs.current[openGroupId];
    if (!panel || typeof window === 'undefined') {
      setDropdownShiftX(0);
      return;
    }
    // Reset shift before measuring natural bounds
    panel.style.transform = '';
    const rect = panel.getBoundingClientRect();
    const shift = computeDropdownViewportShift({
      panelLeft: rect.left,
      panelRight: rect.right,
      viewportWidth: window.innerWidth,
      margin: 12,
    });
    setDropdownShiftX(shift);
  }, [openGroupId]);

  useDialogA11y(mobileDrawerRef, {
    open: mobileMenuOpen,
    onClose: () => onSetMobileMenuOpen(false),
    closeOnEscape: true,
  });

  const handleGroupPointerEnter = (groupId: TopNavGroupId, e: React.PointerEvent) => {
    // Only open on hover for non-touch pointers (mouse/pen); touch uses tap-to-toggle
    if (e.pointerType === 'touch') return;
    clearCloseTimer();
    setThemeMenuOpen(false);
    setAccountMenuOpen(false);
    if (openGroupId !== groupId) {
      hoverOpenedRef.current = { groupId, at: Date.now() };
      setOpenGroupId(groupId);
    }
  };

  const handleGroupPointerLeave = (groupId: TopNavGroupId, e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpenGroupId((cur) => (cur === groupId ? null : cur));
    }, HOVER_CLOSE_DELAY_MS);
  };

  const focusMenuItem = useCallback((groupId: TopNavGroupId, index: number) => {
    const panel = panelRefs.current[groupId];
    if (!panel) return;
    const focusables = Array.from(
      panel.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    if (focusables.length === 0) return;
    const safeIdx = ((index % focusables.length) + focusables.length) % focusables.length;
    focusables[safeIdx]?.focus();
  }, []);

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || pending.groupId !== openGroupId) return;
    pendingFocusRef.current = null;
    focusMenuItem(pending.groupId, pending.index);
  }, [openGroupId, focusMenuItem]);

  const handleTriggerKeyDown = (group: TopNavGroup, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      clearCloseTimer();
      if (openGroupId === group.id) {
        focusMenuItem(group.id, 0);
      } else {
        pendingFocusRef.current = { groupId: group.id, index: 0 };
        setOpenGroupId(group.id);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      clearCloseTimer();
      const lastIdx = Math.max(0, group.items.length - 1);
      if (openGroupId === group.id) {
        focusMenuItem(group.id, lastIdx);
      } else {
        pendingFocusRef.current = { groupId: group.id, index: lastIdx };
        setOpenGroupId(group.id);
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      clearCloseTimer();
      const willOpen = openGroupId !== group.id;
      if (willOpen) {
        pendingFocusRef.current = { groupId: group.id, index: 0 };
        setOpenGroupId(group.id);
      } else {
        setOpenGroupId(null);
      }
    } else if (e.key === 'Escape' && openGroupId === group.id) {
      e.preventDefault();
      setOpenGroupId(null);
    }
  };

  const handleMenuKeyDown = (group: TopNavGroup, e: React.KeyboardEvent<HTMLDivElement>) => {
    const panel = panelRefs.current[group.id];
    if (!panel) return;
    const focusables = Array.from(panel.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const currentIndex = focusables.indexOf(document.activeElement as HTMLElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusMenuItem(group.id, currentIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusMenuItem(group.id, currentIndex <= 0 ? focusables.length - 1 : currentIndex - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusMenuItem(group.id, 0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusMenuItem(group.id, focusables.length - 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpenGroupId(null);
      triggerRefs.current[group.id]?.focus();
    }
  };

  const handleSubItemClick = (
    item: TopNavSubItem,
    e?: React.MouseEvent<HTMLAnchorElement>,
  ) => {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) {
      return;
    }
    closeAllMenus();
    onSetMobileMenuOpen(false);
    if (item.kind === 'action') {
      onSelectActionItem(item.actionId);
    } else {
      onSelectRouteItem(item, e);
    }
  };

  const ActiveThemeIcon = theme === 'dark' ? Moon : theme === 'system' ? Monitor : Sun;
  const themeLabel = theme === 'dark' ? 'Dark' : theme === 'system' ? 'System' : 'Light';

  return (
    <>
      <header
        data-testid="smart-topbar"
        className="kali-topbar shrink-0 sticky top-0 z-40 h-14 lg:h-16 border-b border-kali-border bg-kali-surface/95 backdrop-blur-md max-w-full"
      >
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-1 sm:gap-2 lg:gap-3 px-2 sm:px-4 lg:px-6">
          {/* Left: Mobile Drawer Trigger (when !showDesktopNav) + BrandMark */}
          <div className="flex items-center gap-0.5 sm:gap-2.5 shrink-0 min-w-0">
            {!showDesktopNav && (
              <button
                type="button"
                data-testid="mobile-nav-toggle"
                onClick={() => onSetMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                className="relative inline-flex items-center justify-center rounded-[2px] p-1.5 sm:p-2 text-kali-text hover:bg-kali-elevated min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] shrink-0 cursor-pointer"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
                {user && unreadNotifications > 0 && (
                  <span
                    className="sm:hidden absolute top-2 right-2 h-2 w-2 rounded-full bg-rose-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            )}

            <a
              href="#home"
              data-testid="topbar-brand-link"
              onClick={(e) => {
                closeAllMenus();
                onNavigateDirect('home', e);
              }}
              aria-label="KALI3977 Home"
              className="inline-flex items-center rounded-[2px] py-1 pr-0.5 sm:pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kali-accent shrink-0 [&_span]:text-[15px] sm:[&_span]:text-base"
            >
              <BrandMark size={22} />
            </a>
          </div>

          {/* Center: Desktop Smart Navigation with Hover Submenus */}
          {showDesktopNav && (
            <nav
              ref={navRootRef}
              aria-label="Primary Navigation"
              data-testid="desktop-primary-nav"
              className="flex items-center gap-0.5 xl:gap-1 min-w-0"
            >
              {visibleGroups.map((group) => {
                const isGroupActive = activeState.activeGroupId === group.id;

                // Direct top-level link (Home)
                if (group.directSection) {
                  return (
                    <a
                      key={group.id}
                      href={`#${group.directSection}`}
                      data-testid={`topnav-link-${group.id}`}
                      onClick={(e) => {
                        closeAllMenus();
                        onNavigateDirect(group.directSection!, e);
                      }}
                      aria-current={isGroupActive ? 'page' : undefined}
                      className={`relative inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-2 text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        isGroupActive
                          ? 'text-kali-text font-semibold'
                          : 'text-kali-muted hover:text-kali-text'
                      }`}
                    >
                      <span>{group.label}</span>
                      {isGroupActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-2.5 -bottom-[13px] h-[2px] bg-kali-accent"
                        />
                      )}
                    </a>
                  );
                }

                // Hover + click + keyboard dropdown group
                const isOpen = openGroupId === group.id;
                const defaultAlign = getDefaultDropdownAlign(group.id);

                return (
                  <div
                    key={group.id}
                    data-testid={`topnav-group-${group.id}`}
                    className="relative shrink-0"
                    onPointerEnter={(e) => handleGroupPointerEnter(group.id, e)}
                    onPointerLeave={(e) => handleGroupPointerLeave(group.id, e)}
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setOpenGroupId((cur) => (cur === group.id ? null : cur));
                      }
                    }}
                  >
                    <button
                      ref={(el) => {
                        triggerRefs.current[group.id] = el;
                      }}
                      type="button"
                      data-testid={`topnav-trigger-${group.id}`}
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      aria-controls={`topnav-menu-${group.id}`}
                      onClick={() => {
                        clearCloseTimer();
                        setThemeMenuOpen(false);
                        setAccountMenuOpen(false);
                        const hoverMeta = hoverOpenedRef.current;
                        const justOpenedByHover =
                          hoverMeta !== null &&
                          hoverMeta.groupId === group.id &&
                          Date.now() - hoverMeta.at < 350;
                        if (justOpenedByHover) {
                          hoverOpenedRef.current = null;
                          setOpenGroupId(group.id);
                          return;
                        }
                        hoverOpenedRef.current = null;
                        setOpenGroupId((cur) => (cur === group.id ? null : group.id));
                      }}
                      onKeyDown={(e) => handleTriggerKeyDown(group, e)}
                      className={`relative inline-flex items-center gap-1 px-2.5 xl:px-3 py-2 text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        isGroupActive
                          ? 'text-kali-text font-semibold'
                          : isOpen
                            ? 'text-kali-text'
                            : 'text-kali-muted hover:text-kali-text'
                      }`}
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`h-3 w-3 shrink-0 opacity-65 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 opacity-100 text-kali-accent' : ''
                        }`}
                        aria-hidden="true"
                      />
                      {isGroupActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-2.5 -bottom-[13px] h-[2px] bg-kali-accent"
                        />
                      )}
                    </button>

                    {/* Invisible hover-bridge + animated dropdown panel */}
                    <div
                      className={`absolute top-full pt-1.5 z-50 ${
                        defaultAlign === 'right' ? 'right-0' : 'left-0'
                      } ${isOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
                    >
                      <div
                        ref={(el) => {
                          panelRefs.current[group.id] = el;
                        }}
                        id={`topnav-menu-${group.id}`}
                        role="menu"
                        aria-label={`${group.label} submenu`}
                        data-testid={`topnav-menu-${group.id}`}
                        data-open={String(isOpen)}
                        onKeyDown={(e) => handleMenuKeyDown(group, e)}
                        style={
                          isOpen && dropdownShiftX !== 0
                            ? { transform: `translateX(${dropdownShiftX}px)` }
                            : undefined
                        }
                        className={`kali-topnav-dropdown min-w-[252px] w-max max-w-[300px] rounded-[2px] border border-kali-border-strong bg-kali-surface p-1 shadow-xl shadow-black/15 dark:shadow-black/55 ${
                          isOpen
                            ? 'opacity-100 translate-y-0 visible'
                            : 'opacity-0 -translate-y-1 invisible'
                        }`}
                      >
                        <div className="space-y-0.5">
                          {group.items.map((item) => {
                            const Icon = ICON_MAP[item.icon];
                            const isItemActive =
                              item.kind === 'action' && item.actionId === 'terminal'
                                ? terminalOpen
                                : activeState.activeItemKey === item.key;

                            const itemClasses = `flex w-full items-start justify-between gap-2.5 rounded-[2px] px-2.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kali-accent ${
                              isItemActive
                                ? 'bg-kali-accent/10 text-kali-accent'
                                : 'text-kali-text hover:bg-kali-elevated'
                            }`;

                            if (item.kind === 'action') {
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  role="menuitem"
                                  data-testid={`topnav-item-${item.key}`}
                                  onClick={() => handleSubItemClick(item)}
                                  className={itemClasses}
                                >
                                  <span className="flex items-start gap-2.5 text-left min-w-0">
                                    <Icon
                                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                                        isItemActive
                                          ? 'text-kali-accent'
                                          : 'text-kali-muted'
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <span className="min-w-0">
                                      <span className={`block text-[13px] leading-tight whitespace-nowrap ${isItemActive ? 'font-semibold' : 'font-medium'}`}>
                                        {item.label}
                                      </span>
                                      {item.description && (
                                        <span className="mt-0.5 block text-[11px] leading-snug text-kali-muted">
                                          {item.description}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                  {item.actionId === 'terminal' && terminalOpen && (
                                    <span className="mt-0.5 text-[10px] font-mono font-medium text-kali-accent shrink-0">
                                      Open
                                    </span>
                                  )}
                                </button>
                              );
                            }

                            return (
                              <a
                                key={item.key}
                                href={`#${item.section}`}
                                role="menuitem"
                                data-testid={`topnav-item-${item.key}`}
                                aria-current={isItemActive ? 'page' : undefined}
                                onClick={(e) => handleSubItemClick(item, e)}
                                className={itemClasses}
                              >
                                <span className="flex items-start gap-2.5 text-left min-w-0">
                                  <Icon
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      isItemActive
                                        ? 'text-kali-accent'
                                        : 'text-kali-muted'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">
                                    <span className={`block text-[13px] leading-tight whitespace-nowrap ${isItemActive ? 'font-semibold' : 'font-medium'}`}>
                                      {item.label}
                                    </span>
                                    {item.description && (
                                      <span className="mt-0.5 block text-[11px] leading-snug text-kali-muted">
                                        {item.description}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                {isItemActive && (
                                  <span
                                    aria-hidden="true"
                                    className="mt-1.5 h-1.5 w-1.5 rounded-full bg-kali-accent shrink-0"
                                  />
                                )}
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Staff-Only Admin Navigation Link (never rendered for ordinary players) */}
              {showAdmin && (
                <a
                  href="#admin"
                  data-testid="topnav-link-admin"
                  onClick={(e) => {
                    closeAllMenus();
                    onNavigateDirect('admin', e);
                  }}
                  aria-current={activeState.activeGroupId === 'admin' ? 'page' : undefined}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-2 text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    activeState.activeGroupId === 'admin'
                      ? 'text-kali-text font-semibold'
                      : 'text-kali-muted hover:text-kali-text'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 shrink-0 text-kali-accent" aria-hidden="true" />
                  <span>Admin</span>
                  {activeState.activeGroupId === 'admin' && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 -bottom-[13px] h-[2px] bg-kali-accent"
                    />
                  )}
                </a>
              )}
            </nav>
          )}

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Active Players Indicator */}
            <LiveOnlineCounter onAdminClick={() => onNavigateDirect('admin')} />

            {/* Search (Ctrl+K) */}
            <button
              type="button"
              data-testid="topbar-search-button"
              onClick={() => {
                closeAllMenus();
                onOpenSearch();
              }}
              aria-label="Search challenges and platform content"
              aria-keyshortcuts="Control+K Meta+K"
              title="Search (Ctrl+K)"
              className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-kali-border bg-kali-surface p-1.5 sm:p-2 2xl:px-2.5 text-xs text-kali-text hover:border-kali-border-strong hover:bg-kali-elevated whitespace-nowrap shrink-0 min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] transition-colors cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-kali-muted shrink-0" aria-hidden="true" />
              <kbd
                aria-hidden="true"
                className="hidden 2xl:inline rounded-[2px] border border-kali-border bg-kali-inset px-1.5 py-0.5 font-mono text-[10px] text-kali-muted"
              >
                Ctrl+K
              </kbd>
            </button>

            {/* Notifications (Authenticated users only) */}
            {user && isSectionVisibleInNav('notifications') && (
              <a
                href="#notifications"
                data-testid="topbar-notifications-link"
                onClick={(e) => {
                  closeAllMenus();
                  onNavigateDirect('notifications', e);
                }}
                aria-label={
                  unreadNotifications > 0
                    ? `Notifications (${unreadNotifications} unread)`
                    : 'Notifications'
                }
                aria-current={activeSection === 'notifications' ? 'page' : undefined}
                title="Notifications"
                className={`relative hidden sm:inline-flex items-center justify-center rounded-[2px] border p-2 shrink-0 min-h-[36px] min-w-[36px] transition-colors ${
                  activeSection === 'notifications'
                    ? 'border-kali-accent bg-kali-accent/10 text-kali-accent'
                    : 'border-kali-border bg-kali-surface text-kali-muted hover:text-kali-text hover:border-kali-border-strong hover:bg-kali-elevated'
                }`}
              >
                <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span
                    data-testid="topbar-notifications-count"
                    className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono text-[10px] font-bold text-white"
                  >
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </a>
            )}

            {/* Theme Selector (Light / Dark / System) */}
            <div ref={themeMenuRef} data-testid="global-theme-selector" className="relative shrink-0">
              <button
                type="button"
                data-testid="topbar-theme-button"
                onClick={() => {
                  setOpenGroupId(null);
                  setAccountMenuOpen(false);
                  setThemeMenuOpen((o) => !o);
                }}
                aria-label={`Appearance theme: ${themeLabel}`}
                aria-expanded={themeMenuOpen}
                aria-haspopup="menu"
                title={`Theme: ${themeLabel}`}
                className="inline-flex items-center justify-center rounded-[2px] border border-kali-border bg-kali-surface p-1.5 sm:p-2 text-kali-muted hover:text-kali-text hover:border-kali-border-strong hover:bg-kali-elevated shrink-0 min-h-[34px] min-w-[34px] sm:min-h-[36px] sm:min-w-[36px] transition-colors cursor-pointer"
              >
                <ActiveThemeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>

              {themeMenuOpen && (
                <div
                  role="menu"
                  aria-label="Appearance Theme Options"
                  className="kali-expand-enter absolute right-0 top-11 w-40 rounded-[2px] border border-kali-border-strong bg-kali-surface p-1 shadow-xl shadow-black/15 dark:shadow-black/55 z-50 space-y-0.5"
                >
                  <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-kali-muted">
                    Appearance
                  </div>
                  {(
                    [
                      { id: 'light' as AppearanceTheme, label: 'Light', Icon: Sun },
                      { id: 'dark' as AppearanceTheme, label: 'Dark', Icon: Moon },
                      { id: 'system' as AppearanceTheme, label: 'System', Icon: Monitor },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const activeMode = theme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={activeMode}
                        data-testid={`theme-option-${id}`}
                        onClick={() => {
                          onSetTheme(id);
                          setThemeMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-[2px] px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                          activeMode
                            ? 'bg-kali-accent/12 text-kali-accent font-semibold'
                            : 'text-kali-text hover:bg-kali-elevated'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </span>
                        {activeMode && <Check className="h-3.5 w-3.5 text-kali-accent" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Player Profile Indicator & Account Menu OR Sign In */}
            {user ? (
              <div ref={accountMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  data-testid="topbar-player-indicator"
                  onClick={() => {
                    setOpenGroupId(null);
                    setThemeMenuOpen(false);
                    setAccountMenuOpen((o) => !o);
                  }}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  aria-label={`Player account: ${user.username || user.displayName}`}
                  className="rounded-[2px] border border-kali-border bg-kali-surface px-2.5 py-2 text-xs font-medium text-kali-text hover:border-kali-border-strong hover:bg-kali-elevated whitespace-nowrap shrink-0 min-h-[36px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span className="font-semibold hidden xl:inline max-w-[110px] truncate">
                    {user.username || user.displayName}
                  </span>
                  <span className="hidden xl:inline text-kali-border-strong" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-kali-muted tabular-nums">L{user.level}</span>
                  <span className="text-kali-border-strong" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono font-semibold text-kali-accent tabular-nums">
                    {user.xp.toLocaleString()} XP
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 opacity-60 transition-transform duration-150 ${
                      accountMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Player Account Menu"
                    className="kali-expand-enter absolute right-0 top-11 w-52 rounded-[2px] border border-kali-border-strong bg-kali-surface p-1 shadow-xl shadow-black/15 dark:shadow-black/55 z-50 space-y-0.5"
                  >
                    <div className="px-2.5 py-1.5 border-b border-kali-border mb-1">
                      <p className="text-xs font-semibold text-kali-text truncate">
                        {user.displayName || user.username}
                      </p>
                      <p className="font-mono text-[11px] text-kali-muted truncate">
                        @{user.username} · Level {user.level}
                      </p>
                    </div>
                    <a
                      href="#profile"
                      role="menuitem"
                      onClick={(e) => {
                        setAccountMenuOpen(false);
                        onNavigateDirect('profile', e);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[2px] px-2.5 py-2 text-xs font-medium text-kali-text hover:bg-kali-elevated"
                    >
                      <User className="h-3.5 w-3.5 text-kali-muted" aria-hidden="true" />
                      <span>My Profile</span>
                    </a>
                    <a
                      href="#settings"
                      role="menuitem"
                      onClick={(e) => {
                        setAccountMenuOpen(false);
                        onNavigateDirect('settings', e);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[2px] px-2.5 py-2 text-xs font-medium text-kali-text hover:bg-kali-elevated"
                    >
                      <Settings className="h-3.5 w-3.5 text-kali-muted" aria-hidden="true" />
                      <span>Settings</span>
                    </a>
                    <div className="my-1 border-t border-kali-border" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onRequestLogout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[2px] px-2.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Log Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="topbar-signin-button"
                  disabled={authPending}
                  onClick={onLogin}
                  className="rounded-[2px] bg-kali-text px-2.5 sm:px-3.5 py-1.5 sm:py-2 font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.04em] sm:tracking-[0.06em] text-kali-bg hover:bg-kali-accent hover:text-kali-accent-ink disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 min-h-[34px] sm:min-h-[36px] flex items-center cursor-pointer"
                >
                  {authPending ? 'Signing in...' : 'Sign In'}
                </button>
                {authPending && authSlow && (
                  <button
                    type="button"
                    onClick={onCancelPendingSignIn}
                    className="rounded-[2px] border border-kali-border-strong px-2.5 py-2 font-mono text-[11px] font-medium text-kali-text hover:bg-kali-elevated whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Slide-Out Accordion Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-[2px]"
          onClick={() => onSetMobileMenuOpen(false)}
        >
          <div
            id="mobile-nav-drawer"
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Platform Navigation"
            data-testid="mobile-nav-drawer"
            className="w-[min(86vw,21rem)] max-w-full bg-white dark:bg-kali-sidebar border-r border-slate-200 dark:border-kali-border flex flex-col h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between px-4 border-b border-slate-200 dark:border-kali-border shrink-0">
              <BrandMark size={22} />
              <button
                type="button"
                onClick={() => onSetMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-kali-elevated"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile Navigation" className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {visibleGroups.map((group) => {
                const isGroupActive = activeState.activeGroupId === group.id;

                if (group.directSection) {
                  return (
                    <a
                      key={group.id}
                      href={`#${group.directSection}`}
                      data-testid={`mobile-nav-link-${group.id}`}
                      onClick={(e) => {
                        onSetMobileMenuOpen(false);
                        onNavigateDirect(group.directSection!, e);
                      }}
                      aria-current={isGroupActive ? 'page' : undefined}
                      className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                        isGroupActive
                          ? 'bg-emerald-500/12 dark:bg-kali-accent/15 text-emerald-700 dark:text-kali-accent'
                          : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-kali-elevated'
                      }`}
                    >
                      <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{group.label}</span>
                    </a>
                  );
                }

                const isExpanded = expandedMobileGroup === group.id;

                return (
                  <div
                    key={group.id}
                    className="rounded-xl border border-slate-200/80 dark:border-kali-border/80 bg-slate-50/50 dark:bg-kali-surface/40 overflow-hidden"
                  >
                    <button
                      type="button"
                      data-testid={`mobile-accordion-${group.id}`}
                      onClick={() => setExpandedMobileGroup((cur) => (cur === group.id ? null : group.id))}
                      aria-expanded={isExpanded}
                      aria-controls={`mobile-group-panel-${group.id}`}
                      className={`flex w-full min-h-[46px] items-center justify-between px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                        isGroupActive
                          ? 'text-emerald-700 dark:text-kali-accent'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 opacity-75 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isExpanded && (
                      <div
                        id={`mobile-group-panel-${group.id}`}
                        className="kali-expand-enter border-t border-slate-200/70 dark:border-kali-border/70 bg-white dark:bg-kali-sidebar/70 p-1.5 space-y-0.5"
                      >
                        {group.items.map((item) => {
                          const Icon = ICON_MAP[item.icon];
                          const isItemActive =
                            item.kind === 'action' && item.actionId === 'terminal'
                              ? terminalOpen
                              : activeState.activeItemKey === item.key;

                          const cls = `flex w-full min-h-[46px] items-start justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                            isItemActive
                              ? 'bg-kali-accent/10 text-kali-accent font-semibold'
                              : 'font-medium text-kali-text hover:bg-kali-elevated'
                          }`;

                          if (item.kind === 'action') {
                            return (
                              <button
                                key={item.key}
                                type="button"
                                data-testid={`mobile-nav-item-${item.key}`}
                                onClick={() => handleSubItemClick(item)}
                                className={cls}
                              >
                                <span className="flex items-start gap-3 text-left min-w-0">
                                  <Icon className="mt-0.5 h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
                                  <span className="min-w-0">
                                    <span className="block leading-tight">{item.label}</span>
                                    {item.description && (
                                      <span className="mt-0.5 block text-[11px] font-normal leading-snug text-kali-muted">
                                        {item.description}
                                      </span>
                                    )}
                                  </span>
                                </span>
                              </button>
                            );
                          }

                          return (
                            <a
                              key={item.key}
                              href={`#${item.section}`}
                              data-testid={`mobile-nav-item-${item.key}`}
                              aria-current={isItemActive ? 'page' : undefined}
                              onClick={(e) => handleSubItemClick(item, e)}
                              className={cls}
                            >
                              <span className="flex items-start gap-3 text-left min-w-0">
                                <Icon className="mt-0.5 h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
                                <span className="min-w-0">
                                  <span className="block leading-tight">{item.label}</span>
                                  {item.description && (
                                    <span className="mt-0.5 block text-[11px] font-normal leading-snug text-kali-muted">
                                      {item.description}
                                    </span>
                                  )}
                                </span>
                              </span>
                              {isItemActive && (
                                <span
                                  aria-hidden="true"
                                  className="mt-1.5 h-1.5 w-1.5 rounded-full bg-kali-accent shrink-0"
                                />
                              )}
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Authenticated Account Links in Mobile Drawer */}
              {user && (
                <div className="pt-2 mt-2 border-t border-slate-200 dark:border-kali-border space-y-1">
                  {isSectionVisibleInNav('notifications') && (
                    <a
                      href="#notifications"
                      onClick={(e) => {
                        onSetMobileMenuOpen(false);
                        onNavigateDirect('notifications', e);
                      }}
                      className={`flex w-full min-h-[44px] items-center justify-between gap-3 rounded-lg px-3.5 py-2 text-sm font-medium ${
                        activeSection === 'notifications'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-kali-accent font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-kali-elevated'
                      }`}
                    >
                      <span className="inline-flex items-center gap-3">
                        <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Notifications</span>
                      </span>
                      {unreadNotifications > 0 && (
                        <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                          {unreadNotifications}
                        </span>
                      )}
                    </a>
                  )}
                  <a
                    href="#settings"
                    onClick={(e) => {
                      onSetMobileMenuOpen(false);
                      onNavigateDirect('settings', e);
                    }}
                    className={`flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium ${
                      activeSection === 'settings'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-kali-accent font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-kali-elevated'
                    }`}
                  >
                    <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Settings</span>
                  </a>
                </div>
              )}

              {/* Staff-Only Admin Panel */}
              {showAdmin && (
                <div className="pt-2 border-t border-slate-200 dark:border-kali-border">
                  <a
                    href="#admin"
                    data-testid="mobile-nav-link-admin"
                    onClick={(e) => {
                      onSetMobileMenuOpen(false);
                      onNavigateDirect('admin', e);
                    }}
                    aria-current={activeSection === 'admin' ? 'page' : undefined}
                    className="flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold text-violet-700 dark:text-violet-400 hover:bg-violet-500/10"
                  >
                    <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Admin Panel</span>
                  </a>
                </div>
              )}

              {/* Compact Preferences inside Mobile Drawer */}
              <div className="pt-3 mt-2 border-t border-slate-200 dark:border-kali-border grid grid-cols-2 gap-2 px-1">
                <div>
                  <label
                    htmlFor="mobile-layout-preference-select"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Layout ({effectiveLayout})
                  </label>
                  <select
                    id="mobile-layout-preference-select"
                    value={layoutPreference}
                    onChange={(e) => onSetLayoutPreference(e.target.value as LayoutPreference)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    {LAYOUT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="mobile-learning-experience-select"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Experience
                  </label>
                  <select
                    id="mobile-learning-experience-select"
                    value={learningExperience}
                    onChange={(e) => onSetLearningExperience(e.target.value as LearningExperience)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="expert">Expert</option>
                  </select>
                </div>
              </div>
            </nav>

            {user && (
              <div className="mt-auto shrink-0 border-t border-slate-200 dark:border-kali-border p-3">
                <button
                  type="button"
                  onClick={onRequestLogout}
                  className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
