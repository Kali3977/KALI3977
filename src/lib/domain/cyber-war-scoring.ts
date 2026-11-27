export type ScoreEventType =
  | 'solve'
  | 'partial_objective'
  | 'hint_penalty'
  | 'wrong_flag_penalty'
  | 'bonus'
  | 'manual_adjustment'
  | 'tie_break_adjustment';

export interface CyberWarScoreLedgerEvent {
  id: number;
  userId: number;
  challengeId: number | null;
  objectiveId: string | null;
  eventType: ScoreEventType | string;
  pointsDelta: number;
  createdAt: Date | string;
}

export interface ChallengeScoreMeta {
  id: number;
  isAdvanced?: boolean;
  cyberWarDifficulty?: string | null;
  isTieBreaker?: boolean;
}

export interface SoloParticipantInput {
  userId: number;
  playerId: string;
  username: string;
  registrationStatus: string;
  registeredAt: Date | string;
}

export interface RankedSoloLeaderboardEntry {
  rank: number;
  userId: number;
  playerId: string;
  username: string;
  score: number;
  solvedCount: number;
  advancedSolvedCount: number;
  tieBreakChallengeScore: number;
  earliestTimestampAtScore: string | null;
  isSelf?: boolean;
  scoreHidden?: boolean;
}

const ADVANCED_DIFFICULTIES = new Set(['Elite', 'Nightmare', 'Impossible']);

function toMs(val: Date | string | null | undefined): number {
  if (!val) return Number.MAX_SAFE_INTEGER;
  const d = val instanceof Date ? val : new Date(val);
  const t = d.getTime();
  return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
}

export function computeHintPenaltyPoints(params: {
  basePoints: number;
  hintIndex: number;
  hintPenalties: number[];
  mode: 'fixed' | 'percentage' | 'none';
}): number {
  if (params.mode === 'none') return 0;
  const configured = params.hintPenalties[params.hintIndex];
  const rawVal = typeof configured === 'number' && Number.isFinite(configured) && configured >= 0 ? configured : 25;
  if (params.mode === 'percentage') {
    return Math.max(0, Math.round((params.basePoints * rawVal) / 100));
  }
  return Math.max(0, Math.round(rawVal));
}

export function aggregateParticipantScores(params: {
  participants: SoloParticipantInput[];
  events: CyberWarScoreLedgerEvent[];
  challengesById: Map<number, ChallengeScoreMeta>;
  tieBreakChallengeId?: number | null;
}): Array<{
  userId: number;
  playerId: string;
  username: string;
  score: number;
  solvedCount: number;
  advancedSolvedCount: number;
  tieBreakChallengeScore: number;
  earliestTimestampAtScoreMs: number;
  earliestTimestampAtScore: string | null;
}> {
  const eventsByUser = new Map<number, CyberWarScoreLedgerEvent[]>();
  for (const ev of params.events) {
    const arr = eventsByUser.get(ev.userId) ?? [];
    arr.push(ev);
    eventsByUser.set(ev.userId, arr);
  }

  return params.participants
    .filter((p) => p.registrationStatus !== 'disqualified' && p.registrationStatus !== 'withdrawn')
    .map((participant) => {
      const userEvents = (eventsByUser.get(participant.userId) ?? []).slice().sort((a, b) => {
        const dt = toMs(a.createdAt) - toMs(b.createdAt);
        return dt !== 0 ? dt : a.id - b.id;
      });

      let running = 0;
      const solvedChallengeIds = new Set<number>();
      let tieBreakChallengeScore = 0;
      const scoreHistory: Array<{ total: number; timeMs: number; iso: string }> = [];

      for (const ev of userEvents) {
        running += ev.pointsDelta;
        const iso =
          ev.createdAt instanceof Date ? ev.createdAt.toISOString() : new Date(ev.createdAt).toISOString();
        scoreHistory.push({ total: running, timeMs: toMs(ev.createdAt), iso });

        if (ev.challengeId !== null) {
          const meta = params.challengesById.get(ev.challengeId);
          if (ev.eventType === 'solve' && ev.pointsDelta > 0) {
            solvedChallengeIds.add(ev.challengeId);
          }
          const isTbChallenge =
            (params.tieBreakChallengeId !== null &&
              params.tieBreakChallengeId !== undefined &&
              ev.challengeId === params.tieBreakChallengeId) ||
            Boolean(meta?.isTieBreaker);
          if (isTbChallenge && (ev.eventType === 'solve' || ev.eventType === 'partial_objective' || ev.eventType === 'tie_break_adjustment')) {
            tieBreakChallengeScore += ev.pointsDelta;
          }
        }
      }

      let advancedSolvedCount = 0;
      for (const chId of solvedChallengeIds) {
        const meta = params.challengesById.get(chId);
        if (meta && (meta.isAdvanced || (meta.cyberWarDifficulty && ADVANCED_DIFFICULTIES.has(meta.cyberWarDifficulty)))) {
          advancedSolvedCount += 1;
        }
      }

      // Earliest timestamp when the participant achieved their final score (after any net regressions)
      let earliestTimestampAtScoreMs = toMs(participant.registeredAt);
      let earliestTimestampAtScore: string | null = null;
      if (scoreHistory.length > 0) {
        // Walk backwards until total stops matching final running score
        let idx = scoreHistory.length - 1;
        while (idx > 0 && scoreHistory[idx - 1].total === running) {
          idx--;
        }
        if (running !== 0 || scoreHistory.some((h) => h.total !== 0)) {
          earliestTimestampAtScoreMs = scoreHistory[idx].timeMs;
          earliestTimestampAtScore = scoreHistory[idx].iso;
        }
      }

      return {
        userId: participant.userId,
        playerId: participant.playerId,
        username: participant.username,
        score: Math.max(0, running),
        solvedCount: solvedChallengeIds.size,
        advancedSolvedCount,
        tieBreakChallengeScore: Math.max(0, tieBreakChallengeScore),
        earliestTimestampAtScoreMs,
        earliestTimestampAtScore,
      };
    });
}

