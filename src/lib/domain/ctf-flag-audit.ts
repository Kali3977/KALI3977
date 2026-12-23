/**
 * Platform-wide CTF Flag Exposure & Secret Leakage Scanner.
 *
 * Detects:
 *  - Plaintext flags (KALI3977{...}, FLAG{...}, CTF{...}, exact flag, inner token)
 *  - Reversed flag strings
 *  - Hex-encoded flags & YARA-style space-separated hex byte strings
 *  - Single-byte XOR (keys 1..255) over hex blobs
 *  - Base64 & Base64URL (UTF-8 and UTF-16LE, including JWT payloads)
 *  - Nested Base64 -> Hex encoded flags
 *  - Caesar / ROT (1..25) shifted flags
 *  - Suspicious embedded flag fields (seccomp_hex, *_b64, *_hex, *_flag_b64, etc.)
 *  - Direct flag-construction templates leaking literal answer tokens
 */

export type ExposureSeverity = 'critical' | 'high' | 'medium' | 'clean';

export interface FlagExposureFinding {
  field: 'description' | 'hints' | 'attachment' | 'metadata' | 'artifact' | 'stages';
  kind: string;
  severity: Exclude<ExposureSeverity, 'clean'>;
  detail: string;
}

export interface ChallengeAuditResult {
  slug: string;
  title: string;
  category: string;
  severity: ExposureSeverity;
  findings: FlagExposureFinding[];
  safeToPublish: boolean;
}

const GENERIC_FLAG_RE = /(?:KALI3977|FLAG|CTF)\{[^{}\r\n]{4,100}\}/i;
const SUSPICIOUS_FIELD_RE =
  /\b(?:seccomp_hex|rpki_hex|cfg_hex|trace_hex|token_hex|fmt_tag_hex|entry_tag_hex|spec_hex|expected_xor_[a-z0-9_]*|patch_flag_b64|research_flag_b64|least_priv_b64|remediation_b64|oauth_b64|fix_tag_hex|cmdline_extract_xor\d*)\b/i;

