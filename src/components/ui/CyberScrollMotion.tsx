import React, { useEffect, useRef, useState } from 'react';
import { useFeatureControls } from '../../context/FeatureControlContext';

export type ScrollRevealVariant = 'fade-up' | 'slide-left' | 'scale-subtle' | 'mask-reveal';

interface ScrollRevealProps {
  children: React.ReactNode;
  variant?: ScrollRevealVariant;
  delayMs?: number;
  className?: string;
  as?: 'div' | 'section' | 'article';
  immediate?: boolean;
}

/**
 * Lightweight, GPU-composited IntersectionObserver reveal component.
 * Automatically degrades cleanly when `prefers-reduced-motion` or the
 * Super Admin `animationSystem` kill-switch is active.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  variant = 'fade-up',
  delayMs = 0,
  className = '',
  as = 'div',
  immediate = false,
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const motionDisabled = immediate || reducedMotion || !isFeatureEnabled('animationSystem');
  const [visible, setVisible] = useState<boolean>(motionDisabled);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (motionDisabled) {
      setVisible(true);
      return;
    }

    const node = ref.current;
    if (!node) {
      setVisible(true);
      return;
    }

    // Elements already in viewport on mount reveal smoothly right away
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
      setVisible(true);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.06,
        rootMargin: '0px 0px -36px 0px',
      },
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
    };
  }, [motionDisabled]);

  const Component = as;
  const style =
    !motionDisabled && delayMs > 0
      ? ({ transitionDelay: `${Math.min(delayMs, 360)}ms` } as React.CSSProperties)
      : undefined;

  return (
    <Component
      ref={ref as React.RefObject<HTMLDivElement>}
      data-variant={variant}
      data-visible={visible ? 'true' : 'false'}
      style={style}
      className={`${motionDisabled ? '' : 'kali-scroll-reveal'} ${className}`.trim()}
    >
      {children}
    </Component>
  );
};

interface ScrollProgressBarProps {
  percent: number;
  label: string;
  tone?: 'accent' | 'emerald' | 'amber' | 'violet';
  heightClass?: string;
  className?: string;
}

const TONE_FILL_CLASSES: Record<NonNullable<ScrollProgressBarProps['tone']>, string> = {
  accent: 'bg-emerald-600 dark:bg-kali-accent',
  emerald: 'bg-emerald-600 dark:bg-kali-accent',
  amber: 'bg-amber-500 dark:bg-amber-400',
  violet: 'bg-violet-500 dark:bg-violet-400',
};

/**
 * Viewport-triggered progress bar animated via GPU-only `transform: scaleX(...)`
 * rather than layout-triggering width transitions.
 */
export const ScrollProgressBar: React.FC<ScrollProgressBarProps> = ({
  percent,
  label,
  tone = 'accent',
  heightClass = 'h-1.5',
  className = '',
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const safePercent = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const animate = !reducedMotion && isFeatureEnabled('animationSystem') && isFeatureEnabled('animatedCharts');
  const [entered, setEntered] = useState<boolean>(!animate);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!animate) {
      setEntered(true);
      return;
    }

    const node = trackRef.current;
    if (!node) {
      setEntered(true);
      return;
    }

    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
      const raf = requestAnimationFrame(() => setEntered(true));
      return () => cancelAnimationFrame(raf);
    }

    if (typeof IntersectionObserver === 'undefined') {
      setEntered(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [animate]);

  const scale = entered ? safePercent / 100 : 0;

  return (
    <div
      ref={trackRef}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safePercent)}
      className={`w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800/90 ${heightClass} ${className}`.trim()}
    >
      <div
        className={`h-full w-full origin-left rounded-full ${TONE_FILL_CLASSES[tone]} ${
          animate ? 'transition-transform duration-700 ease-out will-change-transform' : ''
        }`}
        style={{ transform: `scaleX(${scale})` }}
      />
    </div>
  );
};

interface ScrollCountUpProps {
  value: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
  formatter?: (val: number) => string;
}

/**
 * Subtle viewport-triggered numeric count-up with tabular numerals.
 * Immediately displays the exact value when reduced motion or stats animations are off.
 */
