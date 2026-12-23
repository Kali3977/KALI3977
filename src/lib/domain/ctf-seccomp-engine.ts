import crypto from 'node:crypto';
import type { ChallengeStageSpec, MasteryQuestionSpec, PostChallengeLearningBreakdown } from './ctf-dynamic-engine.ts';

/**
 * Pure domain engine for the redesigned AI-resistant `cloud-seccomp-default` challenge.
 *
 * Security invariants:
 *  - Generated `seccomp_profile.json` contains ONLY realistic container syscall policy
 *    evidence — NEVER a flag, XOR/Base64/hex-encoded flag, split flag, or secret seed.
 *  - Verification evaluates actual technical policy properties deterministically on the
 *    server (architecture coverage, dangerous syscall denial, conditional argument filter,
 *    and functional workload syscall preservation).
 *  - The instance-bound runtime flag (`KALI3977{dyn_...}`) is derived and released ONLY
 *    after all 4 dependent stages pass server-side verification.
 */

export const SECCOMP_CHALLENGE_SLUG = 'cloud-seccomp-default';

export const RESTRICTIVE_SECCOMP_ACTIONS = new Set([
  'SCMP_ACT_ERRNO',
  'SCMP_ACT_KILL',
  'SCMP_ACT_KILL_THREAD',
  'SCMP_ACT_KILL_PROCESS',
]);

export const NON_ENFORCING_ACTIONS = new Set([
  'SCMP_ACT_ALLOW',
  'SCMP_ACT_LOG',
]);

export interface SeccompRuleArg {
  index: number;
  value: number;
  valueTwo?: number;
  op: 'SCMP_CMP_NE' | 'SCMP_CMP_LT' | 'SCMP_CMP_LE' | 'SCMP_CMP_EQ' | 'SCMP_CMP_GE' | 'SCMP_CMP_GT' | 'SCMP_CMP_MASKED_EQ';
}

export interface SeccompSyscallRule {
  names: string[];
  action: string;
  args?: SeccompRuleArg[];
  comment?: string;
}

export interface SeccompProfileDocument {
  defaultAction: string;
  defaultErrnoRet?: number;
  architectures: string[];
  metadata: {
    profileName: string;
    service: string;
    runtime: string;
    revision: string;
    auditNote: string;
  };
  syscalls: SeccompSyscallRule[];
}

export interface SeccompInstanceScenario {
  profileName: string;
  serviceName: string;
  revision: string;
  primaryArch: string;
  missingCompatArch: string;
  riskySyscall: string;
  riskyAction: string;
  conditionalSyscall: string;
  conditionalArgIndex: number;
  conditionalMaskHex: string;
  conditionalNote: string;
  decoyDeniedSyscalls: string[];
  requiredServiceSyscalls: string[];
  workloadRequiredSubset: string[];
  profile: SeccompProfileDocument;
}

export interface SeccompPolicyEvaluation {
  accepted: boolean;
  score: number;
  checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
  feedback: string;
}

const SERVICES = [
  { name: 'webhook-dispatcher', profile: 'k8s-webhook-prod-v2', workload: ['epoll_wait', 'accept4', 'sendmsg', 'getrandom'] },
  { name: 'telemetry-collector', profile: 'oci-telemetry-agent-v3', workload: ['epoll_wait', 'recvmsg', 'clock_gettime', 'getrandom'] },
  { name: 'document-renderer', profile: 'sandbox-renderer-v4', workload: ['read', 'write', 'mmap', 'futex'] },
  { name: 'artifact-scanner', profile: 'ci-scanner-worker-v2', workload: ['openat', 'read', 'fstat', 'getrandom'] },
];

const RISKY_SYSCALLS = [
  { name: 'ptrace', action: 'SCMP_ACT_ALLOW', comment: 'Temporary legacy debugger entry left after staging incident' },
  { name: 'io_uring_setup', action: 'SCMP_ACT_LOG', comment: 'Audit-only observation rule pending kernel patch review' },
  { name: 'process_vm_readv', action: 'SCMP_ACT_ALLOW', comment: 'Diagnostics exemption retained from performance test' },
  { name: 'userfaultfd', action: 'SCMP_ACT_LOG', comment: 'Memory profiling helper marked log-only during rollout' },
  { name: 'bpf', action: 'SCMP_ACT_ALLOW', comment: 'Unrestricted eBPF syscall left enabled for metrics experiment' },
];

