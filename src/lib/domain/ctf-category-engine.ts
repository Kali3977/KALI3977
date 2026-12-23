import crypto from 'node:crypto';
import type { ChallengeStageSpec, MasteryQuestionSpec, PostChallengeLearningBreakdown } from './ctf-dynamic-engine.ts';
import { CHALLENGE_DOMAIN_SPECS } from './ctf-challenge-specs.ts';

/**
 * Category-Specific Dynamic Investigation Engine for Standard CTF Challenges.
 *
 * Security invariants:
 *  - ZERO authoritative flags, ZERO encoded flags (Base64/Hex/XOR/ROT/Binary/URL), and ZERO
 *    flag-generation secrets are ever embedded in downloadable artifacts, hints, or prompts.
 *  - Every player receives unique, deterministic, realistic investigation evidence tailored
 *    to the exact challenge slug via CHALLENGE_DOMAIN_SPECS (all 79 standard challenges).
 *  - Artifacts avoid giveaway labels (no "ANOMALOUS", "hidden=true", "non_compliant", etc.)
 *    so players must correlate real protocol, memory, log, or cryptographic telemetry.
 *  - Cryptography challenges (XOR, Caesar, GCM nonce reuse, RSA e=3) generate genuine
 *    per-instance cryptographic inputs whose recovered token unlocks the runtime flag server-side.
 *  - Each challenge requires 3 dependent server-verified stages:
 *      Stage 1: Isolate the target record/indicator by correlating baseline vs target telemetry.
 *      Stage 2: Identify the root-cause defect / vulnerability / protocol weakness.
 *      Stage 3: Submit the concrete technical remediation or recovered cryptographic proof.
 *  - Runtime flags (`KALI3977{dyn_...}`) are derived server-side ONLY after all stages pass.
 */

export interface CategoryCryptoProof {
  kind: 'xor' | 'caesar' | 'gcm' | 'rsa';
  expectedPlaintext: string;
  formatHint: string;
}

export interface CategoryScenario {
  challengeSlug: string;
  category: string;
  domain: string;
  instanceLabel: string;
  indicatorValue: string;
  indicatorLabel: string;
  rootCauseAnswer: string;
  rootCauseAliases?: string[];
  rootCausePrompt: string;
  remediationAnswer: string;
  remediationAliases?: string[];
  remediationPrompt: string;
  artifactFilename: string;
  artifactContent: string;
  artifactContentType: string;
  variantSummary: string;
  /** Optional RSA small-e genuine math parameter (never leaks `m`) */
  rsaParams?: { e: number; nHex: string; cDecimal: string; expectedPlaintext: string };
  /** Optional genuine per-instance crypto proof specification (never shipped in artifacts) */
  cryptoProof?: CategoryCryptoProof;
}

function uint(seed: string, label: string): number {
  return crypto.createHash('sha256').update(`cat:${seed}:${label}`, 'utf8').digest().readUInt32BE(0);
}

function pick<T>(arr: readonly T[], seed: string, label: string): T {
  return arr[uint(seed, label) % arr.length];
}

function shortHex(seed: string, label: string, len = 6): string {
  return crypto.createHash('sha256').update(`hx:${seed}:${label}`, 'utf8').digest('hex').slice(0, len);
}

function caesarEncrypt(text: string, shift: number): string {
  const s = ((shift % 26) + 26) % 26;
  return text.replace(/[A-Za-z]/g, (ch) => {
    const base = ch >= 'a' && ch <= 'z' ? 97 : 65;
    return String.fromCharCode(((ch.charCodeAt(0) - base + s) % 26) + base);
  });
}

function xorHex(text: string, keyByte: number): string {
  const buf = Buffer.from(text, 'utf8');
  const out = Buffer.alloc(buf.length);
  for (let i = 0; i < buf.length; i += 1) {
    out[i] = buf[i] ^ (keyByte & 0xff);
  }
  return out.toString('hex');
}

function normalizeDomain(category: string, slug: string): string {
  const spec = CHALLENGE_DOMAIN_SPECS[slug];
  if (spec) return spec.domain;
  const c = (category || '').toLowerCase();
  const s = (slug || '').toLowerCase();
  if (s === 'crypto-rsa-small-e') return 'crypto_rsa';
  if (s === 'crypto-xor-beacon') return 'crypto_xor';
  if (s === 'crypto-caesar-shift') return 'crypto_caesar';
  if (s === 'crypto-gcm-nonce-reuse') return 'crypto_gcm';
  if (s === 'api-oauth-pkce-state') return 'oauth';
  if (c.includes('web') || s.startsWith('web-')) return 'web';
  if (c.includes('api') || s.startsWith('api-')) return 'api';
  if (c.includes('cloud') || s.startsWith('cloud-')) return 'cloud';
  if (c.includes('forensic') || c.includes('dfir') || s.startsWith('dfir-') || s.startsWith('forensics-')) return 'forensics';
  if (c.includes('crypto') || s.startsWith('crypto-')) return 'crypto';
  if (c.includes('reverse') || s.startsWith('re-')) return 'reverse';
  if (c.includes('binary') || c.includes('pwn') || s.startsWith('pwn-')) return 'pwn';
  if (c.includes('stego') || s.startsWith('stego-')) return 'stego';
  if (c.includes('linux') || s.startsWith('linux-')) return 'linux';
  if (c.includes('window') || s.startsWith('win-')) return 'windows';
  if (c.includes('network') || s.startsWith('net-')) return 'network';
  if (c.includes('malware') || s.startsWith('mal-')) return 'malware';
  if (c.includes('osint') || s.startsWith('osint-')) return 'osint';
  return 'misc';
}

