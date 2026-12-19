import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Lightbulb,
  Send,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface CtfGuideStatus {
  enabled: boolean;
  aiConfigured: boolean;
  allowExternalAiNotice: boolean;
  maxHintLevel: number;
  enabledModes: string[];
  hintLevels: Record<string, { title: string; focus: string }>;
  externalAiPolicy: string;
}

interface CtfGuidePanelProps {
  challengeId: number;
}

const MODE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'concept', label: 'Explain Concept' },
  { value: 'vulnerability', label: 'Explain Vulnerability' },
  { value: 'tools', label: 'Recommend Tools' },
  { value: 'command_syntax', label: 'Command Syntax' },
  { value: 'error_analysis', label: 'Interpret Error' },
  { value: 'terminal_output', label: 'Analyze Terminal Output' },
  { value: 'network_behavior', label: 'Network Behavior' },
  { value: 'log_evidence', label: 'Investigate Logs / Evidence' },
  { value: 'next_step', label: 'What to Check Next' },
  { value: 'failed_approach', label: 'Why Approach Failed' },
];

export const CtfGuidePanel: React.FC<CtfGuidePanelProps> = ({ challengeId }) => {
  const { user, apiFetch } = useAuth();
  const [status, setStatus] = useState<CtfGuideStatus | null>(null);
  const [mode, setMode] = useState('concept');
  const [question, setQuestion] = useState('');
  const [commandOutput, setCommandOutput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState<{ text: string; injectionNotice: string | null; redactedCount: number } | null>(null);
  const [askError, setAskError] = useState<string | null>(null);

  const [viewedHints, setViewedHints] = useState<Record<number, { label: string; text: string }>>({});
  const [loadingHintLevel, setLoadingHintLevel] = useState<number | null>(null);
  const [hintError, setHintError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<CtfGuideStatus>('/api/ctf-guide/status')
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        if (active) setStatus(null);
      });
    return () => {
      active = false;
    };
  }, [apiFetch]);

  const handleFetchHint = async (level: number) => {
    if (!user) {
      setHintError('Sign in to access progressive CTF Guide hints.');
      return;
    }
    setLoadingHintLevel(level);
    setHintError(null);
    try {
      const res = await apiFetch<{ hint: { level: number; label: string; text: string } }>(
        `/api/ctf-guide/challenges/${challengeId}/hint/${level}`,
      );
      setViewedHints((prev) => ({
        ...prev,
        [level]: { label: res.hint.label, text: res.hint.text },
      }));
    } catch (err) {
      setHintError(err instanceof Error ? err.message : 'Unable to load hint.');
    } finally {
      setLoadingHintLevel(null);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAskError('Sign in to ask the Kali3977 CTF Guide.');
      return;
    }
    if (question.trim().length < 4) {
      setAskError('Enter a short technical question (at least 4 characters).');
      return;
    }
    setAsking(true);
    setAskError(null);
    setReply(null);
    try {
      const res = await apiFetch<{
        reply: string;
        injectionNotice: string | null;
        redactedCount: number;
      }>('/api/ctf-guide/ask', {
        method: 'POST',
        body: JSON.stringify({
          challengeId,
          mode,
          question: question.trim(),
          safeCommandOutput: commandOutput.trim() || undefined,
          errorMessage: errorMessage.trim() || undefined,
          previousHintLevels: Object.keys(viewedHints).map(Number),
        }),
      });
      setReply({
        text: res.reply,
        injectionNotice: res.injectionNotice,
        redactedCount: res.redactedCount,
      });
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to get guidance right now.');
    } finally {
      setAsking(false);
    }
  };

  const availableModes = status
    ? MODE_OPTIONS.filter((m) => status.enabledModes.includes(m.value))
    : MODE_OPTIONS;

  return (
    <div className="space-y-4" data-testid="ctf-guide-panel">
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-inset p-4 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-kali-text">
            <Compass className="h-4 w-4 text-cyan-700 dark:text-kali-secondary" />
            Kali3977 CTF Guide
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-kali-accent">
            <Shield className="h-3.5 w-3.5" />
            No flags or solutions exposed
          </span>
        </div>
        <p className="text-xs text-slate-600 dark:text-kali-muted leading-relaxed">
          {status?.externalAiPolicy ||
            'External AI tools (ChatGPT, Claude, Gemini) are permitted for learning. This guide teaches investigation methodology and never receives hidden flags, secrets, or unpublished solutions.'}
        </p>
        {status && !status.enabled ? (
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300 pt-1">
            The CTF Guide is currently paused by administrators.
          </p>
        ) : null}
        {status && status.enabled && !status.aiConfigured ? (
          <p className="text-xs text-slate-600 dark:text-kali-muted pt-1">
            Structured 5-level hints are active below. Live conversational guidance is unavailable until the server AI service is configured.
          </p>
        ) : null}
      </div>

      {/* 5-Level Progressive Hints */}
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset p-4 space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-kali-text">
          <Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          5-Level Progressive Methodology Hints
        </div>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((level) => {
            const disabled = Boolean(status && (!status.enabled || level > status.maxHintLevel));
            const active = Boolean(viewedHints[level]);
            return (
              <button
                key={level}
                type="button"
                disabled={disabled || loadingHintLevel === level}
                onClick={() => void handleFetchHint(level)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  active
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-kali-accent'
                    : 'border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface text-slate-700 dark:text-kali-text hover:border-cyan-500/60'
                }`}
              >
                {loadingHintLevel === level ? `Loading L${level}...` : `Level ${level}`}
              </button>
            );
          })}
        </div>
        {hintError ? (
          <p className="text-xs text-rose-600 dark:text-rose-400">{hintError}</p>
        ) : null}
        {Object.keys(viewedHints).length > 0 ? (
          <div className="space-y-2 pt-1">
            {Object.entries(viewedHints)
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([lvl, h]) => (
                <div
                  key={lvl}
                  className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface p-3 text-xs space-y-1"
                >
                  <div className="font-semibold text-slate-800 dark:text-kali-text">{h.label}</div>
                  <p className="leading-relaxed text-slate-600 dark:text-slate-200">{h.text}</p>
                </div>
              ))}
          </div>
        ) : null}
      </div>

      {/* Focused Technical Question Form */}
      <form
        onSubmit={handleAsk}
        className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-inset p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`guide-mode-${challengeId}`} className="text-xs font-semibold text-slate-800 dark:text-kali-text">
            Ask a Technical Question
          </label>
          <select
            id={`guide-mode-${challengeId}`}
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-2.5 py-1.5 text-xs text-slate-800 dark:text-kali-text"
          >
            {availableModes.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={3}
          maxLength={1200}
          placeholder="Describe what you tried, what concept is unclear, or what hypothesis you want to verify..."
          className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-kali-text placeholder:text-slate-400"
        />

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label htmlFor={`guide-out-${challengeId}`} className="block text-[11px] font-medium text-slate-600 dark:text-kali-muted mb-1">
              Relevant command output (optional)
            </label>
            <textarea
              id={`guide-out-${challengeId}`}
              value={commandOutput}
              onChange={(e) => setCommandOutput(e.target.value)}
              rows={2}
              maxLength={1800}
              placeholder="Paste a short safe snippet (treated as untrusted data)"
              className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-2.5 py-1.5 font-mono text-[11px] text-slate-800 dark:text-kali-text placeholder:text-slate-400"
            />
          </div>
          <div>
            <label htmlFor={`guide-err-${challengeId}`} className="block text-[11px] font-medium text-slate-600 dark:text-kali-muted mb-1">
              Error message (optional)
            </label>
            <textarea
              id={`guide-err-${challengeId}`}
              value={errorMessage}
              onChange={(e) => setErrorMessage(e.target.value)}
              rows={2}
              maxLength={600}
              placeholder="e.g. jq: parse error, 403 Forbidden..."
              className="w-full rounded-lg border border-slate-300 dark:border-kali-border bg-slate-50 dark:bg-kali-surface px-2.5 py-1.5 font-mono text-[11px] text-slate-800 dark:text-kali-text placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={asking || Boolean(status && !status.enabled)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-kali-secondary px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {asking ? 'Analyzing...' : 'Get Guidance'}
          </button>
        </div>

        {askError ? (
          <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{askError}</span>
          </p>
        ) : null}

        {reply ? (
          <div className="rounded-lg border border-cyan-600/30 bg-cyan-500/5 p-3 text-xs space-y-2">
            {reply.injectionNotice ? (
              <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                {reply.injectionNotice}
              </p>
            ) : null}
            <div className="whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-100">
              {reply.text}
            </div>
            {reply.redactedCount > 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-kali-muted">
                {reply.redactedCount} flag/secret-shaped pattern(s) were automatically redacted.
              </p>
            ) : null}
          </div>
        ) : null}
      </form>
    </div>
  );
};
