import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Lock,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

interface StageView {
  id: string;
  order: number;
  title: string;
  objective: string;
  requiredAction: string;
  dependsOnStageId: string | null;
  pointsWeight: number;
  evidenceType: string;
  unlocked: boolean;
  verified: boolean;
}

interface EcosystemData {
  canonicalDifficulty: string;
  targetSolveWindow: { minMinutes: number; maxMinutes: number; label: string };
  dynamicEnabled: boolean;
  runtimeFlagMode: string;
  solved: boolean;
  instance: {
    instanceId: string;
    variantSummary: string;
    tenantSlug: string;
    internalHost: string;
    internalPort: number;
    logWindowMinutes: number;
    artifactPreview: string;
    expiresAt: string;
    resetCount: number;
    status: string;
    runtimeFlagUnlocked: boolean;
  } | null;
  stages: StageView[];
  evidenceSpecs: Array<{
    id: string;
    stageId?: string | null;
    label: string;
    evidenceType: string;
    instruction: string;
    minLength: number;
  }>;
  evidenceHistory: Array<{
    id: number;
    evidenceSpecId: string;
    accepted: boolean;
    score: number;
    feedback: string;
    createdAt: string;
  }>;
  mastery: {
    status: 'mastered' | 'not_mastered';
    score: number;
    xpBonusAwarded: number;
    masteredAt: string | null;
    bonusXp: number;
    feedback: Array<{ id?: string; dimension?: string; passed?: boolean; message?: string }>;
    questions: Array<{
      id: string;
      dimension: string;
      prompt: string;
      minLength: number;
      hint?: string;
    }>;
  };
  learningBreakdown: {
    whatWasTested: string;
    vulnerabilityOrConcept: string;
    intendedSolutionSummary: string;
    keyEvidence: string[];
    commonMistakes: string[];
    relevantTools: string[];
    mitigationGuidance: string;
    furtherLearning: string[];
  } | null;
}

interface CtfEcosystemPanelProps {
  challengeId: number;
  onMasteryChanged?: () => void;
}