const CONDITIONAL_GAPS = [
  {
    syscall: 'clone',
    argIndex: 0,
    maskHex: '0x10000000',
    note: 'CLONE_NEWUSER flag bit is currently unrestricted on clone()',
  },
  {
    syscall: 'unshare',
    argIndex: 0,
    maskHex: '0x10000000',
    note: 'CLONE_NEWUSER namespace creation is permitted without argument filtering on unshare()',
  },
  {
    syscall: 'prctl',
    argIndex: 0,
    maskHex: '0x26',
    note: 'prctl() lacks an option constraint to restrict unsafe privilege/dumpable toggles',
  },
];

const COMPAT_ARCHES = ['SCMP_ARCH_X86', 'SCMP_ARCH_X32'] as const;

const DECOY_DENIED_SYSCALLS = ['kexec_load', 'init_module', 'finit_module', 'reboot', 'swapon'];

const BASELINE_RUNTIME_SYSCALLS = [
  'read',
  'write',
  'close',
  'openat',
  'fstat',
  'mmap',
  'mprotect',
  'munmap',
  'brk',
  'rt_sigaction',
  'rt_sigprocmask',
  'futex',
  'epoll_wait',
  'accept4',
  'recvmsg',
  'sendmsg',
  'clock_gettime',
  'getrandom',
  'exit_group',
];

function seedUint(seed: string, label: string): number {
  return crypto.createHash('sha256').update(`seccomp:${seed}:${label}`, 'utf8').digest().readUInt32BE(0);
}

/**
 * Generates a unique, realistic OCI/Kubernetes seccomp-bpf JSON policy scenario
 * bound to a single player's dynamic instance seed. Zero flags or secrets embedded.
 */
export function buildSeccompScenario(seed: string): SeccompInstanceScenario {
  const svc = SERVICES[seedUint(seed, 'svc') % SERVICES.length];
  const risky = RISKY_SYSCALLS[seedUint(seed, 'risky') % RISKY_SYSCALLS.length];
  const cond = CONDITIONAL_GAPS[seedUint(seed, 'cond') % CONDITIONAL_GAPS.length];
  const missingCompatArch = COMPAT_ARCHES[seedUint(seed, 'arch') % COMPAT_ARCHES.length];
  const revision = `rev-${100 + (seedUint(seed, 'rev') % 899)}`;
  const primaryArch = 'SCMP_ARCH_X86_64';

  // Ensure a clean, realistic set of allowed baseline syscalls for the container workload
  const workloadRequiredSubset = Array.from(new Set([...svc.workload, 'read', 'write', 'close', 'exit_group']));
  const baselineAllowed = BASELINE_RUNTIME_SYSCALLS.filter(
    (s) => s !== risky.name && s !== cond.syscall && !DECOY_DENIED_SYSCALLS.includes(s),
  );

  // Realistic OCI seccomp profile document containing ONLY legitimate policy evidence
  const profile: SeccompProfileDocument = {
    defaultAction: 'SCMP_ACT_ERRNO',
    defaultErrnoRet: 1,
    architectures: [primaryArch],
    metadata: {
      profileName: svc.profile,
      service: svc.name,
      runtime: 'containerd/runc',
      revision,
      auditNote:
        'Review defaultAction, architectures, conditional args rules, and non-enforcing syscall entries. Preserve required workload syscalls.',
    },
    syscalls: [
      {
        names: [...DECOY_DENIED_SYSCALLS],
        action: 'SCMP_ACT_ERRNO',
        comment: 'Baseline kernel module and power-management denials',
      },
      {
        names: baselineAllowed,
        action: 'SCMP_ACT_ALLOW',
        comment: `Core runtime allowlist for ${svc.name}`,
      },
      {
        names: [risky.name],
        action: risky.action,
        comment: risky.comment,
      },
      {
        names: [cond.syscall],
        action: 'SCMP_ACT_ALLOW',
        // Deliberately missing `args` restriction — real policy vulnerability!
        comment: `Used by ${svc.name} worker bootstrap; verify argument constraints`,
      },
      {
        names: ['socket', 'connect', 'bind', 'listen'],
        action: 'SCMP_ACT_ALLOW',
        args: [
          {
            index: 0,
            value: 2, // AF_INET
            op: 'SCMP_CMP_EQ',
          },
        ],
        comment: 'Network socket guard constrained to AF_INET',
      },
    ],
  };

  return {
    profileName: svc.profile,
    serviceName: svc.name,
    revision,
    primaryArch,
    missingCompatArch,
    riskySyscall: risky.name,
    riskyAction: risky.action,
    conditionalSyscall: cond.syscall,
    conditionalArgIndex: cond.argIndex,
    conditionalMaskHex: cond.maskHex,
    conditionalNote: cond.note,
    decoyDeniedSyscalls: [...DECOY_DENIED_SYSCALLS],
    requiredServiceSyscalls: [...baselineAllowed],
    workloadRequiredSubset,
    profile,
  };
}

