import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  CheckCircle2,
  FileUp,
  History,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Operative3DViewport } from './Operative3DViewport';
import {
  COSMETIC_RARITY_META,
  DEFAULT_DRAGON_EQUIPMENT,
  DRAGON_COLOR_REGION_META,
  DRAGON_EQUIPMENT_SLOT_META,
  getDefaultCharacterStudioConfig,
  resolveOperativeAppearance,
  type CharacterCosmeticAsset,
  type CharacterStudioConfigPayload,
  type CosmeticRarity,
  type DragonColorPreset,
  type DragonColorRegionKey,
  type DragonEquipmentSlotKey,
  type EvolutionStageConfig,
  type EvolutionStageKey,
  type OperativeAnimationKey,
} from '../../lib/domain/character-evolution';

interface StudioVersionRecord {
  id: number;
  version: number;
  label: string;
  status: string;
  notes: string;
  publishedAt: string;
  createdAt: string;
  config: CharacterStudioConfigPayload;
}

interface UploadedDragonAsset {
  id: number;
  slug: string;
  name: string;
  stageKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  validationSummary: string;
  enabled: boolean;
  url: string;
  createdAt: string;
}

interface StudioApiPayload {
  published: {
    id: number | null;
    version: number;
    label: string;
    publishedAt: string | null;
    config: CharacterStudioConfigPayload;
  };
  draft: {
    id: number;
    version: number;
    label: string;
    notes: string;
    updatedAt: string;
    config: CharacterStudioConfigPayload;
  } | null;
  history: StudioVersionRecord[];
  customAssets: UploadedDragonAsset[];
  auditLogs: Array<{
    id: number;
    actorEmail: string | null;
    action: string;
    resourceId: string;
    createdAt: string;
  }>;
}

