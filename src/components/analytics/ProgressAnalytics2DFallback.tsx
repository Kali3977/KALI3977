import React from 'react';
import type {
  AnalyticsNavTarget,
  AnalyticsVizId,
  ProgressAnalyticsPayload,
} from '../../lib/domain/progress-analytics';
import type { AnalyticsInspectItem } from '../../lib/analytics3d/analyticsScenes';

interface ProgressAnalytics2DFallbackProps {
  vizId: AnalyticsVizId;
  data: ProgressAnalyticsPayload;
  isDark: boolean;
  selectedId: string | null;
  onSelectItem: (item: AnalyticsInspectItem) => void;
}

function navLabelFor(target: AnalyticsNavTarget): string {
  switch (target) {
    case 'academy':
      return 'Open Academy';
    case 'books':
      return 'Open Books Library';
    case 'labs':
      return 'Open Cyber Labs';
    case 'ctf':
      return 'Open CTF Arena';
    case 'tournaments':
      return 'View Competitions & Leaderboard';
    case 'learn-kali':
      return 'Open Learn KALI';
    case 'profile':
    default:
      return 'Open Profile & Achievements';
  }
}

export const ProgressAnalytics2DFallback: React.FC<ProgressAnalytics2DFallbackProps> = ({
  vizId,
  data,
  isDark,
  selectedId,
  onSelectItem,
}) => {
  const cardSurface = isDark
    ? 'bg-[#0e1916] border-[#1f332c] text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const trackBg = isDark ? 'bg-[#172823]' : 'bg-slate-100';

  return (
    <div
      data-testid="analytics-2d-fallback"
      data-viz-id={vizId}
      className={`w-full min-h-[380px] sm:min-h-[450px] rounded-xl border p-5 sm:p-6 ${cardSurface}`}
    >
      {vizId === 'overview' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Overall Progress — 2D Metric Bars</h3>
            <span className={`text-xs ${mutedText}`}>{data.rangeLabel}</span>
          </div>
          <div className="space-y-3">
            {data.overview.bars.map((bar) => {
              const id = `overview-${bar.id}`;
              const active = selectedId === id;
              return (
                <button
                  key={bar.id}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      id,
                      label: bar.label,
                      subtitle: 'Overall Progress Metric',
                      primaryValue: `${bar.value.toLocaleString()} ${bar.unit}`,
                      secondaryValue: `Reference scale: ${bar.maxReference.toLocaleString()}`,
                      status: bar.status,
                      explanation: bar.explanation,
                      navTarget: bar.navTarget,
                      navLabel: navLabelFor(bar.navTarget),
                    })
                  }
                  className={`w-full text-left rounded-lg p-3 border transition ${
                    active
                      ? isDark
                        ? 'border-emerald-500 bg-emerald-950/30'
                        : 'border-emerald-600 bg-emerald-50/70'
                      : isDark
                        ? 'border-[#1d312a] hover:border-emerald-700/60'
                        : 'border-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold">{bar.label}</span>
                    <span className="font-mono font-semibold text-emerald-500">
                      {bar.value.toLocaleString()} {bar.unit}
                    </span>
                  </div>
                  <div className={`mt-2 h-2.5 w-full rounded-full overflow-hidden ${trackBg}`}>
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.max(bar.value > 0 ? 4 : 0, Math.round(bar.normalizedHeight * 100))}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {vizId === 'skills' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Cybersecurity Skills — 10-Domain Competency Breakdown</h3>
            <span className={`text-xs ${mutedText}`}>
              Emerald: Verified Activity · Amber: Diagnostic Assessment
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.skills.domains.map((skill) => {
              const id = `skill-${skill.domain}`;
              const active = selectedId === id;
              return (
                <button
                  key={skill.domain}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      id,
                      label: skill.domain,
                      subtitle: 'Cybersecurity Skill Domain',
                      primaryValue: `${skill.measuredScorePct}% Measured`,
                      secondaryValue:
                        skill.diagnosticScorePct !== null
                          ? `Diagnostic: ${skill.diagnosticScorePct}% (${skill.diagnosticLevel})`
                          : `${skill.evidenceCount} verified items`,
                      status: skill.status,
                      explanation: skill.calculationFormula,
                      navTarget: skill.navTarget,
                      navLabel: navLabelFor(skill.navTarget),
                    })
                  }
                  className={`text-left rounded-lg p-3 border transition ${
                    active
                      ? isDark
                        ? 'border-emerald-500 bg-emerald-950/30'
                        : 'border-emerald-600 bg-emerald-50/70'
                      : isDark
                        ? 'border-[#1d312a] hover:border-emerald-700/60'
                        : 'border-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{skill.domain}</span>
                    <span className="font-mono text-emerald-500 font-semibold">
                      {skill.measuredScorePct}%
                    </span>
                  </div>
                  <div className={`relative mt-2 h-2.5 w-full rounded-full overflow-hidden ${trackBg}`}>
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${skill.measuredScorePct}%` }}
                    />
                    {skill.diagnosticScorePct !== null && (
                      <div
                        title={`Diagnostic assessment: ${skill.diagnosticScorePct}%`}
                        className="absolute top-0 bottom-0 w-1 bg-amber-500"
                        style={{ left: `${Math.min(98, skill.diagnosticScorePct)}%` }}
                      />
                    )}
                  </div>
                  <div className={`mt-1.5 flex items-center justify-between text-[11px] ${mutedText}`}>
                    <span>{skill.evidenceCount} verified items</span>
                    {skill.diagnosticScorePct !== null && (
                      <span className="text-amber-500 font-medium">
                        Diag: {skill.diagnosticScorePct}%
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {vizId === 'learning' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Learning Progress — Milestone Timeline</h3>
            <span className={`text-xs ${mutedText}`}>
              {data.learning.lessonsCompleted}/{data.learning.totalPublishedLessons} lessons ·{' '}
              {data.learning.booksCompleted} books completed
            </span>
          </div>
          <div className="space-y-2.5 max-h-[370px] overflow-y-auto pr-1">
            {data.learning.milestones.map((m) => {
              const id = `learning-${m.id}`;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      id,
                      label: m.title,
                      subtitle: m.stageOrCategory,
                      primaryValue: m.completed ? 'Completed (100%)' : `${m.progressPct}% Complete`,
                      secondaryValue:
                        m.kind === 'course'
                          ? `${m.completedLessons}/${m.totalLessons} lessons`
                          : 'Reference Book',
                      status: m.status,
                      explanation: m.completed
                        ? 'All lessons or chapters verified complete.'
                        : 'Click the action button to continue this learning resource.',
                      navTarget: m.navTarget,
                      navLabel: navLabelFor(m.navTarget),
                    })
                  }
                  className={`w-full text-left rounded-lg border p-3 transition ${
                    selectedId === id
                      ? isDark
                        ? 'border-emerald-500 bg-emerald-950/30'
                        : 'border-emerald-600 bg-emerald-50/70'
                      : isDark
                        ? 'border-[#1d312a] hover:border-emerald-700/60'
                        : 'border-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">{m.title}</div>
                      <div className={`text-[11px] ${mutedText}`}>{m.stageOrCategory}</div>
                    </div>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        m.completed ? 'text-emerald-500' : mutedText
                      }`}
                    >
                      {m.progressPct}%
                    </span>
                  </div>
                  <div className={`mt-2 h-2 w-full rounded-full overflow-hidden ${trackBg}`}>
                    <div
                      className={`h-full rounded-full ${m.completed ? 'bg-emerald-500' : 'bg-cyan-500'}`}
                      style={{ width: `${m.progressPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {vizId === 'ctf' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">CTF & Competition Performance</h3>
            <span className={`text-xs font-mono ${mutedText}`}>
              Accuracy:{' '}
              {data.ctf.successRatePct !== null ? `${data.ctf.successRatePct}%` : 'No attempts yet'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {data.ctf.difficultyDistribution.map((d) => {
              const id = `ctf-diff-${d.difficulty}`;
              return (
                <button
                  key={d.difficulty}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      id,
                      label: `${d.difficulty} Challenges`,
                      subtitle: 'CTF Difficulty Breakdown',
                      primaryValue: `${d.solved} Solved / ${d.attempted} Attempted`,
                      secondaryValue: `${d.available} published`,
                      status: d.attempted > 0 ? 'measured' : data.ctf.status,
                      explanation: `Verified ${d.difficulty.toLowerCase()} CTF challenges attempted and solved in ${data.rangeLabel}.`,
                      navTarget: 'ctf',
                      navLabel: 'Open CTF Arena',
                    })
                  }
                  className={`text-left rounded-lg border p-3 transition ${
                    selectedId === id
                      ? isDark
                        ? 'border-emerald-500 bg-emerald-950/30'
                        : 'border-emerald-600 bg-emerald-50/70'
                      : isDark
                        ? 'border-[#1d312a]'
                        : 'border-slate-200'
                  }`}
                >
                  <div className={`text-[11px] uppercase tracking-wider ${mutedText}`}>
                    {d.difficulty}
                  </div>
                  <div className="mt-1 text-lg font-bold text-emerald-500">
                    {d.solved}
                    <span className={`text-xs font-normal ${mutedText}`}> / {d.available}</span>
                  </div>
                  <div className={`text-[11px] ${mutedText}`}>{d.attempted} attempted</div>
                </button>
              );
            })}
          </div>
          <div className="space-y-2">
            <div className={`text-xs font-semibold ${mutedText}`}>Category Breakdown</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {data.ctf.categoryPerformance.map((c) => (
                <button
                  key={c.category}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      id: `ctf-cat-${c.category}`,
                      label: `${c.category} Category`,
                      subtitle: 'CTF Category Performance',
                      primaryValue: `${c.solved} Solved (${c.pointsAwarded} pts)`,
                      secondaryValue: `${c.attempted} attempted of ${c.available}`,
                      status: c.attempted > 0 ? 'measured' : data.ctf.status,
                      explanation: `Verified submissions in ${c.category}.`,
                      navTarget: 'ctf',
                      navLabel: 'Open CTF Arena',
                    })
                  }
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                    isDark ? 'border-[#1d312a] hover:border-emerald-700/60' : 'border-slate-200 hover:border-emerald-400'
                  }`}
                >
                  <span className="font-medium">{c.category}</span>
                  <span className="font-mono text-emerald-500">
                    {c.solved}/{c.available} ({c.pointsAwarded} pts)
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {vizId === 'activity' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Verified Activity Heatmap</h3>
            <span className={`text-xs ${mutedText}`}>
              {data.activity.totalActionsInRange} verified actions · {data.activity.currentStreak}d
              current streak · {data.activity.longestStreak}d longest
            </span>
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-8 gap-2">
            {data.activity.cells.map((cell) => {
              const id = `activity-${cell.key}`;
              const bgClass =
                cell.intensity === 0
                  ? isDark
                    ? 'bg-[#152420] border-[#1f332c]'
                    : 'bg-slate-100 border-slate-200'
                  : cell.intensity === 1
                    ? 'bg-teal-900/70 border-teal-700 text-teal-100'
                    : cell.intensity === 2
                      ? 'bg-emerald-800/80 border-emerald-600 text-emerald-50'
                      : cell.intensity === 3
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-emerald-400 border-emerald-300 text-slate-950';
              return (
                <button
                  key={cell.key}
                  type="button"
                  aria-label={`${cell.label}: ${cell.count} verified actions`}
                  onClick={() =>
                    onSelectItem({
                      id,
                      label: cell.label,
                      subtitle: 'Verified Activity Bucket',
                      primaryValue: `${cell.count} verified action${cell.count === 1 ? '' : 's'}`,
                      secondaryValue: `Streak: ${data.activity.currentStreak}d current · ${data.activity.longestStreak}d longest`,
                      status: cell.count > 0 ? 'measured' : data.activity.status,
                      explanation: data.activity.trackingNote,
                      navTarget: 'labs',
                      navLabel: 'Start Practice Session',
                    })
                  }
                  className={`h-11 rounded-md border flex flex-col items-center justify-center text-[11px] font-mono transition ${bgClass} ${
                    selectedId === id ? 'ring-2 ring-emerald-400' : ''
                  }`}
                >
                  <span className="font-semibold">{cell.count}</span>
                </button>
              );
            })}
          </div>
          <p className={`text-xs ${mutedText}`}>{data.activity.trackingNote}</p>
        </div>
      )}

      {vizId === 'labs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Labs & Practical Experience</h3>
            <span className={`text-xs ${mutedText}`}>
              {data.labs.verifiedCompletedLabs} verified completed · {data.labs.startedUniqueLabs}{' '}
              started
            </span>
          </div>
          <div className="space-y-3">
            {data.labs.categories.map((cat) => {
              const id = `lab-cat-${cat.category}`;
              const startedPct =
                cat.availableCount > 0 ? Math.round((cat.startedCount / cat.availableCount) * 100) : 0;
              const verifiedPct =
                cat.availableCount > 0
                  ? Math.round((cat.verifiedCompletedCount / cat.availableCount) * 100)
                  : 0;
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      id,
                      label: cat.category,
                      subtitle: 'Lab Category Distribution',
                      primaryValue: `${cat.verifiedCompletedCount} Verified · ${cat.startedCount} Started`,
                      secondaryValue:
                        cat.recordedMinutes !== null
                          ? `Recorded duration: ${cat.recordedMinutes} min`
                          : `${cat.availableCount} published labs`,
                      status: cat.startedCount > 0 ? 'measured' : data.labs.status,
                      explanation: data.labs.integrityNote,
                      navTarget: 'labs',
                      navLabel: 'Open Cyber Labs',
                    })
                  }
                  className={`w-full text-left rounded-lg border p-3 ${
                    selectedId === id
                      ? isDark
                        ? 'border-emerald-500 bg-emerald-950/30'
                        : 'border-emerald-600 bg-emerald-50/70'
                      : isDark
                        ? 'border-[#1d312a]'
                        : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{cat.category}</span>
                    <span className="font-mono">
                      <span className="text-emerald-500">{cat.verifiedCompletedCount} verified</span>{' '}
                      <span className={mutedText}>/ {cat.startedCount} started</span>
                    </span>
                  </div>
                  <div className={`relative mt-2 h-2.5 w-full rounded-full overflow-hidden ${trackBg}`}>
                    <div
                      className="absolute inset-y-0 left-0 bg-cyan-500/45 rounded-full"
                      style={{ width: `${startedPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-emerald-500 rounded-full"
                      style={{ width: `${verifiedPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {vizId === 'xp' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">XP Progression Curve ({data.rangeLabel})</h3>
            <span className="text-xs font-mono text-emerald-500 font-semibold">
              +{data.xp.deltaXpInRange.toLocaleString()} XP in range ·{' '}
              {data.xp.endingXp.toLocaleString()} total
            </span>
          </div>
          {data.xp.points.length === 0 ? (
            <div className={`rounded-lg border p-6 text-center text-xs ${mutedText} ${isDark ? 'border-[#1d312a]' : 'border-slate-200'}`}>
              {data.xp.calculationNote}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-end gap-2 h-52 pt-4 px-2">
                {(() => {
                  const maxVal = Math.max(100, ...data.xp.points.map((p) => p.cumulativeXp));
                  return data.xp.points.map((p) => {
                    const hPct = Math.max(6, Math.round((p.cumulativeXp / maxVal) * 100));
                    const id = `xp-${p.key}`;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() =>
                          onSelectItem({
                            id,
                            label: `XP Snapshot · ${p.label}`,
                            subtitle: `Cumulative XP (${data.rangeLabel})`,
                            primaryValue: `${p.cumulativeXp.toLocaleString()} XP`,
                            secondaryValue: `+${p.gainedXp.toLocaleString()} XP in period`,
                            status: data.xp.status,
                            explanation: `${p.sourcesSummary}. ${data.xp.calculationNote}`,
                            navTarget: 'profile',
                            navLabel: 'Open Profile',
                          })
                        }
                        className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group"
                      >
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            selectedId === id
                              ? 'bg-emerald-400'
                              : p.gainedXp > 0
                                ? 'bg-emerald-500 group-hover:bg-emerald-400'
                                : isDark
                                  ? 'bg-teal-800/80 group-hover:bg-teal-700'
                                  : 'bg-emerald-200 group-hover:bg-emerald-300'
                          }`}
                          style={{ height: `${hPct}%` }}
                        />
                        <span className={`text-[10px] font-mono ${mutedText}`}>{p.label}</span>
                      </button>
                    );
                  });
                })()}
              </div>
              <p className={`text-xs ${mutedText}`}>{data.xp.calculationNote}</p>
            </div>
          )}
        </div>
      )}

      {vizId === 'achievements' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Achievement Milestones by Category</h3>
            <span className="text-xs font-mono text-emerald-500">
              {data.achievements.unlockedCount}/{data.achievements.totalCount} unlocked ·{' '}
              {data.achievements.certificatesCount} certificates
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.achievements.byCategory.map((cat) => {
              const id = `ach-${cat.category}`;
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      id,
                      label: `${cat.category} Milestones`,
                      subtitle: 'Achievement Category',
                      primaryValue: `${cat.unlockedCount} / ${cat.totalCount} Unlocked`,
                      secondaryValue: `+${cat.xpBonusEarned.toLocaleString()} XP bonus earned`,
                      status: cat.unlockedCount > 0 ? 'measured' : data.achievements.status,
                      explanation: `${cat.completionPct}% unlocked in ${cat.category}.`,
                      navTarget: 'profile',
                      navLabel: 'Open Achievements',
                    })
                  }
                  className={`text-left rounded-lg border p-3 transition ${
                    selectedId === id
                      ? isDark
                        ? 'border-emerald-500 bg-emerald-950/30'
                        : 'border-emerald-600 bg-emerald-50/70'
                      : isDark
                        ? 'border-[#1d312a]'
                        : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{cat.category}</span>
                    <span className="font-mono text-emerald-500">
                      {cat.unlockedCount}/{cat.totalCount}
                    </span>
                  </div>
                  <div className={`mt-2 h-2 w-full rounded-full overflow-hidden ${trackBg}`}>
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${cat.completionPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