export const ScrollCountUp: React.FC<ScrollCountUpProps> = ({
  value,
  prefix = '',
  suffix = '',
  durationMs = 540,
  className = '',
  formatter = (n) => Math.round(n).toLocaleString(),
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const safeValue = Number.isFinite(value) ? value : 0;
  const shouldAnimate =
    !reducedMotion && isFeatureEnabled('animationSystem') && isFeatureEnabled('animatedDashboardStats');
  const [displayValue, setDisplayValue] = useState<number>(safeValue);
  const hasAnimatedRef = useRef<boolean>(false);
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!shouldAnimate || safeValue === 0) {
      setDisplayValue(safeValue);
      return;
    }

    const node = spanRef.current;
    if (!node) {
      setDisplayValue(safeValue);
      return;
    }

    let rafId = 0;

    const runAnimation = () => {
      if (hasAnimatedRef.current) {
        setDisplayValue(safeValue);
        return;
      }
      hasAnimatedRef.current = true;
      const start = performance.now();
      const startVal = 0;

      const tick = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / durationMs);
        // Smooth easeOutCubic
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplayValue(startVal + (safeValue - startVal) * eased);
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setDisplayValue(safeValue);
        }
      };

      rafId = requestAnimationFrame(tick);
    };

    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.98 && rect.bottom > 0) {
      runAnimation();
      return () => cancelAnimationFrame(rafId);
    }

    if (typeof IntersectionObserver === 'undefined') {
      setDisplayValue(safeValue);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          runAnimation();
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [safeValue, shouldAnimate, durationMs]);

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`.trim()}>
      {prefix}
      {formatter(displayValue)}
      {suffix}
    </span>
  );
};

interface CyberParallaxStageProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Lightweight scroll-depth stage that updates a single CSS variable `--cyber-scroll-y`
 * via requestAnimationFrame (zero React re-renders during scroll) to move restrained
 * architectural background layers at gentle parallax offsets.
 */
export const CyberParallaxStage: React.FC<CyberParallaxStageProps> = ({
  children,
  className = '',
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const enableParallax =
    !reducedMotion &&
    isFeatureEnabled('animationSystem') &&
    isFeatureEnabled('backgroundNetworkEffects');

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !enableParallax) {
      if (el) el.style.setProperty('--cyber-scroll-y', '0px');
      return;
    }

    let rafId = 0;
    const updateScrollVar = () => {
      rafId = 0;
      const y = Math.min(window.scrollY || 0, 1400);
      el.style.setProperty('--cyber-scroll-y', `${y.toFixed(1)}px`);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateScrollVar);
      }
    };

    updateScrollVar();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [enableParallax]);

  return (
    <div ref={stageRef} className={`relative overflow-x-clip ${className}`.trim()}>
      {/* Subtle architectural parallax backdrop (GPU translate3d, pointer-events-none) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden opacity-0 dark:opacity-100"
      >
        <div
          className="absolute -inset-x-10 -top-24 h-[680px] will-change-transform"
          style={{
            transform: enableParallax
              ? 'translate3d(0, calc(var(--cyber-scroll-y, 0px) * -0.07), 0)'
              : undefined,
            backgroundImage:
              'radial-gradient(ellipse 68% 46% at 50% 0%, rgba(16, 185, 129, 0.06), transparent 72%), linear-gradient(to right, rgba(148, 163, 184, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.04) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 44px 44px, 44px 44px',
          }}
        />
      </div>
      {children}
    </div>
  );
};

/**
 * Restrained dark-mode & command-surface network topology SVG with subtle animated
 * packet paths and authentic Kali/Linux command motifs. Never uses Matrix rain or
 * fake telemetry tickers.
 */
export const CyberTopologyBackdrop: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const animatePackets =
    !reducedMotion &&
    isFeatureEnabled('animationSystem') &&
    isFeatureEnabled('backgroundNetworkEffects');

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] select-none ${className}`.trim()}
    >
      {/* Subtle architectural coordinate grid */}
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148, 163, 184, 0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.16) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
          maskImage: 'radial-gradient(ellipse 85% 85% at 75% 30%, black 20%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 85% 85% at 75% 30%, black 20%, transparent 100%)',
        }}
      />

      {/* Subtle architectural vignette harmonized with original theme */}
      <div
        className="absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-15 dark:opacity-20 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(16, 185, 129, 0.28) 0%, rgba(8, 145, 178, 0.08) 55%, transparent 75%)',
        }}
      />

      {/* Connected network topology SVG (hidden on narrow mobile to keep hero typography crystal clear) */}
      <svg
        viewBox="0 0 680 280"
        fill="none"
        preserveAspectRatio="xMaxYMid slice"
        className="hidden md:block absolute right-0 top-0 h-full w-full max-w-[680px] opacity-[0.22] dark:opacity-[0.28]"
      >
        {/* Base connection lines */}
        <path
          d="M92 212 L236 146 L404 176 L588 78"
          stroke="rgba(100, 116, 139, 0.3)"
          strokeWidth="1"
        />
        <path
          d="M236 146 L354 64 L588 78"
          stroke="rgba(100, 116, 139, 0.24)"
          strokeWidth="1"
        />
        <path
          d="M404 176 L532 228"
          stroke="rgba(100, 116, 139, 0.22)"
          strokeWidth="1"
        />

        {/* Subtle animated packet trace paths */}
        <path
          d="M92 212 L236 146 L404 176 L588 78"
          stroke="rgba(16, 185, 129, 0.6)"
          strokeWidth="1.3"
          className={animatePackets ? 'kali-packet-trace' : undefined}
          strokeDasharray="6 18"
        />
        <path
          d="M236 146 L354 64 L588 78"
          stroke="rgba(8, 145, 178, 0.45)"
          strokeWidth="1.1"
          className={animatePackets ? 'kali-packet-trace' : undefined}
          strokeDasharray="4 22"
          style={animatePackets ? { animationDuration: '12s' } : undefined}
        />

        {/* Topology nodes */}
        {[
          { cx: 92, cy: 212, label: 'kali-node' },
          { cx: 236, cy: 146, label: 'edge-fw' },
          { cx: 354, cy: 64, label: 'dns-resolver' },
          { cx: 404, cy: 176, label: 'web-dmz' },
          { cx: 588, cy: 78, label: 'vault-db' },
          { cx: 532, cy: 228, label: 'pcap-sink' },
        ].map((node) => (
          <g key={node.label}>
            <circle cx={node.cx} cy={node.cy} r="6.5" fill="var(--kali-surface)" stroke="rgba(16, 185, 129, 0.45)" strokeWidth="1" />
            <circle cx={node.cx} cy={node.cy} r="2.2" fill="var(--kali-accent)" />
            <text
              x={node.cx + 11}
              y={node.cy + 3}
              fill="var(--kali-muted)"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {node.label}
            </text>
          </g>
        ))}
      </svg>

      {/* Subtle authentic Kali command strip at bottom-right corner */}
      <div className="hidden lg:flex items-center gap-5 absolute bottom-3 right-5 font-mono text-[10px] tracking-wide text-slate-500/45 dark:text-slate-400/45">
        <span>$ nmap -sV --open 10.10.24.0/24</span>
        <span>$ ss -tulpn</span>
        <span>$ sha256sum capture.pcap</span>
      </div>
    </div>
  );
};

