import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { loginHistory, userSessions, users } from '../db/schema.ts';
import { hasPermission, isPrivilegedRole, type Permission, type UserRole } from '../lib/domain/rbac.ts';
import { getPlatformDefaults, upsertUserPrefMeta } from '../server/platform-defaults-store.ts';
import { logStructuredError } from '../lib/domain/security-hardening.ts';

export type DbUser = typeof users.$inferSelect;

export interface AuthErrorDetails {
  status: number;
  code: string;
  message: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
  sessionId?: string;
  sessionMfaVerified?: boolean;
  authError?: AuthErrorDetails;
}

const VALID_SESSION_ID_RE = /^[a-zA-Z0-9_-]{12,128}$/;

function resolveClientIp(req: Request): string {
  // Rely on Express req.ip (respecting `trust proxy: 1`), never trusting spoofable raw X-Forwarded-For chains
  return (req.ip || req.socket.remoteAddress || '0.0.0.0').slice(0, 64);
}

function isDatabaseConnectivityError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown; name?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  if (
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'ENOTFOUND' ||
    code === '57P01' ||
    code === '57P03' ||
    code === '08001' ||
    code === '08006' ||
    code === '53300'
  ) {
    return true;
  }
  return /timeout exceeded when trying to connect|connection terminated|connect ECONNREFUSED|remaining connection slots|database .* does not exist/i.test(
    msg,
  );
}

function classifyAuthFailure(error: unknown): AuthErrorDetails {
  if (isDatabaseConnectivityError(error)) {
    return {
      status: 503,
      code: 'auth/database-unavailable',
      message: 'Authentication service cannot reach the database right now. Please retry in a moment.',
    };
  }
  const code =
    error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';
  if (code === 'auth/id-token-expired') {
    return {
      status: 401,
      code: 'auth/session-expired',
      message: 'Your sign-in session has expired. Please sign in again.',
    };
  }
  if (code === 'auth/id-token-revoked' || code === 'auth/user-disabled') {
    return {
      status: 401,
      code,
      message: 'Your session was revoked or this account has been disabled.',
    };
  }
  return {
    status: 401,
    code: code || 'auth/invalid-token',
    message: 'Invalid or expired authentication token. Please sign in again.',
  };
}

type DbUserSession = typeof userSessions.$inferSelect;

function extractRawSessionHeader(req: Request): string {
  const sessionHeader = req.headers['x-kali-session-id'];
  return typeof sessionHeader === 'string' ? sessionHeader.trim() : '';
}

async function verifyAndTrackDeviceSession(
  userId: number,
  req: Request,
  requireSessionHeader: boolean,
  prefetchedSession?: DbUserSession[] | null,
): Promise<
  | { ok: true; sessionId?: string; mfaVerified: boolean }
  | { ok: false; error: AuthErrorDetails }
