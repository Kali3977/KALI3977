import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessCharacterStudio,
  DEFAULT_DRAGON_COLORS,
  DEFAULT_DRAGON_EQUIPMENT,
  getDefaultCharacterStudioConfig,
  MAX_GLTF_UPLOAD_BYTES,
  resolveEvolutionStageFromXp,
  resolveOperativeAppearance,
  sanitizeCharacterStudioConfig,
  sanitizeDragonColors,
  validateDragonLoadoutUpdate,
  validateUploadedGltfAsset,
} from './character-evolution.ts';

function buildMinimalValidGlb(): Uint8Array {
  const jsonStr = JSON.stringify({ asset: { version: '2.0' }, scenes: [{ nodes: [] }], meshes: [{}] });
  const paddedLen = Math.ceil(jsonStr.length / 4) * 4;
  const jsonBytes = new TextEncoder().encode(jsonStr.padEnd(paddedLen, ' '));
  const totalLen = 12 + 8 + jsonBytes.byteLength;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, totalLen, true);
  view.setUint32(12, jsonBytes.byteLength, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  new Uint8Array(buf, 20).set(jsonBytes);
  return new Uint8Array(buf);
}

test('5 Dragon Evolution Stages resolve monotonically from existing platform XP', () => {
  const cfg = getDefaultCharacterStudioConfig();
  assert.equal(cfg.stages.length, 5);

  const s1 = resolveEvolutionStageFromXp(0, cfg);
  assert.equal(s1.stage.key, 'baby');
  assert.equal(s1.stage.name, 'Baby Dragon');
  assert.equal(s1.stageNumber, 1);
  assert.equal(s1.nextStage?.key, 'growing');

  const s2 = resolveEvolutionStageFromXp(400, cfg);
  assert.equal(s2.stage.key, 'growing');
  assert.equal(s2.stage.name, 'Awakened Dragon');
  assert.equal(s2.stageNumber, 2);

  const s3 = resolveEvolutionStageFromXp(1200, cfg);
  assert.equal(s3.stage.key, 'young_warrior');
  assert.equal(s3.stage.name, 'Battle Dragon');
  assert.equal(s3.stageNumber, 3);

  const s4 = resolveEvolutionStageFromXp(3000, cfg);
  assert.equal(s4.stage.key, 'elder');
  assert.equal(s4.stage.name, 'Ancient Dragon');
  assert.equal(s4.stageNumber, 4);

  const s5 = resolveEvolutionStageFromXp(7500, cfg);
  assert.equal(s5.stage.key, 'legendary');
  assert.equal(s5.stage.name, 'Legendary Dragon');
  assert.equal(s5.stageNumber, 5);
  assert.equal(s5.nextStage, null);
  assert.equal(s5.stageProgressPct, 100);
});

test('sanitizeCharacterStudioConfig upgrades legacy v1 humanoid config cleanly while preserving XP thresholds', () => {
  const legacyV1 = {
    stages: [
      { key: 'beginner', minXp: 0 },
      { key: 'learner', minXp: 500 },
      { key: 'skilled', minXp: 1500 },
      { key: 'expert', minXp: 3500 },
      { key: 'elite', minXp: 8000 },
    ],
    assets: [],
  };
  const upgraded = sanitizeCharacterStudioConfig(legacyV1);
  assert.equal(upgraded.schemaVersion, 3);
  assert.equal(upgraded.stages[0].key, 'baby');
  assert.equal(upgraded.stages[1].key, 'growing');
  assert.equal(upgraded.stages[1].minXp, 500);
  assert.equal(upgraded.stages[4].key, 'legendary');
  assert.equal(upgraded.stages[4].minXp, 8000);
  assert.equal(upgraded.colorPresets[0].key, 'kali_obsidian');
  assert.ok(upgraded.assets.length >= 10);
});

test('9 independent dragon color regions sanitize cleanly and reject invalid hex values', () => {
  const colors = sanitizeDragonColors({
    body: '#123456',
    scales: 'not-a-hex',
    wings: '#AABBCC',
    horns: '#ff9900',
    eyes: '#00ff88',
    claws: '#ffffff',
    tail: '#224466',
    belly: '#eef2ff',
    markings: '#ea580c',
  });
  assert.equal(colors.body, '#123456');
  assert.equal(colors.scales, DEFAULT_DRAGON_COLORS.scales);
  assert.equal(colors.wings, '#aabbcc');
  assert.equal(colors.markings, '#ea580c');
});

