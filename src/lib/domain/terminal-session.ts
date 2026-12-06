/**
 * Pure domain policy & validation helpers for the Kali3977 Integrated Terminal.
 *
 * Security Invariants:
 * - Commands MUST NEVER execute on the main Cloud Run application container.
 * - Execution requires an external isolated sandbox runner (`TERMINAL_RUNNER_URL`
 *   or `LAB_RUNNER_URL`) with a bearer token (`TERMINAL_RUNNER_AUTH_TOKEN` or
 *   `LAB_RUNNER_AUTH_TOKEN`).
 * - Every session is bound to an authenticated userId and subject to strict
 *   per-user concurrency (max 2 independent environments; multiple tabs may share 1 session),
 *   idle TTL, max TTL, command size, category execution timeouts, and rate limits.
 */

export const TERMINAL_POLICY_SETTING_KEY = 'terminal_admin_policy';

export const TERMINAL_LIMITS = {
  maxConcurrentSessionsPerUser: 2,
  maxTabsPerSession: 4,
  idleTimeoutMs: 15 * 60 * 1000, // 15 minutes
  maxSessionDurationMs: 60 * 60 * 1000, // 60 minutes
  maxCommandLength: 1024,
  commandTimeoutMs: 15_000, // 15 seconds default for basic Linux commands
  maxOutputBytes: 64 * 1024, // 64 KiB cap per command response
  commandsPerMinutePerUser: 20,
} as const;

export type TerminalCommandCategory =
  | 'basic_linux'
  | 'programming_compile'
  | 'authorized_scan'
  | 'long_running';

export type TerminalNetworkPolicy =
  | 'isolated_lab_targets_only'
  | 'restricted_ctf_and_labs'
  | 'allowlisted_training';

export type TerminalWorkspacePersistence = 'ephemeral' | 'persistent_quota';

export interface TerminalAdminPolicy {
  enabled: boolean;
  maxConcurrentSessionsPerUser: number;
  maxTabsPerSession: number;
  idleTimeoutMinutes: number;
  maxSessionDurationMinutes: number;
  commandsPerMinutePerUser: number;
  timeoutsByCategory: {
    basicLinuxSec: number;
    programmingCompileSec: number;
    authorizedScanSec: number;
    longRunningMaxSec: number;
  };
  resources: {
    cpuCores: number;
    ramMb: number;
    storageMb: number;
    maxProcesses: number;
  };
  allowPackageInstall: boolean;
  workspacePersistence: TerminalWorkspacePersistence;
  networkPolicy: TerminalNetworkPolicy;
  approvedTools: string[];
}

export const DEFAULT_APPROVED_TERMINAL_TOOLS: readonly string[] = [
  'bash',
  'coreutils',
  'python3',
  'pip',
  'gcc',
  'git',
  'curl',
  'wget',
  'iproute2',
  'dnsutils',
  'whois',
  'nmap',
  'tshark',
  'gobuster',
  'nikto',
  'sqlmap',
];

export const DEFAULT_TERMINAL_ADMIN_POLICY: TerminalAdminPolicy = {
  enabled: true,
  maxConcurrentSessionsPerUser: 2,
  maxTabsPerSession: 4,
  idleTimeoutMinutes: 15,
  maxSessionDurationMinutes: 60,
  commandsPerMinutePerUser: 20,
  timeoutsByCategory: {
    basicLinuxSec: 15,
    programmingCompileSec: 45,
    authorizedScanSec: 90,
    longRunningMaxSec: 180,
  },
  resources: {
    cpuCores: 1,
    ramMb: 512,
    storageMb: 512,
    maxProcesses: 64,
  },
  allowPackageInstall: false,
  workspacePersistence: 'ephemeral',
  networkPolicy: 'restricted_ctf_and_labs',
  approvedTools: [...DEFAULT_APPROVED_TERMINAL_TOOLS],
};

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  return Math.round(clampNumber(val, fallback, min, max));
}

/**
 * Clamp and validate Super Admin terminal policy values strictly within safe platform boundaries.
 */
