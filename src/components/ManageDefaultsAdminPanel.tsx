import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Globe,
  GraduationCap,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog } from './ConfirmDialog';
import {
  AppearanceThemeDefaultsCard,
  type AdminPlatformDefaultsPayload,
  type AdminPlatformDefaultsSaveResponse,
} from './AppearanceThemeDefaultsCard';
import {
  APPLY_SCOPE_OPTIONS,
  INITIAL_PLATFORM_DEFAULTS,
  LANDING_PAGE_OPTIONS,
  PLATFORM_LANGUAGE_OPTIONS,
} from '../lib/domain/platform-defaults';
import { LAYOUT_OPTIONS } from '../lib/domain/responsive-layout';
import type {
  LandingPageSection,
  LayoutPreference,
  LearningExperience,
  PlatformDefaults,
  PlatformDefaultsApplyScope,
  PlatformLanguage,
  ProfileVisibility,
  ProgressionMode,
  UserNotificationPrefs,
} from '../types/kali';

interface ScopeSelectorProps {
  name: string;
  value: PlatformDefaultsApplyScope;
  disabled: boolean;
  onChange: (next: PlatformDefaultsApplyScope) => void;
}

const ScopeSelector: React.FC<ScopeSelectorProps> = ({ name, value, disabled, onChange }) => (
  <div className="space-y-2">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
      Apply Default To
    </p>
    <div className="grid gap-2 sm:grid-cols-3">
      {APPLY_SCOPE_OPTIONS.map((scope) => {
        const selected = value === scope.id;
        const shortLabel =
          scope.id === 'new_users_only'
            ? 'New users only'
            : scope.id === 'uncustomized_users'
              ? 'Uncustomized users'
              : 'All users (overwrite)';
        return (
          <label
            key={scope.id}
            className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs cursor-pointer transition-colors ${
              selected
                ? scope.requiresConfirmation
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-emerald-500 bg-emerald-500/10'
                : 'border-slate-200 dark:border-kali-border hover:bg-slate-50 dark:hover:bg-kali-elevated/50'
            } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
          >
            <input
              type="radio"
              name={name}
              value={scope.id}
              checked={selected}
              disabled={disabled}
              onChange={() => onChange(scope.id)}
              className="mt-0.5 accent-emerald-500"
            />
            <div className="min-w-0">
              <span className="font-semibold text-slate-900 dark:text-slate-100 block">{shortLabel}</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug block mt-0.5">
                {scope.id === 'new_users_only'
                  ? 'First-time visitors & future sign-ups.'
                  : scope.id === 'uncustomized_users'
                    ? 'Preserves saved user choices.'
                    : 'Requires explicit confirmation.'}
              </span>
            </div>
          </label>
        );
      })}
    </div>
  </div>
);

