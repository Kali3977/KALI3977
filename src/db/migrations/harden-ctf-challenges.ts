import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../index.ts';
import { ctfChallengeDefinitions, ctfChallenges, platformSettings } from '../schema.ts';
import { SEEDED_CTF_CHALLENGES } from '../seed-ctf-books.ts';
import { hashFlag } from '../../lib/domain/security.ts';
import { validateChallengePublishSecurity } from '../../lib/domain/ctf-flag-audit.ts';
import {
  buildDefaultEvidenceSpecs,
  DIFFICULTY_TARGET_BANDS,
  mapToCanonicalDifficulty,
} from '../../lib/domain/ctf-dynamic-engine.ts';
import {
  buildCategoryLearningBreakdown,
  buildCategoryMasteryQuestions,
  buildCategoryScenario,
  buildCategoryStages,
} from '../../lib/domain/ctf-category-engine.ts';
import {
  SECCOMP_CHALLENGE_SLUG,
  SECCOMP_LEARNING_BREAKDOWN,
  buildSeccompMasteryQuestions,
  buildSeccompStages,
} from '../../lib/domain/ctf-seccomp-engine.ts';

export const HARDENING_MIGRATION_VERSION = '2026-12-22-ctf-hardening-v2';

export interface MigrationPlanEntry {
  slug: string;
  challengeId: number | null;
  canonicalDifficulty: string;
  stageCount: number;
  attachmentWillUpdate: boolean;
  flagHashWillDisable: boolean;
  safeToPublish: boolean;
  findingsCount: number;
}

export function buildHardeningMigrationPlan(
  existingRows: Array<{
    id: number;
    slug: string;
    attachmentContent: string | null;
    randomizedPerParticipant: boolean;
  }>,
): MigrationPlanEntry[] {
  const bySlug = new Map(existingRows.map((r) => [r.slug, r]));
  const plan: MigrationPlanEntry[] = [];

  for (const ch of SEEDED_CTF_CHALLENGES) {
    const existing = bySlug.get(ch.slug) ?? null;
    const isSeccomp = ch.slug === SECCOMP_CHALLENGE_SLUG;
    const canonicalDifficulty = mapToCanonicalDifficulty(ch.difficulty);
    const scenario = isSeccomp
      ? null
      : buildCategoryScenario({
          seed: 'preview',
          slug: ch.slug,
          title: ch.title,
          category: ch.category,
          attachmentName: ch.attachmentName,
        });
    const stages = isSeccomp ? buildSeccompStages() : buildCategoryStages(scenario!);
    const audit = validateChallengePublishSecurity({
      slug: ch.slug,
      title: ch.title,
      category: ch.category,
      description: ch.description,
      hintsJson: ch.hintsJson,
      attachmentContent: ch.attachmentContent,
      knownFlag: ch.flag,
      stages,
    });
    plan.push({
      slug: ch.slug,
      challengeId: existing?.id ?? null,
      canonicalDifficulty,
      stageCount: stages.length,
      attachmentWillUpdate: Boolean(existing && existing.attachmentContent !== ch.attachmentContent),
      flagHashWillDisable: true,
      safeToPublish: audit.safeToPublish,
      findingsCount: audit.findings.length,
    });
  }

  return plan;
}

