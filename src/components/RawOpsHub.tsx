import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  Gavel,
  History,
  Send,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CVSS4_METRIC_OPTIONS,
  DEFAULT_CVSS4_METRICS,
  calculateCvss4Score,
  formatCvss4Vector,
  parseCvss4Vector,
  suggestRawOpsPointsFromCvss,
  type Cvss4Metrics,
} from '../lib/domain/cvss4';
import { SkeletonTableRows } from './ui/MotionPrimitives';

interface RawOpsTarget {
  id: string;
  competitionId: number | null;
  name: string;
  scope: string;
  type: 'competition' | 'lab';
}

interface RawOpsReport {
  id: number;
  reportCode: string;
  competitionId: number | null;
  reporterId: number;
  reporterUsername: string;
  reporterDisplayName: string;
  targetName: string;
  targetScope: string;
  title: string;
  affectedEndpoints: string;
  reproductionSteps: string;
  securityImpact: string;
  evidence: string;
  remediation: string;
  selfAssessedSeverity: string;
  status: string;
  duplicateOfReportId: number | null;
  assignedSeverity: string | null;
  cvss4Vector: string | null;
  cvss4Score: number | null;
  pointsAwarded: number;
  judgeFeedback: string;
  reviewedAt: string | null;
  reviewHistoryJson: Array<{
    timestamp?: string;
    at?: string;
    actorUsername?: string;
    actorRole?: string;
    action: string;
    nextStatus?: string;
    status?: string;
    cvssScore?: number | null;
    cvss4Score?: number | null;
    severity?: string;
    assignedSeverity?: string;
    pointsAwarded?: number;
    feedback?: string;
    note?: string;
  }>;
  createdAt: string;
}

const SEVERITY_COLORS: Record<string, string> = {
  Critical: 'text-rose-700 dark:text-rose-300',
  High: 'text-amber-800 dark:text-amber-300',
  Medium: 'text-cyan-800 dark:text-kali-secondary',
  Low: 'text-emerald-800 dark:text-kali-accent',
  None: 'text-slate-500 dark:text-kali-muted',
};

