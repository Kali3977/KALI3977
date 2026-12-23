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
    'inline-flex items-center gap-1 sm:gap-1.5 rounded-[2px] border px-1.5 sm:px-2.5 py-1 sm:py-1.5 font-mono text-[11px] font-medium whitespace-nowrap shrink-0 tabular-nums min-h-[34px] sm:min-h-[36px] transition-colors ' +
    (hiddenPublicly
      ? 'border-kali-border-strong bg-kali-elevated text-kali-muted'
      : 'border-kali-border bg-kali-surface text-kali-text');

  const iconClasses =
    'h-3.5 w-3.5 shrink-0 ' +
    (hiddenPublicly ? 'text-kali-muted' : 'text-kali-accent');

  const labelContent = (
    <>
      <span className="font-semibold">{onlineCount}</span>
      <span className="hidden sm:inline uppercase tracking-[0.06em] text-[10px] text-kali-muted">Active</span>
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
        className={`${sharedClasses} hover:border-kali-accent/60 hover:bg-kali-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kali-accent cursor-pointer`}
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
