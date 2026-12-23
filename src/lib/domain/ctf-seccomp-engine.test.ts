import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSeccompScenario,
  evaluateHardenedSeccompPolicy,
  scanArtifactForDirectFlags,
  verifySeccompStageSubmission,
} from './ctf-seccomp-engine.ts';

test('seccomp scenario contains ZERO embedded, hex, base64, or XOR-recoverable flags', () => {
  for (const seed of ['seed-alpha-001', 'seed-beta-002', 'seed-gamma-003', 'seed-delta-004', 'seed-epsilon-005']) {
    const scenario = buildSeccompScenario(seed);
    const json = JSON.stringify(scenario.profile, null, 2);
    const findings = scanArtifactForDirectFlags(json, [
      seed,
      'block_ptrace_kexec_via_seccomp',
      'KALI3977{',
    ]);
    assert.deepEqual(findings, [], `Unexpected secret/flag findings for ${seed}: ${findings.join(', ')}`);
    assert.equal(scenario.profile.architectures.includes(scenario.missingCompatArch), false);
    // Verify decoy rules are genuinely denied and risky rule is non-enforcing
    assert.equal(scenario.profile.defaultAction, 'SCMP_ACT_ERRNO');
    const riskyRule = scenario.profile.syscalls.find((r) => r.names.includes(scenario.riskySyscall));
    assert.ok(riskyRule && (riskyRule.action === 'SCMP_ACT_ALLOW' || riskyRule.action === 'SCMP_ACT_LOG'));
  }
});

test('scanArtifactForDirectFlags catches legacy seccomp_hex XOR-0x3A flag exposure', () => {
  const xorHex = (text: string, key: number) =>
    Buffer.from(Buffer.from(text, 'utf8').map((b) => b ^ key)).toString('hex');
  const legacyPayload = JSON.stringify({
    defaultAction: 'SCMP_ACT_ERRNO',
    blocked: ['ptrace', 'kexec_load', 'init_module'],
    seccomp_hex: xorHex('KALI3977{block_ptrace_kexec_via_seccomp}', 0x3a),
  });
  const findings = scanArtifactForDirectFlags(legacyPayload);
  assert.ok(findings.includes('forbidden_seccomp_hex_field'));
  assert.ok(findings.some((f) => f.startsWith('xor_single_byte_flag:0x3a')));
});

test('seccomp multi-stage verification enforces dependencies and exact instance values', () => {
  const scenario = buildSeccompScenario('instance-test-seed-77');
  const verified = new Set<string>();

  // Cannot skip Stage 1 to submit Stage 2
  const skipAttempt = verifySeccompStageSubmission({
    stageId: 'seccomp_risky_rule',
    verifiedStageIds: verified,
    submission: scenario.riskySyscall,
    scenario,
  });
  assert.equal(skipAttempt.accepted, false);
  assert.equal(skipAttempt.blockedByDependency, true);

  // Stage 1: missing compat arch
  const s1Bad = verifySeccompStageSubmission({
    stageId: 'seccomp_arch_gap',
    verifiedStageIds: verified,
    submission: 'SCMP_ARCH_ARM64',
    scenario,
  });
  assert.equal(s1Bad.accepted, false);
  const s1Ok = verifySeccompStageSubmission({
    stageId: 'seccomp_arch_gap',
    verifiedStageIds: verified,
    submission: scenario.missingCompatArch,
    scenario,
  });
  assert.equal(s1Ok.accepted, true);
  verified.add('seccomp_arch_gap');

  // Stage 2: decoy denied syscall rejected, true risky syscall accepted
  const s2Decoy = verifySeccompStageSubmission({
    stageId: 'seccomp_risky_rule',
    verifiedStageIds: verified,
    submission: 'kexec_load',
    scenario,
  });
  assert.equal(s2Decoy.accepted, false);
  const s2Ok = verifySeccompStageSubmission({
    stageId: 'seccomp_risky_rule',
    verifiedStageIds: verified,
    submission: scenario.riskySyscall,
    scenario,
  });
  assert.equal(s2Ok.accepted, true);
  verified.add('seccomp_risky_rule');

  // Stage 3: conditional syscall + enforcing action
  const s3Bad = verifySeccompStageSubmission({
    stageId: 'seccomp_conditional_gap',
    verifiedStageIds: verified,
    submission: `${scenario.conditionalSyscall}:SCMP_ACT_LOG`,
    scenario,
  });
  assert.equal(s3Bad.accepted, false);
  const s3Ok = verifySeccompStageSubmission({
    stageId: 'seccomp_conditional_gap',
    verifiedStageIds: verified,
    submission: `${scenario.conditionalSyscall}:SCMP_ACT_ERRNO`,
    scenario,
  });
  assert.equal(s3Ok.accepted, true);
  verified.add('seccomp_conditional_gap');

  // Stage 4: blanket deny-all cheat MUST fail workload preservation check
  const denyAllCheat = JSON.stringify({
    defaultAction: 'SCMP_ACT_KILL_PROCESS',
    architectures: [scenario.primaryArch, scenario.missingCompatArch],
    syscalls: [],
  });
  const s4Cheat = evaluateHardenedSeccompPolicy(scenario, denyAllCheat);
  assert.equal(s4Cheat.accepted, false);
  assert.equal(s4Cheat.checks.find((c) => c.id === 'workload_preserved')?.passed, false);

  // Stage 4: original unpatched profile MUST fail
  const s4Orig = evaluateHardenedSeccompPolicy(scenario, JSON.stringify(scenario.profile));
  assert.equal(s4Orig.accepted, false);

  // Stage 4: genuinely hardened profile that preserves workload PASSES
  const hardened = structuredClone(scenario.profile);
  hardened.architectures = [scenario.primaryArch, scenario.missingCompatArch];
  hardened.syscalls = hardened.syscalls.map((rule) => {
    if (rule.names.includes(scenario.riskySyscall)) {
      return { names: [scenario.riskySyscall], action: 'SCMP_ACT_ERRNO' };
    }
    if (rule.names.includes(scenario.conditionalSyscall)) {
      return {
        names: [scenario.conditionalSyscall],
        action: 'SCMP_ACT_ALLOW',
        args: [
          {
            index: scenario.conditionalArgIndex,
            value: parseInt(scenario.conditionalMaskHex, 16),
            op: 'SCMP_CMP_MASKED_EQ',
            valueTwo: 0,
          },
        ],
      };
    }
    return rule;
  });

  const s4Pass = verifySeccompStageSubmission({
    stageId: 'seccomp_policy_patch',
    verifiedStageIds: verified,
    submission: JSON.stringify(hardened),
    scenario,
  });
  assert.equal(s4Pass.accepted, true);
  assert.equal(s4Pass.policyEvaluation?.score, 100);
});
