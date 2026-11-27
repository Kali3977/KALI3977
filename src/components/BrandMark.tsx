import React from 'react';

export const BrandMark: React.FC<{ size?: number; showLabel?: boolean }> = ({
  size = 26,
  showLabel = true,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M16 2.5L27 7.2V15.4C27 22.4 22.3 27.9 16 29.8C9.7 27.9 5 22.4 5 15.4V7.2L16 2.5Z"
          style={{ fill: 'var(--kali-brand-fill)', stroke: 'var(--kali-brand-stroke)' }}
          strokeWidth="2"
        />
        <path
          d="M11.5 11V21M11.5 16L17.5 11M14.2 13.8L18.5 21"
          style={{ stroke: 'var(--kali-brand-stroke)' }}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="21.5" cy="12" r="1.6" style={{ fill: 'var(--kali-brand-dot)' }} />
      </svg>
      {showLabel && (
        <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-kali-text whitespace-nowrap">
          KALI<span className="text-emerald-800 dark:text-kali-accent">3977</span>
          <sup aria-hidden="true" className="ml-0.5 text-[9px] font-mono text-slate-600 dark:text-kali-muted">
            TM
          </sup>
        </span>
      )}
    </span>
  );
};
