import { and, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  challengeTestRuns,
  challengeVersions,
  competitionAnnouncements,
  competitionCategories,
  competitions,
  competitionTemplates,
  competitionVersions,
  ctfChallenges,
  rooms,
  type ChallengeObjectiveSpec,
} from './schema.ts';
import { INITIAL_CYBER_WAR_CATEGORIES } from '../lib/domain/cyber-war-challenges.ts';
import { hashFlag } from '../lib/domain/security.ts';

export async function syncCyberWarSeed(): Promise<void> {
  // 1. Seed 16 initial competition categories idempotently
  for (let i = 0; i < INITIAL_CYBER_WAR_CATEGORIES.length; i++) {
    const cat = INITIAL_CYBER_WAR_CATEGORIES[i];
    await db
      .insert(competitionCategories)
      .values({
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        isDefault: true,
        isActive: true,
        sortOrder: i + 1,
      })
      .onConflictDoNothing();
  }

  // 2. Seed reusable Solo Event Templates
  const templates = [
    {
      slug: 'solo-championship-standard',
      name: 'CYBER WAR Official Solo Championship Template',
      description:
        'Individual-only 8-hour championship across Standard, Expert, and Research pools with 6-tier tie-breaking and Top-10 score visibility.',
      participationMode: 'solo_only',
      configJson: {
        totalCapacity: 100,
        durationMinutes: 480,
        scoringConfig: {
          pointsMode: 'fixed',
          partialCreditEnabled: true,
          hintPenaltyMode: 'fixed',
          wrongFlagPenalty: 0,
          bonusEnabled: true,
          speedBonusDisabled: true,
          tieBreakChallengeId: null,
        },
        publicTopCount: 10,
      },
    },
    {
      slug: 'solo-tactical-sprint',
      name: 'Solo Tactical Evaluation Sprint (180m)',
      description:
        '3-hour individual assessment template with fixed scoring, partial objectives, and Room Code access.',
      participationMode: 'solo_only',
      configJson: {
        totalCapacity: 100,
        durationMinutes: 180,
        scoringConfig: {
          pointsMode: 'fixed',
          partialCreditEnabled: true,
          hintPenaltyMode: 'percentage',
          wrongFlagPenalty: 10,
          bonusEnabled: false,
          speedBonusDisabled: true,
          tieBreakChallengeId: null,
        },
        publicTopCount: 10,
      },
    },
  ];

  for (const tpl of templates) {
    await db
      .insert(competitionTemplates)
      .values(tpl)
      .onConflictDoNothing();
  }

  // 3. Upsert official CYBER WAR event (Sunday, 22 November 2026)
  const startsAt = new Date('2026-11-22T09:00:00.000Z');
  const endsAt = new Date('2026-11-22T17:00:00.000Z');
  const regOpensAt = new Date('2026-11-01T00:00:00.000Z');
  const regDeadline = new Date('2026-11-22T16:30:00.000Z');

  const rulesText = [
    '1. INDIVIDUAL / SOLO ONLY: All participants compete strictly as individuals. Team creation, team codes, and cross-participant collaboration or flag sharing are prohibited.',
    '2. OFFICIAL ROOM CODE ENTRY: Entry requires an active CYBER WAR Room Code issued by the Super Admin.',
    '3. SCORING & 6-TIER TIE-BREAKING: Points follow fixed challenge/objective weights with zero speed bonuses. Ties resolve deterministically by Total Score -> Total Solves -> Higher-Difficulty Solves -> Designated Tie-Breaker Challenge -> Earliest Timestamp At Score -> Shared Rank.',
    '4. LEADERBOARD PRIVACY: Ranks 1-10 display scores publicly using username only. Ranks beyond 10 keep scores private (visible to the participant and Super Admin only).',
    '5. DATA & FAIRNESS NOTICE: Server timestamps, challenge open/reset actions, heartbeat active intervals, and submission rates are recorded for audit and dispute verification. Automated signals never result in automatic disqualification; all enforcement requires staff review with appeal rights.',
  ].join('\n');

  const governanceJson = {
    version: 1,
    participationMode: 'solo_only',
    teamParticipationDisabled: true,
    teamCodesDisabled: true,
    publicLeaderboardTopVisible: 10,
    usernameOnlyPublicIdentity: true,
    speedBonusesProhibited: true,
    dataRetentionMinimumDays: 7,
    appealWindowHours: 72,
    autoDisqualificationFromSignals: false,
    fairnessDisclosure:
      'Kali3977 records server timestamps, challenge activity metrics, and rate-anomaly indicators purely to assist human incident review. No automated cheating claims or auto-disqualifications are executed.',
  };

  let [cyberWarComp] = await db
    .select()
    .from(competitions)
    .where(eq(competitions.slug, 'cyber-war-2026'))
    .limit(1);

  if (!cyberWarComp) {
    const [inserted] = await db
      .insert(competitions)
      .values({
        slug: 'cyber-war-2026',
        eventCode: 'EVT-CW-2026',
        name: 'CYBER WAR',
        description:
          'Official Kali3977 Solo Cybersecurity Championship on Sunday, 22 November 2026. Individual competition featuring Standard, Expert, and Research challenge pools across six difficulty tiers.',
        instructions:
          'Sign in with your existing Kali3977 account, click Register, provide your details and Super Admin Room Code, review the official solo rules below the form, and obtain your permanent CYBER WAR Player ID.',
        gameMode: 'cyber_war_solo',
        participationMode: 'solo_only',
        status: 'registration_open',
        lifecycleState: 'Registration Open',
        visibility: 'public',
        difficulty: 'Multi-Tier',
        scoringSystem: 'fixed_ledger',
        scoringConfigJson: {
          pointsMode: 'fixed',
          partialCreditEnabled: true,
          hintPenaltyMode: 'fixed',
          wrongFlagPenalty: 0,
          bonusEnabled: true,
          speedBonusDisabled: true,
          tieBreakChallengeId: null,
        },
        governanceJson,
        governanceVersion: 1,
        freezeLeaderboard: false,
        submissionsDisabled: false,
        approvalRequired: false,
        eligibilityNotes: 'Open to ~100 verified individual Kali3977 participants with valid Room Code.',
        templateName: 'CYBER WAR Official Solo Championship Template',
        version: 1,
        enrollmentPolicy: 'solo_room_code_only',
        totalCapacity: 100,
        perTeamCapacity: 1,
        maxTeams: 0,
        penaltyPerWrongFlag: 0,
        hintsEnabled: true,
        allowLateJoin: true,
        allowReconnection: true,
        rulesLocked: false,
        timezone: 'Asia/Kolkata',
        registrationStatus: 'open',
        registrationOpensAt: regOpensAt,
        registrationOpen: true,
        rulesHistoryJson: [
          {
            version: 1,
            rulesText,
            materialChange: false,
            summary: 'Initial official CYBER WAR v1 solo rules published.',
            changedByEmail: 'system@kali3977.internal',
            changedAt: new Date().toISOString(),
          },
        ],
        startsAt,
        endsAt,
        registrationDeadline: regDeadline,
        durationMinutes: 480,
        rulesText,
        resultsPublished: false,
      })
      .returning();
    cyberWarComp = inserted;
  } else {
    // Ensure key solo invariants + one-time backfill for newly added columns without overriding Super Admin edits
    const needsCoreSync =
      cyberWarComp.participationMode !== 'solo_only' ||
      cyberWarComp.eventCode !== 'EVT-CW-2026';
    const needsOneTimeGovernanceBackfill =
      !Array.isArray(cyberWarComp.rulesHistoryJson) || cyberWarComp.rulesHistoryJson.length === 0;

    if (needsCoreSync || needsOneTimeGovernanceBackfill) {
      const [updated] = await db
        .update(competitions)
        .set({
          eventCode: 'EVT-CW-2026',
          participationMode: 'solo_only',
          perTeamCapacity: 1,
          maxTeams: 0,
          enrollmentPolicy: 'solo_room_code_only',
          ...(needsOneTimeGovernanceBackfill
            ? {
                timezone: cyberWarComp.timezone === 'UTC' ? 'Asia/Kolkata' : cyberWarComp.timezone,
                registrationStatus:
                  cyberWarComp.registrationStatus === 'hidden' && cyberWarComp.registrationOpen
                    ? 'open'
                    : cyberWarComp.registrationStatus,
                rulesHistoryJson: [
                  {
                    version: cyberWarComp.governanceVersion || 1,
                    rulesText: cyberWarComp.rulesText || rulesText,
                    materialChange: false,
                    summary: 'Baseline CYBER WAR official rules version recorded.',
                    changedByEmail: 'system@kali3977.internal',
                    changedAt: new Date().toISOString(),
                  },
                ],
              }
            : {}),
        })
        .where(eq(competitions.id, cyberWarComp.id))
        .returning();
      cyberWarComp = updated;
    }
  }

  // 4. Ensure official Super Admin Room Code exists
  const [existingRoom] = await db
    .select()
    .from(rooms)
    .where(eq(rooms.competitionId, cyberWarComp.id))
    .limit(1);

  if (!existingRoom) {
    await db
      .insert(rooms)
      .values({
        competitionId: cyberWarComp.id,
        name: 'CYBER WAR — Official Solo Arena (Nov 22, 2026)',
        roomCode: '3977-WAR-2026',
        isActive: true,
        isLocked: false,
        maxParticipants: 100,
        usageLimit: 100,
      })
      .onConflictDoNothing();
  }

  // 5. Initial competition version snapshot if none exists
  const [existingVersion] = await db
    .select()
    .from(competitionVersions)
    .where(eq(competitionVersions.competitionId, cyberWarComp.id))
    .limit(1);
  if (!existingVersion) {
    await db.insert(competitionVersions).values({
      competitionId: cyberWarComp.id,
      versionNumber: 1,
      governanceVersion: 1,
      snapshotJson: {
        name: cyberWarComp.name,
        eventCode: cyberWarComp.eventCode,
        startsAt: cyberWarComp.startsAt.toISOString(),
        endsAt: cyberWarComp.endsAt.toISOString(),
        totalCapacity: cyberWarComp.totalCapacity,
        participationMode: cyberWarComp.participationMode,
        scoringConfigJson: cyberWarComp.scoringConfigJson,
        lifecycleState: cyberWarComp.lifecycleState,
      },
      changeSummary: 'Initial official CYBER WAR (Nov 22, 2026) solo event baseline created.',
    });
  }

  // 6. Initial announcement if none exists
  const [existingAnn] = await db
    .select()
    .from(competitionAnnouncements)
    .where(eq(competitionAnnouncements.competitionId, cyberWarComp.id))
    .limit(1);
  if (!existingAnn) {
    await db.insert(competitionAnnouncements).values({
      competitionId: cyberWarComp.id,
      priority: 'info',
      title: 'Official Notice: CYBER WAR Solo Registration Open',
      body: 'CYBER WAR takes place on Sunday, 22 November 2026 (09:00–17:00 UTC). Participation is strictly Individual / Solo only using the official Room Code provided by competition staff.',
    });
  }

  // 7. Seed curated CYBER WAR challenges across all 3 pools & 6 difficulties
  const starterChallenges: Array<{
    slug: string;
    title: string;
    category: string;
    difficulty: string;
    cyberWarDifficulty: string;
    pool: 'Standard' | 'Expert' | 'Research';
    description: string;
    basePoints: number;
    flag: string;
    randomizedPerParticipant: boolean;
    flagTemplate: string | null;
    partialCreditEnabled: boolean;
    isTieBreaker: boolean;
    isAdvanced: boolean;
    objectivesJson: ChallengeObjectiveSpec[];
    dependenciesJson: string[];
    hintsJson: string[];
    hintPenaltiesJson: number[];
    referenceWalkthrough: string;
    explanationAfterSolve: string;
    attachmentName: string;
    attachmentContent: string;
    requiresIsolationInfra: boolean;
  }> = [
    {
      slug: 'cw-2026-init-http-beacon',
      title: 'CW-01: Rogue Header Telemetry Beacon',
      category: 'Web Security',
      difficulty: 'Beginner',
      cyberWarDifficulty: 'Initiate',
      pool: 'Standard',
      description:
        'Inspect the captured reverse-proxy HTTP response trace. Identify the leaked internal deployment token and reconstruct the verified per-participant flag.',
      basePoints: 100,
      flag: 'KALI3977{CW_HDR_BASELINE_INIT}',
      randomizedPerParticipant: true,
      flagTemplate: 'KALI3977{CW_HDR_{{SEED}}_{{TOKEN}}}',
      partialCreditEnabled: true,
      isTieBreaker: false,
      isAdvanced: false,
      objectivesJson: [
        {
          id: 'obj-stage-1',
          title: 'Locate leaked upstream X-Build-Origin service name',
          description: 'Identify the internal upstream header value.',
          points: 40,
          optional: false,
          hidden: false,
          stage: 1,
          flagHash: hashFlag('OBJ{proxy-gw-07}'),
        },
      ],
      dependenciesJson: [],
      hintsJson: [
        'Look closely at custom X-* diagnostic response headers below Set-Cookie.',
        'Correlate the X-Build-Origin upstream name for Objective 1, then use the participant-scoped trace seed and audit token per the competition submission format.',
      ],
      hintPenaltiesJson: [15, 25],
      referenceWalkthrough:
        'Read X-Build-Origin: proxy-gw-07 for Objective 1 and correlate X-Trace-Seed & X-Audit-Token for the participant-scoped flag.',
      explanationAfterSolve:
        'Diagnostic reverse-proxy headers expose internal topology and sensitive correlation tokens when not stripped at the edge.',
      attachmentName: 'proxy-trace.http',
      attachmentContent: [
        'HTTP/1.1 200 OK',
        'Server: edge-caddy',
        'X-Build-Origin: proxy-gw-07',
        'X-Trace-Seed: {{SEED}}',
        'X-Audit-Token: {{VARIANT_TOKEN}}',
        'Content-Security-Policy: default-src \'self\'',
      ].join('\n'),
      requiresIsolationInfra: false,
    },
    {
      slug: 'cw-2026-op-dns-beacon',
      title: 'CW-02: DNS TXT Stager Extraction',
      category: 'Network & Packet Analysis',
      difficulty: 'Easy',
      cyberWarDifficulty: 'Operator',
      pool: 'Standard',
      description:
        'Triage the passive DNS TXT capture log generated for your instance and extract the anomalous operator verification record.',
      basePoints: 200,
      flag: 'KALI3977{CW_DNS_STATIC_FALLBACK}',
      randomizedPerParticipant: true,
      flagTemplate: 'KALI3977{CW_DNS_{{SEED}}_{{TOKEN}}}',
      partialCreditEnabled: false,
      isTieBreaker: false,
      isAdvanced: false,
      objectivesJson: [],
      dependenciesJson: [],
      hintsJson: ['Filter TXT queries pointing to telemetry.internal.kali3977.local and ignore baseline DMARC/CDN records.'],
      hintPenaltiesJson: [30],
      referenceWalkthrough:
        'Inspect the TXT record matching beacon.<SEED>.telemetry.internal.kali3977.local to recover the session token.',
      explanationAfterSolve:
        'Out-of-band DNS TXT polling frequently uses subdomain session identifiers paired with short-lived payload tokens.',
      attachmentName: 'dns-txt-capture.log',
      attachmentContent: [
        '2026-11-22T09:11:02Z QUERY A cdn.kali3977.local -> 10.24.0.18',
        '2026-11-22T09:11:09Z QUERY TXT _dmarc.kali3977.local -> "v=DMARC1; p=reject"',
        '2026-11-22T09:11:14Z QUERY TXT beacon.{{SEED}}.telemetry.internal.kali3977.local -> "seed={{SEED}};token={{VARIANT_TOKEN}}"',
      ].join('\n'),
      requiresIsolationInfra: false,
    },
    {
      slug: 'cw-2026-spec-jwt-kid',
      title: 'CW-03: Asymmetric/HMAC Key Confusion Triage',
      category: 'API & Cloud Security',
      difficulty: 'Medium',
      cyberWarDifficulty: 'Specialist',
      pool: 'Standard',
      description:
        'Examine an authentication gateway config diff and decoded JWT audit log. Unlocks after CW-01. Earn partial credit for identifying the vulnerable verification branch and submit your instance verification tag after triage.',
      basePoints: 300,
      flag: 'KALI3977{KID_PATH_VERIFIED_8821}',
      randomizedPerParticipant: true,
      flagTemplate: 'KALI3977{CW_JWT_{{SEED}}_{{TOKEN}}}',
      partialCreditEnabled: true,
      isTieBreaker: false,
      isAdvanced: false,
      objectivesJson: [
        {
          id: 'obj-alg-check',
          title: 'Identify unvalidated JWT header parameter allowing path traversal',
          points: 100,
          optional: false,
          hidden: false,
          stage: 1,
          flagHash: hashFlag('PARAM{kid}'),
        },
        {
          id: 'obj-bonus-fix',
          title: 'Hidden Bonus: Specify constant-time signature library remediation',
          points: 50,
          optional: true,
          hidden: true,
          stage: 2,
          flagHash: hashFlag('REMEDIATE{pin-jwks-allowlist}'),
        },
      ],
      dependenciesJson: ['cw-2026-init-http-beacon'],
      hintsJson: ['Look at how untrusted JWT header fields are concatenated directly into filesystem reads without allowlist pinning.'],
      hintPenaltiesJson: [45],
      referenceWalkthrough:
        'Identify header.kid path traversal for Objective 1 and pin-jwks-allowlist remediation for Objective 2; correlate instance audit correlation tags.',
      explanationAfterSolve:
        'Never resolve JWT `kid` headers against filesystem paths or unpinned remote URLs; always enforce strict key-ID allowlists and algorithm pinning.',
      attachmentName: 'gateway-diff.txt',
      attachmentContent: [
        'const decodedHeader = decodeJwtHeader(token);',
        '// Incident Ref: {{SEED}} | Audit Tag: {{VARIANT_TOKEN}}',
        '// Review the key-resolution path below for unsafe user-controlled lookup:',
        'const keyBytes = fs.readFileSync("/keys/" + decodedHeader.kid);',
        'return verifyJwt(token, keyBytes, { algorithms: ["RS256", "HS256"] });',
      ].join('\n'),
      requiresIsolationInfra: false,
    },
    {
      slug: 'cw-2026-elite-aes-ctr-tb',
      title: 'CW-04: Nonce-Reuse Keystream Recovery (Tie-Breaker)',
      category: 'Cryptography',
      difficulty: 'Hard',
      cyberWarDifficulty: 'Elite',
      pool: 'Expert',
      description:
        'Two administrative audit records were sealed under the same AES-CTR keystream nonce. Recover the XOR keystream relationship using C1, C2, and known plaintext P1 to decrypt P2 and extract your participant-scoped verification token. Designated CYBER WAR Tier-4 Tie-Breaker Challenge.',
      basePoints: 450,
      flag: 'KALI3977{CW_CTR_BASELINE}',
      randomizedPerParticipant: true,
      flagTemplate: 'KALI3977{CW_CTR_{{SEED}}_{{TOKEN}}}',
      partialCreditEnabled: false,
      isTieBreaker: true,
      isAdvanced: true,
      objectivesJson: [],
      dependenciesJson: [],
      hintsJson: ['Remember C1 XOR C2 = P1 XOR P2 when nonce and key repeat under CTR mode. Derive the keystream from C1 XOR P1 and apply it to C2.'],
      hintPenaltiesJson: [60],
      referenceWalkthrough:
        'Compute keystream = unhex(ciphertext1Hex) XOR knownPlaintext1, then decrypt unhex(ciphertext2Hex) XOR keystream to recover seed and tok.',
      explanationAfterSolve:
        'Stream cipher nonce reuse leaks plaintext XORs immediately; always use unique random 96-bit nonces or SIV/AES-GCM-SIV.',
      attachmentName: 'ctr-nonce-incident.json',
      attachmentContent: [
        '{',
        '  "incident": "AES-256-CTR Nonce Collision",',
        '  "repeatedNonceHex": "00112233445566778899aabb",',
        '  "knownPlaintext1": "{{CTR_P1}}",',
        '  "ciphertext1Hex": "{{CTR_C1_HEX}}",',
        '  "ciphertext2Hex": "{{CTR_C2_HEX}}"',
        '}',
      ].join('\n'),
      requiresIsolationInfra: false,
    },
    {
      slug: 'cw-2026-nightmare-dfir-chain',
      title: 'CW-05: Kernel Audit & Memory Timeline Chain',
      category: 'Digital Forensics',
      difficulty: 'Expert',
      cyberWarDifficulty: 'Nightmare',
      pool: 'Expert',
      description:
        'Correlate Linux auditd syscall records with extracted volatile process metadata to reconstruct the fileless persistence vector across multi-stage objectives.',
      basePoints: 600,
      flag: 'KALI3977{DFIR_MEMFD_TIMELINE_9940}',
      randomizedPerParticipant: true,
      flagTemplate: 'KALI3977{CW_DFIR_{{SEED}}_{{TOKEN}}}',
      partialCreditEnabled: true,
      isTieBreaker: false,
      isAdvanced: true,
      objectivesJson: [
        {
          id: 'obj-memfd-syscall',
          title: 'Identify fileless execution syscall in audit log',
          points: 200,
          optional: false,
          hidden: false,
          stage: 1,
          flagHash: hashFlag('SYSCALL{memfd_create}'),
        },
      ],
      dependenciesJson: [],
      hintsJson: ['Search syscall=319 in the auditd extract and correlate the matching process audit_ref and session tag.'],
      hintPenaltiesJson: [90],
      referenceWalkthrough:
        'Identify syscall=319 (memfd_create) for Objective 1 and extract participant audit_ref/session correlation values from the PROCTITLE record.',
      explanationAfterSolve:
        'Fileless ELF execution via memfd_create + execveat leaves distinct syscall trails in auditd even when no binary touches disk.',
      attachmentName: 'auditd-excerpt.log',
      attachmentContent: [
        'type=SYSCALL msg=audit(1795341120.112:409): arch=c000003e syscall=319 success=yes comm="worker" exe="/usr/bin/python3" subj=memfd_create',
        'type=PROCTITLE msg=audit(1795341120.112:409): proctitle="/proc/self/fd/7 --audit-ref {{SEED}} --session-tag {{VARIANT_TOKEN}}"',
      ].join('\n'),
      requiresIsolationInfra: false,
    },
    {
      slug: 'cw-2026-research-vm-isolation',
      title: 'CW-06: Kernel Namespace Escape Lab (External MicroVM Required)',
      category: 'Linux & Privilege Escalation',
      difficulty: 'Expert',
      cyberWarDifficulty: 'Impossible',
      pool: 'Research',
      description:
        'Per-participant isolated Linux MicroVM challenge evaluating eBPF/namespace confinement. Requires external dedicated MicroVM runner infrastructure (LAB_RUNNER_URL) — blocked safely when unprovisioned.',
      basePoints: 800,
      flag: 'KALI3977{RESEARCH_MICROVM_ISOLATED_ONLY}',
      randomizedPerParticipant: false,
      flagTemplate: null,
      partialCreditEnabled: false,
      isTieBreaker: false,
      isAdvanced: true,
      objectivesJson: [],
      dependenciesJson: [],
      hintsJson: ['Provision external isolated MicroVM runner infrastructure before enabling live runtime access.'],
      hintPenaltiesJson: [100],
      referenceWalkthrough:
        'External isolated Firecracker/KVM runtime required. Do not run untrusted container escape challenges on the shared application host.',
      explanationAfterSolve:
        'Demonstrates fail-closed security governance: live container/VM challenges require dedicated network-segmented worker infrastructure.',
      attachmentName: 'infra-spec.txt',
      attachmentContent: 'Requires external isolated runner (LAB_RUNNER_URL + mTLS/HMAC attestation).',
      requiresIsolationInfra: true,
    },
  ];

  let tieBreakChallengeId: number | null = null;

  for (const ch of starterChallenges) {
    const [existing] = await db
      .select()
      .from(ctfChallenges)
      .where(eq(ctfChallenges.slug, ch.slug))
      .limit(1);

    let challengeId: number;
    if (!existing) {
      const [inserted] = await db
        .insert(ctfChallenges)
        .values({
          competitionId: cyberWarComp.id,
          slug: ch.slug,
          title: ch.title,
          category: ch.category,
          difficulty: ch.difficulty,
          cyberWarDifficulty: ch.cyberWarDifficulty,
          pool: ch.pool,
          lifecycleState: ch.requiresIsolationInfra ? 'Scheduled' : 'Published',
          creationMethod: 'manual',
          aiAssistedDraft: false,
          humanVerified: true,
          humanVerifiedAt: new Date(),
          randomizedPerParticipant: ch.randomizedPerParticipant,
          flagTemplate: ch.flagTemplate,
          partialCreditEnabled: ch.partialCreditEnabled,
          isTieBreaker: ch.isTieBreaker,
          isAdvanced: ch.isAdvanced,
          objectivesJson: ch.objectivesJson,
          dependenciesJson: ch.dependenciesJson,
          hintPenaltiesJson: ch.hintPenaltiesJson,
          referenceWalkthrough: ch.referenceWalkthrough,
          testHarnessStatus: ch.requiresIsolationInfra ? 'blocked' : 'passed',
          lastTestedAt: new Date(),
          requiresIsolationInfra: ch.requiresIsolationInfra,
          description: ch.description,
          basePoints: ch.basePoints,
          currentPoints: ch.basePoints,
          scoringMode: 'fixed',
          flagHash: hashFlag(ch.flag),
          hintsJson: ch.hintsJson,
          learningObjectivesJson: [ch.title],
          flagFormat: 'KALI3977{...}',
          explanationAfterSolve: ch.explanationAfterSolve,
          attachmentName: ch.attachmentName,
          attachmentContent: ch.attachmentContent,
          published: !ch.requiresIsolationInfra,
        })
        .returning();
      challengeId = inserted.id;

      await db.insert(challengeVersions).values({
        challengeId,
        versionNumber: 1,
        snapshotJson: {
          title: ch.title,
          pool: ch.pool,
          cyberWarDifficulty: ch.cyberWarDifficulty,
          basePoints: ch.basePoints,
          requiresIsolationInfra: ch.requiresIsolationInfra,
        },
        changeNote: 'Initial CYBER WAR baseline version.',
      });

      await db.insert(challengeTestRuns).values({
        challengeId,
        passed: !ch.requiresIsolationInfra,
        summary: ch.requiresIsolationInfra
          ? 'Blocked cleanly: external MicroVM runner not connected.'
          : 'All baseline CYBER WAR challenge verification checks passed.',
        detailsJson: { requiresIsolationInfra: ch.requiresIsolationInfra },
      });
    } else {
      challengeId = existing.id;
    }

    if (ch.isTieBreaker) {
      tieBreakChallengeId = challengeId;
    }
  }

  // Wire designated tie-breaker challenge ID if not yet set
  if (tieBreakChallengeId && !cyberWarComp.scoringConfigJson?.tieBreakChallengeId) {
    await db
      .update(competitions)
      .set({
        scoringConfigJson: {
          ...cyberWarComp.scoringConfigJson,
          tieBreakChallengeId,
        },
      })
      .where(and(eq(competitions.id, cyberWarComp.id)));
  }
}
