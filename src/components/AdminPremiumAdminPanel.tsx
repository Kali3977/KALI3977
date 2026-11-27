import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Eye,
  Lock,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  AdminPremiumCatalogItem,
  AdminPremiumCatalogSummary,
  AdminPremiumConfig,
  EffectiveAdminPremiumAccess,
} from '../lib/domain/admin-premium';

interface AdminPremiumAuditRow {
  id: number;
  actorEmail: string | null;
  action: string;
  previousState: Record<string, unknown> | null;
  newState: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

interface AdminPremiumResponse {
  config: AdminPremiumConfig;
  effective: EffectiveAdminPremiumAccess;
  catalogSummary: AdminPremiumCatalogSummary;
  auditHistory: AdminPremiumAuditRow[];
  action?: string;
}

type CatalogFilterKey =
  | 'all'
  | 'dragonStages'
  | 'dragonPalettes'
  | 'dragonCosmetics'
  | 'ctfChallenges'
  | 'academyCourses'
  | 'platformRewards';

export const AdminPremiumAdminPanel: React.FC = () => {
  const { refreshProfile } = useAuth();
  const [data, setData] = useState<AdminPremiumResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CatalogFilterKey>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'admin_unlocked' | 'xp_unlocked' | 'locked'>('all');

  const fetchState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/premium-mode', { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Failed to load Admin Premium Mode (HTTP ${res.status})`);
      }
      setData(json as AdminPremiumResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Admin Premium Mode settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  const applyPatch = async (patch: Partial<AdminPremiumConfig>, successMessage: string) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/premium-mode', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Update failed (HTTP ${res.status})`);
      }
      setData(json as AdminPremiumResponse);
      setNotice(successMessage);
      await refreshProfile().catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Admin Premium Mode.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/premium-mode/reset', {
        method: 'POST',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || `Reset failed (HTTP ${res.status})`);
      }
      setData(json as AdminPremiumResponse);
      setNotice('Administrative unlock settings reset to default Super Admin full-access state.');
      await refreshProfile().catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset Admin Premium Mode.');
    } finally {
      setSaving(false);
    }
  };

  const filteredCatalogItems = useMemo<AdminPremiumCatalogItem[]>(() => {
    if (!data?.catalogSummary) return [];
    const cats = data.catalogSummary.categories;
    const pool =
      categoryFilter === 'all'
        ? [
            ...cats.dragonStages,
            ...cats.dragonPalettes,
            ...cats.dragonCosmetics,
            ...cats.ctfChallenges,
            ...cats.academyCourses,
            ...cats.platformRewards,
          ]
        : cats[categoryFilter];

    if (statusFilter === 'all') return pool;
    return pool.filter((item) => item.accessState === statusFilter);
  }, [data, categoryFilter, statusFilter]);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-sm text-slate-500 dark:text-slate-400">
        Loading Super Admin Premium Mode settings...
      </div>
    );
  }

  const cfg = data?.config;
  const eff = data?.effective;
  const totals = data?.catalogSummary?.totals;

  return (
    <div className="space-y-5" data-testid="admin-premium-panel">
      {/* Header Banner */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-kali-surface p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                <Crown className="h-3.5 w-3.5" />
                Owner-Only Privilege
              </span>
              <span
                data-testid="admin-premium-status-badge"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold ${
                  eff?.active
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {eff?.active ? 'Admin Premium Active' : 'Admin Premium Disabled'}
              </span>
            </div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Super Admin Premium Mode
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Unrestricted administrative access to every Dragon Evolution stage, Dragon Gear Studio item,
              color palette, progression-gated course, CTF challenge, hint, and platform reward without
              XP grinding. Strictly isolated from regular player progression and leaderboards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                applyPatch(
                  {
                    enabled: true,
                    unlockAllContent: true,
                    unlockDragonStages: true,
                    unlockDragonCosmetics: true,
                    unlockPlatformRewards: true,
                    previewAllUnlocks: true,
                  },
                  'All Super Admin Premium unlocks enabled.',
                )
              }
              data-testid="admin-premium-unlock-all-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Unlock className="h-3.5 w-3.5" />
              Unlock Everything
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              data-testid="admin-premium-reset-btn"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-elevated px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Admin Settings
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={fetchState}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-elevated px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Isolation Safeguard Banner */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-elevated/60 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
          <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>
            <strong>Strict Player Progression Isolation:</strong> Admin Premium checks are resolved
            server-side strictly for <code className="font-mono">role === &apos;owner&apos;</code>.
            Regular players and guests always retain normal XP progression, and Admin unlocks never
            modify XP totals, achievements, or leaderboard scores.
          </span>
        </div>

        {notice && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200"
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-900 dark:text-rose-200"
          >
            {error}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Platform Items
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {totals.totalItems}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Admin-Unlocked Now
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {totals.adminUnlockedNow}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              XP-Unlocked (Natural)
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-sky-700 dark:text-sky-400 tabular-nums">
              {totals.ownerEarnedViaXp}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Locked For Regular Players
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
              {totals.playerLockedItems}
            </p>
          </div>
        </div>
      )}

      {/* Privilege Controls Grid */}
      {cfg && (
        <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-kali-border pb-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Administrative Privilege Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toggle master mode or individual unlock scopes. Disabling reverts your Owner view to normal XP progression for testing.
              </p>
            </div>
            {cfg.updatedByEmail && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Last updated by <strong className="text-slate-700 dark:text-slate-200">{cfg.updatedByEmail}</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                key: 'enabled' as const,
                title: 'Master Admin Premium Mode',
                desc: 'Master switch enabling all Super Admin premium bypasses (enabled by default for Owner).',
                icon: Crown,
                checked: cfg.enabled,
              },
              {
                key: 'unlockAllContent' as const,
                title: 'Unlock All Platform Content',
                desc: 'Bypass progression prerequisites on CTF challenges, progressive hints, artifacts, and Academy paths.',
                icon: Unlock,
                checked: cfg.unlockAllContent,
              },
              {
                key: 'unlockDragonStages' as const,
                title: 'Unlock All 5 Dragon Stages',
                desc: 'Switch freely between Baby, Awakened, Battle, Ancient, and Legendary dragon stages without XP.',
                icon: Sparkles,
                checked: cfg.unlockDragonStages,
              },
              {
                key: 'unlockDragonCosmetics' as const,
                title: 'Unlock All Dragon Cosmetics & Palettes',
                desc: 'Equip every color palette, crown, armor plate, wing stabilizer, and aura effect in Dragon Gear Studio.',
                icon: Palette,
                checked: cfg.unlockDragonCosmetics,
              },
              {
                key: 'unlockPlatformRewards' as const,
                title: 'Unlock All Platform Rewards & Achievements',
                desc: 'Preview and access every achievement badge and reward tier without mutating XP or leaderboards.',
                icon: Award,
                checked: cfg.unlockPlatformRewards,
              },
              {
                key: 'previewAllUnlocks' as const,
                title: 'Preview Platform With All Unlocks Indicator',
                desc: 'Display clean Admin-Unlocked vs XP-Unlocked status indicators across Dragon Studio, CTF, and Academy.',
                icon: Eye,
                checked: cfg.previewAllUnlocks,
              },
            ].map((item) => {
              const Icon = item.icon;
              const disabledSub = item.key !== 'enabled' && !cfg.enabled;
              return (
                <div
                  key={item.key}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                    item.checked && !disabledSub
                      ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-kali-border bg-slate-50/60 dark:bg-kali-elevated/40'
                  } ${disabledSub ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5 rounded-lg bg-white dark:bg-kali-surface border border-slate-200 dark:border-kali-border p-2 text-emerald-700 dark:text-emerald-400 shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.checked}
                    aria-label={item.title}
                    disabled={saving || disabledSub}
                    onClick={() =>
                      applyPatch(
                        { [item.key]: !item.checked },
                        `${item.title} ${!item.checked ? 'enabled' : 'disabled'}.`,
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                      item.checked ? 'bg-emerald-700' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        item.checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Available & Locked Items Catalog Inspector */}
      {data?.catalogSummary && (
        <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Platform Unlock Catalog Inspector
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspect every progression-gated and starter item across Kali3977 with real-time access classification.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All States' },
                  { id: 'admin_unlocked', label: 'Admin-Unlocked' },
                  { id: 'xp_unlocked', label: 'XP-Unlocked' },
                  { id: 'locked', label: 'Locked' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    statusFilter === st.id
                      ? 'bg-slate-900 dark:bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-kali-elevated text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-kali-border pb-3">
            {(
              [
                { id: 'all', label: `All (${totals?.totalItems ?? 0})` },
                { id: 'dragonStages', label: `Dragon Stages (${data.catalogSummary.categories.dragonStages.length})` },
                { id: 'dragonPalettes', label: `Palettes (${data.catalogSummary.categories.dragonPalettes.length})` },
                { id: 'dragonCosmetics', label: `Cosmetics (${data.catalogSummary.categories.dragonCosmetics.length})` },
                { id: 'ctfChallenges', label: `CTF Challenges (${data.catalogSummary.categories.ctfChallenges.length})` },
                { id: 'academyCourses', label: `Academy Courses (${data.catalogSummary.categories.academyCourses.length})` },
                { id: 'platformRewards', label: `Rewards (${data.catalogSummary.categories.platformRewards.length})` },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                  categoryFilter === cat.id
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-elevated/60 text-slate-700 dark:text-slate-200 hover:border-slate-300'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-kali-border/70 rounded-xl border border-slate-200 dark:border-kali-border">
            {filteredCatalogItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No items match the selected filter.
              </div>
            ) : (
              filteredCatalogItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-kali-elevated/50"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.requirementLabel}
                      {item.playerLockedByDefault ? ' · Locked for new players' : ' · Starter/Open'}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {item.accessState === 'admin_unlocked' ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                        <Crown className="h-3 w-3" />
                        Admin-Unlocked
                      </span>
                    ) : item.accessState === 'xp_unlocked' ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-2 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-300">
                        <CheckCircle2 className="h-3 w-3" />
                        XP-Unlocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                        <Lock className="h-3 w-3" />
                        Locked
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Audit History */}
      <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Admin Premium Audit Trail
        </h3>
        {!data?.auditHistory || data.auditHistory.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No administrative privilege changes recorded yet. All enable, disable, toggle, and reset
            actions are logged automatically.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-kali-border text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2">Enabled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-kali-border/70">
                {data.auditHistory.slice(0, 12).map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-200">
                      {row.actorEmail || 'Super Admin'}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.action}
                    </td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">
                      {row.newState && typeof row.newState.enabled === 'boolean'
                        ? row.newState.enabled
                          ? 'Active'
                          : 'Disabled'
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
