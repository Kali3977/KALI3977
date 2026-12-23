import test from 'node:test';
import assert from 'node:assert/strict';
import { auditChallengeRecord, scanTextForFlagExposure } from './ctf-flag-audit.ts';

const SAMPLE_FLAG = 'KALI3977{test_audit_secret_42}';

test('detects plaintext, exact, inner token, and reversed flags', () => {
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `debug=${SAMPLE_FLAG}` }).some((f) => f.kind === 'plaintext_flag_pattern'),
    true,
  );
  assert.equal(
    scanTextForFlagExposure({
      field: 'attachment',
      text: SAMPLE_FLAG.split('').reverse().join(''),
      knownFlag: SAMPLE_FLAG,
    }).some((f) => f.kind === 'reversed_flag'),
    true,
  );
  assert.equal(
    scanTextForFlagExposure({
      field: 'description',
      text: 'token=test_audit_secret_42',
      knownFlag: SAMPLE_FLAG,
    }).some((f) => f.kind === 'plaintext_inner_token'),
    true,
  );
});

test('detects hex, YARA spaced-hex, single-byte XOR, Base64, UTF-16LE, Base64->Hex, JWT, Caesar, and binary ASCII', () => {
  const hex = Buffer.from(SAMPLE_FLAG, 'utf8').toString('hex');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `payload=${hex}` }).some((f) => f.kind === 'hex_encoded_flag'),
    true,
  );

  const spacedHex = hex.match(/../g)!.join(' ');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `{ ${spacedHex} }` }).some((f) => f.kind === 'spaced_hex_encoded_flag'),
    true,
  );

  const xoredHex = Buffer.from(Array.from(Buffer.from(SAMPLE_FLAG, 'utf8')).map((b) => b ^ 0x42)).toString('hex');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `blob=${xoredHex}` }).some((f) => f.kind === 'xor_single_byte_flag'),
    true,
  );

  const b64 = Buffer.from(SAMPLE_FLAG, 'utf8').toString('base64');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `X-Debug: ${b64}` }).some((f) => f.kind === 'base64_encoded_flag'),
    true,
  );

  const b64u16 = Buffer.from(`Write-Output "${SAMPLE_FLAG}"`, 'utf16le').toString('base64');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `powershell -Enc ${b64u16}` }).some((f) => f.kind === 'base64_utf16le_flag'),
    true,
  );

  const b64Hex = Buffer.from(hex, 'utf8').toString('base64');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `nested=${b64Hex}` }).some((f) => f.kind === 'base64_then_hex_flag'),
    true,
  );

  const jwtHdr = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
  const jwtBody = Buffer.from(JSON.stringify({ sub: 'user', note: SAMPLE_FLAG })).toString('base64url');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: `${jwtHdr}.${jwtBody}.` }).some((f) => f.kind === 'jwt_payload_flag'),
    true,
  );

  const rot13 = SAMPLE_FLAG.replace(/[a-zA-Z]/g, (ch) => {
    const base = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + 13) % 26) + base);
  });
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: rot13 }).some((f) => f.kind === 'caesar_shifted_flag'),
    true,
  );

  const binary = Array.from(Buffer.from(SAMPLE_FLAG, 'utf8'))
    .map((b) => b.toString(2).padStart(8, '0'))
    .join(' ');
  assert.equal(
    scanTextForFlagExposure({ field: 'attachment', text: binary }).some((f) => f.kind === 'binary_ascii_flag'),
    true,
  );
});

test('detects suspicious legacy encoded field names and allows clean format placeholder', () => {
  const legacy = auditChallengeRecord({
    slug: 'legacy-test',
    title: 'Legacy',
    category: 'Cloud',
    description: 'Audit policy format KALI3977{...}.',
    hintsJson: ['Inspect seccomp_hex carefully.'],
    attachmentContent: '{"defaultAction":"SCMP_ACT_ALLOW"}',
  });
  assert.equal(legacy.safeToPublish, false);
  assert.equal(legacy.severity, 'high');

  const clean = auditChallengeRecord({
    slug: 'clean-test',
    title: 'Clean',
    category: 'Cloud',
    description: 'Submit runtime proof in format KALI3977{...} after verifying all stages.',
    hintsJson: ['Launch your dynamic instance first.'],
    attachmentContent: '{"defaultAction":"SCMP_ACT_ALLOW"}',
    knownFlag: SAMPLE_FLAG,
  });
  assert.equal(clean.safeToPublish, true);
  assert.equal(clean.severity, 'clean');
  assert.equal(clean.findings.length, 0);
});