export const ManageDefaultsAdminPanel: React.FC = () => {
  const { apiFetch, refreshProfile } = useAuth();
  const [data, setData] = useState<AdminPlatformDefaultsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Per-card drafts
  const [learningLevelDraft, setLearningLevelDraft] = useState<LearningExperience>(
    INITIAL_PLATFORM_DEFAULTS.defaultLearningLevel,
  );
  const [learningScope, setLearningScope] = useState<PlatformDefaultsApplyScope>('new_users_only');
  const [learningFeedback, setLearningFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [languageDraft, setLanguageDraft] = useState<PlatformLanguage>(
    INITIAL_PLATFORM_DEFAULTS.defaultLanguage,
  );
  const [languageScope, setLanguageScope] = useState<PlatformDefaultsApplyScope>('new_users_only');
  const [languageFeedback, setLanguageFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [landingDraft, setLandingDraft] = useState<LandingPageSection>(
    INITIAL_PLATFORM_DEFAULTS.defaultLandingPage,
  );
  const [landingScope, setLandingScope] = useState<PlatformDefaultsApplyScope>('new_users_only');
  const [landingFeedback, setLandingFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [layoutDraft, setLayoutDraft] = useState<LayoutPreference>(
    INITIAL_PLATFORM_DEFAULTS.defaultLayoutPreference,
  );
  const [progressionDraft, setProgressionDraft] = useState<ProgressionMode>(
    INITIAL_PLATFORM_DEFAULTS.defaultProgressionMode,
  );
  const [visibilityDraft, setVisibilityDraft] = useState<ProfileVisibility>(
    INITIAL_PLATFORM_DEFAULTS.defaultProfileVisibility,
  );
  const [autoOnboardingDraft, setAutoOnboardingDraft] = useState<boolean>(
    INITIAL_PLATFORM_DEFAULTS.autoShowOnboarding,
  );
  const [notifDraft, setNotifDraft] = useState<UserNotificationPrefs>(
    INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs,
  );
  const [otherScope, setOtherScope] = useState<PlatformDefaultsApplyScope>('new_users_only');
  const [otherFeedback, setOtherFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [busyCard, setBusyCard] = useState<string | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<null | {
    title: string;
    description: string;
    confirmLabel: string;
    run: () => Promise<void>;
  }>(null);

  const syncDraftsFromDefaults = (d: PlatformDefaults) => {
    setLearningLevelDraft(d.defaultLearningLevel);
    setLanguageDraft(d.defaultLanguage);
    setLandingDraft(d.defaultLandingPage);
    setLayoutDraft(d.defaultLayoutPreference);
    setProgressionDraft(d.defaultProgressionMode);
    setVisibilityDraft(d.defaultProfileVisibility);
    setAutoOnboardingDraft(d.autoShowOnboarding);
    setNotifDraft({ ...d.defaultNotificationPrefs });
  };

  const loadDefaults = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<AdminPlatformDefaultsPayload>('/api/admin/platform-defaults');
      setData(res);
      syncDraftsFromDefaults(res.defaults);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load platform defaults.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDefaults();
  }, []);

  const canEdit = data ? data.canEdit : false;
  const savedDefaults = data?.defaults ?? INITIAL_PLATFORM_DEFAULTS;

  const applyPartialDefaultsUpdate = async (opts: {
    cardKey: string;
    patch: Partial<PlatformDefaults>;
    applyScope: PlatformDefaultsApplyScope;
    confirmGlobalOverwrite: boolean;
    successText: (res: AdminPlatformDefaultsSaveResponse) => string;
    setFeedback: (msg: { type: 'ok' | 'err'; text: string } | null) => void;
  }) => {
    setBusyCard(opts.cardKey);
    opts.setFeedback(null);
    try {
      const res = await apiFetch<AdminPlatformDefaultsSaveResponse>('/api/admin/platform-defaults', {
        method: 'POST',
        body: JSON.stringify({
          defaults: opts.patch,
          applyScope: opts.applyScope,
          confirmGlobalOverwrite: opts.confirmGlobalOverwrite,
        }),
      });
      setData((prev) => ({
        defaults: res.defaults,
        initialDefaults: prev?.initialDefaults ?? INITIAL_PLATFORM_DEFAULTS,
        updatedAt: new Date().toISOString(),
        updatedByEmail: prev?.updatedByEmail ?? null,
        canEdit,
        auditLogs: res.auditLogs || prev?.auditLogs || [],
      }));
      syncDraftsFromDefaults(res.defaults);
      await refreshProfile();
      opts.setFeedback({ type: 'ok', text: opts.successText(res) });
    } catch (err) {
      opts.setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save default setting.',
      });
    } finally {
      setBusyCard(null);
    }
  };

  const executeResetAllDefaults = async (confirmGlobalOverwrite: boolean) => {
    setBusyCard('reset_all');
    setOtherFeedback(null);
    try {
      const res = await apiFetch<AdminPlatformDefaultsSaveResponse>('/api/admin/platform-defaults/reset', {
        method: 'POST',
        body: JSON.stringify({
          applyScope: otherScope,
          confirmGlobalOverwrite,
        }),
      });
      setData((prev) => ({
        defaults: res.defaults,
        initialDefaults: prev?.initialDefaults ?? INITIAL_PLATFORM_DEFAULTS,
        updatedAt: new Date().toISOString(),
        updatedByEmail: prev?.updatedByEmail ?? null,
        canEdit,
        auditLogs: res.auditLogs || prev?.auditLogs || [],
      }));
      syncDraftsFromDefaults(res.defaults);
      await refreshProfile();
      setOtherFeedback({
        type: 'ok',
        text: `All platform defaults restored to initial baseline (${res.affectedUsersCount} user record${res.affectedUsersCount === 1 ? '' : 's'} updated).`,
      });
    } catch (err) {
      setOtherFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to reset all platform defaults.',
      });
    } finally {
      setBusyCard(null);
    }
  };

  const formatScopeSummary = (scope: PlatformDefaultsApplyScope, count: number) =>
    scope === 'all_users'
      ? `applied to all users (${count} updated)`
      : scope === 'uncustomized_users'
        ? `applied to uncustomized users (${count} updated)`
        : 'applied to new users & first-time visitors only';

  const saveCardWithOptionalConfirmation = (opts: {
    cardKey: string;
    patch: Partial<PlatformDefaults>;
    applyScope: PlatformDefaultsApplyScope;
    confirmTitle: string;
    confirmDescription: string;
    successText: (res: AdminPlatformDefaultsSaveResponse) => string;
    setFeedback: (msg: { type: 'ok' | 'err'; text: string } | null) => void;
  }) => {
    if (!canEdit || busyCard) return;
    if (opts.applyScope === 'all_users') {
      setConfirmRequest({
        title: opts.confirmTitle,
        description: opts.confirmDescription,
        confirmLabel: 'Apply to All Users',
        run: async () => {
          await applyPartialDefaultsUpdate({
            ...opts,
            confirmGlobalOverwrite: true,
          });
        },
      });
      return;
    }
    void applyPartialDefaultsUpdate({
      ...opts,
      confirmGlobalOverwrite: false,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Manage Platform Defaults
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Configure initial platform-wide defaults across appearance, learning level, language, landing page, and workspace preferences. Personal user overrides remain protected unless you explicitly choose and confirm “All users”.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data?.updatedAt && (
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Updated {new Date(data.updatedAt).toLocaleString()}
              {data.updatedByEmail ? ` · ${data.updatedByEmail}` : ''}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadDefaults()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-400">
          {loadError}
        </div>
      )}

      {!loading && data && !data.canEdit && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            Read-only access: Only authorized administrators with <code>admin:platform_settings</code> permissions can edit or propagate platform defaults.
          </p>
        </div>
      )}

      {/* A. Appearance & Theme */}
      <AppearanceThemeDefaultsCard
        title="A. Appearance & Theme"
        subtitle="Set the default Light/Dark visual theme applied to new users and visitors while preserving manual personal toggles unless explicitly overwritten."
        data={data}
        onUpdated={(nextPayload) => setData(nextPayload)}
      />

      {/* B. Learning Preferences */}
      <section
        aria-label="B. Learning Preferences"
        className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                B. Learning Preferences
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose the default guidance density (Beginner, Intermediate, or Expert) for first-time learners.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1 font-mono">
              Current Default: <strong className="capitalize">{savedDefaults.defaultLearningLevel}</strong>
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-300">
              Initial Default: Beginner
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              {
                id: 'beginner',
                title: 'Beginner (Initial Default)',
                desc: 'Step-by-step guidance, glossary tips, and supportive lab walkthroughs.',
              },
              {
                id: 'intermediate',
                title: 'Intermediate',
                desc: 'Balanced command cheat-sheets, concise hints, and structured challenges.',
              },
              {
                id: 'expert',
                title: 'Expert',
                desc: 'Compact workspace with dense controls and minimal hints.',
              },
            ] as const
          ).map((opt) => {
            const active = learningLevelDraft === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!canEdit || Boolean(busyCard)}
                aria-pressed={active}
                onClick={() => setLearningLevelDraft(opt.id)}
                className={`rounded-xl border p-3.5 text-left transition-colors disabled:opacity-60 ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-200 dark:border-kali-border hover:border-slate-300 dark:hover:border-kali-border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {opt.title}
                  </span>
                  {active && <Check className="h-4 w-4 text-emerald-500 shrink-0" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <ScopeSelector
          name="manage-defaults-learning-scope"
          value={learningScope}
          disabled={!canEdit || Boolean(busyCard)}
          onChange={setLearningScope}
        />

        {learningFeedback && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              learningFeedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
            }`}
          >
            {learningFeedback.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-kali-border pt-4">
          <button
            type="button"
            disabled={!canEdit || Boolean(busyCard)}
            onClick={() =>
              saveCardWithOptionalConfirmation({
                cardKey: 'learning',
                patch: { defaultLearningLevel: INITIAL_PLATFORM_DEFAULTS.defaultLearningLevel },
                applyScope: learningScope,
                confirmTitle: 'Reset Learning Level for All Users?',
                confirmDescription:
                  'Reset learning experience level to Beginner for ALL users, overwriting personal selections?',
                successText: (res) =>
                  `Default learning level reset to Beginner (${formatScopeSummary(learningScope, res.affectedUsersCount)}).`,
                setFeedback: setLearningFeedback,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Default (Beginner)
          </button>
          <button
            type="button"
            disabled={!canEdit || Boolean(busyCard)}
            onClick={() =>
              saveCardWithOptionalConfirmation({
                cardKey: 'learning',
                patch: { defaultLearningLevel: learningLevelDraft },
                applyScope: learningScope,
                confirmTitle: 'Overwrite Learning Level for All Users?',
                confirmDescription: `Apply "${learningLevelDraft}" learning experience level to ALL user accounts, overwriting existing personal preferences?`,
                successText: (res) =>
                  `Default learning level saved as ${res.defaults.defaultLearningLevel} (${formatScopeSummary(learningScope, res.affectedUsersCount)}).`,
                setFeedback: setLearningFeedback,
              })
            }
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busyCard === 'learning' ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </section>

      {/* C. Language Preferences */}
      <section
        aria-label="C. Language Preferences"
        className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                C. Language Preferences
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Select the initial platform language from supported locales without altering users who selected their own language.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1 font-mono">
              Current Default:{' '}
              <strong>
                {PLATFORM_LANGUAGE_OPTIONS.find((l) => l.id === savedDefaults.defaultLanguage)?.label ||
                  savedDefaults.defaultLanguage}
              </strong>
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-300">
              Initial Default: English
            </span>
          </div>
        </div>

        <div className="max-w-sm">
          <label
            htmlFor="admin-default-language"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Default Platform Language
          </label>
          <select
            id="admin-default-language"
            value={languageDraft}
            disabled={!canEdit || Boolean(busyCard)}
            onChange={(e) => setLanguageDraft(e.target.value as PlatformLanguage)}
            className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
          >
            {PLATFORM_LANGUAGE_OPTIONS.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.nativeLabel}
              </option>
            ))}
          </select>
        </div>

        <ScopeSelector
          name="manage-defaults-language-scope"
          value={languageScope}
          disabled={!canEdit || Boolean(busyCard)}
          onChange={setLanguageScope}
        />

        {languageFeedback && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              languageFeedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
            }`}
          >
            {languageFeedback.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-kali-border pt-4">
          <button
            type="button"
            disabled={!canEdit || Boolean(busyCard)}
            onClick={() =>
              saveCardWithOptionalConfirmation({
                cardKey: 'language',
                patch: { defaultLanguage: INITIAL_PLATFORM_DEFAULTS.defaultLanguage },
                applyScope: languageScope,
                confirmTitle: 'Reset Language for All Users?',
                confirmDescription:
                  'Reset platform language back to English (en) for ALL user accounts, overwriting personal selections?',
                successText: (res) =>
                  `Default language reset to English (${formatScopeSummary(languageScope, res.affectedUsersCount)}).`,
                setFeedback: setLanguageFeedback,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Default (English)
          </button>
          <button
            type="button"
            disabled={!canEdit || Boolean(busyCard)}
            onClick={() =>
              saveCardWithOptionalConfirmation({
                cardKey: 'language',
                patch: { defaultLanguage: languageDraft },
                applyScope: languageScope,
                confirmTitle: 'Overwrite Language for All Users?',
                confirmDescription: `Apply "${languageDraft.toUpperCase()}" language to ALL user accounts, overwriting existing personal preferences?`,
                successText: (res) =>
                  `Default language saved as ${res.defaults.defaultLanguage.toUpperCase()} (${formatScopeSummary(languageScope, res.affectedUsersCount)}).`,
                setFeedback: setLanguageFeedback,
              })
            }
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busyCard === 'language' ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </section>

      {/* D. Landing Page */}
      <section
        aria-label="D. Landing Page"
        className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                D. Landing Page
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configure which platform section users land on after login when they have not chosen a personal landing page.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1 font-mono">
              Current Default:{' '}
              <strong>
                {LANDING_PAGE_OPTIONS.find((o) => o.id === savedDefaults.defaultLandingPage)?.label ||
                  savedDefaults.defaultLandingPage}
              </strong>
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-300">
              Initial Default: Home Dashboard
            </span>
          </div>
        </div>

        <div className="max-w-md space-y-1.5">
          <label
            htmlFor="admin-default-landing-page"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Default Landing Page After Login
          </label>
          <select
            id="admin-default-landing-page"
            value={landingDraft}
            disabled={!canEdit || Boolean(busyCard)}
            onChange={(e) => setLandingDraft(e.target.value as LandingPageSection)}
            className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
          >
            {LANDING_PAGE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {LANDING_PAGE_OPTIONS.find((o) => o.id === landingDraft)?.description}
          </p>
        </div>

        <ScopeSelector
          name="manage-defaults-landing-scope"
          value={landingScope}
          disabled={!canEdit || Boolean(busyCard)}
          onChange={setLandingScope}
        />

        {landingFeedback && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              landingFeedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
            }`}
          >
            {landingFeedback.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-kali-border pt-4">
          <button
            type="button"
            disabled={!canEdit || Boolean(busyCard)}
            onClick={() =>
              saveCardWithOptionalConfirmation({
                cardKey: 'landing',
                patch: { defaultLandingPage: INITIAL_PLATFORM_DEFAULTS.defaultLandingPage },
                applyScope: landingScope,
                confirmTitle: 'Reset Landing Page for All Users?',
                confirmDescription:
                  'Reset landing page after login to Home Dashboard for ALL users, overwriting personal choices?',
                successText: (res) =>
                  `Default landing page reset to Home Dashboard (${formatScopeSummary(landingScope, res.affectedUsersCount)}).`,
                setFeedback: setLandingFeedback,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Default (Home)
          </button>
          <button
            type="button"
            disabled={!canEdit || Boolean(busyCard)}
            onClick={() =>
              saveCardWithOptionalConfirmation({
                cardKey: 'landing',
                patch: { defaultLandingPage: landingDraft },
                applyScope: landingScope,
                confirmTitle: 'Overwrite Landing Page for All Users?',
                confirmDescription: `Set "${LANDING_PAGE_OPTIONS.find((o) => o.id === landingDraft)?.label || landingDraft}" as the landing page for ALL users, overwriting personal preferences?`,
                successText: (res) =>
                  `Default landing page saved as ${LANDING_PAGE_OPTIONS.find((o) => o.id === res.defaults.defaultLandingPage)?.label || res.defaults.defaultLandingPage} (${formatScopeSummary(landingScope, res.affectedUsersCount)}).`,
                setFeedback: setLandingFeedback,
              })
            }
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busyCard === 'landing' ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </section>

      {/* E. Other Platform Defaults */}
      <section
        aria-label="E. Other Platform Defaults"
        className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                E. Other Platform Defaults
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage default layout adaptation, progression mode, profile visibility, onboarding modal behavior, and initial notification flags.
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-mono text-emerald-700 dark:text-emerald-300">
            Initial: Auto Layout · Auto Progression · Public · Onboarding On
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label
              htmlFor="admin-default-layout"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Default Display &amp; Layout Mode
            </label>
            <select
              id="admin-default-layout"
              value={layoutDraft}
              disabled={!canEdit || Boolean(busyCard)}
              onChange={(e) => setLayoutDraft(e.target.value as LayoutPreference)}
              className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs"
            >
              {LAYOUT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="admin-default-progression"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Default Progression Mode
            </label>
            <select
              id="admin-default-progression"
              value={progressionDraft}
              disabled={!canEdit || Boolean(busyCard)}
              onChange={(e) => setProgressionDraft(e.target.value as ProgressionMode)}
              className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs"
            >
              <option value="automatic">Automatic Progression</option>
              <option value="manual">Manual Selection</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="admin-default-visibility"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Default Profile Visibility
            </label>
            <select
              id="admin-default-visibility"
              value={visibilityDraft}
              disabled={!canEdit || Boolean(busyCard)}
              onChange={(e) => setVisibilityDraft(e.target.value as ProfileVisibility)}
              className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs"
            >
              <option value="public">Public (Leaderboard &amp; Teams)</option>
              <option value="private">Private</option>
            </select>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Default Onboarding &amp; Notification Flags
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <label className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2.5">
              <span>Auto-show Quick Start Onboarding</span>
              <input
                type="checkbox"
                checked={autoOnboardingDraft}
                disabled={!canEdit || Boolean(busyCard)}
                onChange={(e) => setAutoOnboardingDraft(e.target.checked)}
                className="accent-emerald-500"
              />
            </label>
            {(
              [
                { key: 'competitions', label: 'Competition Alerts Default' },
                { key: 'teamChat', label: 'Team Chat Alerts Default' },
                { key: 'securityAlerts', label: 'Security Alerts Default' },
                { key: 'achievements', label: 'Achievements Alerts Default' },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2.5"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={notifDraft[item.key]}
                  disabled={!canEdit || Boolean(busyCard)}
                  onChange={(e) =>
                    setNotifDraft((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="accent-emerald-500"
                />
              </label>
            ))}
          </div>
        </div>

        <ScopeSelector
          name="manage-defaults-other-scope"
          value={otherScope}
          disabled={!canEdit || Boolean(busyCard)}
          onChange={setOtherScope}
        />

        {otherFeedback && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
              otherFeedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
            }`}
          >
            {otherFeedback.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-kali-border pt-4">
          <button
            type="button"
            disabled={!canEdit || Boolean(busyCard)}
            onClick={() => {
              if (!canEdit || busyCard) return;
              if (otherScope === 'all_users') {
                setConfirmRequest({
                  title: 'Reset All Platform Defaults for All Users?',
                  description:
                    'Restore ALL platform defaults (Light, Beginner, English, Home Dashboard, Auto Layout, Auto Progression, Public, Onboarding On) and overwrite every user account?',
                  confirmLabel: 'Reset All Users',
                  run: async () => {
                    await executeResetAllDefaults(true);
                  },
                });
              } else {
                void executeResetAllDefaults(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All Platform Defaults
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canEdit || Boolean(busyCard)}
              onClick={() =>
                saveCardWithOptionalConfirmation({
                  cardKey: 'other',
                  patch: {
                    defaultLayoutPreference: INITIAL_PLATFORM_DEFAULTS.defaultLayoutPreference,
                    defaultProgressionMode: INITIAL_PLATFORM_DEFAULTS.defaultProgressionMode,
                    defaultProfileVisibility: INITIAL_PLATFORM_DEFAULTS.defaultProfileVisibility,
                    autoShowOnboarding: INITIAL_PLATFORM_DEFAULTS.autoShowOnboarding,
                    defaultNotificationPrefs: {
                      ...INITIAL_PLATFORM_DEFAULTS.defaultNotificationPrefs,
                    },
                  },
                  applyScope: otherScope,
                  confirmTitle: 'Reset Other Defaults for All Users?',
                  confirmDescription:
                    'Reset layout, progression, visibility, onboarding, and notification defaults for ALL users?',
                  successText: (res) =>
                    `Other platform defaults reset to initial values (${formatScopeSummary(otherScope, res.affectedUsersCount)}).`,
                  setFeedback: setOtherFeedback,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Card to Default
            </button>
            <button
              type="button"
              disabled={!canEdit || Boolean(busyCard)}
              onClick={() =>
                saveCardWithOptionalConfirmation({
                  cardKey: 'other',
                  patch: {
                    defaultLayoutPreference: layoutDraft,
                    defaultProgressionMode: progressionDraft,
                    defaultProfileVisibility: visibilityDraft,
                    autoShowOnboarding: autoOnboardingDraft,
                    defaultNotificationPrefs: notifDraft,
                  },
                  applyScope: otherScope,
                  confirmTitle: 'Overwrite Other Defaults for All Users?',
                  confirmDescription:
                    'Apply updated layout, progression mode, visibility, and notification defaults to ALL users, overwriting personal selections?',
                  successText: (res) =>
                    `Other platform defaults saved (${formatScopeSummary(otherScope, res.affectedUsersCount)}).`,
                  setFeedback: setOtherFeedback,
                })
              }
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {busyCard === 'other' ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </section>

      {/* Recent Audit Trail for Platform Defaults */}
      {data && data.auditLogs.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Platform Defaults Changes (Audit Log)
          </h3>
          <div className="divide-y divide-slate-200 dark:divide-kali-border text-xs max-h-60 overflow-y-auto">
            {data.auditLogs.slice(0, 12).map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                    {log.action}
                  </span>
                  <span className="ml-2 text-slate-500 dark:text-slate-400">
                    {log.actorEmail || 'system'} · {log.resourceId}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirmRequest)}
        title={confirmRequest?.title || ''}
        description={confirmRequest?.description || ''}
        confirmLabel={confirmRequest?.confirmLabel || 'Confirm'}
        destructive
        onConfirm={async () => {
          if (!confirmRequest) return;
          const run = confirmRequest.run;
          setConfirmRequest(null);
          await run();
        }}
        onCancel={() => setConfirmRequest(null)}
      />
    </div>
  );
};
