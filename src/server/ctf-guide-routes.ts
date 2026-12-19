import { Router } from 'express';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  ctfChallengeDefinitions,
  ctfChallengeInstances,
  ctfChallengeStageProgress,
  ctfChallenges,
  ctfGuideUsageLogs,
  ctfSubmissions,
} from '../db/schema.ts';
import {
  type AuthRequest,
  optionalAuth,
  requireAuth,
  requirePermission,
} from '../middleware/auth.ts';
import { requireSectionEnabled } from '../middleware/section-guard.ts';
import {
  CTF_GUIDE_HINT_LEVEL_LABELS,
  CTF_GUIDE_MODES,
  buildDefaultFiveLevelHint,
  buildSafeGuideContext,
  redactGuideSensitiveText,
  type CtfGuideMode,
} from '../lib/ctf-guide/context-guard.ts';
import { parsePositiveIntId } from '../lib/domain/security-hardening.ts';
import { sanitizeText } from '../lib/domain/security.ts';
import { checkSharedRateLimit } from './rate-limit-store.ts';
import {
  ensureCtfEcosystemTables,
  getCtfGuideConfig,
  saveCtfGuideConfig,
} from './ctf-ecosystem-store.ts';
import { isCtfGuideAiConfigured, runCtfGuideInteraction } from './ctf-guide.ts';

export type GuideAuditLogger = (params: {
  actorId: number | null;
  actorEmail: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  newStateJson?: Record<string, unknown> | null;
  ipAddress?: string;
}) => Promise<void>;

const askGuideSchema = z.object({
  challengeId: z.number().int().positive(),
  mode: z.enum(CTF_GUIDE_MODES as unknown as [CtfGuideMode, ...CtfGuideMode[]]).default('concept'),
  hintLevel: z.number().int().min(1).max(5).optional(),
  question: z.string().trim().min(4).max(1200),
  safeTerminalSummary: z.string().max(900).optional(),
  safeCommandOutput: z.string().max(1800).optional(),
  errorMessage: z.string().max(600).optional(),
  previousHintLevels: z.array(z.number().int().min(1).max(5)).max(5).optional(),
});

const updateGuideConfigSchema = z.object({
  enabled: z.boolean().optional(),
  allowExternalAiNotice: z.boolean().optional(),
  maxHintLevel: z.number().int().min(1).max(5).optional(),
  maxRequestsPerUserPerHour: z.number().int().min(1).max(300).optional(),
  maxRequestsPerUserPerDay: z.number().int().min(1).max(2000).optional(),
  cooldownSeconds: z.number().int().min(0).max(120).optional(),
  enabledModes: z.array(z.enum(CTF_GUIDE_MODES as unknown as [CtfGuideMode, ...CtfGuideMode[]])).min(1).optional(),
  strictNoFlagRedaction: z.boolean().optional(),
});

/**
 * Independent Express router for the Kali3977 CTF Guide.
 * STRICT BOUNDARY: Does not import, share config, or touch the existing AI Mentor.
 */
