/**
 * Pure domain helpers for the KALI3977 CTF-first Homepage, Challenge Discovery,
 * and Competition Hub. Framework-agnostic and fully unit-tested.
 */

import { normalizeCtfCategory } from './ctf-arena';

export type CtfDifficultyTier = 'Easy' | 'Medium' | 'Hard' | 'Expert';

export const CORE_CTF_DIFFICULTIES: readonly CtfDifficultyTier[] = [
  'Easy',
  'Medium',
  'Hard',
  'Expert',
] as const;

export const CORE_CTF_CATEGORIES = [
  'Web',
  'Cryptography',
  'Forensics',
  'Reverse Engineering',
  'OSINT',
  'Pwn',
  'Miscellaneous',
] as const;

export type CoreCtfCategory = (typeof CORE_CTF_CATEGORIES)[number];

/**
 * Strips raw Markdown inline code backticks and collapses whitespace for clean card preview text.
 */
export function formatChallengePreview(raw: string): string {
  return (raw || '').replace(/`([^`]+)`/g, '$1').replace(/\s+/g, ' ').trim();
}

/**
 * Converts snake_case competition formats (e.g. "round_robin") into clean Title Case.
 */
export function formatCompetitionFormatLabel(raw: string): string {
  const cleaned = (raw || 'competition').replace(/_/g, ' ').trim();
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export type CtfSortOption = 'newest' | 'difficulty_asc' | 'xp_desc' | 'xp_asc';

export type CompetitionPhase = 'live' | 'upcoming' | 'completed';

export interface CtfChallengeSummary {
  id: number;
  slug: string;
  title: string;
  category: string;
  normalizedCategory?: string;
  difficulty: string;
  estimatedMinutes?: number;
  description: string;
  currentPoints: number;
  netPotentialPoints?: number;
  solveCount: number;
  solved: boolean;
  bookmarked?: boolean;
  unlocked?: boolean;
  createdAt?: string;
}

export interface NormalizedCompetitionItem {
  key: string;
  id: number;
  kind: 'solo' | 'team';
  name: string;
  description: string;
  phase: CompetitionPhase;
  statusLabel: string;
  registrationStatus: string;
  isRegistered: boolean;
  registeredBadge: string | null;
  startsAt: string;
  endsAt: string | null;
  rulesPreview: string;
  participantCount: number | null;
  capacityLabel: string;
  modeLabel: string;
}

export interface ContinuePlayingItem {
  key: string;
  kind: 'ctf' | 'competition';
  id: number;
  title: string;
  subtitle: string;
  statusLabel: string;
  metaLabel: string;
  ctaLabel: string;
}

const RECENT_CTF_STORAGE_KEY = 'kali3977_recent_ctf_v1';

/**
 * Normalizes any database difficulty label (e.g. "Beginner", "Research Level")
 * into one of the four clear CTF tiers: Easy, Medium, Hard, Expert.
 */
export function normalizeDifficultyTier(raw: string): CtfDifficultyTier {
  const lower = (raw || '').trim().toLowerCase();
  if (lower.includes('expert') || lower.includes('research') || lower.includes('insane')) {
    return 'Expert';
  }
  if (lower.includes('hard') || lower.includes('advanced')) {
    return 'Hard';
  }
  if (lower.includes('medium') || lower.includes('intermediate')) {
    return 'Medium';
  }
  return 'Easy';
}

export function difficultyRank(raw: string): number {
  const tier = normalizeDifficultyTier(raw);
  switch (tier) {
    case 'Easy':
      return 1;
    case 'Medium':
      return 2;
    case 'Hard':
      return 3;
    case 'Expert':
      return 4;
  }
}

/**
 * Maps any raw or canonical CTF category into one of the 7 primary CTF disciplines.
 */
export function mapToCoreCtfCategory(raw: string): CoreCtfCategory {
  const canonical = normalizeCtfCategory(raw).toLowerCase();
  if (canonical.includes('web') || canonical.includes('api')) return 'Web';
  if (canonical.includes('crypto')) return 'Cryptography';
  if (canonical.includes('forensic') || canonical.includes('stego')) return 'Forensics';
  if (canonical.includes('reverse') || canonical.includes('malware')) return 'Reverse Engineering';
  if (canonical.includes('osint')) return 'OSINT';
  if (canonical.includes('binary') || canonical.includes('pwn')) return 'Pwn';
  return 'Miscellaneous';
}

export interface CtfFilterOptions {
  search?: string;
  difficulty?: 'All' | CtfDifficultyTier | string;
  category?: 'All' | CoreCtfCategory | string;
  status?: 'all' | 'solved' | 'unsolved' | 'bookmarked';
  sortBy?: CtfSortOption;
}

export function filterAndSortCtfChallenges<T extends CtfChallengeSummary>(
  challenges: T[],
  options: CtfFilterOptions,
): T[] {
  const q = (options.search || '').trim().toLowerCase();
  const diffFilter = options.difficulty || 'All';
  const catFilter = options.category || 'All';
  const statusFilter = options.status || 'all';
  const sortBy = options.sortBy || 'newest';

  const filtered = challenges.filter((ch) => {
    const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
    const tier = normalizeDifficultyTier(ch.difficulty);

    if (catFilter !== 'All' && coreCat !== catFilter && ch.category !== catFilter && ch.normalizedCategory !== catFilter) {
      return false;
    }
    if (diffFilter !== 'All' && tier !== diffFilter && ch.difficulty !== diffFilter) {
      return false;
    }
    if (statusFilter === 'solved' && !ch.solved) return false;
    if (statusFilter === 'unsolved' && ch.solved) return false;
    if (statusFilter === 'bookmarked' && !ch.bookmarked) return false;

    if (q) {
      const haystack = `${ch.title} ${ch.category} ${ch.normalizedCategory || ''} ${coreCat} ${tier} ${ch.description}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    const xpA = a.netPotentialPoints ?? a.currentPoints;
    const xpB = b.netPotentialPoints ?? b.currentPoints;

    if (sortBy === 'newest') {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
        return timeB - timeA;
      }
      return b.id - a.id;
    }
    if (sortBy === 'difficulty_asc') {
      const dDiff = difficultyRank(a.difficulty) - difficultyRank(b.difficulty);
      if (dDiff !== 0) return dDiff;
      return xpA - xpB;
    }
    if (sortBy === 'xp_desc') {
      return xpB - xpA || b.id - a.id;
    }
    return xpA - xpB || a.id - b.id;
  });
}