function decodeSafeBase64Utf8(token: string): string | null {
  try {
    return Buffer.from(token, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

function decodeSafeBase64Utf16(token: string): string | null {
  try {
    return Buffer.from(token, 'base64').toString('utf16le');
  } catch {
    return null;
  }
}

function shiftLetters(text: string, shift: number): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (c >= 97 && c <= 122) {
      out += String.fromCharCode(((c - 97 + shift) % 26) + 97);
    } else {
      out += text[i];
    }
  }
  return out;
}

export function scanTextForFlagExposure(params: {
  field: FlagExposureFinding['field'];
  text: string;
  knownFlag?: string | null;
  forbiddenSecrets?: string[];
  /** Allow explicit placeholder syntax like `KALI3977{...}` in format docs */
  allowFormatPlaceholder?: boolean;
}): FlagExposureFinding[] {
  const raw = String(params.text || '');
  if (!raw) return [];

  const findings: FlagExposureFinding[] = [];
  const seen = new Set<string>();
  const add = (kind: string, severity: Exclude<ExposureSeverity, 'clean'>, detail: string) => {
    const k = `${params.field}:${kind}`;
    if (seen.has(k)) return;
    seen.add(k);
    findings.push({ field: params.field, kind, severity, detail });
  };

  const sanitizedForPlaceholder = params.allowFormatPlaceholder
    ? raw.replace(/KALI3977\{\.\.\.\}/g, '')
    : raw;

  // 1. Plaintext flag regex
  if (GENERIC_FLAG_RE.test(sanitizedForPlaceholder)) {
    add('plaintext_flag_pattern', 'critical', 'Contains a plaintext flag-formatted token.');
  }

  // 2. Known authoritative flag, inner token, and reversed string
  const known = (params.knownFlag || '').trim();
  if (known.length >= 6) {
    const lowerRaw = raw.toLowerCase();
    const lowerKnown = known.toLowerCase();
    const inner = known.replace(/^(?:KALI3977|FLAG|CTF)\{|\}$/gi, '');
    const reversed = known.split('').reverse().join('').toLowerCase();

    if (lowerRaw.includes(lowerKnown)) {
      add('plaintext_exact_flag', 'critical', 'Authoritative flag string appears verbatim.');
    } else if (inner.length >= 10 && lowerRaw.includes(inner.toLowerCase())) {
      add('plaintext_inner_token', 'high', 'Inner flag token appears verbatim.');
    }
    if (lowerRaw.includes(reversed)) {
      add('reversed_flag', 'critical', 'Reversed authoritative flag string detected.');
    }
  }

  // 3. Forbidden secret substrings (seeds, non-public tokens)
  if (Array.isArray(params.forbiddenSecrets)) {
    for (const secret of params.forbiddenSecrets) {
      if (secret && secret.length >= 8 && raw.toLowerCase().includes(secret.toLowerCase())) {
        add('forbidden_secret_substring', 'critical', 'Contains a non-public secret or instance seed.');
      }
    }
  }

  // 4. Legacy suspicious encoded-flag field names
  const suspMatch = raw.match(SUSPICIOUS_FIELD_RE);
  if (suspMatch) {
    add('suspicious_encoded_field', 'high', `Legacy encoded answer field "${suspMatch[0]}" detected.`);
  }

  // 5. Space-separated hex bytes (e.g. YARA rule strings `{ 4b 41 4c 49 ... }`)
  const spacedHex = raw.match(/(?:\b[a-fA-F0-9]{2}\s+){8,}[a-fA-F0-9]{2}\b/g) || [];
  for (const seq of spacedHex) {
    const compact = seq.replace(/\s+/g, '');
    const decoded = Buffer.from(compact, 'hex').toString('utf8');
    if (GENERIC_FLAG_RE.test(decoded)) {
      add('spaced_hex_encoded_flag', 'critical', 'Space-separated hex byte sequence decodes to a flag.');
    }
  }

  // 6. Contiguous hex tokens (raw hex + single-byte XOR 1..255)
  const hexTokens = raw.match(/\b[a-fA-F0-9]{16,}\b/g) || [];
  for (const tok of hexTokens) {
    if (tok.length % 2 !== 0) continue;
    const buf = Buffer.from(tok, 'hex');
    const decoded = buf.toString('utf8');
    if (GENERIC_FLAG_RE.test(decoded)) {
      add('hex_encoded_flag', 'critical', 'Hex-encoded token decodes directly to a flag.');
      continue;
    }
    for (let key = 1; key <= 255; key += 1) {
      const xored = Buffer.alloc(buf.length);
      for (let i = 0; i < buf.length; i += 1) {
        xored[i] = buf[i] ^ key;
      }
      if (GENERIC_FLAG_RE.test(xored.toString('utf8'))) {
        add('xor_single_byte_flag', 'critical', `Hex blob yields flag under single-byte XOR key 0x${key.toString(16)}.`);
        break;
      }
    }
  }

  // 7. Base64 (UTF-8, UTF-16LE, nested Base64->Hex)
  const b64Tokens = raw.match(/[A-Za-z0-9+/]{16,}={0,2}/g) || [];
  for (const tok of b64Tokens) {
    const u8 = decodeSafeBase64Utf8(tok);
    if (u8) {
      if (GENERIC_FLAG_RE.test(u8)) {
        add('base64_encoded_flag', 'critical', 'Base64 token decodes directly to a flag.');
      } else {
        const trimmed = u8.trim();
        if (/^[a-fA-F0-9]{16,}$/.test(trimmed) && trimmed.length % 2 === 0) {
          const inner = Buffer.from(trimmed, 'hex').toString('utf8');
          if (GENERIC_FLAG_RE.test(inner)) {
            add('base64_then_hex_flag', 'critical', 'Nested Base64-then-Hex payload decodes directly to a flag.');
          }
        }
      }
    }
    const u16 = decodeSafeBase64Utf16(tok);
    if (u16 && GENERIC_FLAG_RE.test(u16)) {
      add('base64_utf16le_flag', 'critical', 'Base64 UTF-16LE payload (e.g. PowerShell -Enc) decodes to a flag.');
    }
  }

  // 8. JWT Base64URL payloads
  const jwtMatches = raw.match(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g) || [];
  for (const jwt of jwtMatches) {
    const part = jwt.split('.')[1];
    if (!part) continue;
    try {
      const dec = Buffer.from(part, 'base64url').toString('utf8');
      if (GENERIC_FLAG_RE.test(dec)) {
        add('jwt_payload_flag', 'critical', 'JWT payload decodes directly to a flag.');
      }
    } catch {
      // ignore invalid base64url
    }
  }

  // 9. Caesar / ROT1..25 check on known flag or KALI3977 pattern
  const lower = raw.toLowerCase();
  const targetPrefix = 'kali3977{';
  for (let shift = 1; shift < 26; shift += 1) {
    const shifted = shiftLetters(lower, shift);
    if (shifted.includes(targetPrefix) || (known && shifted.includes(known.toLowerCase()))) {
      add('caesar_shifted_flag', 'critical', `Text reveals flag under Caesar/ROT shift +${shift}.`);
      break;
    }
  }

  // 10. Binary ASCII sequences (`01001011 01000001 ...`)
  const binChunks = raw.match(/(?:\b[01]{8}\s+){7,}[01]{8}\b/g) || [];
  for (const seq of binChunks) {
    const decoded = seq
      .trim()
      .split(/\s+/)
      .map((bits) => String.fromCharCode(parseInt(bits, 2)))
      .join('');
    if (GENERIC_FLAG_RE.test(decoded)) {
      add('binary_ascii_flag', 'critical', '8-bit binary ASCII sequence decodes directly to a flag.');
    }
  }

  // 11. URL-encoded flags (e.g. KALI3977%7B...%7D)
  if (/%[0-9a-fA-F]{2}/.test(raw)) {
    try {
      const decodedUrl = decodeURIComponent(raw);
      if (GENERIC_FLAG_RE.test(decodedUrl) || (known.length >= 6 && decodedUrl.toLowerCase().includes(known.toLowerCase()))) {
        add('url_encoded_flag', 'critical', 'URL-encoded sequence decodes directly to a flag.');
      }
    } catch {
      // Malformed percent sequence — check localized substrings
      const urlChunks = raw.match(/(?:[A-Za-z0-9_.-]|%[0-9a-fA-F]{2}){16,}/g) || [];
      for (const ch of urlChunks) {
        try {
          if (GENERIC_FLAG_RE.test(decodeURIComponent(ch))) {
            add('url_encoded_flag', 'critical', 'URL-encoded substring decodes directly to a flag.');
            break;
          }
        } catch {
          // ignore invalid slice
        }
      }
    }
  }

  // 12. Reversed Base64 & Reversed Hex checks
  const revB64Candidates = raw.match(/[=]{0,2}[A-Za-z0-9+/]{16,}/g) || [];
  for (const tok of revB64Candidates) {
    const rev = tok.split('').reverse().join('');
    const dec = decodeSafeBase64Utf8(rev);
    if (dec && GENERIC_FLAG_RE.test(dec)) {
      add('reversed_base64_flag', 'critical', 'Reversed Base64 token decodes directly to a flag.');
      break;
    }
  }
  for (const tok of hexTokens) {
    if (tok.length % 2 !== 0) continue;
    const revHex = tok.split('').reverse().join('');
    const dec = Buffer.from(revHex, 'hex').toString('utf8');
    if (GENERIC_FLAG_RE.test(dec)) {
      add('reversed_hex_flag', 'critical', 'Reversed hex token decodes directly to a flag.');
      break;
    }
  }

  // 13. ROT47 printable ASCII shift
  let rot47 = '';
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw.charCodeAt(i);
    if (c >= 33 && c <= 126) {
      rot47 += String.fromCharCode(33 + ((c - 33 + 47) % 94));
    } else {
      rot47 += raw[i];
    }
  }
  if (GENERIC_FLAG_RE.test(rot47) || (known.length >= 6 && rot47.toLowerCase().includes(known.toLowerCase()))) {
    add('rot47_shifted_flag', 'critical', 'ROT47-encoded text reveals a flag.');
  }

  // 14. Explicit single-step decode hints pointing to an embedded answer field
  if (
    /\b(?:xor\s+\w+\s+with\s+0x[0-9a-f]+|decode\s+(?:the\s+)?[a-z_]+_b64|base64\s+decode\s+[a-z_]+|hex[- ]?decode\s+[a-z_]+)\b/i.test(
      raw,
    )
  ) {
    add('direct_decode_instruction', 'medium', 'Text instructs direct decoding of an embedded field.');
  }

  return findings;
}