/**
 * Mandatory 6-tier CYBER WAR solo tie-breaker:
 * 1. Highest total score (DESC)
 * 2. Most solved challenges (DESC)
 * 3. Most higher-difficulty / advanced solved challenges (DESC)
 * 4. Designated tie-breaker challenge score (DESC)
 * 5. Earliest timestamp reaching current score (ASC)
 * 6. Shared rank if all above tie
 */
export function rankSoloParticipants(
  aggregated: ReturnType<typeof aggregateParticipantScores>,
): RankedSoloLeaderboardEntry[] {
  const sorted = aggregated.slice().sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
    if (b.advancedSolvedCount !== a.advancedSolvedCount) {
      return b.advancedSolvedCount - a.advancedSolvedCount;
    }
    if (b.tieBreakChallengeScore !== a.tieBreakChallengeScore) {
      return b.tieBreakChallengeScore - a.tieBreakChallengeScore;
    }
    if (a.earliestTimestampAtScoreMs !== b.earliestTimestampAtScoreMs) {
      return a.earliestTimestampAtScoreMs - b.earliestTimestampAtScoreMs;
    }
    return a.username.localeCompare(b.username);
  });

  const ranked: RankedSoloLeaderboardEntry[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    let rank = i + 1;
    if (i > 0) {
      const prev = sorted[i - 1];
      const exactTie =
        curr.score === prev.score &&
        curr.solvedCount === prev.solvedCount &&
        curr.advancedSolvedCount === prev.advancedSolvedCount &&
        curr.tieBreakChallengeScore === prev.tieBreakChallengeScore &&
        curr.earliestTimestampAtScoreMs === prev.earliestTimestampAtScoreMs;
      if (exactTie) {
        rank = ranked[i - 1].rank;
      }
    }
    ranked.push({
      rank,
      userId: curr.userId,
      playerId: curr.playerId,
      username: curr.username,
      score: curr.score,
      solvedCount: curr.solvedCount,
      advancedSolvedCount: curr.advancedSolvedCount,
      tieBreakChallengeScore: curr.tieBreakChallengeScore,
      earliestTimestampAtScore: curr.earliestTimestampAtScore,
    });
  }
  return ranked;
}

/**
 * Server-enforced leaderboard privacy rule:
 * - Public identity is username + Player ID only (never email, phone, or real name).
 * - Top 10 ranks expose scores publicly.
 * - Ranks > 10 mask score fields (null + scoreHidden: true) unless viewer is the row owner OR SUPER_ADMIN.
 */
export function sanitizeSoloLeaderboard(params: {
  ranked: RankedSoloLeaderboardEntry[];
  viewerUserId: number | null;
  viewerIsSuperAdmin: boolean;
  publicTopCount?: number;
}): Array<Omit<RankedSoloLeaderboardEntry, 'score'> & { score: number | null }> {
  const topN = params.publicTopCount ?? 10;
  return params.ranked.map((row) => {
    const isSelf = params.viewerUserId !== null && row.userId === params.viewerUserId;
    const canSeeScore = row.rank <= topN || isSelf || params.viewerIsSuperAdmin;
    if (canSeeScore) {
      return {
        ...row,
        isSelf,
        scoreHidden: false,
      };
    }
    return {
      rank: row.rank,
      userId: row.userId,
      playerId: row.playerId,
      username: row.username,
      score: null,
      solvedCount: 0,
      advancedSolvedCount: 0,
      tieBreakChallengeScore: 0,
      earliestTimestampAtScore: null,
      isSelf: false,
      scoreHidden: true,
    };
  });
}