export const RawOpsHub: React.FC = () => {
  const { user, apiFetch } = useAuth();
  const { notify } = useToast();

  const [targets, setTargets] = useState<RawOpsTarget[]>([]);
  const [reports, setReports] = useState<RawOpsReport[]>([]);
  const [canJudge, setCanJudge] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeMode, setActiveMode] = useState<'submit' | 'reports' | 'judge'>('submit');

  // Participant submission state
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [customTargetName, setCustomTargetName] = useState('');
  const [title, setTitle] = useState('');
  const [affectedEndpoints, setAffectedEndpoints] = useState('');
  const [reproductionSteps, setReproductionSteps] = useState('');
  const [securityImpact, setSecurityImpact] = useState('');
  const [evidence, setEvidence] = useState('');
  const [remediation, setRemediation] = useState('');
  const [selfSeverity, setSelfSeverity] = useState<'Low' | 'Medium' | 'High' | 'Critical'>('High');
  const [submitting, setSubmitting] = useState(false);

  // Judge review state
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [judgeStatus, setJudgeStatus] = useState('valid');
  const [cvssMetrics, setCvssMetrics] = useState<Cvss4Metrics>(DEFAULT_CVSS4_METRICS);
  const [pointsOverride, setPointsOverride] = useState<string>('');
  const [judgeFeedback, setJudgeFeedback] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const targetRes = await apiFetch<{ targets: RawOpsTarget[] }>('/api/raw-ops/targets');
      setTargets(targetRes.targets);
      if (targetRes.targets.length > 0 && !selectedTargetId) {
        setSelectedTargetId(targetRes.targets[0].id);
      }
      if (user) {
        const repRes = await apiFetch<{ canJudge: boolean; reports: RawOpsReport[] }>('/api/raw-ops/reports');
        setCanJudge(repRes.canJudge);
        setReports(repRes.reports);
      } else {
        setCanJudge(false);
        setReports([]);
      }
    } catch (err) {
      notify({
        title: 'Unable to load Raw Ops data',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, user, notify, selectedTargetId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const cvssPreview = useMemo(() => {
    const scoreResult = calculateCvss4Score(cvssMetrics);
    const vector = formatCvss4Vector(cvssMetrics);
    const suggestedPoints = suggestRawOpsPointsFromCvss(scoreResult.score);
    return { ...scoreResult, vector, suggestedPoints };
  }, [cvssMetrics]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || reports[0] || null,
    [reports, selectedReportId],
  );

  useEffect(() => {
    if (!selectedReport) return;
    setJudgeStatus(selectedReport.status === 'submitted' ? 'valid' : selectedReport.status);
    setJudgeFeedback(selectedReport.judgeFeedback || '');
    setPointsOverride(
      selectedReport.pointsAwarded > 0 ? String(selectedReport.pointsAwarded) : '',
    );
    if (selectedReport.cvss4Vector) {
      const parsed = parseCvss4Vector(selectedReport.cvss4Vector);
      if (parsed) setCvssMetrics(parsed);
    } else {
      setCvssMetrics(DEFAULT_CVSS4_METRICS);
    }
  }, [selectedReport?.id]);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify({ title: 'Sign in required', description: 'Sign in to submit a vulnerability report.', variant: 'info' });
      return;
    }
    const chosenTarget = targets.find((t) => t.id === selectedTargetId);
    const finalTargetName = chosenTarget ? chosenTarget.name : customTargetName.trim();
    if (!finalTargetName) {
      notify({ title: 'Missing target', description: 'Select an assigned target before submitting.', variant: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ report: RawOpsReport }>('/api/raw-ops/reports', {
        method: 'POST',
        body: JSON.stringify({
          competitionId: chosenTarget?.competitionId ?? null,
          targetName: finalTargetName,
          targetScope: chosenTarget?.scope || 'Authorized Raw Ops Engagement Scope',
          title: title.trim(),
          affectedEndpoints: affectedEndpoints.trim(),
          reproductionSteps: reproductionSteps.trim(),
          securityImpact: securityImpact.trim(),
          evidence: evidence.trim(),
          remediation: remediation.trim(),
          selfAssessedSeverity: selfSeverity,
        }),
      });
      notify({
        title: `Report ${res.report.reportCode} submitted`,
        description: 'Queued for authorized judge triage.',
        variant: 'success',
      });
      setTitle('');
      setAffectedEndpoints('');
      setReproductionSteps('');
      setSecurityImpact('');
      setEvidence('');
      setRemediation('');
      await loadData();
      setActiveMode('reports');
    } catch (err) {
      notify({
        title: 'Submission failed',
        description: err instanceof Error ? err.message : 'Unable to submit vulnerability report.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveJudgeReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setSavingReview(true);
    try {
      const numericPoints =
        pointsOverride.trim() !== ''
          ? Math.max(0, Math.round(Number(pointsOverride) || 0))
          : judgeStatus === 'valid' || judgeStatus === 'resolved'
            ? cvssPreview.suggestedPoints
            : 0;
      await apiFetch(`/api/raw-ops/reports/${selectedReport.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: judgeStatus,
          cvss4Vector: cvssPreview.vector,
          assignedSeverity: cvssPreview.severity,
          pointsAwarded: numericPoints,
          judgeFeedback: judgeFeedback.trim(),
        }),
      });
      notify({
        title: `Review published (${selectedReport.reportCode})`,
        description: `CVSS 4.0: ${cvssPreview.score.toFixed(1)} (${cvssPreview.severity})`,
        variant: 'success',
      });
      await loadData();
    } catch (err) {
      notify({
        title: 'Review failed',
        description: err instanceof Error ? err.message : 'Unable to save judge review.',
        variant: 'error',
      });
    } finally {
      setSavingReview(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-kali-text flex items-center gap-2">
            <FileWarning className="h-5 w-5 text-emerald-700 dark:text-kali-accent" />
            Raw Ops · Vulnerability Reporting &amp; CVSS 4.0 Scoring
          </h2>
          <p className="text-xs text-slate-600 dark:text-kali-muted mt-0.5">
            Submit structured security findings for assigned targets. Authorized judges triage reports using CVSS v4.0 base metrics with full audit history.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveMode('submit')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeMode === 'submit'
                ? 'bg-emerald-600 dark:bg-kali-accent text-white dark:text-kali-accent-ink'
                : 'text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
            }`}
          >
            Submit Finding
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('reports')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeMode === 'reports'
                ? 'bg-emerald-600 dark:bg-kali-accent text-white dark:text-kali-accent-ink'
                : 'text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
            }`}
          >
            My Reports ({reports.length})
          </button>
          {canJudge ? (
            <button
              type="button"
              onClick={() => setActiveMode('judge')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeMode === 'judge'
                  ? 'bg-amber-600 text-white'
                  : 'text-amber-800 dark:text-amber-300 hover:bg-amber-500/10'
              }`}
            >
              <Gavel className="h-3.5 w-3.5" />
              Judge Console
            </button>
          ) : null}
        </div>
      </div>

      {!user && activeMode !== 'submit' ? (
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-sm text-slate-600 dark:text-kali-muted">
          Sign in to view your submitted Raw Ops vulnerability reports and triage history.
        </div>
      ) : loading ? (
        <SkeletonTableRows rows={4} cols={4} />
      ) : activeMode === 'submit' ? (
        <form
          onSubmit={handleSubmitReport}
          className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-5"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="rawops-target" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                Assigned Target
              </label>
              <select
                id="rawops-target"
                value={selectedTargetId}
                onChange={(e) => setSelectedTargetId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
              >
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.scope}
                  </option>
                ))}
                <option value="custom">Other Authorized Target Scope</option>
              </select>
            </div>
            <div>
              <label htmlFor="rawops-severity" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                Self-Assessed Severity
              </label>
              <select
                id="rawops-severity"
                value={selfSeverity}
                onChange={(e) => setSelfSeverity(e.target.value as 'Low' | 'Medium' | 'High' | 'Critical')}
                className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>

          {selectedTargetId === 'custom' ? (
            <div>
              <label htmlFor="rawops-custom-target" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                Custom Target Identifier
              </label>
              <input
                id="rawops-custom-target"
                type="text"
                required
                value={customTargetName}
                onChange={(e) => setCustomTargetName(e.target.value)}
                placeholder="e.g., staging-api.kali3977.lab"
                className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
              />
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="rawops-title" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                Vulnerability Title
              </label>
              <input
                id="rawops-title"
                type="text"
                required
                minLength={5}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Broken Object-Level Authorization on Event Export Endpoint"
                className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
              />
            </div>
            <div>
              <label htmlFor="rawops-endpoints" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                Affected Endpoints / Components
              </label>
              <input
                id="rawops-endpoints"
                type="text"
                required
                value={affectedEndpoints}
                onChange={(e) => setAffectedEndpoints(e.target.value)}
                placeholder="e.g., GET /api/v1/export?eventId=12"
                className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 font-mono text-sm text-slate-900 dark:text-kali-text"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rawops-repro" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
              Step-by-Step Reproduction Steps
            </label>
            <textarea
              id="rawops-repro"
              rows={4}
              required
              minLength={15}
              value={reproductionSteps}
              onChange={(e) => setReproductionSteps(e.target.value)}
              placeholder="1. Authenticate as a scoped operator...&#10;2. Send crafted request to...&#10;3. Observe unauthorized response..."
              className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="rawops-impact" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                Security Impact
              </label>
              <textarea
                id="rawops-impact"
                rows={3}
                required
                value={securityImpact}
                onChange={(e) => setSecurityImpact(e.target.value)}
                placeholder="Explain confidentiality, integrity, or availability impact on vulnerable and subsequent systems..."
                className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
              />
            </div>
            <div>
              <label htmlFor="rawops-remediation" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                Recommended Remediation
              </label>
              <textarea
                id="rawops-remediation"
                rows={3}
                value={remediation}
                onChange={(e) => setRemediation(e.target.value)}
                placeholder="Propose authorization guards, input validation, or configuration hardening..."
                className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rawops-evidence" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
              Proof-of-Concept Evidence (Sanitized HTTP trace, logs, or hashes)
            </label>
            <textarea
              id="rawops-evidence"
              rows={3}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Paste sanitized PoC request/response snippets or verification command output..."
              className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 font-mono text-xs text-slate-900 dark:text-kali-text"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-kali-border">
            <span className="text-xs text-slate-600 dark:text-kali-muted flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-emerald-700 dark:text-kali-accent" />
              Only submit findings discovered within authorized KALI3977 scopes.
            </span>
            <button
              type="submit"
              disabled={submitting || !user}
              className="kali-btn-press inline-flex items-center gap-2 rounded-xl bg-emerald-600 dark:bg-kali-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-500 dark:hover:bg-kali-accent-hover disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {!user ? 'Sign In to Submit' : submitting ? 'Submitting...' : 'Submit Vulnerability Report'}
            </button>
          </div>
        </form>
      ) : activeMode === 'reports' ? (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center text-sm text-slate-600 dark:text-kali-muted">
              No vulnerability reports submitted yet. Switch to Submit Finding to document your first Raw Ops finding.
            </div>
          ) : (
            reports.map((rep) => {
              const effSev = rep.assignedSeverity || rep.selfAssessedSeverity;
              return (
                <article
                  key={rep.id}
                  className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-kali-muted">
                        <span className="font-mono font-semibold text-slate-900 dark:text-kali-text">
                          {rep.reportCode}
                        </span>
                        <span>·</span>
                        <span>{rep.targetName}</span>
                        <span>·</span>
                        <span className={`font-semibold ${SEVERITY_COLORS[effSev] || ''}`}>
                          {effSev}
                          {rep.cvss4Score !== null ? ` (CVSS 4.0: ${rep.cvss4Score.toFixed(1)})` : ''}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-kali-text">
                        {rep.title}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-bold uppercase text-emerald-800 dark:text-kali-accent">
                        {rep.status}
                      </div>
                      {rep.pointsAwarded > 0 ? (
                        <div className="font-mono text-xs font-semibold text-slate-700 dark:text-kali-text tabular-nums">
                          +{rep.pointsAwarded} pts
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-kali-muted">
                    Endpoints: <code className="text-slate-900 dark:text-kali-text">{rep.affectedEndpoints}</code>
                  </div>

                  {rep.cvss4Vector ? (
                    <div className="font-mono text-[11px] text-cyan-800 dark:text-kali-secondary break-all">
                      {rep.cvss4Vector}
                    </div>
                  ) : null}

                  {rep.judgeFeedback ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3.5 py-2.5 text-xs text-slate-800 dark:text-kali-text">
                      <span className="font-semibold">Judge Feedback: </span>
                      {rep.judgeFeedback}
                    </div>
                  ) : null}

                  {Array.isArray(rep.reviewHistoryJson) && rep.reviewHistoryJson.length > 0 ? (
                    <details className="text-xs">
                      <summary className="cursor-pointer font-medium text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text inline-flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5" />
                        Audit History ({rep.reviewHistoryJson.length} entries)
                      </summary>
                      <ul className="mt-2 space-y-1.5 border-l-2 border-slate-200 dark:border-kali-border pl-3">
                        {rep.reviewHistoryJson.map((entry, idx) => {
                          const ts = entry.timestamp || entry.at;
                          const st = entry.nextStatus || entry.status || 'updated';
                          const noteText = entry.feedback || entry.note;
                          return (
                            <li key={idx} className="text-slate-600 dark:text-kali-muted">
                              <span className="font-mono text-[11px]">
                                {ts ? new Date(ts).toLocaleString() : '—'}
                              </span>{' '}
                              · <strong>{entry.actorUsername || 'system'}</strong> [{st.toUpperCase()}]
                              {noteText ? ` — ${noteText}` : ''}
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  ) : null}
                </article>
              );
            })
          )}
        </div>
      ) : (
        /* Authorized Judge Console + CVSS 4.0 Calculator */
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-kali-muted">
              Review Queue ({reports.length})
            </h3>
            {reports.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 text-xs text-slate-600 dark:text-kali-muted">
                No vulnerability reports pending review in your assigned scope.
              </div>
            ) : (
              reports.map((rep) => {
                const active = selectedReport?.id === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReportId(rep.id)}
                    className={`w-full text-left rounded-xl border p-4 transition-colors ${
                      active
                        ? 'border-emerald-600 dark:border-kali-accent bg-emerald-500/8 dark:bg-kali-elevated/60'
                        : 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface hover:bg-slate-50 dark:hover:bg-kali-elevated/30'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-kali-text">
                        {rep.reportCode}
                      </span>
                      <span className="font-mono uppercase text-[11px] font-semibold text-emerald-700 dark:text-kali-accent">
                        {rep.status}
                      </span>
                    </div>
                    <div className="mt-1 font-semibold text-sm text-slate-900 dark:text-kali-text line-clamp-1">
                      {rep.title}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-kali-muted">
                      by {rep.reporterUsername} · {rep.targetName}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7">
            {!selectedReport ? (
              <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center text-sm text-slate-600 dark:text-kali-muted">
                Select a report from the queue to inspect reproduction steps and score with CVSS 4.0.
              </div>
            ) : (
              <form
                onSubmit={handleSaveJudgeReview}
                className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-5"
              >
                <div className="space-y-1 border-b border-slate-200 dark:border-kali-border pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-kali-muted">
                    <span className="font-mono font-bold text-slate-900 dark:text-kali-text">
                      {selectedReport.reportCode}
                    </span>
                    <span>
                      Reporter: <strong>{selectedReport.reporterUsername}</strong> · Self-assessed:{' '}
                      <strong>{selectedReport.selfAssessedSeverity}</strong>
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-kali-text">
                    {selectedReport.title}
                  </h3>
                  <p className="font-mono text-xs text-cyan-800 dark:text-kali-secondary">
                    {selectedReport.affectedEndpoints}
                  </p>
                </div>

                <div className="grid gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 dark:bg-kali-inset p-3.5">
                    <div className="font-semibold text-slate-700 dark:text-kali-text mb-1">Reproduction Steps</div>
                    <p className="whitespace-pre-line text-slate-600 dark:text-kali-muted">
                      {selectedReport.reproductionSteps}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-kali-inset p-3.5">
                    <div className="font-semibold text-slate-700 dark:text-kali-text mb-1">Security Impact</div>
                    <p className="whitespace-pre-line text-slate-600 dark:text-kali-muted">
                      {selectedReport.securityImpact}
                    </p>
                  </div>
                  {selectedReport.evidence ? (
                    <div className="rounded-xl bg-slate-50 dark:bg-kali-inset p-3.5">
                      <div className="font-semibold text-slate-700 dark:text-kali-text mb-1">Evidence</div>
                      <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-700 dark:text-kali-text">
                        {selectedReport.evidence}
                      </pre>
                    </div>
                  ) : null}
                </div>

                {/* Interactive CVSS 4.0 Base Metric Calculator */}
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-sm font-bold text-slate-900 dark:text-kali-text flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-kali-accent" />
                        CVSS 4.0 Base Metric Calculator
                      </h4>
                      <p className="font-mono text-[11px] text-slate-600 dark:text-kali-muted mt-0.5 break-all">
                        {cvssPreview.vector}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-2xl font-bold tabular-nums text-emerald-800 dark:text-kali-accent">
                        {cvssPreview.score.toFixed(1)}
                      </div>
                      <div className={`text-xs font-bold ${SEVERITY_COLORS[cvssPreview.severity] || ''}`}>
                        {cvssPreview.severity} · Suggested {cvssPreview.suggestedPoints} pts
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {CVSS4_METRIC_OPTIONS.map((metric) => (
                      <div key={metric.key}>
                        <label
                          htmlFor={`cvss-${metric.key}`}
                          className="block text-[11px] font-semibold text-slate-600 dark:text-kali-muted mb-1"
                        >
                          {metric.label} ({metric.key})
                        </label>
                        <select
                          id={`cvss-${metric.key}`}
                          value={cvssMetrics[metric.key]}
                          onChange={(e) =>
                            setCvssMetrics((prev) => ({
                              ...prev,
                              [metric.key]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-2.5 py-1.5 text-xs text-slate-900 dark:text-kali-text"
                        >
                          {metric.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label} ({opt.value})
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Verdict, Points & Feedback */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="judge-status" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                      Triage Verdict
                    </label>
                    <select
                      id="judge-status"
                      value={judgeStatus}
                      onChange={(e) => setJudgeStatus(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2 text-sm text-slate-900 dark:text-kali-text"
                    >
                      <option value="triage">In Triage</option>
                      <option value="valid">Valid Finding (Award Points)</option>
                      <option value="resolved">Resolved &amp; Validated</option>
                      <option value="duplicate">Duplicate (0 pts)</option>
                      <option value="invalid">Invalid / Out of Scope (0 pts)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="judge-points" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                      Points Awarded (leave blank for CVSS auto: {cvssPreview.suggestedPoints})
                    </label>
                    <input
                      id="judge-points"
                      type="number"
                      min={0}
                      max={5000}
                      value={pointsOverride}
                      onChange={(e) => setPointsOverride(e.target.value)}
                      placeholder={String(cvssPreview.suggestedPoints)}
                      className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2 font-mono text-sm text-slate-900 dark:text-kali-text"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="judge-feedback" className="block text-xs font-semibold text-slate-700 dark:text-kali-text mb-1.5">
                    Judge Feedback to Operator
                  </label>
                  <textarea
                    id="judge-feedback"
                    rows={3}
                    value={judgeFeedback}
                    onChange={(e) => setJudgeFeedback(e.target.value)}
                    placeholder="Provide technical justification for severity, CVSS vector choices, and point allocation..."
                    className="w-full rounded-xl border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-inset px-3.5 py-2.5 text-sm text-slate-900 dark:text-kali-text"
                  />
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="submit"
                    disabled={savingReview}
                    className="kali-btn-press inline-flex items-center gap-2 rounded-xl bg-emerald-600 dark:bg-kali-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-500 dark:hover:bg-kali-accent-hover disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {savingReview ? 'Recording Verdict...' : 'Publish Review & Score'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