export function sanitizeTerminalAdminPolicy(raw: unknown): TerminalAdminPolicy {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const tRaw =
    input.timeoutsByCategory && typeof input.timeoutsByCategory === 'object'
      ? (input.timeoutsByCategory as Record<string, unknown>)
      : {};
  const rRaw =
    input.resources && typeof input.resources === 'object'
      ? (input.resources as Record<string, unknown>)
      : {};

  const basicLinuxSec = clampInt(tRaw.basicLinuxSec, DEFAULT_TERMINAL_ADMIN_POLICY.timeoutsByCategory.basicLinuxSec, 5, 30);
  const programmingCompileSec = clampInt(
    tRaw.programmingCompileSec,
    DEFAULT_TERMINAL_ADMIN_POLICY.timeoutsByCategory.programmingCompileSec,
    Math.max(15, basicLinuxSec),
    120,
  );
  const authorizedScanSec = clampInt(
    tRaw.authorizedScanSec,
    DEFAULT_TERMINAL_ADMIN_POLICY.timeoutsByCategory.authorizedScanSec,
    Math.max(30, programmingCompileSec),
    180,
  );
  const longRunningMaxSec = clampInt(
    tRaw.longRunningMaxSec,
    DEFAULT_TERMINAL_ADMIN_POLICY.timeoutsByCategory.longRunningMaxSec,
    Math.max(60, authorizedScanSec),
    300,
  );

  const validNetworkPolicies: TerminalNetworkPolicy[] = [
    'isolated_lab_targets_only',
    'restricted_ctf_and_labs',
    'allowlisted_training',
  ];
  const networkPolicy = validNetworkPolicies.includes(input.networkPolicy as TerminalNetworkPolicy)
    ? (input.networkPolicy as TerminalNetworkPolicy)
    : DEFAULT_TERMINAL_ADMIN_POLICY.networkPolicy;

  const workspacePersistence: TerminalWorkspacePersistence =
    input.workspacePersistence === 'persistent_quota' ? 'persistent_quota' : 'ephemeral';

  const rawTools = Array.isArray(input.approvedTools) ? input.approvedTools : null;
  const approvedTools = rawTools
    ? Array.from(
        new Set(
          rawTools
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9._+-]/g, ''))
            .filter((t) => t.length >= 2 && t.length <= 32),
        ),
      ).slice(0, 40)
    : [...DEFAULT_APPROVED_TERMINAL_TOOLS];

  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_TERMINAL_ADMIN_POLICY.enabled,
    maxConcurrentSessionsPerUser: clampInt(
      input.maxConcurrentSessionsPerUser,
      DEFAULT_TERMINAL_ADMIN_POLICY.maxConcurrentSessionsPerUser,
      1,
      4,
    ),
    maxTabsPerSession: clampInt(
      input.maxTabsPerSession,
      DEFAULT_TERMINAL_ADMIN_POLICY.maxTabsPerSession,
      1,
      8,
    ),
    idleTimeoutMinutes: clampInt(
      input.idleTimeoutMinutes,
      DEFAULT_TERMINAL_ADMIN_POLICY.idleTimeoutMinutes,
      5,
      60,
    ),
    maxSessionDurationMinutes: clampInt(
      input.maxSessionDurationMinutes,
      DEFAULT_TERMINAL_ADMIN_POLICY.maxSessionDurationMinutes,
      15,
      180,
    ),
    commandsPerMinutePerUser: clampInt(
      input.commandsPerMinutePerUser,
      DEFAULT_TERMINAL_ADMIN_POLICY.commandsPerMinutePerUser,
      5,
      60,
    ),
    timeoutsByCategory: {
      basicLinuxSec,
      programmingCompileSec,
      authorizedScanSec,
      longRunningMaxSec,
    },
    resources: {
      cpuCores: Number(clampNumber(rRaw.cpuCores, DEFAULT_TERMINAL_ADMIN_POLICY.resources.cpuCores, 0.5, 4).toFixed(1)),
      ramMb: clampInt(rRaw.ramMb, DEFAULT_TERMINAL_ADMIN_POLICY.resources.ramMb, 256, 2048),
      storageMb: clampInt(rRaw.storageMb, DEFAULT_TERMINAL_ADMIN_POLICY.resources.storageMb, 128, 2048),
      maxProcesses: clampInt(rRaw.maxProcesses, DEFAULT_TERMINAL_ADMIN_POLICY.resources.maxProcesses, 16, 256),
    },
    allowPackageInstall:
      typeof input.allowPackageInstall === 'boolean'
        ? input.allowPackageInstall
        : DEFAULT_TERMINAL_ADMIN_POLICY.allowPackageInstall,
    workspacePersistence,
    networkPolicy,
    approvedTools: approvedTools.length > 0 ? approvedTools : [...DEFAULT_APPROVED_TERMINAL_TOOLS],
  };
}

const SCAN_EXECUTABLES = new Set([
  'nmap',
  'gobuster',
  'nikto',
  'sqlmap',
  'tshark',
  'tcpdump',
  'ffuf',
  'feroxbuster',
  'hydra',
  'wfuzz',
  'masscan',
  'msfconsole',
]);

const COMPILE_EXECUTABLES = new Set([
  'gcc',
  'g++',
  'clang',
  'make',
  'cmake',
  'python',
  'python3',
  'pip',
  'pip3',
  'cargo',
  'go',
  'rustc',
  'git',
  'pytest',
  'npm',
  'node',
]);

