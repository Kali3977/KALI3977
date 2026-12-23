import crypto from 'node:crypto';

/**
 * Pure domain engine for:
 *  - Dynamic per-player CTF instances (varying real usernames, hosts, logs, configs, state)
 *  - Runtime condition-tied flag derivation & constant-time verification
 *  - Multi-stage dependent progression
 *  - Evidence-based server-side verification
 *  - Distinct Solved vs. Mastered outcomes
 *  - Structured post-challenge learning breakdowns
 *  - Unified difficulty taxonomy (Beginner / Intermediate / Advanced / Extreme)
 */

export type CanonicalCtfDifficulty = 'Beginner' | 'Intermediate' | 'Advanced' | 'Extreme';

export const DIFFICULTY_TARGET_BANDS: Record<
  CanonicalCtfDifficulty,
  { minMinutes: number; maxMinutes: number; label: string }
> = {
  Beginner: { minMinutes: 3, maxMinutes: 8, label: '3–8 minutes' },
  Intermediate: { minMinutes: 8, maxMinutes: 15, label: '8–15 minutes' },
  Advanced: { minMinutes: 20, maxMinutes: 25, label: '20–25 minutes' },
  Extreme: { minMinutes: 25, maxMinutes: 35, label: '25–30+ minutes' },
};

export function mapToCanonicalDifficulty(raw: string): CanonicalCtfDifficulty {
  const lower = (raw || '').trim().toLowerCase();
  if (lower.includes('extreme') || lower.includes('impossible') || lower.includes('nightmare') || lower.includes('research') || lower.includes('insane')) {
    return 'Extreme';
  }
  if (lower.includes('advanced') || lower.includes('hard') || lower.includes('expert') || lower.includes('elite')) {
    return 'Advanced';
  }
  if (lower.includes('intermediate') || lower.includes('medium') || lower.includes('specialist') || lower.includes('operator')) {
    return 'Intermediate';
  }
  return 'Beginner';
}

export interface DynamicInstanceParameters {
  serviceUser: string;
  internalHost: string;
  internalPort: number;
  tenantSlug: string;
  configPath: string;
  suspiciousSourceIp: string;
  incidentHourUtc: string;
  correlationId: string;
  logWindowMinutes: number;
  compromisedRecordId: string;
  decoyUser: string;
  variantSummary: string;
  statefulArtifactLines: string[];
}

export interface ChallengeStageSpec {
  id: string;
  order: number;
  title: string;
  objective: string;
  requiredAction: string;
  dependsOnStageId: string | null;
  pointsWeight: number;
  evidenceType: 'indicator' | 'config_value' | 'timeline_anchor' | 'record_id' | 'root_cause' | 'exploit_condition';
  // Server-only validation spec (never exposed to players)
  expectedTokenKey?: keyof Pick<
    DynamicInstanceParameters,
    'serviceUser' | 'internalHost' | 'suspiciousSourceIp' | 'compromisedRecordId' | 'correlationId' | 'configPath'
  >;
  expectedKeywords?: string[];
  staticExpectedHash?: string;
}

export interface EvidenceSpec {
  id: string;
  stageId?: string | null;
  label: string;
  evidenceType: 'command_output' | 'vulnerability' | 'retrieved_record' | 'timeline' | 'configuration' | 'forensic_finding';
  instruction: string;
  requiredTerms?: string[];
  minLength: number;
  matchInstanceKey?: keyof Pick<
    DynamicInstanceParameters,
    'serviceUser' | 'internalHost' | 'suspiciousSourceIp' | 'compromisedRecordId' | 'correlationId' | 'configPath'
  >;
}

export interface MasteryQuestionSpec {
  id: string;
  dimension: 'vulnerability' | 'evidence' | 'technique' | 'concept' | 'mitigation';
  prompt: string;
  expectedKeywords: string[];
  minLength: number;
  hint?: string;
}

