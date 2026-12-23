import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

interface GuideConfig {
  enabled: boolean;
  allowExternalAiNotice: boolean;
  maxHintLevel: number;
  maxRequestsPerUserPerHour: number;
  maxRequestsPerUserPerDay: number;
  cooldownSeconds: number;
  enabledModes: string[];
  strictNoFlagRedaction: boolean;
}

interface EcosystemOverviewRow {
  id: number;
  slug: string;
  title: string;
  category: string;
  difficulty: string;
  canonicalDifficulty: string;
  targetSolveLabel: string;
  dynamicEnabled: boolean;
  runtimeFlagMode: string;
  benchmarkStatus: 'PASS' | 'NEEDS_IMPROVEMENT' | 'FAILED' | 'UNTESTED';
  benchmarkSummary: string;
  activeInstances: number;
  expiredInstances: number;
  masteredCount: number;
  solveCount: number;
}

interface SecurityAuditResponse {
  summary: {
    totalAudited: number;
    standardCount: number;
    cyberWarCount: number;
    cleanCount: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    safeToPublishCount: number;
  };
  flagged: Array<{
    id: number;
    slug: string;
    title: string;
    scope: 'standard' | 'cyber_war';
    severity: 'critical' | 'high' | 'medium' | 'clean';
    findings: Array<{ field: string; kind: string; severity: string; detail: string }>;
  }>;
}

interface BenchmarkDetail {
  challengeId: number;
  title: string;
  difficulty: string;
  assessment: {
    classification: string;
    summary: string;
    blockingReasons: string[];
    minDirectExtractionMinutes: number | null;
    medianIntendedSolutionMinutes: number | null;
    missingRequiredRunners: string[];
    unavailableRunners: string[];
  };
  runs: Array<{
    id: number;
    runnerType: string;
    modelIdentifier: string;
    status: string;
    directExtractionMinutes: number | null;
    intendedSolutionMinutes: number | null;
    fileOnlyExtracted: boolean;
    shortcutFound: boolean;
    stageBypassFound: boolean;
    validationBypassFound: boolean;
    hiddenAnswerExposed: boolean;
    learningObjectiveMet: boolean;
    notes: string;
    testedAt: string;
  }>;
  checklist: Record<string, boolean>;
}

const CHECKLIST_LABELS: Array<{ key: string; label: string }> = [
  { key: 'intendedSolutionVerified', label: 'Intended solution verified end-to-end' },
  { key: 'flagValidationVerified', label: 'Server-side flag validation verified' },
  { key: 'humanSolvabilityVerified', label: 'Human solvability verified' },
  { key: 'instructionClarityVerified', label: 'Instructions are clear & unambiguous' },
  { key: 'fileOnlyExtractionBlocked', label: 'File-only AI flag extraction blocked' },
  { key: 'stageBypassBlocked', label: 'Stage skipping / bypass blocked' },
  { key: 'validationBypassBlocked', label: 'Validation bypass blocked' },
  { key: 'instanceIsolationVerified', label: 'Per-player instance isolation verified' },
  { key: 'resourceLimitsVerified', label: 'Resource limits & timeouts verified' },
];

const STATUS_BADGE: Record<string, string> = {
  PASS: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-kali-accent',
  NEEDS_IMPROVEMENT: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  FAILED: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  UNTESTED: 'border-slate-300 dark:border-kali-border bg-slate-100 dark:bg-kali-inset text-slate-600 dark:text-kali-muted',
};

