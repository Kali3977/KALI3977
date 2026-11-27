import test from 'node:test';
import assert from 'node:assert/strict';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { WebSocket } from 'ws';
import type { AuthRequest, DbUser } from '../middleware/auth';
import { createTerminalRouter, TerminalRuntimeManager } from './terminal-routes';
import { createTerminalWsServer } from './terminal-ws';
import {
  DEFAULT_TERMINAL_ADMIN_POLICY,
  sanitizeTerminalAdminPolicy,
  type TerminalAdminPolicy,
} from '../lib/domain/terminal-session';
import { createIsolatedRunnerServer } from '../../runner/server.mjs';

function makeFakeUser(overrides: Partial<DbUser> = {}): DbUser {
  return {
    id: 101,
    uid: 'uid-terminal-101',
    email: 'player@kali3977.local',
    emailVerified: true,
    username: 'player_101',
    displayName: 'Player 101',
    avatarUrl: null,
    bio: '',
    country: 'India',
    role: 'player',
    campusId: 1,
    campusVerificationStatus: 'verified',
    campusVerificationMethod: 'domain',
    xp: 250,
    level: 2,
    ctfPoints: 0,
    dailyStreak: 1,
    lastActiveDate: null,
    mfaEnabled: false,
    mfaSecret: null,
    mfaLastUsedStep: null,
    isSuspended: false,
    isBanned: false,
    suspensionReason: null,
    profileVisibility: 'public',
    preferredLang: 'en',
    appearanceTheme: 'light',
    learningExperience: 'beginner',
    progressionMode: 'automatic',
    layoutPreference: 'automatic',
    onboardingCompleted: true,
    onboardingGoal: '',
    pendingThemeUpgrade: null,
    dismissedThemeUpgrade: null,
    bookmarksJson: [],
    permissionsJson: { eventIds: [], expiresAt: null },
    notificationPrefsJson: {
      competitions: true,
      teamChat: true,
      securityAlerts: true,
      achievements: true,
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    policyAcknowledgedAt: null,
    ...overrides,
  };
}

interface HarnessOptions {
  env?: Record<string, string | undefined>;
  allowLocalRunnerUrl?: boolean;
}

async function withTerminalServer(
  fn: (ctx: {
    baseUrl: string;
    wsBaseUrl: string;
    manager: TerminalRuntimeManager;
    state: {
      policy: TerminalAdminPolicy;
      auditEvents: Array<Record<string, unknown>>;
      env: Record<string, string | undefined>;
    };
  }) => Promise<void>,
  options: HarnessOptions = {},
) {
  const state: {
    policy: TerminalAdminPolicy;
    auditEvents: Array<Record<string, unknown>>;
    env: Record<string, string | undefined>;
  } = {
    policy: { ...DEFAULT_TERMINAL_ADMIN_POLICY },
    auditEvents: [],
    env: { ...(options.env ?? {}) },
  };

  const testAuthMw = (required: boolean) => (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthRequest;
    const roleHdr = req.headers['x-test-role'];
    if (roleHdr === 'player') {
      authReq.dbUser = makeFakeUser({
        id: 201,
        role: 'player',
        username: 'kali_learner',
        email: 'player@kali3977.local',
      });
    } else if (roleHdr === 'player2') {
      authReq.dbUser = makeFakeUser({
        id: 209,
        role: 'player',
        username: 'other_player',
        email: 'player2@kali3977.local',
      });
    } else if (roleHdr === 'event_admin') {
      authReq.dbUser = makeFakeUser({
        id: 202,
        role: 'event_admin',
        email: 'eventadmin@kali3977.local',
        mfaEnabled: true,
      });
      authReq.sessionMfaVerified = true;
    } else if (roleHdr === 'owner_no_mfa') {
      authReq.dbUser = makeFakeUser({
        id: 203,
        role: 'owner',
        email: 'owner@kali3977.local',
        mfaEnabled: true,
      });
      authReq.sessionMfaVerified = false;
    } else if (roleHdr === 'owner') {
      authReq.dbUser = makeFakeUser({
        id: 203,
        role: 'owner',
        email: 'owner@kali3977.local',
        mfaEnabled: true,
      });
      authReq.sessionMfaVerified = true;
    } else if (required) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    return next();
  };

  const manager = new TerminalRuntimeManager({
    envProvider: () => state.env,
    isUrlAllowed: options.allowLocalRunnerUrl
      ? (url: string) => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(url)
      : undefined,
    healthCacheTtlMs: 250,
    healthTimeoutMs: 1_500,
    getPolicy: async () => state.policy,
    auditLog: async (entry) => {
      state.auditEvents.push(entry as unknown as Record<string, unknown>);
    },
  });

  const router = createTerminalRouter({
    manager,
    optionalAuthMw: testAuthMw(false),
    requireAuthMw: testAuthMw(true),
    getPolicy: async () => state.policy,
    savePolicy: async (nextPolicy) => {
      state.policy = sanitizeTerminalAdminPolicy(nextPolicy);
      return state.policy;
    },
    auditLog: async (entry) => {
      state.auditEvents.push(entry as unknown as Record<string, unknown>);
    },
  });

  const app = express();
  app.use('/api/terminal', router);

  const server = http.createServer(app);
  const terminalWs = createTerminalWsServer(manager);

  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/terminal') {
      terminalWs.handleUpgrade(req, socket, head);
    } else {
      socket.destroy();
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsBaseUrl = `ws://127.0.0.1:${addr.port}`;

  try {
    await fn({ baseUrl, wsBaseUrl, manager, state });
  } finally {
    await terminalWs.close();
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

async function withIsolatedRunner(
  authToken: string,
  fn: (runnerUrl: string, workspaceBaseDir: string) => Promise<void>,
) {
  const workspaceBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kali3977-test-runner-'));
  const runner = createIsolatedRunnerServer({
    authToken,
    workspaceBaseDir,
  });
  await new Promise<void>((resolve) => runner.server.listen(0, '127.0.0.1', resolve));
  const addr = runner.server.address();
  assert(addr && typeof addr === 'object');
  const runnerUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await fn(runnerUrl, workspaceBaseDir);
  } finally {
    await runner.shutdown();
    await fs.rm(workspaceBaseDir, { recursive: true, force: true }).catch(() => {});
  }
}

function openWs(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function nextWsJson(ws: WebSocket, predicate?: (msg: Record<string, unknown>) => boolean, timeoutMs = 5_000) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WebSocket message'));
    }, timeoutMs);
    const onMsg = (raw: WebSocket.RawData) => {
      const parsed = JSON.parse(String(raw)) as Record<string, unknown>;
      if (!predicate || predicate(parsed)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(parsed);
      }
    };
    ws.on('message', onMsg);
  });
}

