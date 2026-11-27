import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageAdminPremium,
  classifyAdminPremiumAction,
  getDefaultAdminPremiumConfig,
  resolveEffectiveAdminPremium,
  resolveItemAccessState,
  sanitizeAdminPremiumConfig,
} from './admin-premium';
import {
  canSelectEvolutionStage,
  getDefaultCharacterStudioConfig,
  resolveEvolutionStageFromXp,
  resolveOperativeAppearance,
  validateDragonLoadoutUpdate,
} from './character-evolution';

test('Super Admin (owner) receives full Admin Premium privileges by default', () => {
  const cfg = getDefaultAdminPremiumConfig();
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.unlockAllContent, true);
  assert.equal(cfg.unlockDragonStages, true);
  assert.equal(cfg.unlockDragonCosmetics, true);
  assert.equal(cfg.unlockPlatformRewards, true);

  const effective = resolveEffectiveAdminPremium('owner', cfg);
  assert.equal(effective.isOwner, true);
  assert.equal(effective.active, true);
  assert.equal(effective.unlockAllContent, true);
  assert.equal(effective.unlockDragonStages, true);
  assert.equal(effective.unlockDragonCosmetics, true);
  assert.equal(effective.unlockPlatformRewards, true);
  assert.equal(effective.previewAllUnlocks, true);
});

test('Regular players, guests, moderators, and event_admins NEVER receive Admin Premium privileges', () => {
  const cfg = getDefaultAdminPremiumConfig();
  const nonOwnerRoles = [
    'guest',
    'player',
    'team_captain',
    'moderator',
    'event_admin',
    'admin',
    'superadmin',
    '',
    null,
    undefined,
  ];

  for (const role of nonOwnerRoles) {
    assert.equal(canManageAdminPremium(role), false, `role=${String(role)} must not manage`);
    const eff = resolveEffectiveAdminPremium(role, cfg);
    assert.equal(eff.isOwner, false);
    assert.equal(eff.active, false);
    assert.equal(eff.unlockAllContent, false);
    assert.equal(eff.unlockDragonStages, false);
    assert.equal(eff.unlockDragonCosmetics, false);
    assert.equal(eff.unlockPlatformRewards, false);
    assert.equal(eff.previewAllUnlocks, false);
  }
});

test('Disabling Admin Premium Mode reverts Owner to normal XP progression rules', () => {
  const cfg = sanitizeAdminPremiumConfig({ enabled: false });
  const eff = resolveEffectiveAdminPremium('owner', cfg);
  assert.equal(eff.isOwner, true);
  assert.equal(eff.active, false);
  assert.equal(eff.unlockAllContent, false);
  assert.equal(eff.unlockDragonStages, false);
  assert.equal(eff.unlockDragonCosmetics, false);
  assert.equal(eff.unlockPlatformRewards, false);
});

test('Super Admin with 0 XP can select all 5 dragon stages and equip all locked cosmetics & palettes', () => {
  const studio = getDefaultCharacterStudioConfig();
  const ownerPremium = resolveEffectiveAdminPremium('owner', getDefaultAdminPremiumConfig());
  const evolution = resolveEvolutionStageFromXp(0, studio);
  assert.equal(evolution.stageNumber, 1);

  for (const stage of studio.stages) {
    assert.equal(
      canSelectEvolutionStage(stage.order, evolution.stageNumber, ownerPremium.unlockDragonStages),
      true,
      `Owner should unlock stage ${stage.order}`,
    );

    const saveRes = validateDragonLoadoutUpdate({
      playerXp: 0,
      config: studio,
      requestedStageKey: stage.key,
      requestedColors: {
        ...studio.colorPresets.find((p) => p.key === 'sovereign_alabaster')!.colors,
        presetKey: 'sovereign_alabaster',
      },
      requestedEquipment: {
        armor: 'armor_vanguard_plate',
        headgear: 'head_sovereign_crown',
        neck: 'neck_amber_gorget',
        back: 'back_wing_fins',
        claws_tail: 'claw_titanium_cuffs',
        aura_effect: 'aura_solar_halo',
      },
      requestedAnimation: 'victory',
      adminPremium: {
        unlockDragonStages: ownerPremium.unlockDragonStages,
        unlockDragonCosmetics: ownerPremium.unlockDragonCosmetics,
      },
    });

    assert.equal(saveRes.ok, true, `Owner stage ${stage.key} loadout save should succeed`);
    if (saveRes.ok) {
      assert.equal(saveRes.preferredStageKey, stage.key);
      assert.equal(saveRes.colors.presetKey, 'sovereign_alabaster');
      assert.equal(saveRes.equipment.headgear, 'head_sovereign_crown');
      assert.equal(saveRes.equipment.aura_effect, 'aura_solar_halo');

      const appearance = resolveOperativeAppearance({
        stage,
        config: studio,
        playerXp: 0,
        loadout: {
          colors: saveRes.colors,
          equipment: saveRes.equipment,
          preferredAnimation: saveRes.preferredAnimation,
        },
        allowLockedPreview: ownerPremium.unlockDragonCosmetics,
      });
      assert.equal(appearance.equippedAssets.headgear?.key, 'head_sovereign_crown');
      assert.equal(appearance.equippedAssets.aura_effect?.key, 'aura_solar_halo');
    }
  }
});

