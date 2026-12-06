import crypto from 'node:crypto';
import JSZip from 'jszip';
import type { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { getFlagHmacSecret, getPreviousFlagHmacSecrets } from './security.ts';

/**
 * Strips CR, LF, and non-printable ASCII characters so HTTP response headers
 * can never trigger Node.js ERR_INVALID_CHAR or HTTP header injection.
 */
export function sanitizeHttpHeaderValue(raw: string | null | undefined, maxLength = 256): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\u0000]/g, ' ')
    .replace(/©/g, '(c)')
    .replace(/[—–]/g, '-')
    .replace(/™/g, '(TM)')
    .replace(/®/g, '(R)')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Neutralizes CSV / XLSX formula injection (DDE / spreadsheet execution)
 * by prefixing dangerous leading characters (=, +, -, @, tab, CR) with a single quote.
 * Numeric values and safe strings remain untouched.
 */
export function sanitizeSpreadsheetCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  const str = String(val).replace(/\u0000/g, '');
  const trimmedStart = str.replace(/^[\s\uFEFF]+/, '');
  if (/^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(trimmedStart)) {
    return `'${str}`;
  }
  return str;
}

export function escapeSafeCsvCell(val: unknown): string {
  const safe = sanitizeSpreadsheetCell(val);
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Strict positive integer parser for route and body IDs.
 * Prevents NaN, floats, negatives, and overflow values from reaching PostgreSQL.
 */
export function parsePositiveIntId(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0 && raw <= 2_147_483_647 ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d{1,10}$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 2_147_483_647 ? parsed : null;
  }
  return null;
}

/**
 * Application-layer AEAD (AES-256-GCM) encryption for stored TOTP MFA secrets.
 * Prefixed with `enc:v1:` so legacy plaintext rows transparently decrypt and upgrade on next save.
 */
const MFA_ENC_PREFIX = 'enc:v1:';

function deriveMfaKeyFromExplicit(rawKey: string): Buffer {
  return crypto.createHash('sha256').update(`kali3977-mfa-key:${rawKey}`, 'utf8').digest();
}

function deriveMfaKeyFromFlagSecret(flagSecret: string): Buffer {
  return crypto
    .createHmac('sha256', flagSecret)
    .update('kali3977-mfa-secret-aead-v1', 'utf8')
    .digest();
}

function deriveMfaEncryptionKey(explicitKey?: string): Buffer {
  const rawKey = (explicitKey ?? process.env.MFA_ENCRYPTION_KEY ?? '').trim();
  if (rawKey.length >= 16) {
    return deriveMfaKeyFromExplicit(rawKey);
  }
  // Derive deterministic subkey via HMAC-SHA256 from FLAG_HMAC_SECRET when dedicated key is not set
  return deriveMfaKeyFromFlagSecret(getFlagHmacSecret());
}

function getFallbackMfaDecryptionKeys(): Buffer[] {
  const keys: Buffer[] = [];
  const prevExplicit = (process.env.MFA_ENCRYPTION_KEY_PREVIOUS || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);
  for (const s of prevExplicit) {
    keys.push(deriveMfaKeyFromExplicit(s));
  }
  for (const s of getPreviousFlagHmacSecrets()) {
    keys.push(deriveMfaKeyFromFlagSecret(s));
  }
  // If MFA_ENCRYPTION_KEY was newly enabled, allow decrypting records encrypted with current FLAG_HMAC_SECRET
  if (process.env.MFA_ENCRYPTION_KEY?.trim()) {
    try {
      keys.push(deriveMfaKeyFromFlagSecret(getFlagHmacSecret()));
    } catch {
      // Ignore if FLAG_HMAC_SECRET unavailable
    }
  }
  return keys;
}

