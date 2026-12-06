import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { ProgressAnalyticsSummaryCard } from '../analytics/ProgressAnalyticsSummaryCard';

interface PlayerOperativeShowcaseProps {
  variant: 'dashboard' | 'profile';
  playerXpOverride?: number;
  playerNameOverride?: string;
}

/**
 * Displays the operator's verified progression summary card with a direct launch
 * button into the Interactive 3D Progress & Analytics hub (#analytics).
 */
export const PlayerOperativeShowcase: React.FC<PlayerOperativeShowcaseProps> = ({
  playerXpOverride,
  playerNameOverride,
}) => {
  const { user, theme, loginWithGoogle } = useAuth();
  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  const handleOpenAnalytics = () => {
    if (typeof window !== 'undefined') {
      window.location.hash = '#analytics';
    }
  };

  return (
    <ProgressAnalyticsSummaryCard
      isDark={isDark}
      authenticated={Boolean(user)}
      displayName={playerNameOverride ?? user?.displayName ?? user?.username ?? 'Operator'}
      xp={playerXpOverride ?? user?.xp ?? 0}
      ctfPoints={user?.ctfPoints ?? 0}
      dailyStreak={user?.dailyStreak ?? 0}
      onOpenAnalytics={handleOpenAnalytics}
      onSignIn={!user ? () => void loginWithGoogle() : undefined}
    />
  );
};
