import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { findGlossaryEntry } from '../../lib/domain/cyber-glossary';

export interface TermTooltipProps {
  /** Glossary entry id or term label (e.g. 'ctf', 'flag', 'dynamic-instance') */
  termId: string;
  /** Optional custom inline label */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Accessible inline terminology explainer.
 * Activates on click or keyboard Enter/Space (never hover-only) and closes on Escape or outside click.
 */
export const TermTooltip: React.FC<TermTooltipProps> = ({
  termId,
  children,
  className = '',
}) => {
  const entry = findGlossaryEntry(termId);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!entry) {
    return <span className={className}>{children ?? termId}</span>;
  }

  return (
    <span ref={wrapperRef} className={`relative inline-flex items-center align-baseline ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1 border-b border-dashed border-slate-400 dark:border-kali-muted/70 text-inherit hover:border-kali-accent hover:text-kali-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kali-accent rounded-sm"
      >
        <span>{children ?? entry.term}</span>
        <HelpCircle className="h-3 w-3 shrink-0 opacity-65" aria-hidden="true" />
      </button>

      {open && (
        <span
          id={popoverId}
          role="dialog"
          aria-label={`Definition of ${entry.term}`}
          className="kali-expand-enter absolute left-0 top-full z-50 mt-2 w-[min(85vw,19rem)] rounded-xl border border-kali-border bg-kali-surface p-3.5 text-left shadow-lg shadow-black/10 dark:shadow-black/45"
        >
          <span className="flex items-start justify-between gap-2">
            <span className="font-display text-xs font-semibold text-kali-text">
              {entry.term}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={`Close ${entry.term} definition`}
              className="rounded p-0.5 text-kali-muted hover:text-kali-text"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
          <span className="mt-1 block text-xs font-medium text-kali-accent">
            {entry.shortDef}
          </span>
          <span className="mt-1.5 block text-xs leading-relaxed text-kali-muted">
            {entry.detail}
          </span>
          {entry.example && (
            <code className="mt-2 block rounded-md bg-kali-inset px-2 py-1 font-mono text-[11px] text-kali-text border border-kali-border">
              {entry.example}
            </code>
          )}
        </span>
      )}
    </span>
  );
};