function waitForWsClose(ws: WebSocket, timeoutMs = 5_000): Promise<{ code: number; reason: string }> {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.CLOSED) {
      resolve({ code: 1005, reason: '' });
      return;
    }
    const timer = setTimeout(() => reject(new Error('Timed out waiting for WebSocket close')), timeoutMs);
    ws.once('close', (code, reasonBuf) => {
      clearTimeout(timer);
      resolve({ code, reason: reasonBuf.toString('utf8') });
    });
  });
}

test('Terminal routes enforce auth, honest runner_not_connected fail-closed 503, and zero fake execution', async () => {
  await withTerminalServer(async ({ baseUrl }) => {
    // 1. Public /status reports 3 states transparently without leaking secrets
    const statusRes = await fetch(`${baseUrl}/api/terminal/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      interfaceAvailable: boolean;
      connected: boolean;
      executionMode: string;
      missingEnvVars: string[];
      runnerHealth: { ok: boolean; reason: string };
    };
    assert.equal(statusJson.interfaceAvailable, true);
    assert.equal(statusJson.connected, false);
    assert.equal(statusJson.executionMode, 'runner_not_connected');
    assert.deepEqual(statusJson.missingEnvVars, ['TERMINAL_RUNNER_URL', 'TERMINAL_RUNNER_AUTH_TOKEN']);
    assert.equal(statusJson.runnerHealth.ok, false);
    assert.equal(statusJson.runnerHealth.reason, 'missing_config');

    // 2. Unauthenticated calls to session & exec endpoints return 401
    const unauthCreate = await fetch(`${baseUrl}/api/terminal/sessions`, { method: 'POST' });
    assert.equal(unauthCreate.status, 401);

    const unauthExec = await fetch(`${baseUrl}/api/terminal/sessions/s1/exec`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: 'whoami' }),
    });
    assert.equal(unauthExec.status, 401);

    // 3. Authenticated player fails closed with 503 RUNNER_NOT_CONNECTED (never runs on Cloud Run)
    const playerCreate = await fetch(`${baseUrl}/api/terminal/sessions`, {
      method: 'POST',
      headers: { 'x-test-role': 'player' },
    });
    assert.equal(playerCreate.status, 503);
    const createBody = (await playerCreate.json()) as { code: string; executionMode: string };
    assert.equal(createBody.code, 'RUNNER_NOT_CONNECTED');
    assert.equal(createBody.executionMode, 'runner_not_connected');

    const playerExec = await fetch(`${baseUrl}/api/terminal/sessions/s1/exec`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-role': 'player' },
      body: JSON.stringify({ command: 'id' }),
    });
    assert.equal(playerExec.status, 503);
    const execBody = (await playerExec.json()) as { code: string };
    assert.equal(execBody.code, 'RUNNER_NOT_CONNECTED');

    // 4. Interrupt, files, and reset also fail closed with 503 when disconnected
    for (const [method, endpoint] of [
      ['POST', '/api/terminal/sessions/s1/interrupt'],
      ['GET', '/api/terminal/sessions/s1/files?path=notes'],
      ['POST', '/api/terminal/sessions/s1/reset'],
    ] as const) {
      const r = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: { 'x-test-role': 'player' },
      });
      assert.equal(r.status, 503, `${method} ${endpoint} should fail closed with 503`);
    }
  });
});

test('Terminal status reports Disconnected (never false-positive) when runner is unreachable or rejects auth token', async () => {
  // Case A: Runner unreachable (dead local port)
  await withTerminalServer(
    async ({ baseUrl }) => {
      const statusRes = await fetch(`${baseUrl}/api/terminal/status?refresh=1`);
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as {
        connected: boolean;
        runnerConfigured: boolean;
        runnerHealth: { ok: boolean; reachable: boolean; reason: string };
      };
      assert.equal(statusJson.runnerConfigured, true);
      assert.equal(statusJson.connected, false, 'Must NEVER report connected=true when runner is down');
      assert.equal(statusJson.runnerHealth.ok, false);
      assert.equal(statusJson.runnerHealth.reachable, false);
      assert.equal(statusJson.runnerHealth.reason, 'unreachable');

      const createRes = await fetch(`${baseUrl}/api/terminal/sessions`, {
        method: 'POST',
        headers: { 'x-test-role': 'player' },
      });
      assert.equal(createRes.status, 503);
      const body = (await createRes.json()) as { code: string };
      assert.equal(body.code, 'RUNNER_UNREACHABLE');
    },
    {
      allowLocalRunnerUrl: true,
      env: {
        TERMINAL_RUNNER_URL: 'http://127.0.0.1:19', // unused closed port
        TERMINAL_RUNNER_AUTH_TOKEN: 'valid-length-test-secret-token',
      },
    },
  );

  // Case B: Runner reachable, but wrong TERMINAL_RUNNER_AUTH_TOKEN (401 auth failure)
  await withIsolatedRunner('correct-runner-secret-token-1234', async (runnerUrl) => {
    await withTerminalServer(
      async ({ baseUrl }) => {
        const healthRes = await fetch(`${baseUrl}/api/terminal/health?refresh=1`);
        assert.equal(healthRes.status, 503);
        const healthJson = (await healthRes.json()) as {
          connected: boolean;
          runnerHealth: { ok: boolean; reachable: boolean; authenticated: boolean; reason: string; statusCode: number };
        };
        assert.equal(healthJson.connected, false);
        assert.equal(healthJson.runnerHealth.reachable, true);
        assert.equal(healthJson.runnerHealth.authenticated, false);
        assert.equal(healthJson.runnerHealth.reason, 'auth_failed');
        assert.equal(healthJson.runnerHealth.statusCode, 401);

        const createRes = await fetch(`${baseUrl}/api/terminal/sessions`, {
          method: 'POST',
          headers: { 'x-test-role': 'player' },
        });
        assert.equal(createRes.status, 503);
        const body = (await createRes.json()) as { code: string };
        assert.equal(body.code, 'RUNNER_AUTH_FAILED');
      },
      {
        allowLocalRunnerUrl: true,
        env: {
          TERMINAL_RUNNER_URL: runnerUrl,
          TERMINAL_RUNNER_AUTH_TOKEN: 'wrong-runner-secret-token-9999',
        },
      },
    );
  });
});

test('End-to-end connected runner: health check, session creation, real pwd/ls/whoami over WebSocket, ownership, reconnect, max-2 limit, and cleanup', async () => {
  const runnerSecret = 'test-isolated-runner-token-abcdef123456';

  await withIsolatedRunner(runnerSecret, async (runnerUrl, workspaceBaseDir) => {
    await withTerminalServer(
      async ({ baseUrl, wsBaseUrl, state }) => {
        // 1. Live runner health check succeeds
        const statusRes = await fetch(`${baseUrl}/api/terminal/status?refresh=1`);
        assert.equal(statusRes.status, 200);
        const statusJson = (await statusRes.json()) as {
          interfaceAvailable: boolean;
          connected: boolean;
          executionMode: string;
          wsPath: string;
          runnerHealth: { ok: boolean; reachable: boolean; authenticated: boolean; reason: string; latencyMs: number };
        };
        assert.equal(statusJson.interfaceAvailable, true);
        assert.equal(statusJson.connected, true);
        assert.equal(statusJson.executionMode, 'isolated_remote_runner');
        assert.equal(statusJson.wsPath, '/ws/terminal');
        assert.equal(statusJson.runnerHealth.ok, true);
        assert.equal(statusJson.runnerHealth.authenticated, true);
        assert.equal(statusJson.runnerHealth.reason, 'ok');
        assert.equal(typeof statusJson.runnerHealth.latencyMs, 'number');

        // 2. Create isolated session #1
        const create1 = await fetch(`${baseUrl}/api/terminal/sessions`, {
          method: 'POST',
          headers: { 'x-test-role': 'player' },
        });
        assert.equal(create1.status, 201);
        const body1 = (await create1.json()) as {
          session: { sessionId: string; prompt: string; cwd: string };
          wsPath: string;
          wsTicket: string;
        };
        assert.ok(body1.session.sessionId.startsWith('term_'));
        assert.equal(body1.wsPath, '/ws/terminal');
        assert.ok(body1.wsTicket.length >= 16);

        // 3. Reject unauthenticated WebSocket command (no auth handshake)
        const unauthWs = await openWs(`${wsBaseUrl}/ws/terminal`);
        unauthWs.send(JSON.stringify({ type: 'exec', command: 'whoami' }));
        const unauthClose = await waitForWsClose(unauthWs);
        assert.equal(unauthClose.code, 4401);

        // 4. Reject invalid WebSocket ticket
        const badTicketWs = await openWs(`${wsBaseUrl}/ws/terminal`);
        badTicketWs.send(
          JSON.stringify({
            type: 'auth',
            sessionId: body1.session.sessionId,
            ticket: 'forged-invalid-ticket-0000000000000000',
          }),
        );
        const badClose = await waitForWsClose(badTicketWs);
        assert.equal(badClose.code, 4401);

        // 5. Establish authenticated interactive WebSocket & run real pwd, whoami, ls, and stateful cd
        const ws1 = await openWs(`${wsBaseUrl}/ws/terminal`);
        const connectedPromise = nextWsJson(ws1, (m) => m.type === 'connected');
        ws1.send(
          JSON.stringify({
            type: 'auth',
            sessionId: body1.session.sessionId,
            ticket: body1.wsTicket,
          }),
        );
        const connectedMsg = await connectedPromise;
        assert.equal(connectedMsg.type, 'connected');
        assert.equal(connectedMsg.sessionId, body1.session.sessionId);
        assert.equal(connectedMsg.transport, 'ws');

        // Single-use ticket replay must fail!
        const replayWs = await openWs(`${wsBaseUrl}/ws/terminal`);
        replayWs.send(
          JSON.stringify({
            type: 'auth',
            sessionId: body1.session.sessionId,
            ticket: body1.wsTicket,
          }),
        );
        const replayClose = await waitForWsClose(replayWs);
        assert.equal(replayClose.code, 4401);

        // Helper to execute a command over WebSocket and collect stdout/stderr/exit
        const runWsCmd = async (sock: WebSocket, command: string) => {
          let stdout = '';
          let stderr = '';
          return new Promise<{ stdout: string; stderr: string; exitCode: number; cwd: string }>((resolve, reject) => {
            const timer = setTimeout(() => {
              sock.off('message', handler);
              reject(new Error(`WS command timed out: ${command}`));
            }, 6_000);
            const handler = (raw: WebSocket.RawData) => {
              const m = JSON.parse(String(raw)) as {
                type?: string;
                data?: string;
                exitCode?: number;
                cwd?: string;
              };
              if (m.type === 'stdout' && typeof m.data === 'string') stdout += m.data;
              if (m.type === 'stderr' && typeof m.data === 'string') stderr += m.data;
              if (m.type === 'exit') {
                clearTimeout(timer);
                sock.off('message', handler);
                resolve({
                  stdout: stdout.trim(),
                  stderr: stderr.trim(),
                  exitCode: m.exitCode ?? 0,
                  cwd: m.cwd ?? '~',
                });
              }
            };
            sock.on('message', handler);
            sock.send(JSON.stringify({ type: 'exec', command }));
          });
        };

        // Heartbeat ping/pong
        const pongPromise = nextWsJson(ws1, (m) => m.type === 'pong');
        ws1.send(JSON.stringify({ type: 'ping', ts: 12345 }));
        const pongMsg = await pongPromise;
        assert.equal(pongMsg.ts, 12345);

        // Verify `pwd` executes INSIDE the isolated runner workspace (NOT the app server directory!)
        const pwdRes = await runWsCmd(ws1, 'pwd');
        assert.equal(pwdRes.exitCode, 0);
        assert.ok(
          pwdRes.stdout.startsWith(workspaceBaseDir),
          `Expected pwd "${pwdRes.stdout}" to be inside isolated runner workspace "${workspaceBaseDir}"`,
        );
        assert.notEqual(pwdRes.stdout, process.cwd(), 'Must NOT execute in the main app server CWD');

        // Verify `whoami`
        const whoamiRes = await runWsCmd(ws1, 'whoami');
        assert.equal(whoamiRes.exitCode, 0);
        assert.ok(whoamiRes.stdout.length > 0);

        // Verify file creation + `ls` + stateful `cd`
        const mkRes = await runWsCmd(ws1, 'mkdir lab_dir && touch lab_dir/flag.txt && ls');
        assert.equal(mkRes.exitCode, 0);
        assert.ok(mkRes.stdout.includes('lab_dir'));

        const cdRes = await runWsCmd(ws1, 'cd lab_dir && ls');
        assert.equal(cdRes.exitCode, 0);
        assert.ok(cdRes.stdout.includes('flag.txt'));
        assert.equal(cdRes.cwd, '~/lab_dir');

        // 6. Cross-user isolation: player2 must be rejected (403) from player1's session
        const crossTicket = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(body1.session.sessionId)}/ws-ticket`,
          { method: 'POST', headers: { 'x-test-role': 'player2' } },
        );
        assert.equal(crossTicket.status, 403);

        const crossExec = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(body1.session.sessionId)}/exec`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-test-role': 'player2' },
            body: JSON.stringify({ command: 'ls' }),
          },
        );
        assert.equal(crossExec.status, 403);

        // 7. Disconnect and safe reconnection to the same valid session
        ws1.close(1000, 'Simulated temporary drop');
        await waitForWsClose(ws1);

        const reconnectTicketRes = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(body1.session.sessionId)}/ws-ticket`,
          { method: 'POST', headers: { 'x-test-role': 'player' } },
        );
        assert.equal(reconnectTicketRes.status, 200);
        const reconnectTicketJson = (await reconnectTicketRes.json()) as { wsTicket: string; cwd: string };
        assert.equal(reconnectTicketJson.cwd, '~/lab_dir');

        const ws1Reconnected = await openWs(`${wsBaseUrl}/ws/terminal`);
        const reconnConnected = nextWsJson(ws1Reconnected, (m) => m.type === 'connected');
        ws1Reconnected.send(
          JSON.stringify({
            type: 'auth',
            sessionId: body1.session.sessionId,
            ticket: reconnectTicketJson.wsTicket,
          }),
        );
        await reconnConnected;
        const afterReconnLs = await runWsCmd(ws1Reconnected, 'ls');
        assert.equal(afterReconnLs.exitCode, 0);
        assert.ok(afterReconnLs.stdout.includes('flag.txt'), 'Reconnected session must retain working directory & files');

        // 8. Enforce maximum 2 independent active sessions per player
        const create2 = await fetch(`${baseUrl}/api/terminal/sessions`, {
          method: 'POST',
          headers: { 'x-test-role': 'player' },
        });
        assert.equal(create2.status, 201);
        const body2 = (await create2.json()) as { session: { sessionId: string } };

        const create3 = await fetch(`${baseUrl}/api/terminal/sessions`, {
          method: 'POST',
          headers: { 'x-test-role': 'player' },
        });
        assert.equal(create3.status, 429);
        const body3 = (await create3.json()) as { code: string };
        assert.equal(body3.code, 'MAX_SESSIONS_REACHED');

        // 9. Session termination cleans up local + remote session and closes attached WebSocket with 4410
        const endedClosePromise = waitForWsClose(ws1Reconnected);
        const del1 = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(body1.session.sessionId)}`,
          { method: 'DELETE', headers: { 'x-test-role': 'player' } },
        );
        assert.equal(del1.status, 200);
        const endedClose = await endedClosePromise;
        assert.equal(endedClose.code, 4410);

        // Attempting to request a reconnect ticket for a terminated session must fail cleanly (404)
        const deadTicketRes = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(body1.session.sessionId)}/ws-ticket`,
          { method: 'POST', headers: { 'x-test-role': 'player' } },
        );
        assert.equal(deadTicketRes.status, 404);

        // Slot is freed: creating a replacement 2nd session now succeeds
        const createReplacement = await fetch(`${baseUrl}/api/terminal/sessions`, {
          method: 'POST',
          headers: { 'x-test-role': 'player' },
        });
        assert.equal(createReplacement.status, 201);

        // Clean up remaining session #2
        await fetch(`${baseUrl}/api/terminal/sessions/${encodeURIComponent(body2.session.sessionId)}`, {
          method: 'DELETE',
          headers: { 'x-test-role': 'player' },
        });

        // Audit log captured creation, commands, and termination
        assert.ok(state.auditEvents.some((e) => e.action === 'terminal.session_created'));
        assert.ok(state.auditEvents.some((e) => e.action === 'terminal.command_executed'));
        assert.ok(state.auditEvents.some((e) => e.action === 'terminal.session_terminated'));
      },
      {
        allowLocalRunnerUrl: true,
        env: {
          TERMINAL_RUNNER_URL: runnerUrl,
          TERMINAL_RUNNER_AUTH_TOKEN: runnerSecret,
        },
      },
    );
  });
});

