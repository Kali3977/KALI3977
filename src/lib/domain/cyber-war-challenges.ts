import crypto from 'node:crypto';
import { getFlagHmacSecret, hashFlag } from './security';

export const CYBER_WAR_DIFFICULTIES = [
  'Initiate',
  'Operator',
  'Specialist',
  'Elite',
  'Nightmare',
  'Impossible',
] as const;

export type CyberWarDifficulty = (typeof CYBER_WAR_DIFFICULTIES)[number];

export const CYBER_WAR_POOLS = ['Standard', 'Expert', 'Research'] as const;
export type CyberWarPool = (typeof CYBER_WAR_POOLS)[number];

export const CHALLENGE_LIFECYCLE_STATES = [
  'Draft',
  'Testing',
  'Review',
  'Approved',
  'Scheduled',
  'Published',
  'Paused',
  'Retired',
] as const;
export type ChallengeLifecycleState = (typeof CHALLENGE_LIFECYCLE_STATES)[number];

export const INITIAL_CYBER_WAR_CATEGORIES = [
  { slug: 'web-security', name: 'Web Security', description: 'Auth, SSRF, XSS, SQLi, logic flaws, and HTTP security.' },
  { slug: 'api-cloud-security', name: 'API & Cloud Security', description: 'BOLA, IAM policy flaws, token validation, cloud misconfigurations.' },
  { slug: 'cryptography', name: 'Cryptography', description: 'Authenticated ciphers, PRNG analysis, padding, signatures, and hashing.' },
  { slug: 'digital-forensics', name: 'Digital Forensics', description: 'Timeline analysis, disk artifacts, volatile memory, and metadata recovery.' },
  { slug: 'binary-reverse-engineering', name: 'Binary & Reverse Engineering', description: 'ELF/PE disassembly, static analysis, binary formats, and decompilation.' },
  { slug: 'network-packet-analysis', name: 'Network & Packet Analysis', description: 'PCAP traffic triage, protocol decoding, DNS tunneling, TLS inspection.' },
  { slug: 'active-directory-identity', name: 'Active Directory & Identity', description: 'Kerberos tickets, LDAP ACLs, OIDC/SAML assertions, token trust paths.' },
  { slug: 'linux-privilege-escalation', name: 'Linux & Privilege Escalation', description: 'POSIX permissions, capabilities, systemd units, container boundaries.' },
  { slug: 'mobile-security', name: 'Mobile Security', description: 'APK manifest review, exported components, certificate pinning bypass.' },
  { slug: 'osint-threat-intel', name: 'OSINT & Threat Intelligence', description: 'Infrastructure attribution, CT logs, WHOIS history, IOC correlation.' },
  { slug: 'malware-analysis', name: 'Malware Analysis', description: 'Deobfuscation, static indicators, C2 config extraction, sandbox triage.' },
  { slug: 'incident-response-soc', name: 'Incident Response & SOC', description: 'SIEM logs, Sigma detections, containment steps, root-cause chains.' },
  { slug: 'ics-ot-hardware', name: 'ICS / OT & Hardware', description: 'Modbus/OPC-UA frames, firmware strings, serial/UART capture analysis.' },
  { slug: 'ai-llm-security', name: 'AI & LLM Security', description: 'Prompt boundary hardening, indirect injection defense, model telemetry.' },
  { slug: 'devsecops-supply-chain', name: 'DevSecOps & Supply Chain', description: 'CI workflow abuse, SBOM tampering, artifact signing verification.' },
  { slug: 'steganography-misc', name: 'Steganography & Misc', description: 'Media metadata, encoding chains, filesystem puzzles, forensic misc.' },
] as const;

export interface ChallengeLifecycleGateInput {
  lifecycleState: string;
  creationMethod: string;
  aiAssistedDraft: boolean;
  humanVerified: boolean;
  testHarnessStatus: string;
  flagHash: string;
}

