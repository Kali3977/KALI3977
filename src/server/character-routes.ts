import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { Router, type Response, type NextFunction } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  characterStudioConfigs,
  dragonCustomAssets,
  userCharacterLoadouts,
} from '../db/schema.ts';
import {
  checkPrivilegedMfaEnforcement,
  optionalAuth,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { calculateLevelFromXp } from '../lib/domain/arena.ts';
import {
  canAccessCharacterStudio,
  DEFAULT_DRAGON_COLORS,
  DEFAULT_DRAGON_EQUIPMENT,
  EVOLUTION_STAGE_ORDER,
  getDefaultCharacterStudioConfig,
  getDefaultUserDragonLoadout,
  resolveDragonLifecycleState,
  resolveEvolutionStageFromXp,
  sanitizeCharacterStudioConfig,
  sanitizeDragonColors,
  sanitizeDragonEquipmentSelection,
  validateDragonLoadoutUpdate,
  validateUploadedGltfAsset,
  type CharacterStudioConfigPayload,
  type DragonLifecycleForm,
  type DragonSavedAppearanceSnapshot,
  type EvolutionStageKey,
  type OperativeAnimationKey,
  type UserCharacterLoadoutSelection,
} from '../lib/domain/character-evolution.ts';
import { resolveEffectiveAdminPremium } from '../lib/domain/admin-premium.ts';
import { getAdminPremiumConfig } from './admin-premium-store.ts';

const DRAGON_ASSETS_DIR = path.resolve(process.cwd(), 'storage', 'dragon-assets');
const SAFE_SLUG_RE = /^[a-z0-9_-]{4,64}$/;

function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const u = req.dbUser;
  if (!u) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const mfaCheck = checkPrivilegedMfaEnforcement(req);
  if (!mfaCheck.allowed) {
    return res.status(403).json({
      code: mfaCheck.code,
      error: mfaCheck.error,
    });
  }
  if (!canAccessCharacterStudio(u.role)) {
    return res.status(403).json({
      error: 'Forbidden: Character Studio requires Super Admin (owner) authorization.',
    });
  }
  return next();
}

async function logStudioAudit(params: {
  actorId: number | null;
  actorEmail: string | null;
  action: string;
  resourceId: string;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  ipAddress?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action,
      resourceType: 'character_studio',
      resourceId: params.resourceId,
      previousStateJson: params.previousState ?? null,
      newStateJson: params.newState ?? null,
      ipAddress: (params.ipAddress || '').slice(0, 64),
    });
  } catch {
    // Non-blocking audit write safeguard
  }
}

async function ensurePublishedCharacterConfig(): Promise<{
  id: number | null;
  version: number;
  label: string;
  publishedAt: string | null;
  config: CharacterStudioConfigPayload;
}> {
  const publishedRows = await db
    .select()
    .from(characterStudioConfigs)
    .where(eq(characterStudioConfigs.status, 'published'))
    .orderBy(desc(characterStudioConfigs.version))
    .limit(1);

  if (publishedRows.length > 0) {
    const row = publishedRows[0];
    return {
      id: row.id,
      version: row.version,
      label: row.label,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : row.updatedAt.toISOString(),
      config: sanitizeCharacterStudioConfig(row.configJson),
    };
  }

  const defaultCfg = getDefaultCharacterStudioConfig();
  const [inserted] = await db
    .insert(characterStudioConfigs)
    .values({
      version: 1,
      label: 'v1 — Default KALI3977 3D Dragon Companion',
      status: 'published',
      configJson: defaultCfg,
      notes: 'Initial published 5-stage Living Dragon Companion configuration.',
      publishedAt: new Date(),
    })
    .returning();

  return {
    id: inserted.id,
    version: inserted.version,
    label: inserted.label,
    publishedAt: inserted.publishedAt
      ? inserted.publishedAt.toISOString()
      : inserted.createdAt.toISOString(),
    config: defaultCfg,
  };
}

