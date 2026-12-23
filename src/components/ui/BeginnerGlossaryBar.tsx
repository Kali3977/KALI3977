import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, ChevronDown, Compass, Search } from 'lucide-react';
import type { NavSection } from '../../types/kali';
import type { LearningPathTierId } from '../../lib/domain/learning-paths';
import { BEGINNER_PROGRESSION_STEPS, CYBER_GLOSSARY } from '../../lib/domain/cyber-glossary';

export interface BeginnerGlossaryBarProps {
  onNavigate: (section: NavSection) => void;
  onOpenLearningPath?: (tier: LearningPathTierId) => void;
  defaultOpen?: boolean;
}

/**
 * Optional, collapsible beginner starting point & glossary.
 * Explains Kali3977, CTFs, the 6-step progression, and key security terminology
 * without forcing experienced users through a mandatory popup or wall of text.
 */
export const BeginnerGlossaryBar: React.FC<BeginnerGlossaryBarProps> = ({
  onNavigate,
  onOpenLearningPath,
  defaultOpen = false,
}) => {
  const [expanded, setExpanded] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState<'roadmap' | 'glossary'>('roadmap');
  const [query, setQuery] = useState('');

  const filteredGlossary = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CYBER_GLOSSARY;
    return CYBER_GLOSSARY.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.shortDef.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <section
      data-testid="beginner-start-strip"
      aria-label="New to cybersecurity guide and glossary"
      className="border border-kali-border bg-kali-surface transition-colors"
    >
      <button
        type="button"
        data-testid="beginner-strip-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 text-left hover:bg-kali-elevated/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kali-accent cursor-pointer"
      >
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border border-kali-border bg-kali-inset text-kali-accent">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-kali-accent mb-0.5">
              Start Here · Optional Guide
            </div>
            <h2 className="font-display text-sm sm:text-base font-semibold tracking-[-0.015em] text-kali-text">
              New to cybersecurity? Open the 6-step guide &amp; glossary
            </h2>
            <p className="text-xs text-kali-muted mt-0.5 leading-relaxed">
              Plain-English walkthrough of Kali3977, what CTFs are, and key terms — skip anytime if you already know your way around.
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-kali-muted transition-transform duration-200 ${
            expanded ? 'rotate-180 text-kali-accent' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div className="kali-expand-enter border-t border-kali-border px-5 py-5 sm:px-6 space-y-5">
          {/* Plain-English intro pair */}
          <div className="grid gap-5 md:grid-cols-2 pb-5 border-b border-kali-border">
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] font-medium text-kali-accent">
                What is Kali3977?
              </p>
              <p className="text-sm text-kali-muted leading-relaxed">
                A structured workspace where you learn how computers and networks are secured, practice real commands safely inside a browser terminal, and test your skills on practical challenges.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] font-medium text-kali-accent">
                What is a CTF (Capture The Flag)?
              </p>
              <p className="text-sm text-kali-muted leading-relaxed">
                Think of a CTF like an engineering escape room: you inspect files, logs, or websites to uncover a hidden verification code called a <strong className="font-semibold text-kali-text">flag</strong>, earning XP as you build real troubleshooting habits.
              </p>
            </div>
          </div>

          {/* Sub-tabs: 6-step path vs Glossary */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Beginner guide sections"
              className="inline-flex border-b border-kali-border gap-4"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'roadmap'}
                onClick={() => setActiveTab('roadmap')}
                className={`-mb-px border-b-2 pb-2 font-mono text-[11px] uppercase tracking-[0.08em] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'roadmap'
                    ? 'border-kali-accent text-kali-text font-semibold'
                    : 'border-transparent text-kali-muted hover:text-kali-text'
                }`}
              >
                Recommended Roadmap
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'glossary'}
                onClick={() => setActiveTab('glossary')}
                className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2 font-mono text-[11px] uppercase tracking-[0.08em] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'glossary'
                    ? 'border-kali-accent text-kali-text font-semibold'
                    : 'border-transparent text-kali-muted hover:text-kali-text'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Glossary ({CYBER_GLOSSARY.length})
              </button>
            </div>

            {activeTab === 'glossary' && (
              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-kali-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter terms..."
                  aria-label="Filter glossary terms"
                  className="w-full rounded-[2px] border border-kali-border bg-kali-inset pl-8 pr-3 py-2 text-xs text-kali-text placeholder:text-kali-muted focus:border-kali-accent focus:outline-none"
                />
              </div>
            )}
          </div>

          {activeTab === 'roadmap' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border border-kali-border gap-px bg-kali-border">
              {BEGINNER_PROGRESSION_STEPS.map((step) => (
                <button
                  key={step.number}
                  type="button"
                  onClick={() => {
                    if (step.learningTier && onOpenLearningPath) {
                      onOpenLearningPath(step.learningTier);
                    } else {
                      onNavigate(step.targetSection);
                    }
                  }}
                  className="group flex flex-col justify-between bg-kali-bg p-5 text-left hover:bg-kali-elevated/60 transition-colors space-y-4 cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <span className="font-mono text-[11px] font-medium text-kali-accent tabular-nums">
                      0{step.number}.
                    </span>
                    <h3 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-kali-text group-hover:text-kali-accent transition-colors">
                      {step.title}
                    </h3>
                    <p className="text-xs text-kali-muted leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.06em] font-medium text-kali-text group-hover:text-kali-accent">
                    {step.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border border-kali-border gap-px bg-kali-border">
              {filteredGlossary.length === 0 ? (
                <p className="bg-kali-bg text-xs text-kali-muted col-span-full p-5">
                  No terms match “{query}”. Try searching for CTF, Linux, or Hash.
                </p>
              ) : (
                filteredGlossary.map((entry) => (
                  <div
                    key={entry.id}
                    className="bg-kali-bg p-5 space-y-1.5"
                  >
                    <h3 className="font-display text-sm font-semibold text-kali-text">
                      {entry.term}
                    </h3>
                    <p className="font-mono text-[11px] font-medium text-kali-accent">
                      {entry.shortDef}
                    </p>
                    <p className="text-xs text-kali-muted leading-relaxed">
                      {entry.detail}
                    </p>
                    {entry.example && (
                      <code className="mt-2 block rounded-[2px] border border-kali-border bg-kali-inset px-2.5 py-1.5 font-mono text-[11px] text-kali-text">
                        {entry.example}
                      </code>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
