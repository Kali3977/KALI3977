import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { WebSocket, WebSocketServer } from 'ws';

/**
 * Kali3977 Isolated Kali Linux Execution Runner Service
 *
 * IMPORTANT SECURITY BOUNDARY:
 * - Deploy this service in a DEDICATED, ISOLATED container/VM/Cloud Run service
 *   (using runner/Dockerfile based on kalilinux/kali-rolling, non-root user,
 *   dropped Linux capabilities, seccomp, CPU/RAM/PID limits, and restricted egress).
 * - NEVER run this inside the main Kali3977 application server container.
 * - Authenticate every HTTP & WebSocket request with `Authorization: Bearer <TERMINAL_RUNNER_AUTH_TOKEN>`.
 */

const DEFAULT_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_MAX_DURATION_MS = 60 * 60 * 1000;
const DEFAULT_COMMAND_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_OUTPUT_BYTES = 64 * 1024;
const PACKAGE_INSTALL_BLOCK_RE = /(?:^|[;&|]\s*)(?:sudo\s+)?(?:apt|apt-get|dpkg|aptitude)\b/i;

function detectHostOsInfo() {
  try {
    const raw = fsSync.readFileSync('/etc/os-release', 'utf8');
    const prettyMatch = /^PRETTY_NAME="?([^"\n]+)"?/m.exec(raw);
    const idMatch = /^ID="?([^"\n]+)"?/m.exec(raw);
    const osName = (prettyMatch?.[1] || idMatch?.[1] || process.platform).trim();
    const id = (idMatch?.[1] || '').trim().toLowerCase();
    const kaliCompatible = id === 'kali' || /kali/i.test(osName);
    return { osName, kaliCompatible };
  } catch {
    return { osName: process.platform, kaliCompatible: false };
  }
}

function loadRunnerAuthToken(explicitToken) {
  if (typeof explicitToken === 'string' && explicitToken.trim()) {
    return explicitToken.trim();
  }
  const tokenFile = (process.env.TERMINAL_RUNNER_AUTH_TOKEN_FILE || '').trim();
  if (tokenFile) {
    try {
      const fromFile = fsSync.readFileSync(tokenFile, 'utf8').trim();
      if (fromFile) return fromFile;
    } catch {
      // Fall through to env variable
    }
  }
  return (process.env.TERMINAL_RUNNER_AUTH_TOKEN || '').trim();
}

function timingSafeEqualString(provided, expectedToken) {
  if (typeof provided !== 'string' || !provided || !expectedToken) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedToken, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function timingSafeRunnerAuth(headers, expectedToken) {
  const authHeader = headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const provided = authHeader.slice('Bearer '.length).trim();
    if (timingSafeEqualString(provided, expectedToken)) return true;
  }
  const altHeader = headers?.['x-terminal-runner-token'];
  if (typeof altHeader === 'string') {
    if (timingSafeEqualString(altHeader.trim(), expectedToken)) return true;
  }
  return false;
}

function signalProcessGroup(child, signal) {
  if (!child || child.killed) return;
  try {
    if (typeof child.pid === 'number' && child.pid > 0 && process.platform !== 'win32') {
      process.kill(-child.pid, signal);
      return;
    }
  } catch {
    // Fallback to direct child signal if process group already exited
  }
  try {
    child.kill(signal);
  } catch {
    // ignore
  }
}