function mapLoadoutRow(
  row: typeof userCharacterLoadouts.$inferSelect | undefined,
  defaultAnim: OperativeAnimationKey,
  stageDefaultColors = DEFAULT_DRAGON_COLORS,
  allowAdminStageSelection = false,
): UserCharacterLoadoutSelection {
  if (!row) {
    return {
      ...getDefaultUserDragonLoadout(),
      colors: { ...stageDefaultColors, presetKey: 'kali_emerald' },
      preferredAnimation: defaultAnim,
      preferredStageKey: null,
    };
  }

  const validAnims: OperativeAnimationKey[] = ['idle', 'happy', 'roar', 'victory'];
  const anim = validAnims.includes(row.preferredAnimation as OperativeAnimationKey)
    ? (row.preferredAnimation as OperativeAnimationKey)
    : defaultAnim;

  const colors = sanitizeDragonColors(row.colorsJson, stageDefaultColors);

  const rawEquipWrapper =
    row.equipmentJson && typeof row.equipmentJson === 'object'
      ? (row.equipmentJson as Record<string, unknown>)
      : {};
  const equipmentSource =
    rawEquipWrapper.equipped && typeof rawEquipWrapper.equipped === 'object'
      ? rawEquipWrapper.equipped
      : rawEquipWrapper;
  const equipment = sanitizeDragonEquipmentSelection(equipmentSource);

  let previousAppearance: DragonSavedAppearanceSnapshot | null = null;
  if (rawEquipWrapper.previousAppearance && typeof rawEquipWrapper.previousAppearance === 'object') {
    const prevObj = rawEquipWrapper.previousAppearance as Record<string, unknown>;
    previousAppearance = {
      colors: sanitizeDragonColors(prevObj.colors, stageDefaultColors),
      equipment: sanitizeDragonEquipmentSelection(prevObj.equipment),
      savedAt:
        typeof prevObj.savedAt === 'string' ? prevObj.savedAt : row.updatedAt.toISOString(),
    };
  }

  const rawStageKey: DragonLifecycleForm | null =
    allowAdminStageSelection &&
    typeof rawEquipWrapper.adminPreferredStageKey === 'string' &&
    (rawEquipWrapper.adminPreferredStageKey === 'egg' ||
      EVOLUTION_STAGE_ORDER.includes(rawEquipWrapper.adminPreferredStageKey as EvolutionStageKey))
      ? (rawEquipWrapper.adminPreferredStageKey as DragonLifecycleForm)
      : null;

  const eggHatched = rawEquipWrapper.eggHatched === true;
  const eggHatchedAt =
    typeof rawEquipWrapper.eggHatchedAt === 'string' ? rawEquipWrapper.eggHatchedAt : null;

  return {
    colors,
    equipment,
    preferredAnimation: anim,
    preferredStageKey: rawStageKey,
    eggHatched,
    eggHatchedAt,
    lastSeenStageOrder: Math.max(1, Math.min(5, Number(row.lastSeenStageOrder) || 1)),
    previousAppearance,
  };
}

