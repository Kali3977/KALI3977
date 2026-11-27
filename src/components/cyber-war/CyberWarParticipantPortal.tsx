import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Flag,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_EVENT_TIMEZONE,
  formatScheduleTimestamp,
  normalizeRegistrationConfig,
  resolveRegistrationStatusBadge,
} from '../../lib/domain/cyber-war-lifecycle';
import { CyberWarLeaderboard } from './CyberWarLeaderboard';
import {
  CompetitionWaitingRoomBanner,
  CyberWarEngagementPanel,
} from './CyberWarEngagementPanel';
import type {
  CompetitionAccessWindowState,
  CompetitionScheduleHistoryItem,
  CyberWarRegistrationConfig,
  CyberWarRulesHistoryEntry,
  RegistrationStatus,
} from './types';

interface CyberWarEventSummary {
  id: number;
  slug: string;
  eventCode: string | null;
  name: string;
  description: string;
  instructions: string;
  participationMode: string;
  lifecycleState: string;
  totalCapacity: number;
  registeredCount: number;
  registrationOpen: boolean;
  registrationStatus?: RegistrationStatus;
  registrationBadgeLabel?: string;
  registrationConfigJson?: CyberWarRegistrationConfig;
  rulesHistoryJson?: CyberWarRulesHistoryEntry[];
  approvalRequired: boolean;
  freezeLeaderboard: boolean;
  submissionsDisabled: boolean;
  governanceVersion: number;
  timezone: string;
  registrationOpensAt?: string | null;
  registrationDeadline?: string | null;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  rulesText?: string;
  accessWindow?: CompetitionAccessWindowState;
}

interface CyberWarChallengeItem {
  id: number;
  slug: string;
  title: string;
  category: string;
  cyberWarDifficulty: string;
  pool: string;
  description: string;
  basePoints: number;
  partialCreditEnabled: boolean;
  isTieBreaker: boolean;
  isAdvanced: boolean;
  flagFormat: string;
  solveCount: number;
  solved: boolean;
  lockedByDependency: boolean;
  missingPrereqs: string[];
  requiresIsolationInfra: boolean;
  blockedByInfra: boolean;
  attachmentName: string | null;
  evidenceVariantText: string | null;
  instanceSeed: string | null;
  resetCount: number;
  draftAnswer?: string;
  checkpointNotes?: string;
  checkpointJson?: Record<string, unknown>;
  attemptCount?: number;
  lastSavedAt?: string | null;
  lastClientSeq?: number;
  expiresAt?: string | null;
  environmentStatus?: string;
  hints: Array<{
    index: number;
    penaltyPoints: number;
    unlocked: boolean;
    text: string | null;
  }>;
  objectives: Array<{
    id: string;
    title: string;
    description?: string;
    points: number;
    optional: boolean;
    hidden: boolean;
    stage: number;
    completed: boolean;
  }>;
  explanationAfterSolve: string | null;
}

interface SessionStatePayload {
  serverNow: string;
  accessWindow: CompetitionAccessWindowState;
  registration: {
    playerId: string;
    status: string;
    governanceVersionAccepted: number;
    startedCompetingAt: string | null;
    lastActivityAt: string | null;
    lastSyncedAt: string | null;
    completedStageIds: string[];
    earnedBadges: string[];
    totalMeasuredActiveMs: number;
  } | null;
  scoreSummary: {
    totalScore: number;
    solvedCount: number;
    partialObjectiveCount: number;
    hintPenaltyTotal: number;
    attemptCount: number;
  };
  solvedChallengeIds: number[];
  unlockedHintsByChallenge: Record<number, number[]>;
  instances: Array<{
    challengeId: number;
    instanceSeed: string;
    unlockedObjectiveIds: string[];
    draftAnswer: string;
    checkpointNotes: string;
    checkpointJson: Record<string, unknown>;
    attemptCount: number;
    lastSavedAt: string | null;
    lastClientSeq: number;
    expiresAt: string | null;
    environmentStatus: string;
    openedAt: string | null;
    solvedAt: string | null;
    resetCount: number;
  }>;
  submissions: Array<{
    id: number;
    challengeId: number;
    challengeTitle: string;
    submittedFlagMasked: string;
    isCorrect: boolean;
    pointsAwarded: number;
    createdAt: string;
  }>;
  expiredOrResetAlerts: Array<{
    challengeId: number;
    challengeTitle: string;
    solved: boolean;
  }>;
  scheduleNotices: CompetitionScheduleHistoryItem[];
}

interface PendingLocalDraft {
  draftAnswer: string;
  checkpointNotes: string;
  clientSeq: number;
  updatedAt: string;
}

type SyncStatus = 'synced' | 'saving' | 'offline_queued' | 'error';

interface IncidentItem {
  id: number;
  incidentCode: string;
  category: string;
  severity: string;
  title: string;
  description: string;
  status: string;
  legalHold: boolean;
  reviewNote: string | null;
  appealNote: string | null;
  createdAt: string;
}

function formatCountdownWindow(startsAtIso: string, endsAtIso: string, lifecycleState: string): string {
  if (lifecycleState === 'Ended' || lifecycleState === 'Completed' || lifecycleState === 'Archived') {
    return 'Competition Ended';
  }
  const nowMs = Date.now();
  const startMs = new Date(startsAtIso).getTime();
  const endMs = new Date(endsAtIso).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 'Schedule TBD';

  const fmtSpan = (diff: number) => {
    const sec = Math.max(0, Math.floor(diff / 1000));
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  };

  if (nowMs < startMs) return `Starts in ${fmtSpan(startMs - nowMs)}`;
  if (nowMs <= endMs) return `Ends in ${fmtSpan(endMs - nowMs)}`;
  return 'Competition Deadline Passed';
}

function pendingDraftStorageKey(userId: number, competitionId: number, challengeId: number): string {
  return `cw_pending_draft:${userId}:${competitionId}:${challengeId}`;
}

function readPendingDraft(userId: number, competitionId: number, challengeId: number): PendingLocalDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(pendingDraftStorageKey(userId, competitionId, challengeId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingLocalDraft;
    if (typeof parsed.draftAnswer === 'string' && typeof parsed.checkpointNotes === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writePendingDraft(
  userId: number,
  competitionId: number,
  challengeId: number,
  payload: PendingLocalDraft,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      pendingDraftStorageKey(userId, competitionId, challengeId),
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota restrictions
  }
}

function clearPendingDraft(userId: number, competitionId: number, challengeId: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(pendingDraftStorageKey(userId, competitionId, challengeId));
  } catch {
    // Ignore
  }
}

function collectPendingDraftsForEvent(
  userId: number,
  competitionId: number,
): Array<{ challengeId: number; draft: PendingLocalDraft }> {
  if (typeof window === 'undefined') return [];
  const prefix = `cw_pending_draft:${userId}:${competitionId}:`;
  const results: Array<{ challengeId: number; draft: PendingLocalDraft }> = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const chId = Number(key.slice(prefix.length));
      if (!Number.isFinite(chId)) continue;
      const draft = readPendingDraft(userId, competitionId, chId);
      if (draft) results.push({ challengeId: chId, draft });
    }
  } catch {
    // Ignore
  }
  return results;
}

