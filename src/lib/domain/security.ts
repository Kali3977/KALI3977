import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const LEGACY_DEV_FALLBACK_SECRET = 'kali3977-dev-ephemeral-flag-secret-change-in-prod';
const LOCAL_DEV_SECRET_FILE = path.resolve(process.cwd(), '.local-dev-flag-secret');

let warnedAboutFlagSecretFallback = false;
let cachedLocalDevFlagSecret: string | null = null;

function loadOrCreateStableLocalDevSecret(): string {
  if (cachedLocalDevFlagSecret) return cachedLocalDevFlagSecret;

  // In test runs, keep a deterministic process-local test secret without touching disk
  if (process.env.NODE_ENV === 'test') {
    cachedLocalDevFlagSecret = crypto
      .createHash('sha256')
      .update('kali3977:unit-test-only-flag-secret')
      .digest('hex');
    return cachedLocalDevFlagSecret;
  }

  try {
    if (fs.existsSync(LOCAL_DEV_SECRET_FILE)) {
      const existing = fs.readFileSync(LOCAL_DEV_SECRET_FILE, 'utf8').trim();
      if (/^[a-f0-9]{64}$/i.test(existing)) {
        cachedLocalDevFlagSecret = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(LOCAL_DEV_SECRET_FILE, `${generated}\n`, { mode: 0o600 });
    cachedLocalDevFlagSecret = generated;
    return generated;
  } catch {
    cachedLocalDevFlagSecret = crypto.randomBytes(32).toString('hex');
    return cachedLocalDevFlagSecret;
  }
}

export function getFlagHmacSecret(): string {
  const configured = process.env.FLAG_HMAC_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }

  // When FLAG_HMAC_SECRET is not explicitly injected (e.g. managed Cloud Run rollouts),
  // derive a deterministic 256-bit key from server-only deployment secrets provisioned in
  // the container environment so flag hashes and encrypted MFA secrets stay consistent
  // across restarts and replicas without using a hardcoded production literal.
  const runtimeSecretParts = [
    process.env.SQL_PASSWORD?.trim(),
    process.env.SQL_DB_NAME?.trim(),
    process.env.GEMINI_API_KEY?.trim(),
  ].filter((part): part is string => Boolean(part));

  if (runtimeSecretParts.length > 0) {
    if (!warnedAboutFlagSecretFallback && process.env.NODE_ENV !== 'test') {
      warnedAboutFlagSecretFallback = true;
      console.warn(
        '[SECURITY WARNING] FLAG_HMAC_SECRET is not explicitly set; using a deterministic key derived from server runtime secrets. Set a dedicated 32+ byte FLAG_HMAC_SECRET in Secret Manager for key separation.',
      );
    }
    return crypto
      .createHmac('sha256', runtimeSecretParts.join('|'))
      .update('kali3977:flag-hmac-secret:v1', 'utf8')
      .digest('hex');
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FLAG_HMAC_SECRET (minimum 16 characters) is required in production. Configure it via Secret Manager before starting the server.',
    );
  }

  const stableDevSecret = loadOrCreateStableLocalDevSecret();
  if (!warnedAboutFlagSecretFallback && process.env.NODE_ENV !== 'test') {
    warnedAboutFlagSecretFallback = true;
    console.warn(
      '[SECURITY WARNING] FLAG_HMAC_SECRET is not set; using persistent local dev secret (.local-dev-flag-secret). Set a dedicated 32+ byte FLAG_HMAC_SECRET in Secret Manager before production launch.',
    );
  }
  return stableDevSecret;
}

/**
 * Returns secondary secrets configured for zero-downtime key rotation
 * (`FLAG_HMAC_SECRET_PREVIOUS`, comma-separated) and, ONLY when explicitly opted-in
 * during migration (`ALLOW_LEGACY_DEV_SECRET_MIGRATION=true`), the historical dev fallback.
 */
export function getPreviousFlagHmacSecrets(): string[] {
  const previousRaw = process.env.FLAG_HMAC_SECRET_PREVIOUS?.trim() || '';
  const list = previousRaw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);

  if (process.env.ALLOW_LEGACY_DEV_SECRET_MIGRATION === 'true') {
    list.push(LEGACY_DEV_FALLBACK_SECRET);
  }

  return Array.from(new Set(list));
}

export function hashFlag(flag: string, secret: string = getFlagHmacSecret()): string {
  const normalized = flag.trim();
  return crypto.createHmac('sha256', secret).update(normalized, 'utf8').digest('hex');
}

