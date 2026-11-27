import React from 'react';
import {
  Check,
  LayoutGrid,
  Lock,
  MousePointerClick,
  Palette,
  RotateCcw,
  Save,
  Sliders,
  X,
} from 'lucide-react';
import {
  DASHBOARD_LAYOUT_MODES,
  DASHBOARD_THEMES,
  DASHBOARD_WIDGET_CATALOG,
  type DashboardLayoutMode,
  type DashboardStudioConfig,
  type DashboardThemeId,
  type DashboardThemeSpec,
  type DashboardWidgetId,
  type DashboardWidgetPlacement,
} from '../../lib/domain/dashboard-hud';

interface DashboardEditDrawerProps {
  open: boolean;
  theme: DashboardThemeSpec;
  studioConfig: DashboardStudioConfig;
  draftThemeId: DashboardThemeId;
  draftLayoutMode: DashboardLayoutMode;
  draftWidgets: DashboardWidgetPlacement[];
  draftCursorEnabled: boolean;
  saving: boolean;
  statusMessage: string | null;
  onChangeTheme: (id: DashboardThemeId) => void;
  onChangeLayout: (mode: DashboardLayoutMode) => void;
  onToggleWidget: (id: DashboardWidgetId) => void;
  onToggleCursor: () => void;
  onSaveDraft: () => void;
  onSave: () => void;
  onReset: () => void;
  onClose: () => void;
}

export const DashboardEditDrawer: React.FC<DashboardEditDrawerProps> = ({
  open,
  theme,
  studioConfig,
  draftThemeId,
  draftLayoutMode,
  draftWidgets,
  draftCursorEnabled,
  saving,
  statusMessage,
  onChangeTheme,
  onChangeLayout,
  onToggleWidget,
  onToggleCursor,
  onSaveDraft,
  onSave,
  onReset,
  onClose,
}) => {
  if (!open) return null;

  const availableThemes = DASHBOARD_THEMES.filter((t) =>
    studioConfig.enabledThemeIds.includes(t.id),
  );
  const availableLayouts = DASHBOARD_LAYOUT_MODES.filter((l) =>
    studioConfig.enabledLayoutModes.includes(l.id),
  );

  const placementMap = new Map(draftWidgets.map((w) => [w.id, w]));

  return (
    <div
      data-testid="hud-edit-drawer"
      className="rounded-2xl border-2 bg-white p-4 sm:p-5 space-y-4 shadow-md"
      style={{
        borderColor: theme.highlightAccent,
        color: theme.textPrimary,
      }}
    >
      {/* Top Action Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"
        style={{ borderColor: theme.panelBorder }}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-900">
              Super Admin Global Dashboard Editor
            </h2>
            <p className="text-xs text-slate-600">
              Drag &amp; drop, resize, or toggle global widgets below. Save a draft for preview or publish globally to update the dashboard for all Kali3977 users.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleCursor}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              draftCursorEnabled
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-600'
            }`}
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            Default Cursor: {draftCursorEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={saving}
            data-testid="hud-reset-default-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Factory Default
          </button>
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={saving}
            data-testid="hud-save-draft-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            data-testid="hud-save-layout-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Publishing...' : 'Publish Globally'}
          </button>
          <button
            type="button"
            onClick={onClose}
            data-testid="hud-done-editing-btn"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" /> Close
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900"
        >
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 5 Dashboard Themes */}
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <Palette className="h-3.5 w-3.5" /> Dashboard Themes ({availableThemes.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {availableThemes.map((t) => {
              const selected = draftThemeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`hud-theme-option-${t.id}`}
                  onClick={() => onChangeTheme(t.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all ${
                    selected
                      ? 'border-orange-500 bg-orange-50/40 ring-1 ring-orange-400/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 truncate">{t.name}</span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-orange-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 truncate">{t.tagline}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="h-3.5 w-3.5 rounded-full border border-slate-300" style={{ backgroundColor: t.canvasBg }} />
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.primaryAccent }} />
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.highlightAccent }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 5 Layout Presets */}
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <LayoutGrid className="h-3.5 w-3.5" /> Layout Presets ({availableLayouts.length})
          </div>
          <div className="space-y-1.5">
            {availableLayouts.map((l) => {
              const selected = draftLayoutMode === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  data-testid={`hud-layout-option-${l.id}`}
                  onClick={() => onChangeLayout(l.id)}
                  className={`w-full text-left rounded-xl border p-2.5 transition-all ${
                    selected
                      ? 'border-orange-500 bg-orange-50/50 ring-1 ring-orange-400/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{l.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 text-orange-600" />}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{l.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Widget Library */}
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
            Widget Library
          </div>
          <div className="max-h-72 overflow-y-auto pr-1 space-y-1.5">
            {DASHBOARD_WIDGET_CATALOG.map((item) => {
              const adminAllowed = item.essential || studioConfig.enabledWidgetIds.includes(item.id);
              const placement = placementMap.get(item.id);
              const isVisible = Boolean(placement?.visible);
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2"
                  style={{ opacity: adminAllowed ? 1 : 0.45 }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {item.label}
                      </span>
                      {item.essential && <Lock className="h-3 w-3 shrink-0 text-slate-400" />}
                    </div>
                    <p className="text-[10px] text-slate-500 truncate">
                      {adminAllowed ? item.description : 'Disabled by platform administrator'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={item.essential || !adminAllowed}
                    data-testid={`hud-widget-toggle-${item.id}`}
                    onClick={() => onToggleWidget(item.id)}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase shrink-0 disabled:opacity-60 ${
                      isVisible
                        ? 'bg-emerald-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-600'
                    }`}
                  >
                    {item.essential ? 'Locked' : isVisible ? 'Shown' : 'Hidden'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
