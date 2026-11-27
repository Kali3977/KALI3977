import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserCog,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFeatureControls } from '../context/FeatureControlContext';
import { useToast } from '../context/ToastContext';
import { ConfirmDialog } from './ConfirmDialog';
import {
  EVENT_OVERRIDABLE_FEATURE_KEYS,
  FEATURE_CONTROL_DEFINITIONS,
  LOCKED_SECURITY_CONTROLS,
  resolveSingleFeature,
  type EventFeatureOverrides,
  type EventOverrideMode,
  type FeatureControlCategory,
  type FeatureControlDefinition,
  type GlobalFeatureControls,
  type GlobalFeatureKey,
  type LockedSecurityControl,
} from '../lib/domain/feature-controls';

interface ScopedCompetitionItem {
  id: number;
  slug: string;
  eventCode: string | null;
  name: string;
  participationMode: string;
  lifecycleState: string;
  registrationStatus: string;
  startsAt: string;
  endsAt: string;
  isSoloOnly: boolean;
  overrides: EventFeatureOverrides;
  effectiveFeatures: GlobalFeatureControls;
}

interface FeatureAuditEntry {
  id: number;
  actorEmail: string | null;
  action: string;
  resourceId: string;
  previousStateJson: Record<string, unknown> | null;
  newStateJson: Record<string, unknown> | null;
  createdAt: string;
}

interface AdminFeatureControlsPayload {
  global: GlobalFeatureControls;
  effectiveGlobal: GlobalFeatureControls;
  eventOverrides: Record<string, EventFeatureOverrides>;
  definitions: FeatureControlDefinition[];
  lockedSecurityControls: LockedSecurityControl[];
  updatedAt: string | null;
  updatedByEmail: string | null;
  actor: {
    effectiveRole: string;
    canEditGlobal: boolean;
    allowedEventKeys: GlobalFeatureKey[];
    assignedEventIds: number[];
  };
  competitions: ScopedCompetitionItem[];
  auditLogs: FeatureAuditEntry[];
}

const CATEGORY_META: Array<{
  id: FeatureControlCategory;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'appearance',
    title: 'Appearance & Motion',
    subtitle: 'Natural dark theme, animation master switch, transitions, and visual polish.',
    icon: Sparkles,
  },
  {
    id: 'ux',
    title: 'User Experience',
    subtitle: 'Activity feed, search/filtering controls, profile achievements, and notification center.',
    icon: UserCog,
  },
  {
    id: 'competition',
    title: 'Competition Experience',
    subtitle: 'Discovery hub, countdowns, waiting room, live interface, leaderboard animations, and results.',
    icon: Trophy,
  },
  {
    id: 'eventManagement',
    title: 'Event Management',
    subtitle: 'Organizer announcements, analytics, scheduling automation, monitoring, and authorized exports.',
    icon: SlidersHorizontal,
  },
];

