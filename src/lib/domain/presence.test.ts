import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ONLINE_PLAYERS_CONFIG,
  PresenceTracker,
  validateOnlinePlayersConfigInput,
} from './presence';

const BASE_TIME = 1_763_400_000_000;
const EXPIRES_LATER = BASE_TIME + 86_400_000;

test('PresenceTracker deduplicates multiple tabs and devices into unique players vs active sessions', () => {
  const tracker = new PresenceTracker(90, 4_000);

  // User 1 opens Tab A in Browser 1
  const r1 = tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_browser_1_user_1',
      tabId: 'tab_a_001',
      userId: 101,
      role: 'player',
      displayName: 'Alice Cyber',
      username: 'alice_101',
      campusId: 1,
      campusName: 'NFSU Gandhinagar',
      teamIds: [1],
      section: 'academy',
      expiresAtMs: EXPIRES_LATER,
      transport: 'ws',
    },
    BASE_TIME,
  );
  assert.equal(r1.ok, true);
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME), 1);
  assert.equal(tracker.getActiveSessionCount(BASE_TIME), 1);

  // User 1 opens Tab B in SAME browser (same sessionId, new tabId)
  const r2 = tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_browser_1_user_1',
      tabId: 'tab_b_002',
      userId: 101,
      role: 'player',
      displayName: 'Alice Cyber',
      username: 'alice_101',
      campusId: 1,
      campusName: 'NFSU Gandhinagar',
      teamIds: [1],
      section: 'terminal',
      expiresAtMs: EXPIRES_LATER,
      transport: 'ws',
    },
    BASE_TIME + 1_000,
  );
  assert.equal(r2.ok, true);
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 1_000), 1);
  assert.equal(tracker.getActiveSessionCount(BASE_TIME + 1_000), 1);

  // User 1 logs in on Mobile Device (different sessionId, same userId)
  const r3 = tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_mobile_2_user_1',
      tabId: 'tab_mob_001',
      userId: 101,
      role: 'player',
      displayName: 'Alice Cyber',
      username: 'alice_101',
      campusId: 1,
      campusName: 'NFSU Gandhinagar',
      teamIds: [1],
      section: 'ctf',
      expiresAtMs: EXPIRES_LATER,
      transport: 'http',
    },
    BASE_TIME + 2_000,
  );
  assert.equal(r3.ok, true);
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 2_000), 1);
  assert.equal(tracker.getActiveSessionCount(BASE_TIME + 2_000), 2);

  // User 2 (owner) logs in
  tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_owner_user_2',
      tabId: 'tab_own_001',
      userId: 202,
      role: 'owner',
      displayName: 'Admin Owner',
      username: 'owner_202',
      campusId: null,
      campusName: null,
      teamIds: [],
      section: 'labs',
      expiresAtMs: EXPIRES_LATER,
      transport: 'ws',
    },
    BASE_TIME + 3_000,
  );

  const snap = tracker.buildAdminLiveSnapshot(BASE_TIME + 3_000);
  assert.equal(snap.uniqueOnlinePlayers, 2);
  assert.equal(snap.studentsOnline, 1);
  assert.equal(snap.adminsOnline, 1);
  assert.equal(snap.activeSessions, 3);
  assert.equal(snap.sectionActivity.ctf, 1);
  assert.equal(snap.sectionActivity.labs, 1);

  // Closing Tab A on Browser 1 leaves Tab B active -> still 2 unique, 3 active sessions
  tracker.removeTab('sess_browser_1_user_1', 'tab_a_001', BASE_TIME + 4_000);
  assert.equal(tracker.getActiveSessionCount(BASE_TIME + 9_000), 3);

  // Closing Tab B (last tab of Browser 1) marks session offline after 4s grace
  tracker.removeTab('sess_browser_1_user_1', 'tab_b_002', BASE_TIME + 10_000);
  assert.equal(tracker.getActiveSessionCount(BASE_TIME + 12_000), 3);
  assert.equal(tracker.getActiveSessionCount(BASE_TIME + 14_500), 2);
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 14_500), 2);

  // Explicit logout removes mobile session immediately (0ms)
  tracker.removeSession('sess_mobile_2_user_1');
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 14_600), 1);
  assert.equal(tracker.getActiveSessionCount(BASE_TIME + 14_600), 1);
});

