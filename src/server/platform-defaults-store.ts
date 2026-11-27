import { desc, eq, like } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, platformSettings, users } from '../db/schema.ts';
import {
  INITIAL_PLATFORM_DEFAULTS,
  computeUserDefaultsPropagation,
  getChangedPlatformDefaultKeys,
  mergePlatformDefaults,
  normalizeUserPrefMeta,
  type PlatformDefaultFieldKey,
} from '../lib/domain/platform-defaults.ts';
import { mergeLearningExperienceConfig } from '../lib/domain/learning-experience.ts';
import type {
  PlatformDefaults,
  PlatformDefaultsApplyScope,
  UserPreferenceCustomizationFlags,
  UserPreferenceOverridesMeta,
} from '../types/kali.ts';

export const PLATFORM_DEFAULTS_SETTINGS_KEY = 'platform_defaults';
export const LEARNING_EXPERIENCE_SETTINGS_KEY = 'learning_experience_config';
export const USER_PREF_META_PREFIX = 'user_pref_meta:';

export function getUserPrefMetaKey(userId: number): string {
  return `${USER_PREF_META_PREFIX}${userId}`;
}

export async function getPlatformDefaults(): Promise<{
  defaults: PlatformDefaults;
  updatedAt: string | null;
  updatedByEmail: string | null;
}> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, PLATFORM_DEFAULTS_SETTINGS_KEY))
    .limit(1);

  if (!row) {
    return {
      defaults: mergePlatformDefaults(null),
      updatedAt: null,
      updatedByEmail: null,
    };
  }

  let updatedByEmail: string | null = null;
  if (row.updatedById) {
    const [u] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, row.updatedById))
      .limit(1);
    updatedByEmail = u?.email ?? null;
  }

  return {
    defaults: mergePlatformDefaults(row.valueJson),
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    updatedByEmail,
  };
}

export async function getUserPrefMeta(userId: number): Promise<UserPreferenceOverridesMeta> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, getUserPrefMetaKey(userId)))
    .limit(1);
  return normalizeUserPrefMeta(row?.valueJson ?? null);
}

export async function upsertUserPrefMeta(
  userId: number,
  meta: UserPreferenceOverridesMeta,
): Promise<void> {
  const key = getUserPrefMetaKey(userId);
  await db
    .insert(platformSettings)
    .values({
      key,
      valueJson: meta as unknown as Record<string, unknown>,
      updatedById: userId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: meta as unknown as Record<string, unknown>,
        updatedById: userId,
        updatedAt: new Date(),
      },
    });
}

export async function markUserPreferencesCustomized(
  userId: number,
  updates: {
    landingPage?: PlatformDefaults['defaultLandingPage'];
    customizedFields: Array<keyof UserPreferenceCustomizationFlags>;
  },
): Promise<UserPreferenceOverridesMeta> {
  const current = await getUserPrefMeta(userId);
  const nextCustomized: UserPreferenceCustomizationFlags = { ...current.customized };
  for (const field of updates.customizedFields) {
    nextCustomized[field] = true;
  }
  const nextMeta: UserPreferenceOverridesMeta = {
    landingPage: updates.landingPage ?? current.landingPage ?? null,
    customized: nextCustomized,
  };
  await upsertUserPrefMeta(userId, nextMeta);
  return nextMeta;
}

export async function syncLearningExperienceDefaultLevel(
  level: PlatformDefaults['defaultLearningLevel'],
  actorId: number | null,
): Promise<void> {
  const [leRow] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, LEARNING_EXPERIENCE_SETTINGS_KEY))
    .limit(1);
  const merged = mergeLearningExperienceConfig({
    ...(leRow?.valueJson || {}),
    defaultLearningExperience: level,
  });
  await db
    .insert(platformSettings)
    .values({
      key: LEARNING_EXPERIENCE_SETTINGS_KEY,
      valueJson: merged as unknown as Record<string, unknown>,
      updatedById: actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: merged as unknown as Record<string, unknown>,
        updatedById: actorId,
        updatedAt: new Date(),
      },
    });
}

export async function syncPlatformDefaultLearningLevelFromSectionPanel(
  level: PlatformDefaults['defaultLearningLevel'],
  actorId: number | null,
): Promise<void> {
  const { defaults } = await getPlatformDefaults();
  if (defaults.defaultLearningLevel === level) return;
  const nextDefaults: PlatformDefaults = {
    ...defaults,
    defaultLearningLevel: level,
  };
  await db
    .insert(platformSettings)
    .values({
      key: PLATFORM_DEFAULTS_SETTINGS_KEY,
      valueJson: nextDefaults as unknown as Record<string, unknown>,
      updatedById: actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: nextDefaults as unknown as Record<string, unknown>,
        updatedById: actorId,
        updatedAt: new Date(),
      },
    });
}

