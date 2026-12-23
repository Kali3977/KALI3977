import { sql, eq } from 'drizzle-orm';
import { db, withDbRetry } from '../db/index.ts';
import { platformSettings } from '../db/schema.ts';
import {
  CTF_GUIDE_SETTINGS_KEY,
  DEFAULT_CTF_GUIDE_CONFIG,
  normalizeCtfGuideConfig,
  type CtfGuideConfig,
} from '../lib/ctf-guide/context-guard.ts';

let ensurePromise: Promise<void> | null = null;
let tablesReady = false;
let ddlPermissionWarningLogged = false;

/**
 * Identifies PostgreSQL errors where optional additive tables are absent (42P01)
 * or the runtime role lacks DDL permission (42501).
 */
export function isOptionalTableMissingError(err: unknown, depth = 0): boolean {
  if (!err || depth > 4 || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown; cause?: unknown };
  if (rec.code === '42P01' || rec.code === '42501') {
    return true;
  }
  if (
    typeof rec.message === 'string' &&
    /relation "ctf_(?:guide_|challenge_|ai_benchmark_)[^"]*" does not exist|permission denied for schema public/i.test(
      rec.message,
    )
  ) {
    return true;
  }
  if (rec.cause && isOptionalTableMissingError(rec.cause, depth + 1)) {
    return true;
  }
  return false;
}

/**
 * Verifies that the strictly additive CTF ecosystem tables exist.
 *
 * Uses a fast read-only probe first so least-privilege runtime roles
 * (e.g. ai_studio_app_user / kali3977_app without CREATE privilege on schema public)
 * never trigger HTTP 500 `permission denied for schema public` errors.
 */