const TENANTS = ['northstar', 'meridian', 'aurora', 'cobalt', 'vector', 'solstice'];
const HOSTS = ['edge-01', 'gw-02', 'app-03', 'db-04', 'worker-05', 'bastion-06'];

/**
 * Generates a realistic, unique per-player scenario containing ONLY legitimate
 * technical evidence — never a flag, encoded flag, or secret seed.
 */
export function buildCategoryScenario(params: {
  seed: string;
  slug: string;
  title: string;
  category: string;
  attachmentName?: string | null;
}): CategoryScenario {
  const { seed, slug, title, category } = params;
  const spec = CHALLENGE_DOMAIN_SPECS[slug];
  const domain = normalizeDomain(category, slug);
  const tenant = pick(TENANTS, seed, 'tenant');
  const host = `${pick(HOSTS, seed, 'host')}.${tenant}.internal`;
  const tag = shortHex(seed, 'tag', 6);
  const tagUpper = tag.toUpperCase();
  const ip = `198.51.${10 + (uint(seed, 'o3') % 200)}.${20 + (uint(seed, 'o4') % 200)}`;
  const decoyIp = `203.0.113.${10 + (uint(seed, 'do4') % 200)}`;
  const port = 8000 + (uint(seed, 'port') % 900);
  const file = params.attachmentName || `${slug}.log`;
  const ct = file.endsWith('.json') ? 'application/json' : 'text/plain';

  const rootCauseAnswer = spec?.rootCauseAnswer || 'security_control_gap';
  const rootCauseAliases = spec?.rootCauseAliases;
  const rootCausePrompt =
    spec?.rootCausePrompt ||
    'Diagnose the primary technical weakness demonstrated by the target telemetry record.';
  const remediationAnswer = spec?.remediationAnswer || 'enforce_least_privilege';
  const remediationAliases = spec?.remediationAliases;
  const remediationPrompt =
    spec?.remediationPrompt ||
    'Submit the concrete server-side defensive control (snake_case) that eliminates this issue.';

  // 1. Genuine Single-Byte XOR Beacon (key never stored in artifact)
  if (domain === 'crypto_xor') {
    const expectedPlaintext = `BEACON-${tagUpper}`;
    // Choose a non-trivial byte key in 0x1b..0xfe avoiding 0x20 (space) and 0x7f
    const rawKey = 0x1b + (uint(seed, 'xor_key') % 220);
    const keyByte = rawKey === 0x20 || rawKey === 0x7f ? rawKey + 1 : rawKey;
    const cipherHex = xorHex(expectedPlaintext, keyByte);
    const decoyNonce = shortHex(seed, 'xn1', 24);
    const decoyCipher = shortHex(seed, 'xc1', 26);
    const lines = [
      `# KALI3977 Beacon Transport Capture — ${title}`,
      `# Compare transport framing and cipher metadata across telemetry frames.`,
      `frame_id=BCN-${shortHex(seed, 'xd1')} host=${host} mode=AES-256-GCM nonce=${decoyNonce} tag=${shortHex(seed, 'xt1', 16)} payload=${decoyCipher}`,
      `frame_id=BCN-${tagUpper} host=${host} mode=XOR-1B payload_hex=${cipherHex} encoding=hex`,
      `frame_id=BCN-${shortHex(seed, 'xd2')} host=${host} mode=AES-256-GCM nonce=${shortHex(seed, 'xn2', 24)} tag=${shortHex(seed, 'xt2', 16)} payload=${shortHex(seed, 'xc2', 26)}`,
    ];
    return {
      challengeSlug: slug,
      category,
      domain,
      instanceLabel: `Beacon frame BCN-${tagUpper}`,
      indicatorValue: `BCN-${tagUpper}`,
      indicatorLabel: 'weak-cipher frame ID',
      rootCauseAnswer,
      rootCauseAliases,
      rootCausePrompt,
      remediationAnswer: expectedPlaintext,
      remediationPrompt,
      artifactFilename: file,
      artifactContent: lines.join('\n'),
      artifactContentType: 'text/plain',
      variantSummary: `Host ${host} · Single-byte XOR frame BCN-${tagUpper}`,
      cryptoProof: {
        kind: 'xor',
        expectedPlaintext,
        formatHint: 'BEACON-XXXXXX',
      },
    };
  }

  // 2. Genuine Caesar Rotation Capture (shift never stored in artifact)
  if (domain === 'crypto_caesar') {
    const expectedPlaintext = `SHIFT-${tagUpper}`;
    const shift = 3 + (uint(seed, 'caesar_shift') % 21); // 3..23
    const rotated = caesarEncrypt(expectedPlaintext, shift);
    const lines = [
      `# KALI3977 Telemetry Cipher Capture — ${title}`,
      `# Inspect the cipher suite and payload structure across captured messages.`,
      `msg_id=SHF-${shortHex(seed, 'cd1')} cipher=ChaCha20-Poly1305 ct_hex=${shortHex(seed, 'cc1', 32)}`,
      `msg_id=SHF-${tagUpper} cipher=alpha_rot ct_text=${rotated}`,
      `msg_id=SHF-${shortHex(seed, 'cd2')} cipher=AES-256-GCM ct_hex=${shortHex(seed, 'cc2', 32)}`,
    ];
    return {
      challengeSlug: slug,
      category,
      domain,
      instanceLabel: `Message SHF-${tagUpper}`,
      indicatorValue: `SHF-${tagUpper}`,
      indicatorLabel: 'classical-cipher message ID',
      rootCauseAnswer,
      rootCauseAliases,
      rootCausePrompt,
      remediationAnswer: expectedPlaintext,
      remediationPrompt,
      artifactFilename: file,
      artifactContent: lines.join('\n'),
      artifactContentType: 'text/plain',
      variantSummary: `Tenant ${tenant} · Rotated capture SHF-${tagUpper}`,
      cryptoProof: {
        kind: 'caesar',
        expectedPlaintext,
        formatHint: 'SHIFT-XXXXXX',
      },
    };
  }

  // 3. Genuine AES-GCM Two-Time-Pad (Nonce Reuse) Recovery
  if (domain === 'crypto_gcm') {
    const expectedPlaintext = `GCM-${tagUpper}`; // length 10
    const knownPlaintext1 = `HDR-${shortHex(seed, 'g_hdr', 6).toUpperCase()}`; // length 10
    const nonceHex = shortHex(seed, 'g_nonce', 24); // 96-bit nonce (24 hex chars)
    const keystream = crypto.createHash('sha256').update(`ks:${seed}:${nonceHex}`, 'utf8').digest();
    const p1 = Buffer.from(knownPlaintext1, 'utf8');
    const p2 = Buffer.from(expectedPlaintext, 'utf8');
    const c1 = Buffer.alloc(p1.length);
    const c2 = Buffer.alloc(p2.length);
    for (let i = 0; i < p1.length; i += 1) {
      c1[i] = p1[i] ^ keystream[i];
      c2[i] = p2[i] ^ keystream[i];
    }
    const doc = {
      service: `${tenant}-kms-edge`,
      note: 'Review the captured AEAD transport records below for nonce uniqueness violations.',
      records: [
        {
          id: `rec-${shortHex(seed, 'gd1')}`,
          cipher: 'AES-256-GCM',
          nonce_hex: shortHex(seed, 'g_dn1', 24),
          ciphertext_hex: shortHex(seed, 'g_dc1', 20),
          known_plaintext: null,
        },
        {
          id: `rec-${shortHex(seed, 'g1')}`,
          cipher: 'AES-256-GCM',
          nonce_hex: nonceHex,
          ciphertext_hex: c1.toString('hex'),
          known_plaintext: knownPlaintext1,
        },
        {
          id: `rec-${tag}`,
          cipher: 'AES-256-GCM',
          nonce_hex: nonceHex,
          ciphertext_hex: c2.toString('hex'),
          known_plaintext: null,
        },
        {
          id: `rec-${shortHex(seed, 'gd2')}`,
          cipher: 'AES-256-GCM',
          nonce_hex: shortHex(seed, 'g_dn2', 24),
          ciphertext_hex: shortHex(seed, 'g_dc2', 20),
          known_plaintext: null,
        },
      ],
    };
    return {
      challengeSlug: slug,
      category,
      domain,
      instanceLabel: `Reused nonce ${nonceHex.slice(0, 12)}…`,
      indicatorValue: nonceHex,
      indicatorLabel: 'reused 96-bit nonce_hex value',
      rootCauseAnswer,
      rootCauseAliases,
      rootCausePrompt,
      remediationAnswer: expectedPlaintext,
      remediationPrompt,
      artifactFilename: file,
      artifactContent: JSON.stringify(doc, null, 2),
      artifactContentType: 'application/json',
      variantSummary: `KMS ${tenant}-kms-edge · Shared 96-bit nonce capture`,
      cryptoProof: {
        kind: 'gcm',
        expectedPlaintext,
        formatHint: 'GCM-XXXXXX',
      },
    };
  }

  // 4. Genuine Small-Exponent Textbook RSA (e=3, m^3 < n)
  if (domain === 'crypto_rsa') {
    const expectedPlaintext = `RSA-${tagUpper}`;
    const tokenBytes = Buffer.from(expectedPlaintext, 'utf8');
    const m = BigInt(`0x${tokenBytes.toString('hex')}`);
    const c = m * m * m;
    const nHex = (c * 17n + 101n).toString(16);
    return {
      challengeSlug: slug,
      category,
      domain,
      instanceLabel: `Unpadded RSA capture (${tag})`,
      indicatorValue: 'e=3',
      indicatorLabel: 'public exponent parameter',
      rootCauseAnswer,
      rootCauseAliases,
      rootCausePrompt,
      remediationAnswer: expectedPlaintext,
      remediationPrompt,
      artifactFilename: file,
      artifactContent: [
        `# KALI3977 RSA Key-Transport Audit Capture — ${title}`,
        `# Inspect exponent, modulus scale, ciphertext, and padding settings.`,
        `e=3`,
        `n=0x${nHex}`,
        `c=${c.toString(10)}`,
        `padding=none`,
      ].join('\n'),
      artifactContentType: 'text/plain',
      variantSummary: `Tenant ${tenant} · Textbook RSA e=3 capture`,
      rsaParams: { e: 3, nHex, cDecimal: c.toString(10), expectedPlaintext },
      cryptoProof: {
        kind: 'rsa',
        expectedPlaintext,
        formatHint: 'RSA-XXXXXX',
      },
    };
  }

  // 5. Realistic OAuth 2.1 PKCE + State Flow Trace
  if (domain === 'oauth') {
    const validState = shortHex(seed, 'oa_st1', 12);
    const badState = shortHex(seed, 'oa_st2', 12);
    const callbackState = shortHex(seed, 'oa_st3', 12);
    const doc = {
      service: `${tenant}-oauth-idp`,
      note: 'Audit the /authorize and /token exchanges below for RFC 7636 PKCE and CSRF state enforcement.',
      flows: [
        {
          flow_id: `oa-${shortHex(seed, 'od1')}`,
          authorize: {
            client_id: 'web-portal',
            response_type: 'code',
            state: validState,
            code_challenge: shortHex(seed, 'cc_val', 43),
            code_challenge_method: 'S256',
          },
          callback: { state_received: validState, code: `ac_${shortHex(seed, 'ac1', 8)}` },
          token_exchange: { status: 200, code_verifier_present: true, redirect_uri_exact_match: true },
        },
        {
          flow_id: `oa-${tag}`,
          authorize: {
            client_id: 'mobile-spa',
            response_type: 'code',
            state: badState,
            code_challenge: null,
            code_challenge_method: null,
          },
          callback: { state_received: callbackState, code: `ac_${shortHex(seed, 'ac2', 8)}` },
          token_exchange: { status: 200, code_verifier_present: false, redirect_uri_exact_match: false },
        },
      ],
    };
    return {
      challengeSlug: slug,
      category,
      domain,
      instanceLabel: `OAuth flow oa-${tag}`,
      indicatorValue: `oa-${tag}`,
      indicatorLabel: 'vulnerable OAuth flow_id',
      rootCauseAnswer,
      rootCauseAliases,
      rootCausePrompt,
      remediationAnswer,
      remediationAliases,
      remediationPrompt,
      artifactFilename: file,
      artifactContent: JSON.stringify(doc, null, 2),
      artifactContentType: 'application/json',
      variantSummary: `IdP ${tenant}-oauth-idp · 2 authorization-code flows`,
    };
  }

  switch (domain) {
    case 'web': {
      const header = pick(['X-Forwarded-For', 'X-Original-URL', 'X-Rewrite-URL', 'X-Host-Override'], seed, 'hdr');
      const endpoint = pick(['/admin/export', '/internal/billing', '/api/staff/audit', '/ops/impersonate'], seed, 'ep');
      const lines = [
        `# KALI3977 HTTP Edge Telemetry — ${title}`,
        `2026-12-18T08:11:04Z host=${host} src=${decoyIp} method=GET path=/health status=200 hdr=none req=r-${shortHex(seed, 'd1')}`,
        `2026-12-18T08:11:42Z host=${host} src=${decoyIp} method=GET path=/static/app.js status=200 hdr=none req=r-${shortHex(seed, 'd3')}`,
        `2026-12-18T08:12:19Z host=${host} src=${ip} method=GET path=${endpoint} status=200 hdr=${header}:127.0.0.1 req=r-${tag}`,
        `2026-12-18T08:12:20Z host=${host} src=${ip} method=GET path=${endpoint} status=403 hdr=none req=r-${shortHex(seed, 'd2')}`,
        `2026-12-18T08:12:55Z host=${host} src=10.10.0.4 method=GET path=/metrics status=200 hdr=none req=r-${shortHex(seed, 'd4')}`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `${host} · ${endpoint}`,
        indicatorValue: `r-${tag}`,
        indicatorLabel: 'suspicious HTTP request ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: ct,
        variantSummary: `Host ${host} · Endpoint ${endpoint} · 5 HTTP traces`,
      };
    }

    case 'api': {
      const route = pick(['/api/v2/invoices/9941', '/api/v2/users/1042/profile', '/api/v2/graphql', '/api/v2/accounts/role'], seed, 'rt');
      const actor = `acct_${tag}`;
      const doc = {
        service: `${tenant}-api-gateway`,
        events: [
          { reqId: `api-${shortHex(seed, 'a1')}`, route: '/api/v2/health', caller: 'monitor', role: 'svc', status: 200, bytes: 42 },
          { reqId: `api-${shortHex(seed, 'a3')}`, route: '/api/v2/invoices/1002', caller: 'acct_owner', role: 'user', ownerId: 'acct_owner', status: 200, bytes: 418 },
          { reqId: `api-${tag}`, route, caller: actor, role: 'user', ownerId: 'acct_other', srcIp: ip, status: 200, bytes: 1940 },
          { reqId: `api-${shortHex(seed, 'a2')}`, route: '/api/v2/docs', caller: 'anon', role: 'guest', status: 404, bytes: 91 },
        ],
      };
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `${route} (${actor})`,
        indicatorValue: `api-${tag}`,
        indicatorLabel: 'unauthorized API request ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: JSON.stringify(doc, null, 2),
        artifactContentType: 'application/json',
        variantSummary: `Gateway ${tenant}-api-gateway · Route ${route}`,
      };
    }

    case 'cloud': {
      const resource = pick([`arn:aws:s3:::${tenant}-backups-${tag}`, `ns/${tenant}-prod/secret/db-${tag}`, `role/${tenant}-ci-${tag}`], seed, 'res');
      const doc = {
        account: tenant,
        auditId: `cld-${tag}`,
        policies: [
          {
            id: `pol-${shortHex(seed, 'c1')}`,
            resource: `arn:aws:s3:::${tenant}-logs-archive`,
            principal: `arn:aws:iam::${tenant}:role/log-writer`,
            actions: ['s3:PutObject'],
            blockPublicAccess: true,
            imdsTokens: 'required',
          },
          {
            id: `pol-${tag}`,
            resource,
            principal: '*',
            actions: ['s3:GetObject', 'iam:PassRole', 'secrets:GetSecretValue'],
            blockPublicAccess: false,
            imdsTokens: 'optional',
          },
          {
            id: `pol-${shortHex(seed, 'c2')}`,
            resource: `ns/${tenant}-staging/configmap/app`,
            principal: `sa/${tenant}-staging/web`,
            actions: ['get'],
            blockPublicAccess: true,
            imdsTokens: 'required',
          },
        ],
      };
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: resource,
        indicatorValue: `pol-${tag}`,
        indicatorLabel: 'overprivileged policy ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: JSON.stringify(doc, null, 2),
        artifactContentType: 'application/json',
        variantSummary: `Cloud account ${tenant} · Policy snapshot cld-${tag}`,
      };
    }

    case 'forensics': {
      const pid = 4100 + (uint(seed, 'pid') % 3900);
      const proc = pick(['svch0st.exe', 'kworker_upd', 'chrony_helper', 'systemd_sync'], seed, 'proc');
      const lines = [
        `# KALI3977 Memory & Timeline Extract — ${title}`,
        `2026-12-18T03:09:11Z host=${host} view=pslist pid=4 proc=System ppid=0 ref=DFIR-${shortHex(seed, 'fd1')}`,
        `2026-12-18T03:09:12Z host=${host} view=pslist pid=904 proc=svchost.exe ppid=512 ref=DFIR-${shortHex(seed, 'fd2')}`,
        `2026-12-18T03:14:44Z host=${host} view=psscan pid=${pid} proc=${proc} ppid=0 actor=${ip} ref=DFIR-${tag}`,
        `2026-12-18T03:15:02Z host=${host} view=pslist pid=1188 proc=explorer.exe ppid=904 ref=DFIR-${shortHex(seed, 'fd3')}`,
        `2026-12-18T03:15:05Z host=${host} view=psscan pid=904 proc=svchost.exe ppid=512 ref=DFIR-${shortHex(seed, 'fd2')}`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `PID ${pid} (${proc})`,
        indicatorValue: `DFIR-${tag}`,
        indicatorLabel: 'unlinked-entry correlation ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Host ${host} · Case DFIR-${tag} · PID ${pid}`,
      };
    }

    case 'linux': {
      const bin = pick(['/usr/local/bin/diag_helper', '/opt/agent/runner_ctl', '/usr/bin/backup_wrap'], seed, 'bin');
      const lines = [
        `# KALI3977 Host Privilege Snapshot — ${title}`,
        `host=${host} snapshot=LNX-${tag}`,
        `entry=LNX-${shortHex(seed, 'ld1')} path=/usr/bin/passwd mode=4755 caps=none owner=root:root pkg=core`,
        `entry=LNX-${shortHex(seed, 'ld2')} path=/usr/sbin/sshd PermitRootLogin=no PasswordAuthentication=no`,
        `entry=LNX-${tag} path=${bin} mode=4755 caps=cap_setuid+ep owner=root:root auid=1001 pkg=untracked`,
        `entry=LNX-${shortHex(seed, 'ld3')} path=/usr/bin/ping mode=0755 caps=cap_net_raw+ep owner=root:root pkg=iputils`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `${bin} (LNX-${tag})`,
        indicatorValue: `LNX-${tag}`,
        indicatorLabel: 'unexpected privilege entry ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Host ${host} · Entry LNX-${tag}`,
      };
    }

    case 'windows': {
      const acct = `svc_${tenant}_${tag.slice(0, 4)}`;
      const lines = [
        `# KALI3977 Windows/AD Event Export — ${title}`,
        `EventTime=2026-12-18T05:22:01Z Host=${host} EventID=4624 Account=health_svc SrcIP=${decoyIp} EncType=0x12 Correlation=WIN-${shortHex(seed, 'wd1')}`,
        `EventTime=2026-12-18T05:23:14Z Host=${host} EventID=4769 Account=web_svc SrcIP=${decoyIp} EncType=0x12 Correlation=WIN-${shortHex(seed, 'wd2')}`,
        `EventTime=2026-12-18T05:24:17Z Host=${host} EventID=4769 Account=${acct} SrcIP=${ip} EncType=0x17 Correlation=WIN-${tag}`,
        `EventTime=2026-12-18T05:25:00Z Host=${host} EventID=4634 Account=health_svc SrcIP=${decoyIp} EncType=0x12 Correlation=WIN-${shortHex(seed, 'wd3')}`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `${acct} (WIN-${tag})`,
        indicatorValue: `WIN-${tag}`,
        indicatorLabel: 'downgraded-ticket correlation ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Host ${host} · Event Correlation WIN-${tag}`,
      };
    }

    case 'network': {
      const entropyLabel = `${shortHex(seed, 'nt1', 16)}${shortHex(seed, 'nt2', 16)}`;
      const domainName = `${entropyLabel}.${tenant}.example`;
      const lines = [
        `# KALI3977 Flow & DNS Capture Summary — ${title}`,
        `ts,src,dst,proto,port,qtype,query_or_route,bytes,flow_id`,
        `2026-12-18T11:01:02Z,${decoyIp},10.0.0.53,DNS,53,A,www.${tenant}.example,68,NET-${shortHex(seed, 'nd1')}`,
        `2026-12-18T11:01:30Z,${decoyIp},10.0.0.${port % 250},TCP,${port},-,healthcheck,120,NET-${shortHex(seed, 'nd2')}`,
        `2026-12-18T11:02:19Z,${ip},10.0.0.53,DNS,53,TXT,${domainName},1480,NET-${tag}`,
        `2026-12-18T11:02:45Z,${decoyIp},10.0.0.53,DNS,53,AAAA,cdn.${tenant}.example,84,NET-${shortHex(seed, 'nd3')}`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `Flow NET-${tag}`,
        indicatorValue: `NET-${tag}`,
        indicatorLabel: 'outlier network flow_id',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Src ${ip} · Flow NET-${tag}`,
      };
    }

    case 'malware': {
      const sample = `sample_${tag}.bin`;
      const lines = [
        `# KALI3977 Static & Behavioral Triage Output — ${title}`,
        `sample=${sample}`,
        `item=MAL-${shortHex(seed, 'md1')} section=.text entropy=6.08 perm=RX imports=strlen,memcpy`,
        `item=MAL-${shortHex(seed, 'md2')} section=.rodata entropy=4.71 perm=R imports=none`,
        `item=MAL-${tag} section=.rsrc entropy=7.94 perm=RWX imports=VirtualAllocEx,WriteProcessMemory api_delay=Sleep(600000ms)`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `${sample} (MAL-${tag})`,
        indicatorValue: `MAL-${tag}`,
        indicatorLabel: 'suspicious section triage ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Sample ${sample} · Entropy 7.94`,
      };
    }

    case 'reverse':
    case 'pwn': {
      const sym = `check_${tag}`;
      const lines = [
        `// KALI3977 Binary Disassembly & Checksec Summary — ${title}`,
        `ref=BIN-${shortHex(seed, 'bd1')} sym=main relro=FULL canary=ENABLED pie=ENABLED nx=ENABLED`,
        `ref=BIN-${tag} sym=${sym} relro=PARTIAL canary=DISABLED pie=DISABLED nx=ENABLED`,
        `0x00401120 <+${sym}>: push rbp`,
        `0x00401124 <+${sym}+4>: mov rbp, rsp`,
        `0x0040112f <+${sym}+15>: call input_handler`,
        `0x00401140 <+${sym}+32>: ret`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `${sym}() (BIN-${tag})`,
        indicatorValue: `BIN-${tag}`,
        indicatorLabel: 'unhardened symbol reference ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Symbol ${sym}() · Ref BIN-${tag}`,
      };
    }

    case 'stego': {
      const lines = [
        `# KALI3977 Media Chunk & Metadata Inventory — ${title}`,
        `host=${host} container=image/png`,
        `chunk=STG-${shortHex(seed, 'sd1')} type=IHDR offset=0x0008 bytes=13 crc=ok`,
        `chunk=STG-${shortHex(seed, 'sd2')} type=IEND offset=0x04a0 bytes=0 crc=ok`,
        `chunk=STG-${tag} type=POST_EOF offset=0x04ac bytes=312 note=bytes_after_IEND`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `STG-${tag}`,
        indicatorValue: `STG-${tag}`,
        indicatorLabel: 'unexpected trailing-chunk ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Media inventory STG-${tag} · Post-EOF bytes`,
      };
    }

    case 'crypto': {
      const lines = [
        `# KALI3977 Cryptographic Configuration Inventory — ${title}`,
        `service=${tenant}-kms`,
        `profile=CRY-${shortHex(seed, 'crd1')} suite=TLS1.3_MLKEM768_X25519 mac=HMAC-SHA256 kdf=Argon2id(m=64MiB,t=3) retention_yrs=1`,
        `profile=CRY-${tag} suite=RSA2048_STATIC mac=SHA256(key||msg) kdf=SHA256(salt+pw) retention_yrs=15`,
        `profile=CRY-${shortHex(seed, 'crd2')} suite=AES-256-GCM nonce=csprng_96bit mac=GMAC retention_yrs=2`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `CRY-${tag}`,
        indicatorValue: `CRY-${tag}`,
        indicatorLabel: 'weak crypto profile ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `KMS ${tenant}-kms · Profile CRY-${tag}`,
      };
    }

    case 'osint': {
      const lines = [
        `# KALI3977 External Surface & DNS Records — ${title}`,
        `org=${tenant}.example`,
        `rec=OSI-${shortHex(seed, 'osd1')} name=www.${tenant}.example txt="v=spf1 -all" dmarc="p=reject"`,
        `rec=OSI-${tag} name=mail.${tenant}.example txt="v=spf1 +all" dmarc="none" robots_disallow="/internal-ops/"`,
        `rec=OSI-${shortHex(seed, 'osd2')} name=docs.${tenant}.example txt="v=spf1 include:_spf.${tenant}.example -all" dmarc="p=quarantine"`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `OSI-${tag}`,
        indicatorValue: `OSI-${tag}`,
        indicatorLabel: 'exposed external record ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Org ${tenant}.example · Record OSI-${tag}`,
      };
    }

    default: {
      const lines = [
        `# KALI3977 Boundary & Engineering Telemetry — ${title}`,
        `target=${tenant}-svc host=${host}`,
        `trace=MSC-${shortHex(seed, 'msd1')} auth_cmp=constant_time duration_us=412 input_boundary=isolated`,
        `trace=MSC-${tag} auth_cmp=short_circuit duration_us=1948 input_boundary=merged_context`,
        `trace=MSC-${shortHex(seed, 'msd2')} auth_cmp=constant_time duration_us=415 input_boundary=isolated`,
      ];
      return {
        challengeSlug: slug,
        category,
        domain,
        instanceLabel: `MSC-${tag}`,
        indicatorValue: `MSC-${tag}`,
        indicatorLabel: 'outlier boundary trace ID',
        rootCauseAnswer,
        rootCauseAliases,
        rootCausePrompt,
        remediationAnswer,
        remediationAliases,
        remediationPrompt,
        artifactFilename: file,
        artifactContent: lines.join('\n'),
        artifactContentType: 'text/plain',
        variantSummary: `Target ${tenant}-svc · Trace MSC-${tag}`,
      };
    }
  }
}

