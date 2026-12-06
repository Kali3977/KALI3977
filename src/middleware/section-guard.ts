import { NextFunction, Response } from 'express';
import { asc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { aiMentorConfig, platformSections, platformSettings } from '../db/schema.ts';
import {
  PLATFORM_SECTION_DEFINITIONS,
  buildDefaultSectionStates,
  deriveSectionFlags,
  evaluateSectionAccess,
  getSectionDefinition,
} from '../lib/domain/sections.ts';
import type {
  PlatformModuleKey,
  PlatformSectionState,
  SectionDisplayStatus,
} from '../types/kali.ts';
import { AuthRequest, optionalAuth } from './auth.ts';
import { logStructuredError } from '../lib/domain/security-hardening.ts';
import { TERMINAL_POLICY_SETTING_KEY } from '../lib/domain/terminal-session.ts';

const SECTION_CACHE_TTL_MS = 5_000;

let sectionCache: {
  expiresAt: number;
  rows: PlatformSectionState[];
} | null = null;

export function invalidateSectionCache(): void {
  sectionCache = null;
}

function mapDbRowToSectionState(row: typeof platformSections.$inferSelect): PlatformSectionState {
  const def = getSectionDefinition(row.sectionKey);
  return {
    sectionKey: row.sectionKey as PlatformModuleKey,
    sectionName: def?.sectionName ?? row.sectionName,
    description: def?.description ?? row.description,
    category: def?.category ?? row.category,
    isLockable: def ? def.isLockable : row.isLockable,
    enabledStatus: row.enabledStatus,
    displayStatus: (row.displayStatus as SectionDisplayStatus) || 'enabled',
    maintenanceStatus: row.maintenanceStatus,
    statusMessage: row.statusMessage,
    sortOrder: def?.sortOrder ?? row.sortOrder,
    updatedByEmail: row.updatedByEmail,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function ensurePlatformSectionsSeeded(): Promise<void> {
  const existing = await db.select().from(platformSections);
  const existingByKey = new Map(existing.map((r) => [r.sectionKey, r]));

  // Initial backfill honours existing legacy toggles ONLY when creating rows for the first time
  let legacyControls: Record<string, unknown> = {};
  if (!existingByKey.has('mentor') || !existingByKey.has('community')) {
    const [ctrlRow] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, 'platform_controls'))
      .limit(1);
    legacyControls = (ctrlRow?.valueJson as Record<string, unknown>) || {};
  }

  let terminalPolicyEnabled: boolean | null = null;
  if (!existingByKey.has('terminal')) {
    const [termRow] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, TERMINAL_POLICY_SETTING_KEY))
      .limit(1);
    const val = termRow?.valueJson as { enabled?: unknown } | null | undefined;
    if (val && typeof val.enabled === 'boolean') {
      terminalPolicyEnabled = val.enabled;
    }
  }

  for (const def of PLATFORM_SECTION_DEFINITIONS) {
    const existingRow = existingByKey.get(def.sectionKey);
    if (existingRow) {
      // Keep canonical metadata (isLockable, sectionName, description, category, sortOrder)
      // in sync without ever overwriting persisted enabledStatus/displayStatus/statusMessage.
      if (
        existingRow.isLockable !== def.isLockable ||
        existingRow.sectionName !== def.sectionName ||
        existingRow.description !== def.description ||
        existingRow.category !== def.category ||
        existingRow.sortOrder !== def.sortOrder
      ) {
        const nextFlags = !def.isLockable
          ? deriveSectionFlags({ displayStatus: 'enabled', isLockable: false })
          : null;
        await db
          .update(platformSections)
          .set({
            sectionName: def.sectionName,
            description: def.description,
            category: def.category,
            isLockable: def.isLockable,
            sortOrder: def.sortOrder,
            ...(nextFlags
              ? {
                  enabledStatus: nextFlags.enabledStatus,
                  displayStatus: nextFlags.displayStatus,
                  maintenanceStatus: nextFlags.maintenanceStatus,
                }
              : {}),
          })
          .where(eq(platformSections.sectionKey, def.sectionKey));
      }
      continue;
    }

    let displayStatus: SectionDisplayStatus = def.defaultDisplayStatus;
    if (def.sectionKey === 'mentor' && Boolean(legacyControls.disableAiMentor)) {
      displayStatus = 'disabled';
    } else if (def.sectionKey === 'community' && Boolean(legacyControls.disableCommunity)) {
      displayStatus = 'disabled';
    } else if (def.sectionKey === 'terminal' && terminalPolicyEnabled === false) {
      displayStatus = 'disabled';
    }
    const flags = deriveSectionFlags({ displayStatus, isLockable: def.isLockable });
    await db
      .insert(platformSections)
      .values({
        sectionKey: def.sectionKey,
        sectionName: def.sectionName,
        description: def.description,
        category: def.category,
        isLockable: def.isLockable,
        enabledStatus: flags.enabledStatus,
        displayStatus: flags.displayStatus,
        maintenanceStatus: flags.maintenanceStatus,
        statusMessage: '',
        sortOrder: def.sortOrder,
      })
      .onConflictDoNothing();
  }
}

