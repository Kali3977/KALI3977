import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  FileWarning,
  Flag,
  Lock,
  RotateCcw,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LoadErrorState, LoadingState } from './LoadingState';
import { CtfChallengeModal } from './CtfChallengeModal';
import { AnimatedProgressBar, SkeletonCardGrid } from './ui/MotionPrimitives';
import { ScrollReveal } from './ui/CyberScrollMotion';
import { DifficultyMeter } from './ui/DifficultyMeter';
import { TermTooltip } from './ui/TermTooltip';
import {
  CORE_CTF_CATEGORIES,
  CORE_CTF_DIFFICULTIES,
  filterAndSortCtfChallenges,
  formatChallengePreview,
  mapToCoreCtfCategory,
  normalizeDifficultyTier,
  recordRecentCtfId,
  type CtfSortOption,
} from '../lib/domain/ctf-home';

const LiveScoreboard = lazy(() =>
  import('./LiveScoreboard').then((m) => ({ default: m.LiveScoreboard })),
);
const RawOpsHub = lazy(() =>
  import('./RawOpsHub').then((m) => ({ default: m.RawOpsHub })),
);

interface Challenge {
  id: number;
  slug: string;
  title: string;
  category: string;
  normalizedCategory?: string;
  difficulty: string;
  estimatedMinutes?: number;
  description: string;
  basePoints: number;
  currentPoints: number;
  netPotentialPoints?: number;
  myUnlockedHintPenalty?: number;
  scoringMode: string;
  hints: string[];
  hintsCount?: number;
  learningObjectives?: string[];
  flagFormat?: string;
  attachmentName?: string | null;
  solveCount: number;
  firstBlood?: { userId: number; username: string; solvedAt: string } | null;
  solved: boolean;
  bookmarked?: boolean;
  unlocked: boolean;
  unlockedByAdmin?: boolean;
  explanationAfterSolve: string | null;
  createdAt?: string;
}

interface SubmissionItem {
  id: number;
  challengeId: number;
  submittedFlagMasked: string;
  isCorrect: boolean;
  pointsAwarded: number;
  createdAt: string;
}

interface ExternalPlatform {
  name: string;
  category: string;
  description: string;
  url: string;
}

interface CtfArenaProps {
  initialChallengeId?: number | null;
  onClearInitialChallenge?: () => void;
  onOpenTerminal?: () => void;
}