export function createCtfGuideRouter(deps: { recordAuditLog: GuideAuditLogger }): Router {
  const { recordAuditLog } = deps;
  const router = Router();

  router.get('/ctf-guide/status', optionalAuth, requireSectionEnabled('ctf'), async (_req: AuthRequest, res) => {
    await ensureCtfEcosystemTables();
    const config = await getCtfGuideConfig();
    res.json({
      enabled: config.enabled,
      aiConfigured: isCtfGuideAiConfigured(),
      allowExternalAiNotice: config.allowExternalAiNotice,
      maxHintLevel: config.maxHintLevel,
      enabledModes: config.enabledModes,
      hintLevels: CTF_GUIDE_HINT_LEVEL_LABELS,
      externalAiPolicy:
        'External AI tools (ChatGPT, Claude, Gemini) are welcome for learning and analysis. All challenge completion requirements are verified server-side by Kali3977.',
    });
  });

  router.get(
    '/ctf-guide/challenges/:challengeId/hint/:level',
    requireAuth,
    requireSectionEnabled('ctf'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const u = req.dbUser!;
      const challengeId = parsePositiveIntId(req.params.challengeId);
      const level = Number(req.params.level);
      if (!challengeId || !Number.isInteger(level) || level < 1 || level > 5) {
        return res.status(400).json({ error: 'Invalid challenge ID or hint level (1–5).' });
      }

      const config = await getCtfGuideConfig();
      if (!config.enabled) {
        return res.status(503).json({ error: 'Kali3977 CTF Guide is currently disabled by administrators.' });
      }
      if (level > config.maxHintLevel) {
        return res.status(403).json({ error: `Hint level ${level} is restricted (max level: ${config.maxHintLevel}).` });
      }

      const [ch] = await db
        .select({
          id: ctfChallenges.id,
          title: ctfChallenges.title,
          category: ctfChallenges.category,
          difficulty: ctfChallenges.difficulty,
          hintsJson: ctfChallenges.hintsJson,
          learningObjectivesJson: ctfChallenges.learningObjectivesJson,
          attachmentName: ctfChallenges.attachmentName,
          unlockAfterSlug: ctfChallenges.unlockAfterSlug,
        })
        .from(ctfChallenges)
        .where(and(eq(ctfChallenges.id, challengeId), eq(ctfChallenges.published, true), isNull(ctfChallenges.cyberWarDifficulty)))
        .limit(1);
      if (!ch) return res.status(404).json({ error: 'Challenge not found.' });

      if (ch.unlockAfterSlug) {
        const [prereq] = await db
          .select({ id: ctfChallenges.id, title: ctfChallenges.title })
          .from(ctfChallenges)
          .where(eq(ctfChallenges.slug, ch.unlockAfterSlug))
          .limit(1);
        if (prereq) {
          const solvedPrereq = await db
            .select({ id: ctfSubmissions.id })
            .from(ctfSubmissions)
            .where(and(eq(ctfSubmissions.userId, u.id), eq(ctfSubmissions.challengeId, prereq.id), eq(ctfSubmissions.isCorrect, true)))
            .limit(1);
          if (solvedPrereq.length === 0) {
            return res.status(403).json({ error: `Solve "${prereq.title}" first to access hints for this challenge.` });
          }
        }
      }

      const [def] = await db
        .select({
          hintLadderJson: ctfChallengeDefinitions.hintLadderJson,
          stagesJson: ctfChallengeDefinitions.stagesJson,
        })
        .from(ctfChallengeDefinitions)
        .where(eq(ctfChallengeDefinitions.challengeId, challengeId))
        .limit(1);

      const authoredHint = def?.hintLadderJson?.[String(level)];
      let hintResult: { level: number; label: string; text: string; source: 'authored' | 'structured_fallback' };
      let redactedCount = 0;

      if (typeof authoredHint === 'string' && authoredHint.trim()) {
        const cleaned = redactGuideSensitiveText(authoredHint.trim());
        redactedCount = cleaned.redactedCount;
        hintResult = {
          level,
          label: CTF_GUIDE_HINT_LEVEL_LABELS[level].title,
          text: cleaned.text,
          source: 'authored',
        };
      } else {
        hintResult = buildDefaultFiveLevelHint({
          level,
          category: ch.category,
          difficulty: ch.difficulty,
          learningObjectives: Array.isArray(ch.learningObjectivesJson) ? ch.learningObjectivesJson : [],
          hasAttachment: Boolean(ch.attachmentName),
          hasStages: Array.isArray(def?.stagesJson) && def.stagesJson.length > 0,
          legacyHints: Array.isArray(ch.hintsJson) ? ch.hintsJson : [],
        });
      }

      await db.insert(ctfGuideUsageLogs).values({
        userId: u.id,
        challengeId,
        mode: 'progressive_hint',
        hintLevel: level,
        redactedCount,
        injectionFlagged: false,
        status: 'ok',
        latencyMs: 0,
      });

      res.json({
        hint: hintResult,
        maxHintLevel: config.maxHintLevel,
        note: 'CTF Guide hints teach methodology and never disclose flags or hidden answers.',
      });
    },
  );

  router.post('/ctf-guide/ask', requireAuth, requireSectionEnabled('ctf'), async (req: AuthRequest, res) => {
    await ensureCtfEcosystemTables();
    const u = req.dbUser!;
    const config = await getCtfGuideConfig();
    if (!config.enabled) {
      return res.status(503).json({ error: 'Kali3977 CTF Guide is currently disabled by administrators.' });
    }

    const parsed = askGuideSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid CTF Guide request.' });
    }
    const payload = parsed.data;
    if (!config.enabledModes.includes(payload.mode)) {
      return res.status(403).json({ error: `Guidance mode "${payload.mode}" is currently disabled.` });
    }
    if (payload.hintLevel && payload.hintLevel > config.maxHintLevel) {
      return res.status(403).json({ error: `Hint level ${payload.hintLevel} exceeds the configured maximum (${config.maxHintLevel}).` });
    }

    // Cooldown + hourly/daily per-user rate limit
    if (config.cooldownSeconds > 0) {
      const cd = await checkSharedRateLimit({
        bucketKey: `ctf-guide:cd:${u.id}`,
        maxAttempts: 1,
        windowMs: config.cooldownSeconds * 1000,
      });
      if (!cd.allowed) {
        return res.status(429).json({ error: `Please wait ${cd.retryAfterSeconds}s before asking the CTF Guide again.` });
      }
    }

    const hourly = await checkSharedRateLimit({
      bucketKey: `ctf-guide:hr:${u.id}`,
      maxAttempts: config.maxRequestsPerUserPerHour,
      windowMs: 3600_000,
    });
    if (!hourly.allowed) {
      await db.insert(ctfGuideUsageLogs).values({
        userId: u.id,
        challengeId: payload.challengeId,
        mode: payload.mode,
        hintLevel: payload.hintLevel ?? null,
        status: 'rate_limited',
      });
      return res.status(429).json({ error: `Hourly CTF Guide limit reached (${config.maxRequestsPerUserPerHour}/hr).` });
    }

    const [dailyRows] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(ctfGuideUsageLogs)
      .where(and(eq(ctfGuideUsageLogs.userId, u.id), gte(ctfGuideUsageLogs.createdAt, new Date(Date.now() - 24 * 3600_000))));
    if ((dailyRows?.count ?? 0) >= config.maxRequestsPerUserPerDay) {
      return res.status(429).json({ error: `Daily CTF Guide limit reached (${config.maxRequestsPerUserPerDay}/day).` });
    }

    // Fetch strictly allowlisted public challenge fields (never select flagHash/flagTemplate/referenceWalkthrough)
    const [ch] = await db
      .select({
        id: ctfChallenges.id,
        title: ctfChallenges.title,
        category: ctfChallenges.category,
        difficulty: ctfChallenges.difficulty,
        description: ctfChallenges.description,
        learningObjectivesJson: ctfChallenges.learningObjectivesJson,
        unlockAfterSlug: ctfChallenges.unlockAfterSlug,
      })
      .from(ctfChallenges)
      .where(and(eq(ctfChallenges.id, payload.challengeId), eq(ctfChallenges.published, true), isNull(ctfChallenges.cyberWarDifficulty)))
      .limit(1);
    if (!ch) return res.status(404).json({ error: 'Challenge not found.' });

    if (ch.unlockAfterSlug) {
      const [prereq] = await db
        .select({ id: ctfChallenges.id, title: ctfChallenges.title })
        .from(ctfChallenges)
        .where(eq(ctfChallenges.slug, ch.unlockAfterSlug))
        .limit(1);
      if (prereq) {
        const solvedPrereq = await db
          .select({ id: ctfSubmissions.id })
          .from(ctfSubmissions)
          .where(and(eq(ctfSubmissions.userId, u.id), eq(ctfSubmissions.challengeId, prereq.id), eq(ctfSubmissions.isCorrect, true)))
          .limit(1);
        if (solvedPrereq.length === 0) {
          return res.status(403).json({ error: `Solve "${prereq.title}" first to use the CTF Guide for this challenge.` });
        }
      }
    }

    const [[def], stageProgRows, [instanceRow]] = await Promise.all([
      db
        .select({
          canonicalDifficulty: ctfChallengeDefinitions.canonicalDifficulty,
          stagesJson: ctfChallengeDefinitions.stagesJson,
        })
        .from(ctfChallengeDefinitions)
        .where(eq(ctfChallengeDefinitions.challengeId, ch.id))
        .limit(1),
      db
        .select({ stageId: ctfChallengeStageProgress.stageId, verified: ctfChallengeStageProgress.verified })
        .from(ctfChallengeStageProgress)
        .where(and(eq(ctfChallengeStageProgress.challengeId, ch.id), eq(ctfChallengeStageProgress.userId, u.id))),
      db
        .select({ instanceSeed: ctfChallengeInstances.instanceSeed, paramsJson: ctfChallengeInstances.paramsJson })
        .from(ctfChallengeInstances)
        .where(and(eq(ctfChallengeInstances.challengeId, ch.id), eq(ctfChallengeInstances.userId, u.id)))
        .limit(1),
    ]);

    const verifiedSet = new Set(stageProgRows.filter((s) => s.verified).map((s) => s.stageId));
    const stages = Array.isArray(def?.stagesJson) ? def.stagesJson : [];
    const currentStageObj = stages.find((st) => typeof st.id === 'string' && !verifiedSet.has(st.id));

    // Secrets that must NEVER leak from guide output even accidentally
    const instanceSecrets: string[] = [];
    if (instanceRow?.instanceSeed) instanceSecrets.push(instanceRow.instanceSeed);
    const pJson = (instanceRow?.paramsJson || {}) as Record<string, unknown>;
    if (typeof pJson.compromisedRecordId === 'string') instanceSecrets.push(pJson.compromisedRecordId);

    const safeContext = buildSafeGuideContext({
      challengeId: ch.id,
      title: ch.title,
      category: ch.category,
      difficulty: def?.canonicalDifficulty || ch.difficulty,
      description: ch.description,
      learningObjectives: Array.isArray(ch.learningObjectivesJson) ? ch.learningObjectivesJson : [],
      currentStageTitle: typeof currentStageObj?.title === 'string' ? currentStageObj.title : null,
      currentStageNumber: typeof currentStageObj?.order === 'number' ? currentStageObj.order : null,
      totalStages: stages.length,
      verifiedProgressSummary:
        stages.length > 0 ? `${verifiedSet.size}/${stages.length} stages verified server-side.` : 'Single-stage analysis.',
      previousHintLevels: payload.previousHintLevels ?? [],
      safeTerminalSummary: payload.safeTerminalSummary,
      safeCommandOutput: payload.safeCommandOutput,
      errorMessage: payload.errorMessage,
    });

    try {
      const result = await runCtfGuideInteraction({
        mode: payload.mode,
        hintLevel: payload.hintLevel,
        question: sanitizeText(payload.question, 1200),
        context: safeContext,
        instanceSecrets,
        strictRedaction: config.strictNoFlagRedaction,
      });

      await db.insert(ctfGuideUsageLogs).values({
        userId: u.id,
        challengeId: ch.id,
        mode: payload.mode,
        hintLevel: payload.hintLevel ?? null,
        redactedCount: result.redactedCount,
        injectionFlagged: result.injectionFlagged,
        status: 'ok',
        latencyMs: result.latencyMs,
      });

      return res.json({
        reply: result.reply,
        mode: payload.mode,
        hintLevel: payload.hintLevel ?? null,
        redactedCount: result.redactedCount,
        injectionNotice: result.injectionFlagged
          ? 'Instruction-override patterns in untrusted input were ignored; response covers safe educational guidance only.'
          : null,
        model: result.model,
      });
    } catch (err) {
      const statusCode = (err as { statusCode?: number }).statusCode || 502;
      await db.insert(ctfGuideUsageLogs).values({
        userId: u.id,
        challengeId: ch.id,
        mode: payload.mode,
        hintLevel: payload.hintLevel ?? null,
        status: 'error',
      });
      return res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Unable to reach Kali3977 CTF Guide right now.',
      });
    }
  });

  // =========================================================================
  // Admin Controls for the Separate Kali3977 CTF Guide
  // =========================================================================
  router.get(
    '/admin/ctf-guide/config',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (_req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const config = await getCtfGuideConfig();
      res.json({ config, aiConfigured: isCtfGuideAiConfigured(), availableModes: CTF_GUIDE_MODES });
    },
  );

  router.patch(
    '/admin/ctf-guide/config',
    requireAuth,
    requirePermission('admin:manage_rules'),
    async (req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const actor = req.dbUser!;
      const parsed = updateGuideConfigSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid CTF Guide configuration.' });
      }
      const next = await saveCtfGuideConfig({
        actorId: actor.id,
        actorEmail: actor.email,
        patch: parsed.data,
      });
      await recordAuditLog({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CTF_GUIDE_CONFIG_UPDATED',
        resourceType: 'platform_settings',
        resourceId: 'ctf_guide_config',
        newStateJson: { enabled: next.enabled, maxHintLevel: next.maxHintLevel, strictNoFlagRedaction: next.strictNoFlagRedaction },
        ipAddress: req.ip,
      });
      res.json({ config: next });
    },
  );

  router.get(
    '/admin/ctf-guide/metrics',
    requireAuth,
    requirePermission('admin:manage_content'),
    async (_req: AuthRequest, res) => {
      await ensureCtfEcosystemTables();
      const [totals] = await db
        .select({
          totalRequests: sql<number>`count(*)::int`,
          last24h: sql<number>`count(*) filter (where ${ctfGuideUsageLogs.createdAt} >= now() - interval '24 hours')::int`,
          redactions: sql<number>`coalesce(sum(${ctfGuideUsageLogs.redactedCount}), 0)::int`,
          injectionFlags: sql<number>`count(*) filter (where ${ctfGuideUsageLogs.injectionFlagged})::int`,
          rateLimited: sql<number>`count(*) filter (where ${ctfGuideUsageLogs.status} = 'rate_limited')::int`,
          errors: sql<number>`count(*) filter (where ${ctfGuideUsageLogs.status} = 'error')::int`,
          avgLatencyMs: sql<number>`coalesce(round(avg(${ctfGuideUsageLogs.latencyMs}) filter (where ${ctfGuideUsageLogs.status} = 'ok')), 0)::int`,
        })
        .from(ctfGuideUsageLogs);

      const recent = await db
        .select({
          id: ctfGuideUsageLogs.id,
          userId: ctfGuideUsageLogs.userId,
          challengeId: ctfGuideUsageLogs.challengeId,
          mode: ctfGuideUsageLogs.mode,
          hintLevel: ctfGuideUsageLogs.hintLevel,
          redactedCount: ctfGuideUsageLogs.redactedCount,
          injectionFlagged: ctfGuideUsageLogs.injectionFlagged,
          status: ctfGuideUsageLogs.status,
          latencyMs: ctfGuideUsageLogs.latencyMs,
          createdAt: ctfGuideUsageLogs.createdAt,
        })
        .from(ctfGuideUsageLogs)
        .orderBy(desc(ctfGuideUsageLogs.createdAt))
        .limit(20);

      res.json({ metrics: totals || {}, recentLogs: recent });
    },
  );

  return router;
}