export function buildSeccompStages(): ChallengeStageSpec[] {
  return [
    {
      id: 'seccomp_arch_gap',
      order: 1,
      title: 'Stage 1 — Architecture Coverage Audit',
      objective:
        'Inspect `architectures` in your instance `seccomp_profile.json` and identify the missing 32-bit/x32 x86 compatibility ABI that bypasses single-arch syscall filtering (`SCMP_ARCH_X86` or `SCMP_ARCH_X32`). Note: check your instance summary metadata to see which legacy compat ABI your runtime kernel exposes.',
      requiredAction: 'Submit the missing architecture constant (e.g. SCMP_ARCH_X86 or SCMP_ARCH_X32).',
      dependsOnStageId: null,
      pointsWeight: 20,
      evidenceType: 'config_value',
    },
    {
      id: 'seccomp_risky_rule',
      order: 2,
      title: 'Stage 2 — Non-Enforcing Dangerous Syscall',
      objective:
        'Separate already-denied decoy syscalls (`kexec_load`, `init_module`, etc.) from the high-risk syscall rule left with `SCMP_ACT_ALLOW` or `SCMP_ACT_LOG`.',
      requiredAction: 'Submit the exact risky syscall name that must be blocked.',
      dependsOnStageId: 'seccomp_arch_gap',
      pointsWeight: 25,
      evidenceType: 'indicator',
    },
    {
      id: 'seccomp_conditional_gap',
      order: 3,
      title: 'Stage 3 — Missing Conditional Argument Constraint',
      objective:
        'Locate the syscall permitted unconditionally without an `args` filter that enables privilege/namespace abuse (e.g. `clone`, `unshare`, or `prctl`), and specify the enforcing action (`SCMP_ACT_ERRNO` or `SCMP_ACT_KILL_PROCESS`).',
      requiredAction: 'Submit in format `<syscall>:<action>` (for example `clone:SCMP_ACT_ERRNO`).',
      dependsOnStageId: 'seccomp_risky_rule',
      pointsWeight: 25,
      evidenceType: 'exploit_condition',
    },
    {
      id: 'seccomp_policy_patch',
      order: 4,
      title: 'Stage 4 — Hardened Policy Remediation Verification',
      objective:
        'Submit a remediated seccomp-bpf JSON policy document. The server evaluates your JSON deterministically: it must use a restrictive `defaultAction`, cover both architectures, block the dangerous and decoy syscalls, constrain or deny the conditional syscall, and keep all required service workload syscalls allowed.',
      requiredAction: 'Paste the full hardened seccomp JSON object.',
      dependsOnStageId: 'seccomp_conditional_gap',
      pointsWeight: 30,
      evidenceType: 'root_cause',
    },
  ];
}

export function buildSeccompMasteryQuestions(): MasteryQuestionSpec[] {
  return [
    {
      id: 'seccomp_m_arch',
      dimension: 'vulnerability',
      prompt: 'Why is omitting secondary compatibility ABIs (like SCMP_ARCH_X86 or SCMP_ARCH_X32) from a seccomp profile dangerous on x86_64 Linux?',
      expectedKeywords: ['syscall', 'number', 'abi', 'bypass', 'arch', 'compat', '32'],
      minLength: 40,
      hint: 'Syscall numbers differ across ABIs; attackers can invoke an equivalent syscall number under an unlisted architecture.',
    },
    {
      id: 'seccomp_m_log',
      dimension: 'evidence',
      prompt: 'Why does leaving a sensitive syscall on SCMP_ACT_LOG fail to protect a container against exploitation?',
      expectedKeywords: ['log', 'allow', 'block', 'enforce', 'audit', 'execute'],
      minLength: 35,
      hint: 'SCMP_ACT_LOG emits an audit event without stopping kernel execution.',
    },
    {
      id: 'seccomp_m_mitigation',
      dimension: 'mitigation',
      prompt: 'How do restrictive defaultAction allowlists and argument filters (SCMP_CMP_MASKED_EQ / SCMP_CMP_EQ) work together with non-root execution?',
      expectedKeywords: ['allowlist', 'default', 'least', 'privilege', 'arg', 'kernel'],
      minLength: 40,
      hint: 'Discuss defense-in-depth between default-deny allowlisting and fine-grained argument checks.',
    },
  ];
}

