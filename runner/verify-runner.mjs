#!/usr/bin/env node
/**
 * Kali3977 Isolated Runner Live Verification Script
 *
 * Verifies against an actually deployed external runner:
 *  1. Unauthenticated /health request is rejected (HTTP 401)
 *  2. Authenticated /health succeeds and reports OS / Kali compatibility
 *  3. Isolated session creation succeeds (POST /terminal/sessions)
 *  4. Authenticated WebSocket handshake + real pwd, whoami, ls, interactive bash pipe
 *  5. Sandbox policy enforcement (allowPackageInstall: false blocks apt-get)
 *  6. Clean session termination & teardown (DELETE /terminal/sessions/:id)
 *
 * Usage:
 *   TERMINAL_RUNNER_URL="https://<your-runner>" \
 *   TERMINAL_RUNNER_AUTH_TOKEN="<your-token>" \
 *   node runner/verify-runner.mjs
 */

import assert from 'node:assert/strict';
import { WebSocket } from 'ws';

const rawUrl = (process.env.TERMINAL_RUNNER_URL || '').trim().replace(/\/+$/, '');
const token = (process.env.TERMINAL_RUNNER_AUTH_TOKEN || '').trim();

if (!rawUrl || token.length < 8) {
  console.error(
    'Error: TERMINAL_RUNNER_URL and TERMINAL_RUNNER_AUTH_TOKEN (min 8 chars) must be set in the environment.',
  );
  process.exit(1);
}

const authHeaders = {
  Authorization: `Bearer ${token}`,
  'X-Terminal-Runner-Token': token,
};

function runWsCommand(ws, command, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error(`WebSocket command timed out: ${command}`));
    }, timeoutMs);

    const onMsg = (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'stdout' && typeof msg.data === 'string') stdout += msg.data;
      if (msg.type === 'stderr' && typeof msg.data === 'string') stderr += msg.data;
      if (msg.type === 'exit') {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve({
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: typeof msg.exitCode === 'number' ? msg.exitCode : 0,
          cwd: msg.cwd || '~',
        });
      }
    };

    ws.on('message', onMsg);
    ws.send(JSON.stringify({ type: 'exec', command, allowPackageInstall: false }));
  });
}

async function main() {
  let remoteSessionId = null;
  let ws = null;

  try {
    // 1. Unauthenticated /health must return 401
    const unauthRes = await fetch(`${rawUrl}/health`);
    assert.equal(unauthRes.status, 401, `Expected 401 for unauthenticated /health, got ${unauthRes.status}`);
    console.log('[PASS] 1. Unauthenticated /health rejected (HTTP 401)');

    // 2. Authenticated /health must return 200
    const startMs = Date.now();
    const healthRes = await fetch(`${rawUrl}/health`, { headers: authHeaders });
    const latencyMs = Date.now() - startMs;
    assert.equal(healthRes.status, 200, `Expected 200 for authenticated /health, got ${healthRes.status}`);
    const health = await healthRes.json();
    assert.equal(health.ok, true, 'Runner /health did not return ok: true');
    console.log(
      `[PASS] 2. Authenticated /health OK (${latencyMs}ms · service=${health.service || 'unknown'} · os=${health.osName || health.platform} · kaliCompatible=${Boolean(health.kaliCompatible)})`,
    );

    // 3. Provision isolated session
    const createRes = await fetch(`${rawUrl}/terminal/sessions`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 999999,
        username: 'verify_probe',
        idleTimeoutMs: 15 * 60_000,
        maxDurationMs: 60 * 60_000,
        allowPackageInstall: false,
        resources: { cpuCores: 1, ramMb: 512, storageMb: 512, maxProcesses: 64 },
      }),
    });
    assert.equal(createRes.status, 201, `Expected 201 from POST /terminal/sessions, got ${createRes.status}`);
    const created = await createRes.json();
    assert.equal(created.created, true);
    assert.ok(created.remoteSessionId, 'Missing remoteSessionId');
    remoteSessionId = created.remoteSessionId;
    console.log(`[PASS] 3. Isolated session created (${remoteSessionId})`);

    // 4. Open authenticated WebSocket to runner session
    const wsBase = rawUrl.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    const wsUrl = `${wsBase}/terminal/sessions/${encodeURIComponent(remoteSessionId)}/ws`;
    ws = await new Promise((resolve, reject) => {
      const sock = new WebSocket(wsUrl, { headers: authHeaders, handshakeTimeout: 8_000 });
      sock.once('open', () => resolve(sock));
      sock.once('error', reject);
    });
    console.log('[PASS] 4. Authenticated WebSocket stream connected');

    // 5. Execute real pwd, whoami, ls, and interactive bash pipeline
    const pwd = await runWsCommand(ws, 'pwd');
    assert.equal(pwd.exitCode, 0);
    assert.ok(pwd.stdout.includes(remoteSessionId), `Expected pwd inside isolated workspace, got: ${pwd.stdout}`);

    const whoami = await runWsCommand(ws, 'whoami');
    assert.equal(whoami.exitCode, 0);
    assert.ok(whoami.stdout.length > 0 && whoami.stdout !== 'root', `Expected non-root user, got: ${whoami.stdout}`);

    const ls = await runWsCommand(ws, 'touch probe.txt && ls');
    assert.equal(ls.exitCode, 0);
    assert.ok(ls.stdout.includes('probe.txt'), `Expected probe.txt in ls output, got: ${ls.stdout}`);

    const bashPipe = await runWsCommand(ws, 'echo "kali3977-live" | tr a-z A-Z');
    assert.equal(bashPipe.exitCode, 0);
    assert.equal(bashPipe.stdout, 'KALI3977-LIVE');
    console.log(`[PASS] 5. Real commands verified (whoami=${whoami.stdout}, pwd=${pwd.stdout}, ls=probe.txt, bash pipe=KALI3977-LIVE)`);

    // 6. Verify allowPackageInstall: false blocks apt-get
    const blockedApt = await runWsCommand(ws, 'apt-get update');
    assert.equal(blockedApt.exitCode, 126);
    console.log('[PASS] 6. Policy check passed (apt-get blocked when allowPackageInstall=false)');

    // 7. Terminate session and confirm cleanup
    const delRes = await fetch(`${rawUrl}/terminal/sessions/${encodeURIComponent(remoteSessionId)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(delRes.status, 200);
    remoteSessionId = null;
    console.log('[PASS] 7. Isolated session terminated and cleaned up');
    console.log('\nALL RUNNER VERIFICATION CHECKS PASSED.');
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close();
    }
    if (remoteSessionId) {
      await fetch(`${rawUrl}/terminal/sessions/${encodeURIComponent(remoteSessionId)}`, {
        method: 'DELETE',
        headers: authHeaders,
      }).catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error('[FAIL]', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