export const CtfEcosystemPanel: React.FC<CtfEcosystemPanelProps> = ({
  challengeId,
  onMasteryChanged,
}) => {
  const { user, apiFetch, refreshProfile } = useAuth();
  const { notify } = useToast();
  const [data, setData] = useState<EcosystemData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyInstance, setBusyInstance] = useState(false);

  const [stageInputs, setStageInputs] = useState<Record<string, string>>({});
  const [stageMsg, setStageMsg] = useState<
    Record<
      string,
      {
        ok: boolean;
        text: string;
        policyChecks?: Array<{ id: string; label: string; passed: boolean; detail: string }>;
      }
    >
  >({});
  const [submittingStage, setSubmittingStage] = useState<string | null>(null);
  const [unlockedRuntimeProof, setUnlockedRuntimeProof] = useState<string | null>(null);

  const [evidenceInputs, setEvidenceInputs] = useState<Record<string, string>>({});
  const [evidenceMsg, setEvidenceMsg] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [submittingEv, setSubmittingEv] = useState<string | null>(null);

  const [masteryAnswers, setMasteryAnswers] = useState<Record<string, string>>({});
  const [submittingMastery, setSubmittingMastery] = useState(false);
  const [masteryError, setMasteryError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<EcosystemData>(`/api/ctf/${challengeId}/ecosystem`);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, challengeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStartOrResetInstance = async (reset: boolean) => {
    if (!user) {
      notify({ title: 'Sign in required', description: 'Sign in to launch a personal instance.', variant: 'info' });
      return;
    }
    setBusyInstance(true);
    try {
      const path = reset ? `/api/ctf/${challengeId}/instance/reset` : `/api/ctf/${challengeId}/instance`;
      await apiFetch(path, { method: 'POST' });
      setUnlockedRuntimeProof(null);
      await load();
      notify({
        title: reset ? 'Instance reset' : 'Instance ready',
        description: reset
          ? 'Fresh instance parameters generated. Verified solves remain preserved.'
          : 'Your unique environment artifact is ready for investigation.',
        variant: 'success',
      });
    } catch (err) {
      notify({
        title: 'Instance error',
        description: err instanceof Error ? err.message : 'Unable to initialize instance.',
        variant: 'error',
      });
    } finally {
      setBusyInstance(false);
    }
  };

  const handleDownloadDynamicArtifact = async () => {
    try {
      const res = await apiFetch<{ filename: string; content: string; contentType?: string }>(
        `/api/ctf/${challengeId}/instance/artifact?format=json`,
      );
      const blob = new Blob([res.content], { type: `${res.contentType || 'text/plain'};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || `kali3977_instance_${challengeId}.log`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify({
        title: 'Download failed',
        description: err instanceof Error ? err.message : 'Unable to download dynamic artifact.',
        variant: 'error',
      });
    }
  };

  const handleStageSubmit = async (stageId: string) => {
    if (!user) return;
    const value = (stageInputs[stageId] || '').trim();
    if (!value) return;
    setSubmittingStage(stageId);
    try {
      const res = await apiFetch<{
        accepted: boolean;
        feedback: string;
        stages: StageView[];
        unlockedRuntimeProof: string | null;
        policyChecks?: Array<{ id: string; label: string; passed: boolean; detail: string }>;
      }>(`/api/ctf/${challengeId}/stages/${stageId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ submission: value }),
      });
      setStageMsg((prev) => ({
        ...prev,
        [stageId]: { ok: res.accepted, text: res.feedback, policyChecks: res.policyChecks },
      }));
      if (res.unlockedRuntimeProof) {
        setUnlockedRuntimeProof(res.unlockedRuntimeProof);
      }
      setData((prev) => (prev ? { ...prev, stages: res.stages } : prev));
    } catch (err) {
      setStageMsg((prev) => ({
        ...prev,
        [stageId]: { ok: false, text: err instanceof Error ? err.message : 'Stage verification failed.' },
      }));
    } finally {
      setSubmittingStage(null);
    }
  };

  const handleEvidenceSubmit = async (specId: string) => {
    if (!user) return;
    const payload = (evidenceInputs[specId] || '').trim();
    if (!payload) return;
    setSubmittingEv(specId);
    try {
      const res = await apiFetch<{ accepted: boolean; feedback: string }>(`/api/ctf/${challengeId}/evidence`, {
        method: 'POST',
        body: JSON.stringify({ evidenceSpecId: specId, payload }),
      });
      setEvidenceMsg((prev) => ({ ...prev, [specId]: { ok: res.accepted, text: res.feedback } }));
      await load();
    } catch (err) {
      setEvidenceMsg((prev) => ({
        ...prev,
        [specId]: { ok: false, text: err instanceof Error ? err.message : 'Evidence rejected.' },
      }));
    } finally {
      setSubmittingEv(null);
    }
  };

  const handleMasterySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmittingMastery(true);
    setMasteryError(null);
    try {
      const res = await apiFetch<{ passed: boolean; xpBonusAwarded: number }>(`/api/ctf/${challengeId}/mastery`, {
        method: 'POST',
        body: JSON.stringify({ answers: masteryAnswers }),
      });
      await Promise.all([load(), refreshProfile()]);
      onMasteryChanged?.();
      notify({
        title: res.passed ? 'Challenge Mastered!' : 'Mastery check needs more depth',
        description: res.passed
          ? res.xpBonusAwarded > 0
            ? `+${res.xpBonusAwarded} mastery bonus XP awarded.`
            : 'Technical understanding verified.'
          : 'Review the item feedback and refine your explanation.',
        variant: res.passed ? 'success' : 'info',
      });
    } catch (err) {
      setMasteryError(err instanceof Error ? err.message : 'Unable to verify mastery.');
    } finally {
      setSubmittingMastery(false);
    }
  };

  if (loading) {
    return <div className="text-xs text-slate-500 dark:text-kali-muted py-6">Loading investigation details...</div>;
  }
  if (!data) {
    return <div className="text-xs text-slate-500 dark:text-kali-muted py-6">Investigation metadata is unavailable.</div>;
  }

  return (
    <div className="space-y-5" data-testid="ctf-ecosystem-panel">
      {/* Difficulty & Target Time Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900 dark:text-kali-text">
            {data.canonicalDifficulty} Tier
          </span>
          <span>·</span>
          <span className="text-slate-600 dark:text-kali-muted">
            Target solve window: {data.targetSolveWindow.label}
          </span>
          <span>·</span>
          <span className="text-slate-600 dark:text-kali-muted">
            {data.dynamicEnabled ? 'Dynamic per-player instance' : 'Static educational challenge'}
          </span>
        </div>
        <div className="flex items-center gap-3 font-semibold">
          <span className={data.solved ? 'text-emerald-700 dark:text-kali-accent' : 'text-slate-500 dark:text-kali-muted'}>
            {data.solved ? 'Solved' : 'Unsolved'}
          </span>
          <span>·</span>
          <span className={data.mastery.status === 'mastered' ? 'text-cyan-700 dark:text-kali-secondary' : 'text-slate-500 dark:text-kali-muted'}>
            {data.mastery.status === 'mastered' ? 'Mastered' : 'Not Mastered'}
          </span>
        </div>
      </div>

      {/* Dynamic Instance */}
      {data.dynamicEnabled ? (
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-kali-text">
              <Server className="h-4 w-4 text-cyan-700 dark:text-kali-secondary" />
              Personal Dynamic Instance
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {!data.instance ? (
                <button
                  type="button"
                  disabled={busyInstance}
                  onClick={() => void handleStartOrResetInstance(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 dark:bg-kali-accent px-3 py-1.5 text-xs font-semibold text-white dark:text-kali-accent-ink disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {busyInstance ? 'Starting...' : 'Launch Instance'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleDownloadDynamicArtifact()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-600/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-900 dark:text-kali-secondary"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Log Artifact
                  </button>
                  <button
                    type="button"
                    disabled={busyInstance}
                    onClick={() => void handleStartOrResetInstance(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-kali-text disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </>
              )}
            </div>
          </div>

          {data.instance ? (
            <div className="space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-3 font-mono text-[11px] text-slate-600 dark:text-kali-muted">
                <span>ID: {data.instance.instanceId}</span>
                <span>·</span>
                <span>{data.instance.variantSummary}</span>
                <span>·</span>
                <span>Expires: {new Date(data.instance.expiresAt).toLocaleTimeString()}</span>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 dark:border-kali-border bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                {data.instance.artifactPreview}
              </pre>
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-kali-muted">
              Launch your isolated instance to receive unique tenant hostnames, accounts, correlation IDs, and log evidence. Final flags are never embedded in downloadable files.
            </p>
          )}
        </div>
      ) : null}

      {/* Multi-Stage Dependent Objectives */}
      {data.stages.length > 0 ? (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-kali-muted">
            Dependent Investigation Stages ({data.stages.filter((s) => s.verified).length}/{data.stages.length})
          </h3>
          <div className="space-y-2.5">
            {data.stages.map((st) => (
              <div
                key={st.id}
                className={`rounded-xl border p-4 space-y-2 ${
                  st.verified
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : st.unlocked
                      ? 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset'
                      : 'border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset/50 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-kali-text">
                    {st.verified ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-kali-accent" />
                    ) : !st.unlocked ? (
                      <Lock className="h-3.5 w-3.5 text-slate-400" />
                    ) : null}
                    Stage {st.order}: {st.title}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-kali-muted">
                    {st.pointsWeight}% weight
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-kali-muted">{st.objective}</p>
                {st.unlocked && !st.verified ? (
                  st.id === 'seccomp_policy_patch' ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={7}
                        value={stageInputs[st.id] || ''}
                        onChange={(e) => setStageInputs((p) => ({ ...p, [st.id]: e.target.value }))}
                        placeholder={st.requiredAction}
                        className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-3 py-2 font-mono text-[11px] text-slate-900 dark:text-kali-text"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={submittingStage === st.id}
                          onClick={() => void handleStageSubmit(st.id)}
                          className="rounded-lg bg-slate-900 dark:bg-kali-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-kali-accent-ink disabled:opacity-50 whitespace-nowrap"
                        >
                          {submittingStage === st.id ? 'Evaluating Policy...' : 'Verify Hardened Policy'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={stageInputs[st.id] || ''}
                        onChange={(e) => setStageInputs((p) => ({ ...p, [st.id]: e.target.value }))}
                        placeholder={st.requiredAction}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-kali-text"
                      />
                      <button
                        type="button"
                        disabled={submittingStage === st.id}
                        onClick={() => void handleStageSubmit(st.id)}
                        className="rounded-lg bg-slate-900 dark:bg-kali-accent px-3.5 py-1.5 text-xs font-semibold text-white dark:text-kali-accent-ink disabled:opacity-50 whitespace-nowrap"
                      >
                        {submittingStage === st.id ? 'Checking...' : 'Verify Stage'}
                      </button>
                    </div>
                  )
                ) : null}
                {stageMsg[st.id] ? (
                  <div className="space-y-1.5">
                    <p className={`text-xs font-medium ${stageMsg[st.id].ok ? 'text-emerald-700 dark:text-kali-accent' : 'text-rose-600 dark:text-rose-400'}`}>
                      {stageMsg[st.id].text}
                    </p>
                    {Array.isArray(stageMsg[st.id].policyChecks) && stageMsg[st.id].policyChecks!.length > 0 ? (
                      <ul className="space-y-1 rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50/70 dark:bg-kali-surface/50 p-2.5 text-[11px]">
                        {stageMsg[st.id].policyChecks!.map((chk) => (
                          <li key={chk.id} className="flex items-start gap-2">
                            <span className={chk.passed ? 'text-emerald-600 dark:text-kali-accent font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                              {chk.passed ? 'PASS' : 'FAIL'}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              <strong className="font-semibold">{chk.label}:</strong> {chk.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          {unlockedRuntimeProof ? (
            <div className="rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-4 space-y-1 text-xs">
              <div className="font-semibold text-emerald-800 dark:text-kali-accent">
                All Stages Verified — Runtime Flag Generated
              </div>
              <p className="text-slate-700 dark:text-slate-200">
                Submit this instance-bound runtime proof on the Briefing &amp; Flag tab to finalize your solve:
              </p>
              <code className="block rounded bg-slate-950 px-3 py-2 font-mono text-emerald-300 select-all">
                {unlockedRuntimeProof}
              </code>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Evidence Submission */}
      {data.evidenceSpecs.length > 0 ? (
        <div className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-kali-muted">
            <ClipboardCheck className="h-3.5 w-3.5" />
            Server-Verified Evidence
          </h3>
          {data.evidenceSpecs.map((spec) => (
            <div key={spec.id} className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset p-4 space-y-2 text-xs">
              <div className="font-semibold text-slate-900 dark:text-kali-text">{spec.label}</div>
              <p className="text-slate-600 dark:text-kali-muted">{spec.instruction}</p>
              <textarea
                rows={2}
                value={evidenceInputs[spec.id] || ''}
                onChange={(e) => setEvidenceInputs((p) => ({ ...p, [spec.id]: e.target.value }))}
                placeholder="Paste verified output, indicator, or forensic line..."
                className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-3 py-2 font-mono text-[11px] text-slate-900 dark:text-kali-text"
              />
              <div className="flex items-center justify-between gap-2">
                {evidenceMsg[spec.id] ? (
                  <span className={evidenceMsg[spec.id].ok ? 'text-emerald-700 dark:text-kali-accent font-medium' : 'text-rose-600 dark:text-rose-400 font-medium'}>
                    {evidenceMsg[spec.id].text}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-kali-muted">Min {spec.minLength} characters</span>
                )}
                <button
                  type="button"
                  disabled={submittingEv === spec.id || !user}
                  onClick={() => void handleEvidenceSubmit(spec.id)}
                  className="rounded-lg border border-cyan-600/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-900 dark:text-kali-secondary disabled:opacity-50"
                >
                  {submittingEv === spec.id ? 'Verifying...' : 'Submit Evidence'}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Solved vs Mastered Check */}
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-kali-text">
            <Award className="h-4 w-4 text-emerald-700 dark:text-kali-accent" />
            Challenge Mastery Verification
          </h3>
          {data.mastery.status === 'mastered' ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 dark:text-kali-secondary">
              <ShieldCheck className="h-4 w-4" />
              Mastered ({data.mastery.score}%)
            </span>
          ) : (
            <span className="text-[11px] font-medium text-slate-500 dark:text-kali-muted">
              Optional +{data.mastery.bonusXp} XP after solve
            </span>
          )}
        </div>

        {!data.solved ? (
          <p className="text-xs text-slate-600 dark:text-kali-muted">
            Solve the challenge first to unlock Mastery verification and the structured post-challenge learning breakdown.
          </p>
        ) : (
          <form onSubmit={handleMasterySubmit} className="space-y-3">
            {data.mastery.questions.map((q) => {
              const fb = data.mastery.feedback.find((f) => f.id === q.id);
              return (
                <div key={q.id} className="space-y-1.5 text-xs">
                  <label className="block font-medium text-slate-800 dark:text-kali-text">
                    {q.prompt}
                  </label>
                  <textarea
                    rows={2}
                    value={masteryAnswers[q.id] || ''}
                    onChange={(e) => setMasteryAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder={`Explain clearly (min ${q.minLength} characters)...`}
                    className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-kali-text"
                  />
                  {fb ? (
                    <p className={`text-[11px] ${fb.passed ? 'text-emerald-700 dark:text-kali-accent' : 'text-amber-700 dark:text-amber-300'}`}>
                      {fb.message}
                    </p>
                  ) : null}
                </div>
              );
            })}
            {masteryError ? <p className="text-xs text-rose-600 dark:text-rose-400">{masteryError}</p> : null}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingMastery}
                className="rounded-lg bg-emerald-600 dark:bg-kali-accent px-4 py-2 text-xs font-semibold text-white dark:text-kali-accent-ink disabled:opacity-50"
              >
                {submittingMastery ? 'Evaluating...' : data.mastery.status === 'mastered' ? 'Re-verify Mastery' : 'Complete Mastery Check'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Post-Challenge Structured Learning Breakdown */}
      {data.learningBreakdown ? (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-4 space-y-3 text-xs">
          <h3 className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-kali-accent">
            <BookOpen className="h-4 w-4" />
            Post-Challenge Learning Breakdown
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="font-semibold text-slate-800 dark:text-kali-text mb-1">What Was Tested</div>
              <p className="text-slate-600 dark:text-slate-200 leading-relaxed">{data.learningBreakdown.whatWasTested}</p>
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-kali-text mb-1">Vulnerability / Concept</div>
              <p className="text-slate-600 dark:text-slate-200 leading-relaxed">{data.learningBreakdown.vulnerabilityOrConcept}</p>
            </div>
          </div>
          <div>
            <div className="font-semibold text-slate-800 dark:text-kali-text mb-1">How the Intended Solution Worked</div>
            <p className="text-slate-600 dark:text-slate-200 leading-relaxed">{data.learningBreakdown.intendedSolutionSummary}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {data.learningBreakdown.keyEvidence.length > 0 ? (
              <div>
                <div className="font-semibold text-slate-800 dark:text-kali-text mb-1">Key Evidence</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-200">
                  {data.learningBreakdown.keyEvidence.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {data.learningBreakdown.commonMistakes.length > 0 ? (
              <div>
                <div className="font-semibold text-slate-800 dark:text-kali-text mb-1">Common Mistakes</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-200">
                  {data.learningBreakdown.commonMistakes.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <div>
            <div className="font-semibold text-slate-800 dark:text-kali-text mb-1">Mitigation &amp; Defense</div>
            <p className="text-slate-600 dark:text-slate-200 leading-relaxed">{data.learningBreakdown.mitigationGuidance}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
};
