import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Cpu,
  Layers,
  Sliders,
  Workflow,
  Briefcase,
  Terminal,
  GraduationCap,
  ShieldAlert,
  ExternalLink,
  Play,
  RotateCcw,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import {
  getAdjacentHardwareDevices,
  getHardwareDeviceBySlug,
} from '../../lib/domain/hardware-catalog';
import {
  readHardwareDisclaimerAck,
  readSavedHardwareIds,
  recordRecentHardwareId,
  writeHardwareDisclaimerAck,
  writeSavedHardwareIds,
  type HardwareDifficulty,
  type HardwareModelId,
} from '../../lib/domain/hardware-devices';
import { Hardware3DViewer } from './Hardware3DViewer';
import { EducationalDisclaimerBanner } from './EducationalDisclaimerBanner';

interface HardwareDeviceDetailViewProps {
  slug: HardwareModelId;
  onBackToLibrary: () => void;
  onSelectDevice: (slug: HardwareModelId) => void;
}

function getDifficultyClasses(difficulty: HardwareDifficulty): string {
  switch (difficulty) {
    case 'Beginner':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
    case 'Intermediate':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-400';
    case 'Advanced':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-400';
  }
}

const SECTION_LINKS = [
  { id: 'overview', label: 'A. Overview' },
  { id: 'functions', label: 'B. Functions' },
  { id: 'specifications', label: 'C. Specs' },
  { id: 'how-it-works', label: 'D. How It Works' },
  { id: 'real-world', label: 'E. Uses' },
  { id: 'software', label: 'F. Software' },
  { id: 'practical-learning', label: 'G. Practice & Sim' },
  { id: 'limitations', label: 'H. Limits & Safety' },
  { id: 'resources', label: 'I. Resources' },
];