export interface PostChallengeLearningBreakdown {
  whatWasTested: string;
  vulnerabilityOrConcept: string;
  intendedSolutionSummary: string;
  keyEvidence: string[];
  commonMistakes: string[];
  relevantTools: string[];
  mitigationGuidance: string;
  furtherLearning: string[];
}

const SERVICE_USERS = ['svc_billing', 'svc_ingest', 'svc_ledger', 'svc_mailer', 'svc_relay', 'svc_worker', 'svc_sync', 'svc_vault'];
const HOSTS = ['app-edge-01', 'api-core-02', 'auth-gw-03', 'log-hub-04', 'pay-node-05', 'ops-bastion-06', 'db-proxy-07'];
const TENANTS = ['atlas', 'boreal', 'citadel', 'delta', 'ember', 'fjord', 'helix', 'kestrel'];
const DECOY_USERS = ['deploy_bot', 'health_check', 'metrics_pull', 'backup_cron', 'canary_probe'];

function deterministicUint(seed: string, label: string): number {
  const digest = crypto.createHash('sha256').update(`${seed}:${label}`, 'utf8').digest();
  return digest.readUInt32BE(0);
}

/**
 * Generates a realistic, unique per-player dynamic instance seed.
 */
export function generateInstanceSeed(params: {
  secret: string;
  challengeId: number;
  userId: number;
  resetCount: number;
}): string {
  return crypto
    .createHmac('sha256', params.secret)
    .update(`kali3977:inst:${params.challengeId}:u:${params.userId}:r:${params.resetCount}`, 'utf8')
    .digest('hex')
    .slice(0, 24);
}

/**
 * Produces unique, realistic, non-flag-only instance parameters and log artifacts
 * so two players receive genuinely different usernames, hosts, ports, IPs, record IDs,
 * and investigation evidence.
 */
export function buildDynamicInstanceParameters(seed: string, challengeSlug: string): DynamicInstanceParameters {
  const userIdx = deterministicUint(seed, 'user') % SERVICE_USERS.length;
  const hostIdx = deterministicUint(seed, 'host') % HOSTS.length;
  const tenantIdx = deterministicUint(seed, 'tenant') % TENANTS.length;
  const decoyIdx = deterministicUint(seed, 'decoy') % DECOY_USERS.length;

  const serviceUser = `${SERVICE_USERS[userIdx]}_${(deterministicUint(seed, 'usfx') % 89) + 10}`;
  const tenantSlug = TENANTS[tenantIdx];
  const internalHost = `${HOSTS[hostIdx]}.${tenantSlug}.internal`;
  const internalPort = 8100 + (deterministicUint(seed, 'port') % 850);
  const oct3 = 10 + (deterministicUint(seed, 'oct3') % 200);
  const oct4 = 20 + (deterministicUint(seed, 'oct4') % 210);
  const suspiciousSourceIp = `198.51.${oct3}.${oct4}`;
  const decoyIp = `203.0.113.${15 + (deterministicUint(seed, 'decoyIp') % 200)}`;
  const hour = String(deterministicUint(seed, 'hour') % 24).padStart(2, '0');
  const minute = String(10 + (deterministicUint(seed, 'min') % 40)).padStart(2, '0');
  const incidentHourUtc = `2026-12-18T${hour}:${minute}:00Z`;
  const correlationId = `req-${crypto.createHash('sha256').update(`${seed}:corr`).digest('hex').slice(0, 10)}`;
  const compromisedRecordId = `REC-${100000 + (deterministicUint(seed, 'rec') % 899999)}`;
  const configPath = `/etc/${tenantSlug}/${serviceUser}.conf`;
  const decoyUser = DECOY_USERS[decoyIdx];
  const logWindowMinutes = 15 + (deterministicUint(seed, 'win') % 30);

  // Build connected forensic lines WITHOUT embedding any flag or flag secret
  const statefulArtifactLines = [
    `[INFO] ${incidentHourUtc.replace(':00Z', ':04Z')} host=${internalHost} port=${internalPort} actor=${decoyUser} src=${decoyIp} event=health_probe status=200 corr=req-hc001`,
    `[WARN] ${incidentHourUtc.replace(':00Z', ':12Z')} host=${internalHost} port=${internalPort} actor=${decoyUser} src=${decoyIp} event=token_refresh_retry status=401 corr=req-hc002`,
    `[ALERT] ${incidentHourUtc.replace(':00Z', ':27Z')} host=${internalHost} port=${internalPort} actor=${serviceUser} src=${suspiciousSourceIp} event=header_trust_override cfg=${configPath} status=200 corr=${correlationId}`,
    `[AUDIT] ${incidentHourUtc.replace(':00Z', ':31Z')} host=${internalHost} port=${internalPort} actor=${serviceUser} src=${suspiciousSourceIp} event=protected_record_read record=${compromisedRecordId} challenge=${challengeSlug} corr=${correlationId}`,
    `[INFO] ${incidentHourUtc.replace(':00Z', ':48Z')} host=${internalHost} port=${internalPort} actor=${decoyUser} src=${decoyIp} event=metrics_flush status=200 corr=req-hc009`,
  ];

  return {
    serviceUser,
    internalHost,
    internalPort,
    tenantSlug,
    configPath,
    suspiciousSourceIp,
    incidentHourUtc,
    correlationId,
    logWindowMinutes,
    compromisedRecordId,
    decoyUser,
    variantSummary: `Tenant ${tenantSlug} · Host ${internalHost}:${internalPort} · Window ${logWindowMinutes}m`,
    statefulArtifactLines,
  };
}