test('PresenceTracker enforces inactivity timeout, session expiration, and anti-hijacking', () => {
  const tracker = new PresenceTracker(60, 4_000);

  tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_player_abc123',
      tabId: 'tab_001',
      userId: 10,
      role: 'player',
      displayName: 'Bob',
      username: 'bob_10',
      campusId: null,
      campusName: null,
      teamIds: [],
      section: 'arena',
      expiresAtMs: BASE_TIME + 300_000,
      transport: 'ws',
    },
    BASE_TIME,
  );

  // Different user attempting to reuse same sessionId is rejected
  const hijackAttempt = tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_player_abc123',
      tabId: 'tab_evil',
      userId: 99,
      role: 'player',
      displayName: 'Mallory',
      username: 'mallory_99',
      campusId: null,
      campusName: null,
      teamIds: [],
      section: 'home',
      expiresAtMs: BASE_TIME + 300_000,
      transport: 'http',
    },
    BASE_TIME + 5_000,
  );
  assert.equal(hijackAttempt.ok, false);

  // Still online at +59s
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 59_000), 1);
  // Marked offline automatically past 60s inactivity timeout
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 61_000), 0);

  // Session expiring at +30s goes offline even if heartbeat was recent
  tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_short_expiry',
      tabId: 'tab_short',
      userId: 11,
      role: 'player',
      displayName: 'Short',
      username: 'short_11',
      campusId: null,
      campusName: null,
      teamIds: [],
      section: 'home',
      expiresAtMs: BASE_TIME + 20_000,
      transport: 'ws',
    },
    BASE_TIME,
  );
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 15_000), 1);
  assert.equal(tracker.getUniqueOnlineCount(BASE_TIME + 21_000), 0);
});

test('Public presence payload protects privacy and respects admin-controlled public visibility', () => {
  const tracker = new PresenceTracker(90, 4_000);
  tracker.registerOrHeartbeat(
    {
      sessionId: 'sess_priv_check_1',
      tabId: 'tab_priv_1',
      userId: 50,
      role: 'player',
      displayName: 'Hidden Identity',
      username: 'secret_handle',
      campusId: 2,
      campusName: 'NFSU Delhi',
      teamIds: [2],
      section: 'ctf',
      expiresAtMs: EXPIRES_LATER,
      transport: 'ws',
    },
    BASE_TIME,
  );

  // When public counter is ON: guests and students receive ONLY aggregate count
  const publicOn = tracker.buildPublicPayload('guest', INITIAL_ONLINE_PLAYERS_CONFIG, BASE_TIME);
  assert.deepEqual(publicOn, {
    showOnlineCounter: true,
    onlinePlayersCount: 1,
    viewerCanSeeCounter: true,
    heartbeatIntervalSeconds: 25,
  });
  assert.equal('onlineUsers' in publicOn, false);
  assert.equal('activeSessions' in publicOn, false);

  // When public counter is OFF: guests and students do not see counter or count; admins still see it
  const offConfig = { ...INITIAL_ONLINE_PLAYERS_CONFIG, showOnlineCounter: false };
  const guestOff = tracker.buildPublicPayload('guest', offConfig, BASE_TIME);
  const studentOff = tracker.buildPublicPayload('player', offConfig, BASE_TIME);
  const adminOff = tracker.buildPublicPayload('owner', offConfig, BASE_TIME);
  const modOff = tracker.buildPublicPayload('moderator', offConfig, BASE_TIME);

  assert.equal(guestOff.viewerCanSeeCounter, false);
  assert.equal(guestOff.onlinePlayersCount, null);
  assert.equal(studentOff.viewerCanSeeCounter, false);
  assert.equal(studentOff.onlinePlayersCount, null);
  assert.equal(adminOff.viewerCanSeeCounter, true);
  assert.equal(adminOff.onlinePlayersCount, 1);
  assert.equal(modOff.viewerCanSeeCounter, true);
  assert.equal(modOff.onlinePlayersCount, 1);
});

test('validateOnlinePlayersConfigInput rejects invalid toggles and intervals', () => {
  assert.equal(validateOnlinePlayersConfigInput({ showOnlineCounter: 'yes' }).ok, false);
  assert.equal(validateOnlinePlayersConfigInput({ inactivityTimeoutSeconds: 5 }).ok, false);
  assert.equal(
    validateOnlinePlayersConfigInput({
      inactivityTimeoutSeconds: 45,
      heartbeatIntervalSeconds: 45,
    }).ok,
    false,
  );
  const valid = validateOnlinePlayersConfigInput({
    showOnlineCounter: false,
    inactivityTimeoutSeconds: 120,
    heartbeatIntervalSeconds: 30,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.config.showOnlineCounter, false);
    assert.equal(valid.config.inactivityTimeoutSeconds, 120);
    assert.equal(valid.config.heartbeatIntervalSeconds, 30);
  }
});
