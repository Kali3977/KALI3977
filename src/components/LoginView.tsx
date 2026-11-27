import React from 'react';
import { ArrowRight, CheckCircle2, Loader2, Lock, ShieldCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from './BrandMark';
import type { NavSection } from '../types/kali';

interface LoginViewProps {
  redirectedFrom: NavSection | null;
  loggedOutNotice: boolean;
  onContinuePublic: () => void;
}

const SECTION_LABELS: Partial<Record<NavSection, string>> = {
  profile: 'My Profile & Progress',
  notifications: 'Notifications',
  settings: 'Account Settings',
  admin: 'Admin Panel',
};

export const LoginView: React.FC<LoginViewProps> = ({
  redirectedFrom,
  loggedOutNotice,
  onContinuePublic,
}) => {
  const {
    authPending,
    authSlow,
    authError,
    canRetryWithPopup,
    canRetryWithRedirect,
    clearAuthError,
    cancelPendingSignIn,
    loginWithGoogle,
  } = useAuth();

  const redirectedLabel = redirectedFrom ? SECTION_LABELS[redirectedFrom] || redirectedFrom : null;

  return (
    <div className="mx-auto max-w-lg py-6 sm:py-12">
      <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <BrandMark size={26} />
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Access
          </span>
        </div>

        <div className="mt-6">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Sign in to KALI3977
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Authenticate with your KALI3977 account to access your saved progress, CYBER WAR competition
            registrations, notifications, security settings, and role-based workspaces.
          </p>
        </div>

        {loggedOutNotice && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              You have been securely logged out. Your session tokens and local authentication state have been cleared.
            </span>
          </div>
        )}

        {redirectedLabel && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-900 dark:text-amber-200"
          >
            <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              Sign in required to access <strong>{redirectedLabel}</strong>. Protected pages cannot be opened while logged out.
            </span>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-800 dark:text-rose-200 space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{authError}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canRetryWithPopup && (
                <button
                  type="button"
                  disabled={authPending}
                  onClick={() => void loginWithGoogle('popup')}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60 min-h-[36px]"
                >
                  Retry Sign-In
                </button>
              )}
              {canRetryWithRedirect && (
                <button
                  type="button"
                  disabled={authPending}
                  onClick={() => void loginWithGoogle('redirect')}
                  className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-800 dark:text-rose-200 hover:bg-rose-500/15 disabled:opacity-60 min-h-[36px]"
                >
                  Use Redirect Sign-In
                </button>
              )}
              <button
                type="button"
                onClick={clearAuthError}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline min-h-[36px]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {authPending && authSlow && (
          <div
            role="status"
            className="mt-5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-3 text-xs text-cyan-900 dark:text-cyan-200"
          >
            <span>
              Waiting for Google Sign-In window... If the popup was closed or hidden, you can cancel and retry.
            </span>
            <button
              type="button"
              onClick={cancelPendingSignIn}
              className="rounded-lg border border-cyan-500/40 px-3 py-1.5 text-xs font-semibold hover:bg-cyan-500/15 min-h-[36px]"
            >
              Cancel Sign-In
            </button>
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={authPending}
            onClick={() => void loginWithGoogle()}
            className="flex w-full min-h-[44px] items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500 dark:bg-kali-accent dark:text-kali-accent-ink dark:hover:bg-kali-accent-hover transition-colors disabled:opacity-60"
          >
            {authPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In with Google</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onContinuePublic}
            className="flex w-full min-h-[44px] items-center justify-center rounded-xl border border-slate-200 dark:border-kali-border px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-kali-elevated/70 transition-colors"
          >
            Return to Public Home
          </button>
        </div>

        <p className="mt-6 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          Your permanent KALI3977 Player ID and competition progress are preserved securely on the server
          and automatically restored the next time you sign in.
        </p>
      </div>
    </div>
  );
};