export async function saveAndPropagatePlatformDefaults(params: {
  actorId: number;
  actorEmail: string;
  nextDefaults: PlatformDefaults;
  applyScope: PlatformDefaultsApplyScope;
  action: 'PLATFORM_DEFAULTS_UPDATED' | 'PLATFORM_DEFAULTS_RESET';
  ipAddress?: string;
}): Promise<{
  defaults: PlatformDefaults;
  previousDefaults: PlatformDefaults;
  changedKeys: PlatformDefaultFieldKey[];
  affectedUsersCount: number;
}> {
  const { defaults: previousDefaults } = await getPlatformDefaults();
  const { actorId, actorEmail, nextDefaults, applyScope, action, ipAddress } = params;
  const changedKeys = getChangedPlatformDefaultKeys(previousDefaults, nextDefaults);

  await db
    .insert(platformSettings)
    .values({
      key: PLATFORM_DEFAULTS_SETTINGS_KEY,
      valueJson: nextDefaults as unknown as Record<string, unknown>,
      updatedById: actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: nextDefaults as unknown as Record<string, unknown>,
        updatedById: actorId,
        updatedAt: new Date(),
      },
    });

  await syncLearningExperienceDefaultLevel(nextDefaults.defaultLearningLevel, actorId);

  let affectedUsersCount = 0;

  if (applyScope !== 'new_users_only') {
    const [allUsers, allMetaRows] = await Promise.all([
      db
        .select({
          id: users.id,
          appearanceTheme: users.appearanceTheme,
          learningExperience: users.learningExperience,
          preferredLang: users.preferredLang,
          layoutPreference: users.layoutPreference,
          progressionMode: users.progressionMode,
          profileVisibility: users.profileVisibility,
          notificationPrefsJson: users.notificationPrefsJson,
        })
        .from(users),
      db
        .select({
          key: platformSettings.key,
          valueJson: platformSettings.valueJson,
        })
        .from(platformSettings)
        .where(like(platformSettings.key, `${USER_PREF_META_PREFIX}%`)),
    ]);

    const metaByUserId = new Map<number, UserPreferenceOverridesMeta>();
    for (const row of allMetaRows) {
      const idStr = row.key.slice(USER_PREF_META_PREFIX.length);
      const userId = Number(idStr);
      if (Number.isInteger(userId) && userId > 0) {
        metaByUserId.set(userId, normalizeUserPrefMeta(row.valueJson));
      }
    }

    for (const u of allUsers) {
      const plan = computeUserDefaultsPropagation({
        user: u,
        meta: metaByUserId.get(u.id) ?? null,
        previousDefaults,
        nextDefaults,
        changedKeys,
        applyScope,
      });
      if (!plan) continue;

      if (Object.keys(plan.userPatch).length > 0) {
        await db
          .update(users)
          .set({
            ...plan.userPatch,
            updatedAt: new Date(),
          })
          .where(eq(users.id, u.id));
      }

      if (plan.metaChanged) {
        await upsertUserPrefMeta(u.id, plan.nextMeta);
      }

      affectedUsersCount += 1;
    }
  }

  await db.insert(auditLogs).values({
    actorId,
    actorEmail,
    action,
    resourceType: 'platform_settings',
    resourceId: PLATFORM_DEFAULTS_SETTINGS_KEY,
    previousStateJson: previousDefaults as unknown as Record<string, unknown>,
    newStateJson: {
      ...nextDefaults,
      applyScope,
      changedKeys,
      affectedUsersCount,
    } as unknown as Record<string, unknown>,
    success: true,
    ipAddress: ipAddress ?? '0.0.0.0',
  });

  return {
    defaults: nextDefaults,
    previousDefaults,
    changedKeys,
    affectedUsersCount,
  };
}

export async function getPlatformDefaultsAuditLogs(limit = 30) {
  return db
    .select({
      id: auditLogs.id,
      actorEmail: auditLogs.actorEmail,
      action: auditLogs.action,
      resourceId: auditLogs.resourceId,
      previousStateJson: auditLogs.previousStateJson,
      newStateJson: auditLogs.newStateJson,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(eq(auditLogs.resourceId, PLATFORM_DEFAULTS_SETTINGS_KEY))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);
}

export function getInitialPlatformDefaults(): PlatformDefaults {
  return mergePlatformDefaults(INITIAL_PLATFORM_DEFAULTS as unknown as Record<string, unknown>);
}