export const FeatureControlsAdminPanel: React.FC = () => {
  const { apiFetch } = useAuth();
  const { refreshFeatureControls } = useFeatureControls();
  const { notify } = useToast();

  const [payload, setPayload] = useState<AdminFeatureControlsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [globalDraft, setGlobalDraft] = useState<GlobalFeatureControls | null>(null);
  const [selectedCompId, setSelectedCompId] = useState<number | null>(null);
  const [eventDraft, setEventDraft] = useState<EventFeatureOverrides>({});
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'global' | 'events' | 'security' | 'audit'>('global');
  const [categoryFilter, setCategoryFilter] = useState<FeatureControlCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    run: () => Promise<void>;
  } | null>(null);

  const loadConfig = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminFeatureControlsPayload>('/api/admin/feature-controls');
      setPayload(res);
      setGlobalDraft(res.global);
      if (res.competitions.length > 0) {
        const nextComp =
          res.competitions.find((c) => c.id === selectedCompId) || res.competitions[0];
        setSelectedCompId(nextComp.id);
        setEventDraft(nextComp.overrides || {});
      }
      if (!res.actor.canEditGlobal) {
        setActiveSubTab('events');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load feature controls.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const selectedCompetition = useMemo(
    () => payload?.competitions.find((c) => c.id === selectedCompId) || null,
    [payload, selectedCompId],
  );

  const handleSelectCompetition = (compId: number) => {
    setSelectedCompId(compId);
    const comp = payload?.competitions.find((c) => c.id === compId);
    setEventDraft(comp?.overrides || {});
  };

  const globalChangedKeys = useMemo(() => {
    if (!payload || !globalDraft) return [] as GlobalFeatureKey[];
    return (Object.keys(globalDraft) as GlobalFeatureKey[]).filter(
      (k) => payload.global[k] !== globalDraft[k],
    );
  }, [payload, globalDraft]);

  const eventChangedKeys = useMemo(() => {
    if (!selectedCompetition) return [] as GlobalFeatureKey[];
    return EVENT_OVERRIDABLE_FEATURE_KEYS.filter((k) => {
      const prev = selectedCompetition.overrides[k] ?? 'inherit';
      const next = eventDraft[k] ?? 'inherit';
      return prev !== next;
    });
  }, [selectedCompetition, eventDraft]);

  const executeSaveGlobal = async () => {
    if (!globalDraft || globalChangedKeys.length === 0) return;
    setSavingGlobal(true);
    setError(null);
    try {
      const patch: Partial<GlobalFeatureControls> = {};
      for (const k of globalChangedKeys) patch[k] = globalDraft[k];
      await apiFetch('/api/admin/feature-controls/global', {
        method: 'PUT',
        body: JSON.stringify({ controls: patch }),
      });
      await Promise.all([loadConfig(), refreshFeatureControls()]);
      notify({
        title: 'Global feature controls saved',
        description: `Updated ${globalChangedKeys.length} platform setting${globalChangedKeys.length > 1 ? 's' : ''} and recorded in audit logs.`,
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save global controls.';
      setError(msg);
      notify({ title: 'Unable to save controls', description: msg, variant: 'error' });
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleRequestSaveGlobal = () => {
    if (!globalDraft || globalChangedKeys.length === 0) return;
    const highImpact = globalChangedKeys.filter(
      (k) => FEATURE_CONTROL_DEFINITIONS.find((d) => d.key === k)?.highImpact,
    );
    if (highImpact.length > 0) {
      setPendingConfirm({
        title: 'Confirm High-Impact Global Feature Change',
        description: `You are updating ${globalChangedKeys.length} platform feature switch(es), including high-impact setting(s): ${highImpact.join(', ')}. Disabling any global feature immediately overrides all competition-level settings.`,
        run: executeSaveGlobal,
      });
    } else {
      void executeSaveGlobal();
    }
  };

  const executeSaveEventOverrides = async () => {
    if (!selectedCompetition || eventChangedKeys.length === 0) return;
    setSavingEvent(true);
    setError(null);
    try {
      const patch: EventFeatureOverrides = {};
      for (const k of eventChangedKeys) {
        patch[k] = eventDraft[k] ?? 'inherit';
      }
      await apiFetch(`/api/admin/feature-controls/events/${selectedCompetition.id}`, {
        method: 'PUT',
        body: JSON.stringify({ overrides: patch }),
      });
      await Promise.all([loadConfig(), refreshFeatureControls()]);
      notify({
        title: `Saved overrides for ${selectedCompetition.name}`,
        description: `Updated ${eventChangedKeys.length} event-specific feature setting${eventChangedKeys.length > 1 ? 's' : ''}.`,
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save event overrides.';
      setError(msg);
      notify({ title: 'Unable to save event overrides', description: msg, variant: 'error' });
    } finally {
      setSavingEvent(false);
    }
  };

  const handleRequestSaveEvent = () => {
    if (!selectedCompetition || eventChangedKeys.length === 0) return;
    const highImpact = eventChangedKeys.filter(
      (k) => FEATURE_CONTROL_DEFINITIONS.find((d) => d.key === k)?.highImpact,
    );
    if (highImpact.length > 0) {
      setPendingConfirm({
        title: `Confirm Event Feature Override (${selectedCompetition.name})`,
        description: `Apply ${eventChangedKeys.length} override(s) including high-impact setting(s): ${highImpact.join(', ')}? Global OFF switches will still take precedence.`,
        run: executeSaveEventOverrides,
      });
    } else {
      void executeSaveEventOverrides();
    }
  };

  const allowedEventKeySet = useMemo(
    () => new Set<GlobalFeatureKey>(payload?.actor.allowedEventKeys || []),
    [payload],
  );

  if (loading && !payload) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-xs text-slate-500 dark:text-kali-muted">
        Loading centralized Feature Control Center...
      </div>
    );
  }

  const definitions = payload?.definitions || FEATURE_CONTROL_DEFINITIONS;
  const securityControls = payload?.lockedSecurityControls || LOCKED_SECURITY_CONTROLS;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-kali-text">
              Centralized Feature Control Center
            </h2>
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-kali-accent">
              Role: {payload?.actor.effectiveRole || 'STAFF'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-kali-muted max-w-2xl">
            Manage optional appearance, UX, competition, and event-management capabilities globally or per competition.
            Core security controls remain permanently locked ON.
          </p>
          {payload?.updatedAt && (
            <p className="font-mono text-[11px] text-slate-500 dark:text-kali-muted">
              Last saved: {new Date(payload.updatedAt).toLocaleString()}
              {payload.updatedByEmail ? ` by ${payload.updatedByEmail}` : ''}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void loadConfig()}
          className="kali-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-kali-text hover:bg-slate-100 dark:hover:bg-kali-elevated"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-1.5">
          {[
            { id: 'global', label: 'Global Controls (30)', icon: SlidersHorizontal },
            { id: 'events', label: `Per-Event Overrides (${payload?.competitions.length ?? 0})`, icon: Trophy },
            { id: 'security', label: `Locked Security (${securityControls.length})`, icon: Lock },
            { id: 'audit', label: `Audit History (${payload?.auditLogs.length ?? 0})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSubTab(t.id as typeof activeSubTab)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeSubTab === t.id
                    ? 'bg-emerald-500 text-slate-950 dark:bg-kali-accent dark:text-kali-accent-ink font-semibold'
                    : 'text-slate-600 dark:text-kali-muted hover:bg-slate-100 dark:hover:bg-kali-elevated'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* GLOBAL FEATURE CONTROLS */}
      {activeSubTab === 'global' && globalDraft && (
        <div className="space-y-5">
          {!payload?.actor.canEditGlobal && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
              Read-only view: only Super Admin may modify Global Feature Controls. Use <strong>Per-Event Overrides</strong> for your assigned competitions.
            </div>
          )}

          {/* Filter & Save Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter feature switches..."
                aria-label="Filter global feature switches"
                className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-3 py-1.5 text-xs text-slate-900 dark:text-kali-text"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as FeatureControlCategory | 'all')}
                aria-label="Filter by category"
                className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-3 py-1.5 text-xs text-slate-900 dark:text-kali-text"
              >
                <option value="all">All Categories (30)</option>
                <option value="appearance">Appearance &amp; Motion (8)</option>
                <option value="ux">User Experience (6)</option>
                <option value="competition">Competition (10)</option>
                <option value="eventManagement">Event Management (6)</option>
              </select>
              {(searchQuery || categoryFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                  }}
                  className="text-xs font-medium text-emerald-700 dark:text-kali-accent hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            {payload?.actor.canEditGlobal && (
              <div className="flex items-center gap-2">
                {globalChangedKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setGlobalDraft(payload.global)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-kali-text hover:bg-slate-100 dark:hover:bg-kali-elevated"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Discard ({globalChangedKeys.length})
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingGlobal || globalChangedKeys.length === 0}
                  onClick={handleRequestSaveGlobal}
                  className="kali-btn-press inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 dark:bg-kali-accent dark:text-kali-accent-ink dark:hover:bg-kali-accent-hover disabled:opacity-45"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingGlobal
                    ? 'Saving...'
                    : globalChangedKeys.length > 0
                      ? `Save Changes (${globalChangedKeys.length})`
                      : 'Saved'}
                </button>
              </div>
            )}
          </div>

          {CATEGORY_META.filter((c) => categoryFilter === 'all' || c.id === categoryFilter).map(
            (cat) => {
              const q = searchQuery.trim().toLowerCase();
              const items = definitions.filter(
                (d) =>
                  d.category === cat.id &&
                  (!q ||
                    d.label.toLowerCase().includes(q) ||
                    d.description.toLowerCase().includes(q) ||
                    d.key.toLowerCase().includes(q)),
              );
              if (items.length === 0) return null;
              const CatIcon = cat.icon;

              return (
                <section
                  key={cat.id}
                  className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-kali-border px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <CatIcon className="h-4 w-4 text-emerald-600 dark:text-kali-accent" />
                      <div>
                        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-kali-text">
                          {cat.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-kali-muted">{cat.subtitle}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-kali-muted">
                      {items.filter((d) => globalDraft[d.key]).length}/{items.length} ON
                    </span>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-kali-border">
                    {items.map((def) => {
                      const checked = globalDraft[def.key];
                      const isDirty = payload?.global[def.key] !== checked;
                      const blockedByMasterAnim =
                        def.requiresMasterAnimation && !globalDraft.animationSystem;

                      return (
                        <div
                          key={def.key}
                          className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-kali-text">
                                {def.label}
                              </span>
                              {def.perEventConfigurable && (
                                <span className="rounded bg-slate-100 dark:bg-kali-elevated px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-kali-muted">
                                  Per-Event Overrideable
                                </span>
                              )}
                              {def.highImpact && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                  High Impact
                                </span>
                              )}
                              {isDirty && (
                                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-cyan-700 dark:text-kali-secondary">
                                  Unsaved
                                </span>
                              )}
                              {blockedByMasterAnim && (
                                <span className="rounded bg-slate-200 dark:bg-kali-elevated px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-kali-muted">
                                  Paused by Master Animation OFF
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-kali-muted">
                              {def.description}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-[10px] text-slate-400 dark:text-kali-muted">
                              Default: {def.defaultEnabled ? 'ON' : 'OFF'}
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={checked}
                              aria-label={`Toggle ${def.label}`}
                              disabled={!payload?.actor.canEditGlobal}
                              onClick={() =>
                                setGlobalDraft((prev) =>
                                  prev ? { ...prev, [def.key]: !prev[def.key] } : prev,
                                )
                              }
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ${
                                checked
                                  ? 'bg-emerald-500 dark:bg-kali-accent'
                                  : 'bg-slate-300 dark:bg-kali-elevated'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-kali-bg transition-transform ${
                                  checked ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            },
          )}
        </div>
      )}

      {/* PER-EVENT OVERRIDES */}
      {activeSubTab === 'events' && payload && (
        <div className="space-y-4">
          {payload.competitions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-xs text-slate-600 dark:text-kali-muted">
              No competitions are currently assigned to your role for event-level feature configuration.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-semibold text-slate-700 dark:text-kali-text">
                    Competition:
                  </label>
                  <select
                    value={selectedCompId ?? ''}
                    onChange={(e) => handleSelectCompetition(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-kali-text"
                  >
                    {payload.competitions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.lifecycleState})
                      </option>
                    ))}
                  </select>
                  {selectedCompetition?.isSoloOnly && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-kali-accent">
                      <Shield className="h-3 w-3" />
                      SOLO ONLY (Team Participation Locked OFF)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {eventChangedKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEventDraft(selectedCompetition?.overrides || {})}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-kali-text"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Discard ({eventChangedKeys.length})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingEvent || eventChangedKeys.length === 0 || allowedEventKeySet.size === 0}
                    onClick={handleRequestSaveEvent}
                    className="kali-btn-press inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 dark:bg-kali-accent dark:text-kali-accent-ink disabled:opacity-45"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingEvent
                      ? 'Saving...'
                      : eventChangedKeys.length > 0
                        ? `Save Event Overrides (${eventChangedKeys.length})`
                        : 'Overrides Saved'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface overflow-hidden">
                <div className="border-b border-slate-200 dark:border-kali-border px-5 py-3 text-xs text-slate-600 dark:text-kali-muted">
                  Rule: <strong>Global OFF always overrides Event ON</strong>. Select <em>Inherit</em> to follow global defaults, or explicitly override for this competition.
                </div>
                <div className="divide-y divide-slate-200 dark:divide-kali-border">
                  {definitions
                    .filter((d) => d.perEventConfigurable)
                    .map((def) => {
                      const mode: EventOverrideMode = eventDraft[def.key] ?? 'inherit';
                      const resolved = resolveSingleFeature(payload.global, def.key, eventDraft);
                      const globalIsOff = !payload.global[def.key];
                      const canEditThisKey = allowedEventKeySet.has(def.key);

                      return (
                        <div
                          key={def.key}
                          className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-kali-text">
                                {def.label}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                  resolved.effective
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-kali-accent'
                                    : 'bg-slate-200 dark:bg-kali-elevated text-slate-600 dark:text-kali-muted'
                                }`}
                              >
                                Effective: {resolved.effective ? 'ON' : 'OFF'}
                              </span>
                              <span className="font-mono text-[10px] text-slate-500 dark:text-kali-muted">
                                {globalIsOff
                                  ? 'Locked OFF by Global Setting'
                                  : mode === 'inherit'
                                    ? 'Inherited from Global'
                                    : `Explicit Override (${mode})`}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-kali-muted">
                              {def.description}
                            </p>
                          </div>

                          <div className="inline-flex rounded-lg border border-slate-200 dark:border-kali-border p-0.5 shrink-0">
                            {(['inherit', 'enabled', 'disabled'] as const).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                disabled={!canEditThisKey || (opt === 'enabled' && globalIsOff)}
                                onClick={() =>
                                  setEventDraft((prev) => ({
                                    ...prev,
                                    [def.key]: opt,
                                  }))
                                }
                                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors disabled:opacity-40 ${
                                  mode === opt
                                    ? 'bg-emerald-500 text-slate-950 dark:bg-kali-accent dark:text-kali-accent-ink font-semibold'
                                    : 'text-slate-600 dark:text-kali-muted hover:bg-slate-100 dark:hover:bg-kali-elevated'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* LOCKED NON-DISABLEABLE SECURITY CONTROLS */}
      {activeSubTab === 'security' && (
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-kali-border px-5 py-4">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-kali-accent" />
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-kali-text">
                Non-Disableable Core Security Controls
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-kali-muted">
                These safeguards are enforced in server middleware and database constraints and cannot be disabled by any role.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-kali-border">
            {securityControls.map((ctrl) => (
              <div key={ctrl.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-kali-text">{ctrl.label}</p>
                  <p className="text-[11px] text-slate-600 dark:text-kali-muted">{ctrl.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[10px] text-slate-500 dark:text-kali-muted">
                    {ctrl.enforcedAt}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-kali-accent">
                    <Lock className="h-3 w-3" />
                    LOCKED ON
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AUDIT HISTORY */}
      {activeSubTab === 'audit' && (
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface overflow-hidden">
          <div className="border-b border-slate-200 dark:border-kali-border px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-kali-text">
              Feature Control Change History
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-kali-muted">
              Immutable PostgreSQL audit records for global and per-event configuration changes.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset text-slate-600 dark:text-kali-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                  <th className="px-4 py-2.5 font-semibold">Actor</th>
                  <th className="px-4 py-2.5 font-semibold">Action &amp; Scope</th>
                  <th className="px-4 py-2.5 font-semibold">Changed Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                {!payload || payload.auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500 dark:text-kali-muted">
                      No feature control changes recorded yet. Defaults are currently active.
                    </td>
                  </tr>
                ) : (
                  payload.auditLogs.map((log) => {
                    const changed = Array.isArray(log.newStateJson?.changedKeys)
                      ? (log.newStateJson?.changedKeys as string[])
                      : [];
                    return (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-kali-elevated/40">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 dark:text-kali-muted whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-kali-text">
                          {log.actorEmail || 'system'}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700 dark:text-kali-muted">
                          {log.action} · {log.resourceId}
                        </td>
                        <td className="px-4 py-2.5">
                          {changed.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {changed.map((k) => (
                                <span
                                  key={k}
                                  className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-kali-accent"
                                >
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  {k}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">Saved snapshot</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel="Confirm & Apply"
        onConfirm={async () => {
          if (pendingConfirm) {
            const fn = pendingConfirm.run;
            setPendingConfirm(null);
            await fn();
          }
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
};