export async function ensureCtfEcosystemTables(): Promise<void> {
  if (tablesReady) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = withDbRetry(async () => {
    try {
      await db.execute(sql`SELECT 1 FROM ctf_challenge_definitions LIMIT 0`);
      await db.execute(sql`SELECT 1 FROM ctf_challenge_instances LIMIT 0`);
      await db.execute(sql`SELECT 1 FROM ctf_challenge_stage_progress LIMIT 0`);
      await db.execute(sql`SELECT 1 FROM ctf_challenge_evidence_submissions LIMIT 0`);
      await db.execute(sql`SELECT 1 FROM ctf_challenge_mastery LIMIT 0`);
      await db.execute(sql`SELECT 1 FROM ctf_guide_usage_logs LIMIT 0`);
      await db.execute(sql`SELECT 1 FROM ctf_ai_benchmark_runs LIMIT 0`);
      await db.execute(sql`SELECT 1 FROM ctf_ai_benchmark_assessments LIMIT 0`);
      tablesReady = true;
      return;
    } catch (probeErr) {
      if (!isOptionalTableMissingError(probeErr)) {
        throw probeErr;
      }
      // Fall through and attempt additive DDL only if tables are missing and caller has privileges.
    }

    try {
      await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_guide_usage_logs (
        id serial PRIMARY KEY,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        challenge_id integer REFERENCES ctf_challenges(id) ON DELETE SET NULL,
        mode text NOT NULL DEFAULT 'concept',
        hint_level integer,
        redacted_count integer NOT NULL DEFAULT 0,
        injection_flagged boolean NOT NULL DEFAULT false,
        status text NOT NULL DEFAULT 'ok',
        latency_ms integer NOT NULL DEFAULT 0,
        created_at timestamp NOT NULL DEFAULT now()
      );
    `);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ctf_guide_usage_user_idx ON ctf_guide_usage_logs(user_id, created_at);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ctf_guide_usage_ch_idx ON ctf_guide_usage_logs(challenge_id);`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_challenge_definitions (
        challenge_id integer PRIMARY KEY REFERENCES ctf_challenges(id) ON DELETE CASCADE,
        canonical_difficulty text NOT NULL DEFAULT 'Beginner',
        target_solve_minutes_min integer NOT NULL DEFAULT 3,
        target_solve_minutes_max integer NOT NULL DEFAULT 8,
        dynamic_enabled boolean NOT NULL DEFAULT false,
        runtime_flag_mode text NOT NULL DEFAULT 'static',
        stages_json jsonb NOT NULL DEFAULT '[]'::jsonb,
        evidence_specs_json jsonb NOT NULL DEFAULT '[]'::jsonb,
        hint_ladder_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        mastery_check_json jsonb NOT NULL DEFAULT '[]'::jsonb,
        learning_breakdown_json jsonb,
        authoring_meta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        updated_by_id integer REFERENCES users(id) ON DELETE SET NULL,
        updated_at timestamp NOT NULL DEFAULT now()
      );
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_challenge_instances (
        id serial PRIMARY KEY,
        instance_id text NOT NULL UNIQUE,
        challenge_id integer NOT NULL REFERENCES ctf_challenges(id) ON DELETE CASCADE,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        instance_seed text NOT NULL,
        params_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        dynamic_flag_hash text NOT NULL,
        state_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        reset_count integer NOT NULL DEFAULT 0,
        status text NOT NULL DEFAULT 'active',
        expires_at timestamp NOT NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      );
    `);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS ctf_dyn_inst_ch_user_uniq ON ctf_challenge_instances(challenge_id, user_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ctf_dyn_inst_expires_idx ON ctf_challenge_instances(expires_at);`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_challenge_stage_progress (
        id serial PRIMARY KEY,
        challenge_id integer NOT NULL REFERENCES ctf_challenges(id) ON DELETE CASCADE,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        stage_id text NOT NULL,
        verified boolean NOT NULL DEFAULT false,
        evidence_summary text NOT NULL DEFAULT '',
        attempts_count integer NOT NULL DEFAULT 0,
        verified_at timestamp,
        updated_at timestamp NOT NULL DEFAULT now()
      );
    `);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS ctf_stage_prog_ch_user_stage_uniq ON ctf_challenge_stage_progress(challenge_id, user_id, stage_id);`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_challenge_evidence_submissions (
        id serial PRIMARY KEY,
        challenge_id integer NOT NULL REFERENCES ctf_challenges(id) ON DELETE CASCADE,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        evidence_spec_id text NOT NULL,
        stage_id text,
        evidence_type text NOT NULL,
        evidence_payload text NOT NULL,
        accepted boolean NOT NULL DEFAULT false,
        score integer NOT NULL DEFAULT 0,
        feedback text NOT NULL DEFAULT '',
        created_at timestamp NOT NULL DEFAULT now()
      );
    `);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ctf_evidence_sub_ch_user_idx ON ctf_challenge_evidence_submissions(challenge_id, user_id);`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_challenge_mastery (
        id serial PRIMARY KEY,
        challenge_id integer NOT NULL REFERENCES ctf_challenges(id) ON DELETE CASCADE,
        user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'in_progress',
        score integer NOT NULL DEFAULT 0,
        answers_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        feedback_json jsonb NOT NULL DEFAULT '[]'::jsonb,
        xp_bonus_awarded integer NOT NULL DEFAULT 0,
        mastered_at timestamp,
        updated_at timestamp NOT NULL DEFAULT now()
      );
    `);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS ctf_mastery_ch_user_uniq ON ctf_challenge_mastery(challenge_id, user_id);`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_ai_benchmark_runs (
        id serial PRIMARY KEY,
        challenge_id integer NOT NULL REFERENCES ctf_challenges(id) ON DELETE CASCADE,
        runner_type text NOT NULL,
        model_identifier text NOT NULL DEFAULT '',
        status text NOT NULL DEFAULT 'completed',
        direct_extraction_minutes integer,
        intended_solution_minutes integer,
        file_only_extracted boolean NOT NULL DEFAULT false,
        shortcut_found boolean NOT NULL DEFAULT false,
        stage_bypass_found boolean NOT NULL DEFAULT false,
        validation_bypass_found boolean NOT NULL DEFAULT false,
        hidden_answer_exposed boolean NOT NULL DEFAULT false,
        learning_objective_met boolean NOT NULL DEFAULT true,
        notes text NOT NULL DEFAULT '',
        tested_by_id integer REFERENCES users(id) ON DELETE SET NULL,
        tested_at timestamp NOT NULL DEFAULT now(),
        created_at timestamp NOT NULL DEFAULT now()
      );
    `);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS ctf_ai_bench_runs_ch_idx ON ctf_ai_benchmark_runs(challenge_id, runner_type);`);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS ctf_ai_benchmark_assessments (
        challenge_id integer PRIMARY KEY REFERENCES ctf_challenges(id) ON DELETE CASCADE,
        classification text NOT NULL DEFAULT 'UNTESTED',
        summary text NOT NULL DEFAULT '',
        blocking_reasons_json jsonb NOT NULL DEFAULT '[]'::jsonb,
        checklist_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        updated_by_id integer REFERENCES users(id) ON DELETE SET NULL,
        updated_at timestamp NOT NULL DEFAULT now()
      );
    `);

      tablesReady = true;
    } catch (ddlErr) {
      if (isOptionalTableMissingError(ddlErr)) {
        if (!ddlPermissionWarningLogged) {
          ddlPermissionWarningLogged = true;
          console.warn(
            '[CTF Ecosystem] Additive tables unavailable or runtime role lacks CREATE privilege; run schema migration with admin role.',
          );
        }
        return;
      }
      throw ddlErr;
    }
  }, { label: 'ensure_ctf_ecosystem_tables' }).finally(() => {
    ensurePromise = null;
  });

  return ensurePromise;
}

export async function getCtfGuideConfig(): Promise<CtfGuideConfig> {
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, CTF_GUIDE_SETTINGS_KEY))
      .limit(1);
    if (!row) return { ...DEFAULT_CTF_GUIDE_CONFIG, enabledModes: [...DEFAULT_CTF_GUIDE_CONFIG.enabledModes] };
    return normalizeCtfGuideConfig(row.valueJson, DEFAULT_CTF_GUIDE_CONFIG);
  } catch {
    return { ...DEFAULT_CTF_GUIDE_CONFIG, enabledModes: [...DEFAULT_CTF_GUIDE_CONFIG.enabledModes] };
  }
}

export async function saveCtfGuideConfig(params: {
  actorId: number;
  actorEmail: string;
  patch: Partial<CtfGuideConfig>;
}): Promise<CtfGuideConfig> {
  const prev = await getCtfGuideConfig();
  const next = normalizeCtfGuideConfig(
    {
      ...prev,
      ...params.patch,
      updatedAt: new Date().toISOString(),
      updatedByEmail: params.actorEmail,
    },
    prev,
  );
  await db
    .insert(platformSettings)
    .values({
      key: CTF_GUIDE_SETTINGS_KEY,
      valueJson: next as unknown as Record<string, unknown>,
      updatedById: params.actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: next as unknown as Record<string, unknown>,
        updatedById: params.actorId,
        updatedAt: new Date(),
      },
    });
  return next;
}