> {
  const rawSession = extractRawSessionHeader(req);

  if (!rawSession) {
    if (requireSessionHeader) {
      return {
        ok: false,
        error: {
          status: 401,
          code: 'auth/session-required',
          message: 'Active device session identifier is required. Please refresh or sign in again.',
        },
      };
    }
    return { ok: true, mfaVerified: false };
  }

  if (!VALID_SESSION_ID_RE.test(rawSession)) {
    return {
      ok: false,
      error: {
        status: 401,
        code: 'auth/invalid-session-id',
        message: 'Malformed session identifier. Please sign in again.',
      },
    };
  }

  const existing =
    prefetchedSession !== undefined && prefetchedSession !== null
      ? prefetchedSession
      : await db
          .select()
          .from(userSessions)
          .where(eq(userSessions.sessionId, rawSession))
          .limit(1);

  if (existing.length > 0) {
    const sess = existing[0];
    // Prevent session fixation / cross-user session hijack
    if (sess.userId !== userId) {
      return {
        ok: false,
        error: {
          status: 401,
          code: 'auth/session-mismatch',
          message: 'Session identifier does not belong to the authenticated account.',
        },
      };
    }
    if (sess.revoked || sess.expiresAt.getTime() < Date.now()) {
      return {
        ok: false,
        error: {
          status: 401,
          code: 'auth/session-revoked',
          message: 'Your session has been revoked or expired. Please sign in again.',
        },
      };
    }
    return { ok: true, sessionId: rawSession, mfaVerified: Boolean(sess.mfaVerified) };
  }

  // Register valid device session on first authenticated request so logout/revocation always tracks it
  const ipAddress = resolveClientIp(req);
  const userAgent = (req.headers['user-agent'] || 'Unknown').slice(0, 200);
  await db
    .insert(userSessions)
    .values({
      userId,
      sessionId: rawSession,
      userAgent,
      ipAddress,
      mfaVerified: false,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })
    .onConflictDoNothing();

  // Re-verify row ownership in case of concurrent insert collision
  const [created] = await db
    .select()
    .from(userSessions)
    .where(eq(userSessions.sessionId, rawSession))
    .limit(1);
  if (!created || created.userId !== userId || created.revoked) {
    return {
      ok: false,
      error: {
        status: 401,
        code: 'auth/session-revoked',
        message: 'Unable to establish authenticated device session. Please sign in again.',
      },
    };
  }

  return { ok: true, sessionId: rawSession, mfaVerified: Boolean(created.mfaVerified) };
}

const DEFAULT_OWNER_EMAIL = 'r.7777rb@gmail.com';

export function getServerOwnerEmail(): string {
  return (process.env.OWNER_EMAIL?.trim() || DEFAULT_OWNER_EMAIL).toLowerCase();
}

export function shouldAssignInitialOwnerRole(params: {
  email: string;
  emailVerified: boolean;
  existingOwnerCount: number;
  ownerEmail?: string;
}): boolean {
  if (!params.emailVerified) return false;
  const targetOwner = (params.ownerEmail?.trim() || getServerOwnerEmail()).toLowerCase();
  return params.email.trim().toLowerCase() === targetOwner && params.existingOwnerCount === 0;
}

function buildSafeUsername(email: string, uid: string): string {
  const base = email
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .slice(0, 18);
  const suffix = uid.slice(0, 5).toLowerCase();
  return `${base || 'operator'}_${suffix}`;
}

const pendingUserSyncs = new Map<string, Promise<DbUser>>();