export function encryptMfaSecret(plaintext: string, explicitKey?: string): string {
  const clean = plaintext.trim();
  if (!clean) throw new Error('MFA secret cannot be empty.');
  if (clean.startsWith(MFA_ENC_PREFIX)) return clean;
  const key = deriveMfaEncryptionKey(explicitKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${MFA_ENC_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

function tryDecryptMfaWithKey(iv: Buffer, tag: Buffer, ciphertext: Buffer, key: Buffer): string | null {
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function decryptMfaSecret(stored: string | null | undefined, explicitKey?: string): string | null {
  if (!stored || typeof stored !== 'string') return null;
  if (!stored.startsWith(MFA_ENC_PREFIX)) {
    // Legacy plaintext secret support for zero-downtime migration
    return stored;
  }
  const body = stored.slice(MFA_ENC_PREFIX.length);
  const parts = body.split(':');
  if (parts.length !== 3) return null;
  const iv = Buffer.from(parts[0], 'base64');
  const tag = Buffer.from(parts[1], 'base64');
  const ciphertext = Buffer.from(parts[2], 'base64');
  if (iv.length !== 12 || tag.length !== 16) return null;

  const primary = tryDecryptMfaWithKey(iv, tag, ciphertext, deriveMfaEncryptionKey(explicitKey));
  if (primary) return primary;

  if (explicitKey === undefined) {
    for (const fallbackKey of getFallbackMfaDecryptionKeys()) {
      const recovered = tryDecryptMfaWithKey(iv, tag, ciphertext, fallbackKey);
      if (recovered) return recovered;
    }
  }
  return null;
}

/**
 * Strips sensitive columns (mfaSecret, mfaLastUsedStep) before serializing user rows to API clients.
 */
export function sanitizeUserForApi<T extends Record<string, unknown>>(
  user: T,
): Omit<T, 'mfaSecret' | 'mfaLastUsedStep'> {
  const clone = { ...user };
  delete clone.mfaSecret;
  delete clone.mfaLastUsedStep;
  return clone;
}

/**
 * Strips sensitive flag hashes (flagHash, objectivesJson[].flagHash) from challenge rows
 * returned to admin/staff APIs.
 */
export function sanitizeChallengeForAdminApi<T extends Record<string, unknown>>(
  challenge: T,
): Omit<T, 'flagHash'> {
  const clone: Record<string, unknown> = { ...challenge };
  delete clone.flagHash;
  if (Array.isArray(clone.objectivesJson)) {
    clone.objectivesJson = clone.objectivesJson.map((obj) => {
      if (obj && typeof obj === 'object') {
        const copy = { ...(obj as Record<string, unknown>) };
        delete copy.flagHash;
        return copy;
      }
      return obj;
    });
  }
  return clone as Omit<T, 'flagHash'>;
}

/**
 * Safe ZIP archive extraction with ZIP-bomb (decompression ratio/size),
 * entry count, path traversal, magic-byte, and extension allowlist protection.
 */
const ALLOWED_ARCHIVE_EXTENSIONS = new Set([
  '.json',
  '.txt',
  '.log',
  '.md',
  '.csv',
  '.yaml',
  '.yml',
  '.xml',
  '.conf',
  '.cfg',
  '.ini',
  '.py',
  '.js',
  '.ts',
  '.sh',
  '.c',
  '.h',
  '.sql',
  '.http',
  '.eml',
  '.pcapng',
  '.hex',
]);

export interface SafeZipValidationResult {
  ok: true;
  manifest: Record<string, unknown>;
  attachment: { name: string; content: string } | null;
}

export interface SafeZipValidationError {
  ok: false;
  error: string;
}

export async function validateAndExtractChallengeZip(
  buf: Buffer,
  opts?: {
    maxCompressedBytes?: number;
    maxUncompressedBytes?: number;
    maxEntries?: number;
    maxAttachmentChars?: number;
  },
): Promise<SafeZipValidationResult | SafeZipValidationError> {
  const maxCompressedBytes = opts?.maxCompressedBytes ?? 512 * 1024;
  const maxUncompressedBytes = opts?.maxUncompressedBytes ?? 2 * 1024 * 1024;
  const maxEntries = opts?.maxEntries ?? 40;
  const maxAttachmentChars = opts?.maxAttachmentChars ?? 12_000;

  if (!Buffer.isBuffer(buf) || buf.length < 4) {
    return { ok: false, error: 'Archive payload is empty or malformed.' };
  }
  if (buf.length > maxCompressedBytes) {
    return {
      ok: false,
      error: `ZIP archive exceeds maximum compressed size (${Math.round(maxCompressedBytes / 1024)} KB).`,
    };
  }
  // Verify ZIP local file header magic bytes (PK\x03\x04 or empty archive PK\x05\x06)
  const isZipMagic =
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    ((buf[2] === 0x03 && buf[3] === 0x04) || (buf[2] === 0x05 && buf[3] === 0x06));
  if (!isZipMagic) {
    return { ok: false, error: 'Uploaded payload is not a valid ZIP archive (magic byte check failed).' };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    return { ok: false, error: 'Unable to parse ZIP archive.' };
  }

  const entries = Object.entries(zip.files);
  if (entries.length === 0) {
    return { ok: false, error: 'ZIP archive contains no files.' };
  }
  if (entries.length > maxEntries) {
    return { ok: false, error: `ZIP archive exceeds maximum allowed entry count (${maxEntries}).` };
  }

  let totalUncompressed = 0;
  let manifestText: string | null = null;
  let attachment: { name: string; content: string } | null = null;

  for (const [rawName, fileObj] of entries) {
    if (rawName.includes('\u0000') || rawName.startsWith('/') || rawName.startsWith('\\') || rawName.includes('..')) {
      return { ok: false, error: `Unsafe path detected inside ZIP archive: "${rawName.slice(0, 64)}".` };
    }
    if (fileObj.dir) continue;

    // Pre-check reported uncompressed header size when available in JSZip metadata
    const internalMeta = (fileObj as unknown as { _data?: { uncompressedSize?: number } })._data;
    if (
      typeof internalMeta?.uncompressedSize === 'number' &&
      internalMeta.uncompressedSize > maxUncompressedBytes
    ) {
      return {
        ok: false,
        error: `ZIP entry "${rawName.slice(0, 64)}" exceeds uncompressed size safety ceiling.`,
      };
    }

    const baseName = rawName.split('/').pop() || rawName;
    if (!baseName || baseName.startsWith('.') || !/^[a-zA-Z0-9._-]{1,120}$/.test(baseName)) {
      return { ok: false, error: `Invalid filename inside ZIP archive: "${baseName.slice(0, 64)}".` };
    }

    const dotIdx = baseName.lastIndexOf('.');
    const ext = dotIdx >= 0 ? baseName.slice(dotIdx).toLowerCase() : '';
    if (!ALLOWED_ARCHIVE_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: `Disallowed file extension "${ext || '(none)'}" in ZIP archive. Only safe text/JSON challenge artifacts are permitted.`,
      };
    }

    // Stream-count bytes during decompression to defeat forged ZIP headers (ZIP bombs)
    const chunks: Buffer[] = [];
    let entryBytes = 0;
    try {
      await new Promise<void>((resolve, reject) => {
        const stream = fileObj.nodeStream('nodebuffer');
        let aborted = false;
        stream.on('data', (chunk: Buffer) => {
          if (aborted) return;
          entryBytes += chunk.length;
          totalUncompressed += chunk.length;
          if (totalUncompressed > maxUncompressedBytes) {
            aborted = true;
            stream.pause();
            reject(new Error('ZIP_BOMB_LIMIT_EXCEEDED'));
            return;
          }
          chunks.push(chunk);
        });
        stream.on('end', () => {
          if (!aborted) resolve();
        });
        stream.on('error', (err) => {
          if (!aborted) reject(err);
        });
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ZIP_BOMB_LIMIT_EXCEEDED') {
        return {
          ok: false,
          error: `Decompressed archive exceeds security limit (${Math.round(maxUncompressedBytes / 1024)} KB). Potential ZIP bomb rejected.`,
        };
      }
      return { ok: false, error: `Failed to decompress entry "${baseName}".` };
    }

    const contentBuf = Buffer.concat(chunks);
    // Reject binary executables / NUL bytes inside text artifacts
    if (contentBuf.includes(0x00)) {
      return { ok: false, error: `Binary content detected in "${baseName}". Only UTF-8 text artifacts are allowed.` };
    }

    const text = contentBuf.toString('utf8');
    if (baseName === 'challenge.json' || baseName === 'manifest.json') {
      manifestText = text;
    } else if (!attachment) {
      attachment = {
        name: baseName,
        content: text.slice(0, maxAttachmentChars),
      };
    }
  }

  if (!manifestText) {
    return { ok: false, error: 'ZIP package must include challenge.json or manifest.json.' };
  }

  try {
    const parsed = JSON.parse(manifestText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Manifest JSON must be a valid object.' };
    }
    return {
      ok: true,
      manifest: parsed as Record<string, unknown>,
      attachment,
    };
  } catch {
    return { ok: false, error: 'Manifest JSON inside ZIP archive is malformed.' };
  }
}

/**
 * Host header & Origin allowlist validation to prevent Host Header Injection,
 * Open Redirects, unauthorized CORS, and Cross-Site WebSocket Hijacking (CSWSH).
 */
export function normalizeHostHeader(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const first = raw.split(',')[0]?.trim().toLowerCase() || '';
  if (!first || first.length > 255) return null;
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(first)) return null;
  return first;
}

export function getAllowedHostsFromEnv(extraHosts: string[] = []): Set<string> {
  const allowed = new Set<string>(['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:3000']);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      const u = new URL(appUrl);
      allowed.add(u.host.toLowerCase());
      allowed.add(u.hostname.toLowerCase());
    } catch {
      // Ignore invalid APP_URL
    }
  }
  const configured = `${process.env.ALLOWED_HOSTS || ''},${process.env.ALLOWED_ORIGINS || ''}`;
  for (const part of configured.split(',')) {
    const item = part.trim();
    if (!item) continue;
    try {
      const host = item.includes('://') ? new URL(item).host : item;
      const norm = normalizeHostHeader(host);
      if (norm) {
        allowed.add(norm);
        allowed.add(norm.split(':')[0]);
      }
    } catch {
      // Ignore malformed entry
    }
  }
  for (const h of extraHosts) {
    const norm = normalizeHostHeader(h);
    if (norm) {
      allowed.add(norm);
      allowed.add(norm.split(':')[0]);
    }
  }
  return allowed;
}

const KNOWN_APP_CLOUD_RUN_HOSTS = new Set([
  'ais-dev-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app',
  'ais-pre-yzrsbqxvfpod2bdrnylest-57074968653.asia-east1.run.app',
]);

export function isTrustedProxyHost(
  candidateHost: string | undefined | null,
  opts?: {
    allowedHosts?: Set<string>;
    upstreamAuthDomain?: string;
    allowRunAppSubdomainMatch?: boolean;
  },
): boolean {
  const normalized = normalizeHostHeader(candidateHost);
  if (!normalized) return false;
  const hostname = normalized.split(':')[0];

  if (KNOWN_APP_CLOUD_RUN_HOSTS.has(hostname)) {
    return true;
  }

  const allowSet = opts?.allowedHosts ?? getAllowedHostsFromEnv(opts?.upstreamAuthDomain ? [opts.upstreamAuthDomain] : []);
  if (allowSet.has(normalized) || allowSet.has(hostname)) {
    return true;
  }

  // Allow generic ais-(dev|pre)-*.run.app preview hostnames ONLY outside production
  if (
    process.env.NODE_ENV !== 'production' &&
    opts?.allowRunAppSubdomainMatch !== false &&
    /^ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/.test(hostname)
  ) {
    return true;
  }

  return false;
}

export function isAllowedBrowserOrigin(params: {
  origin: string | undefined;
  requestHost: string | undefined;
  extraAllowedOrigins?: string[];
}): boolean {
  if (!params.origin) return true; // Non-browser / same-origin requests without Origin header
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(params.origin);
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return false;
  }

  const originHost = parsedOrigin.host.toLowerCase();
  const originHostname = parsedOrigin.hostname.toLowerCase();
  const reqHost = normalizeHostHeader(params.requestHost);
  if (reqHost && originHost === reqHost) {
    return true;
  }

  // Exact deployment Cloud Run hosts for KALI3977 (never a cross-tenant *.run.app wildcard)
  if (parsedOrigin.protocol === 'https:' && KNOWN_APP_CLOUD_RUN_HOSTS.has(originHostname)) {
    return true;
  }

  const allowSet = getAllowedHostsFromEnv(params.extraAllowedOrigins ?? []);
  if (allowSet.has(originHost) || allowSet.has(originHostname)) {
    return true;
  }

  // Local development origins allowed only in non-production
  if (
    process.env.NODE_ENV !== 'production' &&
    (originHostname === 'localhost' || originHostname === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

/**
 * SSRF protection for outbound server-side URLs (e.g., LAB_RUNNER_URL).
 * Rejects loopback, link-local, RFC1918 private networks, cloud metadata endpoints, and non-HTTPS in production.
 */
export function isSafeOutboundUrl(rawUrl: string, opts?: { allowHttpLocal?: boolean }): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.username || parsed.password) return false;
  if (parsed.protocol !== 'https:' && !(opts?.allowHttpLocal && parsed.protocol === 'http:')) {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;

  // Block well-known cloud metadata hostnames & localhost
  if (
    host === 'localhost' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    host === '::1' ||
    host === '0:0:0:0:0:0:0:1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return false;
  }

  // Block private/loopback/link-local IPv4 ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((o) => o < 0 || o > 255)) return false;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false; // Cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a >= 224) return false; // Multicast / reserved
  }

  return true;
}

/**
 * Signed payload verification with timestamp skew & nonce replay protection
 * for webhooks and external runner callbacks.
 */
const seenReplayNonces = new Map<string, number>();
const MAX_REPLAY_NONCES = 10_000;

export function verifySignedPayloadWithReplayGuard(params: {
  payload: string;
  signatureHex: string;
  timestampSeconds: number;
  nonce?: string;
  secret: string;
  maxSkewSeconds?: number;
  nowMs?: number;
}): { valid: boolean; reason?: string } {
  const { payload, signatureHex, timestampSeconds, secret } = params;
  const maxSkewSeconds = params.maxSkewSeconds ?? 300;
  const nowMs = params.nowMs ?? Date.now();

  if (!payload || !signatureHex || !secret || !Number.isFinite(timestampSeconds)) {
    return { valid: false, reason: 'Missing signature verification parameters.' };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (Math.abs(nowSec - timestampSeconds) > maxSkewSeconds) {
    return { valid: false, reason: 'Signed request timestamp outside allowed freshness window.' };
  }

  const canonical = `${timestampSeconds}.${params.nonce || ''}.${payload}`;
  const expected = crypto.createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHex.trim().toLowerCase(), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Invalid HMAC signature.' };
  }

  const replayKey = params.nonce ? `n:${params.nonce}` : `s:${expected}`;
  // Prune expired replay entries
  const cutoff = nowMs - maxSkewSeconds * 2 * 1000;
  if (seenReplayNonces.size > MAX_REPLAY_NONCES) {
    for (const [k, ts] of seenReplayNonces.entries()) {
      if (ts < cutoff) seenReplayNonces.delete(k);
    }
  }
  const prevTs = seenReplayNonces.get(replayKey);
  if (prevTs !== undefined && prevTs >= cutoff) {
    return { valid: false, reason: 'Replayed signed payload detected.' };
  }
  seenReplayNonces.set(replayKey, nowMs);

  return { valid: true };
}

/**
 * Structured, secret-redacting security logger for production hygiene.
 */
const SENSITIVE_LOG_KEY_RE =
  /^(authorization|cookie|set-cookie|token|idtoken|refreshtoken|password|passwd|secret|mfasecret|mfatoken|totp|apikey|api_key|flag|rawflag|submittedflag|flaghash|privatekey|roomcode|teamcode|staffcode|invitecode|ticket|sessionid|x-api-key|x-terminal-runner-token|terminal_runner_auth_token|lab_runner_auth_token)$/i;

export function redactSensitiveForLogs(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[Truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
      .replace(/([?&](?:token|key|secret|apikey|api_key|ticket)=)[^&\s]+/gi, '$1[REDACTED]')
      .replace(/\b(?:KALI3977|KALI|CTF|FLAG)\{[^}\r\n]{1,160}\}/gi, '[FLAG_REDACTED]')
      .replace(/\bAIza[0-9A-Za-z_-]{20,60}\b/g, '[API_KEY_REDACTED]')
      .replace(/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[JWT_REDACTED]')
      .slice(0, 500);
  }
  if (value instanceof Error) {
    const code = (value as { code?: unknown }).code;
    return {
      name: value.name,
      code: typeof code === 'string' ? code : undefined,
      message: redactSensitiveForLogs(value.message, depth + 1),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveForLogs(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_LOG_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveForLogs(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function logStructuredError(event: string, err: unknown, context?: Record<string, unknown>): void {
  const entry = {
    ts: new Date().toISOString(),
    level: 'error',
    event,
    error: redactSensitiveForLogs(err),
    ...(context ? { context: redactSensitiveForLogs(context) } : {}),
  };
  console.error(JSON.stringify(entry));
}

/**
 * Wraps every async route handler registered on an Express 4 Router so rejected promises
 * are ALWAYS forwarded to Express error middleware instead of crashing Node.js.
 */
function wrapHandler(fn: unknown): unknown {
  if (typeof fn !== 'function') return fn;
  // Error middleware has arity 4 (err, req, res, next) — leave untouched
  if (fn.length === 4) return fn;
  return function wrappedAsyncHandler(req: Request, res: Response, next: NextFunction) {
    try {
      const result: unknown = (fn as (...args: unknown[]) => unknown)(req, res, next);
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        (result as Promise<unknown>).catch(next);
      }
    } catch (err) {
      next(err);
    }
  };
}

export function patchRouterAsyncErrors<T extends Router>(router: T): T {
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'all', 'use'] as const;
  for (const method of methods) {
    const orig = (router as unknown as Record<string, (...args: unknown[]) => unknown>)[method];
    if (typeof orig !== 'function') continue;
    (router as unknown as Record<string, (...args: unknown[]) => unknown>)[method] = function (
      this: unknown,
      ...args: unknown[]
    ) {
      const wrappedArgs = args.map((arg) => {
        if (typeof arg === 'function') {
          // Do not wrap sub-Routers (they have `.stack` and `.use`)
          if ('stack' in arg && 'handle' in arg) return arg;
          return wrapHandler(arg);
        }
        if (Array.isArray(arg)) {
          return arg.map((item) => (typeof item === 'function' ? wrapHandler(item) : item));
        }
        return arg;
      });
      return orig.apply(this, wrappedArgs);
    };
  }
  return router;
}

/**
 * Bounded in-memory TTL cache for reusable download/export responses (artifacts, CSV/XLSX/PDF).
 * Keeps repeat download initiation near-instant without unbounded memory growth.
 */
export class TtlResponseCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();

  constructor(
    private readonly maxEntries = 64,
    private readonly defaultTtlMs = 15_000,
  ) {}

  get(key: string, now = Date.now()): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh recency for LRU behavior
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs, now = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: now + Math.max(100, ttlMs) });
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

