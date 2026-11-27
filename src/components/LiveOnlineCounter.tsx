import React from 'react';
import { EyeOff } from 'lucide-react';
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
  const labelText = `${onlineCount} Online`;
  const ariaLabel = hiddenPublicly
    ? `${onlineCount} players online (public counter hidden; visible to admins only)`
    : `${onlineCount} players currently online`;

  const sharedClasses =
    'inline-flex items-center gap-1.5 rounded-full border px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors ' +
    (hiddenPublicly
      ? 'border-amber-600/35 bg-amber-50 text-amber-950 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-200'
      : 'border-emerald-600/30 bg-emerald-50 text-emerald-950 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-emerald-200');

  const dotClasses =
    'h-2 w-2 rounded-full shrink-0 ' +
    (hiddenPublicly
      ? 'bg-amber-600 dark:bg-amber-400'
      : 'bg-emerald-600 dark:bg-emerald-400');

  if (isAdmin && onAdminClick) {
    return (
      <button
        type="button"
        onClick={onAdminClick}
        data-testid="live-online-counter"
        aria-label={ariaLabel}
        title={
          hiddenPublicly
            ? 'Public online counter is OFF (admins only) — click to open Live Online Players'
            : `${onlineCount} unique players online — click to open Live Online Players`
        }
        className={`${sharedClasses} min-h-[34px] sm:min-h-[38px] hover:border-emerald-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500`}
      >
        <span className={dotClasses} aria-hidden="true" />
        <span>{labelText}</span>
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
      <span className={dotClasses} aria-hidden="true" />
      <span>{labelText}</span>
    </div>
  );
};