export function auditChallengeRecord(input: {
  slug: string;
  title: string;
  category: string;
  description: string;
  hintsJson?: string[] | null;
  attachmentContent?: string | null;
  knownFlag?: string | null;
  forbiddenSecrets?: string[];
}): ChallengeAuditResult {
  const findings: FlagExposureFinding[] = [
    ...scanTextForFlagExposure({
      field: 'description',
      text: input.description,
      knownFlag: input.knownFlag,
      forbiddenSecrets: input.forbiddenSecrets,
      allowFormatPlaceholder: true,
    }),
    ...scanTextForFlagExposure({
      field: 'hints',
      text: JSON.stringify(input.hintsJson || []),
      knownFlag: input.knownFlag,
      forbiddenSecrets: input.forbiddenSecrets,
      allowFormatPlaceholder: true,
    }),
    ...scanTextForFlagExposure({
      field: 'attachment',
      text: input.attachmentContent || '',
      knownFlag: input.knownFlag,
      forbiddenSecrets: input.forbiddenSecrets,
    }),
  ];

  const severity: ExposureSeverity = findings.some((f) => f.severity === 'critical')
    ? 'critical'
    : findings.some((f) => f.severity === 'high')
      ? 'high'
      : findings.some((f) => f.severity === 'medium')
        ? 'medium'
        : 'clean';

  return {
    slug: input.slug,
    title: input.title,
    category: input.category,
    severity,
    findings,
    safeToPublish: severity === 'clean',
  };
}

