import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { rateLimitBuckets } from '../db/schema.ts';
import { logStructuredError } from '../lib/domain/security-hardening.ts';

export interface SharedRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  locked: boolean;
}

const fallbackBuckets = new Map<string, { windowStartMs: number; count: number; lockedUntilMs: number }>();

function checkFallbackMemoryLimit(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number,
  lockoutMs: number,
  nowMs: number,
): SharedRateLimitResult {
  if (fallbackBuckets.size > 5_000) {
    const oldest = fallbackBuckets.keys().next().value;
    if (oldest) fallbackBuckets.delete(oldest);
  }
  const existing = fallbackBuckets.get(bucketKey);
  if (existing && existing.lockedUntilMs > nowMs) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.lockedUntilMs - nowMs) / 1000)),
      locked: true,
    };
  }
  if (!existing || nowMs - existing.windowStartMs >= windowMs) {
    fallbackBuckets.set(bucketKey, { windowStartMs: nowMs, count: 1, lockedUntilMs: 0 });
    return { allowed: true, remaining: Math.max(0, maxAttempts - 1), retryAfterSeconds: 0, locked: false };
  }
  if (existing.count >= maxAttempts) {
    const nextLock = lockoutMs > 0 ? nowMs + lockoutMs : existing.windowStartMs + windowMs;
    existing.lockedUntilMs = nextLock;
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((nextLock - nowMs) / 1000)),
      locked: lockoutMs > 0,
    };
  }
  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - existing.count),
    retryAfterSeconds: 0,
    locked: false,
  };
}

/**
 * Cross-instance PostgreSQL-backed sliding-window rate limiter with optional lockout.
 * Safe for multi-replica Cloud Run deployments; falls back gracefully to bounded memory if DB errors occur.
 */
export async function checkSharedRateLimit(params: {
  bucketKey: string;
  maxAttempts: number;
  windowMs: number;
  lockoutMs?: number;
  consume?: boolean;
}): Promise<SharedRateLimitResult> {
  const { bucketKey, maxAttempts, windowMs } = params;
  const lockoutMs = params.lockoutMs ?? 0;
  const consume = params.consume !== false;
  const now = new Date();
  const nowMs = now.getTime();
  const cleanKey = bucketKey.slice(0, 160);

  try {
    return await db.transaction(async (tx) => {
      await tx
        .insert(rateLimitBuckets)
        .values({
          bucketKey: cleanKey,
          windowStart: now,
          count: 0,
          lockedUntil: null,
          updatedAt: now,
        })
        .onConflictDoNothing();

      await tx.execute(sql`SELECT bucket_key FROM rate_limit_buckets WHERE bucket_key = ${cleanKey} FOR UPDATE`);
      const [row] = await tx
        .select()
        .from(rateLimitBuckets)
        .where(eq(rateLimitBuckets.bucketKey, cleanKey))
        .limit(1);

      if (!row) {
        return { allowed: true, remaining: Math.max(0, maxAttempts - 1), retryAfterSeconds: 0, locked: false };
      }

      if (row.lockedUntil && row.lockedUntil.getTime() > nowMs) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((row.lockedUntil.getTime() - nowMs) / 1000)),
          locked: true,
        };
      }

      const windowExpired = nowMs - row.windowStart.getTime() >= windowMs;
      const currentCount = windowExpired ? 0 : row.count;
      const nextWindowStart = windowExpired ? now : row.windowStart;

      if (currentCount >= maxAttempts) {
        const lockUntil = lockoutMs > 0 ? new Date(nowMs + lockoutMs) : new Date(nextWindowStart.getTime() + windowMs);
        await tx
          .update(rateLimitBuckets)
          .set({
            lockedUntil: lockoutMs > 0 ? lockUntil : null,
            updatedAt: now,
          })
          .where(eq(rateLimitBuckets.bucketKey, cleanKey));
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((lockUntil.getTime() - nowMs) / 1000)),
          locked: lockoutMs > 0,
        };
      }

      const nextCount = consume ? currentCount + 1 : currentCount;
      await tx
        .update(rateLimitBuckets)
        .set({
          windowStart: nextWindowStart,
          count: nextCount,
          lockedUntil: null,
          updatedAt: now,
        })
        .where(eq(rateLimitBuckets.bucketKey, cleanKey));

      return {
        allowed: true,
        remaining: Math.max(0, maxAttempts - nextCount),
        retryAfterSeconds: 0,
        locked: false,
      };
    });
  } catch (err) {
    logStructuredError('shared_rate_limit_db_fallback', err, { bucketKey: cleanKey });
    return checkFallbackMemoryLimit(cleanKey, maxAttempts, windowMs, lockoutMs, nowMs);
  }
}

export async function resetSharedRateLimit(bucketKey: string): Promise<void> {
  const cleanKey = bucketKey.slice(0, 160);
  fallbackBuckets.delete(cleanKey);
  try {
    await db.delete(rateLimitBuckets).where(eq(rateLimitBuckets.bucketKey, cleanKey));
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Resolves the real client IP via Express `req.ip` (which respects `app.set('trust proxy', 1)`
 * behind Cloud Run's Google Front End load balancer and ignores client-spoofed left-most
 * X-Forwarded-For entries). Never reads raw X-Forwarded-For directly.
 */
export function getTrustedClientIp(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  const raw = (req.ip || req.socket?.remoteAddress || 'unknown').trim();
  const normalized = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  return normalized.replace(/[^a-zA-Z0-9.:_-]/g, '').slice(0, 64) || 'unknown';
}

/**
 * Enforces rate limiting on BOTH per-user (or per-user+resource) AND per-real-client-IP
 * buckets so attackers cannot bypass lockouts by rotating accounts or spoofing headers.
 */
export async function checkUserAndIpRateLimit(params: {
  namespace: string;
  userId?: number | null;
  ip: string;
  resourceKey?: string | number;
  userMaxAttempts: number;
  ipMaxAttempts: number;
  windowMs: number;
  lockoutMs?: number;
}): Promise<SharedRateLimitResult & { limitedBy?: 'user' | 'ip' }> {
  const suffix = params.resourceKey !== undefined ? `:${params.resourceKey}` : '';
  const ipBucket = `${params.namespace}:ip:${params.ip}${suffix}`;
  const ipCheck = await checkSharedRateLimit({
    bucketKey: ipBucket,
    maxAttempts: params.ipMaxAttempts,
    windowMs: params.windowMs,
    lockoutMs: params.lockoutMs,
  });
  if (!ipCheck.allowed) {
    return { ...ipCheck, limitedBy: 'ip' };
  }

  if (params.userId !== undefined && params.userId !== null) {
    const userBucket = `${params.namespace}:u:${params.userId}${suffix}`;
    const userCheck = await checkSharedRateLimit({
      bucketKey: userBucket,
      maxAttempts: params.userMaxAttempts,
      windowMs: params.windowMs,
      lockoutMs: params.lockoutMs,
    });
    if (!userCheck.allowed) {
      return { ...userCheck, limitedBy: 'user' };
    }
    return {
      allowed: true,
      remaining: Math.min(ipCheck.remaining, userCheck.remaining),
      retryAfterSeconds: 0,
      locked: false,
    };
  }

  return ipCheck;
}