export function createCharacterRouter() {
  const router = Router();

  // Public / Player-aware Dragon Companion config & progression state
  router.get('/config', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const active = await ensurePublishedCharacterConfig();
      const user = req.dbUser;
      const adminPremiumCfg = await getAdminPremiumConfig();
      const adminPremium = resolveEffectiveAdminPremium(user?.role, adminPremiumCfg);
      const xp = user ? user.xp : 0;
      const levelInfo = calculateLevelFromXp(xp);
      const evolution = resolveEvolutionStageFromXp(xp, active.config);

      let loadout = mapLoadoutRow(
        undefined,
        active.config.defaultAnimation,
        evolution.stage.defaultColors,
        adminPremium.unlockDragonStages,
      );
      let lastSeenStageOrder = 1;

      if (user) {
        const rows = await db
          .select()
          .from(userCharacterLoadouts)
          .where(eq(userCharacterLoadouts.userId, user.id))
          .limit(1);
        loadout = mapLoadoutRow(
          rows[0],
          active.config.defaultAnimation,
          evolution.stage.defaultColors,
          adminPremium.unlockDragonStages,
        );
        lastSeenStageOrder = rows[0]?.lastSeenStageOrder ?? evolution.stageNumber;
      }

      const customAssetsRows = await db
        .select({
          id: dragonCustomAssets.id,
          slug: dragonCustomAssets.slug,
          name: dragonCustomAssets.name,
          stageKey: dragonCustomAssets.stageKey,
          fileName: dragonCustomAssets.fileName,
          mimeType: dragonCustomAssets.mimeType,
          byteSize: dragonCustomAssets.byteSize,
          validationSummary: dragonCustomAssets.validationSummary,
        })
        .from(dragonCustomAssets)
        .where(eq(dragonCustomAssets.enabled, true))
        .orderBy(desc(dragonCustomAssets.createdAt))
        .limit(40);

      const evolutionTriggered = Boolean(user && evolution.stageNumber > lastSeenStageOrder);
      const lifecycle = resolveDragonLifecycleState({
        xp,
        config: active.config,
        eggHatched: loadout.eggHatched,
        eggHatchedAt: loadout.eggHatchedAt,
        preferredForm: loadout.preferredStageKey ?? null,
        adminUnlockStages: adminPremium.unlockDragonStages,
      });

      res.json({
        publishedVersion: {
          id: active.id,
          version: active.version,
          label: active.label,
          publishedAt: active.publishedAt,
        },
        config: active.config,
        customAssets: customAssetsRows.map((a) => ({
          ...a,
          url: `/api/character/assets/${a.slug}`,
        })),
        player: user
          ? {
              authenticated: true,
              userId: user.id,
              displayName: user.displayName,
              username: user.username,
              role: user.role,
              xp,
              level: levelInfo.level,
              levelProgressPct: levelInfo.progressPct,
              ctfPoints: user.ctfPoints,
              evolution,
              lifecycle,
              loadout,
              lastSeenStageOrder,
              evolutionTriggered,
              adminPremium,
            }
          : {
              authenticated: false,
              displayName: 'Guest Challenger',
              username: 'guest',
              role: 'guest',
              xp: 0,
              level: 1,
              levelProgressPct: 0,
              ctfPoints: 0,
              evolution,
              lifecycle,
              loadout,
              lastSeenStageOrder: 1,
              evolutionTriggered: false,
              adminPremium,
            },
      });
    } catch (err) {
      console.error('[character] GET /config failed:', err);
      res.status(500).json({ error: 'Unable to load 3D dragon companion configuration.' });
    }
  });

  // Safe, confined delivery of Super Admin validated .glb / .gltf assets
  router.get('/assets/:slug', async (req, res: Response) => {
    try {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      if (!SAFE_SLUG_RE.test(slug)) {
        return res.status(400).json({ error: 'Invalid asset identifier.' });
      }
      const rows = await db
        .select()
        .from(dragonCustomAssets)
        .where(eq(dragonCustomAssets.slug, slug))
        .limit(1);

      const asset = rows[0];
      if (!asset || !asset.enabled) {
        return res.status(404).json({ error: '3D asset not found.' });
      }

      const resolvedPath = path.resolve(DRAGON_ASSETS_DIR, path.basename(asset.storagePath));
      if (!resolvedPath.startsWith(DRAGON_ASSETS_DIR + path.sep)) {
        return res.status(403).json({ error: 'Asset path outside permitted storage directory.' });
      }

      const data = await fs.readFile(resolvedPath);
      const safeDownloadName = path.basename(asset.storagePath).replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(data);
    } catch {
      return res.status(404).json({ error: '3D asset file unavailable.' });
    }
  });

  // Authenticated player Dragon color & optional equipment save (strict server-side XP & compatibility validation)
  const savePlayerLoadoutHandler = async (req: AuthRequest, res: Response) => {
    try {
      const user = req.dbUser!;
      const [active, adminPremiumCfg] = await Promise.all([
        ensurePublishedCharacterConfig(),
        getAdminPremiumConfig(),
      ]);
      // Server-authoritative role check: NEVER trust any client-supplied role or override flag
      const adminPremium = resolveEffectiveAdminPremium(user.role, adminPremiumCfg);
      const evolution = resolveEvolutionStageFromXp(user.xp, active.config);
      const body = (req.body || {}) as {
        colors?: unknown;
        equipment?: unknown;
        preferredAnimation?: unknown;
        preferredStageKey?: unknown;
      };

      const validation = validateDragonLoadoutUpdate({
        playerXp: user.xp,
        config: active.config,
        requestedColors: body.colors,
        requestedEquipment: body.equipment,
        requestedAnimation: body.preferredAnimation,
        requestedStageKey: body.preferredStageKey,
        adminPremium: {
          unlockDragonStages: adminPremium.unlockDragonStages,
          unlockDragonCosmetics: adminPremium.unlockDragonCosmetics,
        },
      });

      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }

      const existingRows = await db
        .select()
        .from(userCharacterLoadouts)
        .where(eq(userCharacterLoadouts.userId, user.id))
        .limit(1);

      let previousAppearance: DragonSavedAppearanceSnapshot | null = null;
      if (existingRows[0]) {
        const currentMapped = mapLoadoutRow(
          existingRows[0],
          active.config.defaultAnimation,
          evolution.stage.defaultColors,
          adminPremium.unlockDragonStages,
        );
        previousAppearance = {
          colors: currentMapped.colors,
          equipment: currentMapped.equipment,
          savedAt: new Date().toISOString(),
        };
      }

      const existingRawWrapper =
        existingRows[0]?.equipmentJson && typeof existingRows[0].equipmentJson === 'object'
          ? (existingRows[0].equipmentJson as Record<string, unknown>)
          : {};

      const equipmentPayload: Record<string, unknown> = {
        equipped: validation.equipment,
        previousAppearance,
        eggHatched: existingRawWrapper.eggHatched === true,
        eggHatchedAt:
          typeof existingRawWrapper.eggHatchedAt === 'string'
            ? existingRawWrapper.eggHatchedAt
            : null,
      };
      if (adminPremium.unlockDragonStages && validation.preferredStageKey) {
        equipmentPayload.adminPreferredStageKey = validation.preferredStageKey;
      }

      const [saved] = await db
        .insert(userCharacterLoadouts)
        .values({
          userId: user.id,
          preferredAnimation: validation.preferredAnimation,
          colorsJson: validation.colors,
          equipmentJson: equipmentPayload,
          lastSeenStageOrder: Math.max(
            evolution.stageNumber,
            existingRows[0]?.lastSeenStageOrder ?? 1,
          ),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userCharacterLoadouts.userId,
          set: {
            preferredAnimation: validation.preferredAnimation,
            colorsJson: validation.colors,
            equipmentJson: equipmentPayload,
            updatedAt: new Date(),
          },
        })
        .returning();

      return res.json({
        ok: true,
        loadout: mapLoadoutRow(
          saved,
          active.config.defaultAnimation,
          evolution.stage.defaultColors,
          adminPremium.unlockDragonStages,
        ),
        adminPremium,
      });
    } catch (err) {
      console.error('[character] PATCH /me failed:', err);
      return res.status(500).json({ error: 'Unable to save dragon companion customization.' });
    }
  };

  router.patch('/me', requireAuth, savePlayerLoadoutHandler);
  router.put('/me', requireAuth, savePlayerLoadoutHandler);

  // Acknowledge newly reached Dragon Evolution stage so notification persists accurately
  router.post('/me/ack-evolution', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.dbUser!;
      const active = await ensurePublishedCharacterConfig();
      const evolution = resolveEvolutionStageFromXp(user.xp, active.config);

      await db
        .insert(userCharacterLoadouts)
        .values({
          userId: user.id,
          preferredAnimation: active.config.defaultAnimation,
          colorsJson: { ...evolution.stage.defaultColors, presetKey: 'kali_emerald' },
          equipmentJson: { equipped: { ...DEFAULT_DRAGON_EQUIPMENT }, previousAppearance: null },
          lastSeenStageOrder: evolution.stageNumber,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userCharacterLoadouts.userId,
          set: {
            lastSeenStageOrder: evolution.stageNumber,
            updatedAt: new Date(),
          },
        });

      return res.json({ ok: true, lastSeenStageOrder: evolution.stageNumber });
    } catch {
      return res.status(500).json({ error: 'Unable to acknowledge evolution.' });
    }
  });

  // One-time server-verified acknowledgment of Dragon Egg hatching (strictly requires user.xp > 0)
  router.post('/me/ack-hatch', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = req.dbUser!;
      if (user.xp <= 0) {
        return res.status(400).json({
          code: 'HATCH_REQUIRES_XP',
          error: 'Earn your first XP (> 0 XP) before your Scaled Dragon Egg can hatch.',
        });
      }

      const active = await ensurePublishedCharacterConfig();
      const evolution = resolveEvolutionStageFromXp(user.xp, active.config);

      const existingRows = await db
        .select()
        .from(userCharacterLoadouts)
        .where(eq(userCharacterLoadouts.userId, user.id))
        .limit(1);

      const existingWrapper: Record<string, unknown> =
        existingRows[0]?.equipmentJson && typeof existingRows[0].equipmentJson === 'object'
          ? { ...(existingRows[0].equipmentJson as Record<string, unknown>) }
          : { equipped: { ...DEFAULT_DRAGON_EQUIPMENT }, previousAppearance: null };

      const alreadyHatched = existingWrapper.eggHatched === true;
      const hatchedAt =
        alreadyHatched && typeof existingWrapper.eggHatchedAt === 'string'
          ? existingWrapper.eggHatchedAt
          : new Date().toISOString();

      existingWrapper.eggHatched = true;
      existingWrapper.eggHatchedAt = hatchedAt;

      await db
        .insert(userCharacterLoadouts)
        .values({
          userId: user.id,
          preferredAnimation: active.config.defaultAnimation,
          colorsJson: { ...evolution.stage.defaultColors, presetKey: 'kali_emerald' },
          equipmentJson: existingWrapper,
          lastSeenStageOrder: Math.max(1, evolution.stageNumber),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userCharacterLoadouts.userId,
          set: {
            equipmentJson: existingWrapper,
            updatedAt: new Date(),
          },
        });

      return res.json({
        ok: true,
        eggHatched: true,
        eggHatchedAt: hatchedAt,
        alreadyHatched,
        stageKey: evolution.stage.key,
      });
    } catch (err) {
      console.error('[character] POST /me/ack-hatch failed:', err);
      return res.status(500).json({ error: 'Unable to record dragon egg hatching.' });
    }
  });

  return router;
}