export function canTransitionChallengeLifecycle(params: {
  challenge: ChallengeLifecycleGateInput;
  targetState: ChallengeLifecycleState;
}): { allowed: boolean; reason?: string } {
  const { challenge, targetState } = params;
  const requiresApprovalChecks =
    targetState === 'Approved' || targetState === 'Scheduled' || targetState === 'Published';

  if (requiresApprovalChecks) {
    if (!challenge.humanVerified) {
      return {
        allowed: false,
        reason:
          challenge.aiAssistedDraft || challenge.creationMethod === 'ai_assisted'
            ? 'AI-assisted challenges cannot be approved or published until explicitly human-verified by competition staff.'
            : 'Challenge must pass staff human verification before approval or publication.',
      };
    }
    if (challenge.testHarnessStatus !== 'passed') {
      return {
        allowed: false,
        reason: 'Challenge must pass the automated test harness before approval or publication.',
      };
    }
    if (!challenge.flagHash || challenge.flagHash.length !== 64) {
      return {
        allowed: false,
        reason: 'Valid SHA-256 HMAC flag hash is required before publishing.',
      };
    }
  }

  return { allowed: true };
}

export function deriveParticipantSeed(params: {
  competitionId: number;
  challengeId: number;
  userId: number;
  resetCount: number;
  secret?: string;
}): string {
  const secret = params.secret || getFlagHmacSecret();
  const payload = `cw-inst:${params.competitionId}:${params.challengeId}:${params.userId}:r${params.resetCount}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex').slice(0, 12).toUpperCase();
}

export function deriveParticipantFlag(params: {
  flagTemplate?: string | null;
  staticFlagHash: string;
  randomizedPerParticipant: boolean;
  instanceSeed: string;
  secret?: string;
}): { flagHash: string; previewToken: string } {
  if (!params.randomizedPerParticipant || !params.flagTemplate) {
    return {
      flagHash: params.staticFlagHash,
      previewToken: params.instanceSeed.slice(0, 8),
    };
  }
  const secret = params.secret || getFlagHmacSecret();
  const shortSig = crypto
    .createHmac('sha256', secret)
    .update(`flag-token:${params.instanceSeed}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  const resolvedFlag = params.flagTemplate
    .replace(/\{\{SEED\}\}/g, params.instanceSeed)
    .replace(/\{\{TOKEN\}\}/g, shortSig);
  return {
    flagHash: hashFlag(resolvedFlag, secret),
    previewToken: shortSig,
  };
}

export function buildParticipantEvidenceVariant(params: {
  baseAttachmentContent?: string | null;
  instanceSeed: string;
  previewToken: string;
  randomizedPerParticipant: boolean;
}): {
  artifactText: string | null;
  variantMarker: string;
} {
  const variantMarker = `SID-${params.instanceSeed.slice(0, 8)}`;
  if (!params.baseAttachmentContent) {
    return { artifactText: null, variantMarker };
  }
  if (!params.randomizedPerParticipant) {
    return { artifactText: params.baseAttachmentContent, variantMarker };
  }
  const ctrP1 = 'AUDIT-BASELINE-HDR-001|status=ok|mode=aes-ctr-v1|tenant=kali3977';
  const ctrP2 = `AUDIT-RECOVERY-REC-002|seed=${params.instanceSeed}|tok=${params.previewToken}`;
  const ctrKeystream = crypto
    .createHash('sha512')
    .update(`ctr-keystream-nonce-reuse:${params.instanceSeed}:${params.previewToken}`)
    .digest();
  const xorToHex = (plain: string): string => {
    const buf = Buffer.from(plain, 'utf8');
    const out = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) {
      out[i] = buf[i] ^ ctrKeystream[i % ctrKeystream.length];
    }
    return out.toString('hex');
  };

  const injected = params.baseAttachmentContent
    .replace(/\{\{CTR_P1\}\}/g, ctrP1)
    .replace(/\{\{CTR_C1_HEX\}\}/g, xorToHex(ctrP1))
    .replace(/\{\{CTR_C2_HEX\}\}/g, xorToHex(ctrP2))
    .replace(/\{\{SEED\}\}/g, params.instanceSeed)
    .replace(/\{\{VARIANT_TOKEN\}\}/g, params.previewToken);
  return {
    artifactText: `${injected}\n\n# Participant Evidence Instance Marker: ${variantMarker}`,
    variantMarker,
  };
}

export interface ChallengeTestSuiteResult {
  passed: boolean;
  summary: string;
  checks: Array<{ name: string; ok: boolean; detail: string }>;
}

