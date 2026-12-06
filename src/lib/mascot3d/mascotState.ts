import type { NavSection } from '../../types/kali';
import type { HudFeedPayload } from '../../components/dashboard/DashboardHudWidgets';
import type { ResolvedEvolutionProgress } from '../domain/character-evolution';
import type { NormalizedCompetitionItem } from '../domain/ctf-home';

// ============================================================================
// 1. MASCOT KINEMATIC ANIMATION STATE (PURE, ZERO-ALLOCATION)
// ============================================================================

export type MascotGazeTarget = 'center' | 'terminal-left' | 'network-right' | 'viewer';

export interface MascotPose {
  /** 0 = eyes fully open, 1 = eyes fully closed */
  blinkAmount: number;
  /** Gentle idle breathing offset (0..1) */
  breathPhase: number;
  /** Torso gentle sway (radians) */
  bodySwayZ: number;
  /** Torso slight lean forward toward screen (radians) */
  bodyLeanX: number;
  /** Head orientation (radians) */
  headYaw: number;
  headPitch: number;
  headRoll: number;
  /** Eye pupil offset inside eye socket */
  eyeOffsetX: number;
  eyeOffsetY: number;
  /** Active gaze target */
  gazeTarget: MascotGazeTarget;
  /** Typing burst intensity (0 = resting/reading, 1 = active typing) */
  typingIntensity: number;
  /** Individual hand lift offsets for natural typing motion */
  leftHandLift: number;
  rightHandLift: number;
  leftFingerPhase: number;
  rightFingerPhase: number;
  /** Friendly celebration / wave reaction blend (0..1) */
  reactionStrength: number;
  /** Right arm wave angle during reaction (radians) */
  waveAngle: number;
  /** Smile boost during friendly reaction (0..1) */
  smileBoost: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes natural, non-constant mascot animation pose for any elapsed timestamp.
 * All motion stays subtle, organic, and pauses cleanly when reducedMotion is enabled.
 */
export function computeMascotPose(
  elapsedSec: number,
  reactionRemainingSec = 0,
  reducedMotion = false,
): MascotPose {
  const safeT = Number.isFinite(elapsedSec) && elapsedSec >= 0 ? elapsedSec : 0;
  const reactionDuration = 2.4;
  const clampedReaction = Math.max(0, Math.min(reactionDuration, reactionRemainingSec));

  if (reducedMotion) {
    return {
      blinkAmount: 0,
      breathPhase: 0.5,
      bodySwayZ: 0,
      bodyLeanX: 0.02,
      headYaw: 0.04,
      headPitch: 0.02,
      headRoll: 0,
      eyeOffsetX: 0,
      eyeOffsetY: 0,
      gazeTarget: 'viewer',
      typingIntensity: 0,
      leftHandLift: 0,
      rightHandLift: 0,
      leftFingerPhase: 0,
      rightFingerPhase: 0,
      reactionStrength: 0,
      waveAngle: 0,
      smileBoost: clampedReaction > 0 ? 0.65 : 0.15,
    };
  }

  // 1. Reaction envelope (smooth ease in & out over 2.4s)
  let reactionStrength = 0;
  if (clampedReaction > 0) {
    const progress = 1 - clampedReaction / reactionDuration;
    const easeIn = smoothstep(0, 0.16, progress);
    const easeOut = 1 - smoothstep(0.72, 1, progress);
    reactionStrength = easeIn * easeOut;
  }

  // 2. Natural irregular blinking (~4.3s cycle with occasional double-blink every 3rd cycle)
  const blinkPeriod = 4.35;
  const cycleIndex = Math.floor(safeT / blinkPeriod);
  const cycleT = safeT % blinkPeriod;
  let blinkAmount = 0;
  const primaryBlinkStart = 3.65;
  const blinkHalfDur = 0.085;
  if (cycleT >= primaryBlinkStart && cycleT <= primaryBlinkStart + blinkHalfDur * 2) {
    const local = (cycleT - primaryBlinkStart) / blinkHalfDur;
    blinkAmount = local <= 1 ? smoothstep(0, 1, local) : smoothstep(0, 1, 2 - local);
  } else if (
    cycleIndex % 3 === 1 &&
    cycleT >= primaryBlinkStart + 0.28 &&
    cycleT <= primaryBlinkStart + 0.28 + blinkHalfDur * 2
  ) {
    const local = (cycleT - (primaryBlinkStart + 0.28)) / blinkHalfDur;
    blinkAmount = (local <= 1 ? smoothstep(0, 1, local) : smoothstep(0, 1, 2 - local)) * 0.85;
  }

  // 3. Calm breathing (~0.34 Hz) & subtle body sway (~0.19 Hz)
  const breathPhase = 0.5 + 0.5 * Math.sin(safeT * 2.15);
  const bodySwayZ = Math.sin(safeT * 1.18) * 0.018;

  // 4. Head gaze state machine (16-second natural rhythm: viewer -> terminal-left -> center -> network-right)
  const gazeCycle = safeT % 16.0;
  let targetYaw = 0.03;
  let targetPitch = 0.03;
  let targetRoll = 0.01;
  let gazeTarget: MascotGazeTarget = 'viewer';

  if (gazeCycle < 4.2) {
    // Looking warmly toward the viewer / center laptop
    gazeTarget = 'viewer';
    targetYaw = 0.04;
    targetPitch = -0.02;
    targetRoll = 0.02;
  } else if (gazeCycle < 8.4) {
    // Glancing left toward the Kali Terminal monitor
    const blend = smoothstep(4.2, 5.0, gazeCycle) * (1 - smoothstep(7.6, 8.4, gazeCycle));
    gazeTarget = blend > 0.35 ? 'terminal-left' : 'center';
    targetYaw = 0.04 - 0.29 * blend;
    targetPitch = -0.02 + 0.04 * blend;
    targetRoll = 0.02 - 0.045 * blend;
  } else if (gazeCycle < 11.8) {
    // Focused downward slightly at keyboard & main workspace
    const blend = smoothstep(8.4, 9.1, gazeCycle) * (1 - smoothstep(11.1, 11.8, gazeCycle));
    gazeTarget = 'center';
    targetYaw = 0.01;
    targetPitch = -0.02 + 0.11 * blend;
    targetRoll = -0.01 * blend;
  } else {
    // Glancing right toward the Network Topology monitor
    const blend = smoothstep(11.8, 12.6, gazeCycle) * (1 - smoothstep(15.1, 16.0, gazeCycle));
    gazeTarget = blend > 0.35 ? 'network-right' : 'viewer';
    targetYaw = 0.04 + 0.27 * blend;
    targetPitch = -0.02 + 0.03 * blend;
    targetRoll = 0.02 + 0.04 * blend;
  }

  // Subtle lean forward when inspecting monitors
  const inspectLean = gazeTarget === 'terminal-left' || gazeTarget === 'network-right' ? 0.045 : 0.018;
  const bodyLeanX = inspectLean + Math.sin(safeT * 0.72) * 0.012 - reactionStrength * 0.05;

  // Blend in joyful head nod & direct viewer gaze during reaction
  const headYaw = targetYaw * (1 - reactionStrength * 0.85) + 0.03 * reactionStrength;
  const headPitch =
    targetPitch * (1 - reactionStrength) +
    (-0.07 + Math.sin(safeT * 9.5) * 0.065) * reactionStrength +
    Math.sin(safeT * 2.15) * 0.012;
  const headRoll = targetRoll * (1 - reactionStrength) + Math.sin(safeT * 5.2) * 0.08 * reactionStrength;

  // Subtle eye lead slightly ahead of head turn
  const eyeOffsetX = Math.max(-0.045, Math.min(0.045, headYaw * 0.14));
  const eyeOffsetY = Math.max(-0.03, Math.min(0.03, -headPitch * 0.1));

  // 5. Natural typing bursts (active typing for ~3.4s, thoughtful pause for ~2.4s)
  const typingCycle = safeT % 5.8;
  const burstEnvelope =
    smoothstep(0.15, 0.55, typingCycle) * (1 - smoothstep(3.15, 3.65, typingCycle));
  const typingIntensity = burstEnvelope * (1 - reactionStrength);

  const leftKeyWave = Math.max(0, Math.sin(safeT * 10.5));
  const rightKeyWave = Math.max(0, Math.sin(safeT * 10.5 + 2.45));
  const leftHandLift = typingIntensity * (0.012 + leftKeyWave * 0.022);
  const rightHandLift = typingIntensity * (0.012 + rightKeyWave * 0.022);

  const waveAngle = reactionStrength * Math.sin(safeT * 11.0) * 0.34;
  const smileBoost = Math.min(1, 0.15 + reactionStrength * 0.85);

  return {
    blinkAmount,
    breathPhase,
    bodySwayZ,
    bodyLeanX,
    headYaw,
    headPitch,
    headRoll,
    eyeOffsetX,
    eyeOffsetY,
    gazeTarget: reactionStrength > 0.2 ? 'viewer' : gazeTarget,
    typingIntensity,
    leftHandLift,
    rightHandLift,
    leftFingerPhase: safeT * 12.0 * typingIntensity,
    rightFingerPhase: (safeT * 12.0 + 1.8) * typingIntensity,
    reactionStrength,
    waveAngle,
    smileBoost,
  };
}

// ============================================================================
// 2. CURATED CYBERSECURITY DISCOVERY CATALOG
// ============================================================================

export interface CyberDiscoveryItem {
  id: string;
  title: string;
  category: 'Tool' | 'Technology' | 'Cryptography' | 'Defense' | 'Network';
  summary: string;
  explanation: string;
  realWorldImpact: string;
  defenseTakeaway: string;
  relatedSection: NavSection;
  relatedActionLabel: string;
}

export const CYBER_DISCOVERIES: readonly CyberDiscoveryItem[] = [
  {
    id: 'wireshark-dpi',
    title: 'Wireshark Packet Dissection',
    category: 'Tool',
    summary: 'Inspects live network frames across hundreds of protocols to isolate anomalies and leaks.',
    explanation:
      'Wireshark captures raw frames via libpcap/Npcap and decodes every OSI layer from Ethernet headers up to TLS handshakes, DNS queries, and HTTP/2 streams.',
    realWorldImpact:
      'Incident responders rely on PCAP analysis to reconstruct lateral movement, identify plaintext credential exposure, and trace command-and-control beacons.',
    defenseTakeaway:
      'Use display filters like dns.qry.name or tls.handshake.type == 1 to pinpoint suspicious outbound sessions quickly during forensics.',
    relatedSection: 'learn-kali',
    relatedActionLabel: 'Practice in Kali CLI',
  },
  {
    id: 'ml-kem-pqc',
    title: 'ML-KEM (NIST FIPS 203)',
    category: 'Cryptography',
    summary: 'Module-lattice key encapsulation standardized to protect key exchange against quantum decryption.',
    explanation:
      'ML-KEM (formerly CRYSTALS-Kyber) relies on the hardness of Module Learning With Errors (MLWE), allowing two parties to establish a shared secret resistant to Shor’s algorithm.',
    realWorldImpact:
      'Hybrid TLS deployments combine X25519 with ML-KEM-768 today to neutralize "harvest now, decrypt later" collection against long-lived secrets.',
    defenseTakeaway:
      'Inventory asymmetric keys across TLS, SSH, and VPN gateways and prioritize hybrid post-quantum key exchange for sensitive data in transit.',
    relatedSection: 'academy',
    relatedActionLabel: 'Explore Crypto Academy',
  },
  {
    id: 'nmap-service-fingerprint',
    title: 'Nmap Service Fingerprinting',
    category: 'Tool',
    summary: 'Maps open ports, protocol banners, and OS TCP/IP stack quirks across authorized targets.',
    explanation:
      'Nmap sends crafted SYN, ACK, and application-layer probes to determine listening services, version metadata, and misconfigured firewall rules.',
    realWorldImpact:
      'Red and blue teams alike run authorized perimeter scans to catch shadow services, outdated SSH daemons, and unintended admin panels before attackers do.',
    defenseTakeaway:
      'Minimize exposed attack surface with default-deny egress/ingress rules and continuously diff external port inventories.',
    relatedSection: 'labs',
    relatedActionLabel: 'Launch Recon Lab',
  },
  {
    id: 'ebpf-runtime-security',
    title: 'eBPF Kernel Observability',
    category: 'Technology',
    summary: 'Runs verified sandboxed bytecode inside the Linux kernel for low-overhead runtime monitoring.',
    explanation:
      'Extended Berkeley Packet Filter (eBPF) hooks tracepoints, kprobes, and socket events safely inside the Linux kernel without loading unstable kernel modules.',
    realWorldImpact:
      'Modern cloud security tools use eBPF to detect container escapes, unexpected execve syscalls, and covert socket activity in real time.',
    defenseTakeaway:
      'Pair eBPF telemetry with immutable container images so unexpected binary execution triggers immediate high-signal alerts.',
    relatedSection: 'labs',
    relatedActionLabel: 'Open Linux Labs',
  },
  {
    id: 'parameterized-sql',
    title: 'Parameterized SQL Boundaries',
    category: 'Defense',
    summary: 'Separates compiled SQL syntax from untrusted user data so input can never alter query logic.',
    explanation:
      'Prepared statements transmit the query structure separately from bound parameter values, guaranteeing that quotes or SQL keywords stay inert literals.',
    realWorldImpact:
      'String-concatenated queries remain a leading cause of mass database exfiltration and authentication bypasses in legacy web services.',
    defenseTakeaway:
      'Enforce parameterized ORM queries or bound placeholders everywhere and validate dynamic identifiers like sort columns against strict allowlists.',
    relatedSection: 'ctf',
    relatedActionLabel: 'Try Web CTF Challenges',
  },
  {
    id: 'fido2-passkeys',
    title: 'FIDO2 & WebAuthn Passkeys',
    category: 'Technology',
    summary: 'Origin-bound public-key credentials that defeat credential stuffing and real-time phishing proxies.',
    explanation:
      'During login, the authenticator signs a server challenge bound strictly to the browser’s verified Relying Party origin—meaning lookalike domains never receive a valid signature.',
    realWorldImpact:
      'Organizations adopting phishing-resistant MFA eliminate attacker-in-the-middle session hijacking campaigns that easily bypass SMS and TOTP codes.',
    defenseTakeaway:
      'Require hardware-backed FIDO2 keys or passkeys for privileged admin consoles, cloud roots, and source-code repositories.',
    relatedSection: 'academy',
    relatedActionLabel: 'Study Auth Security',
  },
  {
    id: 'burp-intercept-proxy',
    title: 'Intercepting Web Proxies',
    category: 'Tool',
    summary: 'Inspects and replays HTTP/S requests to uncover broken access controls and logic flaws.',
    explanation:
      'Tools like Burp Suite sit between browser and server, exposing API parameters, cookies, CORS headers, and authorization tokens for systematic security testing.',
    realWorldImpact:
      'IDOR and broken object-level authorization bugs rarely appear in automated scanners but surface immediately during structured request replay.',
    defenseTakeaway:
      'Always enforce object ownership and role checks server-side on every endpoint rather than trusting hidden client fields.',
    relatedSection: 'ctf',
    relatedActionLabel: 'Enter CTF Arena',
  },
  {
    id: 'zero-trust-identity',
    title: 'Zero Trust Micro-Segmentation',
    category: 'Defense',
    summary: 'Verifies workload identity and least-privilege policy on every hop instead of trusting a flat LAN.',
    explanation:
      'Zero Trust eliminates implicit network trust by authenticating every user, device, and service via mutual TLS and short-lived scoped tokens.',
    realWorldImpact:
      'When a single phishing link compromises one endpoint, strict east-west segmentation prevents ransomware from traversing internal subnets.',
    defenseTakeaway:
      'Adopt mTLS between internal services, rotate short-lived credentials automatically, and isolate admin planes from user networks.',
    relatedSection: 'academy',
    relatedActionLabel: 'Explore Defense Paths',
  },
  {
    id: 'bgp-rpki-routing',
    title: 'BGP RPKI Route Validation',
    category: 'Network',
    summary: 'Uses cryptographic Route Origin Authorizations to prevent accidental or malicious IP hijacks.',
    explanation:
      'Resource Public Key Infrastructure (RPKI) allows network operators to sign which Autonomous Systems are authorized to announce specific IP prefixes.',
    realWorldImpact:
      'Without Route Origin Validation, misconfigured or hostile BGP announcements can silently redirect global internet traffic through unauthorized networks.',
    defenseTakeaway:
      'Publish ROAs for owned IP prefixes and ensure upstream transit providers drop RPKI-invalid announcements.',
    relatedSection: 'labs',
    relatedActionLabel: 'Explore Network Labs',
  },
  {
    id: 'tls13-pfs',
    title: 'TLS 1.3 Forward Secrecy',
    category: 'Cryptography',
    summary: 'Generates ephemeral per-session keys so compromising a server certificate cannot decrypt past traffic.',
    explanation:
      'TLS 1.3 removes legacy static RSA key transport and mandates ephemeral Diffie-Hellman (ECDHE) handshakes, shrinking latency to 1-RTT while hardening privacy.',
    realWorldImpact:
      'Even if an attacker later steals a web server’s private TLS key, previously recorded ciphertext remains unrecoverable without ephemeral session secrets.',
    defenseTakeaway:
      'Disable TLS 1.0/1.1, prefer TLS 1.3 with AEAD cipher suites (AES-GCM or ChaCha20-Poly1305), and enable HSTS.',
    relatedSection: 'books',
    relatedActionLabel: 'Read Security Library',
  },
] as const;

export function getCyberDiscoveryByIndex(index: number): CyberDiscoveryItem {
  const len = CYBER_DISCOVERIES.length;
  const normalized = ((Math.trunc(index) % len) + len) % len;
  return CYBER_DISCOVERIES[normalized];
}

// ============================================================================
// 3. REAL-DATA ADAPTERS FOR THE 5 FLOATING CARDS (ZERO FABRICATED STATS)
// ============================================================================

export interface FloatingLeaderboardRow {
  rank: number;
  publicName: string;
  score: number;
  level: number;
  isCurrentUser: boolean;
}

export interface FloatingLeaderboardData {
  rows: FloatingLeaderboardRow[];
  updatedLabel: string;
  hasLiveData: boolean;
  currentUserRank: number | null;
}

/**
 * Formats real leaderboard feed entries strictly using public display fields
 * (never exposes emails, UIDs, or private user fields).
 */
export function buildLeaderboardCardData(
  hudFeed: HudFeedPayload | null,
  limit = 4,
): FloatingLeaderboardData {
  const raw = Array.isArray(hudFeed?.leaderboard) ? hudFeed.leaderboard : [];
  const rows: FloatingLeaderboardRow[] = raw.slice(0, Math.max(1, limit)).map((entry, idx) => ({
    rank: typeof entry.rank === 'number' && entry.rank > 0 ? entry.rank : idx + 1,
    publicName: (entry.displayName || entry.username || 'Player').trim(),
    score: Number.isFinite(entry.xp) ? Math.max(0, Math.round(entry.xp)) : 0,
    level: Number.isFinite(entry.level) && entry.level > 0 ? Math.round(entry.level) : 1,
    isCurrentUser: Boolean(entry.isCurrentUser),
  }));

  const hasLiveData = rows.length > 0 && Boolean(hudFeed?.generatedAt);
  let updatedLabel = 'No rankings yet';
  if (hasLiveData && hudFeed?.generatedAt) {
    const parsed = Date.parse(hudFeed.generatedAt);
    if (Number.isFinite(parsed)) {
      const ageMin = Math.max(0, Math.round((Date.now() - parsed) / 60_000));
      updatedLabel = ageMin <= 1 ? 'Updated just now' : `Updated ${ageMin}m ago`;
    } else {
      updatedLabel = 'Synced';
    }
  }

  return {
    rows,
    updatedLabel,
    hasLiveData,
    currentUserRank:
      typeof hudFeed?.userRank === 'number' && hudFeed.userRank > 0 ? hudFeed.userRank : null,
  };
}

export interface FloatingPersonalProgressData {
  authenticated: boolean;
  displayName: string;
  xp: number;
  level: number;
  levelProgressPct: number;
  challengesCompleted: number;
  totalChallenges: number;
  completedLabs: number;
  learningProgressPct: number;
  completedLessons: number;
  totalLessons: number;
  skillsExplored: number;
  dailyStreak: number;
  nextMilestoneTitle: string;
  nextMilestoneDetail: string;
}

export function buildPersonalProgressCardData(input: {
  authenticated: boolean;
  displayName: string;
  xp: number;
  level: number;
  levelProgressPct: number;
  dailyStreak: number;
  solvedChallengesCount: number;
  totalChallengesCount: number;
  completedLabsCount: number;
  challenges: Array<{ solved?: boolean; category?: string; normalizedCategory?: string }>;
  courses?: NonNullable<HudFeedPayload['courses']>;
  achievementCatalog?: HudFeedPayload['achievementCatalog'];
  evolution: ResolvedEvolutionProgress;
}): FloatingPersonalProgressData {
  const courses = input.courses || [];
  let completedLessons = 0;
  let totalLessons = 0;
  const exploredSkills = new Set<string>();

  for (const c of courses) {
    const t = Math.max(1, c.totalLessons ?? 1);
    const d = Math.min(t, Math.max(0, c.completedLessons ?? 0));
    totalLessons += t;
    completedLessons += d;
    if (d > 0 && c.subjectArea) {
      exploredSkills.add(c.subjectArea.toLowerCase());
    }
  }

  for (const ch of input.challenges) {
    if (ch.solved) {
      const cat = (ch.normalizedCategory || ch.category || '').trim().toLowerCase();
      if (cat) exploredSkills.add(cat);
    }
  }

  const learningProgressPct =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  // Next real milestone: prefer first unearned backend achievement, else next evolution stage
  const nextLockedAchievement = (input.achievementCatalog || []).find((a) => !a.earned);
  const nextMilestoneTitle = nextLockedAchievement
    ? nextLockedAchievement.title
    : input.evolution.nextStage
      ? input.evolution.nextStage.name
      : 'Mastery Complete';

  const nextMilestoneDetail = nextLockedAchievement
    ? `+${nextLockedAchievement.xpBonus} XP reward`
    : input.evolution.nextStage
      ? `${input.evolution.xpNeededForNextStage.toLocaleString()} XP needed`
      : 'All core stages unlocked';

  return {
    authenticated: input.authenticated,
    displayName: input.displayName,
    xp: Math.max(0, Math.round(input.xp)),
    level: Math.max(1, Math.round(input.level)),
    levelProgressPct: Math.max(0, Math.min(100, Math.round(input.levelProgressPct))),
    challengesCompleted: Math.max(0, input.solvedChallengesCount),
    totalChallenges: Math.max(0, input.totalChallengesCount),
    completedLabs: Math.max(0, input.completedLabsCount),
    learningProgressPct,
    completedLessons,
    totalLessons,
    skillsExplored: exploredSkills.size,
    dailyStreak: Math.max(0, Math.round(input.dailyStreak)),
    nextMilestoneTitle,
    nextMilestoneDetail,
  };
}

export interface FloatingAchievementItem {
  id: number;
  title: string;
  description: string;
  xpBonus: number;
  earned: boolean;
  category: string;
}

export interface FloatingAchievementsData {
  earnedCount: number;
  totalCount: number;
  items: FloatingAchievementItem[];
}

export function buildAchievementsCardData(
  catalog: HudFeedPayload['achievementCatalog'] | undefined,
  limit = 3,
): FloatingAchievementsData {
  const list = Array.isArray(catalog) ? catalog : [];
  const earned = list.filter((a) => a.earned);
  const locked = list.filter((a) => !a.earned);

  // Show earned achievements first, filling remaining slots with real upcoming milestones
  const combined = [...earned, ...locked].slice(0, Math.max(1, limit)).map((a) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    xpBonus: Number.isFinite(a.xpBonus) ? Math.max(0, Math.round(a.xpBonus)) : 0,
    earned: Boolean(a.earned),
    category: a.category || 'Milestone',
  }));

  return {
    earnedCount: earned.length,
    totalCount: list.length,
    items: combined,
  };
}