async function syncFirebaseUserToDb(decoded: DecodedIdToken, req: Request): Promise<DbUser> {
  const inflight = pendingUserSyncs.get(decoded.uid);
  if (inflight) {
    return inflight;
  }

  const syncPromise = (async (): Promise<DbUser> => {
    const email = decoded.email || `${decoded.uid}@users.kali3977.local`;
    const emailVerified = Boolean(decoded.email_verified);
    const displayName =
      (typeof decoded.name === 'string' && decoded.name.trim()) ||
      email.split('@')[0] ||
      'Cyber Learner';
    const avatarUrl = typeof decoded.picture === 'string' ? decoded.picture : null;
    const today = new Date().toISOString().slice(0, 10);

    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (existing.length > 0) {
      const u = existing[0];
      let nextRole = u.role;

      if (emailVerified && email.toLowerCase() === getServerOwnerEmail() && u.role !== 'owner') {
        const existingOwners = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.role, 'owner'));
        if ((existingOwners[0]?.count ?? 0) === 0) {
          nextRole = 'owner';
        }
      }

      if (
        u.email !== email ||
        u.emailVerified !== emailVerified ||
        u.role !== nextRole ||
        u.lastActiveDate !== today ||
        (!u.avatarUrl && avatarUrl)
      ) {
        const updated = await db
          .update(users)
          .set({
            email,
            emailVerified,
            role: nextRole,
            avatarUrl: u.avatarUrl || avatarUrl,
            lastActiveDate: today,
            updatedAt: new Date(),
          })
          .where(eq(users.id, u.id))
          .returning();
        return updated[0];
      }
      return u;
    }

    // Server-side owner bootstrap from deployment configuration (never hardcoded passwords or client flags)
    let initialRole: UserRole = 'player';
    const existingOwners = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'owner'));
    if (
      shouldAssignInitialOwnerRole({
        email,
        emailVerified,
        existingOwnerCount: existingOwners[0]?.count ?? 0,
      })
    ) {
      initialRole = 'owner';
    }

    const username = buildSafeUsername(email, decoded.uid);
    const { defaults: platformDefaults } = await getPlatformDefaults();
    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        emailVerified,
        username,
        displayName,
        avatarUrl,
        role: initialRole,
        lastActiveDate: today,
        appearanceTheme: platformDefaults.defaultTheme,
        learningExperience: platformDefaults.defaultLearningLevel,
        preferredLang: platformDefaults.defaultLanguage,
        layoutPreference: platformDefaults.defaultLayoutPreference,
        progressionMode: platformDefaults.defaultProgressionMode,
        profileVisibility: platformDefaults.defaultProfileVisibility,
        notificationPrefsJson: platformDefaults.defaultNotificationPrefs,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          emailVerified,
          lastActiveDate: today,
          updatedAt: new Date(),
        },
      })
      .returning();

    const createdUser = inserted[0];
    await upsertUserPrefMeta(createdUser.id, {
      landingPage: platformDefaults.defaultLandingPage,
      customized: {},
    }).catch(() => {});

    const ipAddress = resolveClientIp(req);
    const userAgent = (req.headers['user-agent'] || 'Unknown').slice(0, 200);

    await db.insert(loginHistory).values({
      userId: createdUser.id,
      ipAddress,
      userAgent,
      status: 'success',
    });

    await db.insert(userSessions).values({
      userId: createdUser.id,
      sessionId: crypto.randomUUID(),
      userAgent,
      ipAddress,
      mfaVerified: false,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    return createdUser;
  })();

  pendingUserSyncs.set(decoded.uid, syncPromise);
  try {
    return await syncPromise;
  } finally {
    pendingUserSyncs.delete(decoded.uid);
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return next();

  try {
    // Cryptographically verify Firebase ID token locally (no IAM/Identity Toolkit RPC needed);
    // server-side session revocation and account bans/suspensions are enforced via PostgreSQL below.
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const rawSession = extractRawSessionHeader(req);
    const shouldPrefetchSession = Boolean(rawSession && VALID_SESSION_ID_RE.test(rawSession));
    const [dbUser, prefetchedSession] = await Promise.all([
      syncFirebaseUserToDb(decoded, req),
      shouldPrefetchSession
        ? db.select().from(userSessions).where(eq(userSessions.sessionId, rawSession)).limit(1)
        : Promise.resolve(null),
    ]);

    if (dbUser.isBanned) {
      req.authError = {
        status: 403,
        code: 'auth/account-banned',
        message: `This account has been permanently banned. Reason: ${dbUser.suspensionReason || 'Policy violation'}`,
      };
      return next();
    }
    if (dbUser.isSuspended) {
      req.authError = {
        status: 403,
        code: 'auth/account-suspended',
        message: `This account is currently suspended. Reason: ${dbUser.suspensionReason || 'Administrative suspension'}`,
      };
      return next();
    }

    const sessionCheck = await verifyAndTrackDeviceSession(dbUser.id, req, false, prefetchedSession);
    if (!sessionCheck.ok) {
      req.authError = sessionCheck.error;
      return next();
    }

    req.sessionId = sessionCheck.sessionId;
    req.sessionMfaVerified = sessionCheck.mfaVerified;
    req.dbUser = dbUser;
  } catch (error) {
    logStructuredError('auth.optional_verification_failed', error);
    req.authError = classifyAuthFailure(error);
  }
  return next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const rawSession = extractRawSessionHeader(req);
  if (!rawSession) {
    return res.status(401).json({
      code: 'auth/session-required',
      error: 'Active device session identifier is required. Please refresh or sign in again.',
    });
  }
  if (!VALID_SESSION_ID_RE.test(rawSession)) {
    return res.status(401).json({
      code: 'auth/invalid-session-id',
      error: 'Malformed session identifier. Please sign in again.',
    });
  }
  try {
    // Cryptographically verify Firebase ID token locally (no IAM/Identity Toolkit RPC needed);
    // server-side session revocation and account bans/suspensions are enforced via PostgreSQL below.
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const [dbUser, prefetchedSession] = await Promise.all([
      syncFirebaseUserToDb(decoded, req),
      db.select().from(userSessions).where(eq(userSessions.sessionId, rawSession)).limit(1),
    ]);

    if (dbUser.isBanned) {
      return res.status(403).json({
        code: 'auth/account-banned',
        error: 'This account has been permanently banned for policy violations.',
        reason: dbUser.suspensionReason || 'Policy violation',
      });
    }
    if (dbUser.isSuspended) {
      return res.status(403).json({
        code: 'auth/account-suspended',
        error: 'This account is currently suspended.',
        reason: dbUser.suspensionReason || 'Administrative suspension',
      });
    }

    const sessionCheck = await verifyAndTrackDeviceSession(dbUser.id, req, true, prefetchedSession);
    if (!sessionCheck.ok) {
      return res.status(sessionCheck.error.status).json({
        code: sessionCheck.error.code,
        error: sessionCheck.error.message,
      });
    }

    req.sessionId = sessionCheck.sessionId;
    req.sessionMfaVerified = sessionCheck.mfaVerified;
    req.dbUser = dbUser;
    return next();
  } catch (error) {
    logStructuredError('auth.require_verification_failed', error);
    const classified = classifyAuthFailure(error);
    return res.status(classified.status).json({
      code: classified.code,
      error: classified.message,
    });
  }
};