interface CyberSectionDividerProps {
  label?: string;
  className?: string;
}

/**
 * Scroll-triggered horizontal hairline divider with quiet endpoint nodes.
 */
export const CyberSectionDivider: React.FC<CyberSectionDividerProps> = ({
  label,
  className = '',
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const motionDisabled = reducedMotion || !isFeatureEnabled('animationSystem');
  const [visible, setVisible] = useState<boolean>(motionDisabled);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (motionDisabled) {
      setVisible(true);
      return;
    }
    const node = ref.current;
    if (!node) {
      setVisible(true);
      return;
    }
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      setVisible(true);
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [motionDisabled]);

  return (
    <div ref={ref} className={`flex items-center gap-3 ${className}`.trim()} aria-hidden="true">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600/60 dark:bg-kali-accent/60" />
      {label ? (
        <span className="shrink-0 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          {label}
        </span>
      ) : null}
      <div className="relative h-px flex-1 overflow-hidden bg-slate-200/80 dark:bg-kali-border">
        <div
          data-visible={visible ? 'true' : 'false'}
          className="kali-cyber-divider-line h-full w-full bg-gradient-to-r from-emerald-600/55 via-emerald-500/25 to-transparent dark:from-kali-accent/55 dark:via-emerald-400/20 to-transparent"
        />
      </div>
      <span className="h-1 w-1 shrink-0 rounded-full bg-slate-300 dark:bg-kali-border-strong" />
    </div>
  );
};