async function runMigration() {
  const apply = process.argv.includes('--apply');
  const dryRun = !apply || process.argv.includes('--dry-run');

  const existingRows = await db
    .select({
      id: ctfChallenges.id,
      slug: ctfChallenges.slug,
      attachmentContent: ctfChallenges.attachmentContent,
      randomizedPerParticipant: ctfChallenges.randomizedPerParticipant,
    })
    .from(ctfChallenges);

  const plan = buildHardeningMigrationPlan(existingRows);
  const unsafe = plan.filter((p) => !p.safeToPublish);
  if (unsafe.length > 0) {
    console.error('[Migration Aborted] Unsafe challenge definitions detected:', unsafe);
    process.exitCode = 1;
    return;
  }

  const matched = plan.filter((p) => p.challengeId !== null).length;
  console.log(
    JSON.stringify(
      {
        mode: dryRun ? 'dry-run' : 'apply',
        version: HARDENING_MIGRATION_VERSION,
        totalSeedChallenges: plan.length,
        matchedExistingRows: matched,
        unsafeCount: unsafe.length,
        attachmentsNeedingUpdate: plan.filter((p) => p.attachmentWillUpdate).length,
      },
      null,
      2,
    ),
  );

  if (dryRun) {
    console.log('[Dry Run] Zero database rows modified. Re-run with --apply to execute transactionally.');
    return;
  }

  await db.transaction(async (tx) => {
    const bySlug = new Map(existingRows.map((r) => [r.slug, r]));
    for (const ch of SEEDED_CTF_CHALLENGES) {
      const existing = bySlug.get(ch.slug);
      if (!existing) continue;

      const isSeccomp = ch.slug === SECCOMP_CHALLENGE_SLUG;
      const canonicalDifficulty = mapToCanonicalDifficulty(ch.difficulty);
      const band = DIFFICULTY_TARGET_BANDS[canonicalDifficulty];
      const scenario = isSeccomp
        ? null
        : buildCategoryScenario({
            seed: 'preview',
            slug: ch.slug,
            title: ch.title,
            category: ch.category,
            attachmentName: ch.attachmentName,
          });
      const stages = isSeccomp ? buildSeccompStages() : buildCategoryStages(scenario!);
      const evidenceSpecs = buildDefaultEvidenceSpecs({ dynamicEnabled: true });
      const masteryQuestions = isSeccomp
        ? buildSeccompMasteryQuestions()
        : buildCategoryMasteryQuestions(ch.category, ch.title);
      const learningBreakdown = isSeccomp
        ? SECCOMP_LEARNING_BREAKDOWN
        : buildCategoryLearningBreakdown(ch.category, ch.title, ch.explanationAfterSolve || ch.description);
      const disabledStaticFlagHash = hashFlag(`disabled-static:${crypto.randomBytes(32).toString('hex')}`);

      // Preserve challenge ID, solves, submissions, XP, competition links, and prerequisites
      await tx
        .update(ctfChallenges)
        .set({
          description: ch.description,
          hintsJson: ch.hintsJson,
          attachmentName: ch.attachmentName,
          attachmentContent: ch.attachmentContent,
          explanationAfterSolve: ch.explanationAfterSolve,
          flagHash: disabledStaticFlagHash,
          randomizedPerParticipant: true,
          updatedAt: new Date(),
        })
        .where(eq(ctfChallenges.id, existing.id));

      await tx
        .insert(ctfChallengeDefinitions)
        .values({
          challengeId: existing.id,
          canonicalDifficulty,
          targetSolveMinutesMin: band.minMinutes,
          targetSolveMinutesMax: band.maxMinutes,
          dynamicEnabled: true,
          runtimeFlagMode: 'runtime_instance',
          stagesJson: stages as unknown as Array<Record<string, unknown>>,
          evidenceSpecsJson: evidenceSpecs as unknown as Array<Record<string, unknown>>,
          hintLadderJson: {},
          masteryCheckJson: masteryQuestions as unknown as Array<Record<string, unknown>>,
          learningBreakdownJson: learningBreakdown as unknown as Record<string, unknown>,
          authoringMetaJson: {},
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: ctfChallengeDefinitions.challengeId,
          set: {
            canonicalDifficulty,
            targetSolveMinutesMin: band.minMinutes,
            targetSolveMinutesMax: band.maxMinutes,
            dynamicEnabled: true,
            runtimeFlagMode: 'runtime_instance',
            stagesJson: stages as unknown as Array<Record<string, unknown>>,
            evidenceSpecsJson: evidenceSpecs as unknown as Array<Record<string, unknown>>,
            masteryCheckJson: masteryQuestions as unknown as Array<Record<string, unknown>>,
            learningBreakdownJson: learningBreakdown as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          },
        });
    }

    await tx
      .insert(platformSettings)
      .values({
        key: 'seed_schema_version',
        valueJson: { version: HARDENING_MIGRATION_VERSION, updatedAt: new Date().toISOString() },
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          valueJson: { version: HARDENING_MIGRATION_VERSION, updatedAt: new Date().toISOString() },
          updatedAt: new Date(),
        },
      });
  });

  console.log(`[Apply Complete] Hardened ${matched} standard CTF challenge definitions transactionally.`);
}

const isMain = process.argv[1]?.includes('harden-ctf-challenges');
if (isMain) {
  runMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Migration Failed]', err);
      process.exit(1);
    });
}
