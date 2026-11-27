import React, { useEffect, useState } from 'react';
import { Check, Moon, RotateCcw, Sun, SunMoon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog } from './ConfirmDialog';
import {
  APPLY_SCOPE_OPTIONS,
  INITIAL_PLATFORM_DEFAULTS,
} from '../lib/domain/platform-defaults';
import type {
  AppearanceTheme,
  PlatformDefaults,
  PlatformDefaultsApplyScope,
} from '../types/kali';

export interface PlatformDefaultsAuditLogItem {
  id: number;
  actorEmail: string | null;
  action: string;
  resourceId: string;
  previousStateJson?: Record<string, unknown> | null;
  newStateJson?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AdminPlatformDefaultsPayload {
  defaults: PlatformDefaults;
  initialDefaults: PlatformDefaults;
  updatedAt: string | null;
  updatedByEmail: string | null;
  canEdit: boolean;
  auditLogs: PlatformDefaultsAuditLogItem[];
}

export interface AdminPlatformDefaultsSaveResponse {
  ok: boolean;
  defaults: PlatformDefaults;
  applyScope: PlatformDefaultsApplyScope;
  changedKeys: string[];
  affectedUsersCount: number;
  auditLogs: PlatformDefaultsAuditLogItem[];
}

interface AppearanceThemeDefaultsCardProps {
  title?: string;
  subtitle?: string;
  data?: AdminPlatformDefaultsPayload | null;
  onUpdated?: (next: AdminPlatformDefaultsPayload) => void;
}

export const AppearanceThemeDefaultsCard: React.FC<AppearanceThemeDefaultsCardProps> = ({
  title = 'Appearance & Theme Settings',
  subtitle = 'Configure the platform default Light/Dark theme for new visitors and existing users without overwriting saved personal preferences unless explicitly confirmed.',
  data: externalData,
  onUpdated,
}) => {
  const { apiFetch, refreshProfile } = useAuth();
  const [internalData, setInternalData] = useState<AdminPlatformDefaultsPayload | null>(null);
  const [loading, setLoading] = useState(!externalData);
  const [themeDraft, setThemeDraft] = useState<AppearanceTheme>(
    externalData?.defaults.defaultTheme ?? INITIAL_PLATFORM_DEFAULTS.defaultTheme,
  );
  const [applyScope, setApplyScope] = useState<PlatformDefaultsApplyScope>('new_users_only');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmPending, setConfirmPending] = useState<null | {
    targetTheme: AppearanceTheme;
    mode: 'save' | 'reset';
  }>(null);

  const activeData = externalData ?? internalData;
  const canEdit = activeData ? activeData.canEdit : true;
  const currentSavedTheme =
    activeData?.defaults.defaultTheme ?? INITIAL_PLATFORM_DEFAULTS.defaultTheme;