/**
 * Classifies a command into a workload timeout category so basic commands remain tightly
 * bounded (default 15s) while compilation and authorized lab scans receive configurable
 * extended execution windows up to the Super Admin ceiling.
 */
export function classifyCommandTimeoutCategory(
  command: string,
  policy: TerminalAdminPolicy = DEFAULT_TERMINAL_ADMIN_POLICY,
): { category: TerminalCommandCategory; timeoutMs: number } {
  const cleaned = command.trim();
  // Strip leading env assignments like FOO=bar cmd ...
  const tokens = cleaned.split(/\s+/);
  let lead = '';
  for (const tok of tokens) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tok)) continue;
    lead = tok.replace(/^.*\//, '').toLowerCase();
    break;
  }

  if (SCAN_EXECUTABLES.has(lead)) {
    return {
      category: 'authorized_scan',
      timeoutMs: policy.timeoutsByCategory.authorizedScanSec * 1000,
    };
  }
  if (COMPILE_EXECUTABLES.has(lead) || /^(\.\/|bash\s|sh\s)/.test(cleaned)) {
    return {
      category: 'programming_compile',
      timeoutMs: policy.timeoutsByCategory.programmingCompileSec * 1000,
    };
  }
  if (lead === 'apt' || lead === 'apt-get' || lead === 'watch' || lead === 'tail') {
    return {
      category: 'long_running',
      timeoutMs: policy.timeoutsByCategory.longRunningMaxSec * 1000,
    };
  }
  return {
    category: 'basic_linux',
    timeoutMs: policy.timeoutsByCategory.basicLinuxSec * 1000,
  };
}

/**
 * Validates a relative personal workspace path to prevent directory traversal or escaping
 * the player's isolated `/home/kali/workspace` directory.
 */
export function validateWorkspaceFilePath(raw: unknown): { ok: boolean; path?: string; error?: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'File path must be a string.' };
  }
  const normalized = raw.trim().replace(/\\/g, '/');
  if (!normalized || normalized === '.') {
    return { ok: true, path: '' };
  }
  if (normalized.length > 240) {
    return { ok: false, error: 'File path exceeds maximum length of 240 characters.' };
  }
  if (normalized.includes('\0')) {
    return { ok: false, error: 'File path contains invalid NUL byte.' };
  }
  if (normalized.startsWith('/') || normalized.startsWith('~')) {
    return { ok: false, error: 'Workspace paths must be relative to your personal workspace.' };
  }
  const segments = normalized.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      return { ok: false, error: 'Directory traversal ("..") is not permitted.' };
    }
    if (!/^[A-Za-z0-9._+-]+$/.test(seg)) {
      return { ok: false, error: `Invalid filename segment "${seg}".` };
    }
  }
  return { ok: true, path: segments.join('/') };
}

export type TerminalRunnerHealthReason =
  | 'ok'
  | 'missing_config'
  | 'invalid_url'
  | 'auth_failed'
  | 'unreachable'
  | 'timeout'
  | 'unhealthy';

export interface TerminalRunnerHealthStatus {
  ok: boolean;
  reachable: boolean;
  authenticated: boolean;
  reason: TerminalRunnerHealthReason;
  message: string;
  latencyMs: number | null;
  statusCode: number | null;
  checkedAt: string;
  service?: string | null;
  osName?: string | null;
  kaliCompatible?: boolean | null;
}

export interface TerminalRunnerResolution {
  configured: boolean;
  runnerUrl: string | null;
  runnerSource: 'TERMINAL_RUNNER_URL' | 'LAB_RUNNER_URL' | null;
  hasAuthToken: boolean;
  executionMode: 'isolated_remote_runner' | 'runner_not_connected';
  missingEnvVars: string[];
  requiredEnvVars: string[];
}

export interface CommandValidationResult {
  ok: boolean;
  command?: string;
  error?: string;
}

/**
 * Inspect environment configuration to determine if an isolated external
 * execution runner is configured for the integrated terminal.
 */
export function resolveTerminalRunnerConfig(
  env: Record<string, string | undefined> = {},
): TerminalRunnerResolution {
  const terminalUrl = (env.TERMINAL_RUNNER_URL || '').trim();
  const labUrl = (env.LAB_RUNNER_URL || '').trim();
  const runnerUrl = terminalUrl || labUrl || null;
  const runnerSource = terminalUrl
    ? 'TERMINAL_RUNNER_URL'
    : labUrl
      ? 'LAB_RUNNER_URL'
      : null;

  const authToken = (env.TERMINAL_RUNNER_AUTH_TOKEN || env.LAB_RUNNER_AUTH_TOKEN || '').trim();
  const hasAuthToken = authToken.length >= 8;

  const missingEnvVars: string[] = [];
  if (!runnerUrl) missingEnvVars.push('TERMINAL_RUNNER_URL');
  if (!hasAuthToken) missingEnvVars.push('TERMINAL_RUNNER_AUTH_TOKEN');

  const configured = Boolean(runnerUrl && hasAuthToken);

  return {
    configured,
    runnerUrl,
    runnerSource,
    hasAuthToken,
    executionMode: configured ? 'isolated_remote_runner' : 'runner_not_connected',
    missingEnvVars,
    requiredEnvVars: ['TERMINAL_RUNNER_URL', 'TERMINAL_RUNNER_AUTH_TOKEN'],
  };
}

