import React from 'react';

export interface DifficultyMeterProps {
  difficulty: string;
  compact?: boolean;
  className?: string;
}

function getDifficultySpec(raw: string): { level: 1 | 2 | 3 | 4; label: string; toneClass: string } {
  const norm = raw.trim().toLowerCase();
  if (norm.includes('expert') || norm.includes('extreme') || norm.includes('insane') || norm.includes('master')) {
    return {
      level: 4,
      label: raw || 'Expert',
      toneClass: 'bg-kali-text',
    };
  }
  if (norm.includes('advanced') || norm.includes('hard')) {
    return {
      level: 3,
      label: raw || 'Advanced',
      toneClass: 'bg-kali-text/80',
    };
  }
  if (norm.includes('intermediate') || norm.includes('medium')) {
    return {
      level: 2,
      label: raw || 'Intermediate',
      toneClass: 'bg-kali-accent',
    };
  }
  return {
    level: 1,
    label: raw || 'Beginner',
    toneClass: 'bg-kali-accent',
  };
}

/**
 * Minimal geometric 4-bar difficulty indicator always paired with an explicit text label
 * (accessible — never relies on color alone).
 */
export const DifficultyMeter: React.FC<DifficultyMeterProps> = ({
  difficulty,
  compact = false,
  className = '',
}) => {
  const spec = getDifficultySpec(difficulty);

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`}
      aria-label={`Difficulty: ${spec.label} (${spec.level} of 4)`}
    >
      <span className="inline-flex items-end gap-[2px]" aria-hidden="true">
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            className={`w-[3px] rounded-[1px] transition-colors ${
              bar === 1 ? 'h-[6px]' : bar === 2 ? 'h-[8px]' : bar === 3 ? 'h-[10px]' : 'h-[12px]'
            } ${bar <= spec.level ? spec.toneClass : 'bg-slate-300/80 dark:bg-kali-border-strong'}`}
          />
        ))}
      </span>
      <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-medium text-kali-muted`}>
        {spec.label}
      </span>
    </span>
  );
};
