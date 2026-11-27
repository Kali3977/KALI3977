export type MaintenanceBypassRole = 'event_admin' | 'moderator';

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  estimatedEndTime: string | null;
  scheduledStartTime: string | null;
  scheduledEndTime: string | null;
  allowStaffRoles: MaintenanceBypassRole[];
  updatedByEmail: string | null;
  updatedAt: string | null;
}

export interface PublicMaintenanceStatus {
  active: boolean;
  reason: 'manual' | 'scheduled' | 'inactive';
  scheduledWindowActive: boolean;
  upcomingSchedule: {
    startTime: string;
    endTime: string | null;
  } | null;
  title: string;
  message: string;
  estimatedEndTime: string | null;
  scheduledStartTime: string | null;
  scheduledEndTime: string | null;
  updatedAt: string | null;
}

export const MAINTENANCE_SETTINGS_KEY = 'platform_maintenance';

const VALID_BYPASS_ROLES: ReadonlySet<string> = new Set<MaintenanceBypassRole>([
  'event_admin',
  'moderator',
]);

export function getDefaultMaintenanceConfig(): MaintenanceConfig {
  return {
    enabled: false,
    title: 'Kali3977 Scheduled Maintenance',
    message:
      'We are performing platform upgrades and infrastructure hardening on Kali3977. Player access will resume automatically once maintenance is complete.',
    estimatedEndTime: null,
    scheduledStartTime: null,
    scheduledEndTime: null,
    allowStaffRoles: [],
    updatedByEmail: null,
    updatedAt: null,
  };
}

function normalizeIsoTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function normalizeSafeText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

export function sanitizeMaintenanceConfig(raw: unknown, prev?: MaintenanceConfig): MaintenanceConfig {
  const base = prev ?? getDefaultMaintenanceConfig();
  if (!raw || typeof raw !== 'object') {
    return { ...base, allowStaffRoles: [...base.allowStaffRoles] };
  }
  const obj = raw as Record<string, unknown>;

  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : base.enabled;
  const title =
    obj.title !== undefined
      ? normalizeSafeText(obj.title, getDefaultMaintenanceConfig().title, 120)
      : base.title;
  const message =
    obj.message !== undefined
      ? normalizeSafeText(obj.message, getDefaultMaintenanceConfig().message, 1000)
      : base.message;

  const estimatedEndTime =
    obj.estimatedEndTime !== undefined
      ? normalizeIsoTimestamp(obj.estimatedEndTime)
      : base.estimatedEndTime;

  let scheduledStartTime =
    obj.scheduledStartTime !== undefined
      ? normalizeIsoTimestamp(obj.scheduledStartTime)
      : base.scheduledStartTime;
  let scheduledEndTime =
    obj.scheduledEndTime !== undefined
      ? normalizeIsoTimestamp(obj.scheduledEndTime)
      : base.scheduledEndTime;

  if (scheduledStartTime && scheduledEndTime) {
    if (Date.parse(scheduledEndTime) <= Date.parse(scheduledStartTime)) {
      scheduledEndTime = null;
    }
  }
  if (!scheduledStartTime) {
    scheduledEndTime = null;
  }

  let allowStaffRoles: MaintenanceBypassRole[] = [...base.allowStaffRoles];
  if (Array.isArray(obj.allowStaffRoles)) {
    const dedup = new Set<MaintenanceBypassRole>();
    for (const r of obj.allowStaffRoles) {
      if (typeof r === 'string' && VALID_BYPASS_ROLES.has(r)) {
        dedup.add(r as MaintenanceBypassRole);
      }
    }
    allowStaffRoles = Array.from(dedup);
  }

  const updatedByEmail =
    typeof obj.updatedByEmail === 'string' && obj.updatedByEmail.trim()
      ? obj.updatedByEmail.trim().slice(0, 160)
      : base.updatedByEmail;

  const updatedAt =
    obj.updatedAt !== undefined ? normalizeIsoTimestamp(obj.updatedAt) : base.updatedAt;

  return {
    enabled,
    title,
    message,
    estimatedEndTime,
    scheduledStartTime,
    scheduledEndTime,
    allowStaffRoles,
    updatedByEmail,
    updatedAt,
  };
}

export function isScheduledMaintenanceActive(
  cfg: MaintenanceConfig,
  nowMs: number = Date.now(),
): boolean {
  if (!cfg.scheduledStartTime) return false;
  const startMs = Date.parse(cfg.scheduledStartTime);
  if (!Number.isFinite(startMs) || nowMs < startMs) return false;
  if (cfg.scheduledEndTime) {
    const endMs = Date.parse(cfg.scheduledEndTime);
    if (Number.isFinite(endMs) && nowMs >= endMs) {
      return false;
    }
  }
  return true;
}

export function isMaintenanceActiveNow(
  cfg: MaintenanceConfig,
  nowMs: number = Date.now(),
): boolean {
  if (cfg.enabled) return true;
  return isScheduledMaintenanceActive(cfg, nowMs);
}

export function canBypassMaintenance(
  role: string | null | undefined,
  cfg: MaintenanceConfig,
): boolean {
  if (!role) return false;
  if (role === 'owner') return true;
  if (role === 'event_admin' || role === 'moderator') {
    return cfg.allowStaffRoles.includes(role);
  }
  return false;
}

export function toPublicMaintenanceStatus(
  cfg: MaintenanceConfig,
  nowMs: number = Date.now(),
): PublicMaintenanceStatus {
  const scheduledWindowActive = isScheduledMaintenanceActive(cfg, nowMs);
  const active = cfg.enabled || scheduledWindowActive;
  const reason: PublicMaintenanceStatus['reason'] = cfg.enabled
    ? 'manual'
    : scheduledWindowActive
      ? 'scheduled'
      : 'inactive';

  let upcomingSchedule: PublicMaintenanceStatus['upcomingSchedule'] = null;
  if (cfg.scheduledStartTime) {
    const startMs = Date.parse(cfg.scheduledStartTime);
    if (Number.isFinite(startMs) && startMs > nowMs) {
      upcomingSchedule = {
        startTime: cfg.scheduledStartTime,
        endTime: cfg.scheduledEndTime,
      };
    }
  }

  return {
    active,
    reason,
    scheduledWindowActive,
    upcomingSchedule,
    title: cfg.title,
    message: cfg.message,
    estimatedEndTime: cfg.estimatedEndTime ?? cfg.scheduledEndTime ?? null,
    scheduledStartTime: cfg.scheduledStartTime,
    scheduledEndTime: cfg.scheduledEndTime,
    updatedAt: cfg.updatedAt,
  };
}

const EXEMPT_EXACT_PATHS = new Set<string>([
  '/health',
  '/maintenance/status',
  '/me',
  '/sections',
  '/platform-defaults',
]);

const EXEMPT_PREFIXES = ['/auth/', '/admin/', '/owner/'];

/**
 * Checks whether an Express sub-router path under `/api` (e.g. `/auth/login`, `/dashboard/hud-feed`)
 * must stay accessible during maintenance so Super Admins can sign in, check status, and manage maintenance.
 */
export function isMaintenanceExemptApiPath(apiRelativePath: string): boolean {
  const normalized = apiRelativePath.startsWith('/') ? apiRelativePath : `/${apiRelativePath}`;
  if (EXEMPT_EXACT_PATHS.has(normalized)) return true;
  if (normalized === '/auth' || normalized === '/admin' || normalized === '/owner') return true;
  for (const prefix of EXEMPT_PREFIXES) {
    if (normalized.startsWith(prefix)) return true;
  }
  return false;
}