export const SECCOMP_LEARNING_BREAKDOWN: PostChallengeLearningBreakdown = {
  whatWasTested: 'Linux container seccomp-bpf policy auditing, multi-architecture syscall filtering, conditional argument validation, and least-privilege remediation without breaking service availability.',
  vulnerabilityOrConcept: 'Over-permissive syscall allowlists, non-enforcing SCMP_ACT_LOG rules, missing compatibility ABI coverage, and unmasked privilege-escalation syscall arguments.',
  intendedSolutionSummary:
    'Audit the per-instance seccomp_profile.json to find the omitted compatibility architecture, isolate the dangerous non-enforcing syscall from already-denied decoys, identify the unrestricted conditional syscall, and construct a hardened JSON policy that preserves required workload syscalls while closing every gap.',
  keyEvidence: [
    'architectures[] list missing compatibility ABI',
    'Risky syscall rule configured with SCMP_ACT_ALLOW or SCMP_ACT_LOG',
    'Conditional syscall rule missing an args constraint',
    'Required service workload allowlist preserved in remediated policy',
  ],
  commonMistakes: [
    'Confusing decoy denied syscalls (kexec_load, init_module) with the actually exposed rule.',
    'Treating SCMP_ACT_LOG as a blocking enforcement control.',
    'Attempting a blanket deny-all policy that breaks core container workload syscalls.',
    'Ignoring compatibility ABIs (SCMP_ARCH_X86 / SCMP_ARCH_X32) on x86_64 hosts.',
  ],
  relevantTools: ['OCI/Kubernetes seccomp profile schema', 'jq', 'strace (for allowlist profiling)', 'Docker/containerd audit logs'],
  mitigationGuidance:
    'Always start from RuntimeDefault or an audited allowlist with defaultAction: SCMP_ACT_ERRNO, include all host-supported architectures, apply argument masks where a syscall cannot be removed, drop Linux capabilities, and run containers as non-root with read-only root filesystems.',
  furtherLearning: [
    'Kubernetes Tutorial: Restrict a Container’s Syscalls with seccomp',
    'Linux Kernel Documentation: Seccomp BPF (SECure COMPuting with filters)',
  ],
};

function ruleCoversSyscall(rule: SeccompSyscallRule, name: string): boolean {
  return Array.isArray(rule.names) && rule.names.some((n) => typeof n === 'string' && n.trim() === name);
}

function getEffectiveRulesForSyscall(rules: SeccompSyscallRule[], name: string): SeccompSyscallRule[] {
  return rules.filter((r) => ruleCoversSyscall(r, name));
}

function isRuleEffectivelyDenying(rule: SeccompSyscallRule): boolean {
  return RESTRICTIVE_SECCOMP_ACTIONS.has(String(rule.action || '').trim()) && (!rule.args || rule.args.length === 0);
}

function hasValidArgRestriction(rule: SeccompSyscallRule, expectedArgIndex: number): boolean {
  if (!Array.isArray(rule.args) || rule.args.length === 0) return false;
  return rule.args.some(
    (a) =>
      a &&
      typeof a === 'object' &&
      Number.isInteger(a.index) &&
      a.index === expectedArgIndex &&
      typeof a.value === 'number' &&
      Number.isFinite(a.value) &&
      ['SCMP_CMP_MASKED_EQ', 'SCMP_CMP_EQ', 'SCMP_CMP_NE', 'SCMP_CMP_LT', 'SCMP_CMP_LE'].includes(String(a.op || '')),
  );
}

/**
 * Deterministic server-side seccomp policy evaluator.
 * Checks real structural security properties rather than keyword matching.
 */
