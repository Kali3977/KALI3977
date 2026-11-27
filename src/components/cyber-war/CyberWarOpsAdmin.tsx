import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatScheduleTimestamp } from '../../lib/domain/cyber-war-lifecycle';
import { CyberWarAdminBuilderAndStudio } from './CyberWarAdminBuilderAndStudio';
import { CyberWarAdminControlAndGovernance } from './CyberWarAdminControlAndGovernance';
import type { CyberWarBootstrapPayload } from './types';

type CyberWarSubTab =
  | 'builder'
  | 'studio'
  | 'control'
  | 'staff_incidents'
  | 'reports_retention';

export const CyberWarOpsAdmin: React.FC = () => {
  const { apiFetch } = useAuth();
  const [bootstrap, setBootstrap] = useState<CyberWarBootstrapPayload | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [subTab, setSubTab] = useState<CyberWarSubTab>('builder');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ msg: string | null; err: string | null }>({
    msg: null,
    err: null,
  });

  const loadBootstrap = async () => {
    try {
      const res = await apiFetch<CyberWarBootstrapPayload>('/api/admin/cyber-war/bootstrap');
      setBootstrap(res);
      if (res.events.length > 0 && (!selectedEventId || !res.events.some((e) => e.id === selectedEventId))) {
        const official = res.events.find((e) => e.slug === 'cyber-war-2026') ?? res.events[0];
        setSelectedEventId(official.id);
      }
    } catch (err) {
      setFeedback({
        msg: null,
        err: err instanceof Error ? err.message : 'Unable to load CYBER WAR Operations Center.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBootstrap();
  }, []);

  if (loading && !bootstrap) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-xs text-slate-500">
        Loading CYBER WAR Competition Management &amp; Operations Center...
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-xs text-rose-600 dark:text-rose-300">
        {feedback.err || 'CYBER WAR Operations requires active competition staff privileges.'}
      </div>
    );
  }

  const selectedEvent =
    bootstrap.events.find((e) => e.id === selectedEventId) ?? bootstrap.events[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Header & Role/Event Selector */}
      <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-kali-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                CYBER WAR Operations Center (Solo Competition System)
              </h2>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Role: {bootstrap.staffContext.effectiveRole}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {selectedEvent
                ? `${formatScheduleTimestamp(selectedEvent.startsAt, selectedEvent.timezone)} → ${formatScheduleTimestamp(selectedEvent.endsAt, selectedEvent.timezone)} (${selectedEvent.timezone}) · Capacity ${selectedEvent.totalCapacity}`
                : 'Solo competition suite'}{' '}
              · Super Admin Room Code isolation · 16+ Categories · AI Verification Gate.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Select CYBER WAR Solo Event"
              value={selectedEvent?.id ?? ''}
              onChange={(e) => setSelectedEventId(Number(e.target.value))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2 font-medium"
            >
              {bootstrap.events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.eventCode} · {ev.name} ({ev.lifecycleState})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadBootstrap()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-200 dark:border-kali-border pt-3">
          {[
            { id: 'builder', label: '1. Builder & Room Code' },
            { id: 'studio', label: '2. Challenge Studio' },
            { id: 'control', label: '3. Control Room & Analytics' },
            { id: 'staff_incidents', label: '4. Staff & Incidents' },
            { id: 'reports_retention', label: '5. Reports & 7-Day Retention' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as CyberWarSubTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === t.id
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-kali-elevated'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {!bootstrap.externalRunner.configured && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            External VM/Container Isolation Runner (<code>LAB_RUNNER_URL</code>) is not configured in this environment. Artifact/log/crypto/web-analysis challenges run with real HMAC per-user flags, while live container-requiring challenges remain safely marked Blocked Until Provisioned.
          </span>
        </div>
      )}

      {feedback.msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
          <Activity className="h-4 w-4 shrink-0" />
          <span>{feedback.msg}</span>
        </div>
      )}
      {feedback.err && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-300">
          {feedback.err}
        </div>
      )}

      {selectedEvent && (subTab === 'builder' || subTab === 'studio') && (
        <CyberWarAdminBuilderAndStudio
          mode={subTab}
          bootstrap={bootstrap}
          selectedEvent={selectedEvent}
          onRefresh={loadBootstrap}
          onFeedback={(msg, err) => setFeedback({ msg, err: err ?? null })}
        />
      )}

      {selectedEvent &&
        (subTab === 'control' || subTab === 'staff_incidents' || subTab === 'reports_retention') && (
          <CyberWarAdminControlAndGovernance
            section={subTab}
            bootstrap={bootstrap}
            selectedEvent={selectedEvent}
            onRefresh={loadBootstrap}
            onFeedback={(msg, err) => setFeedback({ msg, err: err ?? null })}
          />
        )}
    </div>
  );
};