export async function getPlatformSections(forceRefresh = false): Promise<PlatformSectionState[]> {
  const now = Date.now();
  if (!forceRefresh && sectionCache && sectionCache.expiresAt > now) {
    return sectionCache.rows;
  }

  try {
    let dbRows = await db
      .select()
      .from(platformSections)
      .orderBy(asc(platformSections.sortOrder), asc(platformSections.id));

    const existingMap = new Map(dbRows.map((r) => [r.sectionKey, r]));
    const needsSync =
      dbRows.length === 0 ||
      PLATFORM_SECTION_DEFINITIONS.some((def) => {
        const row = existingMap.get(def.sectionKey);
        return !row || row.isLockable !== def.isLockable;
      });

    if (needsSync) {
      await ensurePlatformSectionsSeeded();
      dbRows = await db
        .select()
        .from(platformSections)
        .orderBy(asc(platformSections.sortOrder), asc(platformSections.id));
    }

    if (dbRows.length === 0) {
      const defaults = buildDefaultSectionStates();
      sectionCache = { expiresAt: now + SECTION_CACHE_TTL_MS, rows: defaults };
      return defaults;
    }

    const byKey = new Map<string, PlatformSectionState>(
      dbRows.map((r) => [r.sectionKey, mapDbRowToSectionState(r)]),
    );
    const merged: PlatformSectionState[] = PLATFORM_SECTION_DEFINITIONS.map((def) => {
      const found = byKey.get(def.sectionKey);
      if (found) return found;
      return {
        sectionKey: def.sectionKey,
        sectionName: def.sectionName,
        description: def.description,
        category: def.category,
        isLockable: def.isLockable,
        enabledStatus: true,
        displayStatus: def.defaultDisplayStatus,
        maintenanceStatus: false,
        statusMessage: '',
        sortOrder: def.sortOrder,
        updatedByEmail: null,
      };
    });
    for (const row of dbRows) {
      if (!getSectionDefinition(row.sectionKey)) {
        merged.push(mapDbRowToSectionState(row));
      }
    }
    sectionCache = { expiresAt: now + SECTION_CACHE_TTL_MS, rows: merged };
    return merged;
  } catch (err) {
    logStructuredError('section_guard.read_failed', err);
    return buildDefaultSectionStates();
  }
}