/**
 * Classifies a competition into Live, Upcoming, or Completed using explicit status
 * signals first, then authoritative start/end timestamps.
 */
export function classifyCompetitionPhase(
  input: {
    discoveryStatus?: string | null;
    status?: string | null;
    lifecycleState?: string | null;
    startsAt?: string | null;
    endsAt?: string | null;
  },
  nowMs = Date.now(),
): CompetitionPhase {
  const combined = `${input.discoveryStatus || ''} ${input.status || ''} ${input.lifecycleState || ''}`.toLowerCase();
  if (
    combined.includes('completed') ||
    combined.includes('ended') ||
    combined.includes('archived') ||
    combined.includes('finished')
  ) {
    return 'completed';
  }
  if (combined.includes('live') || combined.includes('active') || combined.includes('running')) {
    return 'live';
  }

  const startMs = input.startsAt ? new Date(input.startsAt).getTime() : Number.NaN;
  const endMs = input.endsAt ? new Date(input.endsAt).getTime() : Number.NaN;

  if (Number.isFinite(endMs) && nowMs > endMs) {
    return 'completed';
  }
  if (Number.isFinite(startMs) && startMs <= nowMs) {
    if (!Number.isFinite(endMs) || nowMs <= endMs) {
      return 'live';
    }
  }
  return 'upcoming';
}

