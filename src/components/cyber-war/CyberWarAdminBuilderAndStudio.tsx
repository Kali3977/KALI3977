import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  FileJson,
  FlaskConical,
  History,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlock,
  Upload,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../lib/firebase';
import {
  DEFAULT_EVENT_TIMEZONE,
  formatScheduleTimestamp,
  fromDatetimeLocalInTimezone,
  isValidIanaTimezone,
  normalizeRegistrationConfig,
  toDatetimeLocalInTimezone,
} from '../../lib/domain/cyber-war-lifecycle';
import { ConfirmDialog } from '../ConfirmDialog';
import type {
  CompetitionScheduleHistoryItem,
  CyberWarAdminChallenge,
  CyberWarBootstrapPayload,
  CyberWarEventAdminItem,
  CyberWarRegistrationConfig,
  RegistrationFieldPolicy,
} from './types';

interface ChecklistPayload {
  readyToPublish?: boolean;
  items?: Array<{
    key: string;
    label: string;
    ok: boolean;
    detail: string;
  }>;
  ready?: boolean;
  stages?: Array<{
    stage: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
}

const COMMON_IANA_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

const LIFECYCLE_TRANSITIONS = [
  'Draft',
  'Testing',
  'Review',
  'Approved',
  'Scheduled',
  'Published',
  'Paused',
  'Retired',
] as const;

interface EventVersionItem {
  id: number;
  versionNumber: number;
  governanceVersion: number;
  changeSummary: string;
  emergencyJustification: string | null;
  createdAt: string;
  diffs: Array<{ field: string; before: unknown; after: unknown }>;
}

interface Props {
  mode: 'builder' | 'studio';
  bootstrap: CyberWarBootstrapPayload;
  selectedEvent: CyberWarEventAdminItem;
  onRefresh: () => Promise<void>;
  onFeedback: (msg: string | null, err?: string | null) => void;
}

export const CyberWarAdminBuilderAndStudio: React.FC<Props> = ({
  mode,
  bootstrap,
  selectedEvent,
  onRefresh,
  onFeedback,
}) => {
  const { apiFetch } = useAuth();
  const caps = new Set(bootstrap.staffContext.capabilities);
  const isSuperAdmin = caps.has('manage_room_code');
  const canBuilder = caps.has('manage_competition_builder');
  const canManageSchedule = caps.has('manage_schedule');
  const canManageChallenges = caps.has('manage_challenges');
  const canVerifyAi = caps.has('verify_ai_challenge');

  // --- Builder state ---
  const [builderStage, setBuilderStage] = useState<'A' | 'B' | 'C' | 'D' | 'E' | 'F'>('A');
  const [createNewOpen, setCreateNewOpen] = useState(false);
  const [newEventForm, setNewEventForm] = useState({
    name: '',
    description: '',
    instructions: '',
    totalCapacity: 100,
    timezone: DEFAULT_EVENT_TIMEZONE,
    startsAt: '2026-11-22T09:00',
    endsAt: '2026-11-22T17:00',
    rulesText: 'Individual / Solo participation only. Team Codes are strictly disabled.',
  });

  const [editDraft, setEditDraft] = useState({
    name: selectedEvent.name,
    description: selectedEvent.description,
    instructions: selectedEvent.instructions,
    eligibilityNotes: selectedEvent.eligibilityNotes,
    totalCapacity: selectedEvent.totalCapacity,
    registrationOpen: selectedEvent.registrationOpen,
    approvalRequired: selectedEvent.approvalRequired,
    rulesText: selectedEvent.rulesText,
    materialRulesChange: false,
    registrationConfig: normalizeRegistrationConfig(selectedEvent.registrationConfigJson),
    pointsMode: selectedEvent.scoringConfigJson?.pointsMode ?? 'fixed',
    partialCreditEnabled: selectedEvent.scoringConfigJson?.partialCreditEnabled ?? true,
    hintPenaltyMode: selectedEvent.scoringConfigJson?.hintPenaltyMode ?? 'fixed',
    wrongFlagPenalty: selectedEvent.scoringConfigJson?.wrongFlagPenalty ?? 0,
    bonusEnabled: selectedEvent.scoringConfigJson?.bonusEnabled ?? true,
    tieBreakChallengeId: selectedEvent.scoringConfigJson?.tieBreakChallengeId ?? null,
    changeSummary: '',
    emergencyJustification: '',
  });
  const [newCustomField, setNewCustomField] = useState<{
    label: string;
    type: 'text' | 'select' | 'checkbox';
    required: boolean;
    optionsText: string;
  }>({
    label: '',
    type: 'text',
    required: false,
    optionsText: '',
  });

  const [scheduleDraft, setScheduleDraft] = useState({
    startsAt: toDatetimeLocalInTimezone(selectedEvent.startsAt, selectedEvent.timezone || DEFAULT_EVENT_TIMEZONE),
    endsAt: toDatetimeLocalInTimezone(selectedEvent.endsAt, selectedEvent.timezone || DEFAULT_EVENT_TIMEZONE),
    registrationOpensAt: toDatetimeLocalInTimezone(
      selectedEvent.registrationOpensAt,
      selectedEvent.timezone || DEFAULT_EVENT_TIMEZONE,
    ),
    registrationDeadline: toDatetimeLocalInTimezone(
      selectedEvent.registrationDeadline,
      selectedEvent.timezone || DEFAULT_EVENT_TIMEZONE,
    ),
    timezone: selectedEvent.timezone || DEFAULT_EVENT_TIMEZONE,
    reason: '',
    notifyParticipants: true,
    resetManualOverrides: true,
  });
  const [scheduleHistory, setScheduleHistory] = useState<CompetitionScheduleHistoryItem[]>([]);
  const [scheduleConfirm, setScheduleConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    requiresExpiredReopenConfirmation: boolean;
  } | null>(null);

  const [roomCodeInput, setRoomCodeInput] = useState(selectedEvent.room?.roomCode || '');
  const [roomLocked, setRoomLocked] = useState(Boolean(selectedEvent.room?.isLocked));
  const [roomActive, setRoomActive] = useState(selectedEvent.room?.isActive ?? true);
  const [checklist, setChecklist] = useState<ChecklistPayload | null>(null);
  const [versions, setVersions] = useState<EventVersionItem[]>([]);
  const [templateName, setTemplateName] = useState('');

  // --- Studio state ---
  const [challenges, setChallenges] = useState<CyberWarAdminChallenge[]>([]);
  const [studioTab, setStudioTab] = useState<'manual' | 'ai' | 'import' | 'categories'>('manual');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [manualForm, setManualForm] = useState({
    title: '',
    category: bootstrap.categories[0]?.name || 'Web Security',
    cyberWarDifficulty: 'Operator',
    pool: 'Standard',
    basePoints: 200,
    flag: '',
    flagFormat: 'KALI3977{...}',
    randomizedPerParticipant: false,
    flagTemplate: 'KALI3977{CW_{{SEED_SHORT}}}',
    partialCreditEnabled: false,
    isTieBreaker: false,
    requiresIsolationInfra: false,
    description: '',
    hintsText: '',
    hintPenaltiesText: '25',
    dependenciesText: '',
    referenceWalkthrough: '',
    attachmentName: '',
    attachmentContent: '',
  });
  const [aiForm, setAiForm] = useState({
    topic: '',
    category: bootstrap.categories[0]?.name || 'Web Security',
    cyberWarDifficulty: 'Specialist',
    pool: 'Standard',
    basePoints: 300,
    randomizedPerParticipant: true,
  });
  const [importJsonText, setImportJsonText] = useState(
    JSON.stringify(
      {
        title: 'Imported Solo Forensics Scenario',
        category: 'Digital Forensics',
        cyberWarDifficulty: 'Operator',
        pool: 'Standard',
        basePoints: 250,
        flag: 'KALI3977{CW_SAMPLE_IMPORT_FLAG}',
        description: 'Analyze the supplied audit trail and recover the forged operator token.',
        hints: ['Inspect HTTP headers near timestamp 09:14 UTC.'],
        hintPenalties: [25],
        referenceWalkthrough: 'Decode base64 payload in line 42.',
      },
      null,
      2,
    ),
  );
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const tz = selectedEvent.timezone || DEFAULT_EVENT_TIMEZONE;
    setEditDraft({
      name: selectedEvent.name,
      description: selectedEvent.description,
      instructions: selectedEvent.instructions,
      eligibilityNotes: selectedEvent.eligibilityNotes,
      totalCapacity: selectedEvent.totalCapacity,
      registrationOpen: selectedEvent.registrationOpen,
      approvalRequired: selectedEvent.approvalRequired,
      rulesText: selectedEvent.rulesText,
      materialRulesChange: false,
      registrationConfig: normalizeRegistrationConfig(selectedEvent.registrationConfigJson),
      pointsMode: selectedEvent.scoringConfigJson?.pointsMode ?? 'fixed',
      partialCreditEnabled: selectedEvent.scoringConfigJson?.partialCreditEnabled ?? true,
      hintPenaltyMode: selectedEvent.scoringConfigJson?.hintPenaltyMode ?? 'fixed',
      wrongFlagPenalty: selectedEvent.scoringConfigJson?.wrongFlagPenalty ?? 0,
      bonusEnabled: selectedEvent.scoringConfigJson?.bonusEnabled ?? true,
      tieBreakChallengeId: selectedEvent.scoringConfigJson?.tieBreakChallengeId ?? null,
      changeSummary: '',
      emergencyJustification: '',
    });
    setScheduleDraft({
      startsAt: toDatetimeLocalInTimezone(selectedEvent.startsAt, tz),
      endsAt: toDatetimeLocalInTimezone(selectedEvent.endsAt, tz),
      registrationOpensAt: toDatetimeLocalInTimezone(selectedEvent.registrationOpensAt, tz),
      registrationDeadline: toDatetimeLocalInTimezone(selectedEvent.registrationDeadline, tz),
      timezone: tz,
      reason: '',
      notifyParticipants: true,
      resetManualOverrides: true,
    });
    setRoomCodeInput(selectedEvent.room?.roomCode || '');
    setRoomLocked(Boolean(selectedEvent.room?.isLocked));
    setRoomActive(selectedEvent.room?.isActive ?? true);
  }, [selectedEvent]);

  const loadBuilderMeta = async () => {
    try {
      const [cl, ver, schedHist, chRes] = await Promise.all([
        apiFetch<ChecklistPayload>(`/api/admin/cyber-war/events/${selectedEvent.id}/checklist`),
        apiFetch<{ versions: EventVersionItem[] }>(
          `/api/admin/cyber-war/events/${selectedEvent.id}/versions`,
        ),
        apiFetch<{ history: CompetitionScheduleHistoryItem[] }>(
          `/api/admin/cyber-war/events/${selectedEvent.id}/schedule-history`,
        ),
        canManageChallenges
          ? apiFetch<{ challenges: CyberWarAdminChallenge[] }>(
              `/api/admin/cyber-war/events/${selectedEvent.id}/challenges`,
            )
          : Promise.resolve({ challenges: [] }),
      ]);
      setChecklist(cl);
      setVersions(ver.versions);
      setScheduleHistory(schedHist.history || []);
      setChallenges(chRes.challenges);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Unable to load builder metadata.');
    }
  };

  useEffect(() => {
    void loadBuilderMeta();
  }, [selectedEvent.id, selectedEvent.version]);

  const handleSaveBuilder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save-builder');
    onFeedback(null, null);
    try {
      await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editDraft.name,
          description: editDraft.description,
          instructions: editDraft.instructions,
          eligibilityNotes: editDraft.eligibilityNotes,
          totalCapacity: Number(editDraft.totalCapacity),
          registrationOpen: editDraft.registrationOpen,
          approvalRequired: editDraft.approvalRequired,
          rulesText: editDraft.rulesText,
          materialRulesChange: editDraft.materialRulesChange,
          registrationConfigJson: editDraft.registrationConfig,
          changeSummary: editDraft.changeSummary,
          emergencyJustification: editDraft.emergencyJustification || undefined,
          scoringConfig: {
            pointsMode: editDraft.pointsMode,
            partialCreditEnabled: editDraft.partialCreditEnabled,
            hintPenaltyMode: editDraft.hintPenaltyMode,
            wrongFlagPenalty: Number(editDraft.wrongFlagPenalty),
            bonusEnabled: editDraft.bonusEnabled,
            speedBonusDisabled: true,
            tieBreakChallengeId: editDraft.tieBreakChallengeId,
          },
        }),
      });
      await Promise.all([onRefresh(), loadBuilderMeta()]);
      onFeedback('Competition configuration & version snapshot saved.', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Failed to save event changes.');
    } finally {
      setBusy(null);
    }
  };

  const submitScheduleUpdate = async (opts?: {
    confirmed?: boolean;
    confirmExpiredReopen?: boolean;
  }) => {
    setBusy('save-schedule');
    onFeedback(null, null);
    try {
      const tz = scheduleDraft.timezone.trim() || DEFAULT_EVENT_TIMEZONE;
      const nextStartIso = fromDatetimeLocalInTimezone(scheduleDraft.startsAt, tz);
      const nextEndIso = fromDatetimeLocalInTimezone(scheduleDraft.endsAt, tz);
      const nextRegOpenIso = scheduleDraft.registrationOpensAt
        ? fromDatetimeLocalInTimezone(scheduleDraft.registrationOpensAt, tz)
        : null;
      const nextRegDeadlineIso = scheduleDraft.registrationDeadline
        ? fromDatetimeLocalInTimezone(scheduleDraft.registrationDeadline, tz)
        : null;

      if (!nextStartIso || !nextEndIso) {
        onFeedback(null, 'Valid start and end date/time values are required.');
        return;
      }

      const token = await auth.currentUser?.getIdToken();
      const deviceSessionId =
        window.sessionStorage.getItem('kali3977_device_session_id') ||
        window.localStorage.getItem('kali3977_device_session_id');
      const resp = await fetch(`/api/admin/cyber-war/events/${selectedEvent.id}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(deviceSessionId ? { 'x-kali-session-id': deviceSessionId } : {}),
        },
        body: JSON.stringify({
          startsAt: nextStartIso,
          endsAt: nextEndIso,
          registrationOpensAt: nextRegOpenIso,
          registrationDeadline: nextRegDeadlineIso,
          timezone: tz,
          reason: scheduleDraft.reason.trim(),
          notifyParticipants: scheduleDraft.notifyParticipants,
          resetManualOverrides: scheduleDraft.resetManualOverrides,
          confirmed: Boolean(opts?.confirmed),
          confirmExpiredReopen: Boolean(opts?.confirmExpiredReopen),
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (resp.status === 409) {
        const warningsList: string[] = Array.isArray(data.warnings) ? data.warnings : [];
        const baseMsg = typeof data.error === 'string' ? data.error : 'Confirm schedule update?';
        const warningText = warningsList.length > 0 ? `\n\nWarnings:\n• ${warningsList.join('\n• ')}` : '';
        setScheduleConfirm({
          title: data.requiresExpiredReopenConfirmation
            ? 'Confirm Reactivating Expired Event Window?'
            : 'Confirm Official Schedule Change?',
          description:
            `${baseMsg}${warningText}\n\nNew window (${tz}): ${formatScheduleTimestamp(nextStartIso, tz)} → ${formatScheduleTimestamp(nextEndIso, tz)}`,
          confirmLabel: data.requiresExpiredReopenConfirmation
            ? 'Confirm Reactivate & Save Schedule'
            : 'Confirm & Update Schedule',
          requiresExpiredReopenConfirmation: Boolean(data.requiresExpiredReopenConfirmation),
        });
        return;
      }

      if (!resp.ok) {
        onFeedback(null, data.error || `Schedule update failed (${resp.status}).`);
        return;
      }

      setScheduleDraft((p) => ({ ...p, reason: '' }));
      await Promise.all([onRefresh(), loadBuilderMeta()]);
      const sentCount = Number(data.notificationsSentCount ?? 0);
      const warns = Array.isArray(data.warnings) && data.warnings.length > 0 ? ` Warnings: ${data.warnings.join(' | ')}` : '';
      onFeedback(
        data.deduplicated
          ? 'Schedule update already recorded (deduplicated).'
          : `Official schedule updated (${tz}) & persisted.${sentCount > 0 ? ` Dispatched ${sentCount} in-app notification(s).` : ''}${warns}`,
        null,
      );
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Schedule update failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleCreateSoloEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('create-event');
    onFeedback(null, null);
    try {
      const tz = newEventForm.timezone || DEFAULT_EVENT_TIMEZONE;
      const startsAtIso =
        fromDatetimeLocalInTimezone(newEventForm.startsAt, tz) || new Date(newEventForm.startsAt).toISOString();
      const endsAtIso =
        fromDatetimeLocalInTimezone(newEventForm.endsAt, tz) || new Date(newEventForm.endsAt).toISOString();
      await apiFetch('/api/admin/cyber-war/events', {
        method: 'POST',
        body: JSON.stringify({
          ...newEventForm,
          timezone: tz,
          startsAt: startsAtIso,
          endsAt: endsAtIso,
        }),
      });
      setCreateNewOpen(false);
      setNewEventForm((prev) => ({ ...prev, name: '', description: '' }));
      await onRefresh();
      onFeedback('New Individual / Solo CYBER WAR event created (Hidden / Draft until you open registration).', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Unable to create solo event.');
    } finally {
      setBusy(null);
    }
  };

  const handleRoomCodeAction = async (action: 'update' | 'regenerate') => {
    setBusy('room-code');
    onFeedback(null, null);
    try {
      const res = await apiFetch<{ room: { roomCode: string; isActive: boolean; isLocked: boolean } }>(
        `/api/admin/cyber-war/events/${selectedEvent.id}/room-code`,
        {
          method: 'POST',
          body: JSON.stringify({
            action,
            roomCode: action === 'update' ? roomCodeInput : undefined,
            isActive: roomActive,
            isLocked: roomLocked,
          }),
        },
      );
      setRoomCodeInput(res.room.roomCode);
      await onRefresh();
      onFeedback(
        action === 'regenerate'
          ? `Super Admin regenerated solo Room Code: ${res.room.roomCode}`
          : 'Solo Room Code settings updated.',
        null,
      );
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Room Code update failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleCreateManualChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('manual-ch');
    onFeedback(null, null);
    try {
      await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/challenges`, {
        method: 'POST',
        body: JSON.stringify({
          title: manualForm.title,
          category: manualForm.category,
          cyberWarDifficulty: manualForm.cyberWarDifficulty,
          pool: manualForm.pool,
          basePoints: Number(manualForm.basePoints),
          flag: manualForm.flag,
          flagFormat: manualForm.flagFormat,
          randomizedPerParticipant: manualForm.randomizedPerParticipant,
          flagTemplate: manualForm.randomizedPerParticipant ? manualForm.flagTemplate : null,
          partialCreditEnabled: manualForm.partialCreditEnabled,
          isTieBreaker: manualForm.isTieBreaker,
          requiresIsolationInfra: manualForm.requiresIsolationInfra,
          description: manualForm.description,
          hints: manualForm.hintsText.split('\n').map((s) => s.trim()).filter(Boolean),
          hintPenalties: manualForm.hintPenaltiesText
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isFinite(n)),
          dependencies: manualForm.dependenciesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          referenceWalkthrough: manualForm.referenceWalkthrough,
          attachmentName: manualForm.attachmentName || undefined,
          attachmentContent: manualForm.attachmentContent || undefined,
        }),
      });
      setManualForm((prev) => ({ ...prev, title: '', flag: '', description: '' }));
      await loadBuilderMeta();
      onFeedback('Manual challenge draft created. Run Test Harness before publishing.', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Unable to create challenge.');
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateAiDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('ai-ch');
    onFeedback(null, null);
    try {
      await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/challenges/ai-draft`, {
        method: 'POST',
        body: JSON.stringify(aiForm),
      });
      setAiForm((prev) => ({ ...prev, topic: '' }));
      await loadBuilderMeta();
      onFeedback(
        'AI-assisted draft generated in Draft state. Automated Test Harness + explicit Human Verification are mandatory before approval/publish.',
        null,
      );
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'AI draft generation failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleImportJson = async () => {
    setBusy('import-json');
    onFeedback(null, null);
    try {
      const parsed = JSON.parse(importJsonText);
      await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/challenges/import`, {
        method: 'POST',
        body: JSON.stringify({ manifest: parsed }),
      });
      await loadBuilderMeta();
      onFeedback('Challenge package imported in Draft state.', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'Invalid JSON challenge manifest.');
    } finally {
      setBusy(null);
    }
  };

  const handleZipFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy('import-zip');
    onFeedback(null, null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      const zipBase64 = btoa(binary);
      await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/challenges/import`, {
        method: 'POST',
        body: JSON.stringify({ zipBase64 }),
      });
      await loadBuilderMeta();
      onFeedback(`ZIP challenge archive "${file.name}" extracted & imported as Draft.`, null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'ZIP package import failed.');
    } finally {
      e.target.value = '';
      setBusy(null);
    }
  };

  if (mode === 'builder') {
    return (
      <div className="space-y-6">
        {/* Top Row: Super Admin Room Code + Quick Actions */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-emerald-500" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Super Admin Solo Room Code Control
                </h2>
              </div>
              <span className="rounded bg-slate-100 dark:bg-kali-elevated px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                Solo Only · No Team Codes
              </span>
            </div>

            {isSuperAdmin ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    aria-label="CYBER WAR Super Admin Room Code"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2 font-mono text-sm uppercase"
                  />
                  <button
                    type="button"
                    disabled={busy === 'room-code'}
                    onClick={() => void handleRoomCodeAction('update')}
                    className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    Save Room Code
                  </button>
                  <button
                    type="button"
                    disabled={busy === 'room-code'}
                    onClick={() => void handleRoomCodeAction('regenerate')}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 px-3 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={roomActive}
                      onChange={(e) => setRoomActive(e.target.checked)}
                    />
                    Room Active
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={roomLocked}
                      onChange={(e) => setRoomLocked(e.target.checked)}
                    />
                    {roomLocked ? <Lock className="h-3.5 w-3.5 text-amber-500" /> : <Unlock className="h-3.5 w-3.5 text-emerald-500" />}
                    Lock New Room Entries
                  </label>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    Usage Count: {selectedEvent.room?.usageCount ?? 0} / {selectedEvent.totalCapacity}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Room Code management is restricted exclusively to the Super Admin (Owner) account.
              </p>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Event Templates &amp; Creation
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!canBuilder}
                onClick={() => setCreateNewOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {createNewOpen ? 'Hide New Event Form' : 'New Solo Event'}
              </button>
              <button
                type="button"
                disabled={!canBuilder || busy === 'clone'}
                onClick={async () => {
                  setBusy('clone');
                  try {
                    await apiFetch(`/api/admin/cyber-war/events/${selectedEvent.id}/duplicate`, {
                      method: 'POST',
                    });
                    await onRefresh();
                    onFeedback('Cloned event into new Draft solo competition.', null);
                  } catch (err) {
                    onFeedback(null, err instanceof Error ? err.message : 'Clone failed.');
                  } finally {
                    setBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Duplicate Event
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Save current settings as template..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!canBuilder || templateName.trim().length < 3}
                onClick={async () => {
                  try {
                    await apiFetch('/api/admin/cyber-war/templates', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: templateName,
                        description: selectedEvent.description,
                        configJson: {
                          totalCapacity: selectedEvent.totalCapacity,
                          scoringConfigJson: selectedEvent.scoringConfigJson,
                          rulesText: selectedEvent.rulesText,
                        },
                      }),
                    });
                    setTemplateName('');
                    await onRefresh();
                    onFeedback('Saved reusable CYBER WAR template.', null);
                  } catch (err) {
                    onFeedback(null, err instanceof Error ? err.message : 'Template save failed.');
                  }
                }}
                className="rounded-lg border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50"
              >
                Save Template
              </button>
            </div>
          </div>
        </div>

        {createNewOpen && (
          <form
            onSubmit={handleCreateSoloEvent}
            className="rounded-xl border border-cyan-500/30 bg-white dark:bg-kali-surface p-5 space-y-3"
          >
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Create New Individual / Solo Competition (Team Participation Strictly Disabled)
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <input
                required
                value={newEventForm.name}
                onChange={(e) => setNewEventForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Event name (e.g. CYBER WAR Winter Qualifier)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <input
                type="number"
                min={5}
                max={2000}
                value={newEventForm.totalCapacity}
                onChange={(e) => setNewEventForm((p) => ({ ...p, totalCapacity: Number(e.target.value) }))}
                placeholder="Capacity"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <input
                type="datetime-local"
                value={newEventForm.startsAt}
                onChange={(e) => setNewEventForm((p) => ({ ...p, startsAt: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <input
                type="datetime-local"
                value={newEventForm.endsAt}
                onChange={(e) => setNewEventForm((p) => ({ ...p, endsAt: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
            </div>
            <textarea
              rows={2}
              value={newEventForm.description}
              onChange={(e) => setNewEventForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Competition overview & participant summary..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy === 'create-event'}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Create Solo Draft Event
            </button>
          </form>
        )}

        {/* Stage A-F Builder Workspace */}
        <form
          onSubmit={handleSaveBuilder}
          className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Competition Builder (Stages A–F) · {selectedEvent.name}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Mode: <strong className="text-emerald-700 dark:text-emerald-400">Individual / Solo Only</strong> · Speed Bonuses Permanently Disabled
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'A', label: 'A. Identity' },
                { id: 'B', label: 'B. Governance' },
                { id: 'C', label: 'C. Solo & Capacity' },
                { id: 'D', label: 'D. Scoring' },
                { id: 'E', label: 'E. Schedule' },
                { id: 'F', label: 'F. Checklist & Diffs' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setBuilderStage(st.id as typeof builderStage)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    builderStage === st.id
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {builderStage === 'A' && (
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="block font-medium mb-1">Official Event Name</label>
                <input
                  value={editDraft.name}
                  onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Event Code / Timezone</label>
                <input
                  disabled
                  value={`${selectedEvent.eventCode} · ${selectedEvent.timezone}`}
                  className="w-full rounded-lg border border-slate-200 dark:border-kali-border bg-slate-100 dark:bg-kali-surface px-3 py-2 font-mono text-slate-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDraft.description}
                  onChange={(e) => setEditDraft((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Participant Briefing &amp; Instructions</label>
                <textarea
                  rows={2}
                  value={editDraft.instructions}
                  onChange={(e) => setEditDraft((p) => ({ ...p, instructions: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                />
              </div>
            </div>
          )}

          {builderStage === 'B' && (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-medium mb-1">
                  Official CYBER WAR Rules (Current Version v{selectedEvent.governanceVersion})
                </label>
                <textarea
                  rows={5}
                  value={editDraft.rulesText}
                  onChange={(e) => setEditDraft((p) => ({ ...p, rulesText: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium mb-1">
                    Rules Revision Summary (Logged in Rules Version History)
                  </label>
                  <input
                    value={editDraft.changeSummary}
                    onChange={(e) => setEditDraft((p) => ({ ...p, changeSummary: e.target.value }))}
                    placeholder="Summarize what changed in this rules update..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">
                    Emergency Amendment Justification (Required if modifying rules during Live state)
                  </label>
                  <input
                    value={editDraft.emergencyJustification}
                    onChange={(e) => setEditDraft((p) => ({ ...p, emergencyJustification: e.target.value }))}
                    placeholder="Optional justification logged in competition version history..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-medium text-amber-700 dark:text-amber-300">
                <input
                  type="checkbox"
                  checked={editDraft.materialRulesChange}
                  onChange={(e) => setEditDraft((p) => ({ ...p, materialRulesChange: e.target.checked }))}
                />
                Material rules change — notify registered participants and require renewed rules acceptance
              </label>

              {Array.isArray(selectedEvent.rulesHistoryJson) && selectedEvent.rulesHistoryJson.length > 0 && (
                <div className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50 p-3 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Preserved Rules Version History ({selectedEvent.rulesHistoryJson.length})
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {[...selectedEvent.rulesHistoryJson].reverse().map((h) => (
                      <div
                        key={`${h.version}-${h.updatedAt}`}
                        className="rounded border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-bg p-2.5 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                            v{h.version} {h.materialChange ? '· MATERIAL CHANGE' : ''}
                          </span>
                          <span className="text-slate-500">
                            {h.updatedByEmail || 'system'} · {new Date(h.updatedAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{h.changeSummary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {builderStage === 'C' && (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-medium mb-1">Max Solo Capacity</label>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={editDraft.totalCapacity}
                    onChange={(e) => setEditDraft((p) => ({ ...p, totalCapacity: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                  />
                </div>
                <div className="flex flex-col justify-end gap-2">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editDraft.registrationConfig.requireRoomCode}
                      onChange={(e) =>
                        setEditDraft((p) => ({
                          ...p,
                          registrationConfig: {
                            ...p.registrationConfig,
                            requireRoomCode: e.target.checked,
                          },
                        }))
                      }
                    />
                    Require Official Super Admin Room Code
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editDraft.approvalRequired}
                      onChange={(e) => setEditDraft((p) => ({ ...p, approvalRequired: e.target.checked }))}
                    />
                    Require Manual Admin Approval
                  </label>
                </div>
                <div>
                  <label className="block font-medium mb-1">Eligibility Notes</label>
                  <input
                    value={editDraft.eligibilityNotes}
                    onChange={(e) => setEditDraft((p) => ({ ...p, eligibilityNotes: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                  />
                </div>
              </div>

              {/* Configurable Registration Form Fields */}
              <div className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Registration Form Fields Configuration
                  </span>
                  <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300">
                    Solo Only · Team Code Permanently Blocked
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {(
                    [
                      { key: 'fullName', label: 'Full Name' },
                      { key: 'institution', label: 'Campus / Institution' },
                      { key: 'studentId', label: 'Student / Enrollment ID' },
                      { key: 'academicCourseYear', label: 'Academic Year / Course' },
                      { key: 'email', label: 'Email Address' },
                    ] as Array<{ key: keyof CyberWarRegistrationConfig['fields']; label: string }>
                  ).map((f) => (
                    <div key={f.key}>
                      <label className="block font-medium mb-1">{f.label}</label>
                      <select
                        value={editDraft.registrationConfig.fields[f.key]}
                        onChange={(e) =>
                          setEditDraft((p) => ({
                            ...p,
                            registrationConfig: {
                              ...p.registrationConfig,
                              fields: {
                                ...p.registrationConfig.fields,
                                [f.key]: e.target.value as RegistrationFieldPolicy,
                              },
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-2.5 py-1.5"
                      >
                        <option value="required">Required</option>
                        <option value="optional">Optional</option>
                        <option value="disabled">Hidden / Disabled</option>
                      </select>
                    </div>
                  ))}
                </div>

                {/* Custom Registration Fields */}
                <div className="border-t border-slate-200 dark:border-kali-border pt-3 space-y-2">
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    Custom Registration Fields ({editDraft.registrationConfig.customFields.length})
                  </p>
                  {editDraft.registrationConfig.customFields.length > 0 && (
                    <div className="space-y-1.5">
                      {editDraft.registrationConfig.customFields.map((cf) => (
                        <div
                          key={cf.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-bg px-3 py-1.5"
                        >
                          <span>
                            <strong>{cf.label}</strong>{' '}
                            <span className="font-mono text-slate-500">
                              ({cf.type} · {cf.required ? 'required' : 'optional'})
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setEditDraft((p) => ({
                                ...p,
                                registrationConfig: {
                                  ...p.registrationConfig,
                                  customFields: p.registrationConfig.customFields.filter((x) => x.id !== cf.id),
                                },
                              }))
                            }
                            className="text-rose-600 dark:text-rose-400 font-semibold hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid gap-2 sm:grid-cols-12">
                    <input
                      value={newCustomField.label}
                      onChange={(e) => setNewCustomField((p) => ({ ...p, label: e.target.value }))}
                      placeholder="Custom field label (e.g. GitHub Handle)"
                      className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-2.5 py-1.5"
                    />
                    <select
                      value={newCustomField.type}
                      onChange={(e) =>
                        setNewCustomField((p) => ({
                          ...p,
                          type: e.target.value as 'text' | 'select' | 'checkbox',
                        }))
                      }
                      className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-2.5 py-1.5"
                    >
                      <option value="text">Text</option>
                      <option value="select">Select</option>
                      <option value="checkbox">Checkbox</option>
                    </select>
                    <input
                      value={newCustomField.optionsText}
                      onChange={(e) => setNewCustomField((p) => ({ ...p, optionsText: e.target.value }))}
                      placeholder={newCustomField.type === 'select' ? 'Comma-separated options' : 'Optional placeholder'}
                      className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-2.5 py-1.5"
                    />
                    <label className="sm:col-span-1 inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={newCustomField.required}
                        onChange={(e) => setNewCustomField((p) => ({ ...p, required: e.target.checked }))}
                      />
                      Req
                    </label>
                    <button
                      type="button"
                      disabled={newCustomField.label.trim().length < 2}
                      onClick={() => {
                        const rawId = newCustomField.label
                          .trim()
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, '_')
                          .replace(/^_+|_+$/g, '')
                          .slice(0, 32);
                        if (!rawId) return;
                        setEditDraft((p) => ({
                          ...p,
                          registrationConfig: {
                            ...p.registrationConfig,
                            customFields: [
                              ...p.registrationConfig.customFields.filter((x) => x.id !== rawId),
                              {
                                id: rawId,
                                label: newCustomField.label.trim(),
                                type: newCustomField.type,
                                required: newCustomField.required,
                                ...(newCustomField.type === 'select'
                                  ? {
                                      options: newCustomField.optionsText
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    }
                                  : { placeholder: newCustomField.optionsText.trim() || undefined }),
                              },
                            ],
                          },
                        }));
                        setNewCustomField({ label: '', type: 'text', required: false, optionsText: '' });
                      }}
                      className="sm:col-span-2 rounded-lg border border-emerald-500/40 px-2.5 py-1.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-40"
                    >
                      + Add Field
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {builderStage === 'D' && (
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Points Mode</label>
                <select
                  value={editDraft.pointsMode}
                  onChange={(e) => setEditDraft((p) => ({ ...p, pointsMode: e.target.value as 'fixed' | 'dynamic' }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                >
                  <option value="fixed">Fixed Points (Recommended)</option>
                  <option value="dynamic">Dynamic Decay</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Hint Penalty Mode</label>
                <select
                  value={editDraft.hintPenaltyMode}
                  onChange={(e) =>
                    setEditDraft((p) => ({ ...p, hintPenaltyMode: e.target.value as 'fixed' | 'percentage' | 'none' }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                >
                  <option value="fixed">Fixed Point Deduction</option>
                  <option value="percentage">Percentage Deduction</option>
                  <option value="none">Free Hints (No Penalty)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Wrong Flag Penalty (pts)</label>
                <input
                  type="number"
                  min={0}
                  value={editDraft.wrongFlagPenalty}
                  onChange={(e) => setEditDraft((p) => ({ ...p, wrongFlagPenalty: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Designated Tie-Breaker Challenge</label>
                <select
                  value={editDraft.tieBreakChallengeId ?? ''}
                  onChange={(e) =>
                    setEditDraft((p) => ({
                      ...p,
                      tieBreakChallengeId: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
                >
                  <option value="">None (Use isTieBreaker Flag)</option>
                  {challenges.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.title} ({ch.cyberWarDifficulty || ch.difficulty})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-4">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editDraft.partialCreditEnabled}
                    onChange={(e) => setEditDraft((p) => ({ ...p, partialCreditEnabled: e.target.checked }))}
                  />
                  Multi-Objective Partial Credit
                </label>
                <span className="rounded bg-emerald-500/10 px-2 py-1 font-mono text-emerald-700 dark:text-emerald-300">
                  Speed Bonuses: LOCKED OFF
                </span>
              </div>
            </div>
          )}

          {builderStage === 'E' && (
            <div className="space-y-5 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                    <Calendar className="h-4 w-4 text-emerald-500" />
                    Official Event Date, Time &amp; Timezone Management
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      canManageSchedule
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {canManageSchedule
                      ? 'Authorized (manage_schedule)'
                      : 'Read-Only (Restricted to Super Admin / Delegated)'}
                  </span>
                </div>

                {!canManageSchedule && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Only the Super Admin (or staff explicitly delegated the <code>manage_schedule</code> privilege) may modify competition dates, registration deadlines, or timezone.
                    </span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="block font-medium mb-1">Official Event Timezone (IANA)</label>
                    <select
                      disabled={!canManageSchedule}
                      value={
                        COMMON_IANA_TIMEZONES.includes(
                          scheduleDraft.timezone as (typeof COMMON_IANA_TIMEZONES)[number],
                        )
                          ? scheduleDraft.timezone
                          : '__custom__'
                      }
                      onChange={(e) => {
                        const nextTz = e.target.value === '__custom__' ? scheduleDraft.timezone : e.target.value;
                        setScheduleDraft((p) => ({
                          ...p,
                          timezone: nextTz,
                          startsAt: toDatetimeLocalInTimezone(selectedEvent.startsAt, nextTz),
                          endsAt: toDatetimeLocalInTimezone(selectedEvent.endsAt, nextTz),
                          registrationOpensAt: toDatetimeLocalInTimezone(selectedEvent.registrationOpensAt, nextTz),
                          registrationDeadline: toDatetimeLocalInTimezone(selectedEvent.registrationDeadline, nextTz),
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-3 py-2 disabled:opacity-60"
                    >
                      {COMMON_IANA_TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz === 'Asia/Kolkata' ? 'Asia/Kolkata (IST · Default)' : tz}
                        </option>
                      ))}
                      <option value="__custom__">Custom IANA Timezone...</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium mb-1">IANA Timezone Identifier</label>
                    <input
                      disabled={!canManageSchedule}
                      value={scheduleDraft.timezone}
                      onChange={(e) => setScheduleDraft((p) => ({ ...p, timezone: e.target.value }))}
                      placeholder="e.g. Asia/Kolkata or UTC"
                      className={`w-full rounded-lg border px-3 py-2 font-mono disabled:opacity-60 ${
                        isValidIanaTimezone(scheduleDraft.timezone)
                          ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg'
                          : 'border-rose-500 bg-rose-500/10'
                      }`}
                    />
                  </div>

                  <div className="flex flex-col justify-end gap-1.5">
                    <label className="inline-flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        disabled={!canManageSchedule}
                        checked={scheduleDraft.notifyParticipants}
                        onChange={(e) =>
                          setScheduleDraft((p) => ({ ...p, notifyParticipants: e.target.checked }))
                        }
                      />
                      Notify registered competitors &amp; staff
                    </label>
                    <label className="inline-flex items-center gap-2 font-medium text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        disabled={!canManageSchedule}
                        checked={scheduleDraft.resetManualOverrides}
                        onChange={(e) =>
                          setScheduleDraft((p) => ({ ...p, resetManualOverrides: e.target.checked }))
                        }
                      />
                      Reset manual overrides to follow updated schedule
                    </label>
                  </div>

                  <div>
                    <label className="block font-medium mb-1">
                      Competition Starts At ({scheduleDraft.timezone || 'UTC'})
                    </label>
                    <input
                      type="datetime-local"
                      disabled={!canManageSchedule}
                      value={scheduleDraft.startsAt}
                      onChange={(e) => setScheduleDraft((p) => ({ ...p, startsAt: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-3 py-2 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block font-medium mb-1">
                      Competition Ends At ({scheduleDraft.timezone || 'UTC'})
                    </label>
                    <input
                      type="datetime-local"
                      disabled={!canManageSchedule}
                      value={scheduleDraft.endsAt}
                      onChange={(e) => setScheduleDraft((p) => ({ ...p, endsAt: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-3 py-2 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block font-medium mb-1">Registration Opens At (Optional)</label>
                    <input
                      type="datetime-local"
                      disabled={!canManageSchedule}
                      value={scheduleDraft.registrationOpensAt}
                      onChange={(e) =>
                        setScheduleDraft((p) => ({ ...p, registrationOpensAt: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-3 py-2 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block font-medium mb-1">Registration Deadline (Optional)</label>
                    <input
                      type="datetime-local"
                      disabled={!canManageSchedule}
                      value={scheduleDraft.registrationDeadline}
                      onChange={(e) =>
                        setScheduleDraft((p) => ({ ...p, registrationDeadline: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-3 py-2 disabled:opacity-60"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-medium mb-1">
                      Schedule Change Audit Reason (Required after publication / registration)
                    </label>
                    <input
                      disabled={!canManageSchedule}
                      value={scheduleDraft.reason}
                      onChange={(e) => setScheduleDraft((p) => ({ ...p, reason: e.target.value }))}
                      placeholder="Explain why official dates/times or timezone are being updated..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-kali-bg px-3 py-2 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-kali-border">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    <Clock className="inline h-3.5 w-3.5 mr-1 text-cyan-500" />
                    Current Server Window:{' '}
                    <span className="font-mono">
                      {formatScheduleTimestamp(selectedEvent.startsAt, selectedEvent.timezone)} →{' '}
                      {formatScheduleTimestamp(selectedEvent.endsAt, selectedEvent.timezone)}
                    </span>
                  </div>
                  {canManageSchedule && (
                    <button
                      type="button"
                      disabled={busy === 'save-schedule'}
                      onClick={() => void submitScheduleUpdate({ confirmed: false })}
                      className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                    >
                      {busy === 'save-schedule' ? 'Validating & Applying...' : 'Save Official Schedule & Notify'}
                    </button>
                  )}
                </div>
              </div>

              {/* Permanent Schedule Change Audit History */}
              <div className="rounded-lg border border-slate-200 dark:border-kali-border p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                    <History className="h-4 w-4 text-cyan-500" />
                    Schedule Change Audit History ({scheduleHistory.length})
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Immutable record of previous schedule, updated schedule, actor, reason &amp; notification status
                  </span>
                </div>

                {scheduleHistory.length === 0 ? (
                  <p className="text-slate-500">No schedule modifications recorded yet for this competition.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="border-b border-slate-200 dark:border-kali-border text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Timestamp</th>
                          <th className="py-2 pr-3">Staff Actor</th>
                          <th className="py-2 pr-3">Previous Schedule</th>
                          <th className="py-2 pr-3">Updated Schedule</th>
                          <th className="py-2 pr-3">Reason &amp; Warnings</th>
                          <th className="py-2">Notifications</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-kali-border">
                        {scheduleHistory.map((h) => (
                          <tr key={h.id} className="align-top">
                            <td className="py-2 pr-3 font-mono whitespace-nowrap">
                              {new Date(h.createdAt).toLocaleString()}
                            </td>
                            <td className="py-2 pr-3 font-mono text-cyan-600 dark:text-cyan-400">
                              {h.changedByEmail || `Staff #${h.changedById ?? '?'}`}
                            </td>
                            <td className="py-2 pr-3 font-mono">
                              <div>{formatScheduleTimestamp(h.previousScheduleJson.startsAt, h.previousScheduleJson.timezone)}</div>
                              <div className="text-slate-500">→ {formatScheduleTimestamp(h.previousScheduleJson.endsAt, h.previousScheduleJson.timezone)}</div>
                            </td>
                            <td className="py-2 pr-3 font-mono text-emerald-700 dark:text-emerald-300">
                              <div>{formatScheduleTimestamp(h.newScheduleJson.startsAt, h.newScheduleJson.timezone)}</div>
                              <div className="text-slate-500">→ {formatScheduleTimestamp(h.newScheduleJson.endsAt, h.newScheduleJson.timezone)}</div>
                            </td>
                            <td className="py-2 pr-3">
                              <div className="font-medium text-slate-800 dark:text-slate-200">{h.reason}</div>
                              {Array.isArray(h.warningsJson) && h.warningsJson.length > 0 && (
                                <div className="mt-0.5 text-amber-600 dark:text-amber-300">
                                  <AlertTriangle className="inline h-3 w-3 mr-1" />
                                  {h.warningsJson.join(' | ')}
                                </div>
                              )}
                            </td>
                            <td className="py-2 font-mono whitespace-nowrap">
                              {h.notificationStatus || 'not_required'} ({h.notificationsSentCount ?? 0})
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {builderStage === 'F' && (
            <div className="grid gap-4 lg:grid-cols-2 text-xs">
              <div className="space-y-2 rounded-lg border border-slate-200 dark:border-kali-border p-3">
                <p className="font-semibold">
                  Pre-Publish Validation Checklist (
                  {checklist?.readyToPublish ?? checklist?.ready ? 'READY' : 'ACTION REQUIRED'})
                </p>
                {(checklist?.items ?? []).map((item) => (
                  <div key={item.key} className="flex items-start gap-2">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        item.ok ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    />
                    <div>
                      <span className="font-medium">{item.label}:</span>{' '}
                      <span className="text-slate-600 dark:text-slate-400">{item.detail}</span>
                    </div>
                  </div>
                ))}
                {(checklist?.stages ?? []).map((st) => (
                  <div key={st.stage} className="flex items-start gap-2">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        st.passed ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    />
                    <div>
                      <span className="font-medium">
                        {st.stage}. {st.label}:
                      </span>{' '}
                      <span className="text-slate-600 dark:text-slate-400">{st.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2 rounded-lg border border-slate-200 dark:border-kali-border p-3 max-h-60 overflow-y-auto">
                <p className="font-semibold">Version History &amp; Field Diffs</p>
                {versions.map((v) => (
                  <div key={v.id} className="border-b border-slate-200 dark:border-kali-border pb-2">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span>v{v.versionNumber} (Gov v{v.governanceVersion})</span>
                      <span className="text-slate-500">{new Date(v.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{v.changeSummary}</p>
                    {v.emergencyJustification && (
                      <p className="text-amber-600 dark:text-amber-300">
                        Justification: {v.emergencyJustification}
                      </p>
                    )}
                    {v.diffs.length > 0 && (
                      <p className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400">
                        Changed: {v.diffs.map((d) => d.field).join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {builderStage !== 'E' && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-kali-border pt-3">
              <input
                value={editDraft.changeSummary}
                onChange={(e) => setEditDraft((p) => ({ ...p, changeSummary: e.target.value }))}
                placeholder="Optional change summary for audit log..."
                className="min-w-[240px] flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={!canBuilder || busy === 'save-builder'}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {busy === 'save-builder' ? 'Saving...' : 'Save Configuration & New Version'}
              </button>
            </div>
          )}
        </form>

        <ConfirmDialog
          open={Boolean(scheduleConfirm)}
          title={scheduleConfirm?.title || ''}
          description={scheduleConfirm?.description || ''}
          confirmLabel={scheduleConfirm?.confirmLabel || 'Confirm Schedule Update'}
          destructive={Boolean(scheduleConfirm?.requiresExpiredReopenConfirmation)}
          onConfirm={() => {
            const reopen = Boolean(scheduleConfirm?.requiresExpiredReopenConfirmation);
            setScheduleConfirm(null);
            void submitScheduleUpdate({ confirmed: true, confirmExpiredReopen: reopen });
          }}
          onCancel={() => setScheduleConfirm(null)}
        />
      </div>
    );
  }

  // --- CHALLENGE STUDIO MODE ---
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              CYBER WAR Challenge Studio · 3 Creation Methods &amp; Lifecycle Gates
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              AI-generated drafts remain locked out of Approval/Publish until Automated Test Harness passes AND a human reviewer verifies them.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'manual', label: '1. Manual Author', icon: Wrench },
              { id: 'ai', label: '2. AI-Assisted Draft', icon: Sparkles },
              { id: 'import', label: '3. JSON / ZIP Import', icon: FileJson },
              { id: 'categories', label: '16+ Categories', icon: Layers },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTab(t.id as typeof studioTab)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                    studioTab === t.id
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {studioTab === 'manual' && (
          <form onSubmit={handleCreateManualChallenge} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                value={manualForm.title}
                onChange={(e) => setManualForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Challenge title"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <select
                value={manualForm.category}
                onChange={(e) => setManualForm((p) => ({ ...p, category: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              >
                {bootstrap.categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={manualForm.cyberWarDifficulty}
                onChange={(e) => setManualForm((p) => ({ ...p, cyberWarDifficulty: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              >
                {bootstrap.difficulties.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={manualForm.pool}
                onChange={(e) => setManualForm((p) => ({ ...p, pool: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              >
                {bootstrap.pools.map((pl) => (
                  <option key={pl} value={pl}>
                    Pool: {pl}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={manualForm.flag}
                onChange={(e) => setManualForm((p) => ({ ...p, flag: e.target.value }))}
                placeholder="Authoritative Flag e.g. KALI3977{...}"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2 font-mono"
              />
              <input
                type="number"
                min={10}
                max={5000}
                value={manualForm.basePoints}
                onChange={(e) => setManualForm((p) => ({ ...p, basePoints: Number(e.target.value) }))}
                placeholder="Base Points"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <input
                value={manualForm.dependenciesText}
                onChange={(e) => setManualForm((p) => ({ ...p, dependenciesText: e.target.value }))}
                placeholder="Prereq slugs (comma-separated, optional)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
            </div>

            <textarea
              required
              rows={2}
              value={manualForm.description}
              onChange={(e) => setManualForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Scenario briefing & investigative goal (min 10 chars)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <textarea
                rows={2}
                value={manualForm.hintsText}
                onChange={(e) => setManualForm((p) => ({ ...p, hintsText: e.target.value }))}
                placeholder="Hints (one per line)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <textarea
                rows={2}
                value={manualForm.referenceWalkthrough}
                onChange={(e) => setManualForm((p) => ({ ...p, referenceWalkthrough: e.target.value }))}
                placeholder="Reference walkthrough for test verification..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={manualForm.randomizedPerParticipant}
                  onChange={(e) => setManualForm((p) => ({ ...p, randomizedPerParticipant: e.target.checked }))}
                />
                Randomized Per-Participant Seed &amp; Flag
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={manualForm.isTieBreaker}
                  onChange={(e) => setManualForm((p) => ({ ...p, isTieBreaker: e.target.checked }))}
                />
                Designate Tie-Breaker
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={manualForm.requiresIsolationInfra}
                  onChange={(e) => setManualForm((p) => ({ ...p, requiresIsolationInfra: e.target.checked }))}
                />
                Requires External MicroVM/Container Runner
              </label>
              <button
                type="submit"
                disabled={!canManageChallenges || busy === 'manual-ch'}
                className="ml-auto rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                Create Challenge Draft
              </button>
            </div>
          </form>
        )}

        {studioTab === 'ai' && (
          <form onSubmit={handleGenerateAiDraft} className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                value={aiForm.topic}
                onChange={(e) => setAiForm((p) => ({ ...p, topic: e.target.value }))}
                placeholder="Topic e.g. SSRF metadata token leak or JWT kid injection"
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <select
                value={aiForm.category}
                onChange={(e) => setAiForm((p) => ({ ...p, category: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              >
                {bootstrap.categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={aiForm.cyberWarDifficulty}
                onChange={(e) => setAiForm((p) => ({ ...p, cyberWarDifficulty: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              >
                {bootstrap.difficulties.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={aiForm.randomizedPerParticipant}
                  onChange={(e) => setAiForm((p) => ({ ...p, randomizedPerParticipant: e.target.checked }))}
                />
                Generate Per-Participant HMAC Flag Template
              </label>
              <button
                type="submit"
                disabled={!canManageChallenges || busy === 'ai-ch'}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {busy === 'ai-ch' ? 'Generating Draft...' : 'Generate Unverified AI Draft'}
              </button>
            </div>
          </form>
        )}

        {studioTab === 'import' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-3">
              <div>
                <p className="font-semibold">Upload ZIP Archive (containing challenge.json + artifact file)</p>
                <p className="text-slate-500">Or paste JSON manifest directly below.</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 font-semibold text-slate-950 hover:bg-emerald-400">
                <Upload className="h-3.5 w-3.5" />
                Upload .ZIP Package
                <input type="file" accept=".zip" onChange={handleZipFileUpload} className="hidden" />
              </label>
            </div>
            <textarea
              rows={8}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg p-3 font-mono text-[11px]"
            />
            <button
              type="button"
              disabled={!canManageChallenges || busy === 'import-json'}
              onClick={() => void handleImportJson()}
              className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              Validate &amp; Import JSON Manifest
            </button>
          </div>
        )}

        {studioTab === 'categories' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name (e.g. OT / ICS Security)"
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <input
                value={newCategoryDesc}
                onChange={(e) => setNewCategoryDesc(e.target.value)}
                placeholder="Short description"
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-3 py-2"
              />
              <button
                type="button"
                disabled={!canManageChallenges || newCategoryName.trim().length < 2}
                onClick={async () => {
                  try {
                    await apiFetch('/api/admin/cyber-war/categories', {
                      method: 'POST',
                      body: JSON.stringify({ name: newCategoryName, description: newCategoryDesc }),
                    });
                    setNewCategoryName('');
                    setNewCategoryDesc('');
                    await onRefresh();
                    onFeedback('Category added.', null);
                  } catch (err) {
                    onFeedback(null, err instanceof Error ? err.message : 'Category error.');
                  }
                }}
                className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Add Category
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {bootstrap.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2"
                >
                  <div>
                    <p className="font-semibold">{cat.name}</p>
                    <p className="text-[11px] text-slate-500">{cat.isDefault ? 'Core' : 'Custom'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/cyber-war/categories/${cat.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isActive: !cat.isActive }),
                      });
                      await onRefresh();
                    }}
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      cat.isActive
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-kali-elevated text-slate-500'
                    }`}
                  >
                    {cat.isActive ? 'Active' : 'Hidden'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Challenge Inventory Table with Test Harness & Lifecycle Transitions */}
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Event Challenge Pipeline ({challenges.length})
          </h3>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            External VM Runner:{' '}
            {bootstrap.externalRunner.configured ? 'CONNECTED' : 'NOT CONFIGURED (Artifact Scenarios Ready)'}
          </span>
        </div>

        <div className="space-y-3">
          {challenges.map((ch) => (
            <div
              key={ch.id}
              className="rounded-xl border border-slate-200 dark:border-kali-border p-4 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
                      [{ch.pool}] · {ch.cyberWarDifficulty || ch.difficulty} · {ch.category}
                    </span>
                    <span className="rounded bg-slate-100 dark:bg-kali-elevated px-2 py-0.5 font-mono text-[11px]">
                      State: {ch.lifecycleState}
                    </span>
                    {ch.aiAssistedDraft && (
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                          ch.humanVerified
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {ch.humanVerified ? 'AI Draft · Human Verified' : 'AI Draft · Needs Human Verification'}
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                        ch.testHarnessStatus === 'passed'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : ch.testHarnessStatus === 'failed'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : 'bg-slate-100 dark:bg-kali-elevated text-slate-500'
                      }`}
                    >
                      Tests: {ch.testHarnessStatus}
                    </span>
                    {ch.requiresIsolationInfra && (
                      <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] text-rose-600 dark:text-rose-300">
                        Needs External Runner
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {ch.title}{' '}
                    <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                      ({ch.basePoints} pts · {ch.solveCount} solves)
                    </span>
                  </p>
                  {ch.recentTestRun && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Last Test Harness: {ch.recentTestRun.summary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canManageChallenges}
                    onClick={async () => {
                      try {
                        const res = await apiFetch<{ suite: { summary: string; passed: boolean } }>(
                          `/api/admin/cyber-war/challenges/${ch.id}/test`,
                          { method: 'POST' },
                        );
                        await loadBuilderMeta();
                        onFeedback(
                          `Test harness for "${ch.title}": ${res.suite.summary}`,
                          res.suite.passed ? null : res.suite.summary,
                        );
                      } catch (err) {
                        onFeedback(null, err instanceof Error ? err.message : 'Test run failed.');
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded border border-cyan-500/40 px-2.5 py-1.5 font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/10"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    Run Tests
                  </button>

                  {!ch.humanVerified && canVerifyAi && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/cyber-war/challenges/${ch.id}/verify-human`, {
                          method: 'POST',
                          body: JSON.stringify({ verified: true }),
                        });
                        await loadBuilderMeta();
                        onFeedback(`Human verification recorded for "${ch.title}".`, null);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1.5 font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verify Human
                    </button>
                  )}

                  <select
                    aria-label={`Change lifecycle state for ${ch.title}`}
                    value={ch.lifecycleState}
                    onChange={async (e) => {
                      try {
                        await apiFetch(`/api/admin/cyber-war/challenges/${ch.id}/lifecycle`, {
                          method: 'POST',
                          body: JSON.stringify({ targetState: e.target.value }),
                        });
                        await loadBuilderMeta();
                        onFeedback(`"${ch.title}" moved to ${e.target.value}.`, null);
                      } catch (err) {
                        onFeedback(null, err instanceof Error ? err.message : 'Transition blocked.');
                      }
                    }}
                    className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-bg px-2 py-1.5 font-medium"
                  >
                    {LIFECYCLE_TRANSITIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
