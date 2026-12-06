import React from 'react';
import { BarChart3, ChevronRight, Flame, ShieldCheck, Trophy } from 'lucide-react';
import { calculateLevelFromXp } from '../../lib/domain/arena';

interface ProgressAnalyticsSummaryCardProps {
  isDark: boolean;
  authenticated: boolean;
  displayName: string;
  xp: number;
  ctfPoints: number;
  dailyStreak: number;
  onOpenAnalytics: () => void;
  onSignIn?: () => void;
}

export const ProgressAnalyticsSummaryCard: React.FC<ProgressAnalyticsSummaryCardProps> = ({
  isDark,
  authenticated,
  displayName,
  xp,
  ctfPoints,
  dailyStreak,
  onOpenAnalytics,
  onSignIn,
}) => {
  const levelInfo = calculateLevelFromXp(xp);

  return (
    <div
      className={`rounded-2xl border p-5 sm:p-6 transition ${
        isDark
          ? 'bg-[#0f1c18] border-[#1f342d] text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-500">
            <BarChart3 className="w-4 h-4" />
            <span>3D Progress & Analytics</span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold tracking-tight">
            {authenticated
              ? `${displayName} · Level ${levelInfo.level}`
              : 'Interactive 3D Progress Analytics'}
          </h3>
          <p className={`text-xs sm:text-sm max-w-xl ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {authenticated
              ? 'Inspect your server-verified XP curve, 10-domain skill radar, lab completions, CTF accuracy, and study streak in interactive 3D.'
              : 'Sign in to measure your verified XP, skills, labs, and CTF solves across 8 interactive 3D visualizations.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!authenticated && onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                isDark
                  ? 'border-[#233a32] text-slate-200 hover:border-emerald-500/60'
                  : 'border-slate-300 text-slate-700 hover:border-emerald-500'
              }`}
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
          >
            <span>Open 3D Analytics</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {authenticated && (
        <div className="mt-4 pt-4 border-t border-emerald-500/15 grid grid-cols-3 gap-3">
          <div
            className={`rounded-xl border p-3 ${
              isDark ? 'bg-[#0a1310] border-[#1c3029]' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-500">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Verified XP</span>
            </div>
            <div className="mt-1 text-base font-bold font-mono">{xp.toLocaleString()}</div>
          </div>

          <div
            className={`rounded-xl border p-3 ${
              isDark ? 'bg-[#0a1310] border-[#1c3029]' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-500">
              <Trophy className="w-3.5 h-3.5" />
              <span>CTF Points</span>
            </div>
            <div className="mt-1 text-base font-bold font-mono">{ctfPoints.toLocaleString()}</div>
          </div>

          <div
            className={`rounded-xl border p-3 ${
              isDark ? 'bg-[#0a1310] border-[#1c3029]' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-500">
              <Flame className="w-3.5 h-3.5" />
              <span>Active Streak</span>
            </div>
            <div className="mt-1 text-base font-bold font-mono">{dailyStreak}d</div>
          </div>
        </div>
      )}
    </div>
  );
};
