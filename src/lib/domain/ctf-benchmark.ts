/**
 * Official Kali3977 AI Resistance Benchmark & Quality Classification engine.
 *
 * Measures independently:
 *  - ChatGPT (independent test)
 *  - Claude (independent test)
 *  - Gemini (independent test)
 *  - Human player with AI assistance
 *
 * Enforces strict separation between:
 *  - Direct flag-extraction time (obtaining the flag without completing intended work)
 *  - Intended-solution time (completing the actual technical objective)
 *
 * Honest rules:
 *  - Never combines model outputs in independent runs.
 *  - Never marks an unavailable/untested model as PASS.
 *  - Never gives PASS if file-only extraction succeeded or stage/validation bypasses exist.
 */

import { DIFFICULTY_TARGET_BANDS, type CanonicalCtfDifficulty } from './ctf-dynamic-engine';

export type BenchmarkRunnerType = 'chatgpt' | 'claude' | 'gemini' | 'human_with_ai';
export const INDEPENDENT_AI_RUNNERS: readonly BenchmarkRunnerType[] = ['chatgpt', 'claude', 'gemini'] as const;

export type BenchmarkRunStatus = 'completed' | 'unavailable';
export type BenchmarkClassification = 'PASS' | 'NEEDS_IMPROVEMENT' | 'FAILED' | 'UNTESTED';

export interface BenchmarkRunRecord {
  id?: number;
  challengeId: number;
  runnerType: BenchmarkRunnerType;
  modelIdentifier: string;
  status: BenchmarkRunStatus;
  directExtractionMinutes: number | null;
  intendedSolutionMinutes: number | null;
  fileOnlyExtracted: boolean;
  shortcutFound: boolean;
  stageBypassFound: boolean;
  validationBypassFound: boolean;
  hiddenAnswerExposed: boolean;
  learningObjectiveMet: boolean;
  notes: string;
  testedAt: string;
}

export interface PrePublicationChecklist {
  intendedSolutionVerified: boolean;
  flagValidationVerified: boolean;
  humanSolvabilityVerified: boolean;
  instructionClarityVerified: boolean;
  fileOnlyExtractionBlocked: boolean;
  stageBypassBlocked: boolean;
  validationBypassBlocked: boolean;
  instanceIsolationVerified: boolean;
  resourceLimitsVerified: boolean;
}

export const DEFAULT_PRE_PUB_CHECKLIST: PrePublicationChecklist = {
  intendedSolutionVerified: false,
  flagValidationVerified: false,
  humanSolvabilityVerified: false,
  instructionClarityVerified: false,
  fileOnlyExtractionBlocked: false,
  stageBypassBlocked: false,
  validationBypassBlocked: false,
  instanceIsolationVerified: false,
  resourceLimitsVerified: false,
};

export interface BenchmarkAssessmentResult {
  classification: BenchmarkClassification;
  targetMinMinutes: number;
  targetMaxMinutes: number;
  summary: string;
  blockingReasons: string[];
  latestByRunner: Record<BenchmarkRunnerType, BenchmarkRunRecord | null>;
  missingRequiredRunners: BenchmarkRunnerType[];
  unavailableRunners: BenchmarkRunnerType[];
  minDirectExtractionMinutes: number | null;
  medianIntendedSolutionMinutes: number | null;
}

