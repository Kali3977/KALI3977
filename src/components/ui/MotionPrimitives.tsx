import React, { useEffect, useRef, useState } from 'react';
import { useFeatureControls } from '../../context/FeatureControlContext';

export const PageTransition: React.FC<{
  routeKey: string;
  children: React.ReactNode;
}> = ({ routeKey, children }) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const animate = !reducedMotion && isFeatureEnabled('pageTransitions');

  return (
    <div key={routeKey} className={animate ? 'kali-page-enter' : undefined}>
      {children}
    </div>
  );
};

export const CountUpStat: React.FC<{
  value: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}> = ({ value, suffix = '', prefix = '', durationMs = 650, className }) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const shouldAnimate = !reducedMotion && isFeatureEnabled('animatedDashboardStats');
  const [displayVal, setDisplayVal] = useState<number>(shouldAnimate ? 0 : value);
  const prevTargetRef = useRef<number>(shouldAnimate ? 0 : value);

  useEffect(() => {
    if (!shouldAnimate || !Number.isFinite(value)) {
      setDisplayVal(value);
      prevTargetRef.current = value;
      return;
    }

    const startVal = prevTargetRef.current;
    const delta = value - startVal;
    if (delta === 0) {
      setDisplayVal(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayVal(Math.round(startVal + delta * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplayVal(value);
        prevTargetRef.current = value;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, shouldAnimate, durationMs]);

  return (
    <span className={`tabular-nums ${className || ''}`}>
      {prefix}
      {displayVal.toLocaleString()}
      {suffix}
    </span>
  );
};

export const AnimatedProgressBar: React.FC<{
  percent: number;
  label?: string;
  className?: string;
  barClassName?: string;
}> = ({ percent, label, className = 'h-2', barClassName = 'bg-emerald-500 dark:bg-kali-accent' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const shouldAnimate = !reducedMotion && isFeatureEnabled('animatedCharts');
  const [widthPct, setWidthPct] = useState<number>(shouldAnimate ? 0 : clamped);

  useEffect(() => {
    if (!shouldAnimate) {
      setWidthPct(clamped);
      return;
    }
    const raf = requestAnimationFrame(() => setWidthPct(clamped));
    return () => cancelAnimationFrame(raf);
  }, [clamped, shouldAnimate]);

  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
      className={`w-full overflow-hidden rounded-full bg-slate-200 dark:bg-kali-elevated ${className}`}
    >
      <div
        className={`h-full rounded-full kali-bar-fill ${barClassName}`}
        style={{ width: `${widthPct}%` }}
      />
    </div>
  );
};

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div
    aria-hidden="true"
    className={`kali-skeleton rounded-lg bg-slate-200 dark:bg-kali-elevated ${className}`}
  />
);

export const SkeletonCardGrid: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading content">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3"
      >
        <SkeletonBlock className="h-3.5 w-24" />
        <SkeletonBlock className="h-7 w-20" />
        <SkeletonBlock className="h-3 w-36" />
      </div>
    ))}
  </div>
);

/**
 * Restrained ambient connected-node network visual for Home & Competition Discovery headers ONLY.
 * Strictly pauses when tab is hidden, and disables entirely when backgroundNetworkEffects is OFF,
 * animationSystem is OFF, or prefers-reduced-motion is active.
 * NEVER mount on CTF Arena or active challenge-solving screens.
 */
export const AmbientNetworkCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const enabled = !reducedMotion && isFeatureEnabled('backgroundNetworkEffects');

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let running = !document.hidden;

    const nodes = Array.from({ length: 18 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41 + 17) % 100) / 100,
      vx: (((i % 5) - 2) * 0.00018) || 0.00014,
      vy: ((((i + 2) % 5) - 2) * 0.00016) || -0.00012,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      if (!running) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0.02 || n.x > 0.98) n.vx *= -1;
        if (n.y < 0.05 || n.y > 0.95) n.vy *= -1;
      }

      ctx.strokeStyle = 'rgba(168, 197, 174, 0.16)';
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = (nodes[i].x - nodes[j].x) * w;
          const dy = (nodes[i].y - nodes[j].y) * h;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(nodes[i].x * w, nodes[i].y * h);
            ctx.lineTo(nodes[j].x * w, nodes[j].y * h);
            ctx.stroke();
          }
        }
      }

      ctx.fillStyle = 'rgba(168, 197, 174, 0.32)';
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x * w, n.y * h, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    const handleVisibility = () => {
      running = !document.hidden;
      if (running) {
        rafId = requestAnimationFrame(draw);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (running) rafId = requestAnimationFrame(draw);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
};

export const SkeletonTableRows: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 5,
  cols = 5,
}) => (
  <div className="space-y-2.5" aria-busy="true" aria-label="Loading rows">
    {Array.from({ length: rows }).map((_, r) => (
      <div
        key={r}
        className="grid gap-3 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-4 py-3"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols }).map((__, c) => (
          <SkeletonBlock key={c} className="h-4 w-full" />
        ))}
      </div>
    ))}
  </div>
);

export const LiveCountdownClock: React.FC<{
  targetIso: string;
  label?: string;
  compact?: boolean;
}> = ({ targetIso, label, compact = false }) => {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, new Date(targetIso).getTime() - Date.now()),
  );

  useEffect(() => {
    const targetMs = new Date(targetIso).getTime();
    if (!Number.isFinite(targetMs)) return;
    const update = () => setRemainingMs(Math.max(0, targetMs - Date.now()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [targetIso]);

  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-emerald-700 dark:text-kali-accent">
        {label ? <span className="text-slate-500 dark:text-kali-muted font-sans">{label}</span> : null}
        <span>
          {days > 0 ? `${days}d ` : ''}
          {pad(hours)}:{pad(mins)}:{pad(secs)}
        </span>
      </span>
    );
  }

  const cells = [
    { unit: 'Days', value: pad(days) },
    { unit: 'Hrs', value: pad(hours) },
    { unit: 'Min', value: pad(mins) },
    { unit: 'Sec', value: pad(secs) },
  ];

  return (
    <div className="space-y-1.5" aria-live="off">
      {label ? (
        <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-kali-muted">
          {label}
        </div>
      ) : null}
      <div className="grid grid-cols-4 gap-2 kali-keep-cols">
        {cells.map((c) => (
          <div
            key={c.unit}
            className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2 py-1.5 text-center"
          >
            <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-kali-text">
              {c.value}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-kali-muted">
              {c.unit}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const FirstBloodCelebration: React.FC<{
  challengeTitle: string;
  pointsAwarded: number;
  onDismiss?: () => void;
}> = ({ challengeTitle, pointsAwarded, onDismiss }) => (
  <div
    role="status"
    aria-live="polite"
    className="kali-first-blood rounded-xl border border-amber-500/45 bg-amber-500/12 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3"
  >
    <div>
      <div className="font-display font-bold tracking-tight">
        First Blood Secured · +{pointsAwarded} pts
      </div>
      <p className="text-xs opacity-90 mt-0.5">
        You are the first operator to solve {challengeTitle}. Your First Blood badge has been recorded on the live scoreboard.
      </p>
    </div>
    {onDismiss ? (
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 rounded-lg border border-amber-500/40 px-2.5 py-1 text-xs font-semibold hover:bg-amber-500/15"
      >
        Dismiss
      </button>
    ) : null}
  </div>
);