test('Regular player with 0 XP cannot bypass XP requirements for stages, palettes, or gear', () => {
  const studio = getDefaultCharacterStudioConfig();
  const playerPremium = resolveEffectiveAdminPremium('player', getDefaultAdminPremiumConfig());
  const evolution = resolveEvolutionStageFromXp(0, studio);

  // Stages 2..5 remain strictly locked
  assert.equal(canSelectEvolutionStage(1, evolution.stageNumber, playerPremium.unlockDragonStages), true);
  for (const order of [2, 3, 4, 5]) {
    assert.equal(
      canSelectEvolutionStage(order, evolution.stageNumber, playerPremium.unlockDragonStages),
      false,
    );
  }

  // Attempting to select Legendary stage fails
  const stageAttempt = validateDragonLoadoutUpdate({
    playerXp: 0,
    config: studio,
    requestedStageKey: 'legendary',
    adminPremium: {
      unlockDragonStages: playerPremium.unlockDragonStages,
      unlockDragonCosmetics: playerPremium.unlockDragonCosmetics,
    },
  });
  assert.equal(stageAttempt.ok, false);

  // Attempting to equip Legendary color preset fails
  const paletteAttempt = validateDragonLoadoutUpdate({
    playerXp: 0,
    config: studio,
    requestedColors: {
      ...studio.colorPresets.find((p) => p.key === 'sovereign_alabaster')!.colors,
      presetKey: 'sovereign_alabaster',
    },
    adminPremium: {
      unlockDragonStages: playerPremium.unlockDragonStages,
      unlockDragonCosmetics: playerPremium.unlockDragonCosmetics,
    },
  });
  assert.equal(paletteAttempt.ok, false);

  // Attempting to equip Legendary crown fails
  const gearAttempt = validateDragonLoadoutUpdate({
    playerXp: 0,
    config: studio,
    requestedEquipment: { headgear: 'head_sovereign_crown' },
    adminPremium: {
      unlockDragonStages: playerPremium.unlockDragonStages,
      unlockDragonCosmetics: playerPremium.unlockDragonCosmetics,
    },
  });
  assert.equal(gearAttempt.ok, false);

  // Normal Stage 1 starter item still succeeds (regular progression intact)
  const starterAttempt = validateDragonLoadoutUpdate({
    playerXp: 0,
    config: studio,
    requestedEquipment: { neck: 'neck_hatchling_collar' },
  });
  assert.equal(starterAttempt.ok, true);
});

test('Item access state cleanly distinguishes XP-Unlocked, Admin-Unlocked, and Locked', () => {
  assert.equal(resolveItemAccessState({ earnedViaXp: true, adminUnlocked: true }), 'xp_unlocked');
  assert.equal(resolveItemAccessState({ earnedViaXp: true, adminUnlocked: false }), 'xp_unlocked');
  assert.equal(resolveItemAccessState({ earnedViaXp: false, adminUnlocked: true }), 'admin_unlocked');
  assert.equal(resolveItemAccessState({ earnedViaXp: false, adminUnlocked: false }), 'locked');
});

test('Audit action classification distinguishes enable, disable, update, and reset', () => {
  const def = getDefaultAdminPremiumConfig();
  const disabled = sanitizeAdminPremiumConfig({ enabled: false }, def);
  const partial = sanitizeAdminPremiumConfig({ unlockPlatformRewards: false }, def);

  assert.equal(classifyAdminPremiumAction(def, disabled), 'ADMIN_PREMIUM_DISABLED');
  assert.equal(classifyAdminPremiumAction(disabled, def), 'ADMIN_PREMIUM_ENABLED');
  assert.equal(classifyAdminPremiumAction(def, partial), 'ADMIN_PREMIUM_UPDATED');
  assert.equal(classifyAdminPremiumAction(disabled, def, true), 'ADMIN_PREMIUM_RESET');
});