export function HardwareDeviceDetailView({
  slug,
  onBackToLibrary,
  onSelectDevice,
}: HardwareDeviceDetailViewProps) {
  const device = getHardwareDeviceBySlug(slug);
  const { prev, next } = getAdjacentHardwareDevices(slug);

  const [saved, setSaved] = useState<boolean>(() => readSavedHardwareIds().includes(slug));
  const [activePracticeLevel, setActivePracticeLevel] = useState<
    'beginner' | 'intermediate' | 'advanced'
  >('beginner');
  const [disclaimerAck, setDisclaimerAck] = useState<boolean>(() => readHardwareDisclaimerAck());
  const [simulationRun, setSimulationRun] = useState<boolean>(false);

  useEffect(() => {
    if (!device) return;
    recordRecentHardwareId(device.slug);
    setSaved(readSavedHardwareIds().includes(device.slug));
    setActivePracticeLevel('beginner');
    setSimulationRun(false);
  }, [device]);

  if (!device) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-kali-border bg-kali-surface p-8 text-center">
        <h1 className="text-xl font-bold text-kali-text">Hardware Device Not Found</h1>
        <p className="mt-2 text-sm text-kali-muted">
          The requested cybersecurity hardware profile could not be found in the catalog.
        </p>
        <button
          type="button"
          onClick={onBackToLibrary}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-kali-accent px-4 py-2 text-xs font-semibold text-kali-accent-ink hover:bg-kali-accent-hover"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Hardware Library
        </button>
      </div>
    );
  }

  const handleToggleSave = () => {
    const current = readSavedHardwareIds();
    const nextSaved = current.includes(device.slug)
      ? current.filter((id) => id !== device.slug)
      : [...current, device.slug];
    writeSavedHardwareIds(nextSaved);
    setSaved(nextSaved.includes(device.slug));
  };

  const handleAcknowledge = () => {
    writeHardwareDisclaimerAck(true);
    setDisclaimerAck(true);
  };

  const practiceData = device.practicalLearning[activePracticeLevel];
  const sim = device.practicalLearning.simulation;

  const specRows: { label: string; value: string | string[] }[] = [
    { label: 'Processor / Chipset', value: device.specs.processorOrChipset },
    { label: 'Memory (RAM)', value: device.specs.memory },
    { label: 'Storage', value: device.specs.storage },
    { label: 'Frequency / Signal Range', value: device.specs.frequencyRange },
    { label: 'Supported Protocols', value: device.specs.supportedProtocols },
    { label: 'Connectivity', value: device.specs.connectivity },
    { label: 'Ports & Interfaces', value: device.specs.portsAndInterfaces },
    { label: 'Power Requirements', value: device.specs.powerRequirements },
    { label: 'Operating System Compatibility', value: device.specs.osCompatibility },
    { label: 'Software Compatibility', value: device.specs.softwareCompatibility },
    { label: 'Host Hardware Requirements', value: device.specs.hardwareRequirements },
  ];

  return (
    <article
      data-testid={`hardware-detail-view-${device.slug}`}
      className="mx-auto w-full max-w-6xl min-w-0 space-y-8 overflow-x-clip pb-14"
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToLibrary}
          data-testid="hardware-back-to-library"
          className="inline-flex items-center gap-2 rounded-lg border border-kali-border bg-kali-surface px-3.5 py-2 text-xs font-semibold text-kali-text transition-colors hover:border-kali-border-strong hover:bg-kali-elevated"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to All 20 Devices
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSave}
            data-testid="hardware-detail-save-btn"
            aria-pressed={saved}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              saved
                ? 'border-kali-accent bg-kali-accent text-kali-accent-ink'
                : 'border-kali-border bg-kali-surface text-kali-text hover:border-kali-border-strong'
            }`}
          >
            {saved ? (
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {saved ? 'Saved to Study List' : 'Save Device'}
          </button>
        </div>
      </div>

      {/* Quick In-Page Section Nav */}
      <nav
        aria-label="Device guide sections"
        className="flex gap-1.5 overflow-x-auto rounded-xl border border-kali-border bg-kali-surface p-2 [scrollbar-width:thin]"
      >
        {SECTION_LINKS.map((sec) => (
          <a
            key={sec.id}
            href={`#sec-${sec.id}`}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById(`sec-${sec.id}`)?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="shrink-0 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-medium text-kali-muted transition-colors hover:bg-kali-elevated hover:text-kali-text"
          >
            {sec.label}
          </a>
        ))}
      </nav>

      {/* SECTION A: DEVICE OVERVIEW + INTERACTIVE 3D MODEL */}
      <section
        id="sec-overview"
        className="space-y-5 rounded-2xl border border-kali-border bg-kali-surface p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-kali-accent">
                <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                {device.category}
              </span>
              <span className="text-kali-border-strong">•</span>
              <span
                className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${getDifficultyClasses(device.difficulty)}`}
              >
                {device.difficulty}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-kali-text sm:text-3xl">
              {device.name}
            </h1>
            <p className="font-mono text-xs text-kali-muted sm:text-sm">
              Manufacturer: <span className="text-kali-text">{device.manufacturer}</span> · Verified
              Model: <span className="text-kali-text">{device.modelVersion}</span>
            </p>
          </div>
        </div>

        {/* Interactive 3D Hardware Model Viewer */}
        <Hardware3DViewer device={device} heightClass="h-[380px] sm:h-[460px]" />

        {/* Introduction & Primary Purpose */}
        <div className="grid gap-4 pt-1 md:grid-cols-12">
          <div className="rounded-xl border border-kali-border bg-kali-elevated/40 p-4 md:col-span-7">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-kali-accent">
              Hardware Overview
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-kali-text">{device.introduction}</p>
          </div>
          <div className="rounded-xl border border-kali-border bg-kali-elevated/40 p-4 md:col-span-5">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-kali-accent">
              Primary Purpose in Cybersecurity
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-kali-text">{device.primaryPurpose}</p>
          </div>
        </div>
      </section>

      {/* Mandatory Educational & Authorized Use Disclaimer */}
      <EducationalDisclaimerBanner variant="full" />

      {/* SECTION B: COMPLETE FUNCTIONS & CAPABILITIES */}
      <section id="sec-functions" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Layers className="h-5 w-5 text-kali-accent" aria-hidden="true" />
          <h2 className="text-xl font-bold text-kali-text">B. Complete Functions & Capabilities</h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {device.functions.map((fn) => (
            <div
              key={fn.name}
              className="flex flex-col rounded-2xl border border-kali-border bg-kali-surface p-5"
            >
              <h3 className="text-base font-bold text-kali-text">{fn.name}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-kali-text">{fn.whatItDoes}</p>

              <dl className="mt-4 space-y-2.5 border-t border-kali-border pt-3.5 text-xs leading-relaxed">
                <div>
                  <dt className="font-mono font-semibold uppercase tracking-wider text-kali-muted">
                    How It Works
                  </dt>
                  <dd className="mt-0.5 text-kali-text">{fn.howItWorks}</dd>
                </div>
                <div>
                  <dt className="font-mono font-semibold uppercase tracking-wider text-kali-muted">
                    Hardware Subsystem Involved
                  </dt>
                  <dd className="mt-0.5 text-kali-text">{fn.hardwareComponent}</dd>
                </div>
                <div>
                  <dt className="font-mono font-semibold uppercase tracking-wider text-kali-muted">
                    Protocols & Standards
                  </dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">
                    {fn.protocols.map((p) => (
                      <span
                        key={p}
                        className="rounded border border-kali-border bg-kali-elevated px-2 py-0.5 font-mono text-[11px] text-kali-text"
                      >
                        {p}
                      </span>
                    ))}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono font-semibold uppercase tracking-wider text-kali-accent">
                    What You Learn
                  </dt>
                  <dd className="mt-0.5 text-kali-text">{fn.whatYouLearn}</dd>
                </div>
                <div>
                  <dt className="font-mono font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Real-World Limitations
                  </dt>
                  <dd className="mt-0.5 text-kali-muted">{fn.limitations}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION C: TECHNICAL SPECIFICATIONS */}
      <section
        id="sec-specifications"
        className="space-y-4 rounded-2xl border border-kali-border bg-kali-surface p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <Sliders className="h-5 w-5 text-kali-accent" aria-hidden="true" />
          <div>
            <h2 className="text-xl font-bold text-kali-text">C. Technical Specifications</h2>
            <p className="font-mono text-xs text-kali-muted">
              Verified hardware profile for {device.name} ({device.modelVersion})
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-kali-border">
          <dl className="divide-y divide-kali-border">
            {specRows.map((row) => (
              <div
                key={row.label}
                className="grid gap-1.5 bg-kali-surface px-4 py-3 sm:grid-cols-12 sm:gap-4 odd:bg-kali-elevated/35"
              >
                <dt className="min-w-0 font-mono text-xs font-semibold text-kali-muted sm:col-span-4">
                  {row.label}
                </dt>
                <dd className="min-w-0 break-words text-sm text-kali-text sm:col-span-8">
                  {Array.isArray(row.value) ? (
                    <div className="flex flex-wrap gap-1.5">
                      {row.value.map((item) => (
                        <span
                          key={item}
                          className="rounded border border-kali-border bg-kali-surface px-2 py-0.5 font-mono text-xs text-kali-text"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  ) : (
                    row.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* SECTION D: HOW THE DEVICE WORKS (SIGNAL FLOW DIAGRAM + CONCEPTUAL STEPS) */}
      <section
        id="sec-how-it-works"
        className="space-y-5 rounded-2xl border border-kali-border bg-kali-surface p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <Workflow className="h-5 w-5 text-kali-accent" aria-hidden="true" />
          <h2 className="text-xl font-bold text-kali-text">D. How the Device Works</h2>
        </div>

        <p className="text-sm leading-relaxed text-kali-muted">{device.howItWorks.summary}</p>

        {/* Visual Signal-Flow Architecture Diagram */}
        <div className="space-y-2">
          <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-kali-accent">
            Hardware Signal & Data Pipeline
          </h3>
          <div className="grid gap-3 md:grid-cols-4">
            {device.howItWorks.signalFlow.map((node, index) => (
              <div
                key={node.stage}
                className="relative flex flex-col rounded-xl border border-kali-border bg-kali-elevated/50 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-kali-accent font-mono text-xs font-bold text-kali-accent-ink">
                    {index + 1}
                  </span>
                  {index < device.howItWorks.signalFlow.length - 1 && (
                    <ArrowRight
                      className="hidden h-4 w-4 text-kali-accent md:block"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="mt-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-kali-accent">
                  {node.stage}
                </p>
                <p className="mt-0.5 text-sm font-bold text-kali-text">{node.component}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-kali-muted">{node.detail}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Conceptual Steps */}
        <div className="rounded-xl border border-kali-border bg-kali-inset/60 p-4">
          <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-kali-text">
            Step-by-Step Architecture Walkthrough
          </h3>
          <ol className="mt-3 space-y-2.5">
            {device.howItWorks.conceptualSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-3 text-sm leading-relaxed text-kali-text">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-kali-accent/40 bg-kali-accent/10 font-mono text-[11px] font-bold text-kali-accent">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SECTION E: REAL-WORLD USES */}
      <section id="sec-real-world" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Briefcase className="h-5 w-5 text-kali-accent" aria-hidden="true" />
          <h2 className="text-xl font-bold text-kali-text">
            E. Real-World Authorized Cybersecurity Uses
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {device.realWorldUses.map((use) => (
            <div
              key={`${use.domain}-${use.application}`}
              className="rounded-2xl border border-kali-border bg-kali-surface p-5"
            >
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-kali-accent">
                {use.domain}
              </span>
              <h3 className="mt-1 text-base font-bold text-kali-text">{use.application}</h3>
              <p className="mt-2 text-sm leading-relaxed text-kali-muted">{use.exampleScenario}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION F: SOFTWARE & TOOLS */}
      <section
        id="sec-software"
        className="space-y-4 rounded-2xl border border-kali-border bg-kali-surface p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <Terminal className="h-5 w-5 text-kali-accent" aria-hidden="true" />
          <h2 className="text-xl font-bold text-kali-text">F. Software, Firmware & Tools</h2>
        </div>

        <p className="text-sm leading-relaxed text-kali-text">{device.softwareAndTools.overview}</p>
        <div className="rounded-xl border border-kali-border bg-kali-elevated/40 px-4 py-3 text-xs leading-relaxed text-kali-muted">
          <strong className="font-mono uppercase tracking-wider text-kali-text">
            Drivers & Host Setup:{' '}
          </strong>
          {device.softwareAndTools.driversAndDependencies}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {device.softwareAndTools.tools.map((tool) => (
            <div
              key={tool.name}
              className="rounded-xl border border-kali-border bg-kali-elevated/35 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-sm font-bold text-kali-text">{tool.name}</h3>
                <span className="rounded border border-kali-border bg-kali-surface px-2 py-0.5 font-mono text-[10px] text-kali-accent">
                  {tool.licenseOrType}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-kali-text">{tool.role}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-kali-muted">{tool.notes}</p>
              <p className="mt-2 font-mono text-[10px] text-kali-muted">
                Platforms: <span className="text-kali-text">{tool.platforms}</span>
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION G: PRACTICAL LEARNING + ACKNOWLEDGEMENT-GATED SAFE SIMULATION */}
      <section
        id="sec-practical-learning"
        className="space-y-5 rounded-2xl border border-kali-border bg-kali-surface p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <GraduationCap className="h-5 w-5 text-kali-accent" aria-hidden="true" />
          <h2 className="text-xl font-bold text-kali-text">
            G. Practical Learning & Safe Lab Simulation
          </h2>
        </div>

        {/* Beginner / Intermediate / Advanced Tabs */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Learning difficulty tiers">
          {(['beginner', 'intermediate', 'advanced'] as const).map((tier) => {
            const active = activePracticeLevel === tier;
            return (
              <button
                key={tier}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`practice-tier-${tier}`}
                onClick={() => setActivePracticeLevel(tier)}
                className={`rounded-lg border px-3.5 py-2 text-xs font-semibold capitalize transition-colors ${
                  active
                    ? 'border-kali-accent bg-kali-accent text-kali-accent-ink'
                    : 'border-kali-border bg-kali-elevated text-kali-muted hover:text-kali-text'
                }`}
              >
                {tier} Lab Exercise
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-kali-border bg-kali-elevated/40 p-4 sm:p-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-kali-accent">
            Lab Objective
          </p>
          <p className="mt-1 text-sm font-medium text-kali-text">{practiceData.objective}</p>

          <ol className="mt-3.5 space-y-2">
            {practiceData.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-kali-text">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-kali-surface font-mono text-[11px] font-bold text-kali-accent border border-kali-border">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <p className="mt-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-kali-text">
            <strong className="font-mono text-emerald-700 dark:text-emerald-400">
              Safe Lab Practice:{' '}
            </strong>
            {practiceData.safeLabTip}
          </p>
        </div>

        {/* Acknowledgement-Gated Safe Interactive Simulation */}
        <div className="space-y-4 rounded-2xl border border-kali-border-strong bg-kali-inset/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                Browser Educational Simulation — Non-Live Telemetry
              </span>
              <h3 className="mt-1.5 text-base font-bold text-kali-text">{sim.title}</h3>
              <p className="font-mono text-xs text-kali-muted">{sim.environmentLabel}</p>
            </div>
          </div>

          {!disclaimerAck ? (
            <div className="space-y-3" data-testid="simulation-disclaimer-gate">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Review and acknowledge the Educational & Authorized Use Notice below to run this
                  safe browser simulation.
                </span>
              </div>
              <EducationalDisclaimerBanner
                variant="full"
                acknowledged={false}
                onAcknowledge={handleAcknowledge}
              />
            </div>
          ) : (
            <div className="space-y-3" data-testid="simulation-console">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Educational Use Acknowledged · Safe Offline Sandbox
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="run-simulation-btn"
                    onClick={() => setSimulationRun(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-kali-accent px-3.5 py-1.5 text-xs font-semibold text-kali-accent-ink hover:bg-kali-accent-hover"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Run Safe Simulation
                  </button>
                  {simulationRun && (
                    <button
                      type="button"
                      onClick={() => setSimulationRun(false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-kali-border bg-kali-surface px-2.5 py-1.5 text-xs text-kali-muted hover:text-kali-text"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-kali-terminal-border bg-kali-terminal p-4 font-mono text-xs text-slate-200">
                <p className="text-emerald-400">$ {sim.promptCommand}</p>
                {simulationRun ? (
                  <div className="mt-2.5 space-y-1 text-slate-300" data-testid="simulation-output">
                    {sim.simulatedOutput.map((line, i) => (
                      <p key={i} className="whitespace-pre-wrap">
                        {line}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-slate-400">
                    # Click &quot;Run Safe Simulation&quot; to inspect realistic educational output
                    from this device in an isolated non-live sandbox.
                  </p>
                )}
              </div>

              {simulationRun && (
                <p className="text-xs leading-relaxed text-kali-muted">
                  <strong className="text-kali-text">Key Educational Takeaway: </strong>
                  {sim.takeaway}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* SECTION H: LIMITATIONS & SAFETY */}
      <section
        id="sec-limitations"
        className="space-y-4 rounded-2xl border border-kali-border bg-kali-surface p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-amber-500" aria-hidden="true" />
          <h2 className="text-xl font-bold text-kali-text">H. Limitations, Safety & Legal Scope</h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-kali-border bg-kali-elevated/40 p-4">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-kali-text">
              What This Device Cannot Do
            </h3>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-sm text-kali-muted">
              {device.limitationsAndSafety.cannotDo.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-kali-border bg-kali-elevated/40 p-4">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-kali-text">
              Physical & Hardware Limits
            </h3>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-sm text-kali-muted">
              {device.limitationsAndSafety.hardwareLimits.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-kali-border bg-kali-elevated/40 p-4">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-kali-text">
              Unsupported Protocols & Compatibility Notes
            </h3>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-sm text-kali-muted">
              {device.limitationsAndSafety.unsupportedProtocols.map((item, i) => (
                <li key={`u-${i}`}>{item}</li>
              ))}
              {device.limitationsAndSafety.compatibilityNotes.map((item, i) => (
                <li key={`c-${i}`}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.05] p-4 space-y-2.5">
            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Misuse Risks & Defensive Awareness
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-kali-muted">
                {device.limitationsAndSafety.potentialMisuse}
              </p>
            </div>
            <div>
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Legal & Ethical Responsibilities
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-kali-muted">
                {device.limitationsAndSafety.legalAndEthical}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION I: OFFICIAL RESOURCES */}
      <section
        id="sec-resources"
        className="space-y-4 rounded-2xl border border-kali-border bg-kali-surface p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <ExternalLink className="h-5 w-5 text-kali-accent" aria-hidden="true" />
          <h2 className="text-xl font-bold text-kali-text">I. Official Resources & Documentation</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {device.officialResources.map((res) => (
            <a
              key={res.url}
              href={res.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start justify-between gap-3 rounded-xl border border-kali-border bg-kali-elevated/40 p-4 transition-colors hover:border-kali-accent/60 hover:bg-kali-elevated"
            >
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-kali-accent">
                  {res.kind}
                </span>
                <p className="mt-1 text-sm font-semibold text-kali-text group-hover:text-kali-accent">
                  {res.label}
                </p>
                <p className="mt-1 truncate font-mono text-[11px] text-kali-muted">{res.url}</p>
              </div>
              <ExternalLink
                className="mt-1 h-4 w-4 shrink-0 text-kali-muted transition-colors group-hover:text-kali-accent"
                aria-hidden="true"
              />
            </a>
          ))}
        </div>
      </section>

      {/* Previous / Next Device Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-kali-border bg-kali-surface p-4">
        <button
          type="button"
          onClick={() => onSelectDevice(prev.slug)}
          className="inline-flex items-center gap-2 rounded-lg border border-kali-border bg-kali-elevated px-3.5 py-2 text-xs font-semibold text-kali-text transition-colors hover:border-kali-accent/50 hover:text-kali-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Prev: {prev.name}</span>
        </button>

        <button
          type="button"
          onClick={onBackToLibrary}
          className="text-xs font-semibold text-kali-muted hover:text-kali-accent"
        >
          All 20 Hardware Devices
        </button>

        <button
          type="button"
          onClick={() => onSelectDevice(next.slug)}
          className="inline-flex items-center gap-2 rounded-lg border border-kali-border bg-kali-elevated px-3.5 py-2 text-xs font-semibold text-kali-text transition-colors hover:border-kali-accent/50 hover:text-kali-accent"
        >
          <span>Next: {next.name}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}