export interface FloatingActivityEntry {
  id: string;
  kind: 'competition' | 'solve' | 'squad';
  headline: string;
  detail: string;
  targetSection: NavSection;
}

export function buildPlatformActivityCardData(input: {
  competitions: NormalizedCompetitionItem[];
  recentFlagSolves?: HudFeedPayload['recentFlagSolves'];
  squads?: HudFeedPayload['squads'];
  limit?: number;
}): FloatingActivityEntry[] {
  const limit = Math.max(1, input.limit ?? 3);
  const entries: FloatingActivityEntry[] = [];

  // 1. Live or upcoming competitions first
  const activeComps = input.competitions.filter((c) => c.phase === 'live' || c.phase === 'upcoming');
  for (const comp of activeComps.slice(0, 2)) {
    entries.push({
      id: `comp-${comp.key}`,
      kind: 'competition',
      headline: comp.name,
      detail: `${comp.statusLabel} · ${comp.capacityLabel}`,
      targetSection: 'tournaments',
    });
  }

  // 2. Recent verified CTF flag solves
  for (const solve of (input.recentFlagSolves || []).slice(0, 2)) {
    entries.push({
      id: `solve-${solve.id}`,
      kind: 'solve',
      headline: `${solve.solverName} solved ${solve.challengeTitle}`,
      detail: `${solve.category} · +${solve.pointsAwarded} pts`,
      targetSection: 'ctf',
    });
  }

  // 3. Active squads / community teams
  for (const squad of (input.squads || []).slice(0, 1)) {
    entries.push({
      id: `squad-${squad.teamId}`,
      kind: 'squad',
      headline: `Team ${squad.teamName}`,
      detail: `${squad.teamScore.toLocaleString()} pts · ${squad.members.length} members`,
      targetSection: 'community',
    });
  }

  return entries.slice(0, limit);
}