export function buildCategoryStages(scenario: CategoryScenario): ChallengeStageSpec[] {
  const proofHint = scenario.cryptoProof?.formatHint || scenario.rsaParams ? scenario.cryptoProof?.formatHint || 'RSA-XXXXXX' : null;
  return [
    {
      id: 'stage_1_indicator',
      order: 1,
      title: 'Stage 1 — Evidence Triage',
      objective: `Download or inspect your unique instance artifact (${scenario.artifactFilename}) and locate the exact ${scenario.indicatorLabel} by correlating the records.`,
      requiredAction: `Submit the exact ${scenario.indicatorLabel}`,
      dependsOnStageId: null,
      pointsWeight: 30,
      evidenceType: 'indicator',
    },
    {
      id: 'stage_2_root_cause',
      order: 2,
      title: 'Stage 2 — Root Cause Identification',
      objective: scenario.rootCausePrompt,
      requiredAction: 'Submit the technical defect identifier (snake_case)',
      dependsOnStageId: 'stage_1_indicator',
      pointsWeight: 35,
      evidenceType: 'root_cause',
    },
    {
      id: 'stage_3_remediation',
      order: 3,
      title: 'Stage 3 — Remediation / Proof Verification',
      objective: scenario.remediationPrompt,
      requiredAction: proofHint
        ? `Submit the recovered plaintext token (${proofHint})`
        : 'Submit the verified remediation identifier (snake_case)',
      dependsOnStageId: 'stage_2_root_cause',
      pointsWeight: 35,
      evidenceType: 'exploit_condition',
    },
  ];
}

