import React from 'react';
import {
  BRAIN_DISCOVERIES_400,
  BRAIN_REGIONS,
  type BrainDiscoveryObject,
  type BrainRegionDefinition,
  type BrainRegionId,
  type ZoomLevel,
} from '../../lib/brain3d/discoveryCatalog400';
import { BrainInfoPanel } from './BrainInfoPanel';

interface BrainSvgFallbackProps {
  activeRegionId: BrainRegionId | null;
  selectedObject: BrainDiscoveryObject | null;
  selectedRegion: BrainRegionDefinition | null;
  zoomLevel: ZoomLevel;
  discoveredIds: ReadonlySet<string>;
  onSelectRegion: (id: BrainRegionId) => void;
  onSelectObject: (id: string, targetZoom?: ZoomLevel) => void;
  onJumpZoomLevel: (level: ZoomLevel) => void;
  onOpenDomain: (category: string) => void;
  onClosePanel: () => void;
}

const REGION_SVG_POS: Record<BrainRegionId, { x: number; y: number }> = {
  'prefrontal-cortex': { x: 112, y: 122 },
  'motor-cortex': { x: 184, y: 80 },
  'parietal-cortex': { x: 266, y: 92 },
  'temporal-cortex': { x: 204, y: 162 },
  'occipital-cortex': { x: 322, y: 138 },
  cerebellum: { x: 292, y: 204 },
  'brainstem-limbic': { x: 224, y: 232 },
};

/**
 * Accessible anatomical 2D SVG brain fallback for reduced-motion preferences
 * or browsers without WebGL support.
 */
export const BrainSvgFallback: React.FC<BrainSvgFallbackProps> = ({
  activeRegionId,
  selectedObject,
  selectedRegion,
  zoomLevel,
  discoveredIds,
  onSelectRegion,
  onSelectObject,
  onJumpZoomLevel,
  onOpenDomain,
  onClosePanel,
}) => {
  return (
    <div
      data-testid="cyber-hero-svg-fallback"
      className="relative flex h-full w-full flex-col justify-between bg-[#080c12] p-4 text-slate-100 select-none"
    >
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="font-semibold text-slate-200">
          Cybersecurity Neural Brain · Accessible 2D Map
        </span>
        <span>
          {discoveredIds.size}/{BRAIN_DISCOVERIES_400.length} discovered
        </span>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        <svg
          viewBox="0 0 420 290"
          className="h-full max-h-[340px] w-full max-w-[460px]"
          role="img"
          aria-label="Anatomical human brain mapped to seven cybersecurity domains"
        >
          <defs>
            <radialGradient id="brainAura" cx="50%" cy="48%" r="48%">
              <stop offset="0%" stopColor="#1e3a5f" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#080c12" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="420" height="290" fill="url(#brainAura)" />

          <path
            d="M 102 162 C 74 150, 74 102, 108 82 C 132 54, 184 44, 232 50 C 282 52, 332 78, 344 124 C 350 152, 336 176, 310 182 C 284 186, 260 178, 240 186 C 218 198, 174 198, 142 184 C 124 176, 114 168, 102 162 Z"
            fill="#1a2433"
            stroke="#64748b"
            strokeWidth="2.2"
          />
          <path
            d="M 118 134 C 148 122, 188 126, 224 114 M 146 92 C 176 74, 212 96, 244 82 M 234 146 C 266 138, 294 150, 322 132 M 162 158 C 194 148, 226 164, 256 154"
            fill="none"
            stroke="#38bdf8"
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M 254 186 C 276 178, 316 184, 322 204 C 324 222, 292 232, 266 222 C 254 216, 248 198, 254 186 Z"
            fill="#1f2937"
            stroke="#22d3ee"
            strokeOpacity="0.7"
            strokeWidth="1.8"
          />
          <path
            d="M 212 186 C 228 184, 246 196, 244 214 C 242 232, 238 250, 234 268 L 208 264 C 212 246, 210 228, 206 212 C 204 200, 206 190, 212 186 Z"
            fill="#162130"
            stroke="#06b6d4"
            strokeOpacity="0.7"
            strokeWidth="1.8"
          />

          {BRAIN_REGIONS.map((region) => {
            const pt = REGION_SVG_POS[region.id];
            const isActive = activeRegionId === region.id;
            return (
              <g
                key={region.id}
                transform={`translate(${pt.x}, ${pt.y})`}
                className="cursor-pointer"
                onClick={() => onSelectRegion(region.id)}
              >
                <circle
                  r={isActive ? 14 : 10}
                  fill={region.accentHex}
                  fillOpacity={isActive ? 0.34 : 0.18}
                  stroke={region.accentHex}
                  strokeWidth={isActive ? 2.2 : 1.4}
                />
                <circle r={4} fill={region.accentHex} />
                <text
                  y={-15}
                  textAnchor="middle"
                  className="fill-slate-200 text-[9px] font-semibold"
                >
                  {region.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>

        {(selectedObject || selectedRegion) && (
          <div className="pointer-events-none absolute inset-y-2 right-2 flex items-center">
            <BrainInfoPanel
              selectedObject={selectedObject}
              selectedRegion={selectedRegion}
              zoomLevel={zoomLevel}
              discoveredIds={discoveredIds}
              onSelectObject={onSelectObject}
              onSelectRegion={onSelectRegion}
              onJumpZoomLevel={onJumpZoomLevel}
              onOpenDomain={onOpenDomain}
              onClose={onClosePanel}
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-slate-800/80 pt-2.5">
        {BRAIN_REGIONS.map((region) => (
          <button
            key={region.id}
            type="button"
            onClick={() => onSelectRegion(region.id)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              activeRegionId === region.id
                ? 'border-cyan-400/70 bg-slate-800 text-white'
                : 'border-slate-800 bg-[#101620] text-slate-300 hover:border-slate-600'
            }`}
          >
            {region.shortLabel}
          </button>
        ))}
      </div>
    </div>
  );
};