export async function syncLegacyControlsFromSection(params: {
  sectionKey: string;
  enabled: boolean;
  actorId: number | null;
}): Promise<void> {
  if (params.sectionKey !== 'mentor' && params.sectionKey !== 'community') {
    return;
  }

  const [ctrlRow] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, 'platform_controls'))
    .limit(1);

  const current = (ctrlRow?.valueJson as Record<string, unknown>) || {};
  const nextControls = {
    ...current,
    ...(params.sectionKey === 'mentor' ? { disableAiMentor: !params.enabled } : {}),
    ...(params.sectionKey === 'community' ? { disableCommunity: !params.enabled } : {}),
  };

  await db
    .insert(platformSettings)
    .values({
      key: 'platform_controls',
      valueJson: nextControls,
      updatedById: params.actorId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: nextControls,
        updatedById: params.actorId,
        updatedAt: new Date(),
      },
    });

  if (params.sectionKey === 'mentor') {
    await db
      .update(aiMentorConfig)
      .set({
        enabled: params.enabled,
        updatedById: params.actorId,
        updatedAt: new Date(),
      })
      .where(eq(aiMentorConfig.id, 1));
  }
}

export async function syncSectionFromLegacyToggle(params: {
  sectionKey: 'mentor' | 'community' | 'terminal';
  enabled: boolean;
  actorId: number | null;
  actorEmail: string | null;
  statusMessage?: string;
}): Promise<void> {
  await ensurePlatformSectionsSeeded();
  const displayStatus: SectionDisplayStatus = params.enabled ? 'enabled' : 'disabled';
  const flags = deriveSectionFlags({ displayStatus, isLockable: true });
  const def = getSectionDefinition(params.sectionKey);
  await db
    .insert(platformSections)
    .values({
      sectionKey: params.sectionKey,
      sectionName: def?.sectionName ?? params.sectionKey,
      description: def?.description ?? '',
      category: def?.category ?? 'Tools',
      isLockable: true,
      enabledStatus: flags.enabledStatus,
      displayStatus: flags.displayStatus,
      maintenanceStatus: flags.maintenanceStatus,
      statusMessage: params.statusMessage ?? '',
      sortOrder: def?.sortOrder ?? 99,
      updatedById: params.actorId,
      updatedByEmail: params.actorEmail,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: platformSections.sectionKey,
      set: {
        enabledStatus: flags.enabledStatus,
        displayStatus: flags.displayStatus,
        maintenanceStatus: flags.maintenanceStatus,
        ...(params.statusMessage !== undefined ? { statusMessage: params.statusMessage } : {}),
        updatedById: params.actorId,
        updatedByEmail: params.actorEmail,
        updatedAt: new Date(),
      },
    });
  invalidateSectionCache();
}

export async function isSectionEnabledForRole(
  sectionKey: PlatformModuleKey,
  userRole: string | null | undefined,
): Promise<{ allowed: boolean; httpStatus: 200 | 403 | 503; reason: string; status: SectionDisplayStatus; statusMessage: string }> {
  const sections = await getPlatformSections();
  const section = sections.find((s) => s.sectionKey === sectionKey);
  const evaluation = evaluateSectionAccess({
    section,
    userRole: userRole ?? 'guest',
  });
  return {
    allowed: evaluation.allowed,
    httpStatus: evaluation.httpStatus,
    reason: evaluation.reason,
    status: evaluation.effectiveStatus,
    statusMessage: section?.statusMessage || '',
  };
}

export function requireSectionEnabled(sectionKey: PlatformModuleKey) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const finishCheck = async () => {
      try {
        const result = await isSectionEnabledForRole(sectionKey, req.dbUser?.role ?? 'guest');
        if (!result.allowed) {
          return res.status(result.httpStatus).json({
            error: result.reason,
            code: sectionKey === 'terminal' ? 'TERMINAL_DISABLED' : 'SECTION_UNAVAILABLE',
            sectionKey,
            status: result.status,
            statusMessage: result.statusMessage,
          });
        }
        return next();
      } catch (err) {
        logStructuredError('section_guard.middleware_error', err, { sectionKey });
        return res.status(503).json({
          error: 'Section access policy could not be verified right now. Please retry shortly.',
          code: 'SECTION_CHECK_UNAVAILABLE',
          sectionKey,
        });
      }
    };

    if (!req.dbUser && req.headers.authorization?.startsWith('Bearer ')) {
      return optionalAuth(req, res, () => {
        void finishCheck();
      });
    }
    return finishCheck();
  };
}
