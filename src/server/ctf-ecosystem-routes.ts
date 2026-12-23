import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  ctfAiBenchmarkAssessments,
  ctfAiBenchmarkRuns,
  ctfChallengeDefinitions,
  ctfChallengeEvidenceSubmissions,
  ctfChallengeInstances,
  ctfChallengeMastery,
  ctfChallengeStageProgress,
  ctfChallenges,
  ctfSubmissions,
  users,
} from '../db/schema.ts';
import {
  type AuthRequest,
  optionalAuth,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';
import { requireSectionEnabled } from '../middleware/section-guard.ts';
import {
  DIFFICULTY_TARGET_BANDS,
  buildDefaultEvidenceSpecs,
  buildDefaultMasteryQuestions,
  buildDefaultMultiStages,
  buildDynamicInstanceParameters,
  deriveRuntimeInstanceFlag,
  evaluateEvidenceSubmission,
  evaluateMasterySubmission,
  generateInstanceSeed,
  getGatedLearningBreakdown,
  hashInstanceFlag,
  mapToCanonicalDifficulty,
  toPublicInstanceView,
  toPublicStagesView,
  verifyStageSubmission,
  type CanonicalCtfDifficulty,
  type ChallengeStageSpec,
  type DynamicInstanceParameters,
  type EvidenceSpec,
  type MasteryQuestionSpec,
  type PostChallengeLearningBreakdown,
} from '../lib/domain/ctf-dynamic-engine.ts';
import {
  DEFAULT_PRE_PUB_CHECKLIST,
  evaluateBenchmarkClassification,
  type BenchmarkRunRecord,
  type BenchmarkRunnerType,
  type PrePublicationChecklist,
} from '../lib/domain/ctf-benchmark.ts';
import {
  SECCOMP_CHALLENGE_SLUG,
  SECCOMP_LEARNING_BREAKDOWN,
  buildSeccompMasteryQuestions,
  buildSeccompScenario,
  buildSeccompStages,
  verifySeccompStageSubmission,
} from '../lib/domain/ctf-seccomp-engine.ts';
import {
  buildCategoryLearningBreakdown,
  buildCategoryMasteryQuestions,
  buildCategoryScenario,
  buildCategoryStages,
  verifyCategoryStageSubmission,
} from '../lib/domain/ctf-category-engine.ts';
import {
  auditChallengeRecord,
  validateChallengePublishSecurity,
  type ChallengeAuditResult,
} from '../lib/domain/ctf-flag-audit.ts';
import { getFlagHmacSecret, sanitizeText } from '../lib/domain/security.ts';
import { logStructuredError, parsePositiveIntId } from '../lib/domain/security-hardening.ts';
import { checkSharedRateLimit } from './rate-limit-store.ts';
import { ensureCtfEcosystemTables } from './ctf-ecosystem-store.ts';

export interface CtfEcosystemRouterDeps {
  recordAuditLog: (params: {
    actorId: number | null;
    actorEmail: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    newStateJson?: Record<string, unknown> | null;
    ipAddress?: string;
  }) => Promise<void>;
  grantAchievementIfMissing: (userId: number, code: string) => Promise<void>;
}

const INSTANCE_TTL_MS = 4 * 3600_000;
const MASTERY_BONUS_XP = 50;

const stageSubmitSchema = z.object({
  submission: z.string().trim().min(2).max(8000),
});

const evidenceSubmitSchema = z.object({
  evidenceSpecId: z.string().trim().min(1).max(80),
  payload: z.string().trim().min(4).max(4000),
});

const masterySubmitSchema = z.object({
  answers: z.record(z.string(), z.string().max(1500)),
});

const authoringUpdateSchema = z.object({
  canonicalDifficulty: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Extreme']).optional(),
  targetSolveMinutesMin: z.number().int().min(1).max(180).optional(),
  targetSolveMinutesMax: z.number().int().min(1).max(240).optional(),
  dynamicEnabled: z.boolean().optional(),
  runtimeFlagMode: z.enum(['static', 'runtime_instance']).optional(),
  stages: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  evidenceSpecs: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  hintLadder: z.record(z.string(), z.string().max(1000)).optional(),
  masteryQuestions: z.array(z.record(z.string(), z.unknown())).max(8).optional(),
  learningBreakdown: z
    .object({
      whatWasTested: z.string().max(1200),
      vulnerabilityOrConcept: z.string().max(1200),
      intendedSolutionSummary: z.string().max(2400),
      keyEvidence: z.array(z.string().max(400)).max(10),
      commonMistakes: z.array(z.string().max(400)).max(10),
      relevantTools: z.array(z.string().max(120)).max(12),
      mitigationGuidance: z.string().max(1800),
      furtherLearning: z.array(z.string().max(300)).max(10),
    })
    .nullable()
    .optional(),
  authoringMeta: z.record(z.string(), z.unknown()).optional(),
});

const benchmarkRunSchema = z.object({
  runnerType: z.enum(['chatgpt', 'claude', 'gemini', 'human_with_ai']),
  modelIdentifier: z.string().trim().max(120).default(''),
  status: z.enum(['completed', 'unavailable']).default('completed'),
  directExtractionMinutes: z.number().int().min(0).max(600).nullable().optional(),
  intendedSolutionMinutes: z.number().int().min(0).max(600).nullable().optional(),
  fileOnlyExtracted: z.boolean().default(false),
  shortcutFound: z.boolean().default(false),
  stageBypassFound: z.boolean().default(false),
  validationBypassFound: z.boolean().default(false),
  hiddenAnswerExposed: z.boolean().default(false),
  learningObjectiveMet: z.boolean().default(true),
  notes: z.string().max(2000).default(''),
});

const checklistSchema = z.object({
  intendedSolutionVerified: z.boolean(),
  flagValidationVerified: z.boolean(),
  humanSolvabilityVerified: z.boolean(),
  instructionClarityVerified: z.boolean(),
  fileOnlyExtractionBlocked: z.boolean(),
  stageBypassBlocked: z.boolean(),
  validationBypassBlocked: z.boolean(),
  instanceIsolationVerified: z.boolean(),
  resourceLimitsVerified: z.boolean(),
});

async function loadChallengeAndDef(challengeId: number) {
  const [ch] = await db
    .select()
    .from(ctfChallenges)
    .where(and(eq(ctfChallenges.id, challengeId), eq(ctfChallenges.published, true), isNull(ctfChallenges.cyberWarDifficulty)))
    .limit(1);
  if (!ch) return null;

  const [def] = await db
    .select()
    .from(ctfChallengeDefinitions)
    .where(eq(ctfChallengeDefinitions.challengeId, challengeId))
    .limit(1);

  const isSeccomp = ch.slug === SECCOMP_CHALLENGE_SLUG;
  const canonicalDifficulty = (def?.canonicalDifficulty as CanonicalCtfDifficulty) || mapToCanonicalDifficulty(ch.difficulty);
  const band = DIFFICULTY_TARGET_BANDS[canonicalDifficulty];
  const dynamicEnabled = Boolean(def?.dynamicEnabled || ch.randomizedPerParticipant || isSeccomp);
  const isCategoryDynamic = !isSeccomp && dynamicEnabled;
  const previewCategoryScenario = isCategoryDynamic
    ? buildCategoryScenario({
        seed: 'preview',
        slug: ch.slug,
        title: ch.title,
        category: ch.category,
        attachmentName: ch.attachmentName,
      })
    : null;
  const stages: ChallengeStageSpec[] = isSeccomp
    ? buildSeccompStages()
    : isCategoryDynamic && previewCategoryScenario
      ? buildCategoryStages(previewCategoryScenario)
      : Array.isArray(def?.stagesJson) && def.stagesJson.length > 0
        ? (def.stagesJson as unknown as ChallengeStageSpec[])
        : buildDefaultMultiStages({ title: ch.title, category: ch.category, dynamicEnabled });
  const evidenceSpecs: EvidenceSpec[] =
    Array.isArray(def?.evidenceSpecsJson) && def.evidenceSpecsJson.length > 0
      ? (def.evidenceSpecsJson as unknown as EvidenceSpec[])
      : buildDefaultEvidenceSpecs({ dynamicEnabled });
  const masteryQuestions: MasteryQuestionSpec[] = isSeccomp
    ? buildSeccompMasteryQuestions()
    : isCategoryDynamic
      ? buildCategoryMasteryQuestions(ch.category, ch.title)
      : Array.isArray(def?.masteryCheckJson) && def.masteryCheckJson.length > 0
        ? (def.masteryCheckJson as unknown as MasteryQuestionSpec[])
        : buildDefaultMasteryQuestions({
            title: ch.title,
            category: ch.category,
            learningObjectives: Array.isArray(ch.learningObjectivesJson) ? ch.learningObjectivesJson : [],
          });

  const learningBreakdown: PostChallengeLearningBreakdown | null = isSeccomp
    ? SECCOMP_LEARNING_BREAKDOWN
    : isCategoryDynamic && ch.explanationAfterSolve
      ? buildCategoryLearningBreakdown(ch.category, ch.title, ch.explanationAfterSolve)
      : def?.learningBreakdownJson
        ? (def.learningBreakdownJson as unknown as PostChallengeLearningBreakdown)
        : ch.explanationAfterSolve
          ? {
              whatWasTested: `${ch.category} investigation fundamentals (${ch.title}).`,
              vulnerabilityOrConcept: ch.category,
              intendedSolutionSummary: ch.explanationAfterSolve,
              keyEvidence: Array.isArray(ch.learningObjectivesJson) ? ch.learningObjectivesJson.slice(0, 3) : [],
              commonMistakes: ['Stopping at the first surface-level pattern without verifying supporting records or metadata.'],
              relevantTools: ['CLI inspection utilities', 'Log/text parsers', 'Protocol analyzers as applicable'],
              mitigationGuidance: 'Apply strict server-side validation, least privilege, and structured audit logging.',
              furtherLearning: ch.relatedBookTitle ? [`Kali3977 Library: ${ch.relatedBookTitle}`] : [],
            }
          : null;

  return {
    ch,
    def,
    isSeccomp,
    isCategoryDynamic,
    canonicalDifficulty,
    targetMin: def?.targetSolveMinutesMin ?? band.minMinutes,
    targetMax: def?.targetSolveMinutesMax ?? band.maxMinutes,
    dynamicEnabled,
    runtimeFlagMode: isSeccomp || isCategoryDynamic
      ? 'runtime_instance'
      : (def?.runtimeFlagMode ?? (dynamicEnabled ? 'runtime_instance' : 'static')),
    stages,
    evidenceSpecs,
    masteryQuestions,
    learningBreakdown,
  };
}

function buildPublicInstanceViewForChallenge(params: {
  challengeSlug: string;
  challengeTitle: string;
  challengeCategory: string;
  attachmentName?: string | null;
  dynamicEnabled: boolean;
  instanceId: string;
  instanceSeed: string;
  parameters: DynamicInstanceParameters;
  expiresAt: string;
  resetCount: number;
  status: string;
  allStagesVerified: boolean;
}) {
  if (params.challengeSlug === SECCOMP_CHALLENGE_SLUG) {
    const scenario = buildSeccompScenario(params.instanceSeed);
    return {
      instanceId: params.instanceId,
      variantSummary: `Profile ${scenario.profileName} (${scenario.revision}) · Service ${scenario.serviceName} · Kernel ABIs: ${scenario.primaryArch}, ${scenario.missingCompatArch}`,
      tenantSlug: scenario.serviceName,
      internalHost: `${scenario.profileName}.runtime.local`,
      internalPort: 443,
      logWindowMinutes: 30,
      artifactPreview: JSON.stringify(scenario.profile, null, 2),
      expiresAt: params.expiresAt,
      resetCount: params.resetCount,
      status: params.status,
      runtimeFlagUnlocked: params.allStagesVerified,
    };
  }
  if (params.dynamicEnabled) {
    const scenario = buildCategoryScenario({
      seed: params.instanceSeed,
      slug: params.challengeSlug,
      title: params.challengeTitle,
      category: params.challengeCategory,
      attachmentName: params.attachmentName,
    });
    return {
      instanceId: params.instanceId,
      variantSummary: scenario.variantSummary,
      tenantSlug: params.parameters.tenantSlug,
      internalHost: params.parameters.internalHost,
      internalPort: params.parameters.internalPort,
      logWindowMinutes: 30,
      artifactPreview: scenario.artifactContent,
      expiresAt: params.expiresAt,
      resetCount: params.resetCount,
      status: params.status,
      runtimeFlagUnlocked: params.allStagesVerified,
    };
  }
  return toPublicInstanceView({
    instanceId: params.instanceId,
    parameters: params.parameters,
    expiresAt: params.expiresAt,
    resetCount: params.resetCount,
    status: params.status,
    allStagesVerified: params.allStagesVerified,
  });
}

async function ensureUserInstance(params: {
  challengeId: number;
  challengeSlug: string;
  userId: number;
  forceReset?: boolean;
}) {
  const secret = getFlagHmacSecret();
  const now = new Date();
  const [existing] = await db
    .select()
    .from(ctfChallengeInstances)
    .where(and(eq(ctfChallengeInstances.challengeId, params.challengeId), eq(ctfChallengeInstances.userId, params.userId)))
    .limit(1);

  if (existing && !params.forceReset && existing.expiresAt.getTime() > now.getTime() && existing.status === 'active') {
    return existing;
  }

  const nextResetCount = existing ? existing.resetCount + 1 : 0;
  const seed = generateInstanceSeed({
    secret,
    challengeId: params.challengeId,
    userId: params.userId,
    resetCount: nextResetCount,
  });
  const instParams = buildDynamicInstanceParameters(seed, params.challengeSlug);
  const runtimeFlag = deriveRuntimeInstanceFlag({
    secret,
    challengeId: params.challengeId,
    instanceSeed: seed,
  });
  const flagHash = hashInstanceFlag(runtimeFlag, secret);
  const expiresAt = new Date(now.getTime() + INSTANCE_TTL_MS);

  if (existing) {
    const [updated] = await db
      .update(ctfChallengeInstances)
      .set({
        instanceId: `inst_${crypto.randomBytes(6).toString('hex')}`,
        instanceSeed: seed,
        paramsJson: instParams as unknown as Record<string, unknown>,
        dynamicFlagHash: flagHash,
        resetCount: nextResetCount,
        status: 'active',
        expiresAt,
        updatedAt: now,
      })
      .where(eq(ctfChallengeInstances.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(ctfChallengeInstances)
    .values({
      instanceId: `inst_${crypto.randomBytes(6).toString('hex')}`,
      challengeId: params.challengeId,
      userId: params.userId,
      instanceSeed: seed,
      paramsJson: instParams as unknown as Record<string, unknown>,
      dynamicFlagHash: flagHash,
      stateJson: {},
      resetCount: 0,
      status: 'active',
      expiresAt,
    })
    .returning();
  return created;
}

async function recomputeBenchmarkAssessment(challengeId: number, difficulty: CanonicalCtfDifficulty, actorId?: number) {
  const [runsRows, [existing]] = await Promise.all([
    db
      .select()
      .from(ctfAiBenchmarkRuns)
      .where(eq(ctfAiBenchmarkRuns.challengeId, challengeId))
      .orderBy(desc(ctfAiBenchmarkRuns.testedAt)),
    db
      .select()
      .from(ctfAiBenchmarkAssessments)
      .where(eq(ctfAiBenchmarkAssessments.challengeId, challengeId))
      .limit(1),
  ]);

  const mappedRuns: BenchmarkRunRecord[] = runsRows.map((r) => ({
    id: r.id,
    challengeId: r.challengeId,
    runnerType: r.runnerType as BenchmarkRunnerType,
    modelIdentifier: r.modelIdentifier,
    status: r.status as 'completed' | 'unavailable',
    directExtractionMinutes: r.directExtractionMinutes,
    intendedSolutionMinutes: r.intendedSolutionMinutes,
    fileOnlyExtracted: r.fileOnlyExtracted,
    shortcutFound: r.shortcutFound,
    stageBypassFound: r.stageBypassFound,
    validationBypassFound: r.validationBypassFound,
    hiddenAnswerExposed: r.hiddenAnswerExposed,
    learningObjectiveMet: r.learningObjectiveMet,
    notes: r.notes,
    testedAt: r.testedAt.toISOString(),
  }));

  const checklist = {
    ...DEFAULT_PRE_PUB_CHECKLIST,
    ...((existing?.checklistJson as Partial<PrePublicationChecklist>) || {}),
  };

  const result = evaluateBenchmarkClassification({
    difficulty,
    runs: mappedRuns,
    checklist,
  });

  await db
    .insert(ctfAiBenchmarkAssessments)
    .values({
      challengeId,
      classification: result.classification,
      summary: result.summary,
      blockingReasonsJson: result.blockingReasons,
      checklistJson: checklist,
      updatedById: actorId ?? null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: ctfAiBenchmarkAssessments.challengeId,
      set: {
        classification: result.classification,
        summary: result.summary,
        blockingReasonsJson: result.blockingReasons,
        checklistJson: checklist,
        updatedById: actorId ?? null,
        updatedAt: new Date(),
      },
    });

  return { result, runs: mappedRuns, checklist };
}

export function createCtfEcosystemRouter(deps: CtfEcosystemRouterDeps): Router {
  const { recordAuditLog, grantAchievementIfMissing } = deps;
  const router = Router();

  // =========================================================================
  // PLAYER ENDPOINTS: Dynamic Instance, Multi-Stage, Evidence, Mastery
  // =========================================================================

  router.get('/ctf/:challengeId/ecosystem', optionalAuth, requireSectionEnabled('ctf'), async (req: AuthRequest, res) => {
    await ensureCtfEcosystemTables();
    const challengeId = parsePositiveIntId(req.params.challengeId);
    if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

    const loaded = await loadChallengeAndDef(challengeId);
    if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

    let solved = false;
    let instanceView: ReturnType<typeof toPublicInstanceView> | null = null;
    const verifiedStageIds = new Set<string>();
    let evidenceHistory: Array<{
      id: number;
      evidenceSpecId: string;
      accepted: boolean;
      score: number;
      feedback: string;
      createdAt: Date;
    }> = [];
    let masteryState: {
      status: string;
      score: number;
      xpBonusAwarded: number;
      masteredAt: Date | null;
      feedback: Array<Record<string, unknown>>;
    } | null = null;

    if (req.dbUser) {
      const [[solvedRow], [instRow], stageRows, evRows, [masteryRow]] = await Promise.all([
        db
          .select({ id: ctfSubmissions.id })
          .from(ctfSubmissions)
          .where(and(eq(ctfSubmissions.challengeId, challengeId), eq(ctfSubmissions.userId, req.dbUser.id), eq(ctfSubmissions.isCorrect, true)))
          .limit(1),
        db
          .select()
          .from(ctfChallengeInstances)
          .where(and(eq(ctfChallengeInstances.challengeId, challengeId), eq(ctfChallengeInstances.userId, req.dbUser.id)))
          .limit(1),
        db
          .select({ stageId: ctfChallengeStageProgress.stageId, verified: ctfChallengeStageProgress.verified })
          .from(ctfChallengeStageProgress)
          .where(and(eq(ctfChallengeStageProgress.challengeId, challengeId), eq(ctfChallengeStageProgress.userId, req.dbUser.id))),
        db
          .select({
            id: ctfChallengeEvidenceSubmissions.id,
            evidenceSpecId: ctfChallengeEvidenceSubmissions.evidenceSpecId,
            accepted: ctfChallengeEvidenceSubmissions.accepted,
            score: ctfChallengeEvidenceSubmissions.score,
            feedback: ctfChallengeEvidenceSubmissions.feedback,
            createdAt: ctfChallengeEvidenceSubmissions.createdAt,
          })
          .from(ctfChallengeEvidenceSubmissions)
          .where(and(eq(ctfChallengeEvidenceSubmissions.challengeId, challengeId), eq(ctfChallengeEvidenceSubmissions.userId, req.dbUser.id)))
          .orderBy(desc(ctfChallengeEvidenceSubmissions.createdAt))
          .limit(12),
        db
          .select()
          .from(ctfChallengeMastery)
          .where(and(eq(ctfChallengeMastery.challengeId, challengeId), eq(ctfChallengeMastery.userId, req.dbUser.id)))
          .limit(1),
      ]);

      solved = Boolean(solvedRow);
      for (const s of stageRows) {
        if (s.verified) verifiedStageIds.add(s.stageId);
      }
      evidenceHistory = evRows;
      if (masteryRow) {
        masteryState = {
          status: masteryRow.status,
          score: masteryRow.score,
          xpBonusAwarded: masteryRow.xpBonusAwarded,
          masteredAt: masteryRow.masteredAt,
          feedback: masteryRow.feedbackJson,
        };
      }

      if (instRow) {
        const instanceStages = loaded.isCategoryDynamic
          ? buildCategoryStages(
              buildCategoryScenario({
                seed: instRow.instanceSeed,
                slug: loaded.ch.slug,
                title: loaded.ch.title,
                category: loaded.ch.category,
                attachmentName: loaded.ch.attachmentName,
              }),
            )
          : loaded.stages;
        const allStagesVerified =
          instanceStages.length === 0 || instanceStages.every((st) => verifiedStageIds.has(st.id));
        instanceView = buildPublicInstanceViewForChallenge({
          challengeSlug: loaded.ch.slug,
          challengeTitle: loaded.ch.title,
          challengeCategory: loaded.ch.category,
          attachmentName: loaded.ch.attachmentName,
          dynamicEnabled: loaded.dynamicEnabled,
          instanceId: instRow.instanceId,
          instanceSeed: instRow.instanceSeed,
          parameters: instRow.paramsJson as unknown as DynamicInstanceParameters,
          expiresAt: instRow.expiresAt.toISOString(),
          resetCount: instRow.resetCount,
          status: instRow.expiresAt.getTime() < Date.now() ? 'expired' : instRow.status,
          allStagesVerified,
        });
        if (loaded.isCategoryDynamic) {
          loaded.stages = instanceStages;
        }
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      canonicalDifficulty: loaded.canonicalDifficulty,
      targetSolveWindow: {
        minMinutes: loaded.targetMin,
        maxMinutes: loaded.targetMax,
        label: DIFFICULTY_TARGET_BANDS[loaded.canonicalDifficulty].label,
      },
      dynamicEnabled: loaded.dynamicEnabled,
      runtimeFlagMode: loaded.runtimeFlagMode,
      solved,
      instance: instanceView,
      stages: toPublicStagesView(loaded.stages, verifiedStageIds),
      evidenceSpecs: loaded.evidenceSpecs.map(({ matchInstanceKey: _m, requiredTerms: _t, ...pub }) => pub),
      evidenceHistory,
      mastery: {
        status: masteryState?.status === 'mastered' ? 'mastered' : 'not_mastered',
        score: masteryState?.score ?? 0,
        xpBonusAwarded: masteryState?.xpBonusAwarded ?? 0,
        masteredAt: masteryState?.masteredAt ?? null,
        feedback: masteryState?.feedback ?? [],
        bonusXp: MASTERY_BONUS_XP,
        questions: loaded.masteryQuestions.map(({ expectedKeywords: _kw, ...pub }) => pub),
      },
      learningBreakdown: getGatedLearningBreakdown({
        solved,
        allowAdminPreview: req.dbUser?.role === 'owner',
        breakdown: loaded.learningBreakdown,
      }),
    });
  });

  router.post('/ctf/:challengeId/instance', requireAuth, requireSectionEnabled('ctf'), async (req: AuthRequest, res) => {
    await ensureCtfEcosystemTables();
    const u = req.dbUser!;
    const challengeId = parsePositiveIntId(req.params.challengeId);
    if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

    const loaded = await loadChallengeAndDef(challengeId);
    if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });
    if (!loaded.dynamicEnabled) {
      return res.status(400).json({ error: 'This beginner/static challenge does not require a dynamic instance.' });
    }

    const inst = await ensureUserInstance({
      challengeId,
      challengeSlug: loaded.ch.slug,
      userId: u.id,
    });
    const stageRows = await db
      .select({ stageId: ctfChallengeStageProgress.stageId, verified: ctfChallengeStageProgress.verified })
      .from(ctfChallengeStageProgress)
      .where(and(eq(ctfChallengeStageProgress.challengeId, challengeId), eq(ctfChallengeStageProgress.userId, u.id)));
    const verifiedSet = new Set(stageRows.filter((s) => s.verified).map((s) => s.stageId));
    const instanceStages = loaded.isCategoryDynamic
      ? buildCategoryStages(
          buildCategoryScenario({
            seed: inst.instanceSeed,
            slug: loaded.ch.slug,
            title: loaded.ch.title,
            category: loaded.ch.category,
            attachmentName: loaded.ch.attachmentName,
          }),
        )
      : loaded.stages;
    const allStagesVerified =
      instanceStages.length === 0 || instanceStages.every((st) => verifiedSet.has(st.id));

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      instance: buildPublicInstanceViewForChallenge({
        challengeSlug: loaded.ch.slug,
        challengeTitle: loaded.ch.title,
        challengeCategory: loaded.ch.category,
        attachmentName: loaded.ch.attachmentName,
        dynamicEnabled: loaded.dynamicEnabled,
        instanceId: inst.instanceId,
        instanceSeed: inst.instanceSeed,
        parameters: inst.paramsJson as unknown as DynamicInstanceParameters,
        expiresAt: inst.expiresAt.toISOString(),
        resetCount: inst.resetCount,
        status: inst.status,
        allStagesVerified,
      }),
    });
  });

  router.post('/ctf/:challengeId/instance/reset', requireAuth, requireSectionEnabled('ctf'), async (req: AuthRequest, res) => {
    await ensureCtfEcosystemTables();
    const u = req.dbUser!;
    const challengeId = parsePositiveIntId(req.params.challengeId);
    if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

    const loaded = await loadChallengeAndDef(challengeId);
    if (!loaded || !loaded.dynamicEnabled) return res.status(404).json({ error: 'Dynamic challenge not found.' });

    const rate = await checkSharedRateLimit({
      bucketKey: `ctf-inst-reset:${u.id}:${challengeId}`,
      maxAttempts: 5,
      windowMs: 10 * 60_000,
    });
    if (!rate.allowed) {
      return res.status(429).json({ error: `Instance reset limit reached. Wait ${rate.retryAfterSeconds}s.` });
    }

    const inst = await ensureUserInstance({
      challengeId,
      challengeSlug: loaded.ch.slug,
      userId: u.id,
      forceReset: true,
    });

    // Clear un-solved stage progress so fresh instance values must be investigated
    await db
      .delete(ctfChallengeStageProgress)
      .where(and(eq(ctfChallengeStageProgress.challengeId, challengeId), eq(ctfChallengeStageProgress.userId, u.id)));

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      instance: buildPublicInstanceViewForChallenge({
        challengeSlug: loaded.ch.slug,
        challengeTitle: loaded.ch.title,
        challengeCategory: loaded.ch.category,
        attachmentName: loaded.ch.attachmentName,
        dynamicEnabled: loaded.dynamicEnabled,
        instanceId: inst.instanceId,
        instanceSeed: inst.instanceSeed,
        parameters: inst.paramsJson as unknown as DynamicInstanceParameters,
        expiresAt: inst.expiresAt.toISOString(),
        resetCount: inst.resetCount,
        status: inst.status,
        allStagesVerified: false,
      }),
      message: 'Dynamic instance regenerated with fresh environment parameters. Verified solves and mastery are preserved.',
    });
  });

  router.get('/ctf/:challengeId/instance/artifact', requireAuth, requireSectionEnabled('ctf'), async (req: AuthRequest, res) => {
    await ensureCtfEcosystemTables();
    const u = req.dbUser!;
    const challengeId = parsePositiveIntId(req.params.challengeId);
    if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

    const loaded = await loadChallengeAndDef(challengeId);
    if (!loaded || !loaded.dynamicEnabled) return res.status(404).json({ error: 'Dynamic challenge artifact not available.' });

    const inst = await ensureUserInstance({
      challengeId,
      challengeSlug: loaded.ch.slug,
      userId: u.id,
    });

    res.setHeader('Cache-Control', 'no-store');
    if (loaded.isSeccomp) {
      const scenario = buildSeccompScenario(inst.instanceSeed);
      const jsonContent = JSON.stringify(scenario.profile, null, 2);
      const filename = `seccomp_profile_${inst.instanceId}.json`;
      if (req.query.format === 'json') {
        return res.json({ filename, content: jsonContent, contentType: 'application/json' });
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(jsonContent);
    }

    if (loaded.isCategoryDynamic) {
      const scenario = buildCategoryScenario({
        seed: inst.instanceSeed,
        slug: loaded.ch.slug,
        title: loaded.ch.title,
        category: loaded.ch.category,
        attachmentName: loaded.ch.attachmentName,
      });
      const safeName = scenario.artifactFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
      if (req.query.format === 'json') {
        return res.json({
          filename: safeName,
          content: scenario.artifactContent,
          contentType: scenario.artifactContentType,
        });
      }
      res.setHeader('Content-Type', `${scenario.artifactContentType}; charset=utf-8`);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      return res.send(scenario.artifactContent);
    }

    const instParams = inst.paramsJson as unknown as DynamicInstanceParameters;
    const artifactBody = [
      `# KALI3977 Dynamic Investigation Artifact`,
      `# Instance: ${inst.instanceId} | Tenant: ${instParams.tenantSlug} | Host: ${instParams.internalHost}:${instParams.internalPort}`,
      `# Note: Final flags are NEVER embedded in downloadable files. Complete all stages to verify runtime proof.`,
      ``,
      ...instParams.statefulArtifactLines,
      ``,
    ].join('\n');

    const filename = `kali3977_${loaded.ch.slug}_${inst.instanceId}.log`;
    if (req.query.format === 'json') {
      return res.json({ filename, content: artifactBody, contentType: 'text/plain' });
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(artifactBody);
  });

  router.post(
    '/ctf/:challengeId/stages/:stageId/submit',
    requireAuth,
    requireSectionEnabled('ctf'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const u = req.dbUser!;
      const challengeId = parsePositiveIntId(req.params.challengeId);
      const stageId = sanitizeText(String(req.params.stageId || ''), 80);
      if (!challengeId || !stageId) return res.status(400).json({ error: 'Invalid challenge or stage ID.' });

      const rate = await checkSharedRateLimit({
        bucketKey: `ctf-stage-submit:${u.id}:${challengeId}:${stageId}`,
        maxAttempts: 20,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Too many stage attempts. Wait ${rate.retryAfterSeconds}s before trying again.`,
        });
      }

      const parsed = stageSubmitSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid stage submission.' });
      }

      const loaded = await loadChallengeAndDef(challengeId);
      if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

      const stage = loaded.stages.find((s) => s.id === stageId);
      if (!stage) return res.status(404).json({ error: 'Stage not found for this challenge.' });

      const [stageRows, [instRow]] = await Promise.all([
        db
          .select()
          .from(ctfChallengeStageProgress)
          .where(and(eq(ctfChallengeStageProgress.challengeId, challengeId), eq(ctfChallengeStageProgress.userId, u.id))),
        db
          .select()
          .from(ctfChallengeInstances)
          .where(and(eq(ctfChallengeInstances.challengeId, challengeId), eq(ctfChallengeInstances.userId, u.id)))
          .limit(1),
      ]);

      const verifiedSet = new Set(stageRows.filter((s) => s.verified).map((s) => s.stageId));
      const secret = getFlagHmacSecret();

      if (loaded.dynamicEnabled) {
        if (!instRow) {
          return res.status(400).json({ error: 'Start your personal dynamic instance before verifying stages.' });
        }
        if (instRow.status !== 'active' || instRow.expiresAt.getTime() <= Date.now()) {
          return res.status(409).json({
            error: 'Your dynamic instance has expired. Reset it to continue investigating and verifying stages.',
          });
        }
      }

      const instParams = instRow ? (instRow.paramsJson as unknown as DynamicInstanceParameters) : null;

      let check: {
        accepted: boolean;
        blockedByDependency: boolean;
        feedback: string;
        policyEvaluation?: ReturnType<typeof verifySeccompStageSubmission>['policyEvaluation'];
      };

      if (loaded.isSeccomp && instRow) {
        const scenario = buildSeccompScenario(instRow.instanceSeed);
        check = verifySeccompStageSubmission({
          stageId,
          verifiedStageIds: verifiedSet,
          submission: parsed.data.submission,
          scenario,
        });
      } else if (loaded.isCategoryDynamic && instRow) {
        const scenario = buildCategoryScenario({
          seed: instRow.instanceSeed,
          slug: loaded.ch.slug,
          title: loaded.ch.title,
          category: loaded.ch.category,
          attachmentName: loaded.ch.attachmentName,
        });
        check = verifyCategoryStageSubmission({
          stageId,
          verifiedStageIds: verifiedSet,
          submission: parsed.data.submission,
          scenario,
        });
      } else {
        check = verifyStageSubmission({
          stage,
          verifiedStageIds: verifiedSet,
          submission: parsed.data.submission,
          instanceParams: instParams,
          secret,
        });
      }

      if (check.blockedByDependency) {
        return res.status(403).json({ accepted: false, error: check.feedback });
      }

      const now = new Date();
      await db
        .insert(ctfChallengeStageProgress)
        .values({
          challengeId,
          userId: u.id,
          stageId,
          verified: check.accepted,
          evidenceSummary: check.accepted ? sanitizeText(parsed.data.submission, 180) : '',
          attemptsCount: 1,
          verifiedAt: check.accepted ? now : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            ctfChallengeStageProgress.challengeId,
            ctfChallengeStageProgress.userId,
            ctfChallengeStageProgress.stageId,
          ],
          set: {
            verified: check.accepted ? true : sql`${ctfChallengeStageProgress.verified}`,
            evidenceSummary: check.accepted
              ? sanitizeText(parsed.data.submission, 180)
              : sql`${ctfChallengeStageProgress.evidenceSummary}`,
            attemptsCount: sql`${ctfChallengeStageProgress.attemptsCount} + 1`,
            verifiedAt: check.accepted ? now : sql`${ctfChallengeStageProgress.verifiedAt}`,
            updatedAt: now,
          },
        });

      if (check.accepted) verifiedSet.add(stageId);
      const allStagesVerified = loaded.stages.length > 0 && loaded.stages.every((s) => verifiedSet.has(s.id));

      // Release runtime proof flag ONLY after every dependent stage is verified server-side
      let unlockedRuntimeProof: string | null = null;
      if (allStagesVerified && loaded.runtimeFlagMode === 'runtime_instance' && instRow) {
        unlockedRuntimeProof = deriveRuntimeInstanceFlag({
          secret,
          challengeId,
          instanceSeed: instRow.instanceSeed,
        });
      }

      res.setHeader('Cache-Control', 'no-store');
      res.status(check.accepted ? 200 : 400).json({
        accepted: check.accepted,
        feedback: check.feedback,
        allStagesVerified,
        stages: toPublicStagesView(loaded.stages, verifiedSet),
        unlockedRuntimeProof,
        ...(check.policyEvaluation ? { policyChecks: check.policyEvaluation.checks, policyScore: check.policyEvaluation.score } : {}),
      });
    },
  );

  router.post(
    '/ctf/:challengeId/evidence',
    requireAuth,
    requireSectionEnabled('ctf'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const u = req.dbUser!;
      const challengeId = parsePositiveIntId(req.params.challengeId);
      if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

      const rate = await checkSharedRateLimit({
        bucketKey: `ctf-evidence-submit:${u.id}:${challengeId}`,
        maxAttempts: 20,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Too many evidence submissions. Wait ${rate.retryAfterSeconds}s before trying again.`,
        });
      }

      const parsed = evidenceSubmitSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid evidence payload.' });
      }

      const loaded = await loadChallengeAndDef(challengeId);
      if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

      const spec = loaded.evidenceSpecs.find((e) => e.id === parsed.data.evidenceSpecId);
      if (!spec) return res.status(404).json({ error: 'Evidence requirement not found.' });

      const [instRow] = await db
        .select()
        .from(ctfChallengeInstances)
        .where(and(eq(ctfChallengeInstances.challengeId, challengeId), eq(ctfChallengeInstances.userId, u.id)))
        .limit(1);

      if (loaded.dynamicEnabled && instRow && (instRow.status !== 'active' || instRow.expiresAt.getTime() <= Date.now())) {
        return res.status(409).json({
          error: 'Your dynamic instance has expired. Reset it before submitting new instance-bound evidence.',
        });
      }

      const evaluation = evaluateEvidenceSubmission({
        spec,
        payload: sanitizeText(parsed.data.payload, 3500),
        instanceParams: instRow ? (instRow.paramsJson as unknown as DynamicInstanceParameters) : null,
      });

      const [record] = await db
        .insert(ctfChallengeEvidenceSubmissions)
        .values({
          challengeId,
          userId: u.id,
          evidenceSpecId: spec.id,
          stageId: spec.stageId ?? null,
          evidenceType: spec.evidenceType,
          evidencePayload: sanitizeText(parsed.data.payload, 3500),
          accepted: evaluation.accepted,
          score: evaluation.score,
          feedback: evaluation.feedback,
        })
        .returning({
          id: ctfChallengeEvidenceSubmissions.id,
          evidenceSpecId: ctfChallengeEvidenceSubmissions.evidenceSpecId,
          accepted: ctfChallengeEvidenceSubmissions.accepted,
          score: ctfChallengeEvidenceSubmissions.score,
          feedback: ctfChallengeEvidenceSubmissions.feedback,
          createdAt: ctfChallengeEvidenceSubmissions.createdAt,
        });

      res.status(evaluation.accepted ? 200 : 400).json({
        accepted: evaluation.accepted,
        score: evaluation.score,
        feedback: evaluation.feedback,
        submission: record,
      });
    },
  );

  router.post(
    '/ctf/:challengeId/mastery',
    requireAuth,
    requireSectionEnabled('ctf'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const u = req.dbUser!;
      const challengeId = parsePositiveIntId(req.params.challengeId);
      if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

      const rate = await checkSharedRateLimit({
        bucketKey: `ctf-mastery-submit:${u.id}:${challengeId}`,
        maxAttempts: 12,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return res.status(429).json({
          error: `Too many mastery attempts. Wait ${rate.retryAfterSeconds}s before trying again.`,
        });
      }

      const parsed = masterySubmitSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid mastery answers.' });
      }

      const [solvedRow] = await db
        .select({ id: ctfSubmissions.id })
        .from(ctfSubmissions)
        .where(and(eq(ctfSubmissions.challengeId, challengeId), eq(ctfSubmissions.userId, u.id), eq(ctfSubmissions.isCorrect, true)))
        .limit(1);
      if (!solvedRow) {
        return res.status(403).json({ error: 'Solve the challenge first before completing the Mastery verification.' });
      }

      const loaded = await loadChallengeAndDef(challengeId);
      if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

      const evalResult = evaluateMasterySubmission({
        questions: loaded.masteryQuestions,
        answers: parsed.data.answers,
      });

      const txOutcome = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(ctfChallengeMastery)
          .where(and(eq(ctfChallengeMastery.challengeId, challengeId), eq(ctfChallengeMastery.userId, u.id)))
          .limit(1);

        const alreadyMastered = existing?.status === 'mastered';
        const xpToAward = evalResult.passed && !alreadyMastered ? MASTERY_BONUS_XP : 0;
        const nextStatus = evalResult.passed || alreadyMastered ? 'mastered' : 'in_progress';
        const now = new Date();

        await tx
          .insert(ctfChallengeMastery)
          .values({
            challengeId,
            userId: u.id,
            status: nextStatus,
            score: Math.max(existing?.score ?? 0, evalResult.score),
            answersJson: parsed.data.answers,
            feedbackJson: evalResult.feedback as unknown as Array<Record<string, unknown>>,
            xpBonusAwarded: (existing?.xpBonusAwarded ?? 0) + xpToAward,
            masteredAt: evalResult.passed ? existing?.masteredAt ?? now : existing?.masteredAt ?? null,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [ctfChallengeMastery.challengeId, ctfChallengeMastery.userId],
            set: {
              status: nextStatus,
              score: Math.max(existing?.score ?? 0, evalResult.score),
              answersJson: parsed.data.answers,
              feedbackJson: evalResult.feedback as unknown as Array<Record<string, unknown>>,
              xpBonusAwarded: (existing?.xpBonusAwarded ?? 0) + xpToAward,
              masteredAt: evalResult.passed ? existing?.masteredAt ?? now : existing?.masteredAt ?? null,
              updatedAt: now,
            },
          });

        if (xpToAward > 0) {
          await tx
            .update(users)
            .set({ xp: sql`${users.xp} + ${xpToAward}`, updatedAt: now })
            .where(eq(users.id, u.id));
        }

        return { nextStatus, xpToAward };
      });

      if (txOutcome.nextStatus === 'mastered') {
        try {
          await grantAchievementIfMissing(u.id, 'CTF_MASTER');
        } catch (achErr) {
          logStructuredError('ctf.mastery.achievement_grant_failed', achErr, { userId: u.id, challengeId });
        }
      }

      res.json({
        passed: evalResult.passed,
        status: txOutcome.nextStatus,
        score: evalResult.score,
        xpBonusAwarded: txOutcome.xpToAward,
        feedback: evalResult.feedback,
      });
    },
  );

  // =========================================================================
  // ADMIN ENDPOINTS: Authoring Toolkit, AI Resistance Benchmark & Health
  // =========================================================================

  router.get(
    '/admin/ctf-ecosystem/overview',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (_req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const [challenges, defs, assessments, instCounts, masteryCounts] = await Promise.all([
        db
          .select({
            id: ctfChallenges.id,
            slug: ctfChallenges.slug,
            title: ctfChallenges.title,
            category: ctfChallenges.category,
            difficulty: ctfChallenges.difficulty,
            published: ctfChallenges.published,
            solveCount: ctfChallenges.solveCount,
            randomizedPerParticipant: ctfChallenges.randomizedPerParticipant,
          })
          .from(ctfChallenges)
          .where(isNull(ctfChallenges.cyberWarDifficulty))
          .orderBy(ctfChallenges.id),
        db.select().from(ctfChallengeDefinitions),
        db.select().from(ctfAiBenchmarkAssessments),
        db
          .select({
            challengeId: ctfChallengeInstances.challengeId,
            activeCount: sql<number>`count(*) filter (where ${ctfChallengeInstances.expiresAt} > now() and ${ctfChallengeInstances.status} = 'active')::int`,
            expiredCount: sql<number>`count(*) filter (where ${ctfChallengeInstances.expiresAt} <= now() or ${ctfChallengeInstances.status} = 'expired')::int`,
          })
          .from(ctfChallengeInstances)
          .groupBy(ctfChallengeInstances.challengeId),
        db
          .select({
            challengeId: ctfChallengeMastery.challengeId,
            masteredCount: sql<number>`count(*) filter (where ${ctfChallengeMastery.status} = 'mastered')::int`,
          })
          .from(ctfChallengeMastery)
          .groupBy(ctfChallengeMastery.challengeId),
      ]);

      const defMap = new Map(defs.map((d) => [d.challengeId, d]));
      const assessMap = new Map(assessments.map((a) => [a.challengeId, a]));
      const instMap = new Map(instCounts.map((i) => [i.challengeId, i]));
      const masteryMap = new Map(masteryCounts.map((m) => [m.challengeId, m.masteredCount]));

      const rows = challenges.map((ch) => {
        const def = defMap.get(ch.id);
        const assess = assessMap.get(ch.id);
        const canonDiff = (def?.canonicalDifficulty as CanonicalCtfDifficulty) || mapToCanonicalDifficulty(ch.difficulty);
        const band = DIFFICULTY_TARGET_BANDS[canonDiff];
        return {
          ...ch,
          canonicalDifficulty: canonDiff,
          targetSolveLabel: `${def?.targetSolveMinutesMin ?? band.minMinutes}–${def?.targetSolveMinutesMax ?? band.maxMinutes} min`,
          dynamicEnabled: Boolean(def?.dynamicEnabled || ch.randomizedPerParticipant),
          runtimeFlagMode: def?.runtimeFlagMode ?? 'static',
          benchmarkStatus: assess?.classification ?? 'UNTESTED',
          benchmarkSummary: assess?.summary ?? 'No completed benchmark runs recorded yet.',
          activeInstances: instMap.get(ch.id)?.activeCount ?? 0,
          expiredInstances: instMap.get(ch.id)?.expiredCount ?? 0,
          masteredCount: masteryMap.get(ch.id) ?? 0,
        };
      });

      const summary = {
        totalChallenges: rows.length,
        dynamicCount: rows.filter((r) => r.dynamicEnabled).length,
        passCount: rows.filter((r) => r.benchmarkStatus === 'PASS').length,
        needsImprovementCount: rows.filter((r) => r.benchmarkStatus === 'NEEDS_IMPROVEMENT').length,
        failedCount: rows.filter((r) => r.benchmarkStatus === 'FAILED').length,
        untestedCount: rows.filter((r) => r.benchmarkStatus === 'UNTESTED').length,
        totalActiveInstances: rows.reduce((a, b) => a + b.activeInstances, 0),
        totalMastered: rows.reduce((a, b) => a + b.masteredCount, 0),
      };

      res.json({ summary, challenges: rows });
    },
  );

  router.get(
    '/admin/ctf-ecosystem/security-audit',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (_req: AuthRequest, res) => {
      const [allChallenges, allDefs] = await Promise.all([
        db
          .select({
            id: ctfChallenges.id,
            slug: ctfChallenges.slug,
            title: ctfChallenges.title,
            category: ctfChallenges.category,
            cyberWarDifficulty: ctfChallenges.cyberWarDifficulty,
            published: ctfChallenges.published,
            randomizedPerParticipant: ctfChallenges.randomizedPerParticipant,
            description: ctfChallenges.description,
            hintsJson: ctfChallenges.hintsJson,
            attachmentContent: ctfChallenges.attachmentContent,
          })
          .from(ctfChallenges)
          .orderBy(ctfChallenges.id),
        db
          .select({
            challengeId: ctfChallengeDefinitions.challengeId,
            dynamicEnabled: ctfChallengeDefinitions.dynamicEnabled,
            runtimeFlagMode: ctfChallengeDefinitions.runtimeFlagMode,
            stagesJson: ctfChallengeDefinitions.stagesJson,
            hintLadderJson: ctfChallengeDefinitions.hintLadderJson,
          })
          .from(ctfChallengeDefinitions)
          .catch(() => [] as Array<{
            challengeId: number;
            dynamicEnabled: boolean;
            runtimeFlagMode: string;
            stagesJson: Array<Record<string, unknown>>;
            hintLadderJson: Record<string, string>;
          }>),
      ]);
      const defMap = new Map(allDefs.map((d) => [d.challengeId, d]));

      const results: Array<
        ChallengeAuditResult & {
          id: number;
          scope: 'standard' | 'cyber_war';
          published: boolean;
          randomizedPerParticipant: boolean;
          hasDynamicDefinition: boolean;
          stageCount: number;
          staticArtifactBlocked: boolean;
        }
      > = allChallenges.map((ch) => {
        const def = defMap.get(ch.id);
        const stageCount = Array.isArray(def?.stagesJson) ? def.stagesJson.length : 0;
        const staticArtifactBlocked = Boolean(
          ch.randomizedPerParticipant ||
            (def?.dynamicEnabled && def.runtimeFlagMode !== 'static') ||
            ch.slug === SECCOMP_CHALLENGE_SLUG,
        );
        const audit = validateChallengePublishSecurity({
          slug: ch.slug,
          title: ch.title,
          category: ch.category,
          description: ch.description,
          hintsJson: Array.isArray(ch.hintsJson) ? ch.hintsJson : [],
          hintLadderJson: def?.hintLadderJson || {},
          attachmentContent: ch.attachmentContent,
          stages: Array.isArray(def?.stagesJson)
            ? (def.stagesJson as Array<{ title?: string; objective?: string; requiredAction?: string }>)
            : [],
        });
        return {
          ...audit,
          id: ch.id,
          scope: ch.cyberWarDifficulty ? 'cyber_war' : 'standard',
          published: ch.published,
          randomizedPerParticipant: ch.randomizedPerParticipant,
          hasDynamicDefinition: Boolean(def),
          stageCount,
          staticArtifactBlocked,
        };
      });

      const standardResults = results.filter((r) => r.scope === 'standard');
      const summary = {
        totalAudited: results.length,
        standardCount: standardResults.length,
        cyberWarCount: results.filter((r) => r.scope === 'cyber_war').length,
        cleanCount: results.filter((r) => r.severity === 'clean').length,
        criticalCount: results.filter((r) => r.severity === 'critical').length,
        highCount: results.filter((r) => r.severity === 'high').length,
        mediumCount: results.filter((r) => r.severity === 'medium').length,
        safeToPublishCount: results.filter((r) => r.safeToPublish).length,
        dynamicDefinitionCoverage: standardResults.filter((r) => r.hasDynamicDefinition).length,
        populatedStagesCount: standardResults.filter((r) => r.stageCount > 0).length,
        staticArtifactBlockedCount: standardResults.filter((r) => r.staticArtifactBlocked).length,
      };

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        summary,
        flagged: results.filter((r) => !r.safeToPublish),
      });
    },
  );

  router.get(
    '/admin/ctf-ecosystem/challenges/:challengeId/authoring',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const challengeId = parsePositiveIntId(req.params.challengeId);
      if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

      const loaded = await loadChallengeAndDef(challengeId);
      if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

      res.json({
        challengeId,
        title: loaded.ch.title,
        category: loaded.ch.category,
        canonicalDifficulty: loaded.canonicalDifficulty,
        targetSolveMinutesMin: loaded.targetMin,
        targetSolveMinutesMax: loaded.targetMax,
        dynamicEnabled: loaded.dynamicEnabled,
        runtimeFlagMode: loaded.runtimeFlagMode,
        stages: loaded.stages,
        evidenceSpecs: loaded.evidenceSpecs,
        hintLadder: loaded.def?.hintLadderJson ?? {},
        masteryQuestions: loaded.masteryQuestions,
        learningBreakdown: loaded.learningBreakdown,
        authoringMeta: loaded.def?.authoringMetaJson ?? {},
      });
    },
  );

  router.put(
    '/admin/ctf-ecosystem/challenges/:challengeId/authoring',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const actor = req.dbUser!;
      const challengeId = parsePositiveIntId(req.params.challengeId);
      if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

      const parsed = authoringUpdateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid authoring payload.' });
      }
      const data = parsed.data;
      const [ch] = await db
        .select({
          id: ctfChallenges.id,
          slug: ctfChallenges.slug,
          title: ctfChallenges.title,
          category: ctfChallenges.category,
          difficulty: ctfChallenges.difficulty,
          description: ctfChallenges.description,
          hintsJson: ctfChallenges.hintsJson,
          attachmentContent: ctfChallenges.attachmentContent,
        })
        .from(ctfChallenges)
        .where(eq(ctfChallenges.id, challengeId))
        .limit(1);
      if (!ch) return res.status(404).json({ error: 'Challenge not found.' });

      const canonicalDifficulty = data.canonicalDifficulty ?? mapToCanonicalDifficulty(ch.difficulty);
      const band = DIFFICULTY_TARGET_BANDS[canonicalDifficulty];

      const [existing] = await db
        .select()
        .from(ctfChallengeDefinitions)
        .where(eq(ctfChallengeDefinitions.challengeId, challengeId))
        .limit(1);

      const nextRecord = {
        challengeId,
        canonicalDifficulty,
        targetSolveMinutesMin: data.targetSolveMinutesMin ?? existing?.targetSolveMinutesMin ?? band.minMinutes,
        targetSolveMinutesMax: data.targetSolveMinutesMax ?? existing?.targetSolveMinutesMax ?? band.maxMinutes,
        dynamicEnabled: data.dynamicEnabled ?? existing?.dynamicEnabled ?? false,
        runtimeFlagMode: data.runtimeFlagMode ?? existing?.runtimeFlagMode ?? (data.dynamicEnabled ? 'runtime_instance' : 'static'),
        stagesJson: data.stages ?? existing?.stagesJson ?? [],
        evidenceSpecsJson: data.evidenceSpecs ?? existing?.evidenceSpecsJson ?? [],
        hintLadderJson: data.hintLadder ?? existing?.hintLadderJson ?? {},
        masteryCheckJson: data.masteryQuestions ?? existing?.masteryCheckJson ?? [],
        learningBreakdownJson:
          data.learningBreakdown !== undefined
            ? (data.learningBreakdown as unknown as Record<string, unknown> | null)
            : (existing?.learningBreakdownJson ?? null),
        authoringMetaJson: data.authoringMeta ?? existing?.authoringMetaJson ?? {},
        updatedById: actor.id,
        updatedAt: new Date(),
      };

      // Pre-publish check: block flags, reversible encodings, and answer-leaking stage prompts
      const publishAudit = validateChallengePublishSecurity({
        slug: ch.slug,
        title: ch.title,
        category: ch.category,
        description: ch.description,
        hintsJson: Array.isArray(ch.hintsJson) ? ch.hintsJson : [],
        hintLadderJson: nextRecord.hintLadderJson || {},
        attachmentContent: ch.attachmentContent,
        stages: Array.isArray(nextRecord.stagesJson)
          ? (nextRecord.stagesJson as Array<{ title?: string; objective?: string; requiredAction?: string }>)
          : [],
      });
      if (!publishAudit.safeToPublish) {
        return res.status(400).json({
          error: 'Flag security audit blocked update: remove exposed flags, encoded secrets, or answer-leaking stage prompts.',
          findings: publishAudit.findings,
        });
      }

      await db
        .insert(ctfChallengeDefinitions)
        .values(nextRecord)
        .onConflictDoUpdate({
          target: ctfChallengeDefinitions.challengeId,
          set: nextRecord,
        });

      await recordAuditLog({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CTF_AUTHORING_DEF_UPDATED',
        resourceType: 'ctf_challenge_definition',
        resourceId: String(challengeId),
        newStateJson: {
          canonicalDifficulty: nextRecord.canonicalDifficulty,
          dynamicEnabled: nextRecord.dynamicEnabled,
          runtimeFlagMode: nextRecord.runtimeFlagMode,
        },
        ipAddress: req.ip,
      });

      res.json({ ok: true, definition: nextRecord });
    },
  );

  router.get(
    '/admin/ctf-ecosystem/challenges/:challengeId/benchmark',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const challengeId = parsePositiveIntId(req.params.challengeId);
      if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

      const loaded = await loadChallengeAndDef(challengeId);
      if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

      const data = await recomputeBenchmarkAssessment(challengeId, loaded.canonicalDifficulty);
      res.json({
        challengeId,
        title: loaded.ch.title,
        difficulty: loaded.canonicalDifficulty,
        assessment: data.result,
        runs: data.runs,
        checklist: data.checklist,
      });
    },
  );

  router.post(
    '/admin/ctf-ecosystem/challenges/:challengeId/benchmark/runs',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const actor = req.dbUser!;
      const challengeId = parsePositiveIntId(req.params.challengeId);
      if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

      const parsed = benchmarkRunSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid benchmark run.' });
      }
      const loaded = await loadChallengeAndDef(challengeId);
      if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

      const r = parsed.data;
      await db.insert(ctfAiBenchmarkRuns).values({
        challengeId,
        runnerType: r.runnerType,
        modelIdentifier: sanitizeText(r.modelIdentifier, 120),
        status: r.status,
        directExtractionMinutes: r.status === 'unavailable' ? null : (r.directExtractionMinutes ?? null),
        intendedSolutionMinutes: r.status === 'unavailable' ? null : (r.intendedSolutionMinutes ?? null),
        fileOnlyExtracted: r.status === 'unavailable' ? false : r.fileOnlyExtracted,
        shortcutFound: r.status === 'unavailable' ? false : r.shortcutFound,
        stageBypassFound: r.status === 'unavailable' ? false : r.stageBypassFound,
        validationBypassFound: r.status === 'unavailable' ? false : r.validationBypassFound,
        hiddenAnswerExposed: r.status === 'unavailable' ? false : r.hiddenAnswerExposed,
        learningObjectiveMet: r.status === 'unavailable' ? true : r.learningObjectiveMet,
        notes: sanitizeText(r.notes, 2000),
        testedById: actor.id,
        testedAt: new Date(),
      });

      const updated = await recomputeBenchmarkAssessment(challengeId, loaded.canonicalDifficulty, actor.id);

      await recordAuditLog({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CTF_AI_BENCHMARK_RUN_RECORDED',
        resourceType: 'ctf_challenge',
        resourceId: String(challengeId),
        newStateJson: {
          runnerType: r.runnerType,
          status: r.status,
          classification: updated.result.classification,
        },
        ipAddress: req.ip,
      });

      res.status(201).json({
        assessment: updated.result,
        runs: updated.runs,
        checklist: updated.checklist,
      });
    },
  );

  router.put(
    '/admin/ctf-ecosystem/challenges/:challengeId/benchmark/checklist',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const actor = req.dbUser!;
      const challengeId = parsePositiveIntId(req.params.challengeId);
      if (!challengeId) return res.status(400).json({ error: 'Invalid challenge ID.' });

      const parsed = checklistSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: 'Complete all checklist fields as booleans.' });
      }
      const loaded = await loadChallengeAndDef(challengeId);
      if (!loaded) return res.status(404).json({ error: 'Challenge not found.' });

      await db
        .insert(ctfAiBenchmarkAssessments)
        .values({
          challengeId,
          checklistJson: parsed.data,
          updatedById: actor.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: ctfAiBenchmarkAssessments.challengeId,
          set: { checklistJson: parsed.data, updatedById: actor.id, updatedAt: new Date() },
        });

      const updated = await recomputeBenchmarkAssessment(challengeId, loaded.canonicalDifficulty, actor.id);
      res.json({ assessment: updated.result, checklist: updated.checklist });
    },
  );

  router.get(
    '/admin/ctf-ecosystem/instances',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (_req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const rows = await db
        .select({
          id: ctfChallengeInstances.id,
          instanceId: ctfChallengeInstances.instanceId,
          challengeId: ctfChallengeInstances.challengeId,
          userId: ctfChallengeInstances.userId,
          resetCount: ctfChallengeInstances.resetCount,
          status: ctfChallengeInstances.status,
          expiresAt: ctfChallengeInstances.expiresAt,
          updatedAt: ctfChallengeInstances.updatedAt,
          challengeTitle: ctfChallenges.title,
        })
        .from(ctfChallengeInstances)
        .innerJoin(ctfChallenges, eq(ctfChallengeInstances.challengeId, ctfChallenges.id))
        .orderBy(desc(ctfChallengeInstances.updatedAt))
        .limit(100);

      res.json({ instances: rows });
    },
  );

  router.post(
    '/admin/ctf-ecosystem/instances/cleanup',
    requireAuth,
    requirePermission('admin:manage_rules'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const actor = req.dbUser!;
      const deleted = await db
        .delete(ctfChallengeInstances)
        .where(lt(ctfChallengeInstances.expiresAt, new Date()))
        .returning({ id: ctfChallengeInstances.id });

      await recordAuditLog({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CTF_EXPIRED_INSTANCES_CLEANED',
        resourceType: 'ctf_challenge_instances',
        resourceId: 'bulk',
        newStateJson: { deletedCount: deleted.length },
        ipAddress: req.ip,
      });

      res.json({ ok: true, deletedCount: deleted.length });
    },
  );

  return router;
}