export function createCharacterStudioAdminRouter() {
  const router = Router();

  // Strictly enforce Super Admin (owner) + MFA on every Character Studio endpoint
  router.use(requireAuth, requireSuperAdmin);

  // GET /api/admin/character-studio — published config, draft, history, uploaded assets, audit logs
  router.get('/', async (_req: AuthRequest, res: Response) => {
    try {
      const published = await ensurePublishedCharacterConfig();
      const [allVersions, customAssetsRows, recentAudits] = await Promise.all([
        db
          .select()
          .from(characterStudioConfigs)
          .orderBy(desc(characterStudioConfigs.version), desc(characterStudioConfigs.id))
          .limit(40),
        db
          .select({
            id: dragonCustomAssets.id,
            slug: dragonCustomAssets.slug,
            name: dragonCustomAssets.name,
            stageKey: dragonCustomAssets.stageKey,
            fileName: dragonCustomAssets.fileName,
            mimeType: dragonCustomAssets.mimeType,
            byteSize: dragonCustomAssets.byteSize,
            sha256: dragonCustomAssets.sha256,
            validationSummary: dragonCustomAssets.validationSummary,
            enabled: dragonCustomAssets.enabled,
            createdAt: dragonCustomAssets.createdAt,
          })
          .from(dragonCustomAssets)
          .orderBy(desc(dragonCustomAssets.createdAt))
          .limit(40),
        db
          .select({
            id: auditLogs.id,
            actorEmail: auditLogs.actorEmail,
            action: auditLogs.action,
            resourceId: auditLogs.resourceId,
            createdAt: auditLogs.createdAt,
          })
          .from(auditLogs)
          .where(eq(auditLogs.resourceType, 'character_studio'))
          .orderBy(desc(auditLogs.createdAt))
          .limit(25),
      ]);

      const draftRow = allVersions.find((v) => v.status === 'draft') || null;
      const history = allVersions
        .filter((v) => v.status !== 'draft')
        .map((v) => ({
          id: v.id,
          version: v.version,
          label: v.label,
          status: v.status,
          notes: v.notes,
          publishedAt: v.publishedAt ? v.publishedAt.toISOString() : v.updatedAt.toISOString(),
          createdAt: v.createdAt.toISOString(),
          config: sanitizeCharacterStudioConfig(v.configJson),
        }));

      res.json({
        published,
        draft: draftRow
          ? {
              id: draftRow.id,
              version: draftRow.version,
              label: draftRow.label,
              notes: draftRow.notes,
              updatedAt: draftRow.updatedAt.toISOString(),
              config: sanitizeCharacterStudioConfig(draftRow.configJson),
            }
          : null,
        history,
        customAssets: customAssetsRows.map((a) => ({
          ...a,
          url: `/api/character/assets/${a.slug}`,
          createdAt: a.createdAt.toISOString(),
        })),
        auditLogs: recentAudits,
      });
    } catch (err) {
      console.error('[character-studio] GET / failed:', err);
      res.status(500).json({ error: 'Unable to load Character Studio state.' });
    }
  });

  // POST /api/admin/character-studio/assets — Super Admin validated .glb / .gltf upload
  router.post('/assets', express.json({ limit: '8mb' }), async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.dbUser!;
      const body = (req.body || {}) as {
        name?: string;
        stageKey?: string;
        fileName?: string;
        contentBase64?: string;
      };

      const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const rawBase64 = typeof body.contentBase64 === 'string' ? body.contentBase64.trim() : '';
      if (!fileName || !rawBase64) {
        return res.status(400).json({ error: 'fileName and contentBase64 are required.' });
      }

      const cleanedBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64;
      const buffer = Buffer.from(cleanedBase64, 'base64');
      const validation = validateUploadedGltfAsset({ fileName, bytes: new Uint8Array(buffer) });
      if (!validation.valid || !validation.format || !validation.mimeType) {
        return res.status(400).json({ error: validation.error || '3D asset validation failed.' });
      }

      const stageKey =
        typeof body.stageKey === 'string' &&
        (body.stageKey === 'any' || EVOLUTION_STAGE_ORDER.includes(body.stageKey as (typeof EVOLUTION_STAGE_ORDER)[number]))
          ? body.stageKey
          : 'any';

      const displayName =
        typeof body.name === 'string' && body.name.trim().length > 0
          ? body.name.trim().slice(0, 64)
          : fileName.slice(0, 64);

      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      const slug = `dragon_${crypto.randomBytes(6).toString('hex')}`;
      const diskFileName = `${slug}.${validation.format}`;

      await fs.mkdir(DRAGON_ASSETS_DIR, { recursive: true });
      const targetPath = path.resolve(DRAGON_ASSETS_DIR, diskFileName);
      if (!targetPath.startsWith(DRAGON_ASSETS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid asset storage path.' });
      }
      await fs.writeFile(targetPath, buffer);

      const [inserted] = await db
        .insert(dragonCustomAssets)
        .values({
          slug,
          name: displayName,
          stageKey,
          fileName: path.basename(fileName).slice(0, 96),
          mimeType: validation.mimeType,
          byteSize: buffer.byteLength,
          sha256,
          storagePath: diskFileName,
          validationSummary: validation.summary || '',
          uploadedById: actor.id,
          enabled: true,
        })
        .returning();

      await logStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CHARACTER_STUDIO_ASSET_UPLOADED',
        resourceId: slug,
        newState: {
          name: displayName,
          stageKey,
          mimeType: validation.mimeType,
          byteSize: buffer.byteLength,
          sha256: sha256.slice(0, 16),
        },
        ipAddress: req.ip,
      });

      return res.status(201).json({
        ok: true,
        asset: {
          ...inserted,
          url: `/api/character/assets/${inserted.slug}`,
          createdAt: inserted.createdAt.toISOString(),
        },
      });
    } catch (err) {
      console.error('[character-studio] POST /assets failed:', err);
      return res.status(500).json({ error: 'Unable to store validated 3D asset.' });
    }
  });

  // DELETE /api/admin/character-studio/assets/:id
  router.delete('/assets/:id', async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.dbUser!;
      const assetId = Number(req.params.id);
      if (!Number.isInteger(assetId) || assetId <= 0) {
        return res.status(400).json({ error: 'Invalid asset ID.' });
      }
      const rows = await db
        .select()
        .from(dragonCustomAssets)
        .where(eq(dragonCustomAssets.id, assetId))
        .limit(1);
      if (rows.length === 0) {
        return res.status(404).json({ error: '3D asset not found.' });
      }
      const target = rows[0];
      await db.delete(dragonCustomAssets).where(eq(dragonCustomAssets.id, assetId));

      const resolvedPath = path.resolve(DRAGON_ASSETS_DIR, path.basename(target.storagePath));
      if (resolvedPath.startsWith(DRAGON_ASSETS_DIR + path.sep)) {
        await fs.unlink(resolvedPath).catch(() => {});
      }

      await logStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CHARACTER_STUDIO_ASSET_DELETED',
        resourceId: target.slug,
        previousState: { id: target.id, name: target.name, fileName: target.fileName },
        ipAddress: req.ip,
      });

      return res.json({ ok: true });
    } catch (err) {
      console.error('[character-studio] DELETE /assets/:id failed:', err);
      return res.status(500).json({ error: 'Unable to delete 3D asset.' });
    }
  });

  // POST /api/admin/character-studio/draft
  router.post('/draft', async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.dbUser!;
      const body = (req.body || {}) as { label?: string; notes?: string; config?: unknown };
      const sanitized = sanitizeCharacterStudioConfig(body.config);
      const label =
        typeof body.label === 'string' && body.label.trim().length > 0
          ? body.label.trim().slice(0, 80)
          : 'Working Draft';
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

      const existingDrafts = await db
        .select()
        .from(characterStudioConfigs)
        .where(eq(characterStudioConfigs.status, 'draft'))
        .orderBy(desc(characterStudioConfigs.id))
        .limit(1);

      let saved;
      if (existingDrafts.length > 0) {
        const [updated] = await db
          .update(characterStudioConfigs)
          .set({ label, notes, configJson: sanitized, updatedAt: new Date() })
          .where(eq(characterStudioConfigs.id, existingDrafts[0].id))
          .returning();
        saved = updated;
      } else {
        const [inserted] = await db
          .insert(characterStudioConfigs)
          .values({
            version: 0,
            label,
            status: 'draft',
            configJson: sanitized,
            notes,
            createdById: actor.id,
          })
          .returning();
        saved = inserted;
      }

      await logStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CHARACTER_STUDIO_DRAFT_SAVED',
        resourceId: String(saved.id),
        newState: { label, notes },
        ipAddress: req.ip,
      });

      res.json({
        ok: true,
        draft: {
          id: saved.id,
          version: saved.version,
          label: saved.label,
          notes: saved.notes,
          updatedAt: saved.updatedAt.toISOString(),
          config: sanitized,
        },
      });
    } catch (err) {
      console.error('[character-studio] POST /draft failed:', err);
      res.status(500).json({ error: 'Unable to save Character Studio draft.' });
    }
  });

  // POST /api/admin/character-studio/publish
  router.post('/publish', async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.dbUser!;
      const body = (req.body || {}) as { label?: string; notes?: string; config?: unknown };
      const sanitized = sanitizeCharacterStudioConfig(body.config);

      const maxVersionRows = await db
        .select({ maxVer: sql<number>`coalesce(max(${characterStudioConfigs.version}), 0)::int` })
        .from(characterStudioConfigs);
      const nextVersion = (maxVersionRows[0]?.maxVer ?? 0) + 1;

      const label =
        typeof body.label === 'string' && body.label.trim().length > 0
          ? body.label.trim().slice(0, 80)
          : `v${nextVersion} — Dragon Companion Release`;
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

      const previousPublished = await db
        .select()
        .from(characterStudioConfigs)
        .where(eq(characterStudioConfigs.status, 'published'))
        .orderBy(desc(characterStudioConfigs.version))
        .limit(1);

      await db
        .update(characterStudioConfigs)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(characterStudioConfigs.status, 'published'));

      const [publishedRow] = await db
        .insert(characterStudioConfigs)
        .values({
          version: nextVersion,
          label,
          status: 'published',
          configJson: sanitized,
          notes,
          createdById: actor.id,
          publishedById: actor.id,
          publishedAt: new Date(),
        })
        .returning();

      await logStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CHARACTER_STUDIO_PUBLISHED',
        resourceId: `v${nextVersion}`,
        previousState: previousPublished[0]
          ? { id: previousPublished[0].id, version: previousPublished[0].version }
          : null,
        newState: { id: publishedRow.id, version: publishedRow.version, label, notes },
        ipAddress: req.ip,
      });

      res.json({
        ok: true,
        published: {
          id: publishedRow.id,
          version: publishedRow.version,
          label: publishedRow.label,
          publishedAt: publishedRow.publishedAt?.toISOString() ?? new Date().toISOString(),
          config: sanitized,
        },
      });
    } catch (err) {
      console.error('[character-studio] POST /publish failed:', err);
      res.status(500).json({ error: 'Unable to publish Character Studio configuration.' });
    }
  });

  // POST /api/admin/character-studio/rollback
  router.post('/rollback', async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.dbUser!;
      const targetId = Number((req.body as { targetId?: unknown })?.targetId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'Valid targetId is required for rollback.' });
      }

      const targetRows = await db
        .select()
        .from(characterStudioConfigs)
        .where(eq(characterStudioConfigs.id, targetId))
        .limit(1);

      if (targetRows.length === 0 || targetRows[0].status === 'draft') {
        return res.status(404).json({ error: 'Target published configuration version not found.' });
      }

      const target = targetRows[0];
      const sanitized = sanitizeCharacterStudioConfig(target.configJson);

      const previousPublished = await db
        .select()
        .from(characterStudioConfigs)
        .where(eq(characterStudioConfigs.status, 'published'))
        .orderBy(desc(characterStudioConfigs.version))
        .limit(1);

      const maxVersionRows = await db
        .select({ maxVer: sql<number>`coalesce(max(${characterStudioConfigs.version}), 0)::int` })
        .from(characterStudioConfigs);
      const nextVersion = (maxVersionRows[0]?.maxVer ?? 0) + 1;

      await db
        .update(characterStudioConfigs)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(characterStudioConfigs.status, 'published'));

      const [restoredRow] = await db
        .insert(characterStudioConfigs)
        .values({
          version: nextVersion,
          label: `v${nextVersion} — Rollback to v${target.version}`,
          status: 'published',
          configJson: sanitized,
          notes: `Rolled back from v${previousPublished[0]?.version ?? '?'} to v${target.version} (${target.label}).`,
          createdById: actor.id,
          publishedById: actor.id,
          publishedAt: new Date(),
        })
        .returning();

      await logStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CHARACTER_STUDIO_ROLLBACK',
        resourceId: `v${nextVersion}`,
        previousState: previousPublished[0]
          ? { id: previousPublished[0].id, version: previousPublished[0].version }
          : null,
        newState: {
          restoredVersion: restoredRow.version,
          fromVersion: target.version,
          targetId: target.id,
        },
        ipAddress: req.ip,
      });

      res.json({
        ok: true,
        published: {
          id: restoredRow.id,
          version: restoredRow.version,
          label: restoredRow.label,
          publishedAt: restoredRow.publishedAt?.toISOString() ?? new Date().toISOString(),
          config: sanitized,
        },
      });
    } catch (err) {
      console.error('[character-studio] POST /rollback failed:', err);
      res.status(500).json({ error: 'Unable to roll back Character Studio configuration.' });
    }
  });

  // POST /api/admin/character-studio/reset — restore factory 5-stage Dragon defaults
  router.post('/reset', async (req: AuthRequest, res: Response) => {
    try {
      const actor = req.dbUser!;
      const factory = getDefaultCharacterStudioConfig();

      const maxVersionRows = await db
        .select({ maxVer: sql<number>`coalesce(max(${characterStudioConfigs.version}), 0)::int` })
        .from(characterStudioConfigs);
      const nextVersion = (maxVersionRows[0]?.maxVer ?? 0) + 1;

      await db
        .update(characterStudioConfigs)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(eq(characterStudioConfigs.status, 'published'));

      const [restoredRow] = await db
        .insert(characterStudioConfigs)
        .values({
          version: nextVersion,
          label: `v${nextVersion} — Factory Dragon Companion Defaults`,
          status: 'published',
          configJson: factory,
          notes: 'Restored factory 5-stage Kali3977 3D Dragon Companion defaults.',
          createdById: actor.id,
          publishedById: actor.id,
          publishedAt: new Date(),
        })
        .returning();

      await logStudioAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'CHARACTER_STUDIO_RESET',
        resourceId: `v${nextVersion}`,
        newState: { version: restoredRow.version },
        ipAddress: req.ip,
      });

      res.json({
        ok: true,
        published: {
          id: restoredRow.id,
          version: restoredRow.version,
          label: restoredRow.label,
          publishedAt: restoredRow.publishedAt?.toISOString() ?? new Date().toISOString(),
          config: factory,
        },
      });
    } catch (err) {
      console.error('[character-studio] POST /reset failed:', err);
      res.status(500).json({ error: 'Unable to reset Character Studio defaults.' });
    }
  });

  return router;
}
