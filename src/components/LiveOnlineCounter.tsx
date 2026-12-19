import React from 'react';
import { EyeOff, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LiveOnlineCounterProps {
  onAdminClick?: () => void;
}

export const LiveOnlineCounter: React.FC<LiveOnlineCounterProps> = ({ onAdminClick }) => {
  const { user, onlineCount, showOnlineCounter, viewerCanSeeOnlineCounter } = useAuth();

  if (!viewerCanSeeOnlineCounter || onlineCount === null) {
    return null;
  }

  const isAdmin = Boolean(user && ['owner', 'event_admin', 'moderator'].includes(user.role));
  const hiddenPublicly = !showOnlineCounter;
  const ariaLabel = hiddenPublicly
    ? `${onlineCount} active ${onlineCount === 1 ? 'player' : 'players'} (public counter hidden; visible to admins only)`
    : `${onlineCount} active ${onlineCount === 1 ? 'player' : 'players'} right now`;

  const sharedClasses =
    'inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border px-1.5 sm:px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums min-h-[38px] transition-colors ' +
    (hiddenPublicly
      ? 'border-amber-500/40 bg-amber-50 text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-200'
      : 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface text-slate-800 dark:text-slate-100');

  const iconClasses =
    'h-3.5 w-3.5 shrink-0 ' +
    (hiddenPublicly
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-kali-accent');

  const labelContent = (
    <>
      <span>{onlineCount}</span>
      <span className="hidden sm:inline">Active</span>
    </>
  );

  if (isAdmin && onAdminClick) {
    return (
      <button
        type="button"
        onClick={onAdminClick}
        data-testid="live-online-counter"
        aria-label={ariaLabel}
        title={
          hiddenPublicly
            ? 'Public active player counter is OFF (admins only) — click to open Live Online Players'
            : `${onlineCount} active ${onlineCount === 1 ? 'player' : 'players'} — click to open Live Online Players`
        }
        className={`${sharedClasses} hover:border-emerald-500/50 hover:bg-slate-50 dark:hover:bg-kali-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500`}
      >
        <Users className={iconClasses} aria-hidden="true" />
        {labelContent}
        {hiddenPublicly && <EyeOff className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      data-testid="live-online-counter"
      title={ariaLabel}
      className={sharedClasses}
    >
      <Users className={iconClasses} aria-hidden="true" />
      {labelContent}
    </div>
  );
};
