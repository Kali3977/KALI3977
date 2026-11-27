import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Power,
  Save,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getDefaultMaintenanceConfig,
  toPublicMaintenanceStatus,
  type MaintenanceBypassRole,
  type MaintenanceConfig,
  type PublicMaintenanceStatus,
} from '../lib/domain/maintenance';
import { MaintenanceScreen } from './MaintenanceScreen';

interface MaintenanceAuditEntry {
  id: number;
  actorEmail: string | null;
  action: string;
  createdAt: string;
  previousStateJson: Record<string, unknown> | null;
  newStateJson: Record<string, unknown> | null;
}

interface MaintenanceAdminResponse {
  config: MaintenanceConfig;
  status: PublicMaintenanceStatus;
  auditHistory: MaintenanceAuditEntry[];
}

function isoToDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function datetimeLocalToIso(localVal: string): string | null {
  const trimmed = localVal.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function MaintenanceAdminPanel() {
  const { apiFetch } = useAuth();
  const [config, setConfig] = useState<MaintenanceConfig>(getDefaultMaintenanceConfig());
  const [status, setStatus] = useState<PublicMaintenanceStatus>(() =>
    toPublicMaintenanceStatus(getDefaultMaintenanceConfig()),
  );
  const [auditHistory, setAuditHistory] = useState<MaintenanceAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // Local editable fields
  const [enabled, setEnabled] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [estimatedEndLocal, setEstimatedEndLocal] = useState('');
  const [scheduledStartLocal, setScheduledStartLocal] = useState('');
  const [scheduledEndLocal, setScheduledEndLocal] = useState('');
  const [allowStaffRoles, setAllowStaffRoles] = useState<MaintenanceBypassRole[]>([]);

  const hydrateFromConfig = useCallback((cfg: MaintenanceConfig) => {
    setConfig(cfg);
    setEnabled(cfg.enabled);
    setTitle(cfg.title);
    setMessage(cfg.message);
    setEstimatedEndLocal(isoToDatetimeLocal(cfg.estimatedEndTime));
    setScheduledStartLocal(isoToDatetimeLocal(cfg.scheduledStartTime));
    setScheduledEndLocal(isoToDatetimeLocal(cfg.scheduledEndTime));
    setAllowStaffRoles(cfg.allowStaffRoles);
  }, []);

  const loadMaintenance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<MaintenanceAdminResponse>('/api/admin/maintenance');
      hydrateFromConfig(res.config);
      setStatus(res.status);
      setAuditHistory(res.auditHistory || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load maintenance configuration.');
    } finally {
      setLoading(false);
    }
  }, [hydrateFromConfig]);

  useEffect(() => {
    void loadMaintenance();
  }, [loadMaintenance]);

  const toggleStaffRole = (role: MaintenanceBypassRole) => {
    setAllowStaffRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const handleSave = async (overrideEnabled?: boolean) => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const nextEnabled = overrideEnabled !== undefined ? overrideEnabled : enabled;
      const payload = {
        enabled: nextEnabled,
        title: title.trim() || getDefaultMaintenanceConfig().title,
        message: message.trim() || getDefaultMaintenanceConfig().message,
        estimatedEndTime: datetimeLocalToIso(estimatedEndLocal),
        scheduledStartTime: datetimeLocalToIso(scheduledStartLocal),
        scheduledEndTime: datetimeLocalToIso(scheduledEndLocal),
        allowStaffRoles,
      };
      const res = await apiFetch<
        MaintenanceAdminResponse & {
          action: string;
          socketImpact?: { disconnected: number; keptAuthorized: number } | null;
        }
      >('/api/admin/maintenance', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      hydrateFromConfig(res.config);
      setStatus(res.status);
      setAuditHistory(res.auditHistory || []);

      const socketMsg =
        res.socketImpact && res.socketImpact.disconnected > 0
          ? ` Disconnected ${res.socketImpact.disconnected} active player socket(s).`
          : '';
      setFeedback(
        res.status.active
          ? `Maintenance Mode is now ACTIVE.${socketMsg}`
          : 'Maintenance settings saved. Platform is live for players.',
      );
      window.dispatchEvent(new CustomEvent('kali3977:maintenance-updated'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save maintenance settings.');
    } finally {
      setSaving(false);
    }
  };

  const draftPreviewStatus = toPublicMaintenanceStatus({
    ...config,
    enabled: true,
    title: title.trim() || config.title,
    message: message.trim() || config.message,
    estimatedEndTime: datetimeLocalToIso(estimatedEndLocal),
    scheduledStartTime: datetimeLocalToIso(scheduledStartLocal),
    scheduledEndTime: datetimeLocalToIso(scheduledEndLocal),
    allowStaffRoles,
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-10 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading Platform Maintenance Control Centre...
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="maintenance-admin-panel">
      {/* Status Hero Banner */}
      <div
        className={`rounded-2xl border p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 ${
          status.active
            ? 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/30'
            : 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/30 dark:bg-emerald-950/20'
        }`}
      >
        <div className="flex items-start gap-3">
          {status.active ? (
            <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
          )}
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-kali-text">
              {status.active
                ? 'Platform Maintenance Mode is ACTIVE'
                : 'Platform Online — Maintenance Mode Inactive'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {status.active
                ? 'Non-authorized players receive HTTP 503 on API endpoints, WebSocket connections are blocked, and all routes show the Maintenance Screen. Super Admin access remains fully active.'
                : 'All players can access the dashboard, Academy, Cyber Labs, CTF Arena, Games, and competitions normally.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-surface px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5" />
            {showPreview ? 'Hide Preview' : 'Preview Maintenance Page'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(!enabled)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
              enabled
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {enabled ? 'Disable Maintenance Now' : 'Enable Maintenance Now'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {showPreview && (
        <MaintenanceScreen
          maintenance={draftPreviewStatus}
          previewMode
          onExitPreview={() => setShowPreview(false)}
        />
      )}

      {/* Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-kali-border pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-kali-text">
              Maintenance Message & Schedule
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              Manual Maintenance Lock
            </label>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Maintenance Title
            </label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Kali3977 Scheduled Maintenance"
              className="w-full rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Public Maintenance Message
            </label>
            <textarea
              rows={4}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Explain what is being upgraded and when players can return..."
              className="w-full rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <CalendarClock className="h-3.5 w-3.5 text-emerald-600" />
                Estimated Completion
              </label>
              <input
                type="datetime-local"
                value={estimatedEndLocal}
                onChange={(e) => setEstimatedEndLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-2.5 py-2 text-xs text-slate-900 dark:text-kali-text"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Scheduled Start (Optional)
              </label>
              <input
                type="datetime-local"
                value={scheduledStartLocal}
                onChange={(e) => setScheduledStartLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-2.5 py-2 text-xs text-slate-900 dark:text-kali-text"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Scheduled End (Optional)
              </label>
              <input
                type="datetime-local"
                value={scheduledEndLocal}
                onChange={(e) => setScheduledEndLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-2.5 py-2 text-xs text-slate-900 dark:text-kali-text"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Maintenance Configuration
            </button>
          </div>
        </div>

        {/* Access Rules & Security */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3.5">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-kali-border pb-3">
              <Users className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-kali-text">
                Authorized Bypass Access
              </h3>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-950/20 px-3.5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-kali-text">
                    Super Admin (Owner)
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Always retains full platform & Admin Panel access
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                Always On
              </span>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-kali-border px-3.5 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-kali-elevated">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-kali-text">
                  Event Admins
                </p>
                <p className="text-[11px] text-slate-500">
                  Allow competition organizers to test during maintenance
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowStaffRoles.includes('event_admin')}
                onChange={() => toggleStaffRole('event_admin')}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-kali-border px-3.5 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-kali-elevated">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-kali-text">
                  Moderators
                </p>
                <p className="text-[11px] text-slate-500">
                  Allow platform moderators to bypass maintenance lock
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowStaffRoles.includes('moderator')}
                onChange={() => toggleStaffRole('moderator')}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
            </label>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Standard players and unauthenticated guests are strictly blocked from API routes (HTTP 503), WebSocket sessions (code 4503), and all frontend views while maintenance is active.
            </p>
          </div>
        </div>
      </div>

      {/* Audit History */}
      <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5">
        <div className="flex items-center gap-2 mb-3">
          <History className="h-4 w-4 text-slate-600 dark:text-slate-300" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-kali-text">
            Maintenance Audit History
          </h3>
        </div>
        {auditHistory.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            No maintenance changes have been recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-kali-border text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Timestamp</th>
                  <th className="py-2 pr-4 font-semibold">Action</th>
                  <th className="py-2 pr-4 font-semibold">Actor</th>
                  <th className="py-2 font-semibold">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-kali-border/60">
                {auditHistory.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-4 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-kali-text">
                      {row.action}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                      {row.actorEmail || 'system'}
                    </td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">
                      {row.newStateJson?.enabled ? 'Enabled' : 'Disabled'}
                      {row.newStateJson?.title ? ` — ${String(row.newStateJson.title)}` : ''}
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
}
