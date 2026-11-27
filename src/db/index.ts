import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { logStructuredError } from '../lib/domain/security-hardening.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_PG_CODES = new Set([
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '53300', // too_many_connections
]);

const TRANSIENT_MESSAGE_RE =
  /connection terminated unexpectedly|econnreset|etimedout|econnrefused|epipe|socket hang up|cannot connect now|the database system is starting up|connection timeout/i;

/**
 * Identifies transient PostgreSQL / Cloud SQL scale-to-zero connectivity errors
 * that are safe to retry with exponential backoff.
 */
export function isTransientDbError(err: unknown, depth = 0): boolean {
  if (!err || depth > 4) return false;
  if (typeof err === 'string') return TRANSIENT_MESSAGE_RE.test(err);
  if (typeof err !== 'object') return false;

  const rec = err as { code?: unknown; message?: unknown; cause?: unknown };
  if (typeof rec.code === 'string' && TRANSIENT_PG_CODES.has(rec.code)) {
    return true;
  }
  if (typeof rec.message === 'string' && TRANSIENT_MESSAGE_RE.test(rec.message)) {
    return true;
  }
  if (rec.cause && isTransientDbError(rec.cause, depth + 1)) {
    return true;
  }
  return false;
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number; label?: string } = {},
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 4);
  const baseDelayMs = Math.max(50, options.baseDelayMs ?? 600);
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (!isTransientDbError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function resolveSslConfig(): false | { rejectUnauthorized: boolean; ca?: string } | undefined {
  const mode = (process.env.SQL_SSL || process.env.PGSSLMODE || '').trim().toLowerCase();
  if (!mode || mode === 'disable' || mode === 'false') {
    return undefined;
  }
  if (mode === 'require' || mode === 'true' || mode === 'verify-full' || mode === 'verify-ca') {
    return {
      rejectUnauthorized: true,
      ...(process.env.SQL_SSL_CA ? { ca: process.env.SQL_SSL_CA } : {}),
    };
  }
  return undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const ssl = resolveSslConfig();
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ...(ssl ? { ssl } : {}),
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 20_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });

    global._postgresPool.on('error', (err) => {
      if (isTransientDbError(err)) {
        // Cloud SQL scale-to-zero / idle socket drop; pg.Pool automatically evicts the dead client
        return;
      }
      logStructuredError('postgres_pool_idle_error', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