  useEffect(() => {
    if (externalData) {
      setThemeDraft(externalData.defaults.defaultTheme);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const loadDefaults = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await apiFetch<AdminPlatformDefaultsPayload>('/api/admin/platform-defaults');
        if (!cancelled) {
          setInternalData(res);
          setThemeDraft(res.defaults.defaultTheme);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load appearance & theme defaults.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadDefaults();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, externalData]);

  const executeThemeUpdate = async (
    targetTheme: AppearanceTheme,
    mode: 'save' | 'reset',
    confirmGlobalOverwrite: boolean,
  ) => {
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<AdminPlatformDefaultsSaveResponse>('/api/admin/platform-defaults', {
        method: 'POST',
        body: JSON.stringify({
          defaults: { defaultTheme: targetTheme },
          applyScope,
          confirmGlobalOverwrite,
        }),
      });

      const mergedPayload: AdminPlatformDefaultsPayload = {
        defaults: res.defaults,
        initialDefaults: activeData?.initialDefaults ?? INITIAL_PLATFORM_DEFAULTS,
        updatedAt: new Date().toISOString(),
        updatedByEmail: activeData?.updatedByEmail ?? null,
        canEdit,
        auditLogs: res.auditLogs || activeData?.auditLogs || [],
      };
      if (!externalData) {
        setInternalData(mergedPayload);
      }
      setThemeDraft(res.defaults.defaultTheme);
      onUpdated?.(mergedPayload);
      await refreshProfile();

      const scopeLabel =
        applyScope === 'all_users'
          ? `all users (${res.affectedUsersCount} account${res.affectedUsersCount === 1 ? '' : 's'} updated)`
          : applyScope === 'uncustomized_users'
            ? `uncustomized users (${res.affectedUsersCount} account${res.affectedUsersCount === 1 ? '' : 's'} updated)`
            : 'new users & first-time visitors only';

      setStatusMsg(
        mode === 'reset'
          ? `Default theme reset to Light (${scopeLabel}).`
          : `Default platform theme saved as ${targetTheme === 'light' ? 'Light' : 'Dark'} (${scopeLabel}).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save default platform theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestSubmit = (targetTheme: AppearanceTheme, mode: 'save' | 'reset') => {
    if (!canEdit || saving) return;
    if (applyScope === 'all_users') {
      setConfirmPending({ targetTheme, mode });
      return;
    }
    void executeThemeUpdate(targetTheme, mode, false);
  };

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
            <SunMoon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1 font-mono text-slate-700 dark:text-slate-200">
            Current Default: <strong className="capitalize">{currentSavedTheme}</strong>
          </span>
          <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-300">
            Initial Default: Light
          </span>
        </div>
      </div>

      {!canEdit && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
          Read-only view: Only authorized Platform Owners or Administrators with <code>admin:platform_settings</code> permission can update default platform theme settings.
        </div>
      )}

      {loading ? (
        <div className="py-4 text-xs text-slate-500 dark:text-slate-400">
          Loading platform theme settings...
        </div>
      ) : (
        <>
          {/* A. Default Platform Theme */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Default Platform Theme
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    id: 'light',
                    label: 'Light Theme (Initial Default)',
                    desc: 'Crisp high-contrast light workspace for new visitors and default accounts.',
                    icon: Sun,
                  },
                  {
                    id: 'dark',
                    label: 'Dark Theme',
                    desc: 'Low-glare dark security operations workspace as the platform baseline.',
                    icon: Moon,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeDraft === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!canEdit || saving}
                    aria-pressed={active}
                    onClick={() => setThemeDraft(opt.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors disabled:opacity-60 ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-200 dark:border-kali-border hover:border-slate-300 dark:hover:border-kali-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <Icon className="h-4 w-4 text-emerald-500 shrink-0" />
                        {opt.label}
                      </span>
                      {active && <Check className="h-4 w-4 text-emerald-500 shrink-0" />}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* B. Apply Default To */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              Apply Default To
            </p>
            <div className="grid gap-2.5">
              {APPLY_SCOPE_OPTIONS.map((scope) => {
                const selected = applyScope === scope.id;
                const labelText =
                  scope.id === 'new_users_only'
                    ? 'New users only'
                    : scope.id === 'uncustomized_users'
                      ? 'Users without custom preferences'
                      : 'All users (overwrite personal preferences — requires confirmation)';
                return (
                  <label
                    key={scope.id}
                    className={`flex items-start gap-3 rounded-lg border p-3 text-xs cursor-pointer transition-colors ${
                      selected
                        ? scope.requiresConfirmation
                          ? 'border-amber-500 bg-amber-500/10'
                          : 'border-emerald-500 bg-emerald-500/10'
                        : 'border-slate-200 dark:border-kali-border hover:bg-slate-50 dark:hover:bg-kali-elevated/50'
                    } ${!canEdit ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    <input
                      type="radio"
                      name={`${title}-theme-apply-scope`}
                      value={scope.id}
                      checked={selected}
                      disabled={!canEdit || saving}
                      onChange={() => setApplyScope(scope.id)}
                      className="mt-0.5 accent-emerald-500"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{labelText}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {scope.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {statusMsg && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
              {errorMsg}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-kali-border pt-4">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Users can always switch Light/Dark manually in Profile &amp; Settings. Personal choices stay preserved unless “All users” is confirmed.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canEdit || saving}
                onClick={() => handleRequestSubmit(INITIAL_PLATFORM_DEFAULTS.defaultTheme, 'reset')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Default (Light)
              </button>
              <button
                type="button"
                disabled={!canEdit || saving}
                onClick={() => handleRequestSubmit(themeDraft, 'save')}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmPending)}
        title={
          confirmPending?.mode === 'reset'
            ? 'Confirm Global Theme Reset'
            : 'Confirm Global Theme Overwrite'
        }
        description={
          confirmPending
            ? `Apply "${confirmPending.targetTheme === 'light' ? 'Light' : 'Dark'}" theme to ALL user accounts? This will overwrite users' manually saved personal theme preferences across the platform.`
            : ''
        }
        confirmLabel="Apply to All Users"
        destructive
        onConfirm={() => {
          if (!confirmPending) return;
          const pending = confirmPending;
          setConfirmPending(null);
          void executeThemeUpdate(pending.targetTheme, pending.mode, true);
        }}
        onCancel={() => setConfirmPending(null)}
      />
    </section>
  );
};
