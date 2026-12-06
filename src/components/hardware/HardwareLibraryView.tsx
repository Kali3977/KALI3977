import React, { useMemo, useState } from 'react';
import {
  Search,
  Cpu,
  Box,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Clock,
  GraduationCap,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { HARDWARE_DEVICES } from '../../lib/domain/hardware-catalog';
import {
  HARDWARE_CATEGORIES,
  HARDWARE_DIFFICULTIES,
  filterHardwareDevices,
  readRecentHardwareIds,
  readSavedHardwareIds,
  writeSavedHardwareIds,
  type HardwareCategory,
  type HardwareCollectionFilter,
  type HardwareDeviceProfile,
  type HardwareDifficulty,
  type HardwareModelId,
} from '../../lib/domain/hardware-devices';
import { Hardware3DPreview } from './Hardware3DPreview';
import { HardwareExploreModal } from './HardwareExploreModal';
import { EducationalDisclaimerBanner } from './EducationalDisclaimerBanner';

interface HardwareLibraryViewProps {
  onSelectDevice: (slug: HardwareModelId) => void;
}

function getDifficultyClasses(difficulty: HardwareDifficulty): string {
  switch (difficulty) {
    case 'Beginner':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'Intermediate':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-400';
    case 'Advanced':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400';
  }
}

export function HardwareLibraryView({ onSelectDevice }: HardwareLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HardwareCategory | 'All'>('All');
  const [difficulty, setDifficulty] = useState<HardwareDifficulty | 'All'>('All');
  const [collection, setCollection] = useState<HardwareCollectionFilter>('all');
  const [savedIds, setSavedIds] = useState<HardwareModelId[]>(() => readSavedHardwareIds());
  const [recentIds] = useState<HardwareModelId[]>(() => readRecentHardwareIds());
  const [exploreDevice, setExploreDevice] = useState<HardwareDeviceProfile | null>(null);

  const toggleSave = (slug: HardwareModelId) => {
    setSavedIds((prev) => {
      const next = prev.includes(slug) ? prev.filter((id) => id !== slug) : [...prev, slug];
      writeSavedHardwareIds(next);
      return next;
    });
  };

  const filteredDevices = useMemo(
    () =>
      filterHardwareDevices(HARDWARE_DEVICES, {
        query,
        category,
        difficulty,
        collection,
        savedIds,
        recentIds,
      }),
    [query, category, difficulty, collection, savedIds, recentIds],
  );

  const beginnerCount = useMemo(
    () => HARDWARE_DEVICES.filter((d) => d.difficulty === 'Beginner').length,
    [],
  );
  const advancedCount = useMemo(
    () => HARDWARE_DEVICES.filter((d) => d.difficulty === 'Advanced').length,
    [],
  );

  const hasActiveFilters =
    query.trim() !== '' || category !== 'All' || difficulty !== 'All' || collection !== 'all';

  const resetFilters = () => {
    setQuery('');
    setCategory('All');
    setDifficulty('All');
    setCollection('all');
  };

  const collections: {
    id: HardwareCollectionFilter;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'all', label: 'All 20 Devices', count: HARDWARE_DEVICES.length, icon: Cpu },
    { id: 'beginner', label: 'Beginner-Friendly', count: beginnerCount, icon: GraduationCap },
    { id: 'advanced', label: 'Advanced Hardware', count: advancedCount, icon: Shield },
    { id: 'recent', label: 'Recently Viewed', count: recentIds.length, icon: Clock },
    { id: 'saved', label: 'Saved Devices', count: savedIds.length, icon: Bookmark },
  ];

  return (
    <div data-testid="hardware-library-view" className="mx-auto max-w-7xl space-y-6 pb-12">
      {/* Page Hero Header */}
      <header className="rounded-2xl border border-kali-border bg-kali-surface p-6 sm:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-kali-accent">
              <Cpu className="h-4 w-4" aria-hidden="true" />
              KALI3977 Physical Security Hardware Exhibition
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-kali-text sm:text-3xl">
              Cybersecurity Hardware Library
            </h1>
            <p className="text-sm leading-relaxed text-kali-muted sm:text-base">
              Explore 20 real-world physical cybersecurity devices with original interactive 3D models,
              verified engineering specifications, architecture diagrams, open-source software ecosystems,
              and safe educational lab exercises.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:shrink-0">
            <div className="rounded-xl border border-kali-border bg-kali-elevated/60 px-3.5 py-2.5 text-center">
              <p className="font-mono text-lg font-bold text-kali-text">20</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-kali-muted">
                3D Devices
              </p>
            </div>
            <div className="rounded-xl border border-kali-border bg-kali-elevated/60 px-3.5 py-2.5 text-center">
              <p className="font-mono text-lg font-bold text-kali-text">8</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-kali-muted">
                Disciplines
              </p>
            </div>
            <div className="rounded-xl border border-kali-border bg-kali-elevated/60 px-3.5 py-2.5 text-center">
              <p className="font-mono text-lg font-bold text-kali-accent">{savedIds.length}</p>
              <p className="font-mono text-[10px] uppercase tracking-wider text-kali-muted">
                Saved
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Mandatory Educational & Authorized Use Disclaimer */}
      <EducationalDisclaimerBanner variant="full" />

      {/* Collections + Search + Filters Panel */}
      <section
        aria-label="Filter cybersecurity hardware devices"
        className="space-y-4 rounded-2xl border border-kali-border bg-kali-surface p-4 sm:p-5"
      >
        {/* Curated Collections Row */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Hardware collections">
          {collections.map((item) => {
            const Icon = item.icon;
            const active = collection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`hardware-collection-${item.id}`}
                onClick={() => setCollection(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-kali-accent bg-kali-accent text-kali-accent-ink'
                    : 'border-kali-border bg-kali-elevated/60 text-kali-muted hover:border-kali-border-strong hover:text-kali-text'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                    active ? 'bg-black/20 text-kali-accent-ink' : 'bg-kali-surface text-kali-muted'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Category + Difficulty row */}
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-kali-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search devices, protocols (Sub-GHz, JTAG, SPI, NFC), or chipsets…"
              data-testid="hardware-search-input"
              aria-label="Search cybersecurity hardware devices"
              className="w-full rounded-xl border border-kali-border bg-kali-inset py-2.5 pl-9 pr-3 text-sm text-kali-text placeholder:text-kali-muted focus:border-kali-accent focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="sr-only" htmlFor="hardware-category-select">
              Filter by category
            </label>
            <div className="relative">
              <SlidersHorizontal
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-kali-muted"
                aria-hidden="true"
              />
              <select
                id="hardware-category-select"
                data-testid="hardware-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as HardwareCategory | 'All')}
                className="w-full appearance-none rounded-xl border border-kali-border bg-kali-inset py-2.5 pl-9 pr-8 text-sm text-kali-text focus:border-kali-accent focus:outline-none"
              >
                <option value="All">All Categories</option>
                {HARDWARE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="sr-only" htmlFor="hardware-difficulty-select">
              Filter by difficulty
            </label>
            <select
              id="hardware-difficulty-select"
              data-testid="hardware-difficulty-select"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as HardwareDifficulty | 'All')}
              className="w-full rounded-xl border border-kali-border bg-kali-inset px-3 py-2.5 text-sm text-kali-text focus:border-kali-accent focus:outline-none"
            >
              <option value="All">All Difficulty Levels</option>
              {HARDWARE_DIFFICULTIES.map((diff) => (
                <option key={diff} value={diff}>
                  {diff}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Result summary & clear filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kali-border pt-3 text-xs text-kali-muted">
          <p data-testid="hardware-results-count">
            Showing <strong className="font-semibold text-kali-text">{filteredDevices.length}</strong> of{' '}
            {HARDWARE_DEVICES.length} hardware devices
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-medium text-kali-accent hover:underline"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      </section>

      {/* Device Grid */}
      {filteredDevices.length === 0 ? (
        <div className="rounded-2xl border border-kali-border bg-kali-surface p-10 text-center">
          <Cpu className="mx-auto h-9 w-9 text-kali-muted opacity-70" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-kali-text">No matching hardware devices</h2>
          <p className="mt-1 text-sm text-kali-muted">
            {collection === 'saved'
              ? 'Save any device using the bookmark button to build your study list.'
              : collection === 'recent'
                ? 'Open any device guide to track your recently inspected hardware.'
                : 'Try broadening your search query or clearing your active filters.'}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-kali-accent px-4 py-2 text-xs font-semibold text-kali-accent-ink hover:bg-kali-accent-hover"
          >
            View All 20 Devices
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDevices.map((device) => {
            const isSaved = savedIds.includes(device.slug);
            return (
              <article
                key={device.id}
                data-testid={`hardware-library-card-${device.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-kali-border bg-kali-surface p-4 transition-colors hover:border-kali-border-strong"
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setExploreDevice(device)}
                    aria-label={`Inspect ${device.name} in interactive 3D`}
                    className="block w-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-accent"
                  >
                    <Hardware3DPreview
                      modelId={device.id}
                      deviceName={device.name}
                      className="h-[180px] w-full"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSave(device.slug)}
                    data-testid={`hardware-save-${device.id}`}
                    aria-label={isSaved ? `Remove ${device.name} from saved devices` : `Save ${device.name}`}
                    aria-pressed={isSaved}
                    className={`absolute right-2.5 top-2.5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                      isSaved
                        ? 'border-kali-accent bg-kali-accent text-kali-accent-ink'
                        : 'border-kali-border bg-kali-surface/95 text-kali-muted hover:text-kali-text'
                    }`}
                  >
                    {isSaved ? (
                      <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Bookmark className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-kali-muted">
                    {device.category}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${getDifficultyClasses(device.difficulty)}`}
                  >
                    {device.difficulty}
                  </span>
                </div>

                <h2 className="mt-1.5 text-lg font-bold text-kali-text">{device.name}</h2>
                <p className="font-mono text-xs text-kali-muted">
                  {device.manufacturer} · {device.modelVersion}
                </p>

                <p className="mt-2.5 text-sm leading-relaxed text-kali-muted">
                  {device.shortDescription}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {device.carouselHighlights.map((highlight) => (
                    <span
                      key={highlight}
                      className="rounded border border-kali-border bg-kali-elevated/70 px-2 py-0.5 font-mono text-[10px] text-kali-text"
                    >
                      {highlight}
                    </span>
                  ))}
                </div>

                <div className="mt-auto grid grid-cols-2 gap-2.5 pt-4">
                  <button
                    type="button"
                    onClick={() => setExploreDevice(device)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-kali-border bg-kali-elevated px-3 py-2 text-xs font-semibold text-kali-text transition-colors hover:border-kali-accent/50 hover:text-kali-accent"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    Explore 3D
                  </button>
                  <button
                    type="button"
                    data-testid={`library-readmore-${device.id}`}
                    onClick={() => onSelectDevice(device.slug)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-kali-accent px-3 py-2 text-xs font-semibold text-kali-accent-ink transition-colors hover:bg-kali-accent-hover"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Read More
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <HardwareExploreModal
        device={exploreDevice}
        onClose={() => setExploreDevice(null)}
        onReadMore={onSelectDevice}
      />
    </div>
  );
}