function normalizeToken(val: string): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

export function verifyCategoryStageSubmission(params: {
  stageId: string;
  verifiedStageIds: Set<string>;
  submission: string;
  scenario: CategoryScenario;
}): { accepted: boolean; blockedByDependency: boolean; feedback: string } {
  const deps: Record<string, string | null> = {
    stage_1_indicator: null,
    stage_2_root_cause: 'stage_1_indicator',
    stage_3_remediation: 'stage_2_root_cause',
  };
  const needed = deps[params.stageId];
  if (needed && !params.verifiedStageIds.has(needed)) {
    return {
      accepted: false,
      blockedByDependency: true,
      feedback: `Complete stage "${needed}" first before submitting this stage.`,
    };
  }

  const raw = String(params.submission || '').trim();
  const norm = normalizeToken(raw);

  if (params.stageId === 'stage_1_indicator') {
    const ok = raw.toLowerCase() === params.scenario.indicatorValue.toLowerCase();
    return {
      accepted: ok,
      blockedByDependency: false,
      feedback: ok
        ? `Stage 1 verified: target ${params.scenario.indicatorLabel} confirmed.`
        : `Incorrect ${params.scenario.indicatorLabel}. Compare every entry in your personal instance artifact.`,
    };
  }

  if (params.stageId === 'stage_2_root_cause') {
    const allowed = new Set<string>([
      normalizeToken(params.scenario.rootCauseAnswer),
      ...(params.scenario.rootCauseAliases || []).map(normalizeToken),
    ]);
    const ok = allowed.has(norm);
    return {
      accepted: ok,
      blockedByDependency: false,
      feedback: ok
        ? 'Stage 2 verified: root cause defect confirmed.'
        : 'Not the matching defect identifier for this scenario. Use the Kali3977 CTF Guide for conceptual hints if needed.',
    };
  }

  if (params.stageId === 'stage_3_remediation') {
    if (params.scenario.cryptoProof) {
      const ok = raw.toUpperCase() === params.scenario.cryptoProof.expectedPlaintext.toUpperCase();
      return {
        accepted: ok,
        blockedByDependency: false,
        feedback: ok
          ? 'Stage 3 verified: cryptographic proof recovered! Runtime flag unlocked.'
          : `Incorrect plaintext token. Expected format: ${params.scenario.cryptoProof.formatHint}.`,
      };
    }
    if (params.scenario.rsaParams) {
      const ok = raw.toUpperCase() === params.scenario.rsaParams.expectedPlaintext.toUpperCase();
      return {
        accepted: ok,
        blockedByDependency: false,
        feedback: ok
          ? 'Stage 3 verified: exact integer cube root plaintext recovered! Runtime flag unlocked.'
          : 'Incorrect plaintext token. Compute the integer cube root of c (m^3 < n) and decode hex/bytes as ASCII.',
      };
    }
    const allowed = new Set<string>([
      normalizeToken(params.scenario.remediationAnswer),
      ...(params.scenario.remediationAliases || []).map(normalizeToken),
    ]);
    const ok = allowed.has(norm);
    return {
      accepted: ok,
      blockedByDependency: false,
      feedback: ok
        ? 'Stage 3 verified: defensive remediation control confirmed! Runtime flag unlocked.'
        : 'Incorrect remediation control. Review the vulnerability mechanism from Stage 2 and submit the matching server-side defense.',
    };
  }

  return {
    accepted: false,
    blockedByDependency: false,
    feedback: 'Unknown stage identifier.',
  };
}

