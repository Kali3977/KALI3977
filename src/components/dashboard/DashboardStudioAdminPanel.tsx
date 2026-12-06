import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Eye,
  LayoutGrid,
  Lock,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  DASHBOARD_LAYOUT_MODES,
  DASHBOARD_THEMES,
  DASHBOARD_WIDGET_CATALOG,
  getDefaultDashboardStudioConfig,
  getDashboardThemeSpec,
  type DashboardLayoutMode,
  type DashboardStudioConfig,
  type DashboardThemeId,
  type DashboardWidgetId,
} from '../../lib/domain/dashboard-hud';

interface StudioApiPayload {
  active: {
    id: number | null;
    version: number;
    label: string;
    publishedAt: string | null;
    config: DashboardStudioConfig;
  };
  draft: {
    id: number;
    version: number;
    label: string;
    notes: string;
    updatedAt: string;
    config: DashboardStudioConfig;
  } | null;
  versions: Array<{
    id: number;
    version: number;
    label: string;
    status: string;
    notes: string;
    publishedAt: string | null;
    updatedAt?: string;
  }>;
  auditLogs: Array<{
    id: number;
    actorEmail: string | null;
    action: string;
    resourceId: string;
    previousState?: Record<string, unknown> | null;
    newState?: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export const DashboardStudioAdminPanel: React.FC = () => {
  const [data, setData] = useState<StudioApiPayload | null>(null);
  const [draft, setDraft] = useState<DashboardStudioConfig>(getDefaultDashboardStudioConfig());
  const [label, setLabel] = useState('Kali3977 Game HUD Default');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStudio = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/admin/dashboard-studio', { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setData(json);
      setDraft(json.active.config);
      setLabel(json.active.label || 'Kali3977 Game HUD Default');
      setNotes(json.active.config.studioNotes || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Dashboard Studio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  const toggleThemeEnabled = (id: DashboardThemeId) => {
    setDraft((prev) => {
      const exists = prev.enabledThemeIds.includes(id);
      if (exists && prev.enabledThemeIds.length <= 1) return prev;
      const nextEnabled = exists
        ? prev.enabledThemeIds.filter((t) => t !== id)
        : [...prev.enabledThemeIds, id];
      const nextDefault = nextEnabled.includes(prev.defaultThemeId)
        ? prev.defaultThemeId
        : nextEnabled[0];
      return {
        ...prev,
        enabledThemeIds: nextEnabled,
        defaultThemeId: nextDefault,
      };
    });
  };

  const toggleLayoutEnabled = (mode: DashboardLayoutMode) => {
    setDraft((prev) => {
      const exists = prev.enabledLayoutModes.includes(mode);
      if (exists && prev.enabledLayoutModes.length <= 1) return prev;
      const nextEnabled = exists
        ? prev.enabledLayoutModes.filter((m) => m !== mode)
        : [...prev.enabledLayoutModes, mode];
      const nextDefault = nextEnabled.includes(prev.defaultLayoutMode)
        ? prev.defaultLayoutMode
        : nextEnabled[0];
      return {
        ...prev,
        enabledLayoutModes: nextEnabled,
        defaultLayoutMode: nextDefault,
      };
    });
  };

  const toggleWidgetEnabled = (id: DashboardWidgetId) => {
    const spec = DASHBOARD_WIDGET_CATALOG.find((w) => w.id === id);
    if (!spec || spec.essential) return;
    setDraft((prev) => {
      const enabled = prev.enabledWidgetIds.includes(id);
      const nextEnabled = enabled
        ? prev.enabledWidgetIds.filter((w) => w !== id)
        : [...prev.enabledWidgetIds, id];
      const nextDefaultWidgets = prev.defaultWidgets.map((w) =>
        w.id === id ? { ...w, visible: !enabled } : w,
      );
      return {
        ...prev,
        enabledWidgetIds: nextEnabled,
        defaultWidgets: nextDefaultWidgets,
      };
    });
  };

  const handleSaveDraft = async () => {
    try {
      setSaving(true);
      setError(null);
      setNotice(null);
      const res = await fetch('/api/admin/dashboard-studio/draft', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label,
          notes,
          config: { ...draft, allowPlayerCustomization: false, studioNotes: notes },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setNotice(`Saved Dashboard Studio draft v${json.draft.version}. Preview above or publish globally when ready.`);
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    try {
      setSaving(true);
      setError(null);
      setNotice(null);
      const res = await fetch('/api/admin/dashboard-studio/default', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label,
          notes,
          config: { ...draft, allowPlayerCustomization: false, studioNotes: notes },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setNotice(`Published Global Dashboard v${json.active.version} for all Kali3977 users.`);
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish HUD defaults.');
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (version: number) => {
    try {
      setSaving(true);
      setError(null);
      setNotice(null);
      const res = await fetch(`/api/admin/dashboard-studio/rollback/${version}`, {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setNotice(`Rolled back global dashboard to v${version} (published as v${json.active.version}).`);
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to roll back to v${version}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    try {
      setSaving(true);
      setError(null);
      setNotice(null);
      const res = await fetch('/api/admin/dashboard-studio/reset', {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
      setNotice(`Restored factory Kali3977 White Cybersecurity Universe defaults (v${json.active.version}).`);
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset HUD defaults.');
    } finally {
      setSaving(false);
    }
  };

  const previewTheme = getDashboardThemeSpec(draft.defaultThemeId);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-sm text-slate-500 flex items-center gap-2">
        <RefreshCw className="h-4 w-4 animate-spin" /> Loading Dashboard HUD Studio...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-kali-accent">
              <Sliders className="h-4 w-4" /> Super Admin Control · Dashboard HUD Studio
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-kali-text">
              Configure Default White Game Lobby, Themes & Widget Policies
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-kali-muted max-w-2xl">
              Control the default predominantly-white gaming dashboard, allowed light studio themes,
              layout presets, Cyber Cursor default, and optional widgets. Essential identity, 3D Progress
              Analytics stage, and security alert modules remain protected.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border px-3 py-2 text-xs font-semibold text-slate-700 dark:text-kali-text hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Factory Default
            </button>
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> Save Draft
            </button>
            <button
              type="button"
              onClick={handlePublish}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? 'Publishing...' : 'Publish Globally'}
            </button>
          </div>
        </div>

        {data?.draft && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              Unpublished draft available: <strong>v{data.draft.version} · {data.draft.label}</strong> (saved{' '}
              {new Date(data.draft.updatedAt).toLocaleString()}).
            </span>
            <button
              type="button"
              onClick={() => {
                if (!data.draft) return;
                setDraft(data.draft.config);
                setLabel(data.draft.label);
                setNotes(data.draft.notes || '');
                setNotice(`Loaded saved draft v${data.draft.version} into the studio editor.`);
              }}
              className="rounded-md bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
            >
              Load Saved Draft
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" /> {notice}
          </div>
        )}
      </div>

      {/* Live Default HUD Theme & Layout Preview */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: previewTheme.canvasBg,
          borderColor: previewTheme.panelBorder,
          color: previewTheme.textPrimary,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
            <Eye className="h-4 w-4" style={{ color: previewTheme.primaryAccent }} />
            Default HUD Preview · {previewTheme.name} ·{' '}
            {DASHBOARD_LAYOUT_MODES.find((l) => l.id === draft.defaultLayoutMode)?.label}
          </div>
          <span className="text-[11px] font-mono" style={{ color: previewTheme.textMuted }}>
            {draft.enabledWidgetIds.length}/{DASHBOARD_WIDGET_CATALOG.length} widgets enabled ·{' '}
            {draft.enabledThemeIds.length}/5 themes available
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div
            className="md:col-span-3 rounded-lg border p-3 text-xs space-y-1.5"
            style={{ backgroundColor: previewTheme.panelBg, borderColor: previewTheme.panelBorder }}
          >
            <div className="font-bold uppercase text-[10px]" style={{ color: previewTheme.primaryAccent }}>
              Left Player Wing
            </div>
            {draft.defaultWidgets
              .filter((w) => w.zone === 'left' && draft.enabledWidgetIds.includes(w.id))
              .map((w) => (
                <div
                  key={w.id}
                  className="rounded border px-2 py-1 text-[11px] truncate font-medium"
                  style={{
                    backgroundColor: previewTheme.surfaceTint,
                    borderColor: previewTheme.panelBorder,
                    color: previewTheme.textPrimary,
                  }}
                >
                  {DASHBOARD_WIDGET_CATALOG.find((c) => c.id === w.id)?.label}
                </div>
              ))}
          </div>
          <div
            className="md:col-span-6 rounded-lg border p-4 flex flex-col items-center justify-center text-center min-h-[120px]"
            style={{
              background: `linear-gradient(180deg, ${previewTheme.sceneBgTop} 0%, ${previewTheme.sceneBgBottom} 100%)`,
              borderColor: previewTheme.panelBorder,
            }}
          >
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: previewTheme.primaryAccent }}>
              Central 3D Progress &amp; Analytics Stage
            </div>
            <p className="text-[11px] mt-1 max-w-xs" style={{ color: previewTheme.textMuted }}>
              Interactive 3D cybersecurity visualizations for verified XP, skills, labs, and CTF stats
              synced to {previewTheme.name}.
            </p>
          </div>
          <div
            className="md:col-span-3 rounded-lg border p-3 text-xs space-y-1.5"
            style={{ backgroundColor: previewTheme.panelBg, borderColor: previewTheme.panelBorder }}
          >
            <div className="font-bold uppercase text-[10px]" style={{ color: previewTheme.highlightAccent }}>
              Right Arena Wing
            </div>
            {draft.defaultWidgets
              .filter((w) => w.zone === 'right' && draft.enabledWidgetIds.includes(w.id))
              .map((w) => (
                <div
                  key={w.id}
                  className="rounded border px-2 py-1 text-[11px] truncate font-medium"
                  style={{
                    backgroundColor: previewTheme.surfaceTint,
                    borderColor: previewTheme.panelBorder,
                    color: previewTheme.textPrimary,
                  }}
                >
                  {DASHBOARD_WIDGET_CATALOG.find((c) => c.id === w.id)?.label}
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Configuration Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Theme & Layout Governance */}
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-kali-text flex items-center gap-2">
            <Palette className="h-4 w-4 text-emerald-500" /> Themes & Layout Policy
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs space-y-1">
              <span className="font-semibold text-slate-700 dark:text-kali-muted">Release Label</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs text-slate-900 dark:text-kali-text"
              />
            </label>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
              <div>
                <div className="font-semibold text-emerald-950 flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5 text-emerald-700" /> Super Admin Governance Locked
                </div>
                <div className="text-[11px] text-emerald-800">
                  Global dashboard layout &amp; widgets are strictly Super Admin-only (403 enforced on backend).
                </div>
              </div>
              <span className="rounded bg-emerald-700 px-2 py-0.5 font-mono text-[10px] font-bold text-white uppercase shrink-0">
                Owner Only
              </span>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2 text-xs">
            <div>
              <div className="font-semibold text-slate-900 dark:text-kali-text">
                Default Cyber Cursor (Desktop Only)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-kali-muted">
                Enable original Kali3977 geometric cursor by default (auto-disabled on touch & reduced motion)
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.defaultCursorEnabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, defaultCursorEnabled: e.target.checked }))
              }
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-kali-muted">
              Available Themes (click badge to set default)
            </div>
            <div className="space-y-2">
              {DASHBOARD_THEMES.map((t) => {
                const enabled = draft.enabledThemeIds.includes(t.id);
                const isDef = draft.defaultThemeId === t.id;
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2"
                  >
                    <label className="flex items-center gap-2.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => toggleThemeEnabled(t.id)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span className="h-3.5 w-3.5 rounded-sm" style={{ backgroundColor: t.primaryAccent }} />
                      <span className="h-3.5 w-3.5 rounded-sm" style={{ backgroundColor: t.highlightAccent }} />
                      <span className="font-semibold text-slate-900 dark:text-kali-text">{t.name}</span>
                    </label>
                    <button
                      type="button"
                      disabled={!enabled}
                      onClick={() => setDraft((prev) => ({ ...prev, defaultThemeId: t.id }))}
                      className={`rounded px-2 py-1 text-[11px] font-semibold ${
                        isDef
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 dark:border-kali-border text-slate-600 dark:text-kali-muted hover:bg-slate-100 dark:hover:bg-white/5'
                      } disabled:opacity-40`}
                    >
                      {isDef ? (
                        <span className="inline-flex items-center gap-1">
                          <Check className="h-3 w-3" /> Default
                        </span>
                      ) : (
                        'Set Default'
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-kali-muted flex items-center gap-1.5">
              <LayoutGrid className="h-3.5 w-3.5" /> Available Layout Modes
            </div>
            <div className="space-y-2">
              {DASHBOARD_LAYOUT_MODES.map((m) => {
                const enabled = draft.enabledLayoutModes.includes(m.id);
                const isDef = draft.defaultLayoutMode === m.id;
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2"
                  >
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => toggleLayoutEnabled(m.id)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span className="font-semibold text-slate-900 dark:text-kali-text">{m.label}</span>
                    </label>
                    <button
                      type="button"
                      disabled={!enabled}
                      onClick={() => setDraft((prev) => ({ ...prev, defaultLayoutMode: m.id }))}
                      className={`rounded px-2 py-1 text-[11px] font-semibold ${
                        isDef
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 dark:border-kali-border text-slate-600 dark:text-kali-muted'
                      } disabled:opacity-40`}
                    >
                      {isDef ? 'Default' : 'Set Default'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Supported Widget Catalog Controls */}
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-900 dark:text-kali-text">
            Supported HUD Widgets
          </h3>
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {DASHBOARD_WIDGET_CATALOG.map((w) => {
              const enabled = w.essential || draft.enabledWidgetIds.includes(w.id);
              return (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-kali-text">
                      <span className="truncate">{w.label}</span>
                      {w.essential && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-slate-200 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold">
                          <Lock className="h-2.5 w-2.5" /> Essential
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-kali-muted truncate">{w.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={w.essential}
                    onClick={() => toggleWidgetEnabled(w.id)}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold shrink-0 ${
                      enabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-kali-muted'
                    } disabled:opacity-60`}
                  >
                    {w.essential ? 'Protected' : enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              );
            })}
          </div>

          <label className="block text-xs space-y-1">
            <span className="font-semibold text-slate-700 dark:text-kali-muted">Admin Change Notes</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document why default HUD settings were updated..."
              className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs text-slate-900 dark:text-kali-text"
            />
          </label>
        </div>
      </div>

      {/* Published Version History (with Rollback) & Audit Logs */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-kali-muted">
              Version History &amp; Rollback
            </h3>
            <div className="space-y-1.5 text-xs max-h-64 overflow-y-auto pr-1">
              {data.versions.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded border border-slate-200 dark:border-kali-border px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-kali-text truncate">
                      v{v.version} · {v.label}
                    </div>
                    {v.notes && (
                      <div className="text-[10px] text-slate-500 truncate">{v.notes}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-[10px] uppercase font-bold ${
                        v.status === 'published'
                          ? 'text-emerald-600'
                          : v.status === 'draft'
                            ? 'text-amber-600'
                            : 'text-slate-500'
                      }`}
                    >
                      {v.status}
                    </span>
                    {v.status !== 'published' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleRollback(v.version)}
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Rollback
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-kali-muted">
              Dashboard Studio Audit Trail
            </h3>
            <div className="space-y-1.5 text-xs max-h-64 overflow-y-auto pr-1">
              {data.auditLogs.length === 0 ? (
                <p className="text-slate-500 dark:text-kali-muted">No Studio publications recorded yet.</p>
              ) : (
                data.auditLogs.slice(0, 12).map((l) => (
                  <div
                    key={l.id}
                    className="rounded border border-slate-200 dark:border-kali-border px-2.5 py-1.5 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        <strong>{l.action}</strong> ({l.resourceId}) · {l.actorEmail || 'system'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                        {new Date(l.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {(l.previousState || l.newState) && (
                      <div className="text-[10px] font-mono text-slate-500 truncate">
                        prev: v{String((l.previousState as { version?: unknown } | null)?.version ?? '—')} → new: v
                        {String((l.newState as { version?: unknown } | null)?.version ?? '—')}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