export function evaluateHardenedSeccompPolicy(
  scenario: SeccompInstanceScenario,
  rawSubmission: string,
): SeccompPolicyEvaluation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawSubmission);
  } catch {
    return {
      accepted: false,
      score: 0,
      checks: [
        {
          id: 'valid_json',
          label: 'Valid JSON document',
          passed: false,
          detail: 'Submission must be valid JSON matching the OCI/Kubernetes seccomp profile format.',
        },
      ],
      feedback: 'Policy rejected: invalid JSON. Paste the full remediated seccomp JSON object.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      accepted: false,
      score: 0,
      checks: [
        {
          id: 'valid_object',
          label: 'Seccomp object schema',
          passed: false,
          detail: 'Root JSON value must be an object with defaultAction, architectures, and syscalls.',
        },
      ],
      feedback: 'Policy rejected: root JSON value must be an object.',
    };
  }

  const doc = parsed as Partial<SeccompProfileDocument>;
  const defaultAction = String(doc.defaultAction || '').trim();
  const arches = Array.isArray(doc.architectures)
    ? doc.architectures.filter((x): x is string => typeof x === 'string').map((x) => x.trim())
    : [];
  const rules = Array.isArray(doc.syscalls)
    ? (doc.syscalls.filter((r): r is SeccompSyscallRule => Boolean(r && typeof r === 'object' && Array.isArray(r.names))) as SeccompSyscallRule[])
    : [];

  const checks: SeccompPolicyEvaluation['checks'] = [];

  // 1. Restrictive defaultAction
  const defaultOk = RESTRICTIVE_SECCOMP_ACTIONS.has(defaultAction);
  checks.push({
    id: 'default_action',
    label: 'Restrictive defaultAction',
    passed: defaultOk,
    detail: defaultOk
      ? `defaultAction is enforcing (${defaultAction}).`
      : `defaultAction must be restrictive (e.g. SCMP_ACT_ERRNO or SCMP_ACT_KILL_PROCESS), got "${defaultAction || 'missing'}".`,
  });

  // 2. Architecture coverage (closes compat ABI gap)
  const archOk = arches.includes(scenario.primaryArch) && arches.includes(scenario.missingCompatArch);
  checks.push({
    id: 'arch_coverage',
    label: 'Multi-ABI architecture coverage',
    passed: archOk,
    detail: archOk
      ? `Covers both ${scenario.primaryArch} and ${scenario.missingCompatArch}.`
      : `architectures[] must include both ${scenario.primaryArch} and ${scenario.missingCompatArch}.`,
  });

  // 3. Risky syscall blocked with no conflicting allow/log rule
  const riskyRules = getEffectiveRulesForSyscall(rules, scenario.riskySyscall);
  const riskyAllowed = riskyRules.some((r) => NON_ENFORCING_ACTIONS.has(String(r.action || '').trim()));
  const riskyExplicitlyDenied = riskyRules.some(isRuleEffectivelyDenying);
  const riskyOk = !riskyAllowed && (riskyExplicitlyDenied || defaultOk);
  checks.push({
    id: 'risky_syscall_blocked',
    label: `Block dangerous syscall (${scenario.riskySyscall})`,
    passed: riskyOk,
    detail: riskyOk
      ? `${scenario.riskySyscall} cannot execute under any allow/log rule.`
      : riskyAllowed
        ? `${scenario.riskySyscall} is still matched by SCMP_ACT_ALLOW or SCMP_ACT_LOG.`
        : `${scenario.riskySyscall} must be explicitly denied or blocked by restrictive defaultAction.`,
  });

  // 4. Decoy high-risk syscalls remain denied
  const unblockedDecoys = scenario.decoyDeniedSyscalls.filter((name) => {
    const matching = getEffectiveRulesForSyscall(rules, name);
    return matching.some((r) => NON_ENFORCING_ACTIONS.has(String(r.action || '').trim()));
  });
  const decoysOk = unblockedDecoys.length === 0 && defaultOk;
  checks.push({
    id: 'decoys_preserved',
    label: 'Preserve existing kernel syscall denials',
    passed: decoysOk,
    detail: decoysOk
      ? 'All previously denied dangerous kernel syscalls remain blocked.'
      : `Unblocked high-risk syscall(s): ${unblockedDecoys.join(', ') || 'missing restrictive defaultAction'}.`,
  });

  // 5. Conditional syscall either denied OR constrained via args filter
  const condRules = getEffectiveRulesForSyscall(rules, scenario.conditionalSyscall);
  const condHasUnrestrictedAllow = condRules.some(
    (r) => NON_ENFORCING_ACTIONS.has(String(r.action || '').trim()) && !hasValidArgRestriction(r, scenario.conditionalArgIndex),
  );
  const condDeniedOrConstrained =
    !condHasUnrestrictedAllow &&
    (condRules.length === 0
      ? defaultOk
      : condRules.some(isRuleEffectivelyDenying) ||
        condRules.some((r) => hasValidArgRestriction(r, scenario.conditionalArgIndex)));
  checks.push({
    id: 'conditional_syscall_guard',
    label: `Constrain or deny ${scenario.conditionalSyscall}`,
    passed: condDeniedOrConstrained,
    detail: condDeniedOrConstrained
      ? `${scenario.conditionalSyscall} is safely denied or constrained on arg index ${scenario.conditionalArgIndex}.`
      : `${scenario.conditionalSyscall} remains unconditionally allowed/logged without a valid args filter on index ${scenario.conditionalArgIndex}.`,
  });

  // 6. Required workload syscalls MUST stay allowed (anti-cheat: rejects blanket deny-all)
  const brokenWorkload = scenario.workloadRequiredSubset.filter((name) => {
    const matching = getEffectiveRulesForSyscall(rules, name);
    const explicitlyAllowed = matching.some((r) => String(r.action || '').trim() === 'SCMP_ACT_ALLOW');
    const explicitlyDenied = matching.some(isRuleEffectivelyDenying);
    return !explicitlyAllowed || explicitlyDenied;
  });
  const workloadOk = brokenWorkload.length === 0;
  checks.push({
    id: 'workload_preserved',
    label: 'Preserve required container workload syscalls',
    passed: workloadOk,
    detail: workloadOk
      ? `All required workload syscalls (${scenario.workloadRequiredSubset.join(', ')}) remain permitted.`
      : `Required service syscall(s) missing SCMP_ACT_ALLOW or blocked: ${brokenWorkload.join(', ')}.`,
  });

  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);
  const accepted = passedCount === checks.length;
  const failed = checks.filter((c) => !c.passed).map((c) => c.label);

  return {
    accepted,
    score,
    checks,
    feedback: accepted
      ? 'Hardened seccomp policy verified server-side: multi-ABI coverage, dangerous denials, argument constraint, and workload preservation all passed.'
      : `Policy verification failed (${passedCount}/${checks.length} checks). Fix: ${failed.join('; ')}.`,
  };
}

