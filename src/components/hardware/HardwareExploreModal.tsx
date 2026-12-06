import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, BookOpen, Cpu } from 'lucide-react';
import type { HardwareDeviceProfile } from '../../lib/domain/hardware-devices';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { Hardware3DViewer } from './Hardware3DViewer';
import { EducationalDisclaimerBanner } from './EducationalDisclaimerBanner';

interface HardwareExploreModalProps {
  device: HardwareDeviceProfile | null;
  onClose: () => void;
  onReadMore: (slug: HardwareDeviceProfile['slug']) => void;
}

export function HardwareExploreModal({
  device,
  onClose,
  onReadMore,
}: HardwareExploreModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogA11y(panelRef, {
    open: Boolean(device),
    onClose,
    initialFocusRef: closeBtnRef,
  });

  if (!device || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hardware-explore-modal-title"
        data-testid="hardware-explore-modal"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-kali-border-strong bg-kali-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-kali-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-kali-accent">
                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                {device.category}
              </span>
              <span className="text-kali-border-strong">•</span>
              <span className="font-mono text-[11px] text-kali-muted">
                {device.manufacturer} — {device.modelVersion}
              </span>
            </div>
            <h2
              id="hardware-explore-modal-title"
              className="mt-0.5 text-lg font-bold text-kali-text sm:text-xl"
            >
              {device.name} — Interactive 3D Inspection
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close 3D hardware inspector"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-kali-border bg-kali-elevated text-kali-muted transition-colors hover:text-kali-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable interactive body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <Hardware3DViewer device={device} heightClass="h-[340px] sm:h-[400px]" />

          <div className="grid gap-3 rounded-xl border border-kali-border bg-kali-elevated/40 p-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-kali-muted">
                Primary Hardware Purpose
              </p>
              <p className="mt-1 text-sm leading-relaxed text-kali-text">
                {device.primaryPurpose}
              </p>
            </div>
            <div className="flex flex-col justify-between gap-2 border-t border-kali-border pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-kali-muted">
                  Difficulty
                </p>
                <p className="mt-0.5 text-sm font-semibold text-kali-text">{device.difficulty}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const slug = device.slug;
                  onClose();
                  onReadMore(slug);
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-kali-accent px-4 py-2.5 text-xs font-semibold text-kali-accent-ink transition-colors hover:bg-kali-accent-hover"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                Read Full Device Guide
              </button>
            </div>
          </div>

          <EducationalDisclaimerBanner variant="compact" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