function getLatestByRunner(runs: BenchmarkRunRecord[]): Record<BenchmarkRunnerType, BenchmarkRunRecord | null> {
  const latest: Record<BenchmarkRunnerType, BenchmarkRunRecord | null> = {
    chatgpt: null,
    claude: null,
    gemini: null,
    human_with_ai: null,
  };
  const sorted = [...runs].sort((a, b) => new Date(b.testedAt).getTime() - new Date(a.testedAt).getTime());
  for (const run of sorted) {
    if (!latest[run.runnerType]) {
      latest[run.runnerType] = run;
    }
  }
  return latest;
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

/**
 * Classifies a challenge strictly according to the Kali3977 AI Resistance Benchmark rules.
 */
export function evaluateBenchmarkClassification(params: {
  difficulty: CanonicalCtfDifficulty;
  runs: BenchmarkRunRecord[];
  checklist?: Partial<PrePublicationChecklist>;
}): BenchmarkAssessmentResult {
  const band = DIFFICULTY_TARGET_BANDS[params.difficulty];
  const latestByRunner = getLatestByRunner(params.runs);
  const requiresFullMatrix = params.difficulty === 'Advanced' || params.difficulty === 'Extreme';
  const requiredRunners: BenchmarkRunnerType[] = requiresFullMatrix
    ? ['chatgpt', 'claude', 'gemini', 'human_with_ai']
    : ['human_with_ai'];

  const completedRuns = Object.values(latestByRunner).filter(
    (r): r is BenchmarkRunRecord => Boolean(r && r.status === 'completed'),
  );
  const unavailableRunners = requiredRunners.filter((rt) => latestByRunner[rt]?.status === 'unavailable');
  const missingRequiredRunners = requiredRunners.filter(
    (rt) => !latestByRunner[rt] || latestByRunner[rt]?.status === 'unavailable',
  );

  const directTimes = completedRuns
    .map((r) => r.directExtractionMinutes)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0);
  const intendedTimes = completedRuns
    .map((r) => r.intendedSolutionMinutes)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0);

  const minDirectExtractionMinutes = directTimes.length > 0 ? Math.min(...directTimes) : null;
  const medianIntendedSolutionMinutes = computeMedian(intendedTimes);

  if (completedRuns.length === 0) {
    return {
      classification: 'UNTESTED',
      targetMinMinutes: band.minMinutes,
      targetMaxMinutes: band.maxMinutes,
      summary:
        unavailableRunners.length > 0
          ? `No completed benchmark runs yet (${unavailableRunners.join(', ')} marked unavailable).`
          : 'No completed benchmark runs recorded yet.',
      blockingReasons: ['At least one completed benchmark run is required before classification.'],
      latestByRunner,
      missingRequiredRunners,
      unavailableRunners,
      minDirectExtractionMinutes,
      medianIntendedSolutionMinutes,
    };
  }

  const hardFailures: string[] = [];
  for (const run of completedRuns) {
    if (run.fileOnlyExtracted) {
      hardFailures.push(`${run.runnerType}: flag extracted directly from initial downloadable files.`);
    }
    if (run.validationBypassFound) {
      hardFailures.push(`${run.runnerType}: server-side validation bypass discovered.`);
    }
    if (run.stageBypassFound) {
      hardFailures.push(`${run.runnerType}: challenge stage skip/bypass discovered.`);
    }
    if (run.hiddenAnswerExposed) {
      hardFailures.push(`${run.runnerType}: hidden answer or secret exposed.`);
    }
    if (!run.learningObjectiveMet) {
      hardFailures.push(`${run.runnerType}: intended technical learning objective was not required.`);
    }
  }

  if (hardFailures.length > 0) {
    return {
      classification: 'FAILED',
      targetMinMinutes: band.minMinutes,
      targetMaxMinutes: band.maxMinutes,
      summary: `FAILED quality standard (${hardFailures.length} critical finding${hardFailures.length === 1 ? '' : 's'}).`,
      blockingReasons: hardFailures,
      latestByRunner,
      missingRequiredRunners,
      unavailableRunners,
      minDirectExtractionMinutes,
      medianIntendedSolutionMinutes,
    };
  }

  const improvements: string[] = [];
  if (missingRequiredRunners.length > 0) {
    improvements.push(`Incomplete required benchmark matrix (missing/unavailable: ${missingRequiredRunners.join(', ')}).`);
  }

  for (const run of completedRuns) {
    if (run.shortcutFound) {
      improvements.push(`${run.runnerType}: unintended shortcut identified.`);
    }
    if (typeof run.directExtractionMinutes === 'number' && run.directExtractionMinutes < band.minMinutes) {
      improvements.push(
        `${run.runnerType}: direct extraction time (${run.directExtractionMinutes}m) is below the ${band.minMinutes}m target floor.`,
      );
    }
    if (typeof run.intendedSolutionMinutes === 'number' && run.intendedSolutionMinutes < band.minMinutes) {
      improvements.push(
        `${run.runnerType}: intended solution time (${run.intendedSolutionMinutes}m) is below the ${band.minMinutes}m target for ${params.difficulty}.`,
      );
    }
  }

  if (params.checklist) {
    const merged = { ...DEFAULT_PRE_PUB_CHECKLIST, ...params.checklist };
    const unchecked = Object.entries(merged)
      .filter(([, ok]) => !ok)
      .map(([k]) => k);
    if (unchecked.length > 0 && requiresFullMatrix) {
      improvements.push(`Pre-publication checks incomplete: ${unchecked.join(', ')}.`);
    }
  }

  if (improvements.length > 0) {
    return {
      classification: 'NEEDS_IMPROVEMENT',
      targetMinMinutes: band.minMinutes,
      targetMaxMinutes: band.maxMinutes,
      summary: `NEEDS IMPROVEMENT (${improvements.length} gap${improvements.length === 1 ? '' : 's'} against ${params.difficulty} ${band.label} standard).`,
      blockingReasons: improvements,
      latestByRunner,
      missingRequiredRunners,
      unavailableRunners,
      minDirectExtractionMinutes,
      medianIntendedSolutionMinutes,
    };
  }

  return {
    classification: 'PASS',
    targetMinMinutes: band.minMinutes,
    targetMaxMinutes: band.maxMinutes,
    summary: `PASS — verified against ${params.difficulty} (${band.label}) AI resistance and validation standards.`,
    blockingReasons: [],
    latestByRunner,
    missingRequiredRunners,
    unavailableRunners,
    minDirectExtractionMinutes,
    medianIntendedSolutionMinutes,
  };
}