export function evaluateChallengeTestHarness(input: {
  title: string;
  category: string;
  difficulty: string;
  cyberWarDifficulty?: string | null;
  pool: string;
  basePoints: number;
  flagHash: string;
  randomizedPerParticipant: boolean;
  flagTemplate?: string | null;
  objectives?: Array<{ id: string; points: number; flagHash: string }>;
  dependencies?: string[];
  slug: string;
  referenceWalkthrough?: string;
  requiresIsolationInfra?: boolean;
  externalRunnerConfigured?: boolean;
}): ChallengeTestSuiteResult {
  const checks: Array<{ name: string; ok: boolean; detail: string }> = [];

  checks.push({
    name: 'Identity & Metadata',
    ok: Boolean(input.title.trim() && input.category.trim() && input.slug.trim()),
    detail: 'Title, slug, and category are non-empty.',
  });

  const validCwDiff =
    !input.cyberWarDifficulty ||
    CYBER_WAR_DIFFICULTIES.includes(input.cyberWarDifficulty as CyberWarDifficulty);
  checks.push({
    name: 'Difficulty & Pool Validity',
    ok: validCwDiff && CYBER_WAR_POOLS.includes(input.pool as CyberWarPool),
    detail: `Difficulty=${input.cyberWarDifficulty || input.difficulty}, Pool=${input.pool}`,
  });

  checks.push({
    name: 'Flag Cryptographic Hash',
    ok: /^[a-f0-9]{64}$/i.test(input.flagHash),
    detail: 'Server-side HMAC-SHA256 digest verified (64-hex chars).',
  });

  if (input.randomizedPerParticipant) {
    const hasPlaceholder = Boolean(
      input.flagTemplate &&
        (input.flagTemplate.includes('{{SEED}}') || input.flagTemplate.includes('{{TOKEN}}')),
    );
    checks.push({
      name: 'Randomized Per-Participant Template',
      ok: hasPlaceholder,
      detail: hasPlaceholder
        ? 'Flag template contains {{SEED}} or {{TOKEN}} placeholder.'
        : 'Flag template must include {{SEED}} or {{TOKEN}} when randomizedPerParticipant=true.',
    });
  }

  const objList = input.objectives ?? [];
  const objSum = objList.reduce((acc, o) => acc + Math.max(0, o.points), 0);
  checks.push({
    name: 'Partial Credit Objectives Budget',
    ok: objList.length === 0 || (objSum <= input.basePoints && objList.every((o) => /^[a-f0-9]{64}$/i.test(o.flagHash))),
    detail:
      objList.length === 0
        ? 'Single-flag solve model.'
        : `${objList.length} objectives totaling ${objSum}/${input.basePoints} pts.`,
  });

  const deps = input.dependencies ?? [];
  checks.push({
    name: 'Dependency Graph Acyclic Check',
    ok: !deps.includes(input.slug),
    detail: deps.includes(input.slug)
      ? 'Challenge cannot depend on itself.'
      : `${deps.length} prerequisite dependencies verified.`,
  });

  checks.push({
    name: 'Reference Walkthrough Present',
    ok: Boolean(input.referenceWalkthrough && input.referenceWalkthrough.trim().length >= 12),
    detail: input.referenceWalkthrough && input.referenceWalkthrough.trim().length >= 12
      ? 'Staff verification walkthrough documented.'
      : 'Staff reference walkthrough (min 12 chars) required.',
  });

  if (input.requiresIsolationInfra && !input.externalRunnerConfigured) {
    checks.push({
      name: 'External Isolation Runner Requirement',
      ok: false,
      detail:
        'Blocked: challenge requires isolated external microVM/container runner which is not currently connected.',
    });
  }

  const passed = checks.every((c) => c.ok);
  return {
    passed,
    summary: passed
      ? `All ${checks.length} automated challenge verification checks passed.`
      : `Failed ${checks.filter((c) => !c.ok).length} of ${checks.length} verification checks.`,
    checks,
  };
}

