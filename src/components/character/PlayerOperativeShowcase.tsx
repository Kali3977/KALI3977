import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Palette, Sparkles, Shield } from 'lucide-react';
import {
  getDefaultCharacterStudioConfig,
  getDefaultUserDragonLoadout,
  resolveEvolutionStageFromXp,
  resolveOperativeAppearance,
  type CharacterStudioConfigPayload,
  type EvolutionStageKey,
  type OperativeAnimationKey,
  type UserCharacterLoadoutSelection,
} from '../../lib/domain/character-evolution';
import { Operative3DViewport } from './Operative3DViewport';
import { CharacterPreviewModal } from './CharacterPreviewModal';

interface PlayerOperativeShowcaseProps {
  variant: 'dashboard' | 'profile';
  playerXpOverride?: number;
  playerNameOverride?: string;
}

export const PlayerOperativeShowcase: React.FC<PlayerOperativeShowcaseProps> = ({
  variant,
  playerXpOverride,
  playerNameOverride,
}) => {
  const [config, setConfig] = useState<CharacterStudioConfigPayload>(() =>
    getDefaultCharacterStudioConfig(),
  );
  const [loadout, setLoadout] = useState<UserCharacterLoadoutSelection>(() =>
    getDefaultUserDragonLoadout(),
  );
  const [serverXp, setServerXp] = useState<number>(playerXpOverride ?? 0);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [playerName, setPlayerName] = useState<string>(playerNameOverride || 'Guest Challenger');
  const [previewStageKey, setPreviewStageKey] = useState<EvolutionStageKey | null>(null);
  const [activeAnimation, setActiveAnimation] = useState<OperativeAnimationKey>('idle');
  const [modalOpen, setModalOpen] = useState(false);

  const loadCharacterData = useCallback(async () => {
    try {
      const res = await fetch('/api/character/config', { credentials: 'include' });
      if (!res.ok) return;
      const json = await res.json();
      if (json.config) setConfig(json.config);
      if (json.player) {
        setAuthenticated(Boolean(json.player.authenticated));
        setServerXp(typeof json.player.xp === 'number' ? json.player.xp : 0);
        if (json.player.displayName) setPlayerName(json.player.displayName);
        if (json.player.loadout) {
          setLoadout(json.player.loadout);
          setActiveAnimation(json.player.loadout.preferredAnimation || 'idle');
        }
      }
    } catch {
      // Fall back safely to default dragon config
    }
  }, []);

  useEffect(() => {
    loadCharacterData();
  }, [loadCharacterData]);

  const effectiveXp = typeof playerXpOverride === 'number' ? playerXpOverride : serverXp;
  const effectiveName = playerNameOverride || playerName;

  const evolution = useMemo(
    () => resolveEvolutionStageFromXp(effectiveXp, config),
    [effectiveXp, config],
  );

  const displayedStage = useMemo(() => {
    if (!previewStageKey) return evolution.stage;
    return config.stages.find((s) => s.key === previewStageKey) || evolution.stage;
  }, [previewStageKey, evolution.stage, config.stages]);

  const appearance = useMemo(
    () =>
      resolveOperativeAppearance({
        stage: displayedStage,
        config,
        playerXp: effectiveXp,
        loadout,
        allowLockedPreview: previewStageKey !== null,
        animationOverride: activeAnimation,
      }),
    [displayedStage, config, effectiveXp, loadout, previewStageKey, activeAnimation],
  );

  const animPreset = config.animations.find((a) => a.key === activeAnimation);
  const equippedCount = Object.values(appearance.equippedAssets).filter(Boolean).length;

  return (
    <section
      aria-label="3D Dragon Companion Showcase"
      className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-4">
          <Operative3DViewport
            appearance={appearance}
            animationSpeed={animPreset?.speedMultiplier ?? 1}
            heightClass={variant === 'dashboard' ? 'h-[380px] sm:h-[430px]' : 'h-[350px] sm:h-[400px]'}
            darkBackdrop={false}
            testId={variant === 'dashboard' ? 'kali-3d-dashboard-canvas' : 'kali-3d-profile-canvas'}
            themeScene={{
              bg: '#f4f8f6',
              bgTop: '#ffffff',
              bgBottom: '#eaf4ee',
              islandTop: '#e7f3ec',
              islandStone: '#cbd5e1',
              rim: '#16a34a',
            }}
          />
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-slate-200 p-5 bg-slate-50/50">
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  3D Dragon Companion · Stage {evolution.stageNumber}/5
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {effectiveName}&apos;s {displayedStage.name}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">{displayedStage.summary}</p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">XP Evolution Progress</span>
                <span className="font-mono font-bold text-emerald-700">
                  {evolution.xp.toLocaleString()} XP
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${evolution.stageProgressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                {evolution.nextStage
                  ? `${evolution.xpNeededForNextStage.toLocaleString()} XP until ${evolution.nextStage.name}`
                  : 'Maximum Stage 5 Legendary Dragon achieved!'}
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Evolution Stages
              </span>
              <div className="grid grid-cols-5 gap-1">
                {config.stages.map((st) => {
                  const active = displayedStage.key === st.key;
                  const unlocked = st.order <= evolution.stageNumber;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() =>
                        setPreviewStageKey(st.key === evolution.stage.key ? null : st.key)
                      }
                      className={`rounded-lg border px-1.5 py-1.5 text-[10px] font-bold transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-700 text-white'
                          : unlocked
                            ? 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'
                            : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {st.order}. {st.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <Shield className="h-3.5 w-3.5 text-emerald-700" />
                Equipped Cosmetics
              </span>
              <span className="font-mono font-bold text-slate-900">
                {equippedCount} active · {evolution.unlockedAssetKeys.length} unlocked
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-orange-700 transition-colors"
          >
            <Palette className="h-4 w-4" />
            Customize Dragon Colors &amp; Equipment
          </button>
        </div>
      </div>

      <CharacterPreviewModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        config={config}
        evolution={evolution}
        loadout={loadout}
        authenticated={authenticated}
        onSaved={(next) => {
          setLoadout(next);
          setActiveAnimation(next.preferredAnimation || 'idle');
        }}
      />
    </section>
  );
};
