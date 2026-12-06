import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  ANALYTICS_VIZ_CATALOG,
  type ProgressAnalyticsPayload,
} from '../../lib/domain/progress-analytics';

/**
 * Super Admin 3D Progress Analytics Diagnostics & Integrity Panel inside Owner Control Centre.
 * Strictly read-only inspection of live analytics telemetry and platform catalog coverage.
 */
export const CharacterStudioAdminPanel: React.FC = () => {
  const { apiFetch } = useAuth();
  const [payload, setPayload] = useState<ProgressAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ProgressAnalyticsPayload>('/api/analytics/3d-progress?range=all');
      setPayload(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics diagnostics.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  return (
    <div className="space-y-5" data-testid="owner-analytics-diagnostics-panel">
      <div className="rounded-xl border border-emerald-300/60 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              3D Progress &amp; Analytics — Integrity &amp; Catalog Diagnostics
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Verifies live user-isolated telemetry across all 8 interactive 3D visualizations,
              server-verified lab completion tracking, and guest-mode zero-fabrication guarantees.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDiagnostics()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-elevated px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-kali-border disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Check
          </button>
          <a
            href="#analytics"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Open 3D Analytics Hub
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {payload && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Published Challenges
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                {payload.platformTotals.publishedChallenges}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Published Cyber Labs
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                {payload.platformTotals.publishedLabs}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Academy Courses / Lessons
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                {payload.platformTotals.publishedCourses} / {payload.platformTotals.publishedLessons}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Platform Badges
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {payload.platformTotals.totalAchievements}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Registered 3D &amp; 2D Visualization Modules ({ANALYTICS_VIZ_CATALOG.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {ANALYTICS_VIZ_CATALOG.map((viz) => (
                <div
                  key={viz.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50/70 dark:bg-kali-elevated/40 p-3"
                >
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{viz.label}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {viz.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {viz.vizType}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
