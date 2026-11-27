import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crown,
  History,
  Lock,
  Palette,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {
  canSelectEvolutionStage,
  COSMETIC_RARITY_META,
  DEFAULT_DRAGON_EQUIPMENT,
  DRAGON_COLOR_REGION_META,
  DRAGON_EQUIPMENT_SLOT_META,
  resolveOperativeAppearance,
  type CharacterStudioConfigPayload,
  type DragonColorConfig,
  type DragonColorRegionKey,
  type DragonEquipmentSelection,
  type DragonEquipmentSlotKey,
  type DragonLifecycleForm,
  type EvolutionStageKey,
  type OperativeAnimationKey,
  type ResolvedEvolutionProgress,
  type UserCharacterLoadoutSelection,
} from '../../lib/domain/character-evolution';
import type { EffectiveAdminPremiumAccess } from '../../lib/domain/admin-premium';
import { Operative3DViewport } from './Operative3DViewport';

interface CharacterPreviewModalProps {
  open: boolean;
  onClose: () => void;
  config: CharacterStudioConfigPayload;
  evolution: ResolvedEvolutionProgress;
  loadout: UserCharacterLoadoutSelection;
  authenticated: boolean;
  adminPremium?: EffectiveAdminPremiumAccess | null;
  onSaved: (nextLoadout: UserCharacterLoadoutSelection) => void;
}