/**
 * Unified pre-publish security gate for Admin/AI-assisted challenge creation,
 * updates, and authoring definitions. Rejects exposed plaintext or reversibly
 * encoded flags in descriptions, hints, hint ladders, attachments, or public
 * stage prompts, as well as explicit stage-prompt answer leakage.
 */
export function validateChallengePublishSecurity(input: {
  slug: string;
  title: string;
  category: string;
  description: string;
  hintsJson?: string[] | null;
  hintLadderJson?: Record<string, unknown> | null;
  attachmentContent?: string | null;
  stages?: Array<{
    id?: string;
    title?: string;
    objective?: string;
    requiredAction?: string;
    dependsOnStageId?: string | null;
  }> | null;
  knownFlag?: string | null;
  forbiddenSecrets?: string[];
}): ChallengeAuditResult {
  const base = auditChallengeRecord({
    slug: input.slug,
    title: input.title,
    category: input.category,
    description: input.description,
    hintsJson: input.hintsJson,
    attachmentContent: input.attachmentContent,
    knownFlag: input.knownFlag,
    forbiddenSecrets: input.forbiddenSecrets,
  });

  const extra: FlagExposureFinding[] = [];
  if (input.hintLadderJson && Object.keys(input.hintLadderJson).length > 0) {
    extra.push(
      ...scanTextForFlagExposure({
        field: 'hints',
        text: JSON.stringify(input.hintLadderJson),
        knownFlag: input.knownFlag,
        forbiddenSecrets: input.forbiddenSecrets,
        allowFormatPlaceholder: true,
      }),
    );
  }

  if (Array.isArray(input.stages) && input.stages.length > 0) {
    const publicStageText = input.stages
      .map((s) => [s.title || '', s.objective || '', s.requiredAction || ''].join(' '))
      .join('\n');
    extra.push(
      ...scanTextForFlagExposure({
        field: 'stages',
        text: publicStageText,
        knownFlag: input.knownFlag,
        forbiddenSecrets: input.forbiddenSecrets,
        allowFormatPlaceholder: true,
      }),
    );
    if (/\(\s*submit:\s*[a-z0-9_]+\s+or\s+[a-z0-9_]+\s*\)|\([a-z]+(?:\s+[a-z]+){1,4}\s+style\s+identifier\)/i.test(publicStageText)) {
      extra.push({
        field: 'stages',
        kind: 'stage_prompt_answer_leak',
        severity: 'high',
        detail: 'Stage prompt appears to disclose the exact expected answer token.',
      });
    }
  }

  const findings = [...base.findings, ...extra];
  const severity: ExposureSeverity = findings.some((f) => f.severity === 'critical')
    ? 'critical'
    : findings.some((f) => f.severity === 'high')
      ? 'high'
      : findings.some((f) => f.severity === 'medium')
        ? 'medium'
        : 'clean';

  return {
    slug: input.slug,
    title: input.title,
    category: input.category,
    severity,
    findings,
    safeToPublish: severity === 'clean',
  };
}