const RARITY_OPTIONS: CosmeticRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CharacterStudioAdminPanel: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [publishedInfo, setPublishedInfo] = useState<{ version: number; label: string } | null>(
    null,
  );
  const [history, setHistory] = useState<StudioVersionRecord[]>([]);
  const [customAssets, setCustomAssets] = useState<UploadedDragonAsset[]>([]);
  const [auditLogs, setAuditLogs] = useState<StudioApiPayload['auditLogs']>([]);

  const [draftConfig, setDraftConfig] = useState<CharacterStudioConfigPayload>(() =>
    getDefaultCharacterStudioConfig(),
  );
  const [releaseLabel, setReleaseLabel] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');

  const [studioTab, setStudioTab] = useState<
    'stages' | 'equipment' | 'presets' | 'models' | 'animations' | 'history'
  >('stages');
  const [selectedStageKey, setSelectedStageKey] = useState<EvolutionStageKey>('legendary');
  const [previewAnim, setPreviewAnim] = useState<OperativeAnimationKey>('idle');
  const [previewAssetKey, setPreviewAssetKey] = useState<string | null>(null);
  const [previewPresetKey, setPreviewPresetKey] = useState<string | null>(null);

  // New Equipment Form
  const [newItemName, setNewItemName] = useState('');
  const [newItemSlot, setNewItemSlot] = useState<DragonEquipmentSlotKey>('armor');
  const [newItemRarity, setNewItemRarity] = useState<CosmeticRarity>('rare');
  const [newItemStage, setNewItemStage] = useState<number>(2);
  const [newItemMinXp, setNewItemMinXp] = useState<number>(400);
  const [newItemColor, setNewItemColor] = useState('#16a34a');
  const [newItemDesc, setNewItemDesc] = useState('');

  // GLB / GLTF Upload Form
  const [uploadName, setUploadName] = useState('');
  const [uploadStageKey, setUploadStageKey] = useState<string>('any');
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStudio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<StudioApiPayload>('/api/admin/character-studio');
      setPublishedInfo({
        version: res.published.version,
        label: res.published.label,
      });
      setHistory(res.history || []);
      setCustomAssets(res.customAssets || []);
      setAuditLogs(res.auditLogs || []);
      const baseCfg = res.draft?.config || res.published.config || getDefaultCharacterStudioConfig();
      setDraftConfig(baseCfg);
      setReleaseLabel(res.draft?.label || `v${res.published.version + 1} — Dragon Studio Update`);
      setReleaseNotes(res.draft?.notes || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Character Studio.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  const selectedStage = useMemo(
    () => draftConfig.stages.find((s) => s.key === selectedStageKey) || draftConfig.stages[0],
    [draftConfig.stages, selectedStageKey],
  );

  const previewLoadout = useMemo(() => {
    const equipment = { ...DEFAULT_DRAGON_EQUIPMENT };
    if (previewAssetKey) {
      const item = draftConfig.assets.find((a) => a.key === previewAssetKey);
      if (item) {
        equipment[item.slot] = item.key;
      }
    }
    const preset = previewPresetKey
      ? draftConfig.colorPresets.find((p) => p.key === previewPresetKey)
      : null;
    const colors = preset
      ? { ...preset.colors, presetKey: preset.key }
      : { ...selectedStage.defaultColors, presetKey: null };

    return {
      colors,
      equipment,
      preferredAnimation: previewAnim,
    };
  }, [previewAssetKey, previewPresetKey, draftConfig.assets, draftConfig.colorPresets, selectedStage, previewAnim]);

  const activeAnimConfig = useMemo(
    () => draftConfig.animations.find((a) => a.key === previewAnim),
    [draftConfig.animations, previewAnim],
  );

  const appearance = useMemo(
    () =>
      resolveOperativeAppearance({
        stage: selectedStage,
        config: draftConfig,
        loadout: previewLoadout,
        allowLockedPreview: true,
        animationOverride: previewAnim,
      }),
    [selectedStage, draftConfig, previewLoadout, previewAnim],
  );

  const updateStage = (key: EvolutionStageKey, patch: Partial<EvolutionStageConfig>) => {
    setDraftConfig((prev) => ({
      ...prev,
      stages: prev.stages.map((s) => (s.key === key ? { ...s, ...patch } : s)),
    }));
  };

  const updateStageColor = (
    key: EvolutionStageKey,
    region: DragonColorRegionKey,
    hex: string,
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      stages: prev.stages.map((s) => {
        if (s.key !== key) return s;
        const nextColors = { ...s.defaultColors, [region]: hex };
        return {
          ...s,
          defaultColors: nextColors,
          armorColor: nextColors.body,
          secondaryArmorColor: nextColors.scales,
          undersuitColor: nextColors.belly,
          accentColor: nextColors.wings,
          visorColor: nextColors.eyes,
        };
      }),
    }));
  };

  const updateAsset = (key: string, patch: Partial<CharacterCosmeticAsset>) => {
    setDraftConfig((prev) => ({
      ...prev,
      assets: prev.assets.map((a) => (a.key === key ? { ...a, ...patch } : a)),
    }));
  };

  const toggleAssetStageCompat = (asset: CharacterCosmeticAsset, stageOrder: number) => {
    const exists = asset.compatibleStageOrders.includes(stageOrder);
    if (exists && asset.compatibleStageOrders.length <= 1) return;
    const next = exists
      ? asset.compatibleStageOrders.filter((n) => n !== stageOrder)
      : [...asset.compatibleStageOrders, stageOrder].sort((a, b) => a - b);
    updateAsset(asset.key, { compatibleStageOrders: next });
  };

  const updateColorPreset = (key: string, patch: Partial<DragonColorPreset>) => {
    setDraftConfig((prev) => ({
      ...prev,
      colorPresets: prev.colorPresets.map((p) => (p.key === key ? { ...p, ...patch } : p)),
    }));
  };

  const handleAddEquipment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const slug = `${newItemSlot}_${newItemName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 26)}_${Date.now().toString(36).slice(-3)}`;

    const styleVariantBySlot: Record<DragonEquipmentSlotKey, string> = {
      armor: 'plate',
      headgear: 'visor',
      neck: 'medallion',
      back: 'pack',
      claws_tail: 'tail_charm',
      aura_effect: 'motes',
    };

    const nextAsset: CharacterCosmeticAsset = {
      key: slug,
      name: newItemName.trim().slice(0, 48),
      slot: newItemSlot,
      rarity: newItemRarity,
      minStageOrder: newItemStage,
      minXp: Math.max(0, Math.floor(newItemMinXp)),
      compatibleStageOrders: [1, 2, 3, 4, 5].filter((n) => n >= newItemStage),
      description: newItemDesc.trim().slice(0, 180) || 'Optional Super Admin Dragon cosmetic item.',
      primaryColor: newItemColor,
      secondaryColor: '#f8fafc',
      styleVariant: styleVariantBySlot[newItemSlot],
      enabled: true,
    };

    setDraftConfig((prev) => ({
      ...prev,
      assets: [...prev.assets, nextAsset],
    }));
    setPreviewAssetKey(nextAsset.key);
    setNewItemName('');
    setNewItemDesc('');
    setNotice(`Added optional Dragon gear "${nextAsset.name}" to draft. Save Draft or Publish to apply.`);
  };

  const handleUpload3DAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
      setError('Only validated .glb or .gltf 3D models are accepted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('3D model exceeds the 5 MB upload size limit.');
      return;
    }

    setUploadingAsset(true);
    setError(null);
    setNotice(null);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected 3D model file.'));
        reader.readAsDataURL(file);
      });

      const res = await apiFetch<{ ok: boolean; asset: UploadedDragonAsset }>(
        '/api/admin/character-studio/assets',
        {
          method: 'POST',
          body: JSON.stringify({
            name: uploadName.trim() || file.name.replace(/\.(glb|gltf)$/i, ''),
            stageKey: uploadStageKey,
            fileName: file.name,
            contentBase64: base64,
          }),
        },
      );

      setCustomAssets((prev) => [res.asset, ...prev]);
      setUploadName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setNotice(
        `Uploaded and validated "${res.asset.name}" (${res.asset.validationSummary}). Assign it to any Dragon stage in Evolution Stages.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '3D model upload failed validation.');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleDelete3DAsset = async (asset: UploadedDragonAsset) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/character-studio/assets/${asset.id}`, {
        method: 'DELETE',
      });
      setCustomAssets((prev) => prev.filter((a) => a.id !== asset.id));
      setDraftConfig((prev) => ({
        ...prev,
        stages: prev.stages.map((s) =>
          s.customAssetSlug === asset.slug ? { ...s, customAssetSlug: null } : s,
        ),
      }));
      setNotice(`Removed custom 3D asset "${asset.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete 3D asset.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/character-studio/draft', {
        method: 'POST',
        body: JSON.stringify({
          label: releaseLabel || 'Working Dragon Draft',
          notes: releaseNotes,
          config: draftConfig,
        }),
      });
      setNotice('Dragon Companion draft saved safely without affecting live players.');
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; published: { version: number; label: string } }>(
        '/api/admin/character-studio/publish',
        {
          method: 'POST',
          body: JSON.stringify({
            label: releaseLabel,
            notes: releaseNotes,
            config: draftConfig,
          }),
        },
      );
      setNotice(
        `Published 3D Dragon Companion Studio v${res.published.version} live to all players.`,
      );
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish configuration.');
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (targetId: number, targetVersion: number) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; published: { version: number; label: string } }>(
        '/api/admin/character-studio/rollback',
        {
          method: 'POST',
          body: JSON.stringify({ targetId }),
        },
      );
      setNotice(
        `Rolled back live Dragon Companion config to v${targetVersion} (active as v${res.published.version}).`,
      );
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFactoryReset = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; published: { version: number } }>(
        '/api/admin/character-studio/reset',
        { method: 'POST' },
      );
      setNotice(
        `Restored factory 5-stage Kali3977 3D Dragon defaults (published as v${res.published.version}).`,
      );
      await loadStudio();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Factory reset failed.');
    } finally {
      setBusy(false);
    }
  };

  if (user?.role !== 'owner') {
    return (
      <section className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-6 space-y-2">
        <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-sm">
          <ShieldAlert className="h-4 w-4" />
          Super Admin Authorization Required
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300">
          3D Dragon Character Studio is restricted exclusively to the platform Super Admin (owner)
          role with MFA enforcement on the backend.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Super Admin Exclusive · Backend RBAC + MFA Enforced
          </p>
          <h2 className="mt-0.5 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            3D Dragon Companion Studio
          </h2>
          <p className="text-xs text-slate-600 dark:text-kali-muted mt-0.5">
            Configure the 5 Dragon evolution stages, XP thresholds, color presets, optional gear,
            validated .GLB/.GLTF uploads, and live versioning.
            {publishedInfo && (
              <span className="ml-2 font-mono text-emerald-700 dark:text-emerald-400">
                Active Live: v{publishedInfo.version} ({publishedInfo.label})
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleFactoryReset()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Factory Reset
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveDraft()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublish()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            Publish Live Version
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-xs text-slate-600 dark:text-slate-300">
          <RefreshCw className="h-4 w-4 animate-spin text-emerald-600" />
          Loading 3D Dragon Companion Studio configurations and version history...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Live White-Studio 3D Dragon Preview */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white overflow-hidden shadow-sm">
              <Operative3DViewport
                appearance={appearance}
                animationSpeed={activeAnimConfig?.speedMultiplier ?? 1.0}
                heightClass="h-[380px] sm:h-[440px]"
                darkBackdrop={false}
                cursorTracking={true}
                showControls={true}
                showStageBadge={true}
                testId="kali-3d-dragon-studio-canvas"
              />
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Preview Dragon Evolution Stage
                </span>
                {(previewAssetKey || previewPresetKey) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewAssetKey(null);
                      setPreviewPresetKey(null);
                    }}
                    className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                  >
                    Clear Preview Overrides
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {draftConfig.stages.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setSelectedStageKey(st.key)}
                    className={`rounded-lg border px-1.5 py-1.5 text-center text-[11px] transition-colors ${
                      selectedStageKey === st.key
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                        : 'border-slate-200 dark:border-kali-border text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-kali-elevated'
                    }`}
                  >
                    <div className="font-mono text-[10px] opacity-75">S{st.order}</div>
                    <div className="truncate">{st.name.replace(' Dragon', '')}</div>
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-kali-border">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Preview Dragon Animation
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {draftConfig.animations.map((anim) => (
                    <button
                      key={anim.key}
                      type="button"
                      onClick={() => setPreviewAnim(anim.key)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                        previewAnim === anim.key
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                          : 'border-slate-200 dark:border-kali-border text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {anim.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2 pt-2 border-t border-slate-200 dark:border-kali-border">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Release Label
                  <input
                    type="text"
                    value={releaseLabel}
                    onChange={(e) => setReleaseLabel(e.target.value)}
                    placeholder="v2 — Dragon Companion Update"
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
                  />
                </label>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Release Notes
                  <input
                    type="text"
                    value={releaseNotes}
                    onChange={(e) => setReleaseNotes(e.target.value)}
                    placeholder="Summary of dragon stage, palette, or gear updates..."
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Right Column: Studio Configuration Editors */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-5">
            {/* Sub-tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-kali-border pb-3">
              {[
                { id: 'stages', label: 'Dragon Stages (1–5)' },
                { id: 'equipment', label: `Equipment (${draftConfig.assets.length})` },
                { id: 'presets', label: `Color Presets (${draftConfig.colorPresets.length})` },
                { id: 'models', label: `3D Uploads (${customAssets.length})` },
                { id: 'animations', label: 'Animations' },
                { id: 'history', label: `Versions (${history.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTab(t.id as typeof studioTab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    studioTab === t.id
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-slate-600 dark:text-kali-muted hover:bg-slate-100 dark:hover:bg-kali-elevated'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: DRAGON EVOLUTION STAGES (1-5) */}
            {studioTab === 'stages' && selectedStage && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      Stage {selectedStage.order}: {selectedStage.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-kali-muted">
                      Connected directly to existing player XP — players evolve automatically when
                      reaching Min XP.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftConfig(getDefaultCharacterStudioConfig())}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-emerald-600"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Draft Defaults
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-xs font-medium">
                    Stage Name
                    <input
                      type="text"
                      value={selectedStage.name}
                      onChange={(e) => updateStage(selectedStage.key, { name: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Companion Title
                    <input
                      type="text"
                      value={selectedStage.title}
                      onChange={(e) => updateStage(selectedStage.key, { title: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs font-medium">
                    Min XP Threshold
                    <input
                      type="number"
                      min={selectedStage.order === 1 ? 0 : 50}
                      disabled={selectedStage.order === 1}
                      value={selectedStage.minXp}
                      onChange={(e) =>
                        updateStage(selectedStage.key, {
                          minXp: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-1.5 font-mono text-xs disabled:opacity-60"
                    />
                  </label>
                </div>

                <label className="block text-xs font-medium">
                  Evolution Stage Description
                  <textarea
                    rows={2}
                    value={selectedStage.summary}
                    onChange={(e) => updateStage(selectedStage.key, { summary: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs"
                  />
                </label>

                {/* Dragon Anatomy Proportions */}
                <div className="border-t border-slate-200 dark:border-kali-border pt-3 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    3D Dragon Anatomy & Stage Proportions
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(
                      [
                        ['bodyScale', 'Body Scale', 0.6, 1.5, 0.02],
                        ['headProportion', 'Head Ratio', 0.8, 1.4, 0.02],
                        ['wingSpan', 'Wing Span', 0.35, 1.7, 0.03],
                        ['hornLength', 'Horn Length', 0.25, 1.65, 0.03],
                        ['tailLength', 'Tail Length', 0.55, 1.6, 0.03],
                        ['eyeScale', 'Eye Size', 0.8, 1.45, 0.02],
                      ] as const
                    ).map(([field, label, min, max, step]) => (
                      <label key={field} className="text-xs font-medium">
                        {label} ({selectedStage[field].toFixed(2)}x)
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={selectedStage[field]}
                          onChange={(e) =>
                            updateStage(selectedStage.key, { [field]: Number(e.target.value) })
                          }
                          className="mt-1 w-full accent-emerald-600"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3 pt-1 text-xs">
                    {(
                      [
                        ['hasCrownedHorns', 'Crowned Horn Branches'],
                        ['hasEnergyMarkings', 'Glowing Cyber Markings'],
                        ['hasFloatingEmbers', 'Ambient Floating Embers'],
                      ] as const
                    ).map(([prop, label]) => (
                      <label
                        key={prop}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-kali-border px-2.5 py-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedStage[prop]}
                          onChange={(e) =>
                            updateStage(selectedStage.key, { [prop]: e.target.checked })
                          }
                          className="accent-emerald-600"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Optional Custom Uploaded 3D Model Override */}
                <div className="border-t border-slate-200 dark:border-kali-border pt-3">
                  <label className="block text-xs font-medium">
                    Optional Custom Uploaded 3D Model (.GLB/.GLTF)
                    <select
                      value={selectedStage.customAssetSlug || ''}
                      onChange={(e) =>
                        updateStage(selectedStage.key, {
                          customAssetSlug: e.target.value || null,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
                    >
                      <option value="">Built-in Living Procedural 3D Dragon (Recommended)</option>
                      {customAssets
                        .filter((a) => a.enabled)
                        .map((a) => (
                          <option key={a.slug} value={a.slug}>
                            {a.name} ({a.fileName} · {formatBytes(a.byteSize)})
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                {/* 9 Region Default Colors */}
                <div className="border-t border-slate-200 dark:border-kali-border pt-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Stage Default Palette (9 Independent Color Regions)
                  </p>
                  <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3">
                    {DRAGON_COLOR_REGION_META.map((reg) => (
                      <label key={reg.key} className="text-xs font-medium">
                        <span className="block truncate">{reg.label}</span>
                        <div className="mt-1 flex items-center gap-2">
                          <input
                            type="color"
                            value={selectedStage.defaultColors[reg.key]}
                            onChange={(e) =>
                              updateStageColor(selectedStage.key, reg.key, e.target.value)
                            }
                            className="h-7 w-9 rounded border border-slate-200 dark:border-kali-border bg-transparent cursor-pointer"
                          />
                          <span className="font-mono text-[11px] text-slate-500">
                            {selectedStage.defaultColors[reg.key]}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: OPTIONAL DRAGON EQUIPMENT & ACCESSORIES */}
            {studioTab === 'equipment' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleAddEquipment}
                  className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Plus className="h-3.5 w-3.5 text-emerald-600" />
                      Add Optional Dragon Equipment Item (Never Auto-Equipped)
                    </div>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <input
                      type="text"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="Equipment name..."
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs"
                      required
                    />
                    <select
                      value={newItemSlot}
                      onChange={(e) => setNewItemSlot(e.target.value as DragonEquipmentSlotKey)}
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs"
                    >
                      {DRAGON_EQUIPMENT_SLOT_META.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newItemRarity}
                      onChange={(e) => setNewItemRarity(e.target.value as CosmeticRarity)}
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs"
                    >
                      {RARITY_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          Rarity: {COSMETIC_RARITY_META[r].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-4">
                    <select
                      value={newItemStage}
                      onChange={(e) => setNewItemStage(Number(e.target.value))}
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs"
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          Min Stage {n}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={newItemMinXp}
                      onChange={(e) => setNewItemMinXp(Number(e.target.value) || 0)}
                      placeholder="Min XP"
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={newItemDesc}
                      onChange={(e) => setNewItemDesc(e.target.value)}
                      placeholder="Short description..."
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={newItemColor}
                        onChange={(e) => setNewItemColor(e.target.value)}
                        className="h-8 w-10 rounded border border-slate-200 dark:border-kali-border bg-transparent"
                      />
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </form>

                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {draftConfig.assets.map((asset) => {
                    const rarityMeta = COSMETIC_RARITY_META[asset.rarity];
                    return (
                      <div
                        key={asset.key}
                        className="rounded-lg border border-slate-200 dark:border-kali-border p-3 text-xs space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="color"
                              aria-label={`Color for ${asset.name}`}
                              value={asset.primaryColor}
                              onChange={(e) =>
                                updateAsset(asset.key, { primaryColor: e.target.value })
                              }
                              className="h-7 w-7 rounded border border-slate-300 dark:border-slate-700 bg-transparent shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                                <span className="truncate">{asset.name}</span>
                                <span
                                  className="rounded px-1.5 py-0.5 text-[10px] font-semibold border"
                                  style={{
                                    backgroundColor: rarityMeta.badgeBg,
                                    color: rarityMeta.badgeText,
                                    borderColor: rarityMeta.border,
                                  }}
                                >
                                  {rarityMeta.label}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-kali-muted">
                                {asset.slot} · Unlocks Stage {asset.minStageOrder} ({asset.minXp}{' '}
                                XP)
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <select
                              aria-label={`Rarity for ${asset.name}`}
                              value={asset.rarity}
                              onChange={(e) =>
                                updateAsset(asset.key, {
                                  rarity: e.target.value as CosmeticRarity,
                                })
                              }
                              className="rounded border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-1.5 py-1 text-[11px]"
                            >
                              {RARITY_OPTIONS.map((r) => (
                                <option key={r} value={r}>
                                  {COSMETIC_RARITY_META[r].label}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label={`Required stage for ${asset.name}`}
                              value={asset.minStageOrder}
                              onChange={(e) =>
                                updateAsset(asset.key, { minStageOrder: Number(e.target.value) })
                              }
                              className="rounded border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-1.5 py-1 text-[11px]"
                            >
                              {[1, 2, 3, 4, 5].map((n) => (
                                <option key={n} value={n}>
                                  Min S{n}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewAssetKey((cur) =>
                                  cur === asset.key ? null : asset.key,
                                )
                              }
                              className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                                previewAssetKey === asset.key
                                  ? 'bg-emerald-600 text-white font-semibold'
                                  : 'border border-slate-200 dark:border-kali-border hover:bg-slate-100 dark:hover:bg-kali-elevated'
                              }`}
                            >
                              {previewAssetKey === asset.key ? 'Previewing' : 'Preview'}
                            </button>
                            <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={asset.enabled}
                                onChange={(e) =>
                                  updateAsset(asset.key, { enabled: e.target.checked })
                                }
                                className="accent-emerald-600"
                              />
                              On
                            </label>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-kali-border/60 text-[11px]">
                          <span className="text-slate-500 font-medium">Compatible Stages:</span>
                          {[1, 2, 3, 4, 5].map((stageNum) => {
                            const active = asset.compatibleStageOrders.includes(stageNum);
                            return (
                              <button
                                key={stageNum}
                                type="button"
                                onClick={() => toggleAssetStageCompat(asset, stageNum)}
                                className={`rounded px-2 py-0.5 font-mono text-[10px] border transition-colors ${
                                  active
                                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 font-semibold'
                                    : 'border-slate-200 dark:border-kali-border text-slate-400'
                                }`}
                              >
                                S{stageNum}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: COLOR PRESETS */}
            {studioTab === 'presets' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-kali-muted">
                  <Palette className="h-3.5 w-3.5 text-emerald-600" />
                  Configure XP-unlocked rarity-tiered color palettes available in the player Dragon
                  Customizer.
                </div>
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {draftConfig.colorPresets.map((preset) => {
                    const rarityMeta = COSMETIC_RARITY_META[preset.rarity];
                    return (
                      <div
                        key={preset.key}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-kali-border p-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {preset.name}
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-semibold border"
                              style={{
                                backgroundColor: rarityMeta.badgeBg,
                                color: rarityMeta.badgeText,
                                borderColor: rarityMeta.border,
                              }}
                            >
                              {rarityMeta.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {(
                              [
                                'body',
                                'scales',
                                'wings',
                                'horns',
                                'eyes',
                                'belly',
                                'markings',
                              ] as const
                            ).map((rk) => (
                              <span
                                key={rk}
                                title={rk}
                                className="h-3.5 w-3.5 rounded-sm border border-slate-300"
                                style={{ backgroundColor: preset.colors[rk] }}
                              />
                            ))}
                            <span className="ml-2 text-[11px] text-slate-500">
                              Stage {preset.minStageOrder} · {preset.minXp.toLocaleString()} XP
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            aria-label={`Unlock stage for ${preset.name}`}
                            value={preset.minStageOrder}
                            onChange={(e) =>
                              updateColorPreset(preset.key, {
                                minStageOrder: Number(e.target.value),
                              })
                            }
                            className="rounded border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg px-2 py-1 text-[11px]"
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>
                                Stage {n}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPresetKey((cur) =>
                                cur === preset.key ? null : preset.key,
                              )
                            }
                            className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                              previewPresetKey === preset.key
                                ? 'bg-emerald-600 text-white font-semibold'
                                : 'border border-slate-200 dark:border-kali-border hover:bg-slate-100 dark:hover:bg-kali-elevated'
                            }`}
                          >
                            {previewPresetKey === preset.key ? 'Previewing' : 'Preview'}
                          </button>
                          <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={preset.enabled}
                              onChange={(e) =>
                                updateColorPreset(preset.key, { enabled: e.target.checked })
                              }
                              className="accent-emerald-600"
                            />
                            Enabled
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: VALIDATED 3D MODEL UPLOADS (.GLB / .GLTF) */}
            {studioTab === 'models' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-bg p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <FileUp className="h-4 w-4 text-emerald-600" />
                    Upload Validated 3D Dragon Asset (.GLB or .GLTF · Max 5 MB)
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-kali-muted">
                    Server validates glTF 2.0 binary magic headers / JSON schema, blocks external
                    URIs and path traversal, stores files safely with randomized names, and audits
                    every upload.
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <input
                      type="text"
                      value={uploadName}
                      onChange={(e) => setUploadName(e.target.value)}
                      placeholder="Asset display name..."
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={uploadStageKey}
                      onChange={(e) => setUploadStageKey(e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs"
                    >
                      <option value="any">Any Dragon Stage</option>
                      {draftConfig.stages.map((st) => (
                        <option key={st.key} value={st.key}>
                          Stage {st.order}: {st.name}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingAsset ? 'Validating...' : 'Choose .GLB / .GLTF'}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".glb,.gltf"
                        disabled={uploadingAsset}
                        onChange={(e) => void handleUpload3DAsset(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {customAssets.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 dark:border-kali-border p-6 text-center text-xs text-slate-500 dark:text-kali-muted">
                      <Box className="h-6 w-6 mx-auto mb-2 text-slate-400" />
                      No custom .GLB/.GLTF assets uploaded yet. All 5 stages currently use the
                      built-in living procedural 3D Dragon Companion.
                    </div>
                  ) : (
                    customAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-kali-border p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {asset.name}{' '}
                            <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                              ({asset.slug})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-kali-muted">
                            {asset.fileName} · {formatBytes(asset.byteSize)} ·{' '}
                            {asset.validationSummary} · SHA {asset.sha256.slice(0, 10)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              updateStage(selectedStage.key, { customAssetSlug: asset.slug });
                              setNotice(
                                `Assigned "${asset.name}" to ${selectedStage.name} in draft.`,
                              );
                            }}
                            className="rounded border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100"
                          >
                            Attach to S{selectedStage.order}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete3DAsset(asset)}
                            className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: ANIMATIONS */}
            {studioTab === 'animations' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-kali-muted">
                  Configure playback speed, enable/disable Dragon stances, and set the default
                  living idle animation.
                </p>
                {draftConfig.animations.map((anim) => (
                  <div
                    key={anim.key}
                    className="rounded-lg border border-slate-200 dark:border-kali-border p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {anim.label}
                        </span>
                        <p className="text-[11px] text-slate-500 dark:text-kali-muted">
                          {anim.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewAnim(anim.key)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-kali-border px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated"
                        >
                          <Sparkles className="h-3 w-3 text-emerald-600" />
                          Test
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              defaultAnimation: anim.key,
                            }))
                          }
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                            draftConfig.defaultAnimation === anim.key
                              ? 'bg-emerald-600 text-white font-semibold'
                              : 'border border-slate-200 dark:border-kali-border'
                          }`}
                        >
                          {draftConfig.defaultAnimation === anim.key ? 'Default' : 'Set Default'}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <label className="flex items-center gap-2 flex-1 min-w-[180px]">
                        <span className="text-[11px] text-slate-500 whitespace-nowrap">
                          Speed ({anim.speedMultiplier.toFixed(2)}x)
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={2.0}
                          step={0.05}
                          value={anim.speedMultiplier}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              animations: prev.animations.map((a) =>
                                a.key === anim.key
                                  ? { ...a, speedMultiplier: Number(e.target.value) }
                                  : a,
                              ),
                            }))
                          }
                          className="w-full accent-emerald-600"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[11px]">
                        <input
                          type="checkbox"
                          disabled={anim.key === 'idle'}
                          checked={anim.enabled}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              animations: prev.animations.map((a) =>
                                a.key === anim.key ? { ...a, enabled: e.target.checked } : a,
                              ),
                            }))
                          }
                          className="accent-emerald-600"
                        />
                        Enabled for players
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 6: VERSION HISTORY, ROLLBACK & AUDIT LOG */}
            {studioTab === 'history' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <History className="h-3.5 w-3.5 text-emerald-600" />
                    Published Configuration Versions
                  </div>
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {history.map((ver) => (
                      <div
                        key={ver.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-kali-border p-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            v{ver.version} — {ver.label}{' '}
                            {ver.status === 'published' && (
                              <span className="ml-1.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                                (Live)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-kali-muted">
                            {new Date(ver.publishedAt).toLocaleString()}
                            {ver.notes ? ` · ${ver.notes}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDraftConfig(ver.config);
                              setNotice(`Loaded v${ver.version} into draft editor for preview.`);
                            }}
                            className="rounded border border-slate-200 dark:border-kali-border px-2.5 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-kali-elevated"
                          >
                            Load in Editor
                          </button>
                          {ver.status !== 'published' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRollback(ver.id, ver.version)}
                              className="inline-flex items-center gap-1 rounded bg-orange-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Rollback
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {auditLogs.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-kali-border pt-4 space-y-2">
                    <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Recent Character Studio Audit Trail
                    </h4>
                    <div className="divide-y divide-slate-200 dark:divide-kali-border text-[11px]">
                      {auditLogs.slice(0, 8).map((log) => (
                        <div key={log.id} className="flex items-center justify-between py-1.5">
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {log.action} ({log.resourceId})
                          </span>
                          <span className="text-slate-500">
                            {log.actorEmail || 'system'} ·{' '}
                            {new Date(log.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