export function checkPrivilegedMfaEnforcement(req: AuthRequest): {
  allowed: boolean;
  code?: string;
  error?: string;
} {
  const u = req.dbUser;
  if (!u) return { allowed: false, code: 'auth/unauthenticated', error: 'Authentication required.' };
  const role = u.role as UserRole;
  if (!isPrivilegedRole(role)) return { allowed: true };

  if (u.mfaEnabled && !req.sessionMfaVerified) {
    return {
      allowed: false,
      code: 'auth/mfa-required',
      error: 'Multi-factor authentication (TOTP) verification is required for this privileged action.',
    };
  }

  if (process.env.REQUIRE_ADMIN_MFA_ENROLLMENT === 'true' && !u.mfaEnabled) {
    return {
      allowed: false,
      code: 'auth/mfa-enrollment-required',
      error: 'Privileged accounts must enroll in TOTP Multi-Factor Authentication before performing admin operations.',
    };
  }

  return { allowed: true };
}

export const requirePermission = (
  permission: Permission,
  getCompetitionId?: (req: AuthRequest) => number | undefined,
) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const u = req.dbUser;
    if (!u) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const mfaCheck = checkPrivilegedMfaEnforcement(req);
    if (!mfaCheck.allowed) {
      return res.status(403).json({
        code: mfaCheck.code,
        error: mfaCheck.error,
      });
    }

    const competitionId = getCompetitionId ? getCompetitionId(req) : undefined;
    const allowed = hasPermission(
      {
        id: u.id,
        role: u.role as UserRole,
        isSuspended: u.isSuspended,
        isBanned: u.isBanned,
        mfaEnabled: u.mfaEnabled,
        mfaVerifiedForSession: Boolean(req.sessionMfaVerified),
        permissionsJson: u.permissionsJson,
      },
      permission,
      {
        competitionId,
        enforceMfa: true,
      },
    );
    if (!allowed) {
      return res.status(403).json({
        error: `Forbidden: missing required permission (${permission}).`,
      });
    }
    return next();
  };
};