/**
 * Produces a clear, secret-free diagnostic message describing why the execution runner
 * is connected or unavailable.
 */
export function formatRunnerDiagnosticMessage(params: {
  reason: TerminalRunnerHealthReason;
  missingEnvVars?: string[];
  statusCode?: number | null;
  latencyMs?: number | null;
}): string {
  switch (params.reason) {
    case 'ok':
      return params.latencyMs !== null && params.latencyMs !== undefined
        ? `Isolated Kali Linux execution runner connected (${params.latencyMs}ms health check).`
        : 'Isolated Kali Linux execution runner connected.';
    case 'missing_config': {
      const missing = params.missingEnvVars?.length
        ? params.missingEnvVars.join(', ')
        : 'TERMINAL_RUNNER_URL, TERMINAL_RUNNER_AUTH_TOKEN';
      return `Missing backend runner configuration: ${missing}. Configure an external isolated Kali Linux runner service to enable live command execution.`;
    }
    case 'invalid_url':
      return 'Configured TERMINAL_RUNNER_URL failed outbound security validation (must be an external HTTPS endpoint, not loopback, private RFC1918, or metadata IP).';
    case 'auth_failed':
      return `Isolated execution runner rejected backend authentication (HTTP ${params.statusCode ?? 401}). Verify TERMINAL_RUNNER_AUTH_TOKEN matches the runner service.`;
    case 'timeout':
      return 'Health check to the isolated execution runner timed out. Verify runner service availability and network connectivity.';
    case 'unhealthy':
      return `Isolated execution runner health check failed with HTTP ${params.statusCode ?? 503}.`;
    case 'unreachable':
    default:
      return 'Unable to reach the configured isolated execution runner service. Verify the runner is deployed and accepting HTTPS connections.';
  }
}

/**
 * Validate raw command input before forwarding to an isolated sandbox runner.
 * Rejects empty input, NUL/control characters (except tab), and oversized commands.
 */
export function validateTerminalCommandInput(raw: unknown): CommandValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Command must be a string.' };
  }
  const normalized = raw.replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return { ok: false, error: 'Command cannot be empty.' };
  }
  if (normalized.length > TERMINAL_LIMITS.maxCommandLength) {
    return {
      ok: false,
      error: `Command exceeds maximum length of ${TERMINAL_LIMITS.maxCommandLength} characters.`,
    };
  }
  // Reject NUL bytes and non-printable ASCII control chars except \t (0x09) and \n (0x0A)
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code === 0 || (code < 0x20 && code !== 0x09 && code !== 0x0a) || code === 0x7f) {
      return { ok: false, error: 'Command contains disallowed control characters.' };
    }
  }
  return { ok: true, command: normalized };
}

/**
 * Enforce strict session ownership: only the session owner (or verified owner/admin for
 * emergency termination) can interact with a session. Regular players can NEVER access
 * another user's session.
 */
export function canAccessTerminalSession(params: {
  sessionOwnerId: number;
  requesterId: number;
  requesterRole?: string | null;
  action: 'read' | 'exec' | 'terminate';
}): boolean {
  if (!Number.isInteger(params.sessionOwnerId) || !Number.isInteger(params.requesterId)) {
    return false;
  }
  if (params.sessionOwnerId === params.requesterId) {
    return true;
  }
  // Even owners/admins cannot execute inside another player's session; only emergency terminate is allowed.
  if (params.action === 'terminate' && params.requesterRole === 'owner') {
    return true;
  }
  return false;
}

/** Check whether a session has exceeded either its idle TTL or maximum lifetime TTL. */
export function isTerminalSessionExpired(params: {
  createdAtMs: number;
  lastActivityAtMs: number;
  nowMs?: number;
  idleTimeoutMs?: number;
  maxSessionDurationMs?: number;
}): boolean {
  const now = params.nowMs ?? Date.now();
  const idleLimit = params.idleTimeoutMs ?? TERMINAL_LIMITS.idleTimeoutMs;
  const maxLimit = params.maxSessionDurationMs ?? TERMINAL_LIMITS.maxSessionDurationMs;
  if (now - params.createdAtMs >= maxLimit) return true;
  if (now - params.lastActivityAtMs >= idleLimit) return true;
  return false;
}