test('Terminal Super Admin routes strictly enforce owner role, MFA, policy clamping, and audit logging', async () => {
  await withTerminalServer(async ({ baseUrl, state }) => {
    // Regular player & event_admin must receive 403 on all terminal admin endpoints
    for (const role of ['player', 'event_admin'] as const) {
      const ov = await fetch(`${baseUrl}/api/terminal/admin/overview`, {
        headers: { 'x-test-role': role },
      });
      assert.equal(ov.status, 403, `${role} must be blocked from /admin/overview`);

      const putPol = await fetch(`${baseUrl}/api/terminal/admin/policy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-role': role },
        body: JSON.stringify({ maxConcurrentSessionsPerUser: 2 }),
      });
      assert.equal(putPol.status, 403, `${role} must be blocked from /admin/policy`);

      const killRes = await fetch(`${baseUrl}/api/terminal/admin/sessions/any-id`, {
        method: 'DELETE',
        headers: { 'x-test-role': role },
      });
      assert.equal(killRes.status, 403, `${role} must be blocked from killing sessions`);
    }

    // Owner with MFA enabled but not verified in session must be rejected (403)
    const ownerNoMfa = await fetch(`${baseUrl}/api/terminal/admin/overview`, {
      headers: { 'x-test-role': 'owner_no_mfa' },
    });
    assert.equal(ownerNoMfa.status, 403);

    // Verified Owner succeeds on overview and policy update (with strict upper/lower bounds clamping!)
    const ownerOverview = await fetch(`${baseUrl}/api/terminal/admin/overview`, {
      headers: { 'x-test-role': 'owner' },
    });
    assert.equal(ownerOverview.status, 200);
    const ovJson = (await ownerOverview.json()) as {
      runner: { connected: boolean; executionMode: string };
      policy: TerminalAdminPolicy;
    };
    assert.equal(ovJson.runner.connected, false);
    assert.equal(ovJson.runner.executionMode, 'runner_not_connected');
    assert.equal(ovJson.policy.maxConcurrentSessionsPerUser, 2);

    const ownerPut = await fetch(`${baseUrl}/api/terminal/admin/policy`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-test-role': 'owner' },
      body: JSON.stringify({
        enabled: true,
        maxConcurrentSessionsPerUser: 99, // must clamp down to security ceiling (4)
        idleTimeoutMinutes: 10,
        commandsPerMinutePerUser: 500, // must clamp down to security ceiling (60)
        allowPackageInstall: false,
      }),
    });
    assert.equal(ownerPut.status, 200);
    const putJson = (await ownerPut.json()) as { ok: boolean; policy: TerminalAdminPolicy };
    assert.equal(putJson.ok, true);
    assert.equal(putJson.policy.maxConcurrentSessionsPerUser, 4);
    assert.equal(putJson.policy.idleTimeoutMinutes, 10);
    assert.equal(putJson.policy.commandsPerMinutePerUser, 60);
    assert.equal(state.auditEvents.length, 1);
    assert.equal(state.auditEvents[0].action, 'terminal.admin_policy_updated');
  });
});

test('Interactive stderr, SIGINT process-group interrupt, workspace reset, disk cleanup, X-Terminal-Runner-Token auth, SSRF blocking, and JSON 404 guard', async () => {
  const runnerSecret = 'test-isolated-runner-token-sigint987654';

  // 1. SSRF / metadata URL rejected cleanly as RUNNER_INVALID_URL (never probes internal metadata IP)
  await withTerminalServer(
    async ({ baseUrl }) => {
      const healthRes = await fetch(`${baseUrl}/api/terminal/health?refresh=1`);
      assert.equal(healthRes.status, 503);
      const healthJson = (await healthRes.json()) as {
        connected: boolean;
        runnerHealth: { reason: string };
      };
      assert.equal(healthJson.connected, false);
      assert.equal(healthJson.runnerHealth.reason, 'invalid_url');

      const unknownRes = await fetch(`${baseUrl}/api/terminal/does-not-exist`);
      assert.equal(unknownRes.status, 404);
      const unknownJson = (await unknownRes.json()) as { code: string };
      assert.equal(unknownJson.code, 'TERMINAL_ENDPOINT_NOT_FOUND');
    },
    {
      env: {
        TERMINAL_RUNNER_URL: 'http://169.254.169.254/latest/meta-data',
        TERMINAL_RUNNER_AUTH_TOKEN: runnerSecret,
      },
    },
  );

  // 2. Real runner: X-Terminal-Runner-Token header auth, stderr/exit code, SIGINT interrupt, workspace reset, and on-disk workspace deletion
  await withIsolatedRunner(runnerSecret, async (runnerUrl, workspaceBaseDir) => {
    // Direct runner health check works with X-Terminal-Runner-Token (Cloud Run IAM compatibility)
    const directAltAuth = await fetch(`${runnerUrl}/health`, {
      headers: { 'X-Terminal-Runner-Token': runnerSecret },
    });
    assert.equal(directAltAuth.status, 200);

    await withTerminalServer(
      async ({ baseUrl, wsBaseUrl }) => {
        const createRes = await fetch(`${baseUrl}/api/terminal/sessions`, {
          method: 'POST',
          headers: { 'x-test-role': 'player' },
        });
        assert.equal(createRes.status, 201);
        const created = (await createRes.json()) as {
          session: { sessionId: string };
          wsTicket: string;
        };

        const ws = await openWs(`${wsBaseUrl}/ws/terminal`);
        const connPromise = nextWsJson(ws, (m) => m.type === 'connected');
        ws.send(
          JSON.stringify({
            type: 'auth',
            sessionId: created.session.sessionId,
            ticket: created.wsTicket,
          }),
        );
        await connPromise;

        // Collect workspace directory path via pwd
        const pwdExitPromise = new Promise<{ stdout: string; exitCode: number }>((resolve, reject) => {
          let stdout = '';
          const timer = setTimeout(() => reject(new Error('pwd timed out')), 4_000);
          const onMsg = (raw: WebSocket.RawData) => {
            const m = JSON.parse(String(raw)) as { type?: string; data?: string; exitCode?: number };
            if (m.type === 'stdout' && m.data) stdout += m.data;
            if (m.type === 'exit') {
              clearTimeout(timer);
              ws.off('message', onMsg);
              resolve({ stdout: stdout.trim(), exitCode: m.exitCode ?? 0 });
            }
          };
          ws.on('message', onMsg);
          ws.send(JSON.stringify({ type: 'exec', command: 'pwd' }));
        });
        const pwdRes = await pwdExitPromise;
        assert.equal(pwdRes.exitCode, 0);
        assert.ok(pwdRes.stdout.startsWith(workspaceBaseDir));
        const sessionDiskDir = pwdRes.stdout;

        // Verify stderr + non-zero exit code over WebSocket
        const errRes = await new Promise<{ stderr: string; exitCode: number }>((resolve, reject) => {
          let stderr = '';
          const timer = setTimeout(() => reject(new Error('stderr cmd timed out')), 4_000);
          const onMsg = (raw: WebSocket.RawData) => {
            const m = JSON.parse(String(raw)) as { type?: string; data?: string; exitCode?: number };
            if (m.type === 'stderr' && m.data) stderr += m.data;
            if (m.type === 'exit') {
              clearTimeout(timer);
              ws.off('message', onMsg);
              resolve({ stderr: stderr.trim(), exitCode: m.exitCode ?? 0 });
            }
          };
          ws.on('message', onMsg);
          ws.send(JSON.stringify({ type: 'exec', command: 'echo "err-marker" >&2; exit 7' }));
        });
        assert.ok(errRes.stderr.includes('err-marker'));
        assert.equal(errRes.exitCode, 7);

        // Verify SIGINT process-group interrupt stops a long-running command promptly (< 2s)
        const interruptStart = Date.now();
        const interruptedPromise = nextWsJson(ws, (m) => m.type === 'exit', 4_000);
        ws.send(JSON.stringify({ type: 'exec', command: 'sleep 15' }));
        await new Promise((r) => setTimeout(r, 150));
        ws.send(JSON.stringify({ type: 'interrupt' }));
        const interruptedExit = await interruptedPromise;
        const interruptElapsedMs = Date.now() - interruptStart;
        assert.ok(interruptElapsedMs < 3_000, `Expected SIGINT to stop sleep promptly, took ${interruptElapsedMs}ms`);
        assert.notEqual(interruptedExit.exitCode, 0);

        // Create file inside subdir, cd into it, then call /reset and confirm cwd resets to ~ and files are wiped
        const cdExit = nextWsJson(ws, (m) => m.type === 'exit', 4_000);
        ws.send(JSON.stringify({ type: 'exec', command: 'mkdir sub && cd sub && touch secret.txt' }));
        const cdDone = await cdExit;
        assert.equal(cdDone.cwd, '~/sub');

        const resetRes = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(created.session.sessionId)}/reset`,
          { method: 'POST', headers: { 'x-test-role': 'player' } },
        );
        assert.equal(resetRes.status, 200);
        const resetJson = (await resetRes.json()) as { ok: boolean; reset: boolean; cwd: string };
        assert.equal(resetJson.ok, true);
        assert.equal(resetJson.reset, true);
        assert.equal(resetJson.cwd, '~');

        const filesRes = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(created.session.sessionId)}/files`,
          { headers: { 'x-test-role': 'player' } },
        );
        assert.equal(filesRes.status, 200);
        const filesJson = (await filesRes.json()) as { entries: Array<{ name: string }> };
        assert.equal(filesJson.entries.length, 0);

        // Terminate session and verify the isolated workspace directory is deleted from disk
        const closedPromise = waitForWsClose(ws);
        const delRes = await fetch(
          `${baseUrl}/api/terminal/sessions/${encodeURIComponent(created.session.sessionId)}`,
          { method: 'DELETE', headers: { 'x-test-role': 'player' } },
        );
        assert.equal(delRes.status, 200);
        const closed = await closedPromise;
        assert.equal(closed.code, 4410);

        await assert.rejects(
          () => fs.stat(sessionDiskDir),
          'Expected isolated workspace directory on runner disk to be removed after DELETE',
        );
      },
      {
        allowLocalRunnerUrl: true,
        env: {
          TERMINAL_RUNNER_URL: runnerUrl,
          TERMINAL_RUNNER_AUTH_TOKEN: runnerSecret,
        },
      },
    );
  });
});

test('Runner health reports OS metadata, enforces allowPackageInstall=false, isolates TMPDIR, supports interactive bash pipelines, and enforces 20 commands/min rate limit', async () => {
  const runnerSecret = 'test-isolated-runner-token-policy123456';

  await withIsolatedRunner(runnerSecret, async (runnerUrl, workspaceBaseDir) => {
    await withTerminalServer(
      async ({ baseUrl, wsBaseUrl }) => {
        // 1. Health endpoint surfaces non-secret runner metadata (service, osName, kaliCompatible)
        const healthRes = await fetch(`${baseUrl}/api/terminal/health?refresh=1`);
        assert.equal(healthRes.status, 200);
        const healthJson = (await healthRes.json()) as {
          connected: boolean;
          runnerHealth: { ok: boolean; service: string; osName: string; kaliCompatible: boolean };
        };
        assert.equal(healthJson.connected, true);
        assert.equal(healthJson.runnerHealth.service, 'kali3977-isolated-runner');
        assert.equal(typeof healthJson.runnerHealth.osName, 'string');
        assert.equal(typeof healthJson.runnerHealth.kaliCompatible, 'boolean');

        // 2. Provision session and connect WebSocket
        const createRes = await fetch(`${baseUrl}/api/terminal/sessions`, {
          method: 'POST',
          headers: { 'x-test-role': 'player' },
        });
        assert.equal(createRes.status, 201);
        const created = (await createRes.json()) as {
          session: { sessionId: string };
          wsTicket: string;
        };

        const ws = await openWs(`${wsBaseUrl}/ws/terminal`);
        const connPromise = nextWsJson(ws, (m) => m.type === 'connected');
        ws.send(
          JSON.stringify({
            type: 'auth',
            sessionId: created.session.sessionId,
            ticket: created.wsTicket,
          }),
        );
        await connPromise;

        const execWs = (command: string) =>
          new Promise<{ stdout: string; stderr: string; exitCode: number }>((resolve, reject) => {
            let stdout = '';
            let stderr = '';
            const timer = setTimeout(() => reject(new Error(`Timed out: ${command}`)), 5_000);
            const onMsg = (raw: WebSocket.RawData) => {
              const m = JSON.parse(String(raw)) as { type?: string; data?: string; exitCode?: number };
              if (m.type === 'stdout' && m.data) stdout += m.data;
              if (m.type === 'stderr' && m.data) stderr += m.data;
              if (m.type === 'exit') {
                clearTimeout(timer);
                ws.off('message', onMsg);
                resolve({ stdout: stdout.trim(), stderr: stderr.trim(), exitCode: m.exitCode ?? 0 });
              }
            };
            ws.on('message', onMsg);
            ws.send(JSON.stringify({ type: 'exec', command }));
          });

        // 3. Verify TMPDIR is strictly confined inside the session's ephemeral workspace
        const tmpRes = await execWs('echo "$TMPDIR"');
        assert.equal(tmpRes.exitCode, 0);
        assert.ok(
          tmpRes.stdout.startsWith(workspaceBaseDir) && tmpRes.stdout.endsWith('/.tmp'),
          `Expected TMPDIR inside isolated workspace, got "${tmpRes.stdout}"`,
        );

        // 4. Verify interactive Bash pipeline & subshell execution
        const pipeRes = await execWs('echo "kali-sandbox-ok" | tr a-z A-Z');
        assert.equal(pipeRes.exitCode, 0);
        assert.equal(pipeRes.stdout, 'KALI-SANDBOX-OK');

        // 5. Verify allowPackageInstall=false blocks apt-get cleanly (exit code 126)
        const aptRes = await execWs('apt-get update');
        assert.equal(aptRes.exitCode, 126);
        assert.match(aptRes.stderr, /Package installation/i);

        // 6. Verify 20 commands/minute rate limit is enforced (3 already used above; 17 more succeed, 21st rejected)
        for (let i = 0; i < 17; i += 1) {
          const r = await execWs('true');
          assert.equal(r.exitCode, 0);
        }
        const rateErrPromise = nextWsJson(ws, (m) => m.type === 'error' && m.code === 'RATE_LIMITED', 3_000);
        ws.send(JSON.stringify({ type: 'exec', command: 'echo over-limit' }));
        const rateErr = await rateErrPromise;
        assert.equal(rateErr.code, 'RATE_LIMITED');

        // Cleanup
        await fetch(`${baseUrl}/api/terminal/sessions/${encodeURIComponent(created.session.sessionId)}`, {
          method: 'DELETE',
          headers: { 'x-test-role': 'player' },
        });
      },
      {
        allowLocalRunnerUrl: true,
        env: {
          TERMINAL_RUNNER_URL: runnerUrl,
          TERMINAL_RUNNER_AUTH_TOKEN: runnerSecret,
        },
      },
    );
  });
});


