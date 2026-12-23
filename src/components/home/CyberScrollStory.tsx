import React, { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  Clock,
  FlaskConical,
  GraduationCap,
  Play,
  Sparkles,
  Terminal,
  Trophy,
  Users,
} from 'lucide-react';
import { useFeatureControls } from '../../context/FeatureControlContext';
import { computeStoryStage, type CyberStoryState } from '../../lib/domain/cyber-story';
import {
  formatChallengePreview,
  formatCompetitionCountdown,
  mapToCoreCtfCategory,
  normalizeDifficultyTier,
  type NormalizedCompetitionItem,
} from '../../lib/domain/ctf-home';
import type { FeaturedCyberActivity, selectHighlightedLabs } from '../../lib/domain/dashboard-home';
import type { NavSection } from '../../types/kali';
import { ScrollProgressBar } from '../ui/CyberScrollMotion';
import { MagneticButton } from './InteractiveMotionPrimitives';

type HighlightedLabItem = ReturnType<typeof selectHighlightedLabs>[number];

export interface CyberScrollStoryProps {
  featuredActivity: FeaturedCyberActivity | null;
  highlightedLabs: HighlightedLabItem[];
  evolutionStageName: string;
  evolutionStageNumber: number;
  evolutionTotalStages: number;
  evolutionNextStageName: string | null;
  evolutionProgressPct: number;
  evolutionXpNeeded: number;
  liveXp: number;
  coursesCount: number;
  booksCount: number;
  nowMs: number;
  onOpenCompetition: (comp?: NormalizedCompetitionItem, modeOverride?: 'hub' | 'solo' | 'brackets') => void;
  onOpenChallenge: (challengeId: number) => void;
  onNavigate: (section: NavSection) => void;
  onOpenTerminal: () => void;
  onOpenAnalytics: () => void;
}

const CHAPTER_META = [
  { id: 'recon', num: '01', label: 'Compete & Recon', targetProgress: 0.14 },
  { id: 'labs', num: '02', label: 'Hands-on Labs', targetProgress: 0.52 },
  { id: 'mastery', num: '03', label: '3D Analytics & Academy', targetProgress: 0.9 },
] as const;

// Deterministic isometric security topology nodes (normalized 0..1 coordinates)
const TOPOLOGY_NODES = [
  { id: 'edge', label: 'edge-gw', x: 0.14, y: 0.62, ring: 0 },
  { id: 'dns', label: 'dns-01', x: 0.3, y: 0.28, ring: 0 },
  { id: 'dmz', label: 'web-dmz', x: 0.36, y: 0.76, ring: 1 },
  { id: 'core', label: 'kali-core', x: 0.52, y: 0.48, ring: 1 },
  { id: 'ids', label: 'ids-tap', x: 0.66, y: 0.24, ring: 2 },
  { id: 'vault', label: 'vault-db', x: 0.84, y: 0.46, ring: 2 },
  { id: 'pcap', label: 'forensics', x: 0.72, y: 0.78, ring: 2 },
];

const TOPOLOGY_EDGES: ReadonlyArray<[number, number]> = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 3],
  [2, 3],
  [1, 4],
  [3, 4],
  [3, 5],
  [3, 6],
  [4, 5],
  [5, 6],
  [2, 6],
];

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'TBA';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBA';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * High-DPI Canvas visualization driven directly by scroll progress [0..1].
 * - Chapter 01: Network graph forms node-by-node with live packet routing.
 * - Chapter 02: Precision horizontal security scanner sweeps across links, revealing inspection telemetry.
 * - Chapter 03: Nodes interlock into a verified hexagonal defense lattice.
 */