/**
 * Validates any of the 4 stages for the redesigned `cloud-seccomp-default` challenge.
 */
export function verifySeccompStageSubmission(params: {
  stageId: string;
  verifiedStageIds: Set<string>;
  submission: string;
  scenario: SeccompInstanceScenario;
}): {
  accepted: boolean;
  blockedByDependency: boolean;
  feedback: string;
  policyEvaluation?: SeccompPolicyEvaluation;
} {
  const deps: Record<string, string | null> = {
    seccomp_arch_gap: null,
    seccomp_risky_rule: 'seccomp_arch_gap',
    seccomp_conditional_gap: 'seccomp_risky_rule',
    seccomp_policy_patch: 'seccomp_conditional_gap',
  };
  const requiredPrev = deps[params.stageId];
  if (requiredPrev && !params.verifiedStageIds.has(requiredPrev)) {
    return {
      accepted: false,
      blockedByDependency: true,
      feedback: `Complete stage "${requiredPrev}" first before submitting this stage.`,
    };
  }

  const trimmed = (params.submission || '').trim();
  if (params.stageId === 'seccomp_arch_gap') {
    const ok = trimmed.toUpperCase() === params.scenario.missingCompatArch.toUpperCase();
    return {
      accepted: ok,
      blockedByDependency: false,
      feedback: ok
        ? `Stage 1 verified: compatibility ABI ${params.scenario.missingCompatArch} confirmed missing from architectures[].`
        : 'Not the missing compatibility architecture for this instance. Review your instance runtime ABI metadata (SCMP_ARCH_X86 vs SCMP_ARCH_X32).',
    };
  }

  if (params.stageId === 'seccomp_risky_rule') {
    const ok = trimmed.toLowerCase() === params.scenario.riskySyscall.toLowerCase();
    return {
      accepted: ok,
      blockedByDependency: false,
      feedback: ok
        ? `Stage 2 verified: ${params.scenario.riskySyscall} (${params.scenario.riskyAction}) identified as the exposed high-risk syscall.`
        : 'Incorrect syscall. Ignore decoy syscalls already set to SCMP_ACT_ERRNO and find the high-risk syscall set to SCMP_ACT_ALLOW or SCMP_ACT_LOG.',
    };
  }

  if (params.stageId === 'seccomp_conditional_gap') {
    const [syscallPart, actionPart] = trimmed.split(':').map((s) => (s || '').trim());
    const syscallOk = syscallPart?.toLowerCase() === params.scenario.conditionalSyscall.toLowerCase();
    const actionOk = Boolean(actionPart && RESTRICTIVE_SECCOMP_ACTIONS.has(actionPart.toUpperCase()));
    const ok = syscallOk && actionOk;
    return {
      accepted: ok,
      blockedByDependency: false,
      feedback: ok
        ? `Stage 3 verified: ${params.scenario.conditionalSyscall} lacks an argument filter and requires enforcing action ${actionPart.toUpperCase()}.`
        : 'Submit `<syscall>:<restrictive_action>` (e.g. `clone:SCMP_ACT_ERRNO` or `unshare:SCMP_ACT_KILL_PROCESS`). Look for the permitted syscall lacking an `args` filter.',
    };
  }

  if (params.stageId === 'seccomp_policy_patch') {
    const evalRes = evaluateHardenedSeccompPolicy(params.scenario, trimmed);
    return {
      accepted: evalRes.accepted,
      blockedByDependency: false,
      feedback: evalRes.feedback,
      policyEvaluation: evalRes,
    };
  }

  return {
    accepted: false,
    blockedByDependency: false,
    feedback: 'Unknown seccomp stage identifier.',
  };
}

