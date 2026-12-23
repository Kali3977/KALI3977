import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Flag,
  Flame,
  HelpCircle,
  Lock,
  Send,
  Server,
  ShieldCheck,
  Terminal,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { mapToCoreCtfCategory, normalizeDifficultyTier } from '../lib/domain/ctf-home';
import { isSafeExternalUrl } from '../lib/domain/rich-text';
import { SafeRichText } from './SafeRichText';
import { FirstBloodCelebration, SkeletonBlock } from './ui/MotionPrimitives';
import { CtfGuidePanel } from './ctf/CtfGuidePanel';
import { CtfEcosystemPanel } from './ctf/CtfEcosystemPanel';
import { DifficultyMeter } from './ui/DifficultyMeter';
import { TermTooltip } from './ui/TermTooltip';

export interface ProgressiveHint {
  index: number;
  penaltyPoints: number;
  unlocked: boolean;
  unlockedByAdmin?: boolean;
  text: string | null;
}

export interface ChallengeDetailData {
  id: number;
  slug: string;
  title: string;
  category: string;
  normalizedCategory: string;
  difficulty: string;
  estimatedMinutes: number;
  description: string;
  basePoints: number;
  currentPoints: number;
  netPotentialPoints: number;
  myUnlockedHintPenalty: number;
  scoringMode: string;
  progressiveHints: ProgressiveHint[];
  learningObjectives?: string[];
  relatedCourseSlug?: string | null;
  relatedBookTitle?: string | null;
  referenceUrl?: string | null;
  flagFormat: string;
  attachmentName: string | null;
  solveCount: number;
  solved: boolean;
  explanationAfterSolve: string | null;
  firstBlood: {
    userId: number;
    username: string;
    displayName?: string;
    solvedAt: string;
  } | null;
  recentSolvers: Array<{
    rank: number;
    userId: number;
    username: string;
    displayName: string;
    pointsAwarded: number;
    solvedAt: string;
    isFirstBlood: boolean;
  }>;
  submissionHistory: Array<{
    id: number;
    submittedFlagMasked: string;
    isCorrect: boolean;
    pointsAwarded: number;
    createdAt: string;
  }>;
  scoringPreview: {
    basePoints: number;
    currentPoints: number;
    nextSolvePoints: number;
    scoringMode: string;
  };
  targetEnvironment: {
    mode: 'hosted_container' | 'artifact_analysis' | 'analytical';
    runnerConfigured: boolean;
    statusMessage: string;
  };
}

interface CtfChallengeModalProps {
  challengeId: number;
  onClose: () => void;
  onSolved: () => void;
  onDownloadArtifact: (challengeId: number, filename: string) => void;
  downloadingId: number | null;
  onOpenTerminal?: () => void;
  inline?: boolean;
}

