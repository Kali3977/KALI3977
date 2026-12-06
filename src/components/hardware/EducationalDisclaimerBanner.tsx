import React from 'react';
import { ShieldAlert, CheckCircle2 } from 'lucide-react';
import {
  HARDWARE_DISCLAIMER_HEADING,
  HARDWARE_DISCLAIMER_PARAGRAPHS,
} from '../../lib/domain/hardware-devices';

interface EducationalDisclaimerBannerProps {
  variant?: 'full' | 'compact';
  acknowledged?: boolean;
  onAcknowledge?: () => void;
  className?: string;
}

export function EducationalDisclaimerBanner({
  variant = 'full',
  acknowledged = false,
  onAcknowledge,
  className = '',
}: EducationalDisclaimerBannerProps) {
  if (variant === 'compact') {
    return (
      <aside
        aria-label={HARDWARE_DISCLAIMER_HEADING}
        className={`rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-3 text-xs leading-relaxed text-kali-muted ${className}`}
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-bold tracking-[0.12em] text-amber-600 dark:text-amber-400">
              {HARDWARE_DISCLAIMER_HEADING}
            </p>
            <p>{HARDWARE_DISCLAIMER_PARAGRAPHS[0]}</p>
            <p>{HARDWARE_DISCLAIMER_PARAGRAPHS[1]}</p>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label={HARDWARE_DISCLAIMER_HEADING}
      className={`rounded-2xl border border-amber-500/35 bg-amber-500/[0.06] p-5 sm:p-6 ${className}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono text-xs font-bold tracking-[0.14em] text-amber-700 dark:text-amber-400">
              {HARDWARE_DISCLAIMER_HEADING}
            </h3>
            {onAcknowledge && acknowledged && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Acknowledged
              </span>
            )}
          </div>

          <div className="space-y-2 text-sm leading-relaxed text-kali-muted">
            {HARDWARE_DISCLAIMER_PARAGRAPHS.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          {onAcknowledge && !acknowledged && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onAcknowledge}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-500/45 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:text-amber-300"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                I acknowledge authorized, educational use only
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