export const CtfArena: React.FC<CtfArenaProps> = ({
  initialChallengeId = null,
  onClearInitialChallenge,
  onOpenTerminal,
}) => {
  const { user, toggleBookmark, hasBookmark, apiFetch } = useAuth();
  const { notify } = useToast();

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [externalPlatforms, setExternalPlatforms] = useState<ExternalPlatform[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [difficulty, setDifficulty] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unsolved' | 'solved' | 'bookmarked'>('all');
  const [sortBy, setSortBy] = useState<CtfSortOption>('newest');

  const [activeTab, setActiveTab] = useState<'board' | 'scoreboard' | 'rawops'>('board');
  const [selectedChallengeId, setSelectedChallengeId] = useState<number | null>(initialChallengeId);
  const [downloadingArtifactId, setDownloadingArtifactId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof initialChallengeId === 'number') {
      setActiveTab('board');
      setSelectedChallengeId(initialChallengeId);
      recordRecentCtfId(initialChallengeId);
    }
  }, [initialChallengeId]);

  const openChallengeWorkspace = (challengeId: number) => {
    recordRecentCtfId(challengeId);
    setSelectedChallengeId(challengeId);
  };

  const closeChallengeWorkspace = () => {
    setSelectedChallengeId(null);
    onClearInitialChallenge?.();
  };

  const handleDownloadArtifactById = async (challengeId: number, filename: string) => {
    if (!filename || downloadingArtifactId === challengeId) return;
    setDownloadingArtifactId(challengeId);
    try {
      let content: string;
      try {
        await apiFetch(`/api/ctf/${challengeId}/instance`, { method: 'POST' });
        content = await apiFetch<string>(`/api/ctf/${challengeId}/instance/artifact`);
      } catch (instErr) {
        const msg = instErr instanceof Error ? instErr.message : '';
        if (msg.toLowerCase().includes('does not require a dynamic instance')) {
          content = await apiFetch<string>(`/api/ctf/${challengeId}/artifact`);
        } else {
          throw instErr;
        }
      }
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      notify({
        title: 'Challenge file downloaded',
        description: filename,
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to download challenge file.';
      notify({
        title: 'Download failed',
        description: msg,
        variant: 'error',
      });
    } finally {
      setDownloadingArtifactId(null);
    }
  };

  const loadCtf = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{
        challenges: Challenge[];
        submissions: SubmissionItem[];
        externalPlatforms?: ExternalPlatform[];
      }>('/api/ctf');
      setChallenges(res.challenges || []);
      setSubmissions(res.submissions || []);
      setExternalPlatforms(res.externalPlatforms || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load CTF challenges.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCtf();
  }, [user?.id]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, { total: number; solved: number }>();
    for (const ch of challenges) {
      const core = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
      const prev = map.get(core) || { total: 0, solved: 0 };
      prev.total += 1;
      if (ch.solved) prev.solved += 1;
      map.set(core, prev);
    }
    return map;
  }, [challenges]);

  const filtered = useMemo(
    () =>
      filterAndSortCtfChallenges(challenges, {
        search: searchQuery,
        difficulty,
        category,
        status: statusFilter,
        sortBy,
      }),
    [challenges, searchQuery, difficulty, category, statusFilter, sortBy],
  );

  const handleToggleBookmark = async (e: React.MouseEvent, ch: Challenge) => {
    e.stopPropagation();
    await toggleBookmark({ type: 'ctf', slug: ch.slug, title: ch.title });
    if (user) {
      await apiFetch(`/api/ctf/${ch.id}/bookmark`, { method: 'POST' });
      await loadCtf();
    }
  };

  const solvedCount = challenges.filter((c) => c.solved).length;
  const solvedPct = challenges.length > 0 ? Math.round((solvedCount / challenges.length) * 100) : 0;
  const hasFilters =
    searchQuery.trim() !== '' ||
    category !== 'All' ||
    difficulty !== 'All' ||
    statusFilter !== 'all' ||
    sortBy !== 'newest';

  // Focused Challenge Workspace View (inline so Integrated Terminal opens side-by-side)
  if (selectedChallengeId !== null && activeTab === 'board') {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <CtfChallengeModal
          challengeId={selectedChallengeId}
          inline
          onClose={closeChallengeWorkspace}
          onSolved={() => void loadCtf()}
          onDownloadArtifact={(id, filename) => void handleDownloadArtifactById(id, filename)}
          downloadingId={downloadingArtifactId}
          onOpenTerminal={onOpenTerminal}
        />
      </div>
    );
  }

  return (
    <div data-testid="ctf-discovery-page" className="max-w-6xl mx-auto space-y-6">
      {/* Clean Header & View Tabs */}
      <div className="space-y-5 pb-6 border-b border-kali-border">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-kali-accent font-medium">
              Kali3977 · Capture The Flag Arena
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.035em] text-kali-text leading-tight">
              CTF Challenges
            </h1>
            <p className="text-sm sm:text-[15px] text-kali-muted leading-relaxed">
              Practice solving real security puzzles—pick a challenge to read instructions, inspect evidence, open the terminal, and submit your{' '}
              <TermTooltip termId="flag">flag</TermTooltip>. New here? Try a{' '}
              <button
                type="button"
                onClick={() => {
                  setDifficulty('Beginner');
                  setStatusFilter('unsolved');
                }}
                className="font-medium text-kali-accent underline underline-offset-2 hover:opacity-85 cursor-pointer"
              >
                Beginner challenge
              </button>
              {' '}or learn what a <TermTooltip termId="ctf">CTF</TermTooltip> is.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="CTF Arena Views"
            className="inline-flex flex-wrap border border-kali-border gap-px bg-kali-border"
          >
            {[
              { id: 'board' as const, label: `Challenges (${challenges.length})`, icon: Flag },
              { id: 'scoreboard' as const, label: 'Scoreboard', icon: Trophy },
              { id: 'rawops' as const, label: 'Raw Ops', icon: FileWarning },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-kali-accent text-kali-accent-ink font-semibold'
                      : 'bg-kali-surface text-kali-muted hover:text-kali-text hover:bg-kali-elevated'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === 'board' ? (
          <div className="space-y-1.5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <span className="uppercase tracking-[0.08em] text-kali-muted">
                Completion Progress
              </span>
              <span className="font-semibold text-kali-accent tabular-nums">
                {solvedCount} / {challenges.length} solved ({solvedPct}%)
              </span>
            </div>
            <AnimatedProgressBar
              percent={solvedPct}
              label="CTF Challenges Completion Progress"
              className="h-1"
            />
          </div>
        ) : null}
      </div>

      {activeTab === 'scoreboard' ? (
        <Suspense fallback={<SkeletonCardGrid count={3} />}>
          <LiveScoreboard />
        </Suspense>
      ) : activeTab === 'rawops' ? (
        <Suspense fallback={<SkeletonCardGrid count={3} />}>
          <RawOpsHub />
        </Suspense>
      ) : (
        <>
          {/* Search, Difficulty, Solved/Unsolved & Sort Bar */}
          <div className="space-y-3 border border-kali-border bg-kali-surface p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-5 relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-kali-muted" />
                <input
                  type="search"
                  data-testid="ctf-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search challenges by title, category, or keyword..."
                  aria-label="Search CTF challenges"
                  className="w-full min-h-[40px] rounded-[2px] border border-kali-border bg-kali-bg pl-9 pr-3 py-2 text-xs text-kali-text placeholder:text-kali-muted focus:border-kali-accent focus:outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by difficulty"
                  data-testid="ctf-difficulty-filter"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full min-h-[40px] rounded-[2px] border border-kali-border bg-kali-bg px-3 py-2 text-xs text-kali-text focus:border-kali-accent focus:outline-none"
                >
                  <option value="All">Difficulty: All</option>
                  {CORE_CTF_DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <select
                  aria-label="Filter by completion status"
                  data-testid="ctf-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="w-full min-h-[40px] rounded-[2px] border border-kali-border bg-kali-bg px-3 py-2 text-xs text-kali-text focus:border-kali-accent focus:outline-none"
                >
                  <option value="all">Status: All</option>
                  <option value="unsolved">Unsolved</option>
                  <option value="solved">Solved</option>
                  <option value="bookmarked">Bookmarked</option>
                </select>
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Sort CTF challenges"
                  data-testid="ctf-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as CtfSortOption)}
                  className="w-full min-h-[40px] rounded-[2px] border border-kali-border bg-kali-bg px-3 py-2 text-xs text-kali-text focus:border-kali-accent focus:outline-none"
                >
                  <option value="newest">Sort: Newest</option>
                  <option value="difficulty_asc">Sort: Difficulty (Easy–Expert)</option>
                  <option value="xp_desc">Sort: XP (High–Low)</option>
                  <option value="xp_asc">Sort: XP (Low–High)</option>
                </select>
              </div>
            </div>

            {/* Category Filter Strip */}
            <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-kali-border">
              {(['All', ...CORE_CTF_CATEGORIES] as const).map((cat) => {
                const counts = cat === 'All' ? null : categoryCounts.get(cat);
                const activeCat = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[34px] rounded-[2px] border px-3 py-1 font-mono text-[11px] uppercase tracking-[0.05em] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      activeCat
                        ? 'border-kali-accent bg-kali-accent text-kali-accent-ink font-semibold'
                        : 'border-kali-border bg-kali-bg text-kali-muted hover:text-kali-text hover:border-kali-border-strong'
                    }`}
                  >
                    <span>{cat}</span>
                    {counts ? (
                      <span className="text-[10px] opacity-80 tabular-nums">
                        {counts.solved}/{counts.total}
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {hasFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategory('All');
                    setDifficulty('All');
                    setStatusFilter('all');
                    setSortBy('newest');
                  }}
                  className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.06em] font-semibold text-kali-accent hover:opacity-80 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              ) : null}
            </div>
          </div>

          {/* Challenge Cards Grid */}
          {loading && challenges.length === 0 ? (
            <LoadingState
              title="Loading CTF Challenges..."
              subtitle="Fetching available challenges and your progress."
              onRetry={() => void loadCtf()}
            />
          ) : loadError && challenges.length === 0 ? (
            <LoadErrorState
              title="Unable to load CTF Challenges"
              message={loadError}
              onRetry={() => void loadCtf()}
            />
          ) : filtered.length === 0 ? (
            <div className="border border-kali-border bg-kali-surface p-10 text-center space-y-2">
              <p className="font-display text-base font-semibold text-kali-text">
                No CTF challenges match your active filters
              </p>
              <p className="text-xs text-kali-muted">
                Try clearing your search query or selecting a different category or difficulty.
              </p>
            </div>
          ) : (
            <div className="grid border border-kali-border gap-px bg-kali-border md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((ch, idx) => {
                const coreCategory = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
                const tier = normalizeDifficultyTier(ch.difficulty);
                const xpReward = ch.netPotentialPoints ?? ch.currentPoints;
                const isBookmarked = Boolean(ch.bookmarked || hasBookmark('ctf', ch.slug));

                return (
                  <ScrollReveal
                    key={ch.id}
                    variant="fade-up"
                    delayMs={(idx % 6) * 40}
                    className="h-full"
                  >
                  <article
                    data-testid={`ctf-card-${ch.id}`}
                    className={`flex h-full flex-col justify-between bg-kali-surface p-5 sm:p-6 transition-colors hover:bg-kali-elevated/65`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-kali-muted">
                        <span className="truncate font-medium text-kali-text">
                          {coreCategory}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-semibold text-kali-accent tabular-nums">
                            +{xpReward} XP
                          </span>
                          <button
                            type="button"
                            onClick={(e) => void handleToggleBookmark(e, ch)}
                            aria-label={`Bookmark ${ch.title}`}
                            className={`p-1 transition-colors cursor-pointer ${
                              isBookmarked
                                ? 'text-kali-accent'
                                : 'text-kali-muted hover:text-kali-text'
                            }`}
                          >
                            <Bookmark className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <DifficultyMeter difficulty={tier} compact />
                        {typeof ch.estimatedMinutes === 'number' && ch.estimatedMinutes > 0 && (
                          <>
                            <span className="text-kali-border-strong" aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-kali-muted tabular-nums">
                              ~{ch.estimatedMinutes} min
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="font-display text-base sm:text-[17px] font-semibold tracking-[-0.02em] text-kali-text leading-snug">
                        <button
                          type="button"
                          disabled={!ch.unlocked}
                          onClick={() => openChallengeWorkspace(ch.id)}
                          className="text-left hover:text-kali-accent transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          {ch.title}
                        </button>
                      </h2>

                      <p className="text-xs text-kali-muted leading-relaxed line-clamp-2">
                        {formatChallengePreview(ch.description)}
                      </p>

                      {ch.learningObjectives && ch.learningObjectives.length > 0 && (
                        <p className="text-[11px] text-kali-muted line-clamp-1 pt-0.5">
                          <span className="font-medium text-kali-text">Learn:</span>{' '}
                          {ch.learningObjectives[0]}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 mt-4 border-t border-kali-border flex items-center justify-between gap-3 font-mono text-[11px]">
                      <div className="flex items-center gap-2.5 min-w-0 uppercase tracking-[0.05em]">
                        {ch.solved ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-kali-accent">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            Solved
                          </span>
                        ) : !ch.unlocked ? (
                          <span className="inline-flex items-center gap-1 font-medium text-kali-muted">
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            Locked
                          </span>
                        ) : (
                          <span className="text-kali-muted">Unsolved</span>
                        )}
                        <span className="text-kali-border-strong" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-kali-muted tabular-nums">
                          <Users className="h-3 w-3" />
                          {ch.solveCount}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!ch.unlocked}
                        onClick={() => openChallengeWorkspace(ch.id)}
                        className="inline-flex items-center gap-1 uppercase tracking-[0.06em] font-semibold text-kali-accent hover:opacity-80 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {ch.solved ? 'Review' : 'Open'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                  </ScrollReveal>
                );
              })}
            </div>
          )}

          {/* Recent Submissions */}
          {user && submissions.length > 0 && (
            <section className="border border-kali-border bg-kali-surface p-5 sm:p-6">
              <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-kali-text mb-4">
                Your Recent Submissions
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-kali-border font-mono text-[10px] uppercase tracking-[0.1em] text-kali-muted">
                    <tr>
                      <th className="py-2.5 pr-4 font-medium">Challenge</th>
                      <th className="py-2.5 pr-4 font-medium">Masked Flag</th>
                      <th className="py-2.5 pr-4 font-medium">Result</th>
                      <th className="py-2.5 font-medium text-right">XP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kali-border font-mono tabular-nums">
                    {submissions.slice(0, 10).map((s) => (
                      <tr key={s.id} className="h-9">
                        <td className="pr-4 text-kali-text">#{s.challengeId}</td>
                        <td className="pr-4 text-kali-muted">{s.submittedFlagMasked}</td>
                        <td className={`pr-4 ${s.isCorrect ? 'text-kali-accent' : 'text-rose-500'}`}>
                          {s.isCorrect ? 'Verified' : 'Incorrect'}
                        </td>
                        <td className="text-right text-kali-text">+{s.pointsAwarded}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* External CTF Directory (kept clean and clearly separated) */}
          {externalPlatforms.length > 0 && (
            <section className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  External CTF Practice Directory
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Independent outbound CTF resources (not affiliated with KALI3977).
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {externalPlatforms
                  .filter((p) => p.url.startsWith('https://'))
                  .map((p) => (
                    <a
                      key={p.name}
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col justify-between rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset p-3.5 hover:border-emerald-500/50 transition-colors space-y-1.5"
                    >
                      <div>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{p.category}</p>
                        <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {p.name}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-kali-accent">
                        Visit <ExternalLink className="h-3 w-3" />
                      </span>
                    </a>
                  ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