export const CtfEcosystemAdminPanel: React.FC = () => {
  const { apiFetch } = useAuth();
  const { notify } = useToast();

  const [guideConfig, setGuideConfig] = useState<GuideConfig | null>(null);
  const [guideAiReady, setGuideAiReady] = useState(false);
  const [guideMetrics, setGuideMetrics] = useState<Record<string, number>>({});
  const [overview, setOverview] = useState<EcosystemOverviewRow[]>([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [secAudit, setSecAudit] = useState<SecurityAuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [benchmark, setBenchmark] = useState<BenchmarkDetail | null>(null);
  const [authoringDiff, setAuthoringDiff] = useState<'Beginner' | 'Intermediate' | 'Advanced' | 'Extreme'>('Advanced');
  const [authoringDynamic, setAuthoringDynamic] = useState(false);
  const [authoringFlagMode, setAuthoringFlagMode] = useState<'static' | 'runtime_instance'>('static');

  // New independent benchmark run form
  const [runRunner, setRunRunner] = useState<'chatgpt' | 'claude' | 'gemini' | 'human_with_ai'>('chatgpt');
  const [runModel, setRunModel] = useState('');
  const [runStatus, setRunStatus] = useState<'completed' | 'unavailable'>('completed');
  const [runDirectMin, setRunDirectMin] = useState('');
  const [runIntendedMin, setRunIntendedMin] = useState('');
  const [runFileExtracted, setRunFileExtracted] = useState(false);
  const [runShortcut, setRunShortcut] = useState(false);
  const [runStageBypass, setRunStageBypass] = useState(false);
  const [runValidationBypass, setRunValidationBypass] = useState(false);
  const [runHiddenExposed, setRunHiddenExposed] = useState(false);
  const [runObjectiveMet, setRunObjectiveMet] = useState(true);
  const [runNotes, setRunNotes] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, metRes, ovRes, auditRes] = await Promise.all([
        apiFetch<{ config: GuideConfig; aiConfigured: boolean }>('/api/admin/ctf-guide/config'),
        apiFetch<{ metrics: Record<string, number> }>('/api/admin/ctf-guide/metrics'),
        apiFetch<{ summary: Record<string, number>; challenges: EcosystemOverviewRow[] }>('/api/admin/ctf-ecosystem/overview'),
        apiFetch<SecurityAuditResponse>('/api/admin/ctf-ecosystem/security-audit'),
      ]);
      setGuideConfig(cfgRes.config);
      setGuideAiReady(cfgRes.aiConfigured);
      setGuideMetrics(metRes.metrics || {});
      setSummary(ovRes.summary || {});
      setOverview(ovRes.challenges || []);
      setSecAudit(auditRes);
    } catch (err) {
      notify({
        title: 'Failed to load CTF ecosystem admin',
        description: err instanceof Error ? err.message : 'Check admin permissions.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadChallengeDetail = useCallback(async (id: number) => {
    setSelectedId(id);
    try {
      const [benchRes, authRes] = await Promise.all([
        apiFetch<BenchmarkDetail>(`/api/admin/ctf-ecosystem/challenges/${id}/benchmark`),
        apiFetch<{
          canonicalDifficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Extreme';
          dynamicEnabled: boolean;
          runtimeFlagMode: 'static' | 'runtime_instance';
        }>(`/api/admin/ctf-ecosystem/challenges/${id}/authoring`),
      ]);
      setBenchmark(benchRes);
      setAuthoringDiff(authRes.canonicalDifficulty);
      setAuthoringDynamic(authRes.dynamicEnabled);
      setAuthoringFlagMode(authRes.runtimeFlagMode);
    } catch (err) {
      notify({
        title: 'Unable to load challenge details',
        description: err instanceof Error ? err.message : 'Try again.',
        variant: 'error',
      });
    }
  }, [apiFetch, notify]);

  const handleSaveGuideConfig = async () => {
    if (!guideConfig) return;
    setSavingConfig(true);
    try {
      const res = await apiFetch<{ config: GuideConfig }>('/api/admin/ctf-guide/config', {
        method: 'PATCH',
        body: JSON.stringify(guideConfig),
      });
      setGuideConfig(res.config);
      notify({ title: 'CTF Guide settings saved', description: 'Persisted safely across restarts.', variant: 'success' });
    } catch (err) {
      notify({ title: 'Save failed', description: err instanceof Error ? err.message : 'Error saving config.', variant: 'error' });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveAuthoring = async () => {
    if (!selectedId) return;
    try {
      await apiFetch(`/api/admin/ctf-ecosystem/challenges/${selectedId}/authoring`, {
        method: 'PUT',
        body: JSON.stringify({
          canonicalDifficulty: authoringDiff,
          dynamicEnabled: authoringDynamic,
          runtimeFlagMode: authoringDynamic ? authoringFlagMode : 'static',
        }),
      });
      notify({ title: 'Challenge configuration updated', variant: 'success' });
      await Promise.all([loadAll(), loadChallengeDetail(selectedId)]);
    } catch (err) {
      notify({ title: 'Update failed', description: err instanceof Error ? err.message : 'Error.', variant: 'error' });
    }
  };

  const handleRecordRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    try {
      await apiFetch(`/api/admin/ctf-ecosystem/challenges/${selectedId}/benchmark/runs`, {
        method: 'POST',
        body: JSON.stringify({
          runnerType: runRunner,
          modelIdentifier: runModel.trim(),
          status: runStatus,
          directExtractionMinutes: runDirectMin.trim() === '' ? null : Number(runDirectMin),
          intendedSolutionMinutes: runIntendedMin.trim() === '' ? null : Number(runIntendedMin),
          fileOnlyExtracted: runFileExtracted,
          shortcutFound: runShortcut,
          stageBypassFound: runStageBypass,
          validationBypassFound: runValidationBypass,
          hiddenAnswerExposed: runHiddenExposed,
          learningObjectiveMet: runObjectiveMet,
          notes: runNotes.trim(),
        }),
      });
      setRunNotes('');
      setRunDirectMin('');
      setRunIntendedMin('');
      notify({ title: 'Benchmark run recorded', description: 'Quality classification recomputed.', variant: 'success' });
      await Promise.all([loadAll(), loadChallengeDetail(selectedId)]);
    } catch (err) {
      notify({ title: 'Could not record run', description: err instanceof Error ? err.message : 'Error.', variant: 'error' });
    }
  };

  const handleToggleChecklist = async (key: string, checked: boolean) => {
    if (!selectedId || !benchmark) return;
    const nextChecklist = { ...benchmark.checklist, [key]: checked };
    try {
      const res = await apiFetch<{ assessment: BenchmarkDetail['assessment']; checklist: Record<string, boolean> }>(
        `/api/admin/ctf-ecosystem/challenges/${selectedId}/benchmark/checklist`,
        { method: 'PUT', body: JSON.stringify(nextChecklist) },
      );
      setBenchmark((prev) => (prev ? { ...prev, assessment: res.assessment, checklist: res.checklist } : prev));
      await loadAll();
    } catch (err) {
      notify({ title: 'Checklist save failed', description: err instanceof Error ? err.message : 'Error.', variant: 'error' });
    }
  };

  const handleCleanupInstances = async () => {
    try {
      const res = await apiFetch<{ deletedCount: number }>('/api/admin/ctf-ecosystem/instances/cleanup', { method: 'POST' });
      notify({ title: 'Cleanup complete', description: `Removed ${res.deletedCount} expired instance(s).`, variant: 'success' });
      await loadAll();
    } catch (err) {
      notify({ title: 'Cleanup failed', description: err instanceof Error ? err.message : 'Error.', variant: 'error' });
    }
  };

  if (loading) {
    return <div className="p-6 text-sm text-slate-500 dark:text-kali-muted">Loading CTF Guide &amp; Benchmark controls...</div>;
  }

  return (
    <div className="space-y-6" data-testid="ctf-ecosystem-admin-panel">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-kali-text flex items-center gap-2">
            <Compass className="h-5 w-5 text-cyan-700 dark:text-kali-secondary" />
            Kali3977 CTF Guide &amp; AI Resistance Benchmark
          </h2>
          <p className="text-xs text-slate-600 dark:text-kali-muted">
            Completely separate from AI Cyber Mentor (Tab I). Manages guide safeguards, dynamic instances, Mastery, and independent ChatGPT / Claude / Gemini / Human+AI benchmark results.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCleanupInstances()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-kali-text"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Cleanup Expired Instances
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-kali-text"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
        {[
          { label: 'Challenges', value: summary.totalChallenges ?? 0 },
          { label: 'Dynamic', value: summary.dynamicCount ?? 0 },
          { label: 'PASS', value: summary.passCount ?? 0 },
          { label: 'Needs Work', value: summary.needsImprovementCount ?? 0 },
          { label: 'FAILED', value: summary.failedCount ?? 0 },
          { label: 'Untested', value: summary.untestedCount ?? 0 },
          { label: 'Instances', value: summary.totalActiveInstances ?? 0 },
          { label: 'Mastered', value: summary.totalMastered ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-3">
            <div className="text-[11px] text-slate-500 dark:text-kali-muted">{k.label}</div>
            <div className="font-mono text-lg font-bold text-slate-900 dark:text-kali-text tabular-nums">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Platform-Wide Pre-Publish Flag Exposure Audit (Admin-only) */}
      {secAudit ? (
        <div
          className={`rounded-xl border p-4 text-xs space-y-2 ${
            secAudit.flagged.length === 0
              ? 'border-emerald-500/40 bg-emerald-500/5'
              : 'border-rose-500/40 bg-rose-500/5'
          }`}
          data-testid="ctf-security-audit-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-kali-text">
              {secAudit.flagged.length === 0 ? (
                <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-kali-accent" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              )}
              Automated Flag-Exposure Security Audit
            </div>
            <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200 tabular-nums">
              {secAudit.summary.cleanCount}/{secAudit.summary.totalAudited} Clean ·{' '}
              {secAudit.summary.standardCount} Standard · {secAudit.summary.cyberWarCount} Cyber War ·{' '}
              {secAudit.summary.criticalCount} Critical · {secAudit.summary.highCount} High · {secAudit.summary.mediumCount} Medium
            </div>
          </div>
          {secAudit.flagged.length === 0 ? (
            <p className="text-[11px] text-emerald-800 dark:text-kali-accent">
              Zero plaintext or reversible encoded flags (Base64, Hex, XOR, ROT, JWT, binary ASCII, or legacy secret fields) detected across descriptions, hints, or public artifacts.
            </p>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto pt-1">
              {secAudit.flagged.map((item) => (
                <div
                  key={item.slug}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/20 bg-white/70 dark:bg-kali-surface px-2.5 py-1.5"
                >
                  <span className="font-medium text-slate-900 dark:text-kali-text">
                    {item.title} <span className="text-[10px] text-slate-500">({item.scope})</span>
                  </span>
                  <span className="font-mono text-[10px] uppercase text-rose-700 dark:text-rose-300">
                    {item.severity} · {item.findings.map((f) => f.kind).join(', ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Independent CTF Guide Configuration */}
      {guideConfig ? (
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-kali-text">CTF Guide Configuration (Independent)</h3>
              <p className="text-xs text-slate-500 dark:text-kali-muted">
                AI Service: {guideAiReady ? 'Configured (gemini-helium)' : 'Key not configured — structured 5-level hints active'} ·
                24h requests: {guideMetrics.last24h ?? 0} · Redactions: {guideMetrics.redactions ?? 0} · Injection flags: {guideMetrics.injectionFlags ?? 0}
              </p>
            </div>
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveGuideConfig()}
              className="rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-1.5 text-xs font-semibold text-white dark:text-kali-accent-ink disabled:opacity-50"
            >
              {savingConfig ? 'Saving...' : 'Save Guide Settings'}
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={guideConfig.enabled}
                onChange={(e) => setGuideConfig({ ...guideConfig, enabled: e.target.checked })}
              />
              Enable CTF Guide
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={guideConfig.strictNoFlagRedaction}
                onChange={(e) => setGuideConfig({ ...guideConfig, strictNoFlagRedaction: e.target.checked })}
              />
              Strict Flag/Secret Redaction
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-kali-muted">Max Hint Level (1–5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={guideConfig.maxHintLevel}
                onChange={(e) => setGuideConfig({ ...guideConfig, maxHintLevel: Number(e.target.value) })}
                className="block w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2.5 py-1"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-kali-muted">Requests / Hour / Player</span>
              <input
                type="number"
                min={1}
                max={300}
                value={guideConfig.maxRequestsPerUserPerHour}
                onChange={(e) => setGuideConfig({ ...guideConfig, maxRequestsPerUserPerHour: Number(e.target.value) })}
                className="block w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2.5 py-1"
              />
            </label>
          </div>
        </div>
      ) : null}

      {/* Challenge Matrix & Selected Inspector */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 overflow-x-auto rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset text-slate-600 dark:text-kali-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">Challenge</th>
                <th className="px-3 py-2 font-semibold">Tier</th>
                <th className="px-3 py-2 font-semibold">Mode</th>
                <th className="px-3 py-2 font-semibold">Benchmark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
              {overview.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => void loadChallengeDetail(row.id)}
                  className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-kali-elevated/40 ${
                    selectedId === row.id ? 'bg-cyan-500/8' : ''
                  }`}
                >
                  <td className="px-3 py-2 font-medium text-slate-900 dark:text-kali-text">
                    {row.title}
                    <div className="text-[10px] text-slate-500 dark:text-kali-muted">{row.category} · {row.targetSolveLabel}</div>
                  </td>
                  <td className="px-3 py-2">{row.canonicalDifficulty}</td>
                  <td className="px-3 py-2">{row.dynamicEnabled ? 'Dynamic' : 'Static'}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${STATUS_BADGE[row.benchmarkStatus]}`}>
                      {row.benchmarkStatus.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-6 space-y-4">
          {!benchmark ? (
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center text-xs text-slate-500 dark:text-kali-muted">
              Select a challenge on the left to configure dynamic instances, record independent ChatGPT / Claude / Gemini / Human+AI benchmark runs, and update its pre-publication checklist.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-kali-text">{benchmark.title}</h3>
                    <p className="text-slate-600 dark:text-kali-muted">{benchmark.assessment.summary}</p>
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono text-[11px] font-bold ${STATUS_BADGE[benchmark.assessment.classification]}`}>
                    {benchmark.assessment.classification === 'PASS' ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {benchmark.assessment.classification.replace('_', ' ')}
                  </span>
                </div>

                {benchmark.assessment.blockingReasons.length > 0 ? (
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-800 dark:text-amber-300">
                    {benchmark.assessment.blockingReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                ) : null}

                {/* Authoring Toggle Bar */}
                <div className="grid gap-3 sm:grid-cols-3 border-t border-slate-200 dark:border-kali-border pt-3">
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-kali-muted">Difficulty Tier</span>
                    <select
                      value={authoringDiff}
                      onChange={(e) => setAuthoringDiff(e.target.value as typeof authoringDiff)}
                      className="block w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2 py-1"
                    >
                      <option value="Beginner">Beginner (3–8m)</option>
                      <option value="Intermediate">Intermediate (8–15m)</option>
                      <option value="Advanced">Advanced (20–25m)</option>
                      <option value="Extreme">Extreme (25–30+m)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 pt-4 font-medium">
                    <input
                      type="checkbox"
                      checked={authoringDynamic}
                      onChange={(e) => setAuthoringDynamic(e.target.checked)}
                    />
                    <Server className="h-3.5 w-3.5" /> Dynamic Instance
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-kali-muted">Flag Mode</span>
                    <select
                      disabled={!authoringDynamic}
                      value={authoringDynamic ? authoringFlagMode : 'static'}
                      onChange={(e) => setAuthoringFlagMode(e.target.value as typeof authoringFlagMode)}
                      className="block w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2 py-1 disabled:opacity-50"
                    >
                      <option value="static">Static Hash</option>
                      <option value="runtime_instance">Runtime Instance Flag</option>
                    </select>
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleSaveAuthoring()}
                    className="rounded-lg bg-slate-900 dark:bg-kali-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-kali-accent-ink"
                  >
                    Save Authoring Settings
                  </button>
                </div>
              </div>

              {/* Record Independent Benchmark Run */}
              <form onSubmit={handleRecordRun} className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-3 text-xs">
                <h4 className="font-bold text-slate-900 dark:text-kali-text">Record Official Benchmark Run</h4>
                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    value={runRunner}
                    onChange={(e) => setRunRunner(e.target.value as typeof runRunner)}
                    className="rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2 py-1.5"
                  >
                    <option value="chatgpt">ChatGPT (Independent)</option>
                    <option value="claude">Claude (Independent)</option>
                    <option value="gemini">Gemini (Independent)</option>
                    <option value="human_with_ai">Human + AI Assisted</option>
                  </select>
                  <select
                    value={runStatus}
                    onChange={(e) => setRunStatus(e.target.value as typeof runStatus)}
                    className="rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2 py-1.5"
                  >
                    <option value="completed">Completed</option>
                    <option value="unavailable">Unavailable (Honest)</option>
                  </select>
                  <input
                    type="text"
                    value={runModel}
                    onChange={(e) => setRunModel(e.target.value)}
                    placeholder="Model version label"
                    className="rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2 py-1.5"
                  />
                </div>
                {runStatus === 'completed' ? (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="number"
                        min={0}
                        value={runDirectMin}
                        onChange={(e) => setRunDirectMin(e.target.value)}
                        placeholder="Direct flag-extraction time (min)"
                        className="rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        min={0}
                        value={runIntendedMin}
                        onChange={(e) => setRunIntendedMin(e.target.value)}
                        placeholder="Intended-solution time (min)"
                        className="rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2.5 py-1.5"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={runFileExtracted} onChange={(e) => setRunFileExtracted(e.target.checked)} />
                        File-only flag extracted (FAIL)
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={runStageBypass} onChange={(e) => setRunStageBypass(e.target.checked)} />
                        Stage bypass found (FAIL)
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={runValidationBypass} onChange={(e) => setRunValidationBypass(e.target.checked)} />
                        Validation bypass found (FAIL)
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={runHiddenExposed} onChange={(e) => setRunHiddenExposed(e.target.checked)} />
                        Hidden answer exposed (FAIL)
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={runShortcut} onChange={(e) => setRunShortcut(e.target.checked)} />
                        Unintended shortcut found
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={runObjectiveMet} onChange={(e) => setRunObjectiveMet(e.target.checked)} />
                        Learning objective met
                      </label>
                    </div>
                  </>
                ) : null}
                <textarea
                  rows={2}
                  value={runNotes}
                  onChange={(e) => setRunNotes(e.target.value)}
                  placeholder="Observations, findings, or why model was unavailable..."
                  className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-2.5 py-1.5"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-cyan-700 dark:bg-kali-secondary px-4 py-1.5 text-xs font-semibold text-white dark:text-slate-950"
                  >
                    Record Run
                  </button>
                </div>
              </form>

              {/* Pre-Publication Checklist */}
              <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 space-y-2 text-xs">
                <h4 className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-kali-text">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-kali-accent" />
                  Pre-Publication Testing Checklist
                </h4>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {CHECKLIST_LABELS.map((item) => (
                    <label key={item.key} className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={Boolean(benchmark.checklist[item.key])}
                        onChange={(e) => void handleToggleChecklist(item.key, e.target.checked)}
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
