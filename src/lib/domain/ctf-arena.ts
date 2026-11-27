/**
 * Pure domain helpers for the KALI3977 CTF Arena, Live Scoreboard, and Configurable Event Formats.
 */

export const CANONICAL_CTF_CATEGORIES = [
  'Web Exploitation',
  'Cryptography',
  'Digital Forensics',
  'Reverse Engineering',
  'Binary Exploitation',
  'OSINT',
  'Networking',
  'Cloud Security',
  'Linux',
  'Windows / Active Directory',
  'Malware Analysis',
  'Steganography',
  'Miscellaneous',
] as const;

export const CTF_CANONICAL_CATEGORIES = CANONICAL_CTF_CATEGORIES;

export type CanonicalCtfCategory = (typeof CANONICAL_CTF_CATEGORIES)[number];

/**
 * Normalizes legacy category labels (e.g. "Windows", "API Security") while preserving searchability.
 */
export function normalizeCtfCategory(raw: string): string {
  const clean = raw.trim();
  const lower = clean.toLowerCase();
  if (lower === 'windows' || lower === 'active directory' || lower === 'windows / active directory') {
    return 'Windows / Active Directory';
  }
  if (lower === 'web' || lower === 'web security' || lower === 'web exploitation' || lower === 'api security' || lower === 'api') {
    return 'Web Exploitation';
  }
  if (lower === 'crypto' || lower === 'cryptography') {
    return 'Cryptography';
  }
  if (lower === 'forensics' || lower === 'dfir' || lower === 'digital forensics') {
    return 'Digital Forensics';
  }
  if (lower === 'reversing' || lower === 'reverse engineering') {
    return 'Reverse Engineering';
  }
  if (lower === 'pwn' || lower === 'binary exploitation') {
    return 'Binary Exploitation';
  }
  if (lower === 'osint') {
    return 'OSINT';
  }
  if (lower === 'network' || lower === 'networking') {
    return 'Networking';
  }
  if (lower === 'cloud' || lower === 'cloud security') {
    return 'Cloud Security';
  }
  if (lower === 'linux') {
    return 'Linux';
  }
  if (lower === 'malware' || lower === 'malware analysis') {
    return 'Malware Analysis';
  }
  if (lower === 'stego' || lower === 'steganography') {
    return 'Steganography';
  }
  if (lower === 'misc' || lower === 'miscellaneous') {
    return 'Miscellaneous';
  }
  return clean || 'Miscellaneous';
}

/**
 * Calculates default hint penalty points when a challenge has hints but no explicit hintPenaltiesJson.
 */
export function getHintPenaltyPoints(
  basePoints: number,
  hintIndex: number,
  configuredPenalties?: number[] | null,
): number {
  if (Array.isArray(configuredPenalties) && typeof configuredPenalties[hintIndex] === 'number') {
    return Math.max(0, Math.round(configuredPenalties[hintIndex]));
  }
  // Default progressive penalty: 10% for hint 1, 15% for hint 2, 20% for hint 3+
  const pct = hintIndex === 0 ? 0.1 : hintIndex === 1 ? 0.15 : 0.2;
  return Math.max(10, Math.round((basePoints * pct) / 5) * 5);
}

/**
 * Computes net points awarded for a correct CTF solve after hint penalties (floor at 25% of currentPoints).
 */
export function computeNetCtfSolvePoints(currentPoints: number, unlockedPenaltySum: number): number {
  const safeBase = Math.max(0, Math.round(currentPoints));
  const safePenalty = Math.max(0, Math.round(unlockedPenaltySum));
  const floor = Math.max(10, Math.round(safeBase * 0.25));
  return Math.max(floor, safeBase - safePenalty);
}

/**
 * Estimates completion time in minutes based on difficulty when not explicitly configured.
 */
export function estimateChallengeMinutes(difficulty: string): number {
  const d = difficulty.toLowerCase();
  if (d.includes('beginner')) return 10;
  if (d.includes('easy')) return 15;
  if (d.includes('medium')) return 25;
  if (d.includes('hard')) return 45;
  if (d.includes('expert')) return 75;
  if (d.includes('research') || d.includes('impossible')) return 120;
  return 20;
}

/**
 * Resolves First Blood (earliest verified solver) per challenge from solve records.
 */
export interface SolveRecordForFirstBlood {
  challengeId: number;
  userId: number;
  username: string;
  createdAt: Date | string;
}

