import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, platformSettings } from '../db/schema.ts';
import {
  ADMIN_PREMIUM_SETTINGS_KEY,
  classifyAdminPremiumAction,
  getDefaultAdminPremiumConfig,
  sanitizeAdminPremiumConfig,
  type AdminPremiumConfig,
} from '../lib/domain/admin-premium.ts';

interface CachedAdminPremium {
  config: AdminPremiumConfig;
  fetchedAt: number;
}

const CACHE_TTL_MS = 2000;
let cachedState: CachedAdminPremium | null = null;

export function invalidateAdminPremiumCache() {
  cachedState = null;
}

export async function getAdminPremiumConfig(forceRefresh = false): Promise<AdminPremiumConfig> {
  const now = Date.now();
  if (!forceRefresh && cachedState && now - cachedState.fetchedAt < CACHE_TTL_MS) {
    return cachedState.config;
  }

  try {
    const rows = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, ADMIN_PREMIUM_SETTINGS_KEY))
      .limit(1);

    const parsed = rows[0]?.valueJson
      ? sanitizeAdminPremiumConfig(rows[0].valueJson, getDefaultAdminPremiumConfig())
      : getDefaultAdminPremiumConfig();

    cachedState = { config: parsed, fetchedAt: now };
    return parsed;
  } catch (err) {
    console.error('[admin-premium-store] Failed to read config:', err);
    return cachedState?.config ?? getDefaultAdminPremiumConfig();
  }
}

export async function updateAdminPremiumConfig(
  actor: { id: number; email: string; role: string },
  patch: Partial<AdminPremiumConfig>,
  ipAddress: string | null = null,
): Promise<{
  previous: AdminPremiumConfig;
  current: AdminPremiumConfig;
  action: string;
}> {
  const previous = await getAdminPremiumConfig(true);
  const nowIso = new Date().toISOString();

  const merged = sanitizeAdminPremiumConfig(
    {
      ...previous,
      ...patch,
      updatedAt: nowIso,
      updatedByEmail: actor.email,
    },
    previous,
  );

  const action = classifyAdminPremiumAction(previous, merged, false);

  await db
    .insert(platformSettings)
    .values({
      key: ADMIN_PREMIUM_SETTINGS_KEY,
      valueJson: merged as unknown as Record<string, unknown>,
      updatedById: actor.id,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: merged as unknown as Record<string, unknown>,
        updatedById: actor.id,
        updatedAt: new Date(),
      },
    });

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    resourceType: 'admin_premium',
    resourceId: ADMIN_PREMIUM_SETTINGS_KEY,
    previousStateJson: previous as unknown as Record<string, unknown>,
    newStateJson: merged as unknown as Record<string, unknown>,
    ipAddress: (ipAddress || '').slice(0, 64),
  });

  cachedState = { config: merged, fetchedAt: Date.now() };
  return { previous, current: merged, action };
}

export async function resetAdminPremiumConfig(
  actor: { id: number; email: string; role: string },
  ipAddress: string | null = null,
): Promise<{
  previous: AdminPremiumConfig;
  current: AdminPremiumConfig;
  action: string;
}> {
  const previous = await getAdminPremiumConfig(true);
  const defaults = getDefaultAdminPremiumConfig();
  const current: AdminPremiumConfig = {
    ...defaults,
    updatedAt: new Date().toISOString(),
    updatedByEmail: actor.email,
  };
  const action = classifyAdminPremiumAction(previous, current, true);

  await db
    .insert(platformSettings)
    .values({
      key: ADMIN_PREMIUM_SETTINGS_KEY,
      valueJson: current as unknown as Record<string, unknown>,
      updatedById: actor.id,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: current as unknown as Record<string, unknown>,
        updatedById: actor.id,
        updatedAt: new Date(),
      },
    });

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    resourceType: 'admin_premium',
    resourceId: ADMIN_PREMIUM_SETTINGS_KEY,
    previousStateJson: previous as unknown as Record<string, unknown>,
    newStateJson: current as unknown as Record<string, unknown>,
    ipAddress: (ipAddress || '').slice(0, 64),
  });

  cachedState = { config: current, fetchedAt: Date.now() };
  return { previous, current, action };
}

export async function listAdminPremiumAuditHistory(limit = 25) {
  const rows = await db
    .select({
      id: auditLogs.id,
      actorEmail: auditLogs.actorEmail,
      action: auditLogs.action,
      previousStateJson: auditLogs.previousStateJson,
      newStateJson: auditLogs.newStateJson,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(eq(auditLogs.resourceType, 'admin_premium'))
    .orderBy(desc(auditLogs.createdAt))
    .limit(Math.min(100, Math.max(1, limit)));

  return rows.map((r) => ({
    id: r.id,
    actorEmail: r.actorEmail,
    action: r.action,
    previousState: r.previousStateJson,
    newState: r.newStateJson,
    ipAddress: r.ipAddress,
    createdAt: r.createdAt.toISOString(),
  }));
}