export function sortCompetitionsForDisplay(
  items: NormalizedCompetitionItem[],
): NormalizedCompetitionItem[] {
  const phaseOrder: Record<CompetitionPhase, number> = {
    live: 0,
    upcoming: 1,
    completed: 2,
  };
  return [...items].sort((a, b) => {
    const pDiff = phaseOrder[a.phase] - phaseOrder[b.phase];
    if (pDiff !== 0) return pDiff;
    const tA = new Date(a.startsAt).getTime();
    const tB = new Date(b.startsAt).getTime();
    if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
      return a.phase === 'completed' ? tB - tA : tA - tB;
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * Formats a concise human-readable countdown for upcoming or live ending events.
 */
export function formatCompetitionCountdown(
  targetIso: string | null | undefined,
  nowMs = Date.now(),
): string | null {
  if (!targetIso) return null;
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return null;
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return null;

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 1) return `${days}d ${hours}h`;
  if (hours >= 1) return `${hours}h ${minutes}m`;
  return `${Math.max(1, minutes)}m`;
}

/**
 * Selects a balanced, high-signal set of CTF challenges for the Homepage:
 * prioritizes available/unsolved challenges and surfaces newest additions cleanly.
 */
export function selectHomepageCtfChallenges<T extends CtfChallengeSummary>(
  challenges: T[],
  limit = 6,
): T[] {
  if (challenges.length === 0 || limit <= 0) return [];

  const available = challenges.filter((c) => c.unlocked !== false);
  const pool = available.length > 0 ? available : challenges;

  // Sort unsolved first, then by newest/featured (id desc / createdAt desc)
  const ordered = [...pool].sort((a, b) => {
    if (a.solved !== b.solved) return a.solved ? 1 : -1;
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
      return timeB - timeA;
    }
    return b.id - a.id;
  });

  // Ensure category diversity across the top picks when possible
  const selected: T[] = [];
  const seenCategories = new Set<CoreCtfCategory>();
  const deferred: T[] = [];

  for (const ch of ordered) {
    const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
    if (!seenCategories.has(coreCat) && selected.length < limit) {
      selected.push(ch);
      seenCategories.add(coreCat);
    } else {
      deferred.push(ch);
    }
  }

  for (const ch of deferred) {
    if (selected.length >= limit) break;
    selected.push(ch);
  }

  return selected;
}

/**
 * Builds the Homepage "Continue Playing" list from recently opened CTF challenges,
 * unfinished challenges the player engaged with, and recently joined competitions.
 * Returns an empty array for a brand-new user with no activity so the UI renders
 * the clean "Start Your First Challenge" prompt.
 */
export function buildContinuePlayingItems(params: {
  recentChallengeIds: number[];
  challenges: CtfChallengeSummary[];
  joinedCompetitions: NormalizedCompetitionItem[];
  limit?: number;
}): ContinuePlayingItem[] {
  const limit = params.limit ?? 4;
  const items: ContinuePlayingItem[] = [];
  const challengeById = new Map(params.challenges.map((c) => [c.id, c]));

  // 1. Recently joined active/upcoming competitions first
  for (const comp of params.joinedCompetitions) {
    if (comp.phase === 'completed') continue;
    items.push({
      key: `comp-${comp.key}`,
      kind: 'competition',
      id: comp.id,
      title: comp.name,
      subtitle: comp.phase === 'live' ? 'Competition in progress' : 'Registered competition',
      statusLabel: comp.phase === 'live' ? 'Live' : 'Joined',
      metaLabel: comp.modeLabel,
      ctaLabel: 'Continue',
    });
    if (items.length >= limit) return items;
  }

  // 2. Recently opened unfinished CTF challenges
  const addedCtfIds = new Set<number>();
  for (const id of params.recentChallengeIds) {
    const ch = challengeById.get(id);
    if (!ch || ch.solved) continue;
    addedCtfIds.add(ch.id);
    const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
    const tier = normalizeDifficultyTier(ch.difficulty);
    items.push({
      key: `ctf-${ch.id}`,
      kind: 'ctf',
      id: ch.id,
      title: ch.title,
      subtitle: `${coreCat} · ${tier}`,
      statusLabel: 'In Progress',
      metaLabel: `+${ch.netPotentialPoints ?? ch.currentPoints} XP`,
      ctaLabel: 'Continue',
    });
    if (items.length >= limit) return items;
  }

  // 3. If user has solved challenges already (returning player) and still has room,
  // suggest next unfinished challenge in same category or easiest unsolved challenge
  const solvedCount = params.challenges.filter((c) => c.solved).length;
  if (solvedCount > 0 && items.length < limit) {
    const nextUnsolved = params.challenges
      .filter((c) => !c.solved && c.unlocked !== false && !addedCtfIds.has(c.id))
      .sort((a, b) => difficultyRank(a.difficulty) - difficultyRank(b.difficulty));
    for (const ch of nextUnsolved) {
      const coreCat = mapToCoreCtfCategory(ch.normalizedCategory || ch.category);
      const tier = normalizeDifficultyTier(ch.difficulty);
      items.push({
        key: `ctf-${ch.id}`,
        kind: 'ctf',
        id: ch.id,
        title: ch.title,
        subtitle: `${coreCat} · ${tier}`,
        statusLabel: 'Unfinished',
        metaLabel: `+${ch.netPotentialPoints ?? ch.currentPoints} XP`,
        ctaLabel: 'Continue',
      });
      if (items.length >= limit) break;
    }
  }

  return items;
}

export function readRecentCtfIds(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_CTF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 12);
  } catch {
    return [];
  }
}

export function recordRecentCtfId(challengeId: number): number[] {
  const existing = readRecentCtfIds();
  const next = [challengeId, ...existing.filter((id) => id !== challengeId)].slice(0, 12);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_CTF_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors in private contexts
    }
  }
  return next;
}