export const CtfChallengeModal: React.FC<CtfChallengeModalProps> = ({
  challengeId,
  onClose,
  onSolved,
  onDownloadArtifact,
  downloadingId,
  onOpenTerminal,
  inline = false,
}) => {
  const { user, apiFetch, refreshProfile } = useAuth();
  const { notify } = useToast();
  const [detail, setDetail] = useState<ChallengeDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [flagInput, setFlagInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<'idle' | 'success' | 'error'>('idle');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [firstBloodBanner, setFirstBloodBanner] = useState<{ title: string; points: number } | null>(null);
  const [unlockingHintIdx, setUnlockingHintIdx] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'brief' | 'ecosystem' | 'guide' | 'solvers' | 'history'>('brief');

  const loadDetail = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ challenge: ChallengeDetailData }>(`/api/ctf/${challengeId}`);
      setDetail(res.challenge);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load challenge details.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, challengeId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleUnlockHint = async (hintIndex: number) => {
    if (!user) {
      notify({ title: 'Sign in required', description: 'Sign in to unlock progressive hints.', variant: 'info' });
      return;
    }
    setUnlockingHintIdx(hintIndex);
    try {
      const res = await apiFetch<{
        hint: ProgressiveHint;
        totalHintPenalty: number;
        netPotentialPoints: number;
      }>(`/api/ctf/${challengeId}/hints/${hintIndex}/unlock`, { method: 'POST' });
      setDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          myUnlockedHintPenalty: res.totalHintPenalty,
          netPotentialPoints: res.netPotentialPoints,
          progressiveHints: prev.progressiveHints.map((h) =>
            h.index === hintIndex ? res.hint : h,
          ),
        };
      });
      notify({
        title: `Hint #${hintIndex + 1} unlocked`,
        description:
          res.hint.penaltyPoints > 0
            ? `-${res.hint.penaltyPoints} pt solve penalty applied.`
            : 'No point penalty.',
        variant: 'info',
      });
    } catch (err) {
      notify({
        title: 'Hint unlock failed',
        description: err instanceof Error ? err.message : 'Failed to unlock hint.',
        variant: 'error',
      });
    } finally {
      setUnlockingHintIdx(null);
    }
  };

  const handleSubmitFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setSubmitState('error');
      setFeedbackMsg('Please sign in first to submit flags and earn CTF points.');
      return;
    }
    const trimmed = flagInput.trim();
    if (!trimmed) {
      setSubmitState('error');
      setFeedbackMsg('Enter a flag before submitting.');
      return;
    }
    setSubmitting(true);
    setSubmitState('idle');
    setFeedbackMsg(null);
    try {
      const res = await apiFetch<{
        correct: boolean;
        pointsAwarded: number;
        hintPenaltyDeducted?: number;
        isFirstBlood?: boolean;
        explanation?: string;
      }>(`/api/ctf/${challengeId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ flag: trimmed }),
      });
      setSubmitState('success');
      const penaltyNote =
        res.hintPenaltyDeducted && res.hintPenaltyDeducted > 0
          ? ` (after -${res.hintPenaltyDeducted} hint penalty)`
          : '';
      setFeedbackMsg(`Correct flag verified! +${res.pointsAwarded} pts awarded${penaltyNote}.`);
      setFlagInput('');
      if (res.isFirstBlood && detail) {
        setFirstBloodBanner({ title: detail.title, points: res.pointsAwarded });
        notify({
          title: 'First Blood Secured!',
          description: `+${res.pointsAwarded} pts on ${detail.title}`,
          variant: 'success',
        });
      } else {
        notify({
          title: 'Challenge Solved!',
          description: `+${res.pointsAwarded} pts awarded.`,
          variant: 'success',
        });
      }
      await Promise.all([loadDetail(), refreshProfile()]);
      onSolved();
    } catch (err) {
      setSubmitState('error');
      setFeedbackMsg(err instanceof Error ? err.message : 'Incorrect flag. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const workspaceCard = (
      <div
        data-testid="ctf-challenge-workspace"
        className={
          inline
            ? 'flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface'
            : 'kali-modal-enter relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface shadow-2xl'
        }
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset px-5 py-4">
          <div className="min-w-0 space-y-1.5 flex-1">
            {inline ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-kali-muted hover:text-emerald-700 dark:hover:text-kali-accent mb-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to CTF Challenges
              </button>
            ) : null}
            {loading ? (
              <div className="space-y-2">
                <SkeletonBlock className="h-5 w-56" />
                <SkeletonBlock className="h-3.5 w-40" />
              </div>
            ) : detail ? (
              <>
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-kali-muted">
                  <span className="font-semibold text-kali-accent">
                    {mapToCoreCtfCategory(detail.normalizedCategory || detail.category)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <DifficultyMeter difficulty={normalizeDifficultyTier(detail.difficulty)} compact />
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3 w-3" /> ~{detail.estimatedMinutes} min
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3 w-3" /> {detail.solveCount} solves
                  </span>
                </div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-kali-text flex flex-wrap items-center gap-2">
                  <span>{detail.title}</span>
                  {detail.solved ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-kali-accent">
                      <CheckCircle2 className="h-4 w-4" /> Solved
                    </span>
                  ) : null}
                </h2>
              </>
            ) : (
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-kali-text">
                Challenge Details
              </h2>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {onOpenTerminal ? (
              <button
                type="button"
                data-testid="challenge-open-terminal"
                onClick={onOpenTerminal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-3 py-2 text-xs font-semibold text-slate-800 dark:text-kali-text hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-kali-accent transition-colors whitespace-nowrap min-h-[40px]"
              >
                <Terminal className="h-3.5 w-3.5 shrink-0" />
                Open Terminal
              </button>
            ) : null}
            {detail ? (
              <div className="text-right pl-1">
                <div className="font-mono text-base sm:text-lg font-bold tabular-nums text-emerald-800 dark:text-kali-accent">
                  +{detail.netPotentialPoints} XP
                </div>
                {detail.myUnlockedHintPenalty > 0 ? (
                  <div className="font-mono text-[11px] text-amber-700 dark:text-amber-300 tabular-nums">
                    -{detail.myUnlockedHintPenalty} hint penalty
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-kali-muted">
                    {detail.scoringMode === 'dynamic' ? 'Dynamic reward' : 'Static reward'}
                  </div>
                )}
              </div>
            ) : null}
            {!inline ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close challenge workspace"
                className="rounded-lg border border-slate-200 dark:border-kali-border p-2 text-slate-600 dark:text-kali-muted hover:bg-slate-100 dark:hover:bg-kali-elevated min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        {detail ? (
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-kali-border px-5 pt-2 bg-white dark:bg-kali-surface">
            {[
              { id: 'brief' as const, label: 'Briefing & Flag' },
              { id: 'ecosystem' as const, label: 'Stages & Mastery' },
              { id: 'guide' as const, label: 'CTF Guide' },
              { id: 'solvers' as const, label: `Solvers (${detail.recentSolvers.length})` },
              { id: 'history' as const, label: `My Attempts (${detail.submissionHistory.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`border-b-2 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'border-emerald-600 dark:border-kali-accent text-emerald-800 dark:text-kali-accent'
                    : 'border-transparent text-slate-600 dark:text-kali-muted hover:text-slate-900 dark:hover:text-kali-text'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : null}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          ) : loading || !detail ? (
            <div className="space-y-4">
              <SkeletonBlock className="h-24 w-full" />
              <SkeletonBlock className="h-16 w-full" />
              <SkeletonBlock className="h-28 w-full" />
            </div>
          ) : activeTab === 'brief' ? (
            <>
              {firstBloodBanner ? (
                <FirstBloodCelebration
                  challengeTitle={firstBloodBanner.title}
                  pointsAwarded={firstBloodBanner.points}
                  onDismiss={() => setFirstBloodBanner(null)}
                />
              ) : null}

              {/* First Blood Attribution */}
              {detail.firstBlood ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <Flame className="h-3.5 w-3.5" />
                    First Blood: {detail.firstBlood.username}
                  </span>
                  <span className="font-mono text-slate-600 dark:text-kali-muted tabular-nums">
                    {new Date(detail.firstBlood.solvedAt).toLocaleString()}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-4 py-2.5 text-xs text-emerald-800 dark:text-kali-accent font-medium">
                  <Flame className="h-3.5 w-3.5" />
                  First Blood is still unclaimed on this challenge.
                </div>
              )}

              {/* At-a-glance orientation bar for beginners and fast scanning */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-kali-border bg-kali-inset/60 p-3.5 text-xs">
                <div>
                  <div className="text-[11px] text-kali-muted">Difficulty</div>
                  <div className="mt-1">
                    <DifficultyMeter difficulty={normalizeDifficultyTier(detail.difficulty)} compact />
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-kali-muted">Estimated time</div>
                  <div className="mt-1 font-mono font-medium text-kali-text tabular-nums">
                    ~{detail.estimatedMinutes} min
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-kali-muted">Hints available</div>
                  <div className="mt-1 font-mono font-medium text-kali-text tabular-nums">
                    {detail.progressiveHints.filter((h) => h.unlocked).length}/{detail.progressiveHints.length} unlocked
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-kali-muted">Status</div>
                  <div className={`mt-1 font-semibold ${detail.solved ? 'text-kali-accent' : 'text-kali-text'}`}>
                    {detail.solved ? 'Solved' : 'In progress'}
                  </div>
                </div>
              </div>

              {/* 01 — Challenge Description & Objectives */}
              <div className="space-y-3 rounded-xl border border-kali-border bg-kali-surface p-4 sm:p-5">
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-kali-text">
                  <span className="font-mono text-xs text-kali-accent">01</span>
                  Instructions &amp; Goal
                </h3>
                <SafeRichText
                  content={detail.description}
                  className="text-sm leading-relaxed text-slate-800 dark:text-kali-text space-y-2"
                />

                {detail.learningObjectives && detail.learningObjectives.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset p-4">
                    <div className="text-xs font-semibold text-slate-700 dark:text-kali-text mb-2">
                      Key Techniques &amp; Learning Objectives
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-kali-muted">
                      {detail.learningObjectives.map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              {/* 02 — Environment / Target & Downloadable Attachment */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-kali-border bg-kali-inset/50 p-4 space-y-2">
                  <div className="flex items-center gap-2 font-display text-xs font-semibold text-kali-text">
                    <span className="font-mono text-kali-accent">02</span>
                    <Server className="h-3.5 w-3.5 text-kali-secondary" />
                    <span>
                      Evidence &amp; <TermTooltip termId="dynamic-instance">Environment</TermTooltip>
                    </span>
                  </div>
                  <p className="text-xs text-kali-muted leading-relaxed">
                    {detail.targetEnvironment.statusMessage}
                  </p>
                  {detail.attachmentName ? (
                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={downloadingId === detail.id}
                        onClick={() => onDownloadArtifact(detail.id, detail.attachmentName!)}
                        className="kali-btn-press inline-flex items-center gap-2 rounded-lg border border-cyan-600/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-900 dark:text-kali-secondary hover:bg-cyan-500/20 disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === detail.id
                          ? 'Downloading file...'
                          : `Download ${detail.attachmentName}`}
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Scoring Breakdown */}
                <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-kali-text">
                    <Award className="h-4 w-4 text-emerald-700 dark:text-kali-accent" />
                    <span>Scoring Breakdown</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
                    <dt className="text-slate-600 dark:text-kali-muted">Base Value</dt>
                    <dd className="text-right font-mono font-semibold tabular-nums">{detail.scoringPreview.basePoints} pts</dd>
                    <dt className="text-slate-600 dark:text-kali-muted">Current Value</dt>
                    <dd className="text-right font-mono font-semibold tabular-nums">{detail.scoringPreview.currentPoints} pts</dd>
                    <dt className="text-slate-600 dark:text-kali-muted">After Next Solve</dt>
                    <dd className="text-right font-mono tabular-nums text-slate-600 dark:text-kali-muted">
                      {detail.scoringPreview.nextSolvePoints} pts
                    </dd>
                    <dt className="text-slate-600 dark:text-kali-muted">Your Net Award</dt>
                    <dd className="text-right font-mono font-bold tabular-nums text-emerald-800 dark:text-kali-accent">
                      {detail.netPotentialPoints} pts
                    </dd>
                  </dl>
                </div>
              </div>

              {/* Progressive Hint Unlock System */}
              {detail.progressiveHints.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-kali-text">
                      <span className="font-mono text-xs text-kali-accent">03</span>
                      <HelpCircle className="h-3.5 w-3.5 text-kali-muted" />
                      Progressive Hints ({detail.progressiveHints.filter((h) => h.unlocked).length}/
                      {detail.progressiveHints.length})
                    </h3>
                    <span className="text-[11px] text-kali-muted">
                      Unlocking hints reduces solve points (25% minimum floor)
                    </span>
                  </div>
                  <div className="space-y-2">
                    {detail.progressiveHints.map((hint) => (
                      <div
                        key={hint.index}
                        className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset px-4 py-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-kali-text">
                            {hint.unlocked ? (
                              <Unlock className="h-3.5 w-3.5 text-emerald-600 dark:text-kali-accent" />
                            ) : (
                              <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            )}
                            Hint #{hint.index + 1}
                          </span>
                          {!hint.unlocked ? (
                            <button
                              type="button"
                              disabled={unlockingHintIdx === hint.index}
                              onClick={() => void handleUnlockHint(hint.index)}
                              className="kali-btn-press rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-1 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-500/20 disabled:opacity-60"
                            >
                              {unlockingHintIdx === hint.index
                                ? 'Unlocking...'
                                : hint.penaltyPoints > 0
                                  ? `Unlock (-${hint.penaltyPoints} pts)`
                                  : 'Unlock Free'}
                            </button>
                          ) : (
                            <span className="font-mono text-[11px] text-slate-500 dark:text-kali-muted">
                              {hint.unlockedByAdmin
                                ? 'Admin Unlocked (0 pt penalty)'
                                : hint.penaltyPoints > 0
                                  ? `-${hint.penaltyPoints} pts applied`
                                  : 'Unlocked'}
                            </span>
                          )}
                        </div>
                        {hint.unlocked && hint.text ? (
                          <p className="kali-expand-enter mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                            {hint.text}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Flag Submission Form */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  submitState === 'success'
                    ? 'kali-flag-success border-emerald-500/50 bg-emerald-500/10'
                    : submitState === 'error'
                      ? 'kali-flag-shake border-rose-500/45 bg-rose-500/8'
                      : 'border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`modal-flag-${detail.id}`}
                    className="flex items-center gap-2 font-display text-sm font-semibold text-kali-text"
                  >
                    <span className="font-mono text-xs text-kali-accent">04</span>
                    <Flag className="h-3.5 w-3.5 text-kali-accent" />
                    <span>
                      Submit <TermTooltip termId="flag">Flag</TermTooltip>
                    </span>
                  </label>
                  <span className="font-mono text-[11px] text-kali-muted">
                    Format: {detail.flagFormat}
                  </span>
                </div>

                {detail.solved ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-kali-accent">
                      <ShieldCheck className="h-4 w-4" />
                      Challenge Verified &amp; Completed
                    </div>
                    {detail.explanationAfterSolve ? (
                      <div className="rounded-lg border border-emerald-500/30 bg-white dark:bg-kali-surface p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        <div className="font-semibold text-emerald-800 dark:text-kali-accent mb-1">
                          Official Post-Solve Debrief
                        </div>
                        {detail.explanationAfterSolve}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <form onSubmit={handleSubmitFlag} className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id={`modal-flag-${detail.id}`}
                      type="text"
                      value={flagInput}
                      onChange={(e) => setFlagInput(e.target.value)}
                      placeholder={detail.flagFormat || 'KALI3977{...}'}
                      autoComplete="off"
                      spellCheck={false}
                      className="flex-1 rounded-lg border border-slate-300 dark:border-kali-border bg-white dark:bg-kali-surface px-3.5 py-2.5 font-mono text-sm text-slate-900 dark:text-kali-text placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="kali-btn-press inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 dark:bg-kali-accent px-5 py-2.5 text-sm font-semibold text-white dark:text-kali-accent-ink hover:bg-emerald-500 dark:hover:bg-kali-accent-hover disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <Send className="h-4 w-4" />
                      {submitting ? 'Verifying...' : 'Verify Flag'}
                    </button>
                  </form>
                )}

                {feedbackMsg ? (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`flex items-center gap-1.5 text-xs font-medium ${
                      submitState === 'success'
                        ? 'text-emerald-800 dark:text-kali-accent'
                        : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {submitState === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{feedbackMsg}</span>
                  </p>
                ) : null}
              </div>

              {/* Related Learning Resources */}
              {(detail.relatedBookTitle || detail.relatedCourseSlug || detail.referenceUrl) ? (
                <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-kali-text">
                    <BookOpen className="h-3.5 w-3.5 text-cyan-700 dark:text-kali-secondary" />
                    Related Learning Resources
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-kali-muted">
                    {detail.relatedBookTitle ? (
                      <span>Recommended Book: <strong className="text-slate-900 dark:text-kali-text">{detail.relatedBookTitle}</strong></span>
                    ) : null}
                    {detail.relatedCourseSlug ? (
                      <span>Academy Track: <code className="text-emerald-700 dark:text-kali-accent">{detail.relatedCourseSlug}</code></span>
                    ) : null}
                    {detail.referenceUrl && isSafeExternalUrl(detail.referenceUrl) ? (
                      <a
                        href={detail.referenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-cyan-700 dark:text-kali-secondary hover:underline"
                      >
                        External Reference <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : activeTab === 'ecosystem' ? (
            <CtfEcosystemPanel
              challengeId={challengeId}
              onMasteryChanged={() => {
                void loadDetail();
                onSolved();
              }}
            />
          ) : activeTab === 'guide' ? (
            <CtfGuidePanel challengeId={challengeId} />
          ) : activeTab === 'solvers' ? (
            <div className="space-y-3">
              <div className="text-xs text-slate-600 dark:text-kali-muted">
                Chronological verified solvers for {detail.title}. First Blood marks the earliest valid submission.
              </div>
              {detail.recentSolvers.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-kali-border p-8 text-center text-sm text-slate-600 dark:text-kali-muted">
                  No verified solves yet. Be the first operator to claim First Blood.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-kali-border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset text-slate-600 dark:text-kali-muted">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">#</th>
                        <th className="px-4 py-2.5 font-semibold">Operator</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Points</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Solved At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                      {detail.recentSolvers.map((s) => (
                        <tr key={`${s.userId}-${s.rank}`} className="hover:bg-slate-50 dark:hover:bg-kali-elevated/30">
                          <td className="px-4 py-2.5 font-mono tabular-nums">{s.rank}</td>
                          <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-kali-text">
                            <span className="inline-flex items-center gap-2">
                              <span>{s.username}</span>
                              {s.isFirstBlood ? (
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                  <Flame className="h-3 w-3" /> First Blood
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-800 dark:text-kali-accent tabular-nums">
                            +{s.pointsAwarded}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-500 dark:text-kali-muted tabular-nums">
                            {new Date(s.solvedAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs text-slate-600 dark:text-kali-muted">
                Your server-verified flag submission log for this challenge (flags are masked server-side).
              </div>
              {detail.submissionHistory.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-kali-border p-8 text-center text-sm text-slate-600 dark:text-kali-muted">
                  No flag attempts recorded yet for this challenge.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-kali-border rounded-xl border border-slate-200 dark:border-kali-border">
                  {detail.submissionHistory.map((sub) => (
                    <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-semibold ${
                            sub.isCorrect
                              ? 'text-emerald-700 dark:text-kali-accent'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {sub.isCorrect ? 'VERIFIED' : 'INCORRECT'}
                        </span>
                        <code className="text-slate-600 dark:text-kali-muted">{sub.submittedFlagMasked}</code>
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums text-slate-500 dark:text-kali-muted">
                        {sub.isCorrect ? (
                          <span className="font-semibold text-emerald-700 dark:text-kali-accent">
                            +{sub.pointsAwarded} pts
                          </span>
                        ) : null}
                        <span>{new Date(sub.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
  );

  if (inline) {
    return workspaceCard;
  }

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={detail ? `Challenge ${detail.title}` : 'Challenge Workspace'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {workspaceCard}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
