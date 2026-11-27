import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_GLOBAL_FEATURE_CONTROLS,
  mergeGlobalFeatureControls,
  normalizeAllEventOverridesMap,
  resolveEffectiveFeatureMap,
  resolveSingleFeature,
  type AllEventFeatureOverridesMap,
  type GlobalFeatureControls,
  type GlobalFeatureKey,
} from '../lib/domain/feature-controls';
import { useAuth } from './AuthContext';

interface FeatureControlContextValue {
  loading: boolean;
  globalControls: GlobalFeatureControls;
  effectiveGlobal: GlobalFeatureControls;
  eventOverrides: AllEventFeatureOverridesMap;
  reducedMotion: boolean;
  updatedAt: string | null;
  isFeatureEnabled: (key: GlobalFeatureKey, competitionId?: number | null) => boolean;
  refreshFeatureControls: () => Promise<void>;
}

const DEFAULT_EFFECTIVE = resolveEffectiveFeatureMap(DEFAULT_GLOBAL_FEATURE_CONTROLS);

const FeatureControlContext = createContext<FeatureControlContextValue>({
  loading: false,
  globalControls: DEFAULT_GLOBAL_FEATURE_CONTROLS,
  effectiveGlobal: DEFAULT_EFFECTIVE,
  eventOverrides: {},
  reducedMotion: false,
  updatedAt: null,
  isFeatureEnabled: (key) => DEFAULT_EFFECTIVE[key],
  refreshFeatureControls: async () => {},
});

export const FeatureControlProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lastWsEvent } = useAuth();
  const [loading, setLoading] = useState(true);
  const [globalControls, setGlobalControls] = useState<GlobalFeatureControls>(
    DEFAULT_GLOBAL_FEATURE_CONTROLS,
  );
  const [eventOverrides, setEventOverrides] = useState<AllEventFeatureOverridesMap>({});
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const refreshFeatureControls = useCallback(async () => {
    try {
      const res = await fetch('/api/feature-controls', { credentials: 'include' });
      if (!res.ok) throw new Error('Feature controls unavailable');
      const data = (await res.json()) as {
        global?: Record<string, unknown>;
        eventOverrides?: Record<string, unknown>;
        updatedAt?: string | null;
      };
      setGlobalControls(mergeGlobalFeatureControls(data.global));
      setEventOverrides(normalizeAllEventOverridesMap(data.eventOverrides));
      setUpdatedAt(data.updatedAt ?? null);
    } catch {
      // Graceful fallback to safe defaults
      setGlobalControls((prev) => prev || DEFAULT_GLOBAL_FEATURE_CONTROLS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshFeatureControls();
  }, [refreshFeatureControls]);

  useEffect(() => {
    if (lastWsEvent && lastWsEvent.type === 'features:updated') {
      void refreshFeatureControls();
    }
  }, [lastWsEvent, refreshFeatureControls]);

  const effectiveGlobal = useMemo(
    () => resolveEffectiveFeatureMap(globalControls),
    [globalControls],
  );

  // Synchronize HTML dataset attributes for CSS theme & animation kill-switches
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const masterAnimOn = effectiveGlobal.animationSystem && !reducedMotion;

    root.dataset.darkPalette = effectiveGlobal.naturalDarkTheme ? 'natural' : 'classic';
    root.dataset.animations = masterAnimOn ? 'on' : 'off';
    root.dataset.pageTransitions = masterAnimOn && effectiveGlobal.pageTransitions ? 'on' : 'off';
    root.dataset.animatedCharts = masterAnimOn && effectiveGlobal.animatedCharts ? 'on' : 'off';
    root.dataset.cardHover = masterAnimOn && effectiveGlobal.cardHoverEffects ? 'on' : 'off';
    root.dataset.toastAnimations =
      masterAnimOn && effectiveGlobal.animatedNotifications ? 'on' : 'off';
    root.dataset.rankAnimations = masterAnimOn && effectiveGlobal.rankAnimations ? 'on' : 'off';
  }, [effectiveGlobal, reducedMotion]);

  const isFeatureEnabled = useCallback(
    (key: GlobalFeatureKey, competitionId?: number | null): boolean => {
      const override =
        competitionId !== undefined && competitionId !== null
          ? eventOverrides[String(competitionId)]
          : undefined;
      return resolveSingleFeature(globalControls, key, override).effective;
    },
    [globalControls, eventOverrides],
  );

  const value = useMemo(
    () => ({
      loading,
      globalControls,
      effectiveGlobal,
      eventOverrides,
      reducedMotion,
      updatedAt,
      isFeatureEnabled,
      refreshFeatureControls,
    }),
    [
      loading,
      globalControls,
      effectiveGlobal,
      eventOverrides,
      reducedMotion,
      updatedAt,
      isFeatureEnabled,
      refreshFeatureControls,
    ],
  );

  return <FeatureControlContext.Provider value={value}>{children}</FeatureControlContext.Provider>;
};

export function useFeatureControls(): FeatureControlContextValue {
  return useContext(FeatureControlContext);
}