export const CyberWarParticipantPortal: React.FC = () => {
  const { user, loginWithGoogle, apiFetch, lastWsEvent } = useAuth();

  const [events, setEvents] = useState<CyberWarEventSummary[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [eventDetail, setEventDetail] = useState<any>(null);
  const [externalRunner, setExternalRunner] = useState<{ configured: boolean; executionMode: string } | null>(null);
  const [subTab, setSubTab] = useState<'overview' | 'challenges' | 'leaderboard' | 'disputes'>('overview');
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Registration Form (Single-Button Entry · Configurable Fields · Solo Room Code Only — NO Team Code)
  const [regFormOpen, setRegFormOpen] = useState(false);
  const [regFullName, setRegFullName] = useState('');
  const [regInstitution, setRegInstitution] = useState('');
  const [regStudentId, setRegStudentId] = useState('');
  const [regAcademicCourseYear, setRegAcademicCourseYear] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regCustomValues, setRegCustomValues] = useState<Record<string, string | boolean>>({});
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [dataCollectionAccepted, setDataCollectionAccepted] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [showRulesHistory, setShowRulesHistory] = useState(false);
  const [reacceptingRules, setReacceptingRules] = useState(false);

  // Challenges Arena & Persistent Session State
  const [challenges, setChallenges] = useState<CyberWarChallengeItem[]>([]);
  const [sessionState, setSessionState] = useState<SessionStatePayload | null>(null);
  const [myScore, setMyScore] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [selectedChallengeId, setSelectedChallengeId] = useState<number | null>(null);
  const [poolFilter, setPoolFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [diffFilter, setDiffFilter] = useState<string>('All');
  const [flagDrafts, setFlagDrafts] = useState<Record<number, string>>({});
  const [notesDrafts, setNotesDrafts] = useState<Record<number, string>>({});
  const [clientSeqs, setClientSeqs] = useState<Record<number, number>>({});
  const [submittingFlag, setSubmittingFlag] = useState(false);

  // Sync / Network Resilience State
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [scheduleAlertMsg, setScheduleAlertMsg] = useState<string | null>(null);
  const saveTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const flagDraftsRef = useRef<Record<number, string>>({});
  const notesDraftsRef = useRef<Record<number, string>>({});
  const clientSeqsRef = useRef<Record<number, number>>({});

  flagDraftsRef.current = flagDrafts;
  notesDraftsRef.current = notesDrafts;
  clientSeqsRef.current = clientSeqs;

  // Disputes & Appeals
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [incForm, setIncForm] = useState({
    category: 'scoring_dispute',
    severity: 'medium',
    title: '',
    description: '',
  });
  const [appealNotes, setAppealNotes] = useState<Record<number, string>>({});
  const [countdownText, setCountdownText] = useState<string>('');

  const loadEvents = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        events: CyberWarEventSummary[];
        externalRunner: { configured: boolean; executionMode: string };
      }>('/api/cyber-war/events');
      setEvents(res.events);
      setExternalRunner(res.externalRunner);
      if (res.events.length > 0 && !selectedEventId) {
        const official = res.events.find((e) => e.slug === 'cyber-war-2026') || res.events[0];
        setSelectedEventId(official.id);
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to load CYBER WAR event catalog.',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadEventDetail = async (eventId: number) => {
    try {
      const detail = await apiFetch<any>(`/api/cyber-war/events/${eventId}`);
      setEventDetail(detail);
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to load event details.',
      });
    }
  };

  const persistProgressToServer = useCallback(
    async (
      eventId: number,
      chId: number,
      draftAnswer: string,
      checkpointNotes: string,
      seq: number,
    ): Promise<boolean> => {
      if (!user) return false;
      setSyncStatus('saving');
      setSyncErrorMsg(null);
      try {
        const res = await apiFetch<{
          savedAt: string;
          serverSeq: number;
          staleIgnored: boolean;
        }>(`/api/cyber-war/events/${eventId}/challenges/${chId}/progress`, {
          method: 'PUT',
          body: JSON.stringify({
            clientSeq: seq,
            draftAnswer,
            checkpointNotes,
          }),
        });
        clearPendingDraft(user.id, eventId, chId);
        const remaining = collectPendingDraftsForEvent(user.id, eventId).length;
        setPendingCount(remaining);
        setClientSeqs((prev) => ({ ...prev, [chId]: Math.max(prev[chId] ?? 0, res.serverSeq) }));
        setLastSyncedAt(res.savedAt);
        setSyncStatus(remaining > 0 ? 'offline_queued' : 'synced');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to sync progress.';
        const isDeadline = msg.toLowerCase().includes('deadline') || msg.toLowerCase().includes('closed');
        if (isDeadline) {
          clearPendingDraft(user.id, eventId, chId);
          setPendingCount(collectPendingDraftsForEvent(user.id, eventId).length);
          setSyncStatus('error');
          setSyncErrorMsg(msg);
        } else {
          writePendingDraft(user.id, eventId, chId, {
            draftAnswer,
            checkpointNotes,
            clientSeq: seq,
            updatedAt: new Date().toISOString(),
          });
          setPendingCount(collectPendingDraftsForEvent(user.id, eventId).length);
          setSyncStatus(navigator.onLine ? 'error' : 'offline_queued');
          setSyncErrorMsg(navigator.onLine ? msg : null);
        }
        return false;
      }
    },
    [apiFetch, user?.id],
  );

  const flushPendingDrafts = useCallback(
    async (eventId: number, pastDeadline = false) => {
      if (!user) return;
      const pending = collectPendingDraftsForEvent(user.id, eventId);
      if (pending.length === 0) {
        setPendingCount(0);
        return;
      }
      if (pastDeadline) {
        for (const item of pending) {
          clearPendingDraft(user.id, eventId, item.challengeId);
        }
        setPendingCount(0);
        setSyncStatus('error');
        setSyncErrorMsg('Competition deadline passed while offline; buffered unsaved edits could not be submitted.');
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setPendingCount(pending.length);
        setSyncStatus('offline_queued');
        return;
      }

      let syncedAny = false;
      for (const item of pending) {
        const ok = await persistProgressToServer(
          eventId,
          item.challengeId,
          item.draft.draftAnswer,
          item.draft.checkpointNotes,
          item.draft.clientSeq,
        );
        if (ok) syncedAny = true;
      }
      if (syncedAny) {
        setStatusMsg({
          ok: true,
          text: 'Connection restored — buffered challenge drafts & checkpoints synced with server.',
        });
      }
    },
    [persistProgressToServer, user?.id],
  );

  const loadSessionState = useCallback(
    async (eventId: number) => {
      if (!user) return;
      try {
        const snap = await apiFetch<SessionStatePayload>(
          `/api/cyber-war/events/${eventId}/session-state`,
        );
        setSessionState(snap);
        setMyScore(snap.scoreSummary.totalScore);
        setSolvedCount(snap.scoreSummary.solvedCount);
        setLastSyncedAt(snap.registration?.lastSyncedAt || snap.serverNow);

        const solvedSet = new Set(snap.solvedChallengeIds);
        const nextFlags: Record<number, string> = {};
        const nextNotes: Record<number, string> = {};
        const nextSeqs: Record<number, number> = {};

        for (const inst of snap.instances) {
          const pending = readPendingDraft(user.id, eventId, inst.challengeId);
          if (pending && !solvedSet.has(inst.challengeId) && !snap.accessWindow.isPastDeadline) {
            nextFlags[inst.challengeId] = pending.draftAnswer;
            nextNotes[inst.challengeId] = pending.checkpointNotes;
            nextSeqs[inst.challengeId] = Math.max(inst.lastClientSeq ?? 0, pending.clientSeq);
          } else {
            if (pending && (solvedSet.has(inst.challengeId) || snap.accessWindow.isPastDeadline)) {
              clearPendingDraft(user.id, eventId, inst.challengeId);
            }
            nextFlags[inst.challengeId] = inst.draftAnswer ?? '';
            nextNotes[inst.challengeId] = inst.checkpointNotes ?? '';
            nextSeqs[inst.challengeId] = inst.lastClientSeq ?? 0;
          }
        }

        // Preserve any pending local drafts for challenges not yet instantiated on server
        for (const item of collectPendingDraftsForEvent(user.id, eventId)) {
          if (snap.accessWindow.isPastDeadline || solvedSet.has(item.challengeId)) {
            clearPendingDraft(user.id, eventId, item.challengeId);
            continue;
          }
          if (!(item.challengeId in nextFlags)) {
            nextFlags[item.challengeId] = item.draft.draftAnswer;
            nextNotes[item.challengeId] = item.draft.checkpointNotes;
            nextSeqs[item.challengeId] = item.draft.clientSeq;
          }
        }

        setFlagDrafts((prev) => ({ ...prev, ...nextFlags }));
        setNotesDrafts((prev) => ({ ...prev, ...nextNotes }));
        setClientSeqs((prev) => ({ ...prev, ...nextSeqs }));

        const remainingPending = collectPendingDraftsForEvent(user.id, eventId);
        setPendingCount(remainingPending.length);
        if (remainingPending.length > 0) {
          await flushPendingDrafts(eventId, snap.accessWindow.isPastDeadline);
        } else {
          setSyncStatus('synced');
        }
      } catch {
        // Ignore if unauthenticated or offline
      }
    },
    [apiFetch, flushPendingDrafts, user?.id],
  );

  const loadChallenges = async (eventId: number) => {
    if (!user) return;
    try {
      const qs = new URLSearchParams();
      if (poolFilter !== 'All') qs.set('pool', poolFilter);
      if (categoryFilter !== 'All') qs.set('category', categoryFilter);
      if (diffFilter !== 'All') qs.set('difficulty', diffFilter);
      const res = await apiFetch<{
        challenges: CyberWarChallengeItem[];
        myScore: number;
        solvedCount: number;
      }>(`/api/cyber-war/events/${eventId}/challenges?${qs.toString()}`);
      setChallenges(res.challenges);
      setMyScore(res.myScore);
      setSolvedCount(res.solvedCount);
      if (res.challenges.length > 0 && !res.challenges.some((c) => c.id === selectedChallengeId)) {
        setSelectedChallengeId(res.challenges[0].id);
      }
    } catch {
      // Unregistered users will see prompt on Challenge tab
    }
  };

  const loadIncidents = async (eventId: number) => {
    if (!user) return;
    try {
      const res = await apiFetch<{ incidents: IncidentItem[] }>(`/api/cyber-war/events/${eventId}/incidents`);
      setIncidents(res.incidents);
    } catch {
      // Ignore if unauthenticated
    }
  };

  useEffect(() => {
    void loadEvents();
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      setRegFullName((prev) => prev || user.displayName || user.username || '');
      setRegEmail((prev) => prev || user.email || '');
    }
  }, [user?.id, user?.displayName, user?.email, user?.username]);

  useEffect(() => {
    if (selectedEventId) {
      void loadEventDetail(selectedEventId);
      if (user) {
        void loadChallenges(selectedEventId);
        void loadSessionState(selectedEventId);
        void loadIncidents(selectedEventId);
      }
    }
  }, [selectedEventId, user?.id, poolFilter, categoryFilter, diffFilter]);

  // Network online / offline & visibility session recovery listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (selectedEventId && user) {
        void loadEventDetail(selectedEventId);
        void loadSessionState(selectedEventId);
        void loadChallenges(selectedEventId);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline_queued');
    };
    const handleVisible = () => {
      if (document.visibilityState === 'visible' && selectedEventId && user && navigator.onLine) {
        void loadSessionState(selectedEventId);
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisible);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [selectedEventId, user?.id, loadSessionState]);

  useEffect(() => {
    const targetEv = eventDetail?.event;
    if (!targetEv?.startsAt || !targetEv?.endsAt) return;
    const tick = () =>
      setCountdownText(formatCountdownWindow(targetEv.startsAt, targetEv.endsAt, targetEv.lifecycleState));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [eventDetail?.event?.startsAt, eventDetail?.event?.endsAt, eventDetail?.event?.lifecycleState]);

  // Real-time WebSocket refreshes (including schedule updates)
  useEffect(() => {
    if (!lastWsEvent || !selectedEventId) return;
    if (
      (lastWsEvent.type === 'cyberwar:announcement' ||
        lastWsEvent.type === 'cyberwar:control_state' ||
        lastWsEvent.type === 'cyberwar:schedule_updated') &&
      Number(lastWsEvent.competitionId) === selectedEventId
    ) {
      void loadEventDetail(selectedEventId);
      void loadEvents();
      if (user) void loadSessionState(selectedEventId);
      if (lastWsEvent.type === 'cyberwar:schedule_updated') {
        const reasonText = typeof lastWsEvent.reason === 'string' ? lastWsEvent.reason : 'Official schedule updated';
        setScheduleAlertMsg(`Super Admin updated the official event schedule: ${reasonText}. Timers & deadlines refreshed.`);
      }
    }
  }, [lastWsEvent, selectedEventId, user?.id]);

  // Measured active heartbeat when registered participant is viewing CYBER WAR portal
  useEffect(() => {
    if (!selectedEventId || !user || !eventDetail?.myRegistration) return;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void apiFetch(`/api/cyber-war/events/${selectedEventId}/heartbeat`, {
          method: 'POST',
          body: JSON.stringify({ deltaMs: 20_000 }),
        }).catch(() => {});
      }
    }, 20_000);
    return () => clearInterval(interval);
  }, [selectedEventId, user?.id, Boolean(eventDetail?.myRegistration)]);

  const activeChallenge = useMemo(
    () => challenges.find((c) => c.id === selectedChallengeId) || null,
    [challenges, selectedChallengeId],
  );

  const scheduleDraftSave = (chId: number, nextFlag: string, nextNotes: string) => {
    if (!user || !selectedEventId) return;
    if (sessionState?.accessWindow?.isPastDeadline) return;

    const nextSeq = (clientSeqsRef.current[chId] ?? 0) + 1;
    setClientSeqs((prev) => ({ ...prev, [chId]: nextSeq }));
    writePendingDraft(user.id, selectedEventId, chId, {
      draftAnswer: nextFlag,
      checkpointNotes: nextNotes,
      clientSeq: nextSeq,
      updatedAt: new Date().toISOString(),
    });
    setPendingCount(collectPendingDraftsForEvent(user.id, selectedEventId).length);

    if (saveTimersRef.current[chId]) clearTimeout(saveTimersRef.current[chId]);

    if (!navigator.onLine) {
      setSyncStatus('offline_queued');
      return;
    }

    setSyncStatus('saving');
    saveTimersRef.current[chId] = setTimeout(() => {
      void persistProgressToServer(selectedEventId, chId, nextFlag, nextNotes, nextSeq);
    }, 700);
  };

  const handleManualSaveCheckpoint = async (chId: number) => {
    if (!user || !selectedEventId) return;
    if (saveTimersRef.current[chId]) clearTimeout(saveTimersRef.current[chId]);
    const nextSeq = (clientSeqsRef.current[chId] ?? 0) + 1;
    setClientSeqs((prev) => ({ ...prev, [chId]: nextSeq }));
    const draft = flagDraftsRef.current[chId] ?? '';
    const notes = notesDraftsRef.current[chId] ?? '';
    writePendingDraft(user.id, selectedEventId, chId, {
      draftAnswer: draft,
      checkpointNotes: notes,
      clientSeq: nextSeq,
      updatedAt: new Date().toISOString(),
    });
    const ok = await persistProgressToServer(selectedEventId, chId, draft, notes, nextSeq);
    if (ok) {
      setStatusMsg({ ok: true, text: 'Challenge progress & notes checkpoint saved on server.' });
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return loginWithGoogle();
    if (!selectedEventId || registering) return;
    setRegistering(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ message: string; resumed?: boolean }>(
        `/api/cyber-war/events/${selectedEventId}/register`,
        {
          method: 'POST',
          body: JSON.stringify({
            roomCode: roomCodeInput.trim(),
            fullName: regFullName.trim(),
            institution: regInstitution.trim(),
            studentId: regStudentId.trim(),
            academicCourseYear: regAcademicCourseYear.trim(),
            contactEmail: regEmail.trim(),
            customDetails: regCustomValues,
            rulesAccepted,
            dataCollectionAccepted,
          }),
        },
      );
      setStatusMsg({ ok: true, text: res.message });
      setRoomCodeInput('');
      setRegFormOpen(false);
      await Promise.all([
        loadEventDetail(selectedEventId),
        loadChallenges(selectedEventId),
        loadSessionState(selectedEventId),
        loadEvents(),
      ]);
      setSubTab('challenges');
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Registration failed.' });
    } finally {
      setRegistering(false);
    }
  };

  const handleReacceptRules = async () => {
    if (!selectedEventId || !user || reacceptingRules) return;
    setReacceptingRules(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/cyber-war/events/${selectedEventId}/accept-rules`,
        {
          method: 'POST',
          body: JSON.stringify({ rulesAccepted: true }),
        },
      );
      setStatusMsg({ ok: true, text: res.message });
      await Promise.all([loadEventDetail(selectedEventId), loadSessionState(selectedEventId)]);
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to record rules acceptance.' });
    } finally {
      setReacceptingRules(false);
    }
  };

  const handleOpenInstance = async (chId: number) => {
    if (!selectedEventId) return;
    try {
      const res = await apiFetch<{ environmentNotice?: string | null }>(
        `/api/cyber-war/events/${selectedEventId}/challenges/${chId}/open`,
        { method: 'POST' },
      );
      if (res.environmentNotice) {
        setStatusMsg({ ok: true, text: res.environmentNotice });
      }
      await Promise.all([loadChallenges(selectedEventId), loadSessionState(selectedEventId)]);
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to open challenge.' });
    }
  };

  const handleResetInstance = async (chId: number) => {
    if (!selectedEventId) return;
    try {
      const res = await apiFetch<{ instanceSeed: string; resetCount: number; preservedNotice?: string }>(
        `/api/cyber-war/events/${selectedEventId}/challenges/${chId}/reset`,
        { method: 'POST' },
      );
      setStatusMsg({
        ok: true,
        text: `Challenge instance reset cleanly (#${res.resetCount}). Seed: ${res.instanceSeed}. ${res.preservedNotice || ''}`.trim(),
      });
      await Promise.all([loadChallenges(selectedEventId), loadSessionState(selectedEventId)]);
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to reset challenge.' });
    }
  };

  const handleUnlockHint = async (chId: number, hintIdx: number) => {
    if (!selectedEventId) return;
    try {
      const res = await apiFetch<{ penaltyPoints: number }>(
        `/api/cyber-war/events/${selectedEventId}/challenges/${chId}/hints/${hintIdx}/unlock`,
        { method: 'POST' },
      );
      setStatusMsg({
        ok: true,
        text:
          res.penaltyPoints > 0
            ? `Hint #${hintIdx + 1} unlocked (-${res.penaltyPoints} pts applied to score ledger).`
            : `Hint #${hintIdx + 1} unlocked.`,
      });
      await Promise.all([loadChallenges(selectedEventId), loadSessionState(selectedEventId)]);
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to unlock hint.' });
    }
  };

  const handleSubmitFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !activeChallenge) return;
    const currentDraft = (flagDrafts[activeChallenge.id] || '').trim();
    if (!currentDraft) return;
    setSubmittingFlag(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; kind?: string }>(
        `/api/cyber-war/events/${selectedEventId}/challenges/${activeChallenge.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ flag: currentDraft }),
        },
      );
      setStatusMsg({ ok: res.ok, text: res.message });
      if (res.ok && res.kind === 'full_solve') {
        setFlagDrafts((prev) => ({ ...prev, [activeChallenge.id]: '' }));
        if (user) clearPendingDraft(user.id, selectedEventId, activeChallenge.id);
      }
      await Promise.all([loadChallenges(selectedEventId), loadSessionState(selectedEventId)]);
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Flag verification failed.' });
    } finally {
      setSubmittingFlag(false);
    }
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !user) return;
    try {
      const res = await apiFetch<{ incident: IncidentItem }>(
        `/api/cyber-war/events/${selectedEventId}/incidents`,
        {
          method: 'POST',
          body: JSON.stringify(incForm),
        },
      );
      setStatusMsg({
        ok: true,
        text: `Complaint/Dispute submitted (${res.incident.incidentCode}). Independent staff review assigned.`,
      });
      setIncForm({ category: 'scoring_dispute', severity: 'medium', title: '', description: '' });
      await loadIncidents(selectedEventId);
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to submit incident.' });
    }
  };

  const handleAppealIncident = async (incidentId: number) => {
    if (!selectedEventId) return;
    const note = appealNotes[incidentId] || '';
    try {
      await apiFetch(`/api/cyber-war/events/${selectedEventId}/incidents/${incidentId}/appeal`, {
        method: 'POST',
        body: JSON.stringify({ appealNote: note }),
      });
      setStatusMsg({ ok: true, text: 'Formal appeal recorded for Super Admin / review board.' });
      await loadIncidents(selectedEventId);
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Appeal submission failed.' });
    }
  };

  if (loading && events.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center text-sm text-slate-600 dark:text-slate-300">
        Loading CYBER WAR solo championship portal...
      </div>
    );
  }

  if (!loading && events.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 dark:bg-kali-elevated/80 text-slate-500 dark:text-slate-400">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          No Public CYBER WAR Events Currently Open
        </h2>
        <p className="mx-auto max-w-md text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Upcoming official CYBER WAR events remain private until the Super Admin opens registration. Check back once registration is announced.
        </p>
      </div>
    );
  }

  const ev: CyberWarEventSummary | undefined = eventDetail?.event || events[0];
  const myReg = eventDetail?.myRegistration;
  const effectiveAccessWindow: CompetitionAccessWindowState | undefined =
    sessionState?.accessWindow || eventDetail?.accessWindow || ev?.accessWindow;
  const isPastDeadline = Boolean(effectiveAccessWindow?.isPastDeadline);
  const isStaffMember = ['owner', 'event_admin', 'moderator'].includes(user?.role || '');
  const regConfig = normalizeRegistrationConfig(ev?.registrationConfigJson);
  const rulesHistory: CyberWarRulesHistoryEntry[] = Array.isArray(ev?.rulesHistoryJson)
    ? ev.rulesHistoryJson
    : [];
  const registrationBadgeLabel =
    effectiveAccessWindow?.registrationBadgeLabel ||
    ev?.registrationBadgeLabel ||
    resolveRegistrationStatusBadge(
      ev?.registrationStatus || (ev?.registrationOpen ? 'open' : 'closed'),
    ).label;
  const isRegOpenBadge =
    ev?.registrationStatus === 'open' ||
    ev?.registrationStatus === 'reopened' ||
    Boolean(effectiveAccessWindow?.canRegister);

  return (
    <div className="space-y-6">
      {/* Official CYBER WAR Header Banner */}
      {ev && (
        <div className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-kali-surface p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="rounded-md bg-emerald-500/15 px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-300">
                  {ev.eventCode || 'EVT-CW-2026'}
                </span>
                <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-cyan-700 dark:text-cyan-300">
                  Individual / Solo Only (Teams Disabled)
                </span>
                <span
                  data-testid="cyberwar-registration-status-badge"
                  className={`rounded-md border px-2.5 py-1 ${
                    isRegOpenBadge
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  Registration: {registrationBadgeLabel}
                </span>
                <span
                  data-testid="cyberwar-competition-status-badge"
                  className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-slate-700 dark:text-slate-200"
                >
                  Competition: {ev.lifecycleState}
                </span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                {ev.name} — Official Solo Cybersecurity Event
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{ev.description}</p>
            </div>

            {/* Schedule & Capacity KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-[280px]">
              <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/60 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Calendar className="h-3.5 w-3.5 text-emerald-500" />
                  Official Schedule ({ev.timezone || DEFAULT_EVENT_TIMEZONE})
                </div>
                <p className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                  {formatScheduleTimestamp(ev.startsAt, ev.timezone || DEFAULT_EVENT_TIMEZONE)}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Ends: {formatScheduleTimestamp(ev.endsAt, ev.timezone || DEFAULT_EVENT_TIMEZONE)}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {countdownText || 'Calculating...'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/60 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <UserCheck className="h-3.5 w-3.5 text-cyan-500" />
                  Solo Capacity
                </div>
                <p className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {ev.registeredCount} / {ev.totalCapacity}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {ev.registrationDeadline
                    ? `Reg closes: ${formatScheduleTimestamp(ev.registrationDeadline, ev.timezone || DEFAULT_EVENT_TIMEZONE)}`
                    : regConfig.requireRoomCode
                      ? 'Official Room Code Required'
                      : 'Open Solo Registration'}
                </p>
              </div>
            </div>
          </div>

          {scheduleAlertMsg && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-900 dark:text-cyan-200">
              <span>{scheduleAlertMsg}</span>
              <button
                type="button"
                onClick={() => setScheduleAlertMsg(null)}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Registered Player Strip & Server Sync Status */}
          {myReg && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                  Registered Solo Competitor
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  Player ID: {myReg.playerId}
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  Username: <strong>{user?.username}</strong>
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  Status: <strong className="uppercase">{myReg.status}</strong>
                </span>
                <span
                  data-testid="cyberwar-sync-status"
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    !isOnline || syncStatus === 'offline_queued'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                      : syncStatus === 'error'
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-200'
                        : syncStatus === 'saving'
                          ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                          : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {!isOnline || syncStatus === 'offline_queued' ? (
                    <>
                      <CloudOff className="h-3.5 w-3.5" />
                      Offline — {pendingCount} Draft(s) Buffered Locally (Not Saved on Server Yet)
                    </>
                  ) : syncStatus === 'error' ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Sync Error{syncErrorMsg ? `: ${syncErrorMsg}` : ''}
                    </>
                  ) : syncStatus === 'saving' ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Saving to Server...
                    </>
                  ) : (
                    <>
                      <Cloud className="h-3.5 w-3.5" />
                      Synced with Server
                      {lastSyncedAt ? ` (${new Date(lastSyncedAt).toLocaleTimeString()})` : ''}
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                <span>Score: {myScore} pts</span>
                <span>Solves: {solvedCount}</span>
              </div>
            </div>
          )}

          {/* Event Selector if multiple solo events exist */}
          {events.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-400 font-medium">Switch Solo Event:</span>
              {events.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedEventId(item.id)}
                  className={`rounded-lg px-3 py-1 font-medium border ${
                    item.id === selectedEventId
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.name} ({item.eventCode || item.id})
                </button>
              ))}
            </div>
          )}

          {/* Sub-Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-t border-slate-200 dark:border-kali-border pt-4">
            {[
              { id: 'overview', label: 'Overview & Solo Registration' },
              { id: 'challenges', label: 'Challenge Arena (Standard · Expert · Research)' },
              { id: 'leaderboard', label: 'Official Top-10 Solo Leaderboard' },
              { id: 'insights', label: 'Activity, Milestones & Results' },
              { id: 'disputes', label: 'Complaints, Disputes & Appeals' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as any)}
                className={`kali-btn-press rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  subTab === tab.id
                    ? 'bg-emerald-500 text-slate-950 dark:bg-kali-accent dark:text-kali-accent-ink'
                    : 'border border-slate-300 dark:border-kali-border text-slate-700 dark:text-kali-text hover:bg-slate-100 dark:hover:bg-kali-elevated'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {ev && ev.startsAt && new Date(ev.startsAt).getTime() > Date.now() && (
        <CompetitionWaitingRoomBanner
          competitionId={ev.id}
          eventName={ev.name}
          startsAtIso={ev.startsAt}
          isRegistered={Boolean(myReg)}
          onAutoTransitionLive={() => {
            void loadEvents();
            if (myReg) setSubTab('challenges' as any);
          }}
        />
      )}

      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            statusMsg.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* SUB-TAB 1: OVERVIEW & SOLO REGISTRATION */}
      {subTab === 'overview' && ev && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            {/* Simple Single-Button Solo Registration or Confirmed Card */}
            {!myReg ? (
              <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Official Solo Event Registration
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      Individual participation linked to your permanent Kali3977 Player ID · Team Codes permanently disabled.
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                      isRegOpenBadge
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {registrationBadgeLabel}
                  </span>
                </div>

                {effectiveAccessWindow && !effectiveAccessWindow.canRegister ? (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                      <p className="font-semibold">Registration Closed</p>
                      <p className="mt-1">
                        {effectiveAccessWindow.registrationBlockReason ||
                          'New registrations are currently disabled. Existing registered participants retain full access.'}
                      </p>
                    </div>
                    {user ? (
                      <form onSubmit={handleRegister} className="space-y-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Already registered earlier? Re-enter Room Code to resume your Player ID &amp; progress:
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            required={regConfig.requireRoomCode}
                            value={roomCodeInput}
                            onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                            placeholder="Re-enter Room Code to Resume"
                            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3.5 py-2 font-mono text-sm text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="submit"
                            disabled={registering}
                            className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {registering ? 'Checking...' : 'Resume Entry'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void loginWithGoogle()}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated"
                      >
                        Already Registered? Sign In to Restore Your Access
                      </button>
                    )}
                  </div>
                ) : !regFormOpen ? (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Click below to complete your solo registration form, verify your details, and review the Official CYBER WAR Rules directly underneath.
                    </p>
                    <button
                      type="button"
                      data-testid="cyberwar-primary-register-btn"
                      onClick={() => setRegFormOpen(true)}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                    >
                      <UserCheck className="h-4 w-4" />
                      Register
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleRegister} className="space-y-4" data-testid="cyberwar-registration-form">
                    {!user && (
                      <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-3 text-xs text-cyan-900 dark:text-cyan-200 flex flex-wrap items-center justify-between gap-2">
                        <span>Sign in with your verified Kali3977 account to submit your registration.</span>
                        <button
                          type="button"
                          onClick={() => void loginWithGoogle()}
                          className="rounded-md bg-emerald-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-emerald-400"
                        >
                          Sign In with Kali3977
                        </button>
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      {regConfig.fields.fullName !== 'disabled' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Full Name {regConfig.fields.fullName === 'required' ? '*' : '(Optional)'}
                          </label>
                          <input
                            type="text"
                            required={regConfig.fields.fullName === 'required'}
                            value={regFullName}
                            onChange={(e) => setRegFullName(e.target.value)}
                            placeholder="Enter your full name"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}

                      {regConfig.fields.email !== 'disabled' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Email Address {regConfig.fields.email === 'required' ? '*' : '(Optional)'}
                          </label>
                          <input
                            type="email"
                            required={regConfig.fields.email === 'required'}
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder="verified@example.edu"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}

                      {regConfig.fields.institution !== 'disabled' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Campus / University / Institution {regConfig.fields.institution === 'required' ? '*' : '(Optional)'}
                          </label>
                          <input
                            type="text"
                            required={regConfig.fields.institution === 'required'}
                            value={regInstitution}
                            onChange={(e) => setRegInstitution(e.target.value)}
                            placeholder="University or organization name"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}

                      {regConfig.fields.studentId !== 'disabled' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Student ID / Enrollment Number {regConfig.fields.studentId === 'required' ? '*' : '(Optional)'}
                          </label>
                          <input
                            type="text"
                            required={regConfig.fields.studentId === 'required'}
                            value={regStudentId}
                            onChange={(e) => setRegStudentId(e.target.value)}
                            placeholder="Enrollment or Roll Number"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}

                      {regConfig.fields.academicCourseYear !== 'disabled' && (
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Academic Year / Course {regConfig.fields.academicCourseYear === 'required' ? '*' : '(Optional)'}
                          </label>
                          <input
                            type="text"
                            required={regConfig.fields.academicCourseYear === 'required'}
                            value={regAcademicCourseYear}
                            onChange={(e) => setRegAcademicCourseYear(e.target.value)}
                            placeholder="e.g. B.Tech CSE · 3rd Year"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}

                      {regConfig.customFields.map((field) => (
                        <div key={field.id} className="sm:col-span-2">
                          {field.type === 'checkbox' ? (
                            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                required={field.required}
                                checked={Boolean(regCustomValues[field.id])}
                                onChange={(e) =>
                                  setRegCustomValues((prev) => ({ ...prev, [field.id]: e.target.checked }))
                                }
                                className="mt-0.5 rounded border-slate-400"
                              />
                              <span>
                                {field.label} {field.required ? '*' : ''}
                              </span>
                            </label>
                          ) : field.type === 'select' ? (
                            <>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                {field.label} {field.required ? '*' : '(Optional)'}
                              </label>
                              <select
                                required={field.required}
                                value={String(regCustomValues[field.id] ?? '')}
                                onChange={(e) =>
                                  setRegCustomValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                                }
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                              >
                                <option value="">Select an option...</option>
                                {(field.options ?? []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                {field.label} {field.required ? '*' : '(Optional)'}
                              </label>
                              <input
                                type="text"
                                required={field.required}
                                value={String(regCustomValues[field.id] ?? '')}
                                onChange={(e) =>
                                  setRegCustomValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                                }
                                placeholder={field.placeholder || ''}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                              />
                            </>
                          )}
                        </div>
                      ))}

                      {regConfig.requireRoomCode && (
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Official Super Admin Room Code *
                          </label>
                          <input
                            type="text"
                            required
                            value={roomCodeInput}
                            onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                            placeholder="Enter CYBER WAR Room Code"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3.5 py-2.5 font-mono text-sm text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50 p-3.5 text-xs text-slate-700 dark:text-slate-300">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rulesAccepted}
                          onChange={(e) => setRulesAccepted(e.target.checked)}
                          className="mt-0.5 rounded border-slate-400"
                        />
                        <span>
                          I have read and accept the Official CYBER WAR Rules (v{ev.governanceVersion}) listed directly below and confirm solo participation only.
                        </span>
                      </label>
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dataCollectionAccepted}
                          onChange={(e) => setDataCollectionAccepted(e.target.checked)}
                          className="mt-0.5 rounded border-slate-400"
                        />
                        <span>
                          I acknowledge the Data-Collection &amp; Fairness Notice (server timestamps, challenge resets, active intervals, and submission rates are audited; automated signals never auto-disqualify).
                        </span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={registering || (Boolean(user) && (!rulesAccepted || !dataCollectionAccepted))}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {!user
                          ? 'Sign In & Complete Registration'
                          : registering
                            ? 'Submitting Registration...'
                            : 'Complete Solo Registration'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRegFormOpen(false)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-kali-elevated"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-500/40 bg-white dark:bg-kali-surface p-6 space-y-3">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
                  <CheckCircle2 className="h-5 w-5" />
                  Your Solo Entry Is Confirmed &amp; Server-Synced
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Player ID <strong className="font-mono text-slate-900 dark:text-white">{myReg.playerId}</strong> · Accepted Rules v{myReg.governanceVersionAccepted}.
                  Progress, solves, flags, hints, notes, and badges restore automatically across browsers, logouts, and devices.
                </p>
                {myReg.requiresRulesReacceptance && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-2">
                    <p className="font-semibold">
                      Updated Official Rules Acceptance Required (v{ev.governanceVersion})
                    </p>
                    <p>
                      The Super Admin published a material update to the Official CYBER WAR Rules. Please review the updated rules directly below and confirm acceptance.
                    </p>
                    <button
                      type="button"
                      disabled={reacceptingRules}
                      onClick={() => void handleReacceptRules()}
                      className="rounded-lg bg-amber-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                    >
                      {reacceptingRules ? 'Recording Acceptance...' : `Accept Updated Rules (v${ev.governanceVersion})`}
                    </button>
                  </div>
                )}
                {sessionState?.registration?.earnedBadges && sessionState.registration.earnedBadges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sessionState.registration.earnedBadges.map((b) => (
                      <span
                        key={b}
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300"
                      >
                        <Award className="h-3 w-3" />
                        {b}
                      </span>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSubTab('challenges')}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Open Challenge Arena
                </button>
              </div>
            )}

            {/* Official Rules & Governance — Always Placed Directly Below the Registration Form */}
            <div
              data-testid="cyberwar-official-rules-card"
              className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Official CYBER WAR Rules, Scoring &amp; Fairness Disclosure
                </h3>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-100 dark:bg-kali-elevated px-2 py-0.5 font-mono text-xs text-slate-700 dark:text-slate-300">
                    Rules v{ev.governanceVersion}
                  </span>
                  {rulesHistory.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowRulesHistory((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
                    >
                      <History className="h-3.5 w-3.5" />
                      {showRulesHistory ? 'Hide History' : `History (${rulesHistory.length})`}
                    </button>
                  )}
                </div>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {eventDetail?.event?.rulesText || ev.rulesText || ev.instructions}
              </pre>
              {showRulesHistory && rulesHistory.length > 0 && (
                <div className="border-t border-slate-200 dark:border-kali-border pt-3 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Historical Rules Versions
                  </p>
                  {[...rulesHistory].reverse().map((entry) => (
                    <div
                      key={`${entry.version}-${entry.updatedAt}`}
                      className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50 p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          v{entry.version} {entry.materialChange ? '· Material Revision' : ''}
                        </span>
                        <span className="text-slate-500">
                          {new Date(entry.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{entry.changeSummary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Announcements & Infra Honesty Notice */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-emerald-500" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Live Event Announcements
                </h3>
              </div>
              <div className="space-y-3">
                {(eventDetail?.announcements || []).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No announcements posted yet.</p>
                ) : (
                  (eventDetail?.announcements || []).map((ann: any) => (
                    <div
                      key={ann.id}
                      className={`rounded-lg border p-3 text-xs space-y-1 ${
                        ann.priority === 'emergency'
                          ? 'border-rose-500/40 bg-rose-500/10'
                          : ann.priority === 'warning'
                            ? 'border-amber-500/40 bg-amber-500/10'
                            : 'border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-slate-100">
                        <span>{ann.title}</span>
                        <span className="font-mono text-[10px] uppercase text-slate-500">{ann.priority}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{ann.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                <Shield className="h-4 w-4 text-cyan-500" />
                Challenge Runtime &amp; Isolation Posture
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                Artifact, crypto, DFIR, network log, and seeded multi-objective challenges run server-authoritatively inside this platform.
                Per-participant isolated VM/container challenges are{' '}
                <strong>
                  {externalRunner?.configured
                    ? 'connected to external MicroVM runner'
                    : 'safely disabled until an external isolated MicroVM runner is provisioned'}
                </strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CHALLENGE ARENA */}
      {subTab === 'challenges' && (
        <div className="space-y-4">
          {!user || (!myReg && !isStaffMember) ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-6 text-xs text-amber-800 dark:text-amber-200 space-y-3">
              <p className="font-semibold">
                Register with the CYBER WAR Room Code on the Overview tab to access participant challenges.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('overview')}
                className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950"
              >
                Go to Solo Registration
              </button>
            </div>
          ) : (
            <>
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-4 text-xs">
                <div className="flex items-center gap-1.5">
                  {['All', 'Standard', 'Expert', 'Research'].map((pool) => (
                    <button
                      key={pool}
                      type="button"
                      onClick={() => setPoolFilter(pool)}
                      className={`rounded-lg px-3 py-1.5 font-semibold ${
                        poolFilter === pool
                          ? 'bg-emerald-500 text-slate-950'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {pool === 'All' ? 'All Pools' : `${pool} Pool`}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter by difficulty"
                  value={diffFilter}
                  onChange={(e) => setDiffFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="All">All 6 Difficulties</option>
                  {['Initiate', 'Operator', 'Specialist', 'Elite', 'Nightmare', 'Impossible'].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="All">All Categories</option>
                  {(eventDetail?.categories || []).map((c: any) => (
                    <option key={c.slug} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expired / Reset Instance Recovery & Deadline Enforcement Notices */}
              {isPastDeadline && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
                  <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Official Competition Deadline Passed:</strong> Flag submissions and draft edits are permanently locked by the server. Verified solves, earned badges, and final standings remain preserved.
                  </span>
                </div>
              )}

              {sessionState?.expiredOrResetAlerts && sessionState.expiredOrResetAlerts.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Temporary instance environment expired or reset for{' '}
                    <strong>
                      {sessionState.expiredOrResetAlerts.map((a) => a.challengeTitle).join(', ')}
                    </strong>
                    . Click <em>Refresh Evidence</em> to provision a new seed — your verified solves, partial objectives, notes, and points remain safely preserved.
                  </span>
                </div>
              )}

              {/* Split Challenge Catalog & Workspace */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5 space-y-2.5">
                  {challenges.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 text-xs text-slate-500">
                      No challenges match your selected pool/difficulty filter.
                    </div>
                  ) : (
                    challenges.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedChallengeId(ch.id)}
                        className={`w-full text-left rounded-xl border p-4 transition-colors ${
                          selectedChallengeId === ch.id
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface hover:border-emerald-500/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                              <span className="rounded bg-slate-200/70 dark:bg-kali-elevated px-1.5 py-0.5 text-slate-700 dark:text-slate-200">
                                {ch.pool}
                              </span>
                              <span className="text-cyan-700 dark:text-cyan-300">{ch.cyberWarDifficulty}</span>
                              {ch.isTieBreaker && (
                                <span className="text-amber-600 dark:text-amber-300 font-semibold">
                                  · Tie-Breaker
                                </span>
                              )}
                            </div>
                            <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                              {ch.title}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {ch.category} · {ch.solveCount} solves
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {ch.basePoints} pts
                            </p>
                            {ch.solved ? (
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                Solved ✓
                              </span>
                            ) : ch.lockedByDependency ? (
                              <span className="text-[11px] text-amber-600 dark:text-amber-400">Locked</span>
                            ) : ch.blockedByInfra ? (
                              <span className="text-[11px] text-rose-600 dark:text-rose-400">Infra Required</span>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {/* Selected Challenge Detail */}
                <div className="lg:col-span-7 space-y-5">
                  {activeChallenge ? (
                    <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
                            <span>{activeChallenge.pool} Pool</span>
                            <span>·</span>
                            <span>{activeChallenge.cyberWarDifficulty}</span>
                            <span>·</span>
                            <span>{activeChallenge.category}</span>
                          </div>
                          <h3 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                            {activeChallenge.title}
                          </h3>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {activeChallenge.basePoints} pts
                          </span>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Format: {activeChallenge.flagFormat}
                          </p>
                        </div>
                      </div>

                      {activeChallenge.blockedByInfra && (
                        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                          <span>
                            This challenge requires an isolated external MicroVM/container runner (`LAB_RUNNER_URL`). Because no external worker pool is provisioned in this runtime, live VM execution is disabled safely rather than simulated.
                          </span>
                        </div>
                      )}

                      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                        {activeChallenge.description}
                      </p>

                      {/* Participant Instance Seed & Evidence Controls */}
                      {!activeChallenge.lockedByDependency && !activeChallenge.blockedByInfra && (
                        <div className="rounded-lg border border-slate-200 dark:border-kali-border bg-slate-50 dark:bg-kali-surface/50 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-100">
                              Per-Participant Instance{' '}
                              {activeChallenge.instanceSeed
                                ? `(Seed: ${activeChallenge.instanceSeed} · Resets: ${activeChallenge.resetCount} · Status: ${activeChallenge.environmentStatus || 'active'})`
                                : '(Not Loaded Yet)'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleOpenInstance(activeChallenge.id)}
                                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                              >
                                {activeChallenge.instanceSeed ? 'Refresh Evidence' : 'Open / Load Evidence'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleResetInstance(activeChallenge.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-kali-elevated"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reset Instance
                              </button>
                            </div>
                          </div>

                          {activeChallenge.evidenceVariantText && (
                            <div>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1">
                                Artifact: {activeChallenge.attachmentName || 'evidence.txt'}
                              </p>
                              <pre className="max-h-56 overflow-auto rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 p-3 font-mono text-xs text-emerald-300">
                                {activeChallenge.evidenceVariantText}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Partial Objectives */}
                      {activeChallenge.objectives.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Partial-Credit Objectives (Submit flag below to claim)
                          </p>
                          <div className="space-y-2">
                            {activeChallenge.objectives.map((obj) => (
                              <div
                                key={obj.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2 text-xs"
                              >
                                <span className="text-slate-700 dark:text-slate-200">
                                  {obj.title} {obj.optional ? '(Optional)' : ''}
                                </span>
                                <span
                                  className={`font-mono font-semibold ${
                                    obj.completed
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {obj.completed ? `Credited +${obj.points}` : `${obj.points} pts`}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Hints */}
                      {activeChallenge.hints.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Optional Hints
                          </p>
                          <div className="space-y-2">
                            {activeChallenge.hints.map((h) => (
                              <div
                                key={h.index}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-kali-border px-3 py-2 text-xs"
                              >
                                {h.unlocked ? (
                                  <span className="text-slate-700 dark:text-slate-200">{h.text}</span>
                                ) : (
                                  <>
                                    <span className="text-slate-600 dark:text-slate-400">
                                      Hint #{h.index + 1} · Penalty: {h.penaltyPoints} pts
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void handleUnlockHint(activeChallenge.id, h.index)}
                                      className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-300"
                                    >
                                      Unlock (-{h.penaltyPoints} pts)
                                    </button>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Persistent Working Notes / Checkpoint + Flag Submission */}
                      {!activeChallenge.lockedByDependency && !activeChallenge.blockedByInfra && (
                        <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-kali-border">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <label
                                htmlFor={`cw-notes-${activeChallenge.id}`}
                                className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                              >
                                Investigation Notes &amp; Checkpoint (Auto-Synced Across Devices)
                              </label>
                              <button
                                type="button"
                                disabled={isPastDeadline}
                                onClick={() => void handleManualSaveCheckpoint(activeChallenge.id)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-kali-elevated disabled:opacity-50"
                              >
                                <Save className="h-3 w-3" />
                                Save Checkpoint
                              </button>
                            </div>
                            <textarea
                              id={`cw-notes-${activeChallenge.id}`}
                              rows={2}
                              disabled={isPastDeadline}
                              value={notesDrafts[activeChallenge.id] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNotesDrafts((prev) => ({ ...prev, [activeChallenge.id]: val }));
                                scheduleDraftSave(
                                  activeChallenge.id,
                                  flagDraftsRef.current[activeChallenge.id] ?? '',
                                  val,
                                );
                              }}
                              placeholder="Record offsets, decoded tokens, or partial findings (synced to Player ID)..."
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                            />
                          </div>

                          <form onSubmit={handleSubmitFlag} className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              disabled={isPastDeadline || activeChallenge.solved}
                              value={flagDrafts[activeChallenge.id] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFlagDrafts((prev) => ({ ...prev, [activeChallenge.id]: val }));
                                scheduleDraftSave(
                                  activeChallenge.id,
                                  val,
                                  notesDraftsRef.current[activeChallenge.id] ?? '',
                                );
                              }}
                              placeholder={
                                activeChallenge.solved
                                  ? 'Challenge already solved & verified on server'
                                  : isPastDeadline
                                    ? 'Competition deadline passed — submissions closed'
                                    : `Submit flag (${activeChallenge.flagFormat}) or objective token...`
                              }
                              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3.5 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                            />
                            <button
                              type="submit"
                              disabled={
                                submittingFlag ||
                                isPastDeadline ||
                                activeChallenge.solved ||
                                !(flagDrafts[activeChallenge.id] || '').trim()
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                            >
                              <Flag className="h-3.5 w-3.5" />
                              {activeChallenge.solved
                                ? 'Already Solved'
                                : submittingFlag
                                  ? 'Verifying...'
                                  : 'Verify Flag'}
                            </button>
                          </form>
                        </div>
                      )}

                      {activeChallenge.explanationAfterSolve && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                          <strong>Solution Takeaway:</strong> {activeChallenge.explanationAfterSolve}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-8 text-center text-xs text-slate-500">
                      Select a challenge to view instructions and evidence.
                    </div>
                  )}

                  {/* Server-Persisted Submission History & Session Summary */}
                  {sessionState && (
                    <div className="rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-5 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                          <History className="h-4 w-4 text-cyan-500" />
                          Verified Submission History &amp; Saved Progress
                        </div>
                        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {sessionState.scoreSummary.attemptCount} attempts ·{' '}
                          {sessionState.scoreSummary.partialObjectiveCount} partial objectives ·{' '}
                          -{sessionState.scoreSummary.hintPenaltyTotal} hint pts
                        </span>
                      </div>

                      {sessionState.submissions.length === 0 ? (
                        <p className="text-slate-500 dark:text-slate-400">
                          No flag submissions recorded yet for Player ID {sessionState.registration?.playerId}.
                        </p>
                      ) : (
                        <div className="max-h-44 overflow-y-auto divide-y divide-slate-200 dark:divide-kali-border">
                          {sessionState.submissions.slice(0, 15).map((sub) => (
                            <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                              <div>
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {sub.challengeTitle}
                                </span>{' '}
                                <span className="font-mono text-[11px] text-slate-500">
                                  ({sub.submittedFlagMasked})
                                </span>
                              </div>
                              <div className="flex items-center gap-3 font-mono text-[11px]">
                                <span
                                  className={
                                    sub.isCorrect
                                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }
                                >
                                  {sub.isCorrect ? `Verified +${sub.pointsAwarded} pts` : 'Incorrect'}
                                </span>
                                <span className="text-slate-500">
                                  {new Date(sub.createdAt).toLocaleTimeString()}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* SUB-TAB 3: OFFICIAL LEADERBOARD */}
      {subTab === 'leaderboard' && ev && <CyberWarLeaderboard competitionId={ev.id} />}

      {/* SUB-TAB 3B: COMPETITION INSIGHTS, MILESTONES, ACHIEVEMENTS & RESULTS */}
      {(subTab as string) === 'insights' && ev && <CyberWarEngagementPanel competitionId={ev.id} />}

      {/* SUB-TAB 4: COMPLAINTS, DISPUTES & APPEALS */}
      {subTab === 'disputes' && ev && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              File Complaint / Scoring Dispute
            </h3>
            {!user ? (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Sign in to file an audited dispute or complaint with unique tracking ID.
              </p>
            ) : (
              <form onSubmit={handleSubmitIncident} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Category
                  </label>
                  <select
                    value={incForm.category}
                    onChange={(e) => setIncForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="scoring_dispute">Scoring / Tie-Break Dispute</option>
                    <option value="challenge_defect">Challenge Defect / Flag Issue</option>
                    <option value="fairness_concern">Fairness / Telemetry Review</option>
                    <option value="staff_misconduct">Staff Conduct Complaint</option>
                    <option value="technical">Technical / Access Issue</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Severity
                  </label>
                  <select
                    value={incForm.severity}
                    onChange={(e) => setIncForm((p) => ({ ...p, severity: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Subject
                  </label>
                  <input
                    type="text"
                    required
                    value={incForm.title}
                    onChange={(e) => setIncForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Concise summary of the dispute"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Evidence &amp; Details
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={incForm.description}
                    onChange={(e) => setIncForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Include challenge slug, timestamp, and exact details..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Submit Audited Dispute
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-kali-border bg-white dark:bg-kali-surface p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              My Filed Incidents &amp; Appeals ({incidents.length})
            </h3>
            <div className="space-y-3">
              {incidents.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No disputes filed for this event.</p>
              ) : (
                incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded-lg border border-slate-200 dark:border-kali-border p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {inc.incidentCode} · {inc.title}
                      </span>
                      <span className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 font-mono uppercase">
                        {inc.status} {inc.legalHold ? '· LEGAL HOLD' : ''}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{inc.description}</p>
                    {inc.reviewNote && (
                      <p className="rounded bg-slate-100 dark:bg-kali-surface p-2 text-slate-700 dark:text-slate-200">
                        <strong>Reviewer Ruling:</strong> {inc.reviewNote}
                      </p>
                    )}
                    {(inc.status === 'resolved' || inc.status === 'dismissed') && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          type="text"
                          value={appealNotes[inc.id] || ''}
                          onChange={(e) => setAppealNotes((p) => ({ ...p, [inc.id]: e.target.value }))}
                          placeholder="Appeal grounds (min 10 chars)..."
                          className="flex-1 min-w-[180px] rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-kali-surface px-2.5 py-1.5 text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => void handleAppealIncident(inc.id)}
                          className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-semibold text-amber-700 dark:text-amber-300"
                        >
                          File Appeal
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
