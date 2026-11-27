import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, platformSettings } from '../db/schema.ts';
import {
  MAINTENANCE_SETTINGS_KEY,
  type MaintenanceConfig,
  getDefaultMaintenanceConfig,
  sanitizeMaintenanceConfig,
} from '../lib/domain/maintenance.ts';

const CACHE_TTL_MS = 3000;
let cachedConfig: MaintenanceConfig | null = null;
let cacheExpiresAt = 0;

export function invalidateMaintenanceCache(): void {
  cachedConfig = null;
  cacheExpiresAt = 0;
}

export async function getMaintenanceConfig(forceRefresh = false): Promise<MaintenanceConfig> {
  const now = Date.now();
  if (!forceRefresh && cachedConfig && now < cacheExpiresAt) {
    return cachedConfig;
  }

  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, MAINTENANCE_SETTINGS_KEY))
      .limit(1);

    let config = row?.valueJson
      ? sanitizeMaintenanceConfig(row.valueJson)
      : getDefaultMaintenanceConfig();

    // Backward compatibility: if legacy platform_controls.maintenanceMode is true and no new row exists yet
    if (!row) {
      const [legacy] = await db
        .select()
        .from(platformSettings)
        .where(eq(platformSettings.key, 'platform_controls'))
        .limit(1);
      const legacyVal = legacy?.valueJson as Record<string, unknown> | undefined;
      if (legacyVal && legacyVal.maintenanceMode === true) {
        config = sanitizeMaintenanceConfig({ enabled: true }, config);
      }
    }

    cachedConfig = config;
    cacheExpiresAt = now + CACHE_TTL_MS;
    return config;
  } catch {
    return cachedConfig ?? getDefaultMaintenanceConfig();
  }
}

export interface MaintenanceActor {
  id: number;
  email: string;
  role: string;
}

export async function updateMaintenanceConfig(
  actor: MaintenanceActor,
  input: unknown,
  ipAddress: string | null,
): Promise<{ previous: MaintenanceConfig; current: MaintenanceConfig; action: string }> {
  const previous = await getMaintenanceConfig(true);
  const nowIso = new Date().toISOString();
  const next = sanitizeMaintenanceConfig(
    {
      ...(typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {}),
      updatedByEmail: actor.email,
      updatedAt: nowIso,
    },
    previous,
  );

  await db
    .insert(platformSettings)
    .values({
      key: MAINTENANCE_SETTINGS_KEY,
      valueJson: next as unknown as Record<string, unknown>,
      updatedById: actor.id,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: next as unknown as Record<string, unknown>,
        updatedById: actor.id,
        updatedAt: new Date(),
      },
    });

  // Sync legacy platform_controls.maintenanceMode flag for full consistency
  try {
    const [legacyRow] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'platform_controls'))
      .limit(1);
    const legacyObj =
      legacyRow?.valueJson && typeof legacyRow.valueJson === 'object'
        ? { ...(legacyRow.valueJson as Record<string, unknown>) }
        : {};
    legacyObj.maintenanceMode = next.enabled;
    await db
      .insert(platformSettings)
      .values({
        key: 'platform_controls',
        valueJson: legacyObj,
        updatedById: actor.id,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          valueJson: legacyObj,
          updatedById: actor.id,
          updatedAt: new Date(),
        },
      });
  } catch {
    // Non-fatal sync
  }

  let action = 'MAINTENANCE_CONFIG_UPDATED';
  if (!previous.enabled && next.enabled) {
    action = 'MAINTENANCE_ENABLED';
  } else if (previous.enabled && !next.enabled) {
    action = 'MAINTENANCE_DISABLED';
  }

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    resourceType: 'platform_maintenance',
    resourceId: MAINTENANCE_SETTINGS_KEY,
    previousStateJson: previous as unknown as Record<string, unknown>,
    newStateJson: next as unknown as Record<string, unknown>,
    success: true,
    ipAddress: ipAddress ?? undefined,
  });

  cachedConfig = next;
  cacheExpiresAt = Date.now() + CACHE_TTL_MS;

  return { previous, current: next, action };
}

export async function listMaintenanceAuditHistory(limit = 30) {
  return db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.resourceType, 'platform_maintenance'))
    .orderBy(desc(auditLogs.createdAt))
    .limit(Math.max(1, Math.min(100, limit)));
}
