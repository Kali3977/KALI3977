import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Megaphone,
  MessageSquare,
  PauseCircle,
  Play,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../lib/firebase';
import { ConfirmDialog } from '../ConfirmDialog';
import type { CyberWarBootstrapPayload, CyberWarEventAdminItem } from './types';

interface RegistrationAdminRow {
  id: number;
  userId: number;
  playerId: string;
  status: string;
  username: string;
  displayName: string;
  email: string;
  fullName?: string;
  institution?: string;
  studentId?: string;
  academicCourseYear?: string;
  contactEmail?: string;
  governanceVersionAccepted?: number;
  requiresRulesReacceptance?: boolean;
  currentScore: number;
  currentRank: number | null;
  solvedCount: number;
  totalMeasuredActiveMs: number;
  createdAt: string;
}

interface AnalyticsPayload {
  summary: {
    registeredCount: number;
    capacity: number;
    activeRecentlyCount: number;
    totalChallenges: number;
    publishedChallenges: number;
    totalSubmissions: number;
    correctSolves: number;
    openIncidentsCount: number;
    suspicionFlaggedCount: number;
  };
  fairnessDisclosure: string;
  playerTimeBreakdown: Array<{
    playerId: string;
    username: string;
    totalCompetitionElapsedMs: number;
    measuredActiveMs: number;
    challengeTimes: Array<{ challengeId: number; elapsedMs: number; solved: boolean }>;
    submissionIntervalsMs: number[];
  }>;
}

interface StaffCommRow {
  id: number;
  messageType: string;
  shiftWindow: string;
  subject: string;
  body: string;
  authorUsername: string;
  createdAt: string;
}

interface IncidentAdminRow {
  id: number;
  incidentCode: string;
  category: string;
  severity: string;
  status: string;
  legalHold: boolean;
  accusedStaffId: number | null;
  title: string;
  description: string;
  appealNote: string | null;
  reviewNote: string | null;
  reporterUsername: string;
  createdAt: string;
}

interface ReportRecord {
  id: number;
  reportType: string;
  title: string;
  status: string;
  summaryJson: Record<string, unknown>;
  createdAt: string;
  approvedAt: string | null;
}

interface RetentionPreviewPayload {
  evaluation: {
    eligible: boolean;
    blockingReasons: string[];
    retentionCutoffDate: string;
  };
  transientInstancesCount: number;
  preservedCounts: {
    scoreLedgerEvents: number;
    submissionVerifications: number;
  };
}

interface Props {
  section: 'control' | 'staff_incidents' | 'reports_retention';
  bootstrap: CyberWarBootstrapPayload;
  selectedEvent: CyberWarEventAdminItem;
  onRefresh: () => Promise<void>;
  onFeedback: (msg: string | null, err?: string | null) => void;
}

const REPORT_LABELS: Record<string, string> = {
  full_competition: 'Full Competition Summary',
  individual_player: 'Individual Solo Player Performance',
  challenge_analysis: 'Challenge Pool & Difficulty Analysis',
  submission_verification: 'Submission Verification & Ledger Trail',
  security_integrity: 'Security Integrity, Incidents & Legal Holds',
  staff_activity: 'Staff Hierarchy & Handover Activity',
  skill_rating: 'Solo Skill Rating Breakdown',
};

function fmtDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${m % 60}m` : `${m}m ${sec % 60}s`;
}

export const CyberWarAdminControlAndGovernance: React.FC<Props> = ({
  section,
  bootstrap,
  selectedEvent,
  onRefresh,
  onFeedback,
}) => {
  const { user, apiFetch } = useAuth();
  const caps = new Set(bootstrap.staffContext.capabilities);
  const isSuperAdmin = bootstrap.staffContext.effectiveRole === 'SUPER_ADMIN';
  const canApproveLifecycle = caps.has('approve_lifecycle');
  const canOverrideScores = caps.has('override_scores');
  const canManageStaff = caps.has('hire_or_delegate_staff');
  const canRevokeStaff = caps.has('revoke_staff_session');
  const canStaffComms = caps.has('manage_staff_comms');
  const canReviewIncidents = caps.has('review_incidents');
  const canExportReports = caps.has('export_reports');
  const canApproveReports = caps.has('approve_reports');
  const canRetention = caps.has('execute_retention_cleanup');

  // Control Room & Analytics
  const [registrations, setRegistrations] = useState<RegistrationAdminRow[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);
  const [announcementForm, setAnnouncementForm] = useState({
    title: '',
    body: '',
    priority: 'info',
  });
  const [scoreAdjForm, setScoreAdjForm] = useState({
    userId: '',
    pointsDelta: 50,
    reason: '',
  });
  const [pauseReason, setPauseReason] = useState('');
  const [regControlReason, setRegControlReason] = useState('');
  const [exportingRoster, setExportingRoster] = useState<string | null>(null);

  // Staff & Incidents
  const [staffComms, setStaffComms] = useState<StaffCommRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentAdminRow[]>([]);
  const [assignForm, setAssignForm] = useState({
    emailOrUsername: '',
    internalRole: 'EVENT_ASSOCIATE' as 'EVENT_HEAD' | 'EVENT_ASSOCIATE',
    notes: '',
    delegateSchedule: false,
  });
  const [commForm, setCommForm] = useState({
    messageType: 'handover',
    shiftWindow: 'Slot A (09:00-13:00)',
    subject: '',
    body: '',
  });
  const [incidentNotes, setIncidentNotes] = useState<Record<number, string>>({});

  // Reports & Retention
  const [savedReports, setSavedReports] = useState<ReportRecord[]>([]);
  const [selectedReportType, setSelectedReportType] = useState<string>(
    bootstrap.reportTypes[0] || 'full_competition',
  );
  const [retentionPreview, setRetentionPreview] = useState<RetentionPreviewPayload | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    desc: string;
    confirmLabel: string;
    run: () => Promise<void>;
  } | null>(null);

  const loadSectionData = async () => {
    try {
      const [regRes, anaRes] = await Promise.all([
        apiFetch<{ registrations: RegistrationAdminRow[] }>(
          `/api/admin/cyber-war/events/${selectedEvent.id}/registrations`,
        ),
        apiFetch<AnalyticsPayload>(
          `/api/admin/cyber-war/events/${selectedEvent.id}/analytics`,
        ),
      ]);
      setRegistrations(regRes.registrations);
      setAnalytics(anaRes);

      if (section === 'staff_incidents') {
        const [commsRes, incRes] = await Promise.all([
          canStaffComms
            ? apiFetch<{ comms: StaffCommRow[] }>(
                `/api/admin/cyber-war/events/${selectedEvent.id}/staff-comms`,
              )
            : Promise.resolve({ comms: [] }),
          canReviewIncidents
            ? apiFetch<{ incidents: IncidentAdminRow[] }>(
                `/api/admin/cyber-war/events/${selectedEvent.id}/incidents`,
              )
            : Promise.resolve({ incidents: [] }),
        ]);
        setStaffComms(commsRes.comms);
        setIncidents(incRes.incidents);
      }

      if (section === 'reports_retention' && canExportReports) {
        const repRes = await apiFetch<{ reports: ReportRecord[] }>(
          `/api/admin/cyber-war/events/${selectedEvent.id}/reports`,
        );
        setSavedReports(repRes.reports);
      }
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Unable to load control room data.');
    }
  };

  useEffect(() => {
    void loadSectionData();
  }, [selectedEvent.id, section, selectedEvent.lifecycleState]);

  const handleLifecycleChange = async (targetState: string, extraReason?: string) => {
    try {
      await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/lifecycle`, {
        method: 'POST',
        body: JSON.stringify({
          targetState,
          reason: extraReason || pauseReason || undefined,
        }),
      });
      setPauseReason('');
      await Promise.all([onRefresh(), loadSectionData()]);
      onFeedback(`Competition moved to "${targetState}".`, null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Lifecycle transition rejected.');
    }
  };

  const handleRegistrationControl = async (
    action: 'hide' | 'schedule' | 'open' | 'close' | 'reopen' | 'clear_override',
    reasonText: string,
  ) => {
    try {
      const res = await apiFetch<{ message?: string }>(
        `/api/admin/cyber-war/events/${selectedEvent.id}/registration-control`,
        {
          method: 'POST',
          body: JSON.stringify({
            action,
            reason: reasonText.trim() || `Super Admin ${action} action`,
            confirmed: true,
          }),
        },
      );
      setRegControlReason('');
      await Promise.all([onRefresh(), loadSectionData()]);
      onFeedback(res.message || `Registration control "${action}" applied.`, null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Registration control update failed.');
    }
  };

  const handleDownloadRosterExport = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setExportingRoster(format);
    onFeedback(null, null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authenticated admin session required for participant roster export.');
      const deviceSessionId =
        window.sessionStorage.getItem('kali3977_device_session_id') ||
        window.localStorage.getItem('kali3977_device_session_id');
      const url = `/api/admin/cyber-war/events/${selectedEvent.id}/registrations/export?format=${encodeURIComponent(format)}`;
      const resp = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(deviceSessionId ? { 'x-kali-session-id': deviceSessionId } : {}),
        },
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(errText || `Roster export failed with status ${resp.status}`);
      }
      const blob = await resp.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `${selectedEvent.slug}-registrations.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      onFeedback(`Exported registered participants roster (${format.toUpperCase()}).`, null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Participant roster export failed.');
    } finally {
      setExportingRoster(null);
    }
  };

  const handleDownloadExport = async (
    reportType: string,
    format: 'csv' | 'xlsx' | 'pdf' | 'json',
  ) => {
    setDownloadingFormat(`${reportType}-${format}`);
    onFeedback(null, null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authenticated admin session required for report download.');
      const deviceSessionId =
        window.sessionStorage.getItem('kali3977_device_session_id') ||
        window.localStorage.getItem('kali3977_device_session_id');
      const url = `/api/admin/cyber-war/events/${selectedEvent.id}/reports/export?type=${encodeURIComponent(reportType)}&format=${encodeURIComponent(format)}`;
      const resp = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(deviceSessionId ? { 'x-kali-session-id': deviceSessionId } : {}),
        },
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(errText || `Export failed with status ${resp.status}`);
      }
      const blob = await resp.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `cyberwar-${selectedEvent.eventCode.toLowerCase()}-${reportType}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      onFeedback(`Downloaded ${REPORT_LABELS[reportType] || reportType} (${format.toUpperCase()}).`, null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Report export failed.');
    } finally {
      setDownloadingFormat(null);
    }
  };

  if (section === 'control') {
    return (
      <div className="space-y-6">
        {/* Separate Registration Visibility & Access Control Panel */}
        <div className="rounded-xl border border-cyan-500/30 bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Registration Visibility &amp; Access Controls
                </h2>
                <span className="rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                  {selectedEvent.registrationBadgeLabel || selectedEvent.registrationStatus || 'hidden'}
                </span>
                {selectedEvent.manualRegOverride && (
                  <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                    Manual Override Active
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Separate from Competition Lifecycle: Hidden/Scheduled events are invisible to ordinary participants on UI &amp; APIs. Closed events stay visible while preserving registered participants.
              </p>
              {selectedEvent.overrideReason && (
                <p className="mt-1 text-[11px] font-mono text-amber-700 dark:text-amber-300">
                  Last override reason: {selectedEvent.overrideReason}
                  {selectedEvent.overrideAt ? ` (${new Date(selectedEvent.overrideAt).toLocaleString()})` : ''}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  {
                    action: 'hide' as const,
                    label: 'Hide / Unpublish',
                    title: 'Hide Event from Ordinary Participants?',
                    desc: 'Hides CYBER WAR from non-staff participants and blocks public registration APIs until reopened.',
                    cls: 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-kali-elevated',
                  },
                  {
                    action: 'schedule' as const,
                    label: 'Schedule Auto-Open',
                    title: 'Set Registration to Scheduled Auto-Open?',
                    desc: 'Event remains hidden to participants until the scheduled Registration Opens At time arrives, then opens automatically.',
                    cls: 'border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10',
                  },
                  {
                    action: 'open' as const,
                    label: 'Open Registration',
                    title: 'Open CYBER WAR Registration Now?',
                    desc: 'Publishes the event immediately to eligible participants with the Register button active (Manual Override).',
                    cls: 'bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400',
                  },
                  {
                    action: 'close' as const,
                    label: 'Close Registration',
                    title: 'Close New Registrations?',
                    desc: 'Disables new registrations while keeping the event page visible and preserving all existing registered participants.',
                    cls: 'border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10',
                  },
                  {
                    action: 'reopen' as const,
                    label: 'Reopen Registration',
                    title: 'Manually Reopen Registration?',
                    desc: 'Reopens registration (even past the original deadline) via Super Admin manual override until manually closed or schedule updated.',
                    cls: 'bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400',
                  },
                ]
              ).map((btn) => (
                <button
                  key={btn.action}
                  type="button"
                  disabled={!canApproveLifecycle}
                  onClick={() =>
                    setConfirmState({
                      title: btn.title,
                      desc: `${btn.desc}${regControlReason.trim() ? `\n\nAudit Reason: ${regControlReason.trim()}` : '\n\nDefault audit reason will be logged if blank.'}`,
                      confirmLabel: btn.label,
                      run: async () => {
                        await handleRegistrationControl(
                          btn.action,
                          regControlReason.trim() || `Super Admin applied registration ${btn.action}`,
                        );
                      },
                    })
                  }
                  className={`rounded-lg px-3 py-1.5 font-medium disabled:opacity-40 ${btn.cls}`}
                >
                  {btn.label}
                </button>
              ))}
              {selectedEvent.manualRegOverride && (
                <button
                  type="button"
                  disabled={!canApproveLifecycle}
                  onClick={() =>
                    void handleRegistrationControl(
                      'clear_override',
                      regControlReason.trim() || 'Cleared manual override to resume automatic schedule',
                    )
                  }
                  className="rounded-lg border border-emerald-500/40 px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                >
                  Follow Schedule (Clear Override)
                </button>
              )}
            </div>
          </div>

          <input
            value={regControlReason}
            onChange={(e) => setRegControlReason(e.target.value)}
            placeholder="Audit reason for registration visibility/access override (min 5 chars; logged & included in participant notices)..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
          />
        </div>

        {/* Live Control Room & Competition Lifecycle Controls */}
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Competition Lifecycle Control Room · {selectedEvent.lifecycleState}
                </h2>
                {selectedEvent.manualLifecycleOverride && (
                  <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                    Manual Lifecycle Override
                  </span>
                )}
                {selectedEvent.manuallyEndedAt && (
                  <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    Manually Ended (No Auto-Restart)
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Real-time WebSocket broadcasts to solo participants · Manual End permanently stops live competition and prevents scheduler auto-reopen.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {['Draft', 'Scheduled', 'Registration Open', 'Approved'].includes(selectedEvent.lifecycleState) && (
                <button
                  type="button"
                  disabled={!canApproveLifecycle}
                  onClick={() => void handleLifecycleChange('Ready', pauseReason || 'Super Admin marked event Ready')}
                  className="rounded-lg border border-cyan-500/40 px-3 py-1.5 font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
                >
                  Mark Ready
                </button>
              )}
              {['Registration Open', 'Approved', 'Scheduled', 'Ready', 'Paused', 'Emergency', 'Ready Check'].includes(
                selectedEvent.lifecycleState,
              ) && (
                <button
                  type="button"
                  disabled={!canApproveLifecycle}
                  onClick={() =>
                    setConfirmState({
                      title: selectedEvent.lifecycleState === 'Paused' ? 'Resume Live Competition?' : 'Start Competition (Go Live)?',
                      desc: 'Immediately transitions CYBER WAR to Live state and notifies registered participants.',
                      confirmLabel: selectedEvent.lifecycleState === 'Paused' ? 'Resume Live' : 'Start / Go Live',
                      run: async () => {
                        await handleLifecycleChange('Live', pauseReason || 'Super Admin started live competition');
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Play className="h-3.5 w-3.5" />
                  {selectedEvent.lifecycleState === 'Paused' ? 'Resume Live' : 'Start / Go Live'}
                </button>
              )}
              {['Live', 'Paused', 'Emergency'].includes(selectedEvent.lifecycleState) && (
                <>
                  {selectedEvent.lifecycleState === 'Live' && (
                    <button
                      type="button"
                      disabled={!canApproveLifecycle}
                      onClick={() => void handleLifecycleChange('Paused', pauseReason || 'Super Admin paused competition')}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-3 py-1.5 font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/10"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      Pause
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canApproveLifecycle}
                    onClick={() =>
                      setConfirmState({
                        title: 'Trigger Emergency Pause?',
                        desc: 'This immediately halts live CYBER WAR operations and notifies all Super Admins with an emergency security alert.',
                        confirmLabel: 'Confirm Emergency Pause',
                        run: async () => {
                          await handleLifecycleChange(
                            'Emergency',
                            pauseReason || 'Control Room Emergency Intervention',
                          );
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500"
                  >
                    <AlertOctagon className="h-3.5 w-3.5" />
                    Emergency Pause
                  </button>
                  <button
                    type="button"
                    disabled={!canApproveLifecycle}
                    onClick={() =>
                      setConfirmState({
                        title: 'End CYBER WAR Event Immediately?',
                        desc: 'Stops flag submissions and marks the event Ended. The background scheduler will NEVER automatically restart a manually ended event.',
                        confirmLabel: 'End Event Now',
                        run: async () => {
                          await handleLifecycleChange('Ended', pauseReason || 'Super Admin ended competition');
                        },
                      })
                    }
                    className="rounded-lg border border-rose-500/40 px-3 py-1.5 font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
                  >
                    End Event
                  </button>
                </>
              )}
              {['Live', 'Paused', 'Emergency', 'Ended'].includes(selectedEvent.lifecycleState) && (
                <button
                  type="button"
                  disabled={!canApproveLifecycle}
                  onClick={() =>
                    setConfirmState({
                      title: 'Complete Event & Freeze Scores?',
                      desc: 'Finalizes competition scores, freezes public rankings, and enables 7-day post-event retention tracking.',
                      confirmLabel: 'Complete & Freeze',
                      run: async () => {
                        await handleLifecycleChange('Completed', pauseReason || 'Super Admin completed & froze event');
                      },
                    })
                  }
                  className="rounded-lg border border-emerald-500/40 px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                >
                  Complete &amp; Freeze
                </button>
              )}
              <button
                type="button"
                disabled={!canApproveLifecycle}
                onClick={async () => {
                  await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/lifecycle`, {
                    method: 'POST',
                    body: JSON.stringify({ freezeLeaderboard: !selectedEvent.freezeLeaderboard }),
                  });
                  await onRefresh();
                  onFeedback(
                    !selectedEvent.freezeLeaderboard ? 'Leaderboard frozen.' : 'Leaderboard unfrozen.',
                    null,
                  );
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium"
              >
                {selectedEvent.freezeLeaderboard ? 'Unfreeze Board' : 'Freeze Board'}
              </button>
              <button
                type="button"
                disabled={!canApproveLifecycle}
                onClick={async () => {
                  await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/lifecycle`, {
                    method: 'POST',
                    body: JSON.stringify({ submissionsDisabled: !selectedEvent.submissionsDisabled }),
                  });
                  await onRefresh();
                  onFeedback(
                    !selectedEvent.submissionsDisabled
                      ? 'Submissions disabled.'
                      : 'Submissions re-enabled.',
                    null,
                  );
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium"
              >
                {selectedEvent.submissionsDisabled ? 'Enable Submissions' : 'Disable Submissions'}
              </button>
            </div>
          </div>

          <input
            value={pauseReason}
            onChange={(e) => setPauseReason(e.target.value)}
            placeholder="Optional lifecycle / pause / emergency reason logged to Super Admin alerts & audit logs..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
          />

          {/* Broadcast Announcement */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/announcements`, {
                  method: 'POST',
                  body: JSON.stringify(announcementForm),
                });
                setAnnouncementForm({ title: '', body: '', priority: 'info' });
                onFeedback('Public announcement broadcast to solo participants.', null);
              } catch (err) {
                onFeedback(null, err instanceof Error ? err.message : 'Announcement failed.');
              }
            }}
            className="grid gap-2 border-t border-slate-200 dark:border-kali-border pt-3 sm:grid-cols-12 text-xs"
          >
            <div className="sm:col-span-3 flex items-center gap-1.5 font-semibold">
              <Megaphone className="h-4 w-4 text-cyan-500 shrink-0" />
              <select
                value={announcementForm.priority}
                onChange={(e) => setAnnouncementForm((p) => ({ ...p, priority: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2 py-1.5"
              >
                <option value="info">Info Notice</option>
                <option value="warning">Warning Alert</option>
                <option value="emergency">Emergency Broadcast</option>
              </select>
            </div>
            <input
              required
              value={announcementForm.title}
              onChange={(e) => setAnnouncementForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Announcement title"
              className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5"
            />
            <input
              required
              value={announcementForm.body}
              onChange={(e) => setAnnouncementForm((p) => ({ ...p, body: e.target.value }))}
              placeholder="Broadcast message to all competitors..."
              className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5"
            />
            <button
              type="submit"
              className="sm:col-span-2 rounded-lg bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Broadcast
            </button>
          </form>
        </div>

        {/* Analytics & 4 Separated Player Time Metrics */}
        {analytics && (
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-cyan-500" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Live Analytics &amp; 4 Separated Player Time Metrics
                </h3>
              </div>
              <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                {analytics.summary.registeredCount}/{analytics.summary.capacity} Registered ·{' '}
                {analytics.summary.activeRecentlyCount} Active (5m) · {analytics.summary.correctSolves} Solves
              </span>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50 p-3 text-xs text-slate-700 dark:text-slate-300">
              {analytics.fairnessDisclosure}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-kali-border text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Player ID</th>
                    <th className="py-2 pr-3">Username</th>
                    <th className="py-2 pr-3">1. Event Elapsed</th>
                    <th className="py-2 pr-3">2. Measured Active</th>
                    <th className="py-2 pr-3">3. Per-Challenge</th>
                    <th className="py-2">4. Submit Intervals</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-kali-border font-mono tabular-nums">
                  {analytics.playerTimeBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-3 text-slate-500">
                        No solo participant activity recorded yet.
                      </td>
                    </tr>
                  ) : (
                    analytics.playerTimeBreakdown.map((row) => (
                      <tr key={row.playerId} className="h-9">
                        <td className="pr-3 text-cyan-600 dark:text-cyan-400">{row.playerId}</td>
                        <td className="pr-3 font-sans font-medium">@{row.username}</td>
                        <td className="pr-3">{fmtDuration(row.totalCompetitionElapsedMs)}</td>
                        <td className="pr-3 text-emerald-600 dark:text-emerald-400">
                          {fmtDuration(row.measuredActiveMs)}
                        </td>
                        <td className="pr-3">{row.challengeTimes.length} opened</td>
                        <td>
                          {row.submissionIntervalsMs.length > 0
                            ? `${row.submissionIntervalsMs.length} gaps (${fmtDuration(row.submissionIntervalsMs[0])})`
                            : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Solo Registrations & Manual Score Ledger Override */}
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Registered Solo Competitors ({registrations.length})
              </h3>
              <span className="text-xs text-slate-500">
                Audit-logged status management, submitted participant details &amp; roster export
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={exportingRoster !== null}
                  onClick={() => void handleDownloadRosterExport(fmt)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingRoster === fmt ? 'Exporting...' : `Export ${fmt.toUpperCase()}`}
                </button>
              ))}
            </div>
          </div>

          {canOverrideScores && registrations.length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/score-adjustment`, {
                    method: 'POST',
                    body: JSON.stringify({
                      userId: Number(scoreAdjForm.userId),
                      pointsDelta: Number(scoreAdjForm.pointsDelta),
                      reason: scoreAdjForm.reason,
                    }),
                  });
                  setScoreAdjForm({ userId: '', pointsDelta: 50, reason: '' });
                  await loadSectionData();
                  onFeedback('Score ledger adjustment recorded.', null);
                } catch (err) {
                  onFeedback(null, err instanceof Error ? err.message : 'Adjustment failed.');
                }
              }}
              className="grid gap-2 rounded-lg border border-slate-200 dark:border-kali-border p-3 sm:grid-cols-12 text-xs"
            >
              <select
                required
                value={scoreAdjForm.userId}
                onChange={(e) => setScoreAdjForm((p) => ({ ...p, userId: e.target.value }))}
                className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1.5"
              >
                <option value="">Select Competitor for Score Adjustment...</option>
                {registrations.map((r) => (
                  <option key={r.id} value={r.userId}>
                    {r.playerId} · @{r.username} ({r.currentScore} pts)
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                value={scoreAdjForm.pointsDelta}
                onChange={(e) => setScoreAdjForm((p) => ({ ...p, pointsDelta: Number(e.target.value) }))}
                placeholder="+/- pts"
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1.5 font-mono"
              />
              <input
                required
                value={scoreAdjForm.reason}
                onChange={(e) => setScoreAdjForm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="Audit reason (min 4 chars)"
                className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1.5"
              />
              <button
                type="submit"
                className="sm:col-span-2 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Apply Ledger Delta
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-kali-border text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Player ID</th>
                  <th className="py-2 pr-3">Participant &amp; Campus</th>
                  <th className="py-2 pr-3">Academic / Rules</th>
                  <th className="py-2 pr-3">Rank / Score</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                {registrations.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-2 pr-3 font-mono text-cyan-600 dark:text-cyan-400 whitespace-nowrap">
                      {r.playerId}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.fullName || r.displayName} <span className="font-normal text-slate-500">(@{r.username})</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.contactEmail || r.email}
                        {r.institution ? ` · ${r.institution}` : ''}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-[11px]">
                      <div>
                        {r.studentId ? `ID: ${r.studentId}` : '—'}
                        {r.academicCourseYear ? ` · ${r.academicCourseYear}` : ''}
                      </div>
                      <div className="font-mono text-slate-500">
                        Rules v{r.governanceVersionAccepted ?? 1}
                        {r.requiresRulesReacceptance && (
                          <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                            Re-accept pending
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 pr-3 font-mono tabular-nums whitespace-nowrap">
                      #{r.currentRank ?? '—'} · {r.currentScore} pts ({r.solvedCount} solves)
                    </td>
                    <td className="py-2 pr-3 font-mono">{r.status}</td>
                    <td className="flex flex-wrap gap-1.5 py-2">
                      {['registered', 'checked_in', 'suspended', 'disqualified'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={!canApproveLifecycle || r.status === st}
                          onClick={async () => {
                            await apiFetch(`/api/admin/cyber-war/registrations/${r.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                status: st,
                                reason: `Updated by ${user?.email} via CYBER WAR Control Room`,
                              }),
                            });
                            await loadSectionData();
                            onFeedback(`${r.playerId} status set to ${st}.`, null);
                          }}
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium disabled:opacity-40 ${
                            st === 'disqualified' || st === 'suspended'
                              ? 'border-rose-500/40 text-rose-600 dark:text-rose-300'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmState?.title || ''}
          description={confirmState?.desc || ''}
          confirmLabel={confirmState?.confirmLabel || 'Confirm'}
          onConfirm={async () => {
            if (confirmState) await confirmState.run();
            setConfirmState(null);
          }}
          onCancel={() => setConfirmState(null)}
        />
      </div>
    );
  }

  if (section === 'staff_incidents') {
    return (
      <div className="space-y-6">
        {/* Staff Hierarchy & Immediate Session Revocation */}
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Internal Staff Hierarchy &amp; Immediate Revocation
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Super Admin → Event Head → Event Associate · Revoking/suspending terminates active DB sessions &amp; disconnects WebSockets immediately.
              </p>
            </div>
            <span className="rounded bg-slate-100 dark:bg-kali-elevated px-2.5 py-1 font-mono text-[11px]">
              Your Role: {bootstrap.staffContext.effectiveRole}
            </span>
          </div>

          {canManageStaff && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/cyber-war/staff/assign', {
                    method: 'POST',
                    body: JSON.stringify({
                      emailOrUsername: assignForm.emailOrUsername,
                      internalRole: assignForm.internalRole,
                      assignedEventIds: [selectedEvent.id],
                      notes: assignForm.notes,
                      permissions:
                        isSuperAdmin && assignForm.delegateSchedule ? ['manage_schedule'] : [],
                    }),
                  });
                  setAssignForm({
                    emailOrUsername: '',
                    internalRole: 'EVENT_ASSOCIATE',
                    notes: '',
                    delegateSchedule: false,
                  });
                  await onRefresh();
                  onFeedback('Staff assignment saved & scoped to selected event.', null);
                } catch (err) {
                  onFeedback(null, err instanceof Error ? err.message : 'Staff assignment rejected.');
                }
              }}
              className="grid gap-2 rounded-lg border border-slate-200 dark:border-kali-border p-3 sm:grid-cols-12 text-xs"
            >
              <input
                required
                type="email"
                value={assignForm.emailOrUsername}
                onChange={(e) => setAssignForm((p) => ({ ...p, emailOrUsername: e.target.value }))}
                placeholder="Staff user email"
                className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5"
              />
              <select
                value={assignForm.internalRole}
                onChange={(e) =>
                  setAssignForm((p) => ({
                    ...p,
                    internalRole: e.target.value as 'EVENT_HEAD' | 'EVENT_ASSOCIATE',
                  }))
                }
                className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5"
              >
                {isSuperAdmin && <option value="EVENT_HEAD">Event Head</option>}
                <option value="EVENT_ASSOCIATE">Event Associate</option>
              </select>
              <input
                value={assignForm.notes}
                onChange={(e) => setAssignForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Role notes / shift scope"
                className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Assign
              </button>
              {isSuperAdmin && (
                <label className="sm:col-span-12 inline-flex items-center gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={assignForm.delegateSchedule}
                    onChange={(e) =>
                      setAssignForm((p) => ({ ...p, delegateSchedule: e.target.checked }))
                    }
                  />
                  Explicitly delegate <code>manage_schedule</code> (allow editing event dates, deadlines &amp; timezone)
                </label>
              )}
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-kali-border text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Staff Code</th>
                  <th className="py-2 pr-3">Account</th>
                  <th className="py-2 pr-3">Internal Role</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Session Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                {bootstrap.staff.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-3 text-slate-500">
                      Only the Super Admin (Owner) is active. Assign Event Heads or Associates above.
                    </td>
                  </tr>
                ) : (
                  bootstrap.staff.map((st) => (
                    <tr key={st.id} className="h-10">
                      <td className="pr-3 font-mono text-cyan-600 dark:text-cyan-400">{st.staffCode}</td>
                      <td className="pr-3">
                        <span className="font-semibold">@{st.username}</span>{' '}
                        <span className="text-slate-500">{st.email}</span>
                      </td>
                      <td className="pr-3 font-mono">
                        <span>{st.internalRole}</span>
                        {Array.isArray(st.permissionsJson) &&
                          st.permissionsJson.includes('manage_schedule') && (
                            <span className="ml-2 rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-700 dark:text-cyan-300">
                              +manage_schedule
                            </span>
                          )}
                      </td>
                      <td className="pr-3 font-mono">{st.status}</td>
                      <td className="flex gap-1.5 py-2">
                        {canRevokeStaff && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  title: `Revoke ${st.username}'s Staff Access & Sessions?`,
                                  desc: 'This immediately kills active sessions and WebSocket connections and demotes role access.',
                                  confirmLabel: 'Revoke Immediately',
                                  run: async () => {
                                    await apiFetch(`/api/admin/cyber-war/staff/${st.userId}/status`, {
                                      method: 'POST',
                                      body: JSON.stringify({ status: 'Revoked' }),
                                    });
                                    await onRefresh();
                                    onFeedback(`Staff access revoked immediately for ${st.email}.`, null);
                                  },
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300"
                            >
                              <UserX className="h-3 w-3" />
                              Revoke
                            </button>
                            {st.status !== 'Active' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(`/api/admin/cyber-war/staff/${st.userId}/status`, {
                                    method: 'POST',
                                    body: JSON.stringify({ status: 'Active' }),
                                  });
                                  await onRefresh();
                                  onFeedback(`Reactivated ${st.email}.`, null);
                                }}
                                className="rounded border border-emerald-500/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                              >
                                Reactivate
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Private Staff Comms & Shift Handover + Incidents Queue */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-cyan-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Private Staff Comms &amp; Shift Handovers
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Strictly isolated from participant endpoints &amp; WebSocket rooms.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/staff-comms`, {
                  method: 'POST',
                  body: JSON.stringify(commForm),
                });
                setCommForm((p) => ({ ...p, subject: '', body: '' }));
                await loadSectionData();
                onFeedback('Staff handover note logged.', null);
              }}
              className="space-y-2 text-xs"
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={commForm.messageType}
                  onChange={(e) => setCommForm((p) => ({ ...p, messageType: e.target.value }))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1.5"
                >
                  <option value="handover">Shift Handover</option>
                  <option value="announcement">Internal Staff Notice</option>
                  <option value="issue">Operational Issue</option>
                  <option value="chat">Staff Ops Chat</option>
                </select>
                <input
                  value={commForm.shiftWindow}
                  onChange={(e) => setCommForm((p) => ({ ...p, shiftWindow: e.target.value }))}
                  placeholder="Shift window"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1.5"
                />
              </div>
              <input
                value={commForm.subject}
                onChange={(e) => setCommForm((p) => ({ ...p, subject: e.target.value }))}
                placeholder="Subject"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5"
              />
              <textarea
                required
                rows={2}
                value={commForm.body}
                onChange={(e) => setCommForm((p) => ({ ...p, body: e.target.value }))}
                placeholder="Internal handover summary or escalation note..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5"
              />
              <button
                type="submit"
                className="rounded-lg bg-cyan-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Post Internal Staff Note
              </button>
            </form>

            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {staffComms.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-200 dark:border-kali-border p-3">
                  <div className="flex items-center justify-between font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
                    <span>
                      [{c.messageType.toUpperCase()}] {c.shiftWindow}
                    </span>
                    <span className="text-slate-500">@{c.authorUsername}</span>
                  </div>
                  <p className="mt-1 font-semibold">{c.subject}</p>
                  <p className="text-slate-600 dark:text-slate-300">{c.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-amber-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Incidents, Appeals &amp; Legal Holds ({incidents.length})
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Self-review conflict-of-interest blocking is enforced server-side. Legal Holds freeze cleanup eligibility.
            </p>

            <div className="space-y-3 max-h-96 overflow-y-auto text-xs">
              {incidents.length === 0 ? (
                <p className="text-slate-500">No incident or appeal records for this event.</p>
              ) : (
                incidents.map((inc) => (
                  <div key={inc.id} className="rounded-lg border border-slate-200 dark:border-kali-border p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                        {inc.incidentCode} · {inc.severity.toUpperCase()} · {inc.status}
                      </span>
                      {inc.legalHold && (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] text-rose-600 dark:text-rose-300">
                          <Lock className="h-3 w-3" />
                          LEGAL HOLD
                        </span>
                      )}
                    </div>
                    <p className="font-semibold">{inc.title}</p>
                    <p className="text-slate-600 dark:text-slate-300">
                      Reporter @{inc.reporterUsername}: {inc.description}
                    </p>
                    {inc.appealNote && (
                      <p className="rounded bg-amber-500/10 p-2 text-amber-700 dark:text-amber-300">
                        Participant Appeal: {inc.appealNote}
                      </p>
                    )}
                    {inc.accusedStaffId === user?.id && (
                      <p className="font-semibold text-rose-600 dark:text-rose-300">
                        Conflict-of-Interest Lock: you cannot review an incident naming you.
                      </p>
                    )}
                    <input
                      value={incidentNotes[inc.id] ?? inc.reviewNote ?? ''}
                      onChange={(e) => setIncidentNotes((p) => ({ ...p, [inc.id]: e.target.value }))}
                      placeholder="Reviewer ruling note..."
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2.5 py-1.5"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {['under_review', 'escalated', 'resolved', 'dismissed'].map((nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/cyber-war/incidents/${inc.id}/review`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  status: nextSt,
                                  reviewNote: incidentNotes[inc.id] || undefined,
                                }),
                              });
                              await loadSectionData();
                              onFeedback(`Incident ${inc.incidentCode} marked ${nextSt}.`, null);
                            } catch (err) {
                              onFeedback(null, err instanceof Error ? err.message : 'Review blocked.');
                            }
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated"
                        >
                          Mark {nextSt.replace('_', ' ')}
                        </button>
                      ))}
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/cyber-war/incidents/${inc.id}/review`, {
                              method: 'POST',
                              body: JSON.stringify({
                                status: inc.status,
                                legalHold: !inc.legalHold,
                              }),
                            });
                            await loadSectionData();
                            onFeedback(
                              !inc.legalHold ? 'Legal Hold applied.' : 'Legal Hold lifted.',
                              null,
                            );
                          }}
                          className="rounded border border-rose-500/40 px-2 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-300"
                        >
                          {inc.legalHold ? 'Lift Legal Hold' : 'Apply Legal Hold'}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <ConfirmDialog
          open={Boolean(confirmState)}
          title={confirmState?.title || ''}
          description={confirmState?.desc || ''}
          confirmLabel={confirmState?.confirmLabel || 'Confirm'}
          onConfirm={async () => {
            if (confirmState) await confirmState.run();
            setConfirmState(null);
          }}
          onCancel={() => setConfirmState(null)}
        />
      </div>
    );
  }

  // --- REPORTS, 7-DAY RETENTION CLEANUP & SYSTEM BACKUP READINESS ---
  return (
    <div className="space-y-6">
      {/* 7-Type Report Center & Multi-Format Downloads */}
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              CYBER WAR Report Center · 7 Report Types &amp; Real CSV / XLSX / PDF / JSON Exports
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Generate persistent draft snapshots for audit sign-off, or export live datasets directly in spreadsheet, PDF, or JSON format.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-12 text-xs items-center">
          <select
            aria-label="Select CYBER WAR Report Type"
            value={selectedReportType}
            onChange={(e) => setSelectedReportType(e.target.value)}
            className="sm:col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
          >
            {bootstrap.reportTypes.map((rt) => (
              <option key={rt} value={rt}>
                {REPORT_LABELS[rt] || rt}
              </option>
            ))}
          </select>

          <div className="sm:col-span-7 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canExportReports}
              onClick={async () => {
                await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/reports`, {
                  method: 'POST',
                  body: JSON.stringify({ reportType: selectedReportType }),
                });
                await loadSectionData();
                onFeedback(`Saved draft snapshot for ${REPORT_LABELS[selectedReportType] || selectedReportType}.`, null);
              }}
              className="rounded-lg bg-emerald-500 px-3.5 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Save Draft Snapshot
            </button>
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => void handleDownloadExport(selectedReportType, 'csv')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => void handleDownloadExport(selectedReportType, 'xlsx')}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 px-3 py-2 font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => void handleDownloadExport(selectedReportType, 'pdf')}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 px-3 py-2 font-medium text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </button>
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => void handleDownloadExport(selectedReportType, 'json')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated"
            >
              JSON
            </button>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          {savedReports.length === 0 ? (
            <p className="text-slate-500">No saved report snapshots yet. Generate one above.</p>
          ) : (
            savedReports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-kali-border p-3"
              >
                <div>
                  <p className="font-semibold">{rep.title}</p>
                  <p className="font-mono text-[11px] text-slate-500">
                    Type: {rep.reportType} · Status: {rep.status.toUpperCase()} · Created{' '}
                    {new Date(rep.createdAt).toLocaleString()}
                  </p>
                </div>
                {rep.status !== 'approved' && canApproveReports && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/cyber-war/reports/${rep.id}/approve`, {
                        method: 'POST',
                      });
                      await loadSectionData();
                      onFeedback(`Report "${rep.title}" officially approved by Super Admin.`, null);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Approve Official Report
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* 7-Day Data Retention & System Readiness */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-amber-500" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              7-Day Post-Competition Retention &amp; Cleanup
            </h3>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            Transient challenge evidence payloads may only be purged 7+ days after event completion when scores are frozen, zero disputes are open, and zero legal holds exist. Final scores, submission verifications, and audit logs are always preserved.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canRetention}
              onClick={async () => {
                try {
                  const res = await apiFetch<RetentionPreviewPayload>(
                    `/api/admin/cyber-war/events/${selectedEvent.id}/retention/preview`,
                    { method: 'POST' },
                  );
                  setRetentionPreview(res);
                  onFeedback('7-day retention eligibility preview recorded in audit table.', null);
                } catch (err) {
                  onFeedback(null, err instanceof Error ? err.message : 'Preview failed.');
                }
              }}
              className="rounded-lg border border-cyan-500/40 px-3.5 py-2 font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10 disabled:opacity-50"
            >
              Run Eligibility Preview
            </button>

            <button
              type="button"
              disabled={!canRetention || !retentionPreview?.evaluation.eligible}
              onClick={() =>
                setConfirmState({
                  title: 'Execute 7-Day Transient Evidence Cleanup?',
                  desc: `Purges ${retentionPreview?.transientInstancesCount ?? 0} transient challenge instance artifacts while permanently preserving scores, submissions, and audit logs.`,
                  confirmLabel: 'Execute Cleanup',
                  run: async () => {
                    const res = await apiFetch<{ purgedCount: number }>(
                      `/api/admin/cyber-war/events/${selectedEvent.id}/retention/execute`,
                      { method: 'POST' },
                    );
                    onFeedback(`Retention cleanup completed: ${res.purgedCount} transient artifacts purged.`, null);
                  },
                })
              }
              className="rounded-lg bg-rose-600 px-3.5 py-2 font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
            >
              Execute Audited Cleanup
            </button>
          </div>

          {retentionPreview && (
            <div className="rounded-lg border border-slate-200 dark:border-kali-border p-3 space-y-1.5">
              <p className="font-semibold">
                Eligibility:{' '}
                <span
                  className={
                    retentionPreview.evaluation.eligible
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-300'
                  }
                >
                  {retentionPreview.evaluation.eligible ? 'ELIGIBLE FOR CLEANUP' : 'BLOCKED'}
                </span>
              </p>
              {retentionPreview.evaluation.blockingReasons.map((r, i) => (
                <p key={i} className="text-amber-700 dark:text-amber-300">
                  • {r}
                </p>
              ))}
              <p className="font-mono text-slate-500">
                Transient artifacts: {retentionPreview.transientInstancesCount} · Preserved ledger events:{' '}
                {retentionPreview.preservedCounts.scoreLedgerEvents} · Submissions:{' '}
                {retentionPreview.preservedCounts.submissionVerifications}
              </p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                System Readiness &amp; Backup Checks
              </h3>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch('/api/admin/cyber-war/system-checks', { method: 'POST' });
                await onRefresh();
                onFeedback('Verified database, HMAC, Gemini AI & external runner readiness check.', null);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Activity className="h-3.5 w-3.5" />
              Run Readiness Check
            </button>
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {bootstrap.backupChecks.map((chk) => (
              <div key={chk.id} className="rounded-lg border border-slate-200 dark:border-kali-border p-2.5 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {chk.status.toUpperCase()}
                  </span>
                  <span className="text-slate-500">{new Date(chk.createdAt).toLocaleString()}</span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  DB: {String(chk.detailsJson?.databaseConnected)} · HMAC:{' '}
                  {String(chk.detailsJson?.flagHmacSecretConfigured)} · ExtRunner:{' '}
                  {String(chk.detailsJson?.externalIsolationRunnerConnected)}
                </p>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              External GCP Infrastructure Note: Enable Cloud SQL automated daily backups &amp; PITR in asia-southeast1 and attach an external MicroVM runner (`LAB_RUNNER_URL`) before publishing VM-isolated challenges.
            </span>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.desc || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        onConfirm={async () => {
          if (confirmState) await confirmState.run();
          setConfirmState(null);
        }}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