export interface FirstBloodInfo {
  userId: number;
  username: string;
  solvedAt: string;
}

export function resolveFirstBloodMap(
  solves: SolveRecordForFirstBlood[],
): Map<number, FirstBloodInfo> {
  const map = new Map<number, FirstBloodInfo>();
  for (const s of solves) {
    const ts = new Date(s.createdAt).getTime();
    if (Number.isNaN(ts)) continue;
    const existing = map.get(s.challengeId);
    if (!existing || ts < new Date(existing.solvedAt).getTime()) {
      map.set(s.challengeId, {
        userId: s.userId,
        username: s.username,
        solvedAt: new Date(ts).toISOString(),
      });
    }
  }
  return map;
}

/**
 * Computes real skill rating (Elo-style index 800..2600) strictly from stored user telemetry.
 */
export function computePlayerSkillRating(params: {
  xp: number;
  ctfPoints: number;
  solvedChallengesCount: number;
  completedLabsCount: number;
  verifiedAssessmentAvgPct: number;
  firstBloodCount: number;
}): number {
  const base = 1000;
  const xpTerm = Math.min(450, Math.round(Math.sqrt(Math.max(0, params.xp)) * 8));
  const ctfTerm = Math.min(550, Math.round(params.ctfPoints * 0.14 + params.solvedChallengesCount * 14));
  const labTerm = Math.min(200, params.completedLabsCount * 22);
  const diagTerm = Math.min(200, Math.round(params.verifiedAssessmentAvgPct * 2));
  const bloodTerm = Math.min(200, params.firstBloodCount * 35);
  return Math.min(2600, base + xpTerm + ctfTerm + labTerm + diagTerm + bloodTerm);
}

/**
 * Configurable Event Formats registry with honest infrastructure gating.
 */
export interface EventFormatSpec {
  id: 'jeopardy_ctf' | 'raw_ops' | 'soc_simulation' | 'attack_defense' | 'king_of_the_hill' | 'hackathon';
  label: string;
  shortDesc: string;
  requiresIsolatedInfra: boolean;
  supportedNow: boolean;
  disabledReason?: string;
}

export type EventFormatDescriptor = EventFormatSpec;

export function getEventFormatCatalog(externalRunnerConfigured: boolean): EventFormatSpec[] {
  return [
    {
      id: 'jeopardy_ctf',
      label: 'Jeopardy CTF',
      shortDesc: 'Category-based flag challenges with dynamic scoring, progressive hints, and live First Blood tracking.',
      requiresIsolatedInfra: false,
      supportedNow: true,
    },
    {
      id: 'raw_ops',
      label: 'Raw Ops / Vulnerability Reporting',
      shortDesc: 'Structured security findings, evidence submission, and authorized judge triage with CVSS 4.0 scoring.',
      requiresIsolatedInfra: false,
      supportedNow: true,
    },
    {
      id: 'hackathon',
      label: 'Cybersecurity Hackathon',
      shortDesc: 'Milestone-based defensive engineering sprints with team submissions, rubric scoring, and official results.',
      requiresIsolatedInfra: false,
      supportedNow: true,
    },
    {
      id: 'soc_simulation',
      label: 'SOC Simulation',
      shortDesc: 'Live SIEM log telemetry replay, alert triage queues, and incident response escalation.',
      requiresIsolatedInfra: true,
      supportedNow: externalRunnerConfigured,
      disabledReason: externalRunnerConfigured
        ? undefined
        : 'Requires dedicated isolated SIEM/telemetry runner infrastructure (disabled until external runner is configured).',
    },
    {
      id: 'attack_defense',
      label: 'Attack-Defense',
      shortDesc: 'Per-team vulnerable service networks with automated SLA ticks and live service patching.',
      requiresIsolatedInfra: true,
      supportedNow: externalRunnerConfigured,
      disabledReason: externalRunnerConfigured
        ? undefined
        : 'Requires isolated multi-container VPN/network orchestration infrastructure (disabled until configured).',
    },
    {
      id: 'king_of_the_hill',
      label: 'King of the Hill',
      shortDesc: 'Shared target machines contested in real time with periodic ownership flag verification.',
      requiresIsolatedInfra: true,
      supportedNow: externalRunnerConfigured,
      disabledReason: externalRunnerConfigured
        ? undefined
        : 'Requires ephemeral isolated target VM infrastructure (disabled until configured).',
    },
  ];
}
