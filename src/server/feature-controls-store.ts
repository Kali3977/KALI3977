import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, platformSettings, users } from '../db/schema.ts';
import {
  DEFAULT_GLOBAL_FEATURE_CONTROLS,
  mergeGlobalFeatureControls,
  normalizeAllEventOverridesMap,
  normalizeEventOverrides,
  resolveEffectiveFeatureMap,
  type AllEventFeatureOverridesMap,
  type EventFeatureOverrides,
  type GlobalFeatureControls,
  type GlobalFeatureKey,
} from '../lib/domain/feature-controls.ts';

export const GLOBAL_FEATURE_CONTROLS_KEY = 'feature_controls_global';
export const EVENT_FEATURE_OVERRIDES_KEY = 'feature_controls_event_overrides';

export async function getStoredGlobalFeatureControls(): Promise<{
  controls: GlobalFeatureControls;
  updatedAt: string | null;
  updatedByEmail: string | null;
}> {
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, GLOBAL_FEATURE_CONTROLS_KEY))
      .limit(1);

    if (!row) {
      return {
        controls: { ...DEFAULT_GLOBAL_FEATURE_CONTROLS },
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
      controls: mergeGlobalFeatureControls(row.valueJson),
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      updatedByEmail,
    };
  } catch {
    return {
      controls: { ...DEFAULT_GLOBAL_FEATURE_CONTROLS },
      updatedAt: null,
      updatedByEmail: null,
    };
  }
}

export async function getStoredEventFeatureOverrides(): Promise<AllEventFeatureOverridesMap> {
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, EVENT_FEATURE_OVERRIDES_KEY))
      .limit(1);
    if (!row) return {};
    return normalizeAllEventOverridesMap(row.valueJson);
  } catch {
    return {};
  }
}

export async function getEffectivePublicFeatureControls(): Promise<{
  global: GlobalFeatureControls;
  effectiveGlobal: GlobalFeatureControls;
  eventOverrides: AllEventFeatureOverridesMap;
  updatedAt: string | null;
}> {
  const [{ controls, updatedAt }, eventOverrides] = await Promise.all([
    getStoredGlobalFeatureControls(),
    getStoredEventFeatureOverrides(),
  ]);
  return {
    global: controls,
    effectiveGlobal: resolveEffectiveFeatureMap(controls),
    eventOverrides,
    updatedAt,
  };
}

export async function saveGlobalFeatureControls(params: {
  actorId: number;
  actorEmail: string;
  patch: Partial<GlobalFeatureControls>;
  ipAddress?: string;
}): Promise<{
  controls: GlobalFeatureControls;
  previous: GlobalFeatureControls;
  changedKeys: GlobalFeatureKey[];
}> {
  const { controls: previous } = await getStoredGlobalFeatureControls();
  const next: GlobalFeatureControls = mergeGlobalFeatureControls({
    ...previous,
    ...params.patch,
  });

  const changedKeys = (Object.keys(next) as GlobalFeatureKey[]).filter(
    (k) => previous[k] !== next[k],
  );

  await db
    .insert(platformSettings)
    .values({
      key: GLOBAL_FEATURE_CONTROLS_KEY,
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

  await db.insert(auditLogs).values({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    action: 'FEATURE_CONTROLS_GLOBAL_UPDATED',
    resourceType: 'feature_controls',
    resourceId: GLOBAL_FEATURE_CONTROLS_KEY,
    previousStateJson: previous as unknown as Record<string, unknown>,
    newStateJson: {
      ...next,
      changedKeys,
    } as unknown as Record<string, unknown>,
    success: true,
    ipAddress: params.ipAddress ?? '0.0.0.0',
  });

  return { controls: next, previous, changedKeys };
}

export async function saveEventFeatureOverrides(params: {
  actorId: number;
  actorEmail: string;
  competitionId: number;
  patch: EventFeatureOverrides;
  ipAddress?: string;
}): Promise<{
  eventOverrides: EventFeatureOverrides;
  allOverrides: AllEventFeatureOverridesMap;
  previous: EventFeatureOverrides;
  changedKeys: GlobalFeatureKey[];
}> {
  const allCurrent = await getStoredEventFeatureOverrides();
  const keyStr = String(params.competitionId);
  const previous = normalizeEventOverrides(allCurrent[keyStr]);
  const nextEventOverrides = normalizeEventOverrides({
    ...previous,
    ...params.patch,
  });

  const changedKeys = (Object.keys(params.patch) as GlobalFeatureKey[]).filter(
    (k) => (previous[k] ?? 'inherit') !== (nextEventOverrides[k] ?? 'inherit'),
  );

  const nextAll: AllEventFeatureOverridesMap = {
    ...allCurrent,
    [keyStr]: nextEventOverrides,
  };

  await db
    .insert(platformSettings)
    .values({
      key: EVENT_FEATURE_OVERRIDES_KEY,
      valueJson: nextAll as unknown as Record<string, unknown>,
      updatedById: params.actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: nextAll as unknown as Record<string, unknown>,
        updatedById: params.actorId,
        updatedAt: new Date(),
      },
    });

  await db.insert(auditLogs).values({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    action: 'FEATURE_CONTROLS_EVENT_UPDATED',
    resourceType: 'feature_controls',
    resourceId: `competition:${params.competitionId}`,
    previousStateJson: previous as unknown as Record<string, unknown>,
    newStateJson: {
      competitionId: params.competitionId,
      overrides: nextEventOverrides,
      changedKeys,
    } as unknown as Record<string, unknown>,
    success: true,
    ipAddress: params.ipAddress ?? '0.0.0.0',
  });

  return {
    eventOverrides: nextEventOverrides,
    allOverrides: nextAll,
    previous,
    changedKeys,
  };
}

export async function getFeatureControlAuditLogs(limit = 40) {
  try {
    return await db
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
      .where(eq(auditLogs.resourceType, 'feature_controls'))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
  } catch {
    return [];
  }
}