export const CharacterPreviewModal: React.FC<CharacterPreviewModalProps> = ({
  open,
  onClose,
  config,
  evolution,
  loadout,
  authenticated,
  adminPremium,
  onSaved,
}) => {
  const allowAdminStages = Boolean(adminPremium?.isOwner && adminPremium?.unlockDragonStages);
  const allowAdminCosmetics = Boolean(adminPremium?.isOwner && adminPremium?.unlockDragonCosmetics);
  const showAdminBadge = Boolean(
    adminPremium?.isOwner && adminPremium?.active && adminPremium?.previewAllUnlocks,
  );

  const [activeTab, setActiveTab] = useState<'colors' | 'equipment'>('colors');
  const [draftColors, setDraftColors] = useState<DragonColorConfig>(loadout.colors);
  const [draftEquipment, setDraftEquipment] = useState<DragonEquipmentSelection>(loadout.equipment);
  const [draftAnimation, setDraftAnimation] = useState<OperativeAnimationKey>(
    loadout.preferredAnimation || 'idle',
  );
  const [selectedStageKey, setSelectedStageKey] = useState<DragonLifecycleForm>(
    (allowAdminStages && loadout.preferredStageKey) || (evolution.xp <= 0 && !allowAdminStages ? 'egg' : evolution.stage.key),
  );
  const [previewHatching, setPreviewHatching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  useEffect(() => {
    if (open) {
      setDraftColors({ ...loadout.colors });
      setDraftEquipment({ ...loadout.equipment });
      setDraftAnimation(loadout.preferredAnimation || 'idle');
      setSelectedStageKey(
        (allowAdminStages && loadout.preferredStageKey) ||
          (evolution.xp <= 0 && !allowAdminStages ? 'egg' : evolution.stage.key),
      );
      setPreviewHatching(false);
      setFeedback(null);
    }
  }, [open, loadout, evolution.stage.key, evolution.xp, allowAdminStages]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Regular players strictly enforce XP-unlocked stages; verified Owner with Admin Premium Mode can switch Egg + any stage 1-5.
  const isShowingEgg = selectedStageKey === 'egg';
  const activeStage = useMemo(() => {
    if (selectedStageKey === 'egg') return evolution.stage;
    const candidate = config.stages.find((s) => s.key === selectedStageKey);
    if (candidate && canSelectEvolutionStage(candidate.order, evolution.stageNumber, allowAdminStages)) {
      return candidate;
    }
    return evolution.stage;
  }, [config.stages, selectedStageKey, evolution.stage, evolution.stageNumber, allowAdminStages]);

  const previewAppearance = useMemo(
    () =>
      resolveOperativeAppearance({
        stage: activeStage,
        config,
        playerXp: evolution.xp,
        loadout: {
          colors: draftColors,
          equipment: draftEquipment,
          preferredAnimation: draftAnimation,
        },
        allowLockedPreview: allowAdminCosmetics,
        animationOverride: draftAnimation,
      }),
    [
      activeStage,
      config,
      evolution.xp,
      draftColors,
      draftEquipment,
      draftAnimation,
      allowAdminCosmetics,
    ],
  );

  const animPreset = config.animations.find((a) => a.key === draftAnimation);

  if (!open) return null;

  const handleSelectStage = (
    stageOrder: number,
    stageKey: EvolutionStageKey,
    stageName: string,
    minXp: number,
  ) => {
    if (!canSelectEvolutionStage(stageOrder, evolution.stageNumber, allowAdminStages)) {
      setFeedback({
        type: 'err',
        msg: `${stageName} is locked. Earn ${minXp.toLocaleString()} XP to unlock Stage ${stageOrder}.`,
      });
      return;
    }
    setSelectedStageKey(stageKey);
    setFeedback(null);
  };

  const handleColorRegionChange = (region: DragonColorRegionKey, hex: string) => {
    setDraftColors((prev) => ({
      ...prev,
      [region]: hex.toLowerCase(),
      presetKey: null,
    }));
  };

  const handleApplyPreset = (presetKey: string) => {
    const preset = config.colorPresets.find((p) => p.key === presetKey);
    if (!preset) return;
    const earnedViaXp =
      preset.minStageOrder <= evolution.stageNumber && evolution.xp >= preset.minXp;
    const isUnlocked = earnedViaXp || allowAdminCosmetics;
    if (!isUnlocked) {
      setFeedback({
        type: 'err',
        msg: `"${preset.name}" unlocks at Stage ${preset.minStageOrder} (${preset.minXp.toLocaleString()} XP).`,
      });
      return;
    }
    setDraftColors({
      ...preset.colors,
      presetKey: preset.key,
    });
    setFeedback(null);
  };

  const handleToggleEquipment = (slot: DragonEquipmentSlotKey, assetKey: string | null) => {
    setDraftEquipment((prev) => ({
      ...prev,
      [slot]: prev[slot] === assetKey ? null : assetKey,
    }));
    setFeedback(null);
  };

  const handleResetAppearance = () => {
    setDraftColors({
      ...evolution.stage.defaultColors,
      presetKey: 'kali_obsidian',
    });
    setDraftEquipment({ ...DEFAULT_DRAGON_EQUIPMENT });
    setDraftAnimation('idle');
    setFeedback({ type: 'ok', msg: 'Reset preview to Kali Obsidian stage defaults with natural (unequipped) look.' });
  };

  const handleRestorePrevious = () => {
    if (!loadout.previousAppearance) return;
    setDraftColors({ ...loadout.previousAppearance.colors });
    setDraftEquipment({ ...loadout.previousAppearance.equipment });
    setFeedback({ type: 'ok', msg: 'Restored previous saved appearance into preview.' });
  };

  const handleSave = async () => {
    setFeedback(null);
    const nextLoadout: UserCharacterLoadoutSelection = {
      colors: draftColors,
      equipment: draftEquipment,
      preferredAnimation: draftAnimation,
      lastSeenStageOrder: evolution.stageNumber,
      previousAppearance: {
        colors: loadout.colors,
        equipment: loadout.equipment,
        savedAt: new Date().toISOString(),
      },
    };

    if (!authenticated) {
      onSaved(nextLoadout);
      onClose();
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/character/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          colors: draftColors,
          equipment: draftEquipment,
          preferredAnimation: draftAnimation,
          ...(allowAdminStages ? { preferredStageKey: selectedStageKey } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', msg: json?.error || 'Could not save dragon customization.' });
        return;
      }
      onSaved(json.loadout);
      onClose();
    } catch {
      setFeedback({ type: 'err', msg: 'Network error while saving dragon customization.' });
    } finally {
      setSaving(false);
    }
  };

  const equippedCount = Object.values(draftEquipment).filter(Boolean).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dragon-gear-studio-title"
      data-testid="dragon-gear-studio-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2.5 sm:p-5"
    >
      <div className="kali-modal-enter flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface text-slate-900 dark:text-slate-100 shadow-2xl">
        {/* Studio Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-kali-border bg-slate-50/90 dark:bg-kali-elevated/80 px-4 sm:px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="dragon-gear-studio-title"
              className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Palette className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Dragon Gear Studio
              {showAdminBadge && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  <Crown className="h-3 w-3" />
                  Admin Premium
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
              {isShowingEgg ? (
                <>
                  Current Form:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    Stage 0 · Scaled Dragon Egg
                  </strong>{' '}
                  · <span className="font-mono tabular-nums">{evolution.xp.toLocaleString()} XP</span> ·
                  Earn 1+ XP to hatch into Baby Dragon
                </>
              ) : (
                <>
                  Earned Stage:{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    Stage {evolution.stageNumber}/5 · {evolution.stage.name}
                  </strong>{' '}
                  · <span className="font-mono tabular-nums">{evolution.xp.toLocaleString()} XP</span> ·
                  Purely cosmetic customization
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Dragon Gear Studio"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-kali-elevated"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-4 sm:p-5 lg:grid-cols-12">
          {/* Left: Cinematic Obsidian-Midnight 3D Kali Dragon Preview */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <Operative3DViewport
              appearance={previewAppearance}
              animationSpeed={animPreset?.speedMultiplier ?? 1}
              heightClass="h-[310px] sm:h-[380px]"
              testId="kali-3d-modal-dragon-canvas"
              darkBackdrop={true}
              isEgg={isShowingEgg}
              hatchingActive={previewHatching}
              onHatchComplete={() => {
                setPreviewHatching(false);
                if (selectedStageKey === 'egg') {
                  setSelectedStageKey('baby');
                }
              }}
              themeScene={{
                bg: '#060911',
                bgTop: '#060911',
                bgBottom: '#0d1526',
                rim: '#38bdf8',
              }}
            />

            {/* Evolution Progression Selector */}
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50/80 dark:bg-kali-elevated/60 p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span>Evolution Progression</span>
                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {allowAdminStages
                    ? 'Egg + All 5 Stages (Admin)'
                    : evolution.xp <= 0
                      ? '0 XP · Dragon Egg'
                      : `Unlocked ${evolution.stageNumber}/5`}
                </span>
              </div>
              <div className={`grid gap-1 ${allowAdminStages || evolution.xp <= 0 ? 'grid-cols-6' : 'grid-cols-5'}`}>
                {(allowAdminStages || evolution.xp <= 0) && (
                  <button
                    type="button"
                    data-testid="studio-stage-egg"
                    onClick={() => {
                      setPreviewHatching(false);
                      setSelectedStageKey('egg');
                      setFeedback(null);
                    }}
                    title="Scaled Dragon Egg (0 XP Origin)"
                    className={`rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition-colors border text-center ${
                      isShowingEgg
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-kali-surface text-slate-800 dark:text-slate-100 border-slate-200 dark:border-kali-border hover:border-emerald-500'
                    }`}
                  >
                    <span className="flex items-center justify-center gap-0.5 text-[10px] font-bold">
                      {allowAdminStages && <Crown className="h-2.5 w-2.5 shrink-0 text-amber-500" />}
                      <span>0</span>
                    </span>
                    <span className="block truncate text-[9px] font-semibold mt-0.5">Egg</span>
                  </button>
                )}
                {config.stages.map((st) => {
                  const earnedViaXp =
                    evolution.xp > 0 && canSelectEvolutionStage(st.order, evolution.stageNumber, false);
                  const unlocked =
                    earnedViaXp ||
                    (allowAdminStages &&
                      canSelectEvolutionStage(st.order, evolution.stageNumber, true));
                  const isAdminUnlocked = !earnedViaXp && unlocked;
                  const active = !isShowingEgg && st.key === activeStage.key;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      data-testid={`studio-stage-${st.key}`}
                      disabled={!unlocked}
                      title={
                        earnedViaXp
                          ? `${st.name} (XP-Unlocked)`
                          : isAdminUnlocked
                            ? `${st.name} (Admin-Unlocked)`
                            : evolution.xp <= 0 && st.order === 1
                              ? 'Locked · Earn > 0 XP to hatch Baby Dragon'
                              : `Locked · Requires ${st.minXp.toLocaleString()} XP`
                      }
                      onClick={() => {
                        setPreviewHatching(false);
                        handleSelectStage(st.order, st.key, st.name, st.minXp);
                      }}
                      className={`rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition-colors border text-center ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : unlocked
                            ? 'bg-white dark:bg-kali-surface text-slate-800 dark:text-slate-100 border-slate-200 dark:border-kali-border hover:border-emerald-500'
                            : 'bg-slate-100/90 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 cursor-not-allowed'
                      }`}
                    >
                      <span className="flex items-center justify-center gap-0.5 text-[10px] font-bold">
                        {!unlocked ? (
                          <Lock className="h-2.5 w-2.5 shrink-0" />
                        ) : isAdminUnlocked ? (
                          <Crown className="h-2.5 w-2.5 shrink-0 text-amber-500" />
                        ) : null}
                        <span>{st.order}</span>
                      </span>
                      <span className="block truncate text-[9px] font-semibold mt-0.5">
                        {st.name.split(' ')[0]}
                      </span>
                      {!unlocked && (
                        <span className="block font-mono text-[8px] tabular-nums opacity-75">
                          {evolution.xp <= 0 && st.order === 1
                            ? '>0 XP'
                            : st.minXp >= 1000
                              ? `${(st.minXp / 1000).toFixed(1)}k XP`
                              : `${st.minXp} XP`}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {allowAdminStages && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Admin Preview: test the one-time first-XP hatching cinematic safely.
                  </span>
                  <button
                    type="button"
                    data-testid="studio-preview-hatch-btn"
                    disabled={previewHatching}
                    onClick={() => {
                      setSelectedStageKey('egg');
                      setPreviewHatching(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 shrink-0"
                  >
                    <Sparkles className="h-3 w-3" />
                    {previewHatching ? 'Hatching...' : 'Preview Hatch'}
                  </button>
                </div>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {allowAdminStages
                  ? 'Admin Premium active: select and save the Scaled Dragon Egg or any of the 5 Dragon Stages without modifying XP.'
                  : evolution.xp <= 0
                    ? 'Earn your first XP (> 0 XP) in Academy, Labs, CTF, or Games to hatch your Scaled Dragon Egg into a Baby Dragon!'
                    : evolution.nextStage
                    ? `Next evolution: ${evolution.nextStage.name} unlocks at ${evolution.nextStage.minXp.toLocaleString()} XP (${evolution.xpNeededForNextStage.toLocaleString()} XP remaining).`
                    : 'Maximum Apex Sovereign evolution unlocked.'}
              </p>
            </div>

            {/* Animation Selector */}
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50/80 dark:bg-kali-elevated/60 p-3 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Idle &amp; Stance Animation
              </div>
              <div className="flex flex-wrap gap-1.5">
                {config.animations
                  .filter((a) => a.enabled)
                  .map((anim) => (
                    <button
                      key={anim.key}
                      type="button"
                      onClick={() => setDraftAnimation(anim.key)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold border transition-colors ${
                        draftAnimation === anim.key
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white dark:bg-kali-surface text-slate-700 dark:text-slate-200 border-slate-200 dark:border-kali-border hover:bg-slate-100 dark:hover:bg-kali-elevated'
                      }`}
                    >
                      {anim.label}
                    </button>
                  ))}
              </div>
            </div>

            {previewAppearance.incompatibleEquipped.length > 0 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  Stage Compatibility Notice
                </div>
                {previewAppearance.incompatibleEquipped.map((inc) => (
                  <p key={inc.assetKey} className="text-[11px] opacity-90">
                    <strong>{inc.assetName}</strong>: {inc.reason}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Right: 9 Color Regions + Presets & Optional Equipment Catalog */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-kali-border pb-2.5">
              <button
                type="button"
                data-testid="customizer-tab-colors"
                onClick={() => setActiveTab('colors')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'colors'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-kali-elevated text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700/60'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                Dragon Colors (9 Regions)
              </button>
              <button
                type="button"
                data-testid="customizer-tab-equipment"
                onClick={() => setActiveTab('equipment')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'equipment'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-kali-elevated text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700/60'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Gear &amp; Cosmetics ({equippedCount} equipped)
              </button>
            </div>

            {activeTab === 'colors' && (
              <div className="space-y-4">
                {/* Curated Color Presets */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Preset Color Palettes
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Live 3D preview</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {config.colorPresets
                      .filter((p) => p.enabled)
                      .map((preset) => {
                        const earnedViaXp =
                          preset.minStageOrder <= evolution.stageNumber &&
                          evolution.xp >= preset.minXp;
                        const unlocked = earnedViaXp || allowAdminCosmetics;
                        const isAdminUnlocked = !earnedViaXp && unlocked;
                        const selected = draftColors.presetKey === preset.key;
                        const rarity = COSMETIC_RARITY_META[preset.rarity];
                        return (
                          <button
                            key={preset.key}
                            type="button"
                            data-cursor-mode="customize"
                            disabled={!unlocked}
                            onClick={() => handleApplyPreset(preset.key)}
                            className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                              selected
                                ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 ring-1 ring-emerald-500/30'
                                : unlocked
                                  ? 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-elevated/50 hover:border-slate-300 dark:hover:border-emerald-700'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 opacity-65 cursor-not-allowed'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {preset.name}
                                </span>
                                <span
                                  className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                                  style={{
                                    backgroundColor: rarity.badgeBg,
                                    color: rarity.badgeText,
                                    border: `1px solid ${rarity.border}`,
                                  }}
                                >
                                  {rarity.label}
                                </span>
                                {isAdminUnlocked && showAdminBadge && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:text-emerald-300">
                                    <Crown className="h-2.5 w-2.5" />
                                    Admin
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {unlocked
                                  ? preset.description
                                  : `Unlocks at Stage ${preset.minStageOrder} (${preset.minXp.toLocaleString()} XP)`}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {[preset.colors.body, preset.colors.wings, preset.colors.horns].map(
                                (hex, idx) => (
                                  <span
                                    key={idx}
                                    className="h-4 w-4 rounded-full border border-slate-300 dark:border-slate-600"
                                    style={{ backgroundColor: hex }}
                                  />
                                ),
                              )}
                              {!unlocked && <Lock className="h-3.5 w-3.5 text-slate-400 ml-0.5" />}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* 9 Independent Dragon Color Regions */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Customize Individual Regions (9 Areas)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {DRAGON_COLOR_REGION_META.map((region) => {
                      const hex = draftColors[region.key];
                      return (
                        <label
                          key={region.key}
                          data-cursor-mode="customize"
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-elevated/50 px-3 py-2.5 hover:border-emerald-400 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                              {region.label}
                            </span>
                            <span className="block font-mono text-[10px] uppercase text-slate-500 dark:text-slate-400">
                              {hex}
                            </span>
                          </div>
                          <input
                            type="color"
                            aria-label={`Select ${region.label} color`}
                            data-testid={`dragon-color-${region.key}`}
                            value={hex}
                            onChange={(e) => handleColorRegionChange(region.key, e.target.value)}
                            className="h-8 w-10 cursor-pointer rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent p-0.5 shrink-0"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'equipment' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>
                    All gear is <strong>100% optional</strong>. Earned items never auto-equip — toggle
                    any unlocked item or keep a natural dragon look anytime.
                  </span>
                </div>

                {DRAGON_EQUIPMENT_SLOT_META.map((slotMeta) => {
                  const slotItems = config.assets.filter(
                    (a) => a.slot === slotMeta.key && a.enabled,
                  );
                  const currentKey = draftEquipment[slotMeta.key];
                  return (
                    <div key={slotMeta.key} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                            {slotMeta.label}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {slotMeta.description}
                          </p>
                        </div>
                        {currentKey && (
                          <button
                            type="button"
                            onClick={() => handleToggleEquipment(slotMeta.key, null)}
                            className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                          >
                            Unequip
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {slotItems.map((item) => {
                          const earnedViaXp =
                            item.minStageOrder <= evolution.stageNumber &&
                            evolution.xp >= item.minXp;
                          const unlocked = earnedViaXp || allowAdminCosmetics;
                          const isAdminUnlocked = !earnedViaXp && unlocked;
                          const compatible =
                            allowAdminCosmetics ||
                            item.compatibleStageOrders.includes(activeStage.order);
                          const equipped = currentKey === item.key;
                          const rarity = COSMETIC_RARITY_META[item.rarity];
                          return (
                            <button
                              key={item.key}
                              type="button"
                              data-testid={`equip-item-${item.key}`}
                              disabled={!unlocked || !compatible}
                              onClick={() => handleToggleEquipment(slotMeta.key, item.key)}
                              className={`flex items-start justify-between gap-2.5 rounded-xl border p-3 text-left transition-all ${
                                equipped
                                  ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/35 ring-1 ring-emerald-500/30'
                                  : unlocked && compatible
                                    ? 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-elevated/50 hover:border-slate-300 dark:hover:border-emerald-700'
                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 opacity-65 cursor-not-allowed'
                              }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="h-3 w-3 rounded-full border border-slate-300 dark:border-slate-600 shrink-0"
                                    style={{ backgroundColor: item.primaryColor }}
                                  />
                                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                    {item.name}
                                  </span>
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                                    style={{
                                      backgroundColor: rarity.badgeBg,
                                      color: rarity.badgeText,
                                      border: `1px solid ${rarity.border}`,
                                    }}
                                  >
                                    {rarity.label}
                                  </span>
                                  {isAdminUnlocked && showAdminBadge && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:text-emerald-300">
                                      <Crown className="h-2.5 w-2.5" />
                                      Admin
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                                  {item.description}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                  <span>Stages: {item.compatibleStageOrders.join(', ')}</span>
                                  {!unlocked && (
                                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                      Requires Stage {item.minStageOrder} ({item.minXp.toLocaleString()} XP)
                                    </span>
                                  )}
                                  {unlocked && !compatible && (
                                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                      Incompatible with {activeStage.name}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="shrink-0 pt-0.5">
                                {!unlocked ? (
                                  <Lock className="h-4 w-4 text-slate-400" />
                                ) : equipped ? (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white">
                                    <Check className="h-3 w-3" />
                                    On
                                  </span>
                                ) : compatible ? (
                                  <span className="rounded-md border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                                    Equip
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-amber-100 dark:bg-amber-950/60 px-2 py-1 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                    Stage Lock
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {feedback && (
              <div
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  feedback.type === 'ok'
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                    : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200'
                }`}
              >
                {feedback.msg}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-elevated/80 px-4 sm:px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetAppearance}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Appearance
            </button>
            {loadout.previousAppearance && (
              <button
                type="button"
                onClick={handleRestorePrevious}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated"
              >
                <History className="h-3.5 w-3.5" />
                Restore Previous
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="dragon-customizer-save"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save & Apply'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
