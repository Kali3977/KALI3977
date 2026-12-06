import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Cpu,
  ExternalLink,
  Layers,
  Microscope,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import {
  getDiscoveriesForRegion,
  getRegionById,
  getRelatedDiscoveries,
  type BrainDiscoveryObject,
  type BrainRegionDefinition,
  type ZoomLevel,
} from '../../lib/brain3d/discoveryCatalog400';

interface BrainInfoPanelProps {
  selectedObject: BrainDiscoveryObject | null;
  selectedRegion: BrainRegionDefinition | null;
  zoomLevel: ZoomLevel;
  discoveredIds: ReadonlySet<string>;
  isFullscreen?: boolean;
  onSelectObject: (objectId: string, targetZoom?: ZoomLevel) => void;
  onSelectRegion: (regionId: BrainRegionDefinition['id']) => void;
  onJumpZoomLevel: (level: ZoomLevel) => void;
  onOpenDomain: (kaliDomainCategory: string) => void;
  onClose: () => void;
}

export const BrainInfoPanel: React.FC<BrainInfoPanelProps> = ({
  selectedObject,
  selectedRegion,
  zoomLevel,
  discoveredIds,
  isFullscreen = false,
  onSelectObject,
  onSelectRegion,
  onJumpZoomLevel,
  onOpenDomain,
  onClose,
}) => {
  const [expandedObjectId, setExpandedObjectId] = useState<string | null>(null);
  const [regionQuery, setRegionQuery] = useState('');
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
    setRegionQuery('');
  }, [selectedObject?.id, selectedRegion?.id]);

  const filteredRegionObjects = useMemo(() => {
    if (!selectedRegion || selectedObject) return [];
    const all = getDiscoveriesForRegion(selectedRegion.id);
    const q = regionQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.purpose.toLowerCase().includes(q),
    );
  }, [selectedRegion, selectedObject, regionQuery]);

  if (!selectedObject && !selectedRegion) {
    return null;
  }

  const widthClass = isFullscreen
    ? 'w-[min(400px,calc(100vw-2rem))] max-h-[calc(100vh-9.5rem)]'
    : 'w-[min(325px,calc(100%-1.5rem))] max-h-[370px]';

  // Case 1: Specific Cybersecurity Discovery Object Selected (Levels 3, 4, 5)
  if (selectedObject) {
    const parentRegion = getRegionById(selectedObject.regionId);
    const related = getRelatedDiscoveries(selectedObject.id);
    const isExpanded = expandedObjectId === selectedObject.id;

    return (
      <aside
        aria-label={`Details for ${selectedObject.name}`}
        data-testid="brain-info-panel"
        className={`pointer-events-auto flex ${widthClass} flex-col overflow-hidden rounded-xl border border-slate-700/85 bg-[#0a1019]/96 text-slate-100 shadow-2xl`}
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-2.5 border-b border-slate-800/90 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-slate-400">
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: selectedObject.accentHex }}
                aria-hidden="true"
              />
              <span className="truncate">{selectedObject.categoryName}</span>
              {parentRegion && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onSelectRegion(parentRegion.id)}
                    className="truncate text-slate-300 underline-offset-2 hover:text-cyan-300 hover:underline"
                  >
                    {parentRegion.name}
                  </button>
                </>
              )}
            </div>
            <h3 className="mt-0.5 text-base font-semibold leading-snug text-white">
              {selectedObject.name}
            </h3>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-400/90">
              3D Assembly · {selectedObject.modelType.replace(/-/g, ' ')} · #{selectedObject.index + 1}/400
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close object details"
            className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          ref={bodyScrollRef}
          className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3.5 py-2.5 text-xs leading-relaxed"
        >
          {/* Multi-Level Deep Zoom Quick Actions (L3 -> L4 Internal -> L5 Microscopic) */}
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Object inspection depth">
            <button
              type="button"
              onClick={() => onJumpZoomLevel(3)}
              className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                zoomLevel === 3
                  ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700/80 bg-[#101824] text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              <Cpu className="h-3 w-3 shrink-0" />
              L3 Object
            </button>
            <button
              type="button"
              onClick={() => onJumpZoomLevel(4)}
              className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                zoomLevel === 4
                  ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700/80 bg-[#101824] text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              <Layers className="h-3 w-3 shrink-0" />
              L4 Internal
            </button>
            <button
              type="button"
              onClick={() => onJumpZoomLevel(5)}
              className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                zoomLevel === 5
                  ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700/80 bg-[#101824] text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              <Microscope className="h-3 w-3 shrink-0" />
              L5 Micro
            </button>
          </div>

          {/* Active Deep Level Contextual Summary */}
          {zoomLevel === 4 && (
            <div
              data-testid="brain-level4-architecture"
              className="rounded-lg border border-cyan-500/40 bg-[#0d1927] p-2.5"
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                Level 4 · {selectedObject.level4Title}
              </p>
              <ul className="mt-1.5 grid grid-cols-2 gap-1 text-[11px] text-slate-200">
                {selectedObject.level4Components.map((comp) => (
                  <li key={comp} className="truncate border-l-2 border-cyan-400/60 pl-1.5">
                    {comp}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {zoomLevel === 5 && (
            <div
              data-testid="brain-level5-microscopic"
              className="rounded-lg border border-violet-500/45 bg-[#121226] p-2.5"
            >
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                Level 5 · {selectedObject.level5Title}
              </p>
              <p className="mt-1 text-[11px] text-slate-200">{selectedObject.level5MicroDetail}</p>
            </div>
          )}

          {/* Purpose & Technical Explanation */}
          <div className="space-y-1.5">
            <p className="text-slate-100">{selectedObject.purpose}</p>
            <p className="text-[11px] text-slate-300">{selectedObject.technicalExplanation}</p>
          </div>

          {/* Strictly Illustrative Read-Only Terminal Preview (zero command execution) */}
          {selectedObject.terminalExample && (
            <div
              data-testid="brain-terminal-preview"
              className="overflow-hidden rounded-lg border border-emerald-500/40 bg-[#050a0f]"
            >
              <div className="flex items-center justify-between border-b border-slate-800 bg-[#0b131d] px-2.5 py-1">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold text-emerald-400">
                  <Terminal className="h-3 w-3" />
                  Illustrative Terminal UI
                </span>
                <span className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
                  Read-Only
                </span>
              </div>
              <div className="space-y-1 p-2.5 font-mono text-[10.5px] leading-relaxed">
                <div className="text-emerald-300">
                  <span className="text-cyan-400">{selectedObject.terminalExample.prompt}</span>{' '}
                  {selectedObject.terminalExample.command}
                </div>
                {selectedObject.terminalExample.outputLines.map((line, i) => (
                  <div key={i} className="text-slate-300">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Read More Disclosure */}
          <div>
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => setExpandedObjectId(isExpanded ? null : selectedObject.id)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-700/80 bg-[#121c2b] px-3 py-2 text-left text-xs font-semibold text-cyan-300 transition-colors hover:border-cyan-500/60 hover:bg-[#172335]"
            >
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5" />
                {isExpanded ? 'Hide Technical Guide' : 'Read More'}
              </span>
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {isExpanded && (
              <div
                data-testid="brain-read-more-content"
                className="mt-2.5 space-y-2.5 border-t border-slate-800 pt-2.5"
              >
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    How It Works
                  </p>
                  <p className="mt-1 text-slate-300">{selectedObject.howItWorks}</p>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Real-World Applications
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-300">
                    {selectedObject.realWorldApplications.map((app) => (
                      <li key={app}>{app}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Official Documentation & Resources
                  </p>
                  <div className="mt-1.5 space-y-1.5">
                    {selectedObject.learningResources.map((res) => (
                      <a
                        key={res.url}
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0e1622] px-2.5 py-1.5 text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-300"
                      >
                        <span className="truncate">
                          {res.title} <span className="text-slate-500">· {res.source}</span>
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Related Neural Connections */}
          {related.length > 0 && (
            <div className="border-t border-slate-800/90 pt-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Related Concepts
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {related.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectObject(rel.id, 3)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-[#111926] px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-cyan-300"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: rel.accentHex }}
                      aria-hidden="true"
                    />
                    {rel.shortLabel}
                    <ChevronRight className="h-3 w-3 text-slate-500" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-800/90 bg-[#070c13] px-3.5 py-2">
          <a
            href={selectedObject.officialDocUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-300 transition-colors hover:text-cyan-300"
          >
            {selectedObject.officialDocLabel}
            <ExternalLink className="h-3 w-3" />
          </a>
          <button
            type="button"
            onClick={() => onOpenDomain(selectedObject.kaliDomainCategory)}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600/20 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-600 hover:text-white"
          >
            Practice in Kali3977
            <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      </aside>
    );
  }

  // Case 2: Cortical Region Selected (Level 1 / Level 2)
  const region = selectedRegion!;
  const allRegionObjects = getDiscoveriesForRegion(region.id);

  return (
    <aside
      aria-label={`Details for ${region.name}`}
      data-testid="brain-info-panel"
      className={`pointer-events-auto flex ${widthClass} flex-col overflow-hidden rounded-xl border border-slate-700/85 bg-[#0a1019]/96 text-slate-100 shadow-2xl`}
    >
      <div className="flex shrink-0 items-start justify-between gap-2.5 border-b border-slate-800/90 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: region.accentHex }}
              aria-hidden="true"
            />
            <span>{region.categoryName}</span>
          </div>
          <h3 className="mt-0.5 text-base font-semibold text-white">{region.name}</h3>
          <p className="text-[11px] text-slate-400">{region.anatomicalLabel}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close region details"
          className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={bodyScrollRef}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3.5 py-2.5 text-xs leading-relaxed"
      >
        <p className="text-slate-200">{region.summary}</p>
        <p className="text-[11px] text-slate-400">
          <span className="font-semibold text-slate-300">Neural Role: </span>
          {region.neuralRole}
        </p>

        <div className="border-t border-slate-800 pt-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <Compass className="h-3 w-3 text-cyan-400" />
              Discoveries ({allRegionObjects.length})
            </p>
          </div>

          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={regionQuery}
              onChange={(e) => setRegionQuery(e.target.value)}
              placeholder={`Filter ${region.shortLabel} discoveries...`}
              aria-label={`Filter discoveries in ${region.name}`}
              className="w-full rounded-md border border-slate-700/80 bg-[#070c13] py-1.5 pl-8 pr-2.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            {filteredRegionObjects.slice(0, 24).map((obj) => {
              const seen = discoveredIds.has(obj.id);
              return (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => onSelectObject(obj.id, 3)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#101824] px-2.5 py-1.5 text-left transition-colors hover:border-cyan-400/60 hover:bg-[#162233]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-100">
                      {obj.name}
                      {seen && <span className="ml-1.5 text-[10px] text-emerald-400">✓</span>}
                    </p>
                    <p className="truncate text-[10.5px] text-slate-400">{obj.purpose}</p>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              );
            })}
            {filteredRegionObjects.length > 24 && (
              <p className="pt-1 text-center text-[10px] text-slate-500">
                Showing 24 of {filteredRegionObjects.length} matches — refine filter to view more
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end border-t border-slate-800/90 bg-[#070c13] px-3.5 py-2">
        <button
          type="button"
          onClick={() => onOpenDomain(region.kaliDomainCategory)}
          className="inline-flex items-center gap-1 rounded-md bg-emerald-600/20 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-600 hover:text-white"
        >
          Open {region.shortLabel} Labs
          <ArrowUpRight className="h-3 w-3" />
        </button>
      </div>
    </aside>
  );
};
