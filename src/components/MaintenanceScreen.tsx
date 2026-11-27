import React, { useEffect, useMemo, useState } from 'react';
import { Clock, RefreshCw, Shield, Wrench } from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { PublicMaintenanceStatus } from '../lib/domain/maintenance';

interface MaintenanceScreenProps {
  maintenance: PublicMaintenanceStatus;
  onRefreshStatus?: () => Promise<void> | void;
  onAdminLogin?: () => void;
  previewMode?: boolean;
  onExitPreview?: () => void;
}

function formatCountdown(targetIso: string | null, nowMs: number): string | null {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return null;
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  if (diffSec === 0) return 'Wrapping up shortly';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m remaining`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s remaining`;
  return `${mins}m ${secs}s remaining`;
}

export function MaintenanceScreen({
  maintenance,
  onRefreshStatus,
  onAdminLogin,
  previewMode = false,
  onExitPreview,
}: MaintenanceScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetEta = maintenance.estimatedEndTime || maintenance.scheduledEndTime || null;
  const countdown = useMemo(() => formatCountdown(targetEta, nowMs), [targetEta, nowMs]);

  const formattedEta = useMemo(() => {
    if (!targetEta) return null;
    const d = new Date(targetEta);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  }, [targetEta]);

  const handleCheck = async () => {
    if (!onRefreshStatus || checking) return;
    setChecking(true);
    try {
      await onRefreshStatus();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      data-testid="platform-maintenance-screen"
      className={`${
        previewMode
          ? 'rounded-2xl border border-slate-200 bg-[#f8fafb] p-6 sm:p-10'
          : 'min-h-screen w-full bg-[#f8fafb] text-slate-900 flex flex-col items-center justify-center p-4 sm:p-8'
      }`}
    >
      {previewMode && onExitPreview && (
        <div className="mb-6 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <span className="font-semibold">
            Live Maintenance Page Preview — Players see this exact view while maintenance is active.
          </span>
          <button
            type="button"
            onClick={onExitPreview}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 font-semibold text-amber-900 hover:bg-amber-100"
          >
            Close Preview
          </button>
        </div>
      )}

      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 sm:p-10 shadow-[0_14px_38px_-16px_rgba(15,23,42,0.12)]">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3">
            <BrandMark size={38} />
            <div>
              <p className="text-sm font-extrabold tracking-tight text-slate-900">KALI3977</p>
              <p className="text-[11px] font-medium text-slate-500">
                Cybersecurity Learning & Competition Platform
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
            <Wrench className="h-3.5 w-3.5" />
            Maintenance
          </span>
        </div>

        <div className="mt-6 space-y-3">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {maintenance.title}
          </h1>
          <p className="text-sm sm:text-[15px] leading-relaxed text-slate-600 whitespace-pre-line">
            {maintenance.message}
          </p>
        </div>

        {(formattedEta || countdown) && (
          <div className="mt-6 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-emerald-700 shrink-0" />
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Estimated Completion
                </p>
                {formattedEta && (
                  <p className="text-sm font-bold text-slate-900">{formattedEta}</p>
                )}
              </div>
            </div>
            {countdown && (
              <span className="rounded-lg bg-white border border-emerald-200 px-3 py-1 text-xs font-bold tabular-nums text-emerald-800">
                {countdown}
              </span>
            )}
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
          {!previewMode && (
            <button
              type="button"
              disabled={checking}
              onClick={() => void handleCheck()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking Status...' : 'Check Platform Status'}
            </button>
          )}

          {!previewMode && onAdminLogin && (
            <button
              type="button"
              onClick={onAdminLogin}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <Shield className="h-3.5 w-3.5 text-slate-600" />
              Administrator Sign-In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
