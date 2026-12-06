import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  Box,
  ArrowRight,
  BookOpen,
} from 'lucide-react';
import { HARDWARE_DEVICES } from '../../lib/domain/hardware-catalog';
import type {
  HardwareDeviceProfile,
  HardwareModelId,
} from '../../lib/domain/hardware-devices';
import { Hardware3DPreview } from './Hardware3DPreview';
import { HardwareExploreModal } from './HardwareExploreModal';

interface HardwareDashboardCarouselProps {
  onOpenDevice: (slug: HardwareModelId) => void;
  onExploreAll: () => void;
}

function getDifficultyClasses(difficulty: HardwareDeviceProfile['difficulty']): string {
  switch (difficulty) {
    case 'Beginner':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'Intermediate':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-400';
    case 'Advanced':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400';
  }
}

export function HardwareDashboardCarousel({
  onOpenDevice,
  onExploreAll,
}: HardwareDashboardCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [exploreDevice, setExploreDevice] = useState<HardwareDeviceProfile | null>(null);

  const updateScrollButtons = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateScrollButtons, { passive: true });
    window.addEventListener('resize', updateScrollButtons);
    return () => {
      el.removeEventListener('scroll', updateScrollButtons);
      window.removeEventListener('resize', updateScrollButtons);
    };
  }, [updateScrollButtons]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(320, Math.floor(el.clientWidth * 0.78));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <section
      aria-labelledby="dashboard-hardware-heading"
      data-testid="hardware-dashboard-carousel"
      className="space-y-4"
    >
      {/* Compact section header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-kali-accent" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-kali-accent">
              Interactive 3D Hardware Lab · 20 Devices
            </span>
          </div>
          <h2
            id="dashboard-hardware-heading"
            className="mt-1 text-xl font-bold tracking-tight text-kali-text sm:text-2xl"
          >
            Cybersecurity Hardware
          </h2>
          <p className="mt-0.5 text-sm text-kali-muted">
            Inspect original 3D models of real RF, RFID, USB, bus-protocol, and embedded security hardware.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              disabled={!canScrollLeft}
              aria-label="Scroll hardware devices left"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-kali-border bg-kali-surface text-kali-text transition-colors hover:border-kali-border-strong hover:bg-kali-elevated disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              disabled={!canScrollRight}
              aria-label="Scroll hardware devices right"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-kali-border bg-kali-surface text-kali-text transition-colors hover:border-kali-border-strong hover:bg-kali-elevated disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={onExploreAll}
            data-testid="hardware-explore-all-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-kali-border bg-kali-surface px-3 py-1.5 text-xs font-semibold text-kali-text transition-colors hover:border-kali-accent/50 hover:text-kali-accent"
          >
            Explore All 20
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Horizontal scrollable carousel strip */}
      <div
        ref={scrollerRef}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 pt-0.5 [scrollbar-width:thin]"
      >
        {HARDWARE_DEVICES.map((device) => (
          <article
            key={device.id}
            data-testid={`hardware-carousel-card-${device.id}`}
            className="group flex w-[285px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-kali-border bg-kali-surface p-3.5 transition-colors hover:border-kali-border-strong sm:w-[300px]"
          >
            {/* Interactive 3D Thumbnail Preview */}
            <button
              type="button"
              onClick={() => setExploreDevice(device)}
              aria-label={`Open interactive 3D inspector for ${device.name}`}
              className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-accent rounded-xl"
            >
              <Hardware3DPreview
                modelId={device.id}
                deviceName={device.name}
                className="h-[152px] w-full"
              />
            </button>

            {/* Metadata row */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="truncate font-mono text-[10px] font-semibold uppercase tracking-wider text-kali-muted">
                {device.category}
              </span>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${getDifficultyClasses(device.difficulty)}`}
              >
                {device.difficulty}
              </span>
            </div>

            {/* Name & Model */}
            <h3 className="mt-1.5 text-base font-bold leading-snug text-kali-text">
              {device.name}
            </h3>
            <p className="font-mono text-[11px] text-kali-muted truncate">
              {device.manufacturer} · {device.modelVersion}
            </p>

            {/* Short description */}
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-kali-muted">
              {device.shortDescription}
            </p>

            {/* Key function highlights */}
            <div className="mt-2.5 flex flex-wrap gap-1">
              {device.carouselHighlights.slice(0, 3).map((item) => (
                <span
                  key={item}
                  className="rounded border border-kali-border bg-kali-elevated/70 px-1.5 py-0.5 font-mono text-[10px] text-kali-text"
                >
                  {item}
                </span>
              ))}
            </div>

            {/* Action buttons: Explore 3D + Read More */}
            <div className="mt-auto grid grid-cols-2 gap-2 pt-3.5">
              <button
                type="button"
                data-testid={`carousel-explore3d-${device.id}`}
                onClick={() => setExploreDevice(device)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-kali-border bg-kali-elevated px-2.5 py-2 text-xs font-semibold text-kali-text transition-colors hover:border-kali-accent/50 hover:text-kali-accent"
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                Explore 3D
              </button>
              <button
                type="button"
                data-testid={`carousel-readmore-${device.id}`}
                onClick={() => onOpenDevice(device.slug)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-kali-accent px-2.5 py-2 text-xs font-semibold text-kali-accent-ink transition-colors hover:bg-kali-accent-hover"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Read More
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Quick Interactive 3D Modal */}
      <HardwareExploreModal
        device={exploreDevice}
        onClose={() => setExploreDevice(null)}
        onReadMore={onOpenDevice}
      />
    </section>
  );
}