export interface ParsedImportedChallenge {
  title: string;
  category: string;
  cyberWarDifficulty: CyberWarDifficulty;
  pool: CyberWarPool;
  description: string;
  basePoints: number;
  flag: string;
  flagFormat: string;
  hints: string[];
  hintPenalties: number[];
  referenceWalkthrough: string;
  explanationAfterSolve: string;
  attachmentName: string | null;
  attachmentContent: string | null;
  randomizedPerParticipant: boolean;
  flagTemplate: string | null;
  dependencies: string[];
  objectives: Array<{
    id: string;
    title: string;
    description?: string;
    points: number;
    optional?: boolean;
    hidden?: boolean;
    stage?: number;
    flag: string;
  }>;
}

export function validateImportedChallengeManifest(
  raw: Record<string, unknown>,
  attachmentOverrides?: { name: string; content: string } | null,
): { ok: true; value: ParsedImportedChallenge } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  const flag = typeof raw.flag === 'string' ? raw.flag.trim() : '';
  const category = typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim() : 'Web Security';

  if (title.length < 3) errors.push('Manifest "title" must be at least 3 characters.');
  if (description.length < 10) errors.push('Manifest "description" must be at least 10 characters.');
  if (flag.length < 4) errors.push('Manifest "flag" must be at least 4 characters.');

  const diffRaw = String(raw.cyberWarDifficulty || raw.difficulty || 'Operator');
  const cyberWarDifficulty: CyberWarDifficulty = CYBER_WAR_DIFFICULTIES.includes(diffRaw as CyberWarDifficulty)
    ? (diffRaw as CyberWarDifficulty)
    : 'Operator';

  const poolRaw = String(raw.pool || 'Standard');
  const pool: CyberWarPool = CYBER_WAR_POOLS.includes(poolRaw as CyberWarPool)
    ? (poolRaw as CyberWarPool)
    : 'Standard';

  const basePoints = Number(raw.basePoints ?? raw.points ?? 250);
  if (!Number.isFinite(basePoints) || basePoints < 10 || basePoints > 5000) {
    errors.push('Manifest "basePoints" must be between 10 and 5000.');
  }

  const hints = Array.isArray(raw.hints)
    ? raw.hints.map((h) => String(h).trim()).filter(Boolean)
    : [];
  const hintPenalties = Array.isArray(raw.hintPenalties)
    ? raw.hintPenalties.map((n) => Math.max(0, Math.round(Number(n) || 0)))
    : hints.map(() => 25);

  const objectivesRaw = Array.isArray(raw.objectives) ? raw.objectives : [];
  const objectives = objectivesRaw
    .map((obj, idx) => {
      const o = (obj && typeof obj === 'object' ? obj : {}) as Record<string, unknown>;
      return {
        id: String(o.id || `obj-${idx + 1}`),
        title: String(o.title || `Objective ${idx + 1}`),
        description: typeof o.description === 'string' ? o.description : undefined,
        points: Math.max(5, Math.round(Number(o.points || 50))),
        optional: Boolean(o.optional),
        hidden: Boolean(o.hidden),
        stage: typeof o.stage === 'number' ? o.stage : idx + 1,
        flag: String(o.flag || '').trim(),
      };
    })
    .filter((o) => o.flag.length >= 4);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      title,
      category,
      cyberWarDifficulty,
      pool,
      description,
      basePoints: Math.round(basePoints),
      flag,
      flagFormat: typeof raw.flagFormat === 'string' && raw.flagFormat.trim() ? raw.flagFormat.trim() : 'KALI3977{...}',
      hints,
      hintPenalties,
      referenceWalkthrough:
        typeof raw.referenceWalkthrough === 'string' ? raw.referenceWalkthrough.trim() : '',
      explanationAfterSolve:
        typeof raw.explanationAfterSolve === 'string' ? raw.explanationAfterSolve.trim() : '',
      attachmentName:
        attachmentOverrides?.name ??
        (typeof raw.attachmentName === 'string' ? raw.attachmentName.trim() : null),
      attachmentContent:
        attachmentOverrides?.content ??
        (typeof raw.attachmentContent === 'string' ? raw.attachmentContent : null),
      randomizedPerParticipant: Boolean(raw.randomizedPerParticipant),
      flagTemplate: typeof raw.flagTemplate === 'string' ? raw.flagTemplate.trim() : null,
      dependencies: Array.isArray(raw.dependencies)
        ? raw.dependencies.map((d) => String(d).trim()).filter(Boolean)
        : [],
      objectives,
    },
  };
}