export function buildCategoryMasteryQuestions(category: string, title: string): MasteryQuestionSpec[] {
  return [
    {
      id: 'm_root_cause',
      dimension: 'vulnerability',
      prompt: `Explain the core ${category} vulnerability or flaw demonstrated in "${title}" and how an attacker exploits it.`,
      expectedKeywords: ['attack', 'bypass', 'exploit', 'access', 'trust', 'input', 'policy', 'key', 'data', 'verify'],
      minLength: 40,
    },
    {
      id: 'm_mitigation',
      dimension: 'mitigation',
      prompt: 'Describe the server-side defensive control or architecture change that eliminates this issue permanently.',
      expectedKeywords: ['server', 'enforce', 'validate', 'least', 'privilege', 'allowlist', 'rotate', 'audit', 'secure', 'block'],
      minLength: 40,
    },
  ];
}

export function buildCategoryLearningBreakdown(
  category: string,
  title: string,
  explanationAfterSolve: string,
): PostChallengeLearningBreakdown {
  return {
    whatWasTested: `${category} investigation, anomaly correlation, root-cause diagnosis, and remediation design (${title}).`,
    vulnerabilityOrConcept: category,
    intendedSolutionSummary: explanationAfterSolve,
    keyEvidence: [
      'Per-instance anomalous correlation ID separated from baseline records',
      'Root-cause classification matching the observed defect',
      'Concrete server-side remediation control or verified cryptographic proof',
    ],
    commonMistakes: [
      'Reporting baseline decoy entries instead of correlating the anomalous event.',
      'Assuming client-side hiding or reversible encoding substitutes for server-side verification.',
    ],
    relevantTools: ['CLI inspection tools', 'Protocol/log parsers', 'Security policy auditors'],
    mitigationGuidance: explanationAfterSolve,
    furtherLearning: [`Kali3977 Academy & Books Library — ${category} track`],
  };
}