/**
 * Strips server-only validation keys from instance params before sending safe
 * environment metadata to the player (never leaks answers, flags, or seeds).
 */
export function toPublicInstanceView(params: {
  instanceId: string;
  parameters: DynamicInstanceParameters;
  expiresAt: string;
  resetCount: number;
  status: string;
  allStagesVerified: boolean;
}) {
  return {
    instanceId: params.instanceId,
    variantSummary: params.parameters.variantSummary,
    tenantSlug: params.parameters.tenantSlug,
    internalHost: params.parameters.internalHost,
    internalPort: params.parameters.internalPort,
    logWindowMinutes: params.parameters.logWindowMinutes,
    artifactPreview: params.parameters.statefulArtifactLines.join('\n'),
    expiresAt: params.expiresAt,
    resetCount: params.resetCount,
    status: params.status,
    runtimeFlagUnlocked: params.allStagesVerified,
  };
}

/**
 * Derives a runtime flag deterministically from server secret + instance seed + challenge ID.
 * The flag is NEVER placed in downloadable files or frontend responses before completion.
 */
export function deriveRuntimeInstanceFlag(params: {
  secret: string;
  challengeId: number;
  instanceSeed: string;
}): string {
  const token = crypto
    .createHmac('sha256', params.secret)
    .update(`kali3977:runtime-flag:ch:${params.challengeId}:seed:${params.instanceSeed}`, 'utf8')
    .digest('hex')
    .slice(0, 16);
  return `KALI3977{dyn_${token}}`;
}

export function hashInstanceFlag(flag: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(flag.trim(), 'utf8').digest('hex');
}