/**
 * Automated Direct Flag Extraction scanner used in tests & authoring validation.
 * Checks raw text, hex-decoded tokens, Base64-decoded tokens, and single-byte XOR (1..255)
 * brute-force recovery so no embedded or trivially encoded flag can slip into artifacts.
 */
export function scanArtifactForDirectFlags(
  content: string,
  forbiddenSubstrings: string[] = [],
): string[] {
  const findings: string[] = [];
  const raw = String(content || '');
  const flagRe = /(?:KALI3977|FLAG|CTF)\{[^{}\r\n]{4,80}\}/i;

  if (flagRe.test(raw)) {
    findings.push('plaintext_flag_pattern');
  }
  if (/seccomp_hex/i.test(raw)) {
    findings.push('forbidden_seccomp_hex_field');
  }

  for (const s of forbiddenSubstrings) {
    if (s && s.length >= 6 && raw.toLowerCase().includes(s.toLowerCase())) {
      findings.push(`forbidden_secret_substring:${s.slice(0, 6)}`);
    }
  }

  // Check hex-encoded blobs (raw hex + single-byte XOR 1..255)
  const hexTokens = raw.match(/\b[a-fA-F0-9]{16,}\b/g) || [];
  for (const tok of hexTokens) {
    if (tok.length % 2 !== 0) continue;
    const buf = Buffer.from(tok, 'hex');
    const decoded = buf.toString('utf8');
    if (flagRe.test(decoded)) {
      findings.push('hex_encoded_flag');
      continue;
    }
    for (let key = 1; key <= 255; key++) {
      const xored = Buffer.alloc(buf.length);
      for (let i = 0; i < buf.length; i++) {
        xored[i] = buf[i] ^ key;
      }
      const txt = xored.toString('utf8');
      if (flagRe.test(txt)) {
        findings.push(`xor_single_byte_flag:0x${key.toString(16)}`);
        break;
      }
    }
  }

  // Check Base64-like tokens
  const b64Tokens = raw.match(/[A-Za-z0-9+/]{16,}={0,2}/g) || [];
  for (const tok of b64Tokens) {
    try {
      const decoded = Buffer.from(tok, 'base64').toString('utf8');
      if (flagRe.test(decoded)) {
        findings.push('base64_encoded_flag');
      }
    } catch {
      // Ignore non-base64 tokens
    }
  }

  return Array.from(new Set(findings));
}
