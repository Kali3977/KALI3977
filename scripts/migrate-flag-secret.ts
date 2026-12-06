/**
 * Safe Zero-Downtime Secret Rotation & Legacy Migration Script for KALI3977
 *
 * Re-encrypts stored `users.mfa_secret` rows from a previous secret
 * (`FLAG_HMAC_SECRET_PREVIOUS`, `MFA_ENCRYPTION_KEY_PREVIOUS`, or optional
 * `ALLOW_LEGACY_DEV_SECRET_MIGRATION=true`) onto the active primary key
 * (`MFA_ENCRYPTION_KEY` or `FLAG_HMAC_SECRET`), and audits `ctf_challenges.flag_hash`
 * rows so you know which challenges need flag re-seeding before retiring the old secret.
 *
 * Usage (dry-run by default):
 *   FLAG_HMAC_SECRET="<new-64-hex>" FLAG_HMAC_SECRET_PREVIOUS="<old-secret>" \
 *     npx tsx scripts/migrate-flag-secret.ts
 *
 * Apply changes:
 *   FLAG_HMAC_SECRET="<new-64-hex>" FLAG_HMAC_SECRET_PREVIOUS="<old-secret>" \
 *     npx tsx scripts/migrate-flag-secret.ts --apply
 */
import 'dotenv/config';
import { eq, isNotNull } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import { ctfChallenges, users } from '../src/db/schema.ts';
import { getFlagHmacSecret } from '../src/lib/domain/security.ts';
import { decryptMfaSecret, encryptMfaSecret } from '../src/lib/domain/security-hardening.ts';

async function main() {
  const apply = process.argv.includes('--apply');
  const activeSecret = getFlagHmacSecret();
  if (!activeSecret || activeSecret.length < 16) {
    throw new Error('Active FLAG_HMAC_SECRET must be at least 16 characters.');
  }

  console.log(`[secret-migration] Mode: ${apply ? 'APPLY' : 'DRY-RUN'}`);

  // 1. Re-encrypt MFA secrets onto the active primary key
  const mfaUsers = await db
    .select({
      id: users.id,
      email: users.email,
      mfaEnabled: users.mfaEnabled,
      mfaSecret: users.mfaSecret,
    })
    .from(users)
    .where(isNotNull(users.mfaSecret));

  let mfaAlreadyPrimary = 0;
  let mfaMigrated = 0;
  let mfaUnreadable = 0;

  for (const row of mfaUsers) {
    if (!row.mfaSecret) continue;
    const plaintext = decryptMfaSecret(row.mfaSecret);
    if (!plaintext) {
      mfaUnreadable += 1;
      console.warn(
        `[secret-migration] WARNING: Unable to decrypt MFA secret for user #${row.id}. Ensure FLAG_HMAC_SECRET_PREVIOUS / MFA_ENCRYPTION_KEY_PREVIOUS (or ALLOW_LEGACY_DEV_SECRET_MIGRATION=true) is set.`,
      );
      continue;
    }

    // Check if the secret already decrypts with ONLY the active key
    const explicitPrimary = process.env.MFA_ENCRYPTION_KEY?.trim() || undefined;
    const decryptsWithPrimaryOnly =
      row.mfaSecret.startsWith('enc:v1:') &&
      (explicitPrimary
        ? decryptMfaSecret(row.mfaSecret, explicitPrimary) !== null
        : false);

    if (decryptsWithPrimaryOnly) {
      mfaAlreadyPrimary += 1;
      continue;
    }

    const reEncrypted = encryptMfaSecret(plaintext);
    if (apply) {
      await db
        .update(users)
        .set({ mfaSecret: reEncrypted, updatedAt: new Date() })
        .where(eq(users.id, row.id));
    }
    mfaMigrated += 1;
  }

  // 2. Summarize CTF challenge flag hashes (HMAC-SHA256 is one-way; keep FLAG_HMAC_SECRET_PREVIOUS
  //    configured until custom challenge flags are re-saved or seeded challenges are re-hashed).
  const challengeRows = await db
    .select({ id: ctfChallenges.id, slug: ctfChallenges.slug, flagHash: ctfChallenges.flagHash })
    .from(ctfChallenges);

  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'dry_run',
        mfaTotalRows: mfaUsers.length,
        mfaAlreadyPrimary,
        mfaMigrated,
        mfaUnreadable,
        ctfChallengesTotal: challengeRows.length,
        guidance:
          'Keep FLAG_HMAC_SECRET_PREVIOUS set during the rotation window so existing HMAC-SHA256 flag hashes remain verifiable until re-seeded or updated via Admin Challenge Editor.',
      },
      null,
      2,
    ),
  );

  await pool.end();
}

main().catch((err) => {
  console.error('[secret-migration] Failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