const CyberStoryCanvas: React.FC<{
  progressRef: React.MutableRefObject<number>;
  animate: boolean;
}> = ({ progressRef, animate }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let isDark = document.documentElement.classList.contains('dark');
    let accentColor = '#059669';
    let secondaryColor = '#0891b2';
    let borderColor = '#cbd5e1';
    let mutedColor = '#475569';
    let surfaceColor = '#ffffff';

    const readThemeTokens = () => {
      isDark = document.documentElement.classList.contains('dark');
      const cs = getComputedStyle(document.documentElement);
      accentColor = cs.getPropertyValue('--kali-accent').trim() || (isDark ? '#4bc99a' : '#0c7c5f');
      secondaryColor = cs.getPropertyValue('--kali-secondary').trim() || (isDark ? '#7aa2b8' : '#355f73');
      borderColor = cs.getPropertyValue('--kali-border-strong').trim() || (isDark ? '#363a3e' : '#c8cac3');
      mutedColor = cs.getPropertyValue('--kali-muted').trim() || (isDark ? '#98a09d' : '#555956');
      surfaceColor = cs.getPropertyValue('--kali-surface').trim() || (isDark ? '#151718' : '#ffffff');
    };
    readThemeTokens();

    let width = Math.max(280, host.clientWidth || 520);
    let height = Math.max(240, host.clientHeight || 340);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(280, host.clientWidth || 520);
      height = Math.max(240, host.clientHeight || 340);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();

    const drawFrame = (timeSec: number) => {
      const state: CyberStoryState = computeStoryStage(progressRef.current);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Subtle calibrated architectural grid
      ctx.strokeStyle = isDark ? 'rgba(148, 168, 158, 0.07)' : 'rgba(100, 116, 139, 0.08)';
      ctx.lineWidth = 1;
      const step = 32;
      ctx.beginPath();
      for (let x = step; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = step; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Compute morphed node coordinates: organic network -> crisp symmetric defense lattice
      const cx = width * 0.5;
      const cy = height * 0.5;
      const hexR = Math.min(width, height) * 0.31;
      const coords = TOPOLOGY_NODES.map((n, idx) => {
        const netX = n.x * width;
        const netY = n.y * height;

        // Target hexagonal constellation around central node (index 3)
        let latX = cx;
        let latY = cy;
        if (idx !== 3) {
          const ringIdx = idx < 3 ? idx : idx - 1;
          const angle = (ringIdx / 6) * Math.PI * 2 - Math.PI / 6 + state.latticeLock * 0.25;
          latX = cx + Math.cos(angle) * hexR;
          latY = cy + Math.sin(angle) * hexR;
        }

        const k = state.latticeLock;
        const floatY = animate ? Math.sin(timeSec * 1.4 + idx * 1.1) * 3.5 * (1 - k * 0.7) : 0;
        return {
          x: netX + (latX - netX) * k,
          y: netY + (latY - netY) * k + floatY,
          label: n.label,
          isCore: idx === 3,
        };
      });

      // Stage 3 defensive shield ring behind the constellation
      if (state.latticeLock > 0.02) {
        ctx.save();
        ctx.globalAlpha = state.latticeLock * 0.42;
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.arc(cx, cy, hexR * (0.72 + state.latticeLock * 0.42), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Draw network edges progressively according to networkFormation
      const scanX = width * (0.06 + state.scanSweep * 0.88);
      TOPOLOGY_EDGES.forEach(([aIdx, bIdx], edgeIndex) => {
        const threshold = edgeIndex / TOPOLOGY_EDGES.length;
        const edgeAlpha = Math.max(0, Math.min(1, (state.networkFormation * 1.18 - threshold * 0.65) * 1.8));
        if (edgeAlpha <= 0.02) return;

        const a = coords[aIdx];
        const b = coords[bIdx];
        const midX = (a.x + b.x) * 0.5;
        const scanHighlight =
          state.scanSweep > 0.01 && state.scanSweep < 0.99
            ? Math.max(0, 1 - Math.abs(midX - scanX) / (width * 0.16))
            : 0;

        ctx.save();
        ctx.globalAlpha = edgeAlpha * (0.35 + scanHighlight * 0.55 + state.latticeLock * 0.25);
        ctx.strokeStyle = scanHighlight > 0.35 ? secondaryColor : state.latticeLock > 0.45 ? accentColor : borderColor;
        ctx.lineWidth = 1.15 + scanHighlight * 1.1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + (b.x - a.x) * edgeAlpha, a.y + (b.y - a.y) * edgeAlpha);
        ctx.stroke();

        // Data packet moving along formed edge
        if (edgeAlpha > 0.7) {
          const speed = 0.24 * state.packetSpeed + (edgeIndex % 3) * 0.06;
          const phase = animate ? (timeSec * speed + edgeIndex * 0.19) % 1 : ((edgeIndex * 0.31) % 0.7) + 0.15;
          const px = a.x + (b.x - a.x) * phase;
          const py = a.y + (b.y - a.y) * phase;
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = scanHighlight > 0.35 ? secondaryColor : accentColor;
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      // Stage 2 precision scanning beam
      if (state.scanSweep > 0.01 && state.scanSweep < 0.99) {
        const beamAlpha = Math.sin(state.scanSweep * Math.PI) * 0.85;
        const grad = ctx.createLinearGradient(scanX - 56, 0, scanX + 12, 0);
        grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        grad.addColorStop(0.85, isDark ? 'rgba(92, 184, 138, 0.16)' : 'rgba(5, 150, 105, 0.14)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.save();
        ctx.globalAlpha = beamAlpha;
        ctx.fillStyle = grad;
        ctx.fillRect(scanX - 56, 16, 68, height - 32);

        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(scanX, 18);
        ctx.lineTo(scanX, height - 18);
        ctx.stroke();
        ctx.restore();
      }

      // Draw topology nodes
      coords.forEach((pt, idx) => {
        const nodeThreshold = idx / coords.length;
        const appear = Math.max(0.28, Math.min(1, (state.networkFormation * 1.25 - nodeThreshold * 0.5) * 1.8));
        const distToScan = Math.abs(pt.x - scanX);
        const isScanned = state.scanSweep > 0.02 && state.scanSweep < 0.98 && distToScan < width * 0.1;

        ctx.save();
        ctx.globalAlpha = appear;

        // Outer ring
        const outerR = pt.isCore ? 16 : 9.5;
        ctx.fillStyle = surfaceColor;
        ctx.strokeStyle = isScanned ? secondaryColor : accentColor;
        ctx.lineWidth = pt.isCore || isScanned ? 2 : 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, outerR + (isScanned ? 3 : 0), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner core dot
        ctx.fillStyle = isScanned ? secondaryColor : accentColor;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.isCore ? 5.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Clean technical label
        ctx.fillStyle = mutedColor;
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(pt.label, pt.x, pt.y + outerR + 14);
        ctx.restore();
      });

      // Minimal corner coordinate telemetry reflecting actual scroll chapter phase
      ctx.save();
      ctx.fillStyle = mutedColor;
      ctx.globalAlpha = 0.72;
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      const phaseLabel =
        state.chapterIndex === 0
          ? 'Phase 01 · Topology discovery'
          : state.chapterIndex === 1
            ? 'Phase 02 · Surface inspection'
            : 'Phase 03 · Defensive lock';
      ctx.fillText(phaseLabel, 14, height - 14);
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(state.progress * 100)}%`, width - 14, height - 14);
      ctx.restore();
    };

    const themeObs = new MutationObserver(() => {
      readThemeTokens();
      if (!animate) drawFrame(0);
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-dark-palette'],
    });

    const resizeObs = new ResizeObserver(() => {
      resize();
      if (!animate) drawFrame(0);
    });
    resizeObs.observe(host);

    if (!animate) {
      drawFrame(0);
      return () => {
        themeObs.disconnect();
        resizeObs.disconnect();
      };
    }

    let rafId = 0;
    let visible = true;
    const start = performance.now();

    const loop = (now: number) => {
      if (!visible) return;
      drawFrame((now - start) / 1000);
      rafId = requestAnimationFrame(loop);
    };

    const visObs = new IntersectionObserver(
      (entries) => {
        const nextVis = entries.some((e) => e.isIntersecting);
        if (nextVis && !visible) {
          visible = true;
          rafId = requestAnimationFrame(loop);
        } else if (!nextVis && visible) {
          visible = false;
          cancelAnimationFrame(rafId);
        }
      },
      { threshold: 0.05 },
    );
    visObs.observe(host);
    rafId = requestAnimationFrame(loop);

    return () => {
      visible = false;
      cancelAnimationFrame(rafId);
      visObs.disconnect();
      themeObs.disconnect();
      resizeObs.disconnect();
    };
  }, [animate, progressRef]);

  return (
    <div
      ref={hostRef}
      data-testid="cyber-story-canvas-host"
      className="relative h-[260px] sm:h-[310px] lg:h-[360px] w-full overflow-hidden rounded-[2px] border border-kali-border bg-kali-inset"
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
    </div>
  );
};

export const CyberScrollStory: React.FC<CyberScrollStoryProps> = ({
  featuredActivity,
  highlightedLabs,
  evolutionStageName,
  evolutionStageNumber,
  evolutionTotalStages,
  evolutionNextStageName,
  evolutionProgressPct,
  evolutionXpNeeded,
  liveXp,
  coursesCount,
  booksCount,
  nowMs,
  onOpenCompetition,
  onOpenChallenge,
  onNavigate,
  onOpenTerminal,
  onOpenAnalytics,
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<number>(0.14);
  const manualJumpUntilRef = useRef<number>(0);
  const [activeChapter, setActiveChapter] = useState<0 | 1 | 2>(0);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  const enableScrollPin = !reducedMotion && isFeatureEnabled('animationSystem') && isDesktop;

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    mass: 0.35,
  });

  useEffect(() => {
    if (!enableScrollPin) {
      progressRef.current = CHAPTER_META[activeChapter].targetProgress;
    }
  }, [enableScrollPin, activeChapter]);

  useEffect(() => {
    if (!enableScrollPin) return;
    const unsub = smoothProgress.on('change', (val) => {
      if (Date.now() < manualJumpUntilRef.current) return;
      progressRef.current = val;
      const next = computeStoryStage(val).chapterIndex;
      setActiveChapter((prev) => (prev === next ? prev : next));
    });
    return () => unsub();
  }, [enableScrollPin, smoothProgress]);

  const jumpToChapter = (idx: 0 | 1 | 2) => {
    manualJumpUntilRef.current = Date.now() + 950;
    setActiveChapter(idx);
    progressRef.current = CHAPTER_META[idx].targetProgress;
    if (enableScrollPin && trackRef.current) {
      const rect = trackRef.current.getBoundingClientRect();
      const absTop = rect.top + window.scrollY;
      const scrollable = Math.max(0, trackRef.current.offsetHeight - window.innerHeight);
      const targetY = absTop + scrollable * CHAPTER_META[idx].targetProgress;
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  };

  return (
    <section
      ref={trackRef}
      data-testid="cyber-scroll-story"
      data-active-chapter={activeChapter}
      aria-label="Interactive cybersecurity workflow"
      className={enableScrollPin ? 'relative lg:h-[225vh]' : 'relative'}
    >
      <div
        className={
          enableScrollPin
            ? 'lg:sticky lg:top-20 border border-kali-border bg-kali-surface p-6 sm:p-8'
            : 'border border-kali-border bg-kali-surface p-6 sm:p-8'
        }
      >
        {/* Top chapter rail with scroll-scrubbed progress hairline */}
        <div className="relative flex flex-wrap items-end justify-between gap-4 pb-5 mb-7 border-b border-kali-border">
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-kali-accent font-medium">
              Interactive Workflow
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-kali-text leading-tight">
              From Recon to Mastery
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Cybersecurity workflow stages"
            className="flex flex-wrap items-center gap-1"
          >
            {CHAPTER_META.map((ch, idx) => {
              const isActive = activeChapter === idx;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`story-tab-${ch.id}`}
                  onClick={() => jumpToChapter(idx as 0 | 1 | 2)}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'border-kali-accent bg-kali-accent text-kali-accent-ink font-semibold'
                      : 'border-kali-border bg-kali-bg text-kali-muted hover:text-kali-text hover:border-kali-border-strong'
                  }`}
                >
                  <span className="text-[10px] opacity-80">{ch.num}</span>
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] overflow-hidden"
          >
            {enableScrollPin ? (
              <motion.div
                style={{ scaleX: smoothProgress }}
                className="h-full w-full origin-left bg-kali-accent"
              />
            ) : (
              <div
                className="h-full origin-left bg-kali-accent transition-all duration-300"
                style={{ width: `${((activeChapter + 1) / CHAPTER_META.length) * 100}%` }}
              />
            )}
          </div>
        </div>

        {/* Main split stage: Scroll-synced Visual Canvas + Live Platform Chapter Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Left 6 cols: Scroll-Driven Network / Scan / Lattice Canvas */}
          <div className="lg:col-span-6">
            <CyberStoryCanvas
              progressRef={progressRef}
              animate={!reducedMotion && isFeatureEnabled('animationSystem')}
            />
          </div>

          {/* Right 6 cols: Synchronized Real Platform Content */}
          <div className="lg:col-span-6 min-h-[290px] flex flex-col justify-center">
              {activeChapter === 0 && (
                <motion.div
                  key="chapter-recon"
                  data-testid="story-panel-recon"
                  initial={reducedMotion ? false : { opacity: 0.92, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  {featuredActivity?.kind === 'competition' ? (() => {
                    const comp = featuredActivity.competition;
                    const isLive = comp.phase === 'live';
                    const countdown = isLive
                      ? formatCompetitionCountdown(comp.endsAt, nowMs)
                      : formatCompetitionCountdown(comp.startsAt, nowMs);
                    return (
                      <>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-kali-muted">
                          <span className="font-semibold text-kali-accent uppercase tracking-[0.08em]">
                            {featuredActivity.badge}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{comp.modeLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{comp.registrationStatus}</span>
                        </div>
                        <h3 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.025em] text-kali-text leading-tight">
                          {comp.name}
                        </h3>
                        {comp.description && (
                          <p className="text-sm text-kali-muted leading-relaxed line-clamp-3">
                            {comp.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs text-kali-muted tabular-nums">
                          {countdown ? (
                            <span className="inline-flex items-center gap-1.5 text-kali-accent font-semibold">
                              <Clock className="h-3.5 w-3.5" />
                              {isLive ? `Ends in ${countdown}` : `Starts in ${countdown}`}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5" />
                              {formatShortDate(comp.startsAt)}
                            </span>
                          )}
                          {comp.capacityLabel && (
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5" />
                              {comp.capacityLabel}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 pt-2">
                          <MagneticButton
                            type="button"
                            onClick={() => onOpenCompetition(comp, comp.kind === 'solo' ? 'solo' : 'brackets')}
                            className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-kali-accent px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-accent-ink hover:bg-kali-accent-hover whitespace-nowrap min-h-[42px] cursor-pointer"
                          >
                            <Trophy className="h-3.5 w-3.5 shrink-0" />
                            {comp.isRegistered ? 'Enter Competition' : 'Join Competition'}
                          </MagneticButton>
                          <button
                            type="button"
                            onClick={() => onOpenCompetition(undefined, 'hub')}
                            className="inline-flex items-center gap-1.5 rounded-[2px] border border-kali-border-strong bg-kali-bg px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-text hover:bg-kali-elevated transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
                          >
                            All Competitions
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    );
                  })() : featuredActivity?.kind === 'ctf' ? (() => {
                    const ch = featuredActivity.challenge;
                    const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
                    const tier = normalizeDifficultyTier(ch.difficulty);
                    const xpReward = ch.netPotentialPoints ?? ch.currentPoints;
                    return (
                      <>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-kali-muted">
                          <span className="font-semibold text-kali-accent uppercase tracking-[0.08em]">
                            {featuredActivity.badge}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{coreCat}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tier}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-kali-accent tabular-nums">
                            +{xpReward} XP
                          </span>
                        </div>
                        <h3 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.025em] text-kali-text leading-tight">
                          {ch.title}
                        </h3>
                        <p className="text-sm text-kali-muted leading-relaxed line-clamp-3">
                          {formatChallengePreview(ch.description)}
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5 pt-2">
                          <MagneticButton
                            type="button"
                            onClick={() => onOpenChallenge(ch.id)}
                            className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-kali-accent px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-accent-ink hover:bg-kali-accent-hover whitespace-nowrap min-h-[42px] cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5 shrink-0" />
                            Solve Challenge
                          </MagneticButton>
                          <button
                            type="button"
                            onClick={() => onOpenCompetition(undefined, 'hub')}
                            className="inline-flex items-center gap-1.5 rounded-[2px] border border-kali-border-strong bg-kali-bg px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-text hover:bg-kali-elevated transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
                          >
                            Competitions Hub
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    );
                  })() : (
                    <>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-accent">
                        Live Cyber Arena
                      </p>
                      <h3 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.025em] text-kali-text">
                        Real Capture The Flag &amp; Tournaments
                      </h3>
                      <p className="text-sm text-kali-muted leading-relaxed">
                        Test reconnaissance, packet inspection, and exploit development against real scored targets.
                      </p>
                      <div className="pt-2">
                        <MagneticButton
                          type="button"
                          onClick={() => onNavigate('ctf')}
                          className="inline-flex items-center gap-2 rounded-[2px] bg-kali-accent px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-accent-ink hover:bg-kali-accent-hover cursor-pointer"
                        >
                          Open CTF Board
                          <ArrowRight className="h-3.5 w-3.5" />
                        </MagneticButton>
                      </div>
                    </>
                  )}
                </motion.div>
              )}

              {activeChapter === 1 && (
                <motion.div
                  key="chapter-labs"
                  data-testid="story-panel-labs"
                  initial={reducedMotion ? false : { opacity: 0.92, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-accent">
                      Hands-on Environments
                    </p>
                    <h3 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.025em] text-kali-text">
                      Interactive Labs &amp; Kali Terminal
                    </h3>
                    <p className="text-sm text-kali-muted">
                      Run guided security triage and Linux exercises directly inside your workspace.
                    </p>
                  </div>

                  {highlightedLabs.length > 0 && (
                    <div className="divide-y divide-kali-border border-y border-kali-border">
                      {highlightedLabs.slice(0, 2).map((lab) => (
                        <button
                          key={lab.id}
                          type="button"
                          onClick={() => onNavigate('labs')}
                          className="group flex w-full items-center justify-between gap-3 py-3.5 text-left hover:text-kali-accent transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-kali-muted">
                              <span className="font-medium text-kali-text">
                                {lab.category}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{lab.difficulty}</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-kali-accent font-medium">
                                {lab.envStatus.label}
                              </span>
                            </div>
                            <div className="font-display text-sm font-semibold text-kali-text truncate group-hover:text-kali-accent transition-colors">
                              {lab.title}
                            </div>
                          </div>
                          <span className="font-mono text-xs font-medium text-kali-accent shrink-0 tabular-nums">
                            +{lab.xpReward} XP
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <MagneticButton
                      type="button"
                      onClick={() => onNavigate('labs')}
                      className="inline-flex items-center gap-2 rounded-[2px] bg-kali-accent px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-accent-ink hover:bg-kali-accent-hover whitespace-nowrap min-h-[42px] cursor-pointer"
                    >
                      <FlaskConical className="h-3.5 w-3.5 shrink-0" />
                      Browse Practice Labs
                    </MagneticButton>
                    <button
                      type="button"
                      onClick={onOpenTerminal}
                      className="inline-flex items-center gap-2 rounded-[2px] border border-kali-border-strong bg-kali-bg px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-text hover:bg-kali-elevated transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
                    >
                      <Terminal className="h-3.5 w-3.5 text-kali-accent shrink-0" />
                      Launch Terminal
                    </button>
                  </div>
                </motion.div>
              )}

              {activeChapter === 2 && (
                <motion.div
                  key="chapter-mastery"
                  data-testid="story-panel-mastery"
                  initial={reducedMotion ? false : { opacity: 0.92, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-accent">
                        3D Progress &amp; Analytics · Tier {evolutionStageNumber} of {evolutionTotalStages}
                      </p>
                      <h3 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-[-0.025em] text-kali-text">
                        {evolutionStageName}
                      </h3>
                      <p className="text-sm text-kali-muted">
                        Explore interactive 3D visualizations of your verified XP growth, 10-domain skill radar, lab completions, CTF accuracy, and study streaks.
                      </p>
                    </div>
                    <Sparkles className="h-5 w-5 text-kali-accent shrink-0 mt-1" />
                  </div>

                  <div className="space-y-2 border-y border-kali-border py-4">
                    <div className="flex items-center justify-between font-mono text-[11px] text-kali-muted">
                      <span>
                        {evolutionNextStageName ? `Next tier: ${evolutionNextStageName}` : 'Maximum progression tier reached'}
                      </span>
                      <span className="tabular-nums text-kali-text font-medium">
                        {liveXp.toLocaleString()} XP
                      </span>
                    </div>
                    <ScrollProgressBar
                      percent={evolutionProgressPct}
                      label="Operator progression progress"
                      tone="accent"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <MagneticButton
                      type="button"
                      data-testid="home-open-3d-analytics"
                      onClick={onOpenAnalytics}
                      className="inline-flex items-center gap-2 rounded-[2px] bg-kali-accent px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-accent-ink hover:bg-kali-accent-hover whitespace-nowrap min-h-[42px] cursor-pointer"
                    >
                      Open 3D Analytics
                      <ArrowRight className="h-3.5 w-3.5" />
                    </MagneticButton>
                    <button
                      type="button"
                      onClick={() => onNavigate('academy')}
                      className="inline-flex items-center gap-2 rounded-[2px] border border-kali-border-strong bg-kali-bg px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-kali-text hover:bg-kali-elevated transition-colors whitespace-nowrap min-h-[42px] cursor-pointer"
                    >
                      <GraduationCap className="h-3.5 w-3.5 text-kali-accent shrink-0" />
                      Academy ({coursesCount}) &amp; Books ({booksCount})
                    </button>
                  </div>
                </motion.div>
              )}
          </div>
        </div>
      </div>
    </section>
  );
};