test('validateDragonLoadoutUpdate strictly enforces XP unlock & stage compatibility on the server', () => {
  const cfg = getDefaultCharacterStudioConfig();

  // Stage 1 player trying to equip Stage 4 Sovereign Crown -> rejected
  const blockedCrown = validateDragonLoadoutUpdate({
    playerXp: 100,
    config: cfg,
    requestedColors: DEFAULT_DRAGON_COLORS,
    requestedEquipment: { ...DEFAULT_DRAGON_EQUIPMENT, headgear: 'head_sovereign_crown' },
  });
  assert.equal(blockedCrown.ok, false);

  // Stage 1 player equipping unlocked Stage 1 items -> allowed
  const allowedStage1 = validateDragonLoadoutUpdate({
    playerXp: 0,
    config: cfg,
    requestedColors: { ...DEFAULT_DRAGON_COLORS, body: '#0ea5e9', presetKey: 'kali_emerald' },
    requestedEquipment: {
      ...DEFAULT_DRAGON_EQUIPMENT,
      neck: 'neck_hatchling_collar',
      headgear: 'head_recon_visor',
    },
  });
  assert.equal(allowedStage1.ok, true);
  if (allowedStage1.ok) {
    assert.equal(allowedStage1.colors.body, '#0ea5e9');
    assert.equal(allowedStage1.equipment.neck, 'neck_hatchling_collar');
  }

  // Stage 5 player equipping Stage 1-3 Optic Recon Goggles -> blocked due to stage incompatibility
  const stageIncompat = validateDragonLoadoutUpdate({
    playerXp: 7000,
    config: cfg,
    requestedColors: DEFAULT_DRAGON_COLORS,
    requestedEquipment: { ...DEFAULT_DRAGON_EQUIPMENT, headgear: 'head_recon_visor' },
  });
  assert.equal(stageIncompat.ok, false);
});

test('resolveOperativeAppearance flags stage-incompatible previously equipped items safely after evolution', () => {
  const cfg = getDefaultCharacterStudioConfig();
  const legendaryStage = cfg.stages[4]; // Stage 5
  const resolved = resolveOperativeAppearance({
    stage: legendaryStage,
    config: cfg,
    playerXp: 7000,
    loadout: {
      colors: { ...DEFAULT_DRAGON_COLORS, body: '#2563eb' },
      equipment: {
        ...DEFAULT_DRAGON_EQUIPMENT,
        neck: 'neck_hatchling_collar', // compatible with stages 1..5 -> preserved!
        headgear: 'head_recon_visor', // compatible with stages 1..3 -> flagged incompatible!
      },
      preferredAnimation: 'idle',
    },
  });

  assert.equal(resolved.colors.body, '#2563eb');
  assert.equal(resolved.equippedAssets.neck?.key, 'neck_hatchling_collar');
  assert.equal(resolved.equippedAssets.headgear, null);
  assert.equal(resolved.incompatibleEquipped.length, 1);
  assert.equal(resolved.incompatibleEquipped[0].assetKey, 'head_recon_visor');
});

test('validateUploadedGltfAsset validates .glb/.gltf strictly and blocks executables, scripts, and traversal', () => {
  const validGlb = buildMinimalValidGlb();
  const glbOk = validateUploadedGltfAsset({ fileName: 'elder-dragon.glb', bytes: validGlb });
  assert.equal(glbOk.valid, true);
  assert.equal(glbOk.format, 'glb');
  assert.equal(glbOk.mimeType, 'model/gltf-binary');

  const validGltf = new TextEncoder().encode(
    JSON.stringify({ asset: { version: '2.0' }, scenes: [], meshes: [{}] }),
  );
  const gltfOk = validateUploadedGltfAsset({ fileName: 'baby-dragon.gltf', bytes: validGltf });
  assert.equal(gltfOk.valid, true);
  assert.equal(gltfOk.format, 'gltf');

  // Executable ELF header disguised as .glb -> blocked
  const elfBytes = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, ...new Array(32).fill(0)]);
  assert.equal(validateUploadedGltfAsset({ fileName: 'malicious.glb', bytes: elfBytes }).valid, false);

  // Script / external URL inside .gltf -> blocked
  const unsafeGltf = new TextEncoder().encode(
    JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: 'https://evil.example/a.bin' }] }),
  );
  assert.equal(validateUploadedGltfAsset({ fileName: 'bad.gltf', bytes: unsafeGltf }).valid, false);

  // Path traversal -> blocked
  assert.equal(validateUploadedGltfAsset({ fileName: '../escape.glb', bytes: validGlb }).valid, false);

  // Oversized -> blocked
  const oversized = new Uint8Array(MAX_GLTF_UPLOAD_BYTES + 16);
  assert.equal(validateUploadedGltfAsset({ fileName: 'huge.glb', bytes: oversized }).valid, false);
});

