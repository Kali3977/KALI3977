import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TERMINAL_ADMIN_POLICY,
  TERMINAL_LIMITS,
  canAccessTerminalSession,
  classifyCommandTimeoutCategory,
  isTerminalSessionExpired,
  resolveTerminalRunnerConfig,
  sanitizeTerminalAdminPolicy,
  validateTerminalCommandInput,
  validateWorkspaceFilePath,
} from './terminal-session.ts';

test('resolveTerminalRunnerConfig reports runner_not_connected when env vars are missing', () => {
  const res = resolveTerminalRunnerConfig({});
  assert.equal(res.configured, false);
  assert.equal(res.executionMode, 'runner_not_connected');
  assert.equal(res.missingEnvVars.length, 2);
});

test('resolveTerminalRunnerConfig prefers TERMINAL_RUNNER_URL and falls back to LAB_RUNNER_URL', () => {
  const primary = resolveTerminalRunnerConfig({
    TERMINAL_RUNNER_URL: 'https://runner.kali3977.example/terminal',
    TERMINAL_RUNNER_AUTH_TOKEN: 'super-secret-runner-token',
    LAB_RUNNER_URL: 'https://labs.kali3977.example',
  });
  assert.equal(primary.configured, true);
  assert.equal(primary.runnerSource, 'TERMINAL_RUNNER_URL');
  assert.equal(primary.executionMode, 'isolated_remote_runner');

  const fallback = resolveTerminalRunnerConfig({
    LAB_RUNNER_URL: 'https://labs.kali3977.example',
    LAB_RUNNER_AUTH_TOKEN: 'super-secret-lab-token',
  });
  assert.equal(fallback.configured, true);
  assert.equal(fallback.runnerSource, 'LAB_RUNNER_URL');
});

test('validateTerminalCommandInput accepts normal commands and rejects empty, oversized, or control-byte payloads', () => {
  assert.deepEqual(validateTerminalCommandInput('  whoami  '), { ok: true, command: 'whoami' });
  assert.equal(validateTerminalCommandInput('   ').ok, false);
  assert.equal(validateTerminalCommandInput(null).ok, false);
  assert.equal(validateTerminalCommandInput('a'.repeat(TERMINAL_LIMITS.maxCommandLength + 1)).ok, false);
  assert.equal(validateTerminalCommandInput('ls\u0000-la').ok, false);
  assert.equal(validateTerminalCommandInput('echo \u001b[31mhi').ok, false);
});

test('canAccessTerminalSession strictly isolates sessions per user', () => {
  assert.equal(canAccessTerminalSession({ sessionOwnerId: 10, requesterId: 10, action: 'exec' }), true);
  assert.equal(canAccessTerminalSession({ sessionOwnerId: 10, requesterId: 20, action: 'exec' }), false);
  assert.equal(canAccessTerminalSession({ sessionOwnerId: 10, requesterId: 20, requesterRole: 'admin', action: 'exec' }), false);
  assert.equal(canAccessTerminalSession({ sessionOwnerId: 10, requesterId: 20, requesterRole: 'owner', action: 'exec' }), false);
  assert.equal(canAccessTerminalSession({ sessionOwnerId: 10, requesterId: 20, requesterRole: 'owner', action: 'terminate' }), true);
});

test('isTerminalSessionExpired enforces both idle timeout and max session lifetime', () => {
  const base = 1_000_000;
  assert.equal(isTerminalSessionExpired({ createdAtMs: base, lastActivityAtMs: base, nowMs: base + 60_000 }), false);
  assert.equal(
    isTerminalSessionExpired({
      createdAtMs: base,
      lastActivityAtMs: base,
      nowMs: base + TERMINAL_LIMITS.idleTimeoutMs + 1,
    }),
    true,
  );
  assert.equal(
    isTerminalSessionExpired({
      createdAtMs: base,
      lastActivityAtMs: base + TERMINAL_LIMITS.maxSessionDurationMs - 1000,
      nowMs: base + TERMINAL_LIMITS.maxSessionDurationMs + 1,
    }),
    true,
  );
});

test('sanitizeTerminalAdminPolicy enforces safe upper/lower security bounds', () => {
  const sanitized = sanitizeTerminalAdminPolicy({
    enabled: true,
    maxConcurrentSessionsPerUser: 99,
    maxTabsPerSession: 0,
    idleTimeoutMinutes: 999,
    commandsPerMinutePerUser: 500,
    timeoutsByCategory: {
      basicLinuxSec: 1,
      programmingCompileSec: 500,
      authorizedScanSec: 999,
      longRunningMaxSec: 9999,
    },
    resources: {
      cpuCores: 64,
      ramMb: 99999,
      storageMb: 50,
      maxProcesses: 9999,
    },
    networkPolicy: 'unrestricted_internet',
    allowPackageInstall: true,
  });

  assert.equal(sanitized.maxConcurrentSessionsPerUser, 4);
  assert.equal(sanitized.maxTabsPerSession, 1);
  assert.equal(sanitized.idleTimeoutMinutes, 60);
  assert.equal(sanitized.commandsPerMinutePerUser, 60);
  assert.equal(sanitized.timeoutsByCategory.basicLinuxSec, 5);
  assert.equal(sanitized.timeoutsByCategory.programmingCompileSec, 120);
  assert.equal(sanitized.timeoutsByCategory.authorizedScanSec, 180);
  assert.equal(sanitized.timeoutsByCategory.longRunningMaxSec, 300);
  assert.equal(sanitized.resources.cpuCores, 4);
  assert.equal(sanitized.resources.ramMb, 2048);
  assert.equal(sanitized.resources.storageMb, 128);
  assert.equal(sanitized.resources.maxProcesses, 256);
  assert.equal(sanitized.networkPolicy, DEFAULT_TERMINAL_ADMIN_POLICY.networkPolicy);
  assert.equal(sanitized.allowPackageInstall, true);
});

test('classifyCommandTimeoutCategory assigns appropriate timeout windows by workload', () => {
  const basic = classifyCommandTimeoutCategory('ls -la');
  assert.equal(basic.category, 'basic_linux');
  assert.equal(basic.timeoutMs, 15_000);

  const compile = classifyCommandTimeoutCategory('gcc exploit.c -o exploit');
  assert.equal(compile.category, 'programming_compile');
  assert.equal(compile.timeoutMs, 45_000);

  const scan = classifyCommandTimeoutCategory('nmap -sV 10.10.10.5');
  assert.equal(scan.category, 'authorized_scan');
  assert.equal(scan.timeoutMs, 90_000);

  const longRun = classifyCommandTimeoutCategory('apt-get update');
  assert.equal(longRun.category, 'long_running');
  assert.equal(longRun.timeoutMs, 180_000);
});

test('validateWorkspaceFilePath rejects path traversal, absolute paths, and NUL bytes', () => {
  assert.deepEqual(validateWorkspaceFilePath('scripts/recon.py'), { ok: true, path: 'scripts/recon.py' });
  assert.deepEqual(validateWorkspaceFilePath(''), { ok: true, path: '' });
  assert.equal(validateWorkspaceFilePath('../etc/passwd').ok, false);
  assert.equal(validateWorkspaceFilePath('/etc/shadow').ok, false);
  assert.equal(validateWorkspaceFilePath('~/secret').ok, false);
  assert.equal(validateWorkspaceFilePath('a/../../b').ok, false);
  assert.equal(validateWorkspaceFilePath('bad\0name.txt').ok, false);
});