function verifyFlagWithSingleSecret(submitted: string, expectedHash: string, secret: string): boolean {
  const candidateHash = hashFlag(submitted, secret);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyFlagConstantTime(
  submitted: string,
  expectedHash: string,
  secret?: string,
): boolean {
  if (!submitted || !expectedHash || expectedHash.length !== 64 || !/^[a-f0-9]{64}$/i.test(expectedHash)) {
    return false;
  }
  const primary = secret ?? getFlagHmacSecret();
  if (verifyFlagWithSingleSecret(submitted, expectedHash, primary)) {
    return true;
  }
  // If no explicit override secret was passed, check rotation keys so rotated secrets keep working seamlessly
  if (secret === undefined) {
    for (const prevSecret of getPreviousFlagHmacSecrets()) {
      if (verifyFlagWithSingleSecret(submitted, expectedHash, prevSecret)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Constant-time string comparison (hashes both inputs with SHA-256 first so even
 * mismatched lengths do not leak timing information).
 */
export function constantTimeEqualString(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB) && a.length === b.length;
}

export function maskFlag(flag: string): string {
  const trimmed = flag.trim();
  if (trimmed.length <= 6) return '***';
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-2)}`;
}

export function generateSecureCode(prefix: string, segments: number = 2): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const parts: string[] = [prefix.toUpperCase()];
  for (let s = 0; s < segments; s++) {
    let seg = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      seg += chars[bytes[i] % chars.length];
    }
    parts.push(seg);
  }
  return parts.join('-');
}

export function validateCustomRoomCode(raw: string): {
  valid: boolean;
  code: string;
  error?: string;
} {
  const normalized = sanitizeText(String(raw || '').toUpperCase(), 32);
  if (normalized.length < 8 || normalized.length > 32) {
    return {
      valid: false,
      code: normalized,
      error: 'Custom room codes must be between 8 and 32 characters long.',
    };
  }
  if (!/^[A-Z0-9-]+$/.test(normalized)) {
    return {
      valid: false,
      code: normalized,
      error: 'Custom room codes may only contain uppercase letters, digits, and hyphens.',
    };
  }
  const alnumCount = normalized.replace(/-/g, '').length;
  if (alnumCount < 8) {
    return {
      valid: false,
      code: normalized,
      error: 'Custom room codes must contain at least 8 alphanumeric characters for adequate entropy.',
    };
  }
  return { valid: true, code: normalized };
}

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function generateTotpCode(secret: string, timeMs: number = Date.now(), stepSeconds: number = 30): string {
  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const key = base32Decode(secret);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return (binary % 1000000).toString().padStart(6, '0');
}

export function verifyTotpCodeDetailed(
  secret: string,
  token: string,
  opts?: { timeMs?: number; lastUsedStep?: number | null; stepSeconds?: number },
): { valid: boolean; matchedStep?: number; replayed?: boolean } {
  const cleaned = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return { valid: false };

  const timeMs = opts?.timeMs ?? Date.now();
  const stepSeconds = opts?.stepSeconds ?? 30;
  const baseStep = Math.floor(timeMs / 1000 / stepSeconds);

  for (const drift of [-1, 0, 1]) {
    const candidateStep = baseStep + drift;
    const expected = generateTotpCode(secret, candidateStep * stepSeconds * 1000, stepSeconds);
    if (crypto.timingSafeEqual(Buffer.from(cleaned), Buffer.from(expected))) {
      if (typeof opts?.lastUsedStep === 'number' && candidateStep <= opts.lastUsedStep) {
        return { valid: false, replayed: true };
      }
      return { valid: true, matchedStep: candidateStep };
    }
  }
  return { valid: false };
}

export function verifyTotpCode(secret: string, token: string, timeMs: number = Date.now()): boolean {
  return verifyTotpCodeDetailed(secret, token, { timeMs }).valid;
}

export function buildTotpOtpAuthUri(email: string, secret: string, issuer: string = 'KALI3977'): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function sanitizeText(input: string, maxLength: number = 2000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\u0000/g, '')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function detectSuspiciousInput(input: string): { isSuspicious: boolean; signals: string[] } {
  const signals: string[] = [];
  if (/(\bUNION\b\s+\bSELECT\b|\bDROP\b\s+\bTABLE\b|;\s*--\s*$|\bOR\b\s+1\s*=\s*1)/i.test(input)) {
    signals.push('sql_injection_pattern');
  }
  if (/(<script\b|javascript:|onerror\s*=|onload\s*=)/i.test(input)) {
    signals.push('xss_payload_pattern');
  }
  return {
    isSuspicious: signals.length > 0,
    signals,
  };
}