test('canAccessCharacterStudio allows strictly owner role', () => {
  assert.equal(canAccessCharacterStudio('owner'), true);
  assert.equal(canAccessCharacterStudio('admin'), false);
  assert.equal(canAccessCharacterStudio('player'), false);
  assert.equal(canAccessCharacterStudio(undefined), false);
});

test('canSelectEvolutionStage strictly blocks unearned stages for players while allowing Super Admin studio preview', async () => {
  const { canSelectEvolutionStage } = await import('./character-evolution.ts');
  const { normalizeAppearanceTheme, resolveEffectiveAppearanceTheme } = await import(
    './learning-experience.ts'
  );

  // Stage 1 player cannot select stages 2..5
  assert.equal(canSelectEvolutionStage(1, 1), true);
  assert.equal(canSelectEvolutionStage(2, 1), false);
  assert.equal(canSelectEvolutionStage(5, 1), false);

  // Stage 3 player can view stages 1..3, blocked from 4..5
  assert.equal(canSelectEvolutionStage(1, 3), true);
  assert.equal(canSelectEvolutionStage(3, 3), true);
  assert.equal(canSelectEvolutionStage(4, 3), false);

  // Super Admin studio preview can inspect all stages 1..5
  assert.equal(canSelectEvolutionStage(5, 1, true), true);
  assert.equal(canSelectEvolutionStage(0, 1, true), false);

  // 3-state theme normalization & resolution
  assert.equal(normalizeAppearanceTheme('light'), 'light');
  assert.equal(normalizeAppearanceTheme('dark'), 'dark');
  assert.equal(normalizeAppearanceTheme('system'), 'system');
  assert.equal(normalizeAppearanceTheme('invalid', 'light'), 'light');
  assert.equal(resolveEffectiveAppearanceTheme('light', true), 'light');
  assert.equal(resolveEffectiveAppearanceTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveAppearanceTheme('system', true), 'dark');
  assert.equal(resolveEffectiveAppearanceTheme('system', false), 'light');
});

test('resolveDragonLifecycleState enforces exact 0 XP = Egg and >0 XP = Baby Dragon one-time hatching rule', async () => {
  const { resolveDragonLifecycleState } = await import('./character-evolution.ts');
  const cfg = getDefaultCharacterStudioConfig();

  // 0 XP regular player -> Scaled Dragon Egg, never hatches
  const zeroXp = resolveDragonLifecycleState({ xp: 0, config: cfg, eggHatched: false });
  assert.equal(zeroXp.isEgg, true);
  assert.equal(zeroXp.form, 'egg');
  assert.equal(zeroXp.shouldTriggerHatching, false);

  // Even 1 XP (> 0) immediately triggers one-time hatching into Baby Dragon!
  const firstXp = resolveDragonLifecycleState({ xp: 1, config: cfg, eggHatched: false });
  assert.equal(firstXp.isEgg, false);
  assert.equal(firstXp.form, 'baby');
  assert.equal(firstXp.shouldTriggerHatching, true);

  // Once acknowledged/persisted, hatching NEVER replays
  const alreadyHatched = resolveDragonLifecycleState({
    xp: 25,
    config: cfg,
    eggHatched: true,
    eggHatchedAt: '2026-11-25T10:00:00.000Z',
  });
  assert.equal(alreadyHatched.isEgg, false);
  assert.equal(alreadyHatched.form, 'baby');
  assert.equal(alreadyHatched.shouldTriggerHatching, false);

  // Regular 0 XP player cannot bypass Egg by requesting 'baby' or 'legendary'
  const blockedBypass = validateDragonLoadoutUpdate({
    playerXp: 0,
    config: cfg,
    requestedColors: DEFAULT_DRAGON_COLORS,
    requestedEquipment: DEFAULT_DRAGON_EQUIPMENT,
    requestedStageKey: 'baby',
  });
  assert.equal(blockedBypass.ok, false);

  // Super Admin with unlockDragonStages can freely inspect Egg OR Legendary even at 0 XP
  const adminLegendary = resolveDragonLifecycleState({
    xp: 0,
    config: cfg,
    preferredForm: 'legendary',
    adminUnlockStages: true,
  });
  assert.equal(adminLegendary.isEgg, false);
  assert.equal(adminLegendary.form, 'legendary');

  const adminEgg = resolveDragonLifecycleState({
    xp: 5000,
    config: cfg,
    preferredForm: 'egg',
    adminUnlockStages: true,
  });
  assert.equal(adminEgg.isEgg, true);
  assert.equal(adminEgg.form, 'egg');
  assert.equal(adminEgg.canSelectEgg, true);
});

