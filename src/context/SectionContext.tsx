import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  buildDefaultSectionStates,
  evaluateSectionAccess,
  isSectionVisibleInStudentNav,
  isStaffAdminRole,
  type SectionAccessEvaluation,
} from '../lib/domain/sections';
import type { PlatformModuleKey, PlatformSectionState } from '../types/kali';

interface SectionContextValue {
  sections: PlatformSectionState[];
  loading: boolean;
  error: string | null;
  isDegraded: boolean;
  previewAsStudent: boolean;
  setPreviewAsStudent: (next: boolean) => void;
  refreshSections: () => Promise<void>;
  getSection: (key: PlatformModuleKey) => PlatformSectionState | undefined;
  isSectionVisibleInNav: (key: PlatformModuleKey) => boolean;
  evaluateAccess: (key: PlatformModuleKey) => SectionAccessEvaluation;
}

const SectionContext = createContext<SectionContextValue | null>(null);

export const SectionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, lastWsEvent } = useAuth();
  const [sections, setSections] = useState<PlatformSectionState[]>(() => buildDefaultSectionStates());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDegraded, setIsDegraded] = useState(false);
  const [previewAsStudent, setPreviewAsStudentState] = useState(false);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const isStaff = isStaffAdminRole(user?.role);

  useEffect(() => {
    if (!isStaff && previewAsStudent) {
      setPreviewAsStudentState(false);
    }
  }, [isStaff, previewAsStudent]);

  const refreshSections = useCallback(async () => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const reqPromise = (async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/sections', {
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-cache',
          },
        });
        if (!res.ok) {
          throw new Error(`Unable to refresh section controls (HTTP ${res.status}).`);
        }
        const data = (await res.json()) as { sections?: PlatformSectionState[] };
        if (Array.isArray(data.sections) && data.sections.length > 0) {
          setSections(data.sections);
          setError(null);
          setIsDegraded(false);
        } else {
          throw new Error('Section configuration returned empty data.');
        }
      } catch (err) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to sync section availability. Showing default navigation while offline or degraded.',
        );
        setIsDegraded(true);
      } finally {
        setLoading(false);
        inFlightRefreshRef.current = null;
      }
    })();

    inFlightRefreshRef.current = reqPromise;
    return reqPromise;
  }, []);

  useEffect(() => {
    void refreshSections();
  }, [refreshSections, user?.id]);

  // Live refresh when Super Admin toggles any section or Kali Terminal over WebSockets or local events
  useEffect(() => {
    if (lastWsEvent && lastWsEvent.type === 'sections:updated') {
      void refreshSections();
    }
  }, [lastWsEvent, refreshSections]);

  useEffect(() => {
    const onCustomRefresh = () => void refreshSections();
    window.addEventListener('kali3977:sections-updated', onCustomRefresh);
    return () => window.removeEventListener('kali3977:sections-updated', onCustomRefresh);
  }, [refreshSections]);

  const sectionMap = useMemo(
    () => new Map<PlatformModuleKey, PlatformSectionState>(sections.map((s) => [s.sectionKey, s])),
    [sections],
  );

  const getSection = useCallback(
    (key: PlatformModuleKey) => sectionMap.get(key),
    [sectionMap],
  );

  const setPreviewAsStudent = useCallback(
    (next: boolean) => {
      if (!isStaff) {
        setPreviewAsStudentState(false);
        return;
      }
      setPreviewAsStudentState(next);
    },
    [isStaff],
  );

  const isSectionVisibleInNav = useCallback(
    (key: PlatformModuleKey) => {
      const section = sectionMap.get(key);
      if (!section || !section.isLockable) return true;
      if (isStaff && !previewAsStudent) return true;
      return isSectionVisibleInStudentNav(section);
    },
    [sectionMap, isStaff, previewAsStudent],
  );

  const evaluateAccess = useCallback(
    (key: PlatformModuleKey): SectionAccessEvaluation => {
      const section = sectionMap.get(key);
      return evaluateSectionAccess({
        section,
        userRole: user?.role ?? 'guest',
        previewAsStudent: isStaff && previewAsStudent,
      });
    },
    [sectionMap, user?.role, isStaff, previewAsStudent],
  );

  const value = useMemo<SectionContextValue>(
    () => ({
      sections,
      loading,
      error,
      isDegraded,
      previewAsStudent: isStaff && previewAsStudent,
      setPreviewAsStudent,
      refreshSections,
      getSection,
      isSectionVisibleInNav,
      evaluateAccess,
    }),
    [
      sections,
      loading,
      error,
      isDegraded,
      isStaff,
      previewAsStudent,
      setPreviewAsStudent,
      refreshSections,
      getSection,
      isSectionVisibleInNav,
      evaluateAccess,
    ],
  );

  return <SectionContext.Provider value={value}>{children}</SectionContext.Provider>;
};

export function useSections(): SectionContextValue {
  const ctx = useContext(SectionContext);
  if (!ctx) {
    throw new Error('useSections must be used inside SectionProvider');
  }
  return ctx;
}