export function verifyHashConstantTime(candidate: string, expectedHash: string, secret: string): boolean {
  if (
    typeof candidate !== 'string' ||
    !candidate.trim() ||
    typeof expectedHash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(expectedHash) ||
    typeof secret !== 'string' ||
    !secret
  ) {
    return false;
  }
  const candHash = hashInstanceFlag(candidate, secret);
  const a = Buffer.from(candHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Strips server-only expected validation fields from stage definitions before returning to players.
 */
export function toPublicStagesView(
  stages: ChallengeStageSpec[],
  verifiedStageIds: Set<string>,
): Array<{
  id: string;
  order: number;
  title: string;
  objective: string;
  requiredAction: string;
  dependsOnStageId: string | null;
  pointsWeight: number;
  evidenceType: ChallengeStageSpec['evidenceType'];
  unlocked: boolean;
  verified: boolean;
}> {
  const sorted = [...stages].sort((a, b) => a.order - b.order);
  return sorted.map((stage) => ({
    id: stage.id,
    order: stage.order,
    title: stage.title,
    objective: stage.objective,
    requiredAction: stage.requiredAction,
    dependsOnStageId: stage.dependsOnStageId,
    pointsWeight: stage.pointsWeight,
    evidenceType: stage.evidenceType,
    unlocked: !stage.dependsOnStageId || verifiedStageIds.has(stage.dependsOnStageId),
    verified: verifiedStageIds.has(stage.id),
  }));
}

/**
 * Validates a stage submission strictly server-side against dependency rules,
 * per-player dynamic parameters, keyword requirements, or static hash.
 */
export function verifyStageSubmission(params: {
  stage: ChallengeStageSpec;
  verifiedStageIds: Set<string>;
  submission: string;
  instanceParams?: DynamicInstanceParameters | null;
  secret: string;
}): { accepted: boolean; blockedByDependency: boolean; feedback: string } {
  if (params.stage.dependsOnStageId && !params.verifiedStageIds.has(params.stage.dependsOnStageId)) {
    return {
      accepted: false,
      blockedByDependency: true,
      feedback: `Complete stage "${params.stage.dependsOnStageId}" first before submitting this stage.`,
    };
  }

  const trimmed = (params.submission || '').trim();
  if (!trimmed || trimmed.length < 3) {
    return {
      accepted: false,
      blockedByDependency: false,
      feedback: 'Submission is too short. Provide the exact indicator, finding, or technical evidence.',
    };
  }

  if (params.stage.staticExpectedHash) {
    const ok = verifyHashConstantTime(trimmed, params.stage.staticExpectedHash, params.secret);
    return {
      accepted: ok,
      blockedByDependency: false,
      feedback: ok
        ? `Stage "${params.stage.title}" verified.`
        : 'Submitted value did not match the expected verified condition for this stage.',
    };
  }

  if (params.stage.expectedTokenKey && params.instanceParams) {
    const expected = String(params.instanceParams[params.stage.expectedTokenKey] || '').toLowerCase();
    const ok = expected.length >= 4 && trimmed.toLowerCase().includes(expected);
    if (!ok) {
      return {
        accepted: false,
        blockedByDependency: false,
        feedback: `Expected instance-specific ${params.stage.evidenceType.replace(/_/g, ' ')} was not found in your submission.`,
      };
    }
  }

  if (Array.isArray(params.stage.expectedKeywords) && params.stage.expectedKeywords.length > 0) {
    const lower = trimmed.toLowerCase();
    const matched = params.stage.expectedKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
    const requiredCount = Math.min(params.stage.expectedKeywords.length, Math.max(1, Math.ceil(params.stage.expectedKeywords.length * 0.6)));
    if (matched.length < requiredCount) {
      return {
        accepted: false,
        blockedByDependency: false,
        feedback: `Evidence is incomplete. Include the verified technical finding (${matched.length}/${requiredCount} required signals matched).`,
      };
    }
  }

  return {
    accepted: true,
    blockedByDependency: false,
    feedback: `Stage "${params.stage.title}" verified server-side.`,
  };
}

/**
 * Evaluates structured technical evidence submissions server-side.
 * Rejects empty/arbitrary filler and verifies required technical anchors.
 */
export function evaluateEvidenceSubmission(params: {
  spec: EvidenceSpec;
  payload: string;
  instanceParams?: DynamicInstanceParameters | null;
}): { accepted: boolean; score: number; feedback: string } {
  const clean = (params.payload || '').trim();
  if (clean.length < params.spec.minLength) {
    return {
      accepted: false,
      score: 0,
      feedback: `Provide at least ${params.spec.minLength} characters of concrete technical evidence.`,
    };
  }

  const lower = clean.toLowerCase();
  let matched = 0;
  let totalChecks = 0;

  if (params.spec.matchInstanceKey && params.instanceParams) {
    totalChecks += 1;
    const expected = String(params.instanceParams[params.spec.matchInstanceKey] || '').toLowerCase();
    if (expected && lower.includes(expected)) {
      matched += 1;
    }
  }

  const terms = (params.spec.requiredTerms || []).filter(Boolean);
  for (const term of terms) {
    totalChecks += 1;
    if (lower.includes(term.toLowerCase())) {
      matched += 1;
    }
  }

  if (totalChecks === 0) {
    return {
      accepted: clean.length >= params.spec.minLength,
      score: 100,
      feedback: 'Evidence recorded for review.',
    };
  }

  const score = Math.round((matched / totalChecks) * 100);
  const accepted = matched === totalChecks || (totalChecks >= 3 && score >= 67);
  return {
    accepted,
    score,
    feedback: accepted
      ? `Technical evidence verified (${matched}/${totalChecks} required indicators matched).`
      : `Evidence needs more concrete verification (${matched}/${totalChecks} required indicators matched). Include exact values from your investigation.`,
  };
}

/**
 * Evaluates a challenge-specific Mastery Check (separate from Solved).
 * Players demonstrate understanding of vulnerability, evidence, technique, concept, or mitigation.
 */
export function evaluateMasterySubmission(params: {
  questions: MasteryQuestionSpec[];
  answers: Record<string, string>;
}): {
  passed: boolean;
  score: number;
  feedback: Array<{ id: string; dimension: string; passed: boolean; message: string }>;
} {
  if (!params.questions.length) {
    return { passed: false, score: 0, feedback: [] };
  }

  let passedCount = 0;
  const feedback = params.questions.map((q) => {
    const answer = (params.answers[q.id] || '').trim();
    if (answer.length < q.minLength) {
      return {
        id: q.id,
        dimension: q.dimension,
        passed: false,
        message: `Explain in at least ${q.minLength} characters.`,
      };
    }
    const lower = answer.toLowerCase();
    const hits = q.expectedKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
    const needed = q.expectedKeywords.length > 0 ? Math.min(2, q.expectedKeywords.length) : 0;
    const ok = hits.length >= needed;
    if (ok) passedCount += 1;
    return {
      id: q.id,
      dimension: q.dimension,
      passed: ok,
      message: ok
        ? 'Solid technical reasoning verified.'
        : 'Connect your answer more directly to the observed vulnerability, evidence, or remediation.',
    };
  });

  const score = Math.round((passedCount / params.questions.length) * 100);
  return {
    passed: score >= 75,
    score,
    feedback,
  };
}

/**
 * Gates post-challenge structured learning breakdown behind verified solve state
 * (or explicit privileged admin review flag).
 */
export function getGatedLearningBreakdown(params: {
  solved: boolean;
  allowAdminPreview?: boolean;
  breakdown: PostChallengeLearningBreakdown | null;
}): PostChallengeLearningBreakdown | null {
  if (!params.breakdown) return null;
  if (!params.solved && !params.allowAdminPreview) return null;
  return params.breakdown;
}

/**
 * Default blueprint generator for a challenge that has not yet been authored with
 * custom dynamic stages / mastery checks — tailored to its actual category & difficulty.
 */
export function buildDefaultMasteryQuestions(params: {
  title: string;
  category: string;
  learningObjectives: string[];
}): MasteryQuestionSpec[] {
  const catLower = (params.category || '').toLowerCase();
  const conceptKw = catLower.includes('web')
    ? ['input', 'validation', 'auth', 'header', 'session', 'query', 'token', 'trust']
    : catLower.includes('crypto')
      ? ['key', 'entropy', 'nonce', 'iv', 'hash', 'cipher', 'padding', 'signature']
      : catLower.includes('forensic')
        ? ['log', 'timeline', 'artifact', 'timestamp', 'metadata', 'correlation', 'hash', 'ip']
        : catLower.includes('reverse')
          ? ['binary', 'function', 'branch', 'string', 'memory', 'register', 'debug', 'logic']
          : ['evidence', 'boundary', 'attack', 'permission', 'log', 'verification', 'config'];

  return [
    {
      id: 'm_vuln',
      dimension: 'vulnerability',
      prompt: `In "${params.title}", what core weakness or security assumption allowed the issue to occur?`,
      expectedKeywords: conceptKw,
      minLength: 35,
    },
    {
      id: 'm_evidence',
      dimension: 'evidence',
      prompt: `Which concrete technical evidence (log line, record, header, behavior, or artifact) confirmed your finding over decoys?`,
      expectedKeywords: ['log', 'record', 'header', 'response', 'status', 'timestamp', 'output', 'byte', 'value', 'request', 'config'],
      minLength: 35,
    },
    {
      id: 'm_mitigation',
      dimension: 'mitigation',
      prompt: `How should an engineer remediate this weakness and verify the fix holds against regression?`,
      expectedKeywords: ['validate', 'restrict', 'enforce', 'rotate', 'audit', 'test', 'monitor', 'allowlist', 'sanitize', 'verify', 'least privilege', 'encrypt'],
      minLength: 35,
    },
  ];
}

export function buildDefaultMultiStages(params: {
  title: string;
  category: string;
  dynamicEnabled: boolean;
}): ChallengeStageSpec[] {
  if (!params.dynamicEnabled) return [];
  return [
    {
      id: 'stage-1-actor',
      order: 1,
      title: 'Identify the Anomalous Actor',
      objective: `Correlate your unique instance logs for "${params.title}" and isolate the non-healthcheck service account performing the trust override.`,
      requiredAction: 'Submit the exact service account name from your instance artifact.',
      dependsOnStageId: null,
      pointsWeight: 25,
      evidenceType: 'indicator',
      expectedTokenKey: 'serviceUser',
    },
    {
      id: 'stage-2-source',
      order: 2,
      title: 'Trace Source & Correlation ID',
      objective: 'Verify the external source IP associated with the privileged override rather than routine decoy traffic.',
      requiredAction: 'Submit the suspicious source IPv4 address.',
      dependsOnStageId: 'stage-1-actor',
      pointsWeight: 35,
      evidenceType: 'timeline_anchor',
      expectedTokenKey: 'suspiciousSourceIp',
    },
    {
      id: 'stage-3-record',
      order: 3,
      title: 'Recover Impacted Record ID',
      objective: 'Identify the exact protected record accessed during the correlated event to unlock runtime flag verification.',
      requiredAction: 'Submit the impacted record identifier (REC-...).',
      dependsOnStageId: 'stage-2-source',
      pointsWeight: 40,
      evidenceType: 'record_id',
      expectedTokenKey: 'compromisedRecordId',
    },
  ];
}

export function buildDefaultEvidenceSpecs(params: { dynamicEnabled: boolean }): EvidenceSpec[] {
  if (!params.dynamicEnabled) {
    return [
      {
        id: 'ev-root-cause',
        label: 'Technical Finding Summary',
        evidenceType: 'forensic_finding',
        instruction: 'Record the key indicator, configuration flaw, or logic bug you observed while investigating.',
        requiredTerms: [],
        minLength: 25,
      },
    ];
  }
  return [
    {
      id: 'ev-correlation',
      stageId: 'stage-3-record',
      label: 'Correlated Audit Proof',
      evidenceType: 'command_output',
      instruction: 'Paste the relevant alert/audit correlation line containing the correlation ID and impacted record from your instance.',
      minLength: 30,
      matchInstanceKey: 'correlationId',
      requiredTerms: ['record=', 'event=protected_record_read'],
    },
  ];
}