function readJsonBody(req, maxBytes = 128 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function writeJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function isSubPath(parentDir, targetPath) {
  const rel = path.relative(parentDir, targetPath);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Create an isolated execution runner HTTP + WebSocket server instance.
 * Exported as a factory so it can run standalone in `runner/Dockerfile`
 * AND be exercised in automated end-to-end integration tests.
 */
export function createIsolatedRunnerServer(options = {}) {
  const authToken = loadRunnerAuthToken(options.authToken);
  if (authToken.length < 8) {
    throw new Error(
      'TERMINAL_RUNNER_AUTH_TOKEN (or TERMINAL_RUNNER_AUTH_TOKEN_FILE) must be set (minimum 8 characters) before starting the isolated runner.',
    );
  }

  const hostOs = detectHostOsInfo();
  const envWorkspacesDir = (process.env.TERMINAL_RUNNER_WORKSPACES_DIR || '').trim();
  const workspaceBaseDir = options.workspaceBaseDir
    ? path.resolve(options.workspaceBaseDir)
    : envWorkspacesDir
      ? path.resolve(envWorkspacesDir)
      : path.join(os.tmpdir(), 'kali3977-runner-workspaces');
  const shellBinary = options.shellBinary || process.env.TERMINAL_RUNNER_SHELL || '/bin/bash';
  const maxActiveSessions = options.maxActiveSessions ?? Number(process.env.RUNNER_MAX_SESSIONS || 64);

  /** @type {Map<string, { id: string, userId: number, username: string, workspaceDir: string, tmpDir: string, cwd: string, createdAtMs: number, lastActivityAtMs: number, idleTimeoutMs: number, maxDurationMs: number, allowPackageInstall: boolean, storageMb: number, activeChild: import('node:child_process').ChildProcess | null, sockets: Set<WebSocket> }>} */
  const sessions = new Map();

  async function destroySession(sessionId, reason = 'Session terminated') {
    const sess = sessions.get(sessionId);
    if (!sess) return false;
    sessions.delete(sessionId);

    if (sess.activeChild && !sess.activeChild.killed) {
      signalProcessGroup(sess.activeChild, 'SIGKILL');
      sess.activeChild = null;
    }

    for (const sock of sess.sockets) {
      if (sock.readyState === WebSocket.OPEN) {
        try {
          sock.send(JSON.stringify({ type: 'session_ended', reason }));
          sock.close(4410, reason.slice(0, 100));
        } catch {
          // ignore
        }
      }
    }
    sess.sockets.clear();

    try {
      await fs.rm(sess.workspaceDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
    return true;
  }

  // Sweep expired sessions every 30s
  const reaperTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, sess] of sessions.entries()) {
      if (now - sess.createdAtMs >= sess.maxDurationMs || now - sess.lastActivityAtMs >= sess.idleTimeoutMs) {
        void destroySession(id, 'Session expired due to idle or maximum lifetime policy.');
      }
    }
  }, 30_000);
  reaperTimer.unref();

  /**
   * Execute a real shell command inside the session's isolated workspace directory
   * with stateful working directory tracking, output byte ceiling, timeout, resource limits,
   * and optional live streaming callbacks.
   */
  function runSessionCommand(sess, params) {
    const command = String(params.command || '').trim();
    const timeoutMs = Math.max(1_000, Math.min(300_000, Number(params.timeoutMs) || DEFAULT_COMMAND_TIMEOUT_MS));
    const maxOutputBytes = Math.max(
      1024,
      Math.min(256 * 1024, Number(params.maxOutputBytes) || DEFAULT_MAX_OUTPUT_BYTES),
    );
    const allowPackageInstall =
      typeof params.allowPackageInstall === 'boolean'
        ? params.allowPackageInstall
        : sess.allowPackageInstall;
    const onStdout = typeof params.onStdout === 'function' ? params.onStdout : null;
    const onStderr = typeof params.onStderr === 'function' ? params.onStderr : null;

    const currentRel = path.relative(sess.workspaceDir, sess.cwd);
    const currentDisplayCwd = currentRel ? `~/${currentRel.replace(/\\/g, '/')}` : '~';

    if (!command) {
      return Promise.resolve({
        stdout: '',
        stderr: 'Command cannot be empty.',
        exitCode: 1,
        cwd: currentDisplayCwd,
        durationMs: 0,
      });
    }

    if (!allowPackageInstall && PACKAGE_INSTALL_BLOCK_RE.test(command)) {
      const msg =
        'Package installation (apt/dpkg) is disabled by platform sandbox policy.';
      if (onStderr) onStderr(msg);
      return Promise.resolve({
        stdout: '',
        stderr: msg,
        exitCode: 126,
        cwd: currentDisplayCwd,
        durationMs: 0,
      });
    }

    if (sess.activeChild) {
      return Promise.resolve({
        stdout: '',
        stderr: 'Another command is already running in this session. Press Ctrl+C to interrupt it first.',
        exitCode: 16,
        cwd: currentDisplayCwd,
        durationMs: 0,
      });
    }

    const startMs = Date.now();
    const marker = `__KALI3977_CWD_${crypto.randomBytes(6).toString('hex')}__`;
    const cpuLimitSec = Math.max(5, Math.ceil(timeoutMs / 1000) + 5);
    const fileLimitBlocks = Math.max(64 * 2048, Math.min(2048 * 2048, (sess.storageMb || 512) * 2048));
    // Enforce per-command umask, CPU ceiling, and max file size inside isolated shell,
    // preserve exit code, then emit updated pwd via a unique marker
    const wrappedScript = [
      'umask 077',
      `ulimit -t ${cpuLimitSec} 2>/dev/null || true`,
      `ulimit -f ${fileLimitBlocks} 2>/dev/null || true`,
      command,
      '__rc=$?',
      `printf "\\n${marker}%s\\n" "$(pwd)"`,
      'exit $__rc',
    ].join('\n');

    return new Promise((resolve) => {
      let stdoutBuf = '';
      let stderrBuf = '';
      let stdoutBytes = 0;
      let stderrBytes = 0;
      let timedOut = false;

      const child = spawn(shellBinary, ['-lc', wrappedScript], {
        cwd: sess.cwd,
        detached: process.platform !== 'win32',
        env: {
          PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
          HOME: sess.workspaceDir,
          TMPDIR: sess.tmpDir,
          USER: sess.username,
          TERM: 'xterm-256color',
          LANG: 'C.UTF-8',
          KALI3977_SANDBOX_SESSION: sess.id,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      sess.activeChild = child;
      sess.lastActivityAtMs = Date.now();

      const timer = setTimeout(() => {
        timedOut = true;
        signalProcessGroup(child, 'SIGKILL');
      }, timeoutMs);

      let pendingMarkerTail = '';

      child.stdout.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        if (stdoutBytes < maxOutputBytes) {
          const remaining = maxOutputBytes - stdoutBytes;
          const slice = text.slice(0, remaining);
          stdoutBuf += slice;
          stdoutBytes += Buffer.byteLength(slice, 'utf8');
        }
        if (onStdout) {
          // Hold back marker lines from live streaming
          const combined = pendingMarkerTail + text;
          const markerIdx = combined.indexOf(marker);
          if (markerIdx >= 0) {
            const before = combined.slice(0, markerIdx).replace(/\n$/, '');
            if (before) onStdout(before);
            pendingMarkerTail = combined.slice(markerIdx);
          } else {
            const safeKeep = Math.min(combined.length, marker.length + 2);
            const emitNow = combined.slice(0, combined.length - safeKeep);
            if (emitNow) onStdout(emitNow);
            pendingMarkerTail = combined.slice(combined.length - safeKeep);
          }
        }
      });

      child.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        if (stderrBytes < maxOutputBytes) {
          const remaining = maxOutputBytes - stderrBytes;
          const slice = text.slice(0, remaining);
          stderrBuf += slice;
          stderrBytes += Buffer.byteLength(slice, 'utf8');
          if (onStderr) onStderr(slice);
        }
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        sess.activeChild = null;
        resolve({
          stdout: '',
          stderr: `Failed to execute command in isolated environment: ${err.message}`,
          exitCode: 127,
          cwd: sess.cwd,
          durationMs: Date.now() - startMs,
        });
      });

      child.on('close', (code, signal) => {
        clearTimeout(timer);
        sess.activeChild = null;
        sess.lastActivityAtMs = Date.now();

        let cleanStdout = stdoutBuf;
        const markerRe = new RegExp(`\\n?${marker}([^\\r\\n]+)\\n?`);
        const match = markerRe.exec(cleanStdout);
        if (match) {
          const nextDir = match[1].trim();
          if (nextDir && isSubPath(sess.workspaceDir, nextDir)) {
            sess.cwd = nextDir;
          }
          cleanStdout = cleanStdout.replace(markerRe, '');
        }
        if (onStdout && pendingMarkerTail) {
          const cleanTail = pendingMarkerTail.replace(markerRe, '').replace(/\n$/, '');
          if (cleanTail) onStdout(cleanTail);
        }

        const finalStderr = timedOut
          ? `${stderrBuf}${stderrBuf ? '\n' : ''}Command timed out after ${Math.round(timeoutMs / 1000)}s.`
          : stderrBuf;

        // Present display cwd relative to session workspace (~ or ~/subdir)
        const rel = path.relative(sess.workspaceDir, sess.cwd);
        const displayCwd = rel ? `~/${rel.replace(/\\/g, '/')}` : '~';

        const sigNum = signal && os.constants?.signals?.[signal];
        const resolvedExitCode = timedOut
          ? 124
          : typeof code === 'number'
            ? code
            : typeof sigNum === 'number'
              ? 128 + sigNum
              : signal
                ? 130
                : 0;

        resolve({
          stdout: cleanStdout.replace(/\n$/, ''),
          stderr: finalStderr.replace(/\n$/, ''),
          exitCode: resolvedExitCode,
          cwd: displayCwd,
          durationMs: Date.now() - startMs,
        });
      });
    });
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  const server = http.createServer(async (req, res) => {
    // Authenticate every HTTP route (including /health) using constant-time token check
    if (!timingSafeRunnerAuth(req.headers, authToken)) {
      writeJson(res, 401, { ok: false, error: 'Unauthorized: invalid or missing runner bearer token.' });
      return;
    }

    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      writeJson(res, 200, {
        ok: true,
        service: 'kali3977-isolated-runner',
        osName: hostOs.osName,
        kaliCompatible: hostOs.kaliCompatible,
        shell: shellBinary,
        activeSessions: sessions.size,
        maxActiveSessions,
        platform: process.platform,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/terminal/sessions') {
      if (sessions.size >= maxActiveSessions) {
        writeJson(res, 503, { created: false, error: 'Runner capacity reached.' });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        writeJson(res, 400, { created: false, error: 'Malformed JSON body.' });
        return;
      }

      const remoteSessionId = `rs_${crypto.randomBytes(12).toString('hex')}`;
      const username =
        typeof body.username === 'string' && body.username.trim()
          ? body.username.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 24)
          : 'kali';
      const userId = Number.isInteger(body.userId) ? body.userId : 0;
      const idleTimeoutMs = Math.max(
        60_000,
        Math.min(60 * 60_000, Number(body.idleTimeoutMs) || DEFAULT_IDLE_TIMEOUT_MS),
      );
      const maxDurationMs = Math.max(
        5 * 60_000,
        Math.min(180 * 60_000, Number(body.maxDurationMs) || DEFAULT_MAX_DURATION_MS),
      );
      const allowPackageInstall = body.allowPackageInstall === true;
      const rawStorageMb =
        body.resources && typeof body.resources === 'object' ? Number(body.resources.storageMb) : NaN;
      const storageMb = Number.isFinite(rawStorageMb)
        ? Math.max(64, Math.min(2048, Math.round(rawStorageMb)))
        : 512;

      const workspaceDir = path.join(workspaceBaseDir, remoteSessionId);
      const tmpDir = path.join(workspaceDir, '.tmp');
      await fs.mkdir(workspaceDir, { recursive: true, mode: 0o700 });
      await fs.mkdir(tmpDir, { recursive: true, mode: 0o700 });

      const now = Date.now();
      sessions.set(remoteSessionId, {
        id: remoteSessionId,
        userId,
        username,
        workspaceDir,
        tmpDir,
        cwd: workspaceDir,
        createdAtMs: now,
        lastActivityAtMs: now,
        idleTimeoutMs,
        maxDurationMs,
        allowPackageInstall,
        storageMb,
        activeChild: null,
        sockets: new Set(),
      });

      writeJson(res, 201, {
        created: true,
        status: 'active',
        remoteSessionId,
        cwd: '~',
        prompt: `${username}@kali-sandbox:~$`,
        banner: `Connected to isolated Kali3977 execution sandbox (${remoteSessionId} · ${hostOs.osName}). Ephemeral workspace ready.`,
      });
      return;
    }

    const sessionMatch = /^\/terminal\/sessions\/([^/]+)(?:\/(exec|interrupt|files|reset))?$/.exec(
      pathname,
    );
    if (!sessionMatch) {
      writeJson(res, 404, { error: 'Not found.' });
      return;
    }

    const remoteSessionId = decodeURIComponent(sessionMatch[1]);
    const action = sessionMatch[2] || '';
    const sess = sessions.get(remoteSessionId);

    if (req.method === 'DELETE' && !action) {
      await destroySession(remoteSessionId, 'Session terminated by client.');
      writeJson(res, 200, { ok: true, terminated: true });
      return;
    }

    if (!sess) {
      writeJson(res, 404, { error: 'Remote terminal session not found.' });
      return;
    }

    if (req.method === 'POST' && action === 'exec') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        writeJson(res, 400, { error: 'Malformed JSON body.' });
        return;
      }
      const result = await runSessionCommand(sess, body);
      writeJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && action === 'interrupt') {
      if (sess.activeChild && !sess.activeChild.killed) {
        signalProcessGroup(sess.activeChild, 'SIGINT');
        writeJson(res, 200, { ok: true, interrupted: true });
        return;
      }
      writeJson(res, 200, { ok: true, interrupted: false });
      return;
    }

    if (req.method === 'GET' && action === 'files') {
      const relPath = (parsedUrl.searchParams.get('path') || '').trim();
      const resolved = path.resolve(sess.workspaceDir, relPath);
      if (!isSubPath(sess.workspaceDir, resolved)) {
        writeJson(res, 400, { error: 'Path escapes isolated workspace.' });
        return;
      }
      try {
        const entries = await fs.readdir(resolved, { withFileTypes: true });
        writeJson(res, 200, {
          path: relPath,
          entries: entries
            .filter((e) => !(resolved === sess.workspaceDir && e.name === '.tmp'))
            .map((e) => ({
              name: e.name,
              type: e.isDirectory() ? 'dir' : 'file',
            })),
        });
      } catch {
        writeJson(res, 404, { error: 'Workspace path not found.' });
      }
      return;
    }

    if (req.method === 'POST' && action === 'reset') {
      if (sess.activeChild && !sess.activeChild.killed) {
        signalProcessGroup(sess.activeChild, 'SIGKILL');
        sess.activeChild = null;
      }
      await fs.rm(sess.workspaceDir, { recursive: true, force: true });
      await fs.mkdir(sess.workspaceDir, { recursive: true, mode: 0o700 });
      await fs.mkdir(sess.tmpDir, { recursive: true, mode: 0o700 });
      sess.cwd = sess.workspaceDir;
      sess.lastActivityAtMs = Date.now();
      writeJson(res, 200, { ok: true, reset: true, cwd: '~' });
      return;
    }

    writeJson(res, 405, { error: 'Method not allowed.' });
  });

  // Authenticated interactive WebSocket endpoint: WS /terminal/sessions/:remoteSessionId/ws
  server.on('upgrade', (req, socket, head) => {
    if (!timingSafeRunnerAuth(req.headers, authToken)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const match = /^\/terminal\/sessions\/([^/]+)\/ws$/.exec(parsedUrl.pathname);
    if (!match) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const remoteSessionId = decodeURIComponent(match[1]);
    const sess = sessions.get(remoteSessionId);
    if (!sess) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      sess.sockets.add(ws);
      ws.on('close', () => {
        sess.sockets.delete(ws);
      });
      ws.on('error', () => {
        sess.sockets.delete(ws);
      });
      ws.on('message', async (raw) => {
        let msg;
        try {
          msg = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (msg.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', ts: typeof msg.ts === 'number' ? msg.ts : Date.now() }));
          }
          return;
        }
        if (msg.type === 'exec') {
          const result = await runSessionCommand(sess, {
            command: msg.command,
            timeoutMs: msg.timeoutMs,
            maxOutputBytes: msg.maxOutputBytes,
            allowPackageInstall: msg.allowPackageInstall,
            onStdout: (chunk) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'stdout', data: chunk }));
              }
            },
            onStderr: (chunk) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'stderr', data: chunk }));
              }
            },
          });
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'exit',
                exitCode: result.exitCode,
                cwd: result.cwd,
                durationMs: result.durationMs,
              }),
            );
          }
        } else if (msg.type === 'interrupt') {
          if (sess.activeChild && !sess.activeChild.killed) {
            signalProcessGroup(sess.activeChild, 'SIGINT');
          }
        }
      });
    });
  });

  async function shutdown() {
    clearInterval(reaperTimer);
    for (const id of Array.from(sessions.keys())) {
      await destroySession(id, 'Runner shutting down.');
    }
    await new Promise((resolve) => wss.close(() => resolve()));
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return { server, wss, sessions, workspaceBaseDir, shutdown };
}

// Run directly when executed as standalone runner entrypoint (`node runner/server.mjs`)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const port = Number(process.env.PORT || 8081);
  const host = process.env.HOST || '0.0.0.0';
  const runner = createIsolatedRunnerServer();
  runner.server.listen(port, host, () => {
    console.log(`[Kali3977 Isolated Runner] Listening on http://${host}:${port}`);
  });

  const handleSignal = () => {
    void runner.shutdown().finally(() => process.exit(0));
  };
  process.on('SIGTERM', handleSignal);
  process.on('SIGINT', handleSignal);
}
