import { sampleHemisphereSurface } from './brainSurface';

export type BrainRegionId =
  | 'prefrontal-cortex'
  | 'motor-cortex'
  | 'parietal-cortex'
  | 'temporal-cortex'
  | 'occipital-cortex'
  | 'cerebellum'
  | 'brainstem-limbic';

export type DiscoveryCategoryId =
  | 'terminal-os'
  | 'security-tools'
  | 'networking'
  | 'cryptography'
  | 'digital-forensics'
  | 'cyber-defence'
  | 'web-security';

export type ZoomLevel = 1 | 2 | 3 | 4 | 5;

export type MicroAssetModelType =
  | 'kali-terminal'
  | 'linux-kernel-rack'
  | 'nmap-scanner'
  | 'wireshark-analyzer'
  | 'burp-proxy'
  | 'metasploit-console'
  | 'router-switch'
  | 'firewall'
  | 'packet-viz'
  | 'crypto-lock'
  | 'security-key'
  | 'microchip-pqc'
  | 'forensics-station'
  | 'malware-sandbox'
  | 'soc-shield'
  | 'ir-command-rack'
  | 'web-gateway'
  | 'api-auth-vault';

export type DeepArchitectureType =
  | 'linux-kernel-tree'
  | 'recon-radar'
  | 'packet-highway'
  | 'firewall-gate'
  | 'crypto-lattice'
  | 'forensics-platter'
  | 'soc-siem-matrix';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface LearningResource {
  title: string;
  url: string;
  source: string;
}

export interface TerminalPreviewSnippet {
  prompt: string;
  command: string;
  outputLines: string[];
}

export interface BrainRegionDefinition {
  id: BrainRegionId;
  name: string;
  shortLabel: string;
  anatomicalLabel: string;
  categoryId: DiscoveryCategoryId;
  categoryName: string;
  accentHex: string;
  anchor: Vec3Tuple;
  normal: Vec3Tuple;
  focusDistance: number;
  summary: string;
  neuralRole: string;
  kaliDomainCategory: string;
}

export interface BrainDiscoveryObject {
  id: string;
  index: number;
  name: string;
  shortLabel: string;
  regionId: BrainRegionId;
  categoryId: DiscoveryCategoryId;
  categoryName: string;
  accentHex: string;
  secondaryHex: string;
  modelType: MicroAssetModelType;
  deepType: DeepArchitectureType;
  /** True for the 28 high-priority flagship objects highlighted first at Level 2 */
  featured: boolean;
  anchor: Vec3Tuple;
  normal: Vec3Tuple;
  focusDistance: number;
  purpose: string;
  technicalExplanation: string;
  howItWorks: string;
  realWorldApplications: string[];
  officialDocUrl: string;
  officialDocLabel: string;
  learningResources: LearningResource[];
  relatedIds: string[];
  kaliDomainCategory: string;
  terminalExample?: TerminalPreviewSnippet;
  level4Title: string;
  level4Components: string[];
  level5Title: string;
  level5MicroDetail: string;
}

export interface ZoomLevelMeta {
  level: ZoomLevel;
  label: string;
  shortLabel: string;
  targetDistance: number;
  description: string;
}

export interface BrainNavSnapshot {
  zoomLevel: ZoomLevel;
  regionId: BrainRegionId | null;
  objectId: string | null;
}

export interface BrainComponentStats {
  neuralNodes: number;
  circuitPathwaySegments: number;
  synapseConnectors: number;
  microchipComponents: number;
  fiberOpticStrands: number;
  surfaceMicroDetails: number;
  cybersecurityDiscoveryObjects: number;
  totalGeneratedElements: number;
  renderedInstances: number;
  uniqueGeometryTypes: number;
  interactiveDiscoveryCount: number;
  loadedAssetModules: number;
  activeAnimations: number;
}

export const ZOOM_LEVELS: readonly ZoomLevelMeta[] = [
  {
    level: 1,
    label: 'Complete Brain',
    shortLabel: 'L1 Brain',
    targetDistance: 5.05,
    description: 'Full 20,000+ element cybernetic brain and 7 anatomical security regions.',
  },
  {
    level: 2,
    label: 'Anatomical Region',
    shortLabel: 'L2 Region',
    targetDistance: 3.75,
    description: 'Focused cortical lobe revealing regional circuit architecture and discovery hubs.',
  },
  {
    level: 3,
    label: 'Cybersecurity Object',
    shortLabel: 'L3 Object',
    targetDistance: 2.55,
    description: 'Detailed 3D hardware, tool, or protocol installation mounted on its PCB socket.',
  },
  {
    level: 4,
    label: 'Component Exploration',
    shortLabel: 'L4 Internal',
    targetDistance: 1.82,
    description: 'Exploded internal subsystems, switching engines, cipher rings, and data buses.',
  },
  {
    level: 5,
    label: 'Microscopic Exploration',
    shortLabel: 'L5 Micro',
    targetDistance: 1.24,
    description: 'Silicon die logic gates, gold nano-traces, individual nodes, and live signal packets.',
  },
] as const;

// Iconic Reference-2 hero camera framing showing both dense metallic hemispheres, central cyan core,
// deep cortical folds, and the luminous cyan fiber-optic cerebellum & brainstem
export const DEFAULT_CAMERA_POSITION: Vec3Tuple = { x: -2.92, y: 0.58, z: 3.94 };
export const DEFAULT_CAMERA_TARGET: Vec3Tuple = { x: 0, y: -0.04, z: -0.04 };
export const MIN_CAMERA_DISTANCE = 1.08;
export const MAX_CAMERA_DISTANCE = 7.4;

export const BRAIN_REGIONS: readonly BrainRegionDefinition[] = [
  {
    id: 'prefrontal-cortex',
    name: 'Prefrontal Cortex',
    shortLabel: 'Linux & Kali',
    anatomicalLabel: 'Frontal Lobe · Executive Command',
    categoryId: 'terminal-os',
    categoryName: 'Linux & Kali Terminal',
    accentHex: '#10b981',
    anchor: { x: 0.0, y: 0.28, z: 1.12 },
    normal: { x: 0.0, y: 0.24, z: 0.97 },
    focusDistance: 3.65,
    summary:
      'Executive command lobe integrating Kali Linux terminals, POSIX shell environments, kernel namespaces, file hierarchies, and process security.',
    neuralRole: 'Command execution, privilege boundaries, and Linux system orchestration.',
    kaliDomainCategory: 'linux',
  },
  {
    id: 'motor-cortex',
    name: 'Motor & Premotor Cortex',
    shortLabel: 'Tools',
    anatomicalLabel: 'Superior Frontal · Active Instrumentation',
    categoryId: 'security-tools',
    categoryName: 'Cybersecurity Tools',
    accentHex: '#22d3ee',
    anchor: { x: -0.64, y: 0.72, z: 0.30 },
    normal: { x: -0.60, y: 0.74, z: 0.30 },
    focusDistance: 3.6,
    summary:
      'Active instrumentation strip housing Nmap, Wireshark, Burp Suite, Metasploit, Hashcat, John the Ripper, and 50+ real security utilities.',
    neuralRole: 'Reconnaissance, protocol inspection, auditing, and authorized security testing.',
    kaliDomainCategory: 'pentest',
  },
  {
    id: 'parietal-cortex',
    name: 'Parietal Cortex',
    shortLabel: 'Networking',
    anatomicalLabel: 'Superior-Posterior · Spatial Routing',
    categoryId: 'networking',
    categoryName: 'Networking & Infrastructure',
    accentHex: '#2563eb',
    anchor: { x: 0.60, y: 0.72, z: -0.42 },
    normal: { x: 0.54, y: 0.74, z: -0.40 },
    focusDistance: 3.65,
    summary:
      'High-speed packet switching fabric encompassing routers, Layer-2/3 switches, stateful firewalls, DNS, TCP/IP, servers, and Zero Trust topology.',
    neuralRole: 'Packet transmission, routing tables, segmentation, and transport integrity.',
    kaliDomainCategory: 'network',
  },
  {
    id: 'temporal-cortex',
    name: 'Temporal Cortex',
    shortLabel: 'Cryptography',
    anatomicalLabel: 'Lateral Lobe · Cipher & Lattice Encoding',
    categoryId: 'cryptography',
    categoryName: 'Cryptography & PQC',
    accentHex: '#8b5cf6',
    anchor: { x: 1.0, y: -0.02, z: 0.12 },
    normal: { x: 0.98, y: -0.02, z: 0.15 },
    focusDistance: 3.55,
    summary:
      'Cryptographic processor array covering AES, RSA, ECC, SHA-3 hashing, digital signatures, hardware keys, ML-KEM, ML-DSA, and post-quantum resilience.',
    neuralRole: 'Confidentiality, authentication, key lifecycles, and quantum-resistant lattices.',
    kaliDomainCategory: 'crypto',
  },
  {
    id: 'occipital-cortex',
    name: 'Occipital Cortex',
    shortLabel: 'Forensics',
    anatomicalLabel: 'Posterior Lobe · Deep Evidence Vision',
    categoryId: 'digital-forensics',
    categoryName: 'Digital Forensics',
    accentHex: '#d946ef',
    anchor: { x: -0.46, y: 0.22, z: -1.14 },
    normal: { x: -0.36, y: 0.18, z: -0.92 },
    focusDistance: 3.6,
    summary:
      'Forensic reconstruction lobe dedicated to disk imaging, file recovery, RAM memory analysis, metadata extraction, and malware sandboxing.',
    neuralRole: 'Bit-exact evidence preservation, binary inspection, and incident timelines.',
    kaliDomainCategory: 'forensics',
  },
  {
    id: 'cerebellum',
    name: 'Cerebellum',
    shortLabel: 'Cyber Defence',
    anatomicalLabel: 'Posterior-Inferior · Fiber-Optic Defense',
    categoryId: 'cyber-defence',
    categoryName: 'Defensive Security & SOC',
    accentHex: '#f97316',
    anchor: { x: 0.48, y: -0.50, z: -0.72 },
    normal: { x: 0.48, y: -0.38, z: -0.78 },
    focusDistance: 3.5,
    summary:
      'High-bandwidth fiber-optic defense core coordinating SOC monitoring, SIEM correlation, IDS/IPS, threat intelligence, and incident response.',
    neuralRole: 'Continuous threat telemetry, automated containment, and resilience.',
    kaliDomainCategory: 'defensive',
  },
  {
    id: 'brainstem-limbic',
    name: 'Brainstem & Limbic Gateway',
    shortLabel: 'Web Security',
    anatomicalLabel: 'Central Inferior · Application Ingress',
    categoryId: 'web-security',
    categoryName: 'Web & API Security',
    accentHex: '#06b6d4',
    anchor: { x: 0.0, y: -0.58, z: 0.24 },
    normal: { x: 0.0, y: -0.34, z: 0.94 },
    focusDistance: 3.5,
    summary:
      'Application ingress conduit governing SQL injection defense, XSS mitigation, OAuth/WebAuthn authentication, API security, and access control.',
    neuralRole: 'Identity validation, input/query separation, and session protection.',
    kaliDomainCategory: 'web',
  },
] as const;

interface RawDiscoverySeed {
  slug: string;
  name: string;
  shortLabel?: string;
  modelType: MicroAssetModelType;
  purpose: string;
  technical: string;
  how: string;
  apps: string[];
  docUrl: string;
  docLabel: string;
  featured?: boolean;
  terminal?: TerminalPreviewSnippet;
}

interface RegionBlueprint {
  regionId: BrainRegionId;
  categoryId: DiscoveryCategoryId;
  categoryName: string;
  accentHex: string;
  secondaryHex: string;
  deepType: DeepArchitectureType;
  kaliDomainCategory: string;
  level4Title: string;
  level4Components: string[];
  level5Title: string;
  level5MicroDetail: string;
  defaultDocUrl: string;
  defaultDocLabel: string;
  seeds: RawDiscoverySeed[];
}

function makeSeed(
  slug: string,
  name: string,
  modelType: MicroAssetModelType,
  purpose: string,
  technical: string,
  how: string,
  apps: string[],
  docUrl: string,
  docLabel: string,
  featured = false,
  terminal?: TerminalPreviewSnippet,
): RawDiscoverySeed {
  return {
    slug,
    name,
    modelType,
    purpose,
    technical,
    how,
    apps,
    docUrl,
    docLabel,
    featured,
    terminal,
  };
}

/**
 * Generates compact, authentic domain seeds for each of the 7 regions so all 400 objects
 * represent real, distinct cybersecurity concepts, tools, protocols, and controls.
 */
function buildCategorySeeds(
  entries: Array<[string, string, MicroAssetModelType, string, string, string, boolean?]>,
  docUrl: string,
  docLabel: string,
  defaultApps: string[],
  terminalFactory?: (slug: string, name: string) => TerminalPreviewSnippet,
): RawDiscoverySeed[] {
  return entries.map(([slug, name, modelType, purpose, technical, how, featured]) =>
    makeSeed(
      slug,
      name,
      modelType,
      purpose,
      technical,
      how,
      defaultApps,
      docUrl,
      docLabel,
      Boolean(featured),
      terminalFactory ? terminalFactory(slug, name) : undefined,
    ),
  );
}

const REGION_BLUEPRINTS: RegionBlueprint[] = [
  // 1. LINUX & KALI (58 objects)
  {
    regionId: 'prefrontal-cortex',
    categoryId: 'terminal-os',
    categoryName: 'Linux & Kali Terminal',
    accentHex: '#10b981',
    secondaryHex: '#22d3ee',
    deepType: 'linux-kernel-tree',
    kaliDomainCategory: 'linux',
    level4Title: 'Shell-to-Kernel Subsystems & Namespace Tree',
    level4Components: ['POSIX Shell Parser', 'Ring-0 Syscall Gate', 'VFS /proc & /etc Nodes', 'UID/GID & Seccomp Filter'],
    level5Title: 'Syscall Instruction Bus & Memory Page Logic',
    level5MicroDetail: 'Inspecting nano-scale register latches, syscall vector gates, and page-table protection bits.',
    defaultDocUrl: 'https://www.kali.org/docs/',
    defaultDocLabel: 'Kali Linux Docs',
    seeds: buildCategorySeeds(
      [
        ['kali-linux-terminal', 'Kali Linux Terminal', 'kali-terminal', 'Primary Debian-based security workspace for ethical auditing and scripted CLI workflows.', 'Provides pre-packaged offensive/defensive utilities, Zsh completion, and isolated lab tooling.', 'Shell parses commands, resolves PATH binaries, and spawns child processes through kernel execve().', true],
        ['zsh-bash-shell', 'Shell Environment (Zsh / Bash)', 'kali-terminal', 'Interactive command interpreter enabling pipelines, redirection, and automation scripts.', 'Supports job control, environment variables, subshells, and POSIX scripting idioms.', 'Tokenizes command lines, expands variables/globs, wires stdout/stderr file descriptors, and forks processes.', true],
        ['command-execution-pipeline', 'Command Execution Pipeline', 'kali-terminal', 'Chains specialized single-purpose security utilities using standard I/O streams.', 'Connects grep, awk, sed, cut, and jq without intermediate temporary files.', 'Kernel pipe() allocates ring buffers transferring stdout of process A directly to stdin of process B.', true],
        ['linux-filesystem-hierarchy', 'Linux File System Hierarchy', 'linux-kernel-rack', 'Standardized directory layout separating binaries, config, logs, and virtual kernel state.', 'Maps /etc configs, /var logs, /bin tools, /proc runtime state, and /home user profiles.', 'Virtual File System (VFS) mounts block devices and pseudo-filesystems under a unified root tree.', true],
        ['linux-process-management', 'Process Management & Signals', 'linux-kernel-rack', 'Tracks process trees, scheduling priorities, parent-child lifecycles, and IPC signals.', 'Uses ps, top, kill, and /proc/[pid] to audit active workloads and detect rogue daemons.', 'Kernel task_struct tracks PID, namespaces, open file descriptors, and virtual memory maps.', false],
        ['linux-permissions-acl', 'POSIX Permissions & ACLs', 'linux-kernel-rack', 'Enforces discretionary read, write, and execute access across users and groups.', 'Covers chmod, chown, SUID/SGID, sticky bits, and extended POSIX ACL masks.', 'Kernel checks effective UID/GID and capability bits on every inode open() or execve() syscall.', false],
        ['linux-system-architecture', 'Linux Kernel & Ring Architecture', 'linux-kernel-rack', 'Separates unprivileged user-space processes from privileged ring-0 kernel hardware control.', 'Mediates memory paging, network sockets, block I/O, and cryptographic hardware calls.', 'CPU privilege rings trap user-space syscall instructions into audited kernel entry routines.', false],
        ['ssh-hardening', 'OpenSSH Client & Server', 'kali-terminal', 'Encrypted remote shell administration and secure port forwarding.', 'Supports Ed25519 keys, FIDO2 hardware keys, ProxyJump bastions, and Match blocks.', 'Negotiates encrypted transport channel, verifies host fingerprint, and authenticates user keys.', false],
        ['systemd-units', 'Systemd Services & Sandboxing', 'linux-kernel-rack', 'Init daemon managing service lifecycles, sockets, timers, and unit hardening.', 'Applies DynamicUser, ProtectSystem, PrivateTmp, and CapabilityBoundingSet directives.', 'PID 1 parses unit dependency graphs and applies cgroup/namespace restrictions before launching daemons.', false],
        ['linux-namespaces', 'Linux Namespaces Isolation', 'linux-kernel-rack', 'Partitions PID, mount, network, user, UTS, and IPC views for containers and sandboxes.', 'Forms the kernel isolation foundation of Docker, Podman, and Firejail sandboxes.', 'clone() and unshare() detach a process view from host tables into private kernel namespaces.', false],
        ['cgroups-v2', 'Control Groups (cgroups v2)', 'linux-kernel-rack', 'Bounds CPU, memory, PIDs, and I/O quotas to prevent denial-of-service exhaustion.', 'Essential for multi-tenant lab sandboxes and container resource limits.', 'Hierarchical cgroup controllers meter resource usage and throttle or OOM-terminate abusive tasks.', false],
        ['seccomp-bpf', 'Seccomp-BPF Syscall Filtering', 'linux-kernel-rack', 'Restricts which kernel system calls a sandboxed process is permitted to invoke.', 'Reduces kernel attack surface by blocking dangerous syscalls like ptrace or mount.', 'eBPF filter attached to task_struct evaluates syscall numbers and arguments before kernel execution.', false],
        ['selinux-mac', 'SELinux Mandatory Access Control', 'linux-kernel-rack', 'Enforces fine-grained type-enforcement security labels beyond standard Unix permissions.', 'Confines compromised web or database daemons to strictly approved files and ports.', 'LSM hooks consult compiled security policy matrices comparing subject domain to object context.', false],
        ['apparmor-profiles', 'AppArmor Path Confinement', 'linux-kernel-rack', 'Path-based mandatory access control restricting individual binaries to declared capabilities.', 'Widely deployed on Debian and Ubuntu hosts for fast per-service confinement.', 'Kernel LSM evaluates file paths and network capability rules attached to each executable profile.', false],
        ['auditd-telemetry', 'Linux Audit Framework (auditd)', 'linux-kernel-rack', 'Records tamper-evident kernel syscall and file-access logs for security monitoring.', 'Tracks privilege escalation, /etc/shadow access, and binary execution events.', 'Kernel audit subsystem streams structured syscall records to user-space auditd log rules.', false],
        ['iptables-nftables', 'nftables & iptables Packet Filter', 'firewall', 'Kernel-level Netfilter framework filtering ingress, egress, and forwarded packets.', 'Implements host firewalls, NAT masquerading, and rate-limited SSH defenses.', 'Netfilter hooks inspect sk_buff packets across tables and chains inside the Linux network stack.', false],
        ['procfs-inspection', '/proc Virtual Filesystem', 'kali-terminal', 'Exposes live kernel process memory maps, cmdlines, sockets, and file descriptors.', 'Used during live triage to detect deleted-on-disk running executables and hidden env vars.', 'Kernel dynamically synthesizes file contents from in-memory structures on read().', false],
        ['sysfs-sysctl', 'sysctl Kernel Hardening', 'linux-kernel-rack', 'Runtime kernel tuning for ASLR, SYN cookies, IP forwarding, and ptrace scope.', 'Hardens TCP/IP stacks and prevents unprivileged kernel pointer leaks.', 'Writes validated parameters to /proc/sys modifying live kernel security switches.', false],
        ['linux-capabilities', 'POSIX Capabilities', 'linux-kernel-rack', 'Splits monolithic root power into granular privileges like CAP_NET_BIND_SERVICE.', 'Eliminates unnecessary SUID-root binaries across modern Linux distributions.', 'Kernel evaluates permitted, inheritable, and effective capability bitmasks per thread.', false],
        ['pam-authentication', 'PAM Pluggable Authentication', 'api-auth-vault', 'Modular authentication stack governing login, sudo, SSH, and MFA verification.', 'Enforces password complexity, lockout thresholds, and FIDO2 pam_u2f checks.', 'Stacks auth, account, password, and session modules sequentially during user login.', false],
        ['sudo-least-privilege', 'Sudo Policy & Privilege Audit', 'kali-terminal', 'Grants audited, command-scoped administrative elevation without sharing root passwords.', 'Configured via /etc/sudoers with visudo validation and timestamped audit logs.', 'Validates caller credentials and matches exact command paths against sudoers rules.', false],
        ['cron-systemd-timers', 'Cron & Systemd Scheduled Tasks', 'kali-terminal', 'Automates recurring maintenance, backups, and security hygiene checks.', 'Also audited closely during defensive triage to detect unauthorized persistence.', 'Daemon wakes on calendar/monotonic ticks and executes scheduled jobs under target UID.', false],
        ['journalctl-logging', 'Systemd Journal & Log Analysis', 'kali-terminal', 'Structured binary log store indexing kernel, auth, and daemon telemetry.', 'Supports time-range, unit, priority, and boot-session filtering for fast triage.', 'journald collects stdout/stderr, syslog, and kmsg streams into indexed journal files.', false],
        ['ss-socket-inspector', 'ss & iproute2 Network CLI', 'kali-terminal', 'Fast netlink-based inspection of listening TCP/UDP sockets, routes, and interfaces.', 'Replaces legacy netstat/ifconfig for low-overhead live host diagnostics.', 'Queries kernel NETLINK_INET_DIAG directly without parsing slow /proc text tables.', false],
        ['lsof-open-files', 'lsof Open Descriptor Audit', 'kali-terminal', 'Lists open files, shared libraries, pipes, and network sockets held by processes.', 'Critical for finding which process owns a listening port or locked evidence file.', 'Walks /proc/[pid]/fd and /proc/[pid]/maps to correlate descriptors with paths and sockets.', false],
        ['grep-regex-triage', 'grep & Ripgrep Log Hunting', 'kali-terminal', 'High-speed regular expression scanning across massive log directories and configs.', 'Locates authentication failures, IOCs, and misconfigurations in seconds.', 'Compiles DFA/NFA pattern automata and scans buffered file blocks with SIMD optimizations.', false],
        ['awk-sed-streams', 'awk & sed Stream Processing', 'kali-terminal', 'Field-oriented text extraction and scripted stream transformations in shell pipelines.', 'Parses CSV telemetry, web access logs, and Nmap greppable output cleanly.', 'Evaluates line-by-line pattern-action programs across stdin streams with minimal memory.', false],
        ['find-suid-audit', 'find Filesystem Auditing', 'kali-terminal', 'Recursive file discovery filtering by permissions, ownership, mtime, and size.', 'Used by sysadmins to locate world-writable directories and unexpected SUID binaries.', 'Traverses directory inodes applying predicate trees without loading full file contents.', false],
        ['tmux-multiplexer', 'tmux Terminal Multiplexer', 'kali-terminal', 'Persistent split-pane terminal sessions surviving SSH disconnects.', 'Allows analysts to monitor scans, logs, and editors side-by-side cleanly.', 'Detached server daemon hosts PTYs while lightweight client views attach and detach on demand.', false],
        ['strace-syscall-trace', 'strace Syscall Tracer', 'kali-terminal', 'Intercepts and prints every Linux system call and signal made by a binary.', 'Ideal for debugging failing services or inspecting suspicious program file/network I/O.', 'Uses ptrace() kernel interface to pause tracee at syscall entry/exit and decode registers.', false],
        ['ltrace-library-trace', 'ltrace Shared Library Tracer', 'kali-terminal', 'Records dynamic library calls (libc, libssl) invoked by an executable at runtime.', 'Reveals string comparisons, cryptographic API usage, and environment lookups.', 'Inserts dynamic PLT breakpoints on shared library symbols via ptrace.', false],
        ['ebpf-observability', 'eBPF Kernel Observability', 'linux-kernel-rack', 'Safe sandboxed bytecode running inside the Linux kernel for zero-overhead security telemetry.', 'Powers modern runtime security tools like Falco, Cilium, and Tetragon.', 'Kernel verifier proves memory safety and termination before JIT-compiling eBPF hooks.', false],
        ['virtual-memory-aslr', 'Virtual Memory & ASLR', 'linux-kernel-rack', 'Randomizes stack, heap, and shared library base addresses on every execution.', 'Thwarts deterministic memory-corruption exploits by breaking fixed address assumptions.', 'Kernel ELF loader applies high-entropy random offsets when mapping virtual memory areas.', false],
        ['elf-binary-loader', 'ELF Executable & Dynamic Linker', 'linux-kernel-rack', 'Standard Linux binary format encoding sections, segments, symbols, and RELRO protections.', 'Audited via readelf/checksec to verify NX, PIE, Stack Canaries, and Full RELRO.', 'ld-linux.so resolves shared library dependencies and binds GOT/PLT entries before main().', false],
        ['apt-dpkg-integrity', 'APT & DPKG Signed Packages', 'kali-terminal', 'Cryptographically verified software repository management on Debian and Kali Linux.', 'Prevents tampered packages via GPG-signed Release files and SHA-256 checksums.', 'apt verifies archive signatures against trusted keyrings before dpkg unpacks verified .deb archives.', false],
        ['chroot-pivot-root', 'chroot & pivot_root Jails', 'linux-kernel-rack', 'Confines a process filesystem root to a dedicated subdirectory tree.', 'Used for isolated recovery environments, SFTP jails, and container rootfs switching.', 'Modifies the task root directory entry so absolute path lookups resolve inside the jail.', false],
        ['tar-gzip-archiving', 'tar & Compression Pipelines', 'kali-terminal', 'Packages directory trees preserving permissions, ownership, and extended attributes.', 'Used for encrypted backups and transferring forensic log bundles over SSH.', 'Serializes POSIX headers and file streams into archive blocks piped through zstd or gzip.', false],
        ['rsync-secure-sync', 'rsync Delta Synchronization', 'kali-terminal', 'Efficient incremental file transfer over SSH preserving permissions and checksums.', 'Synchronizes security configs, evidence mirrors, and encrypted backups.', 'Computes rolling block checksums so only changed byte ranges traverse the network.', false],
        ['curl-http-cli', 'curl HTTP & TLS Diagnostics', 'kali-terminal', 'Command-line transfer tool for testing REST APIs, headers, redirects, and TLS certs.', 'Verifies security headers, HSTS, CORS policies, and API auth responses.', 'Uses libcurl to construct raw protocol requests and display verbose TLS handshake traces.', false],
        ['openssl-cli-toolkit', 'OpenSSL CLI Diagnostics', 'kali-terminal', 'Inspects X.509 certificates, cipher suites, CSRs, and cryptographic digests from terminal.', 'Essential for diagnosing expired certs, weak TLS protocols, and chain validation.', 'Links libcrypto/libssl to perform live s_client handshakes and ASN.1 decoding.', false],
        ['gpg-keyring-signing', 'GnuPG Keyring & Verification', 'kali-terminal', 'Verifies detached OpenPGP signatures on ISOs, Git commits, and security advisories.', 'Establishes cryptographic provenance for downloaded security tools and kernels.', 'Evaluates public-key signatures against trusted keyring fingerprints and web-of-trust rules.', false],
        ['dmesg-kernel-ring', 'dmesg Kernel Ring Buffer', 'linux-kernel-rack', 'Displays boot hardware logs, driver events, AppArmor/SELinux denials, and OOM kills.', 'First stop when diagnosing hardware faults, USB insertions, or kernel module loads.', 'Reads /dev/kmsg circular kernel buffer with privilege gating via dmesg_restrict.', false],
        ['udev-device-rules', 'udev Hardware Device Policies', 'linux-kernel-rack', 'Dynamic device node manager enforcing rules on USB, storage, and network hardware.', 'Can block unauthorized USB mass-storage devices to prevent BadUSB or data theft.', 'Receives kernel uevents and executes ordered /etc/udev/rules.d policy actions.', false],
        ['fstab-mount-options', 'Mount Hardening (noexec/nosuid)', 'linux-kernel-rack', 'Applies nodev, nosuid, and noexec mount flags on /tmp, /var, and removable media.', 'Stops attackers from executing dropped binaries or SUID payloads from writable temp dirs.', 'VFS enforces mount-point flags before allowing binary execution or device node access.', false],
        ['umask-defaults', 'umask File Creation Masks', 'kali-terminal', 'Controls default permission bits stripped from newly created files and directories.', 'Setting umask 027 or 077 prevents accidental world-readable secrets and configs.', 'Kernel bitwise-ANDs requested mode with ~umask on open() and mkdir() syscalls.', false],
        ['ulimit-resource-caps', 'ulimit & PAM Limits', 'linux-kernel-rack', 'Caps open file descriptors, core dumps, and max user processes per session.', 'Disabling core dumps prevents sensitive memory secrets from writing to disk on crashes.', 'setrlimit() enforces per-process kernel thresholds configured in /etc/security/limits.conf.', false],
        ['tty-pty-architecture', 'TTY & PTY Pseudoterminals', 'kali-terminal', 'Master/slave character device pair powering interactive SSH and web terminals.', 'Handles terminal line discipline, Ctrl+C SIGINT delivery, and window resize signals.', 'Terminal emulator writes keystrokes to PTY master; kernel delivers them to shell on PTY slave.', false],
        ['env-path-hygiene', 'PATH & Environment Hygiene', 'kali-terminal', 'Protects against PATH hijacking and LD_PRELOAD injection in privileged scripts.', 'Always use absolute binary paths and sanitize inherited environment variables.', 'execvp() searches PATH left-to-right; secure wrappers scrub dangerous dynamic linker vars.', false],
        ['kali-metapackages', 'Kali Linux Metapackage Suites', 'kali-terminal', 'Curated tool collections tailored for web, forensics, wireless, or defensive labs.', 'Keeps lab installations lean and reproducible without installing unneeded packages.', 'APT dependency meta-packages pull version-pinned suites from Kali rolling repositories.', false],
        ['linux-boot-secure', 'UEFI Secure Boot & GRUB', 'linux-kernel-rack', 'Verifies cryptographic signatures across firmware, bootloader, and Linux kernel.', 'Prevents bootkits and unsigned rootkit kernel modules from loading at startup.', 'Firmware validates Shim/GRUB signatures against PK/KEK/db keys before jumping to kernel.', false],
        ['luks-disk-encryption', 'dm-crypt & LUKS2 Disk Encryption', 'crypto-lock', 'Full-disk block-layer encryption protecting Linux laptops and servers at rest.', 'Uses AES-XTS with Argon2id key derivation so stolen drives reveal zero plaintext.', 'Device-mapper encrypts/decrypts sectors transparently between filesystem and block driver.', false],
        ['polkit-authorization', 'Polkit Fine-Grained Auth', 'linux-kernel-rack', 'Mediates privileged desktop and daemon actions for non-root users via policy rules.', 'Prevents broad root grants when managing network interfaces or systemd units.', 'Unprivileged clients request D-Bus actions evaluated by polkitd JavaScript policy rules.', false],
        ['netcat-socat-io', 'Netcat & Socat Socket Relays', 'kali-terminal', 'Versatile TCP/UDP/TLS socket diagnostic tools for banner checks and port testing.', 'Used by admins to verify firewall openings and test raw text-based protocols.', 'Opens direct POSIX sockets piping stdin/stdout bidirectionally across network endpoints.', false],
        ['bash-strict-mode', 'Defensive Shell Scripting', 'kali-terminal', 'Hardened Bash scripting using set -euo pipefail, quoting, and ShellCheck linting.', 'Prevents word-splitting injection bugs and silent partial failures in automation.', 'Shell exits immediately on errors, unset variables, or failed pipeline stages.', false],
        ['kernel-module-signing', 'Signed Kernel Modules (LKM)', 'linux-kernel-rack', 'Requires cryptographic signatures before insmod/modprobe can load ring-0 drivers.', 'Blocks kernel-level rootkits even if user-space root privileges are compromised.', 'Kernel module loader verifies X.509 signature against compiled-in trusted keys.', false],
        ['linux-ipc-sockets', 'Unix Domain Sockets & IPC', 'linux-kernel-rack', 'Local high-speed inter-process channels governed by filesystem permissions.', 'Secures Docker, PostgreSQL, and systemd communication without exposing TCP ports.', 'Kernel routes AF_UNIX socket buffers in memory while checking SO_PEERCRED caller UID.', false],
        ['overlayfs-containers', 'OverlayFS Copy-on-Write Layers', 'linux-kernel-rack', 'Stacks read-only immutable image layers beneath a thin writable container layer.', 'Enables instant reset of ephemeral cybersecurity labs to a pristine clean state.', 'VFS merges lowerdir and upperdir views, copying files up only upon modification.', false],
        ['kali-undercover-labs', 'Ephemeral Lab Workspaces', 'kali-terminal', 'Disposable, resettable Kali Linux containers for safe hands-on security exercises.', 'Ensures student exercises cannot persist changes or cross-contaminate other users.', 'Orchestrator provisions isolated namespace container with resource caps and idle teardown.', false],
      ],
      'https://www.kali.org/docs/',
      'Kali Linux Docs',
      [
        'Hardening production Linux servers and isolated security lab containers',
        'Automating repeatable log triage, permission audits, and diagnostics',
        'Enforcing least-privilege OS boundaries with namespaces and seccomp',
      ],
      (slug, name) => ({
        prompt: 'kali@neural:~$',
        command:
          slug === 'kali-linux-terminal'
            ? 'uname -sr && id && ss -tulnp | head -n 4'
            : slug === 'linux-filesystem-hierarchy'
              ? 'ls -ld /etc /proc /var/log /home'
              : `man -f ${slug.split('-')[0]} 2>/dev/null || echo "Inspecting ${name}"`,
        outputLines: [
          `# Illustrative read-only preview (${name})`,
          'uid=1000(kali) gid=1000(kali) groups=1000(kali)',
          'tcp  LISTEN  127.0.0.1:443  users:(("gateway",pid=412))',
        ],
      }),
    ),
  },

  // 2. CYBERSECURITY TOOLS (58 objects)
  {
    regionId: 'motor-cortex',
    categoryId: 'security-tools',
    categoryName: 'Cybersecurity Tools',
    accentHex: '#22d3ee',
    secondaryHex: '#38bdf8',
    deepType: 'recon-radar',
    kaliDomainCategory: 'pentest',
    level4Title: 'Tool Engine, Probe Modules & Telemetry Parser',
    level4Components: ['Packet / Request Generator', 'Signature & Script Engine', 'Protocol Dissector Core', 'Report & Evidence Exporter'],
    level5Title: 'Micro-Signal Transceiver & Rule Comparator',
    level5MicroDetail: 'Inspecting active probe wave modulation, signature lookup cells, and real-time response capture nodes.',
    defaultDocUrl: 'https://nmap.org/book/man.html',
    defaultDocLabel: 'Nmap Reference Guide',
    seeds: buildCategorySeeds(
      [
        ['tool-nmap', 'Nmap (Network Mapper)', 'nmap-scanner', 'Industry-standard network discovery, port scanning, and service version auditing engine.', 'Maps active hosts, TCP/UDP services, OS stack fingerprints, and firewall filter states.', 'Dispatches crafted SYN/connect probes, measures response flags/timing, and executes NSE checks.', true],
        ['tool-wireshark', 'Wireshark Protocol Analyzer', 'wireshark-analyzer', 'Deep packet inspection GUI and PCAP forensics engine decoding hundreds of protocols.', 'Reveals TLS negotiations, DNS anomalies, TCP retransmissions, and covert traffic streams.', 'Captures raw link-layer frames via libpcap/Npcap and passes bytes through hierarchical dissectors.', true],
        ['tool-burp-suite', 'Burp Suite Web Proxy', 'burp-proxy', 'Intercepting HTTP/HTTPS security testing platform with Repeater, Comparer, and Scanner.', 'Inspects browser-to-API traffic to uncover injection, broken access control, and session flaws.', 'Acts as a local TLS-terminating proxy recording and replaying deterministic HTTP transactions.', true],
        ['tool-metasploit', 'Metasploit Framework', 'metasploit-console', 'Modular security validation framework for authorized vulnerability verification and purple-teaming.', 'Confirms real-world exploitability and validates whether IDS/EDR telemetry triggers alerts.', 'Pairs target configurations with modular auxiliary and verification routines logged in msfconsole.', true],
        ['tool-hashcat', 'Hashcat Password Auditor', 'microchip-pqc', 'GPU-accelerated password hash auditing utility used to test credential policy strength.', 'Evaluates password resilience across Argon2, bcrypt, NTLM, and PBKDF2 in authorized audits.', 'Executes optimized OpenCL/CUDA hash kernels testing dictionary and rule-based candidates.', true],
        ['tool-john-the-ripper', 'John the Ripper', 'microchip-pqc', 'Versatile open-source password strength auditing suite supporting hundreds of hash formats.', 'Audits shadow files, encrypted archives, and SSH key passphrases for weak credentials.', 'Combines wordlist mangling rules, Markov chains, and incremental mode to flag weak hashes.', true],
        ['tool-owasp-zap', 'OWASP ZAP Proxy', 'burp-proxy', 'Open-source web application security proxy and automated CI/CD DAST scanner.', 'Integrates seamlessly into DevSecOps pipelines to catch common web regressions early.', 'Intercepts browser traffic, spiders endpoints, and executes configurable active/passive checks.', false],
        ['tool-tshark', 'TShark CLI Analyzer', 'wireshark-analyzer', 'Headless command-line companion to Wireshark for scripted PCAP extraction.', 'Ideal for high-speed server-side packet filtering and automated SOC triage pipelines.', 'Applies Wireshark display filters and outputs structured JSON/CSV protocol field streams.', false],
        ['tool-tcpdump', 'tcpdump Packet Capture', 'wireshark-analyzer', 'Lightweight CLI packet sniffer installed on nearly every Linux server and appliance.', 'Captures targeted BPF-filtered PCAPs during live outages or incident response.', 'Compiles Berkeley Packet Filter (BPF) bytecode executed directly inside the kernel packet path.', false],
        ['tool-zeek-nsm', 'Zeek Network Security Monitor', 'wireshark-analyzer', 'Passive network traffic analyzer producing rich structured conn, dns, http, and ssl logs.', 'Gives SOC analysts deep protocol metadata without storing full raw packet payloads.', 'Parses reassembled network streams through event-driven Zeek policy scripts.', false],
        ['tool-suricata-ids', 'Suricata IDS/IPS Engine', 'soc-shield', 'Multi-threaded high-speed network intrusion detection, prevention, and TLS logging engine.', 'Evaluates Emerging Threats signatures and extracts carved network files in real time.', 'Matches inspected packet flows against multi-pattern rule engines across CPU worker threads.', false],
        ['tool-snort-ids', 'Snort Packet Inspection', 'soc-shield', 'Classic open-source signature and protocol anomaly intrusion detection system.', 'Detects port scans, malformed packets, and known exploit payloads at network perimeters.', 'Decodes packets, runs stream preprocessors, and triggers rule alerts on signature matches.', false],
        ['tool-nuclei', 'Nuclei Template Scanner', 'nmap-scanner', 'Fast YAML-template-driven vulnerability scanner for HTTP, DNS, TCP, and cloud assets.', 'Verifies newly disclosed CVEs and misconfigurations across large authorized scopes.', 'Executes declarative YAML request/matcher templates concurrently with rate-limit controls.', false],
        ['tool-masscan', 'Masscan Asynchronous Scanner', 'nmap-scanner', 'High-throughput stateless TCP SYN scanner for large enterprise IP range inventories.', 'Maps exposed ports across vast internal subnets in minutes.', 'Uses its own asynchronous transmit/receive ring with randomized IP ordering and SYN cookies.', false],
        ['tool-gobuster', 'Gobuster Content Discovery', 'burp-proxy', 'Go-based CLI discovery tool for auditing exposed web paths, DNS subdomains, and buckets.', 'Identifies forgotten admin panels, backup files, and shadow APIs during assessments.', 'Issues concurrent HTTP/DNS probes and filters responses by status code and content length.', false],
        ['tool-ffuf', 'ffuf Web Fuzzer', 'burp-proxy', 'High-speed web fuzzer for auditing endpoints, query parameters, and virtual hosts.', 'Uncovers hidden API routes and validates rate-limiting resilience.', 'Substitutes FUZZ markers from wordlists with smart auto-calibration filtering false positives.', false],
        ['tool-nikto', 'Nikto Web Server Auditor', 'burp-proxy', 'Open-source web server scanner checking outdated software, headers, and risky defaults.', 'Quick baseline hygiene check against Apache, Nginx, and IIS staging servers.', 'Sends targeted HTTP requests checking signature databases for misconfigurations and missing headers.', false],
        ['tool-sqlmap', 'SQLmap Verification Suite', 'web-gateway', 'Automated SQL injection auditing tool used in authorized testing to verify parameter binding.', 'Proves whether an endpoint safely uses prepared statements or remains injectable.', 'Tests boolean, time-based, and error-based probes against explicit authorized target parameters.', false],
        ['tool-ghidra', 'Ghidra Reverse Engineering', 'forensics-station', 'NSA open-source software reverse engineering suite with disassembler and C decompiler.', 'Analyzes malware binaries, firmware images, and closed-source patches safely offline.', 'Lifts machine code across x86/ARM/MIPS into P-Code IR and reconstructs readable control flow.', false],
        ['tool-radare2', 'Radare2 / Rizin CLI', 'forensics-station', 'Scriptable command-line binary analysis, hex editor, and disassembler framework.', 'Ideal for lightweight headless reverse engineering and automated binary diffing.', 'Parses executable headers, builds call graphs, and emulates instructions via ESIL.', false],
        ['tool-gdb-debugger', 'GDB Binary Debugger', 'forensics-station', 'GNU Debugger for inspecting registers, memory stacks, and crash root causes.', 'Essential for diagnosing memory safety bugs and verifying binary mitigations.', 'Controls target process execution via ptrace breakpoints and watchpoints.', false],
        ['tool-binwalk', 'Binwalk Firmware Analyzer', 'forensics-station', 'Scans embedded firmware binaries for compressed filesystems, keys, and bootloaders.', 'Used in IoT and router security audits to inspect SquashFS/JFFS2 partitions.', 'Searches magic-byte signatures and Shannon entropy profiles across raw binary blobs.', false],
        ['tool-cyberchef', 'CyberChef Data Workbench', 'microchip-pqc', 'Interactive browser-based encoding, decoding, hashing, and forensic data transformer.', 'Deobfuscates Base64, XOR, hex dumps, JWTs, and compressed malware strings rapidly.', 'Chains deterministic byte-transformation recipes locally without sending data to servers.', false],
        ['tool-mitmproxy', 'mitmproxy Scriptable Proxy', 'burp-proxy', 'Interactive Python-scriptable HTTPS proxy for inspecting mobile and API traffic.', 'Allows security engineers to write custom Python hooks auditing JSON API payloads.', 'Terminates client TLS with a local dev CA and exposes live flow objects to Python addons.', false],
        ['tool-testssl', 'testssl.sh TLS Auditor', 'crypto-lock', 'Audits TLS/SSL endpoints for weak ciphers, deprecated protocols, and HSTS issues.', 'Validates compliance with modern TLS 1.3 and PCI/NIST cipher requirements.', 'Probes target ports directly via raw sockets and OpenSSL checks without needing remote access.', false],
        ['tool-lynis', 'Lynis System Hardening Audit', 'linux-kernel-rack', 'Open-source compliance and security auditing scanner for Linux and macOS hosts.', 'Generates actionable hardening indices covering SSH, sysctl, firewalls, and file permissions.', 'Runs hundreds of read-only local configuration checks mapping findings to CIS benchmarks.', false],
        ['tool-trivy', 'Trivy Vulnerability Scanner', 'soc-shield', 'Comprehensive scanner for container images, OS packages, IaC templates, and SBOMs.', 'Blocks vulnerable base images and misconfigured Terraform/Kubernetes manifests in CI.', 'Matches discovered package versions and IaC ASTs against curated CVE and policy databases.', false],
        ['tool-semgrep', 'Semgrep Static Code Analyzer', 'web-gateway', 'Fast semantic SAST engine catching SQLi, XSS, SSRF, and secret leaks directly in code.', 'Integrates into pull requests so developers fix insecure patterns before deployment.', 'Parses source code into language-aware ASTs and matches structural security rules.', false],
        ['tool-osquery', 'osquery SQL Endpoint Telemetry', 'soc-shield', 'Exposes operating system state (processes, sockets, users, crontabs) as SQL tables.', 'Lets defenders query entire fleets uniformly during threat hunts and compliance checks.', 'Maps OS APIs into SQLite virtual tables supporting scheduled differential logging.', false],
        ['tool-yara', 'YARA Pattern Matching Engine', 'malware-sandbox', 'Rule-based classification language identifying malware families and binary artifacts.', 'Deployed across email gateways, EDRs, and forensic triage pipelines.', 'Compiles hex, text, and regex conditions into fast Aho-Corasick multi-pattern scanners.', false],
        ['tool-amass', 'OWASP Amass Asset Mapping', 'nmap-scanner', 'External attack surface discovery tool mapping DNS records, ASNs, and subdomains.', 'Helps organizations inventory forgotten internet-facing assets before attackers find them.', 'Correlates passive OSINT data sources, certificate transparency logs, and active DNS queries.', false],
        ['tool-subfinder', 'Subfinder Passive Enumeration', 'nmap-scanner', 'Fast passive subdomain discovery tool querying public certificate and DNS datasets.', 'Builds accurate authorized target inventories without generating noisy probe traffic.', 'Queries configured passive APIs concurrently and deduplicates valid hostnames.', false],
        ['tool-bloodhound', 'BloodHound Identity Graph', 'soc-shield', 'Graph-theory auditor visualizing Active Directory and Azure privilege paths.', 'Reveals unintended privilege-escalation chains so defenders can sever risky ACLs.', 'Ingests identity group/ACL relationships into a graph database computing shortest paths.', false],
        ['tool-impacket', 'Impacket Protocol Library', 'router-switch', 'Python library implementing low-level SMB, Kerberos, LDAP, and MSRPC protocols.', 'Used in authorized internal audits and defensive protocol research.', 'Constructs wire-level Windows network protocol frames programmatically for diagnostics.', false],
        ['tool-netexec', 'NetExec Network Auditor', 'metasploit-console', 'Post-discovery protocol auditing tool checking SMB signing, LDAP, and WinRM hygiene.', 'Validates enterprise network hardening and credential hygiene across test labs.', 'Executes modular protocol checks concurrently across authorized subnet CIDR blocks.', false],
        ['tool-hydra', 'THC-Hydra Auth Resilience Test', 'api-auth-vault', 'Authorized authentication testing tool verifying account lockout and rate-limit controls.', 'Confirms login endpoints enforce throttling and MFA against brute-force attempts.', 'Tests parallel protocol login connectors strictly within authorized test windows.', false],
        ['tool-aircrack-ng', 'Aircrack-ng Wi-Fi Suite', 'router-switch', 'Wireless auditing toolkit inspecting WPA2/WPA3 handshakes and rogue access points.', 'Validates enterprise wireless encryption strength and detects unauthorized APs.', 'Captures 802.11 management/EAPOL frames in monitor mode to audit wireless security.', false],
        ['tool-bettercap', 'Bettercap Network Diagnostics', 'router-switch', 'Modular network monitoring framework for Ethernet, Wi-Fi, and BLE security labs.', 'Demonstrates why ARP inspection, HTTPS/HSTS, and BLE pairing security are vital.', 'Runs event-driven protocol modules inspecting local link-layer traffic in lab networks.', false],
        ['tool-responder', 'Responder LLMNR/NBT-NS Audit', 'router-switch', 'Audits legacy broadcast name-resolution protocols on internal corporate LANs.', 'Proves why organizations must disable LLMNR, NBT-NS, and WPAD via Group Policy.', 'Listens for fallback multicast name queries in authorized assessments to highlight exposure.', false],
        ['tool-wpscan', 'WPScan CMS Security Auditor', 'burp-proxy', 'Specialized WordPress security scanner detecting vulnerable plugins and exposed backups.', 'Protects content-management deployments from outdated third-party plugin CVEs.', 'Fingerprints CMS versions and matches plugins against the WPVulnDB advisory feed.', false],
        ['tool-sslscan', 'SSLScan Cipher Suite Auditor', 'crypto-lock', 'Fast CLI verifier listing supported TLS versions, cipher orders, and certificate chains.', 'Quickly flags RC4, 3DES, TLS 1.0/1.1, and SHA-1 certificate weaknesses.', 'Executes sequential ClientHello handshakes probing server cipher preferences.', false],
        ['tool-chisel', 'Chisel Encrypted Tunneling', 'router-switch', 'Fast TCP/UDP tunnel transported over HTTP and secured via SSH encryption.', 'Used in segmented lab environments to reach authorized isolated test subnets.', 'Multiplexes local port-forwarded streams inside an encrypted WebSocket-over-SSH channel.', false],
        ['tool-openvas', 'OpenVAS / Greenbone Scanner', 'soc-shield', 'Full-featured open-source vulnerability assessment framework with NVT signature feeds.', 'Schedules recurring authenticated and unauthenticated enterprise CVE scans.', 'Runs ordered Network Vulnerability Tests and aggregates CVSS-scored remediation reports.', false],
        ['tool-velociraptor', 'Velociraptor DFIR Collector', 'forensics-station', 'High-speed endpoint visibility and forensic artifact collection platform using VQL.', 'Collects MFT, event logs, and process memory across thousands of hosts in minutes.', 'Agents execute VQL queries asynchronously and stream compressed evidence to the server.', false],
        ['tool-clamav', 'ClamAV Antivirus Engine', 'malware-sandbox', 'Open-source signature scanning engine for mail gateways, file uploads, and Linux servers.', 'Screens uploaded user files and archives for known trojans and malicious scripts.', 'Matches byte signatures, hash databases, and logical rules across unpacked file streams.', false],
        ['tool-bandit', 'Bandit Python Security Linter', 'web-gateway', 'Static analyzer inspecting Python ASTs for hardcoded secrets, eval(), and unsafe YAML.', 'Prevents common Python security bugs directly in developer CI workflows.', 'Walks Python abstract syntax trees flagging risky function calls with severity/confidence scores.', false],
        ['tool-gitleaks', 'Gitleaks Secret Scanner', 'crypto-lock', 'Detects hardcoded API keys, private keys, and tokens across Git repositories and history.', 'Prevents accidental credential commits before code reaches remote repositories.', 'Combines regex patterns and Shannon entropy checks across Git commits and staged diffs.', false],
        ['tool-feroxbuster', 'Feroxbuster Recursive Scanner', 'burp-proxy', 'Rust-based recursive web content discovery tool with smart wildcard filtering.', 'Maps complex multi-level web directories swiftly during authorized app audits.', 'Uses async Tokio workers to recursively probe discovered paths while respecting rate limits.', false],
        ['tool-maltego', 'Maltego Link Analysis', 'soc-shield', 'Graph visualization platform correlating domains, IPs, certificates, and threat intel.', 'Helps threat analysts map phishing infrastructure and shared hosting relationships.', 'Runs modular transforms querying DNS, WHOIS, and threat feeds into an interactive entity graph.', false],
        ['tool-theharvester', 'theHarvester OSINT Collector', 'nmap-scanner', 'Gathers publicly exposed domains, hosts, and metadata for external footprint reviews.', 'Shows defenders what public metadata and shadow subdomains are visible externally.', 'Queries search engines, certificate logs, and passive DNS APIs cleanly.', false],
        ['tool-enum4linux', 'Enum4linux-ng SMB Auditor', 'router-switch', 'Audits Samba and Windows SMB shares, anonymous null sessions, and password policies.', 'Identifies overly permissive file shares and legacy SMBv1 configurations.', 'Queries SMB/RPC/LDAP interfaces to report exposed shares and hardening gaps.', false],
        ['tool-chkrootkit', 'Chkrootkit / Rkhunter', 'linux-kernel-rack', 'Host integrity checkers looking for known rootkit signatures and altered system binaries.', 'Provides quick secondary integrity verification on Linux servers.', 'Compares binary hashes, hidden processes, and interface promiscuous flags against baselines.', false],
        ['tool-capa', 'FLARE capa Capability Mapper', 'malware-sandbox', 'Identifies program capabilities in executables and maps them to MITRE ATT&CK.', 'Accelerates malware triage by summarizing what a binary tries to do before deep reversing.', 'Matches structural disassembly features against open-source YAML capability rules.', false],
        ['tool-checksec', 'checksec Binary Hardening Audit', 'linux-kernel-rack', 'Verifies compiler exploit mitigations (RELRO, Canary, NX, PIE, Fortify) on ELF binaries.', 'Ensures compiled services ship with full modern memory-safety hardening flags.', 'Inspects ELF program headers, dynamic tags, and symbol tables cleanly.', false],
        ['tool-httpx', 'httpx Web Probing Toolkit', 'burp-proxy', 'Fast multi-purpose HTTP prober verifying live web servers, status codes, and titles.', 'Validates discovered subdomains and collects TLS/technology fingerprints at scale.', 'Executes retryable Go HTTP/TLS probes outputting structured JSON asset records.', false],
        ['tool-katana', 'Katana Web Crawler', 'burp-proxy', 'Next-gen headless and standard web crawler mapping endpoints and JS routes.', 'Discovers SPA API endpoints that traditional static link parsers miss.', 'Renders DOM or parses HTML/JS ASTs to extract canonical application URLs.', false],
        ['tool-falco', 'Falco Cloud-Native Runtime', 'soc-shield', 'CNCF runtime threat detection engine monitoring container and host syscalls in real time.', 'Alerts immediately on interactive shells inside production containers or /etc/shadow reads.', 'Consumes eBPF kernel events and evaluates real-time YAML threat rules.', false],
        ['tool-kali-tweaks', 'Kali Tweaks & Hardening', 'kali-terminal', 'Official configuration utility tuning Kali shell prompts, virtualization, and network repos.', 'Maintains clean, up-to-date lab configurations across VM and WSL environments.', 'Updates curated package settings and system profiles cleanly via interactive menus.', false],
      ],
      'https://nmap.org/book/man.html',
      'Official Tool Docs',
      [
        'Authorized network discovery, service inventory, and firewall validation',
        'Deep protocol inspection, web proxy testing, and CI/CD vulnerability scanning',
        'Validating defensive detections through purple-team exercises',
      ],
    ),
  },

  // 3. NETWORKING (57 objects)
  {
    regionId: 'parietal-cortex',
    categoryId: 'networking',
    categoryName: 'Networking & Infrastructure',
    accentHex: '#2563eb',
    secondaryHex: '#22d3ee',
    deepType: 'packet-highway',
    kaliDomainCategory: 'network',
    level4Title: 'Switching ASIC, Routing Table & Packet Encapsulation',
    level4Components: ['L2/L3 TCAM Route Engine', 'VLAN & ACL Policy Gate', 'PHY Optical Transceivers', 'Encapsulated Frame Queue'],
    level5Title: 'Sub-Microsecond Packet Lane & Header Bit Logic',
    level5MicroDetail: 'Visualizing Ethernet/IP/TCP/TLS header strips flowing through gold-plated differential circuit lanes.',
    defaultDocUrl: 'https://www.rfc-editor.org/rfc/rfc9293',
    defaultDocLabel: 'IETF RFC Standards',
    seeds: buildCategorySeeds(
      [
        ['net-routers', 'Enterprise Routers (Layer 3)', 'router-switch', 'Directs IP packets across autonomous subnets and WAN links using dynamic routing tables.', 'Enforces inter-VLAN ACLs, BGP peering policies, and perimeter traffic segmentation.', 'Performs longest-prefix match lookups in TCAM forwarding tables to pick next-hop egress ports.', true],
        ['net-switches', 'Managed Switches (Layer 2/3)', 'router-switch', 'Forwards Ethernet frames at wire speed while isolating broadcast domains via VLANs.', 'Prevents ARP spoofing and MAC flooding with Port Security, DAI, and DHCP Snooping.', 'Learns source MAC-to-port bindings in CAM tables and switches frames across internal ASIC fabrics.', true],
        ['net-firewalls', 'Stateful & Next-Gen Firewalls', 'firewall', 'Enforces default-deny security boundaries between untrusted, DMZ, and internal zones.', 'Inspects 5-tuple connection state alongside Layer-7 protocols, TLS SNI, and IPS rules.', 'Maintains active session tables permitting legitimate return flows while dropping unauthorized packets.', true],
        ['net-adapters', 'Network Interface Cards (NICs)', 'router-switch', 'Hardware transceivers converting OS memory buffers into electrical or optical link frames.', 'Supports VLAN tagging, hardware checksum offload, SR-IOV virtualization, and promiscuous capture.', 'DMA engines transfer sk_buff frames between kernel ring buffers and physical PHY chips.', true],
        ['net-servers', 'Hardened Server Infrastructure', 'linux-kernel-rack', 'Dedicated compute hosts running web, database, identity, and security telemetry workloads.', 'Protected via network segmentation, out-of-band management isolation, and minimal exposed ports.', 'Processes concurrent client requests over socket pools backed by redundant storage and ECC RAM.', true],
        ['net-dns', 'DNS Resolution & DNSSEC', 'packet-viz', 'Hierarchical naming system translating human hostnames into IPv4/IPv6 and service records.', 'DNSSEC cryptographically signs zone records to defeat cache poisoning and spoofing.', 'Recursive resolvers traverse root, TLD, and authoritative servers validating RRSIG chains.', true],
        ['net-tcp-ip', 'TCP/IP Transport Stack', 'packet-viz', 'Reliable, ordered, congestion-controlled byte-stream transport powering the modern Internet.', 'Three-way SYN/SYN-ACK/ACK handshake, sequence numbers, and RST handling govern session integrity.', 'Segments application data with checksums and sliding-window acknowledgments over IP datagrams.', true],
        ['net-packet-transmission', 'Packet Encapsulation & Flow', 'packet-viz', 'Wraps application payloads in nested TLS, TCP/UDP, IP, and Ethernet link headers.', 'Understanding byte-level encapsulation lets analysts spot spoofing, tunneling, and anomalies.', 'Each OSI/TCP-IP layer prepends its control header on transmit and strips/validates it on receipt.', true],
        ['net-topology', 'Segmented Network Topology', 'router-switch', 'Architectural design separating DMZ, production, corporate, management, and guest zones.', 'Limits blast radius and stops lateral movement if a single perimeter host is compromised.', 'Combines spine-leaf switching, VRF isolation, and firewall inspection choke points.', true],
        ['net-vlan-8021q', 'VLAN 802.1Q Tagging', 'router-switch', 'Logically partitions a physical switch fabric into isolated Layer-2 broadcast domains.', 'Hardened against VLAN hopping by disabling DTP and moving native VLANs off VLAN 1.', 'Inserts a 4-byte 802.1Q VLAN ID tag inside Ethernet headers across trunk links.', false],
        ['net-bgp-routing', 'BGP Autonomous Routing', 'router-switch', 'Inter-domain path-vector protocol interconnecting Internet Service Providers and clouds.', 'Protected against route hijacking with RPKI Route Origin Validation and IRR prefix filters.', 'Peers exchange AS_PATH attributes over TCP 179 selecting loop-free optimal routes.', false],
        ['net-ospf-routing', 'OSPF Dynamic Interior Routing', 'router-switch', 'Link-state routing protocol calculating shortest loop-free paths inside enterprise networks.', 'Secured with cryptographic neighbor authentication to stop rogue route injection.', 'Floods Link-State Advertisements and computes Dijkstra shortest-path trees per area.', false],
        ['net-arp-protocol', 'ARP & Dynamic ARP Inspection', 'packet-viz', 'Maps IPv4 addresses to Ethernet MAC addresses on local broadcast segments.', 'Protected against man-in-the-middle ARP spoofing via switch DAI and static critical entries.', 'Broadcasts ARP requests and validates replies against trusted DHCP snooping binding tables.', false],
        ['net-dhcp-snooping', 'DHCP & DHCP Snooping', 'router-switch', 'Automates IP/DNS lease assignment while blocking rogue DHCP servers on access ports.', 'Stops attackers from handing out malicious default gateways or DNS resolvers.', 'Switches drop DHCP Offer/Ack frames arriving on untrusted client access ports.', false],
        ['net-ipv4-cidr', 'IPv4 Addressing & CIDR', 'packet-viz', '32-bit logical addressing with variable-length subnet masks for clean zone allocation.', 'Accurate CIDR boundaries underpin firewall rules, VPC routing, and access control lists.', 'Applies bitwise subnet masks to determine local network membership versus default gateway routing.', false],
        ['net-ipv6-ndp', 'IPv6 & Neighbor Discovery', 'packet-viz', '128-bit next-generation IP protocol replacing ARP with ICMPv6 Neighbor Discovery.', 'Requires RA Guard on switches to stop rogue IPv6 Router Advertisement spoofing.', 'Uses multicast neighbor solicitation and SLAAC/DHCPv6 for scalable global addressing.', false],
        ['net-icmp-diagnostics', 'ICMP Diagnostics & Filtering', 'packet-viz', 'Control protocol delivering ping reachability, traceroute TTL expiry, and Path MTU feedback.', 'Rate-limited and selectively filtered without breaking critical PMTUD fragmentation signals.', 'Encapsulates type/code control messages directly inside IP packets for router/host signaling.', false],
        ['net-udp-datagrams', 'UDP Connectionless Transport', 'packet-viz', 'Low-latency datagram protocol powering DNS, QUIC/HTTP3, WireGuard, and Syslog.', 'Susceptible to amplification if open reflectors exist; protected via BCP38 ingress filtering.', 'Transmits lightweight 8-byte header datagrams without handshake or retransmission overhead.', false],
        ['net-nat-pat', 'NAT & Port Address Translation', 'firewall', 'Translates private RFC 1918 addresses onto public egress IPs via ephemeral port mapping.', 'Conserves IPv4 space and hides internal host topology (though never a substitute for a firewall).', 'Rewrites IP/TCP headers using a stateful translation table tracking outbound flows.', false],
        ['net-http2-multiplex', 'HTTP/2 Binary Framing', 'packet-viz', 'Multiplexed binary web protocol supporting header compression (HPACK) and TLS ALPN.', 'Requires Rapid Reset (CVE-2023-44487) stream-limit protections on reverse proxies.', 'Interleaves multiple logical request/response streams over a single persistent TCP+TLS socket.', false],
        ['net-http3-quic', 'HTTP/3 over QUIC', 'packet-viz', 'UDP-based encrypted transport eliminating TCP head-of-line blocking with built-in TLS 1.3.', 'Encrypts transport metadata and supports seamless connection migration across mobile networks.', 'Embeds TLS 1.3 handshake inside QUIC frames with independent multiplexed UDP streams.', false],
        ['net-wireguard-vpn', 'WireGuard Modern VPN', 'crypto-lock', 'Lean kernel-space Layer-3 VPN using Noise protocol, ChaCha20-Poly1305, and Curve25519.', 'Silent to unauthenticated scanners (drops invalid packets without reply) and minimal attack surface.', 'Maps peer public keys directly to AllowedIPs cryptokey routing tables.', false],
        ['net-ipsec-tunnel', 'IPsec Site-to-Site Tunnels', 'crypto-lock', 'Standardized network-layer encryption securing branch-to-cloud gateway links via IKEv2/ESP.', 'Authenticates and encrypts entire IP payloads transparently across untrusted WAN links.', 'IKEv2 negotiates Security Associations; ESP encapsulates encrypted packets with integrity tags.', false],
        ['net-8021x-nac', '802.1X Network Access Control', 'firewall', 'Port-based authentication requiring device certificates before enabling Ethernet or Wi-Fi ports.', 'Blocks unauthorized laptops plugged into wall jacks from reaching internal VLANs.', 'Switch authenticator relays EAP-TLS frames to a RADIUS server before opening data VLAN access.', false],
        ['net-radius-tacacs', 'RADIUS & TACACS+ AAA', 'api-auth-vault', 'Centralized Authentication, Authorization, and Accounting for switches, routers, and VPNs.', 'Eliminates shared local router passwords and logs every administrative CLI change.', 'Network devices query AAA servers to verify operator identity and per-command privileges.', false],
        ['net-reverse-proxy', 'Reverse Proxy & TLS Termination', 'web-gateway', 'Front-end proxy (Nginx, Envoy, HAProxy) terminating TLS and shielding backend app servers.', 'Normalizes HTTP requests, enforces rate limits, and hides internal server topology.', 'Accepts client connections, validates headers/TLS, and forwards sanitized traffic over private pools.', false],
        ['net-load-balancer', 'L4/L7 Load Balancers', 'router-switch', 'Distributes traffic across healthy backend nodes while absorbing volumetric spikes.', 'Supports zero-downtime rolling security patches and automatic unhealthy-node draining.', 'Routes flows using consistent hashing, least-connections, or HTTP path/host rules.', false],
        ['net-cdn-edge', 'CDN & Anycast Edge Shield', 'firewall', 'Globally distributed edge network absorbing DDoS floods and caching static content near users.', 'Shields origin IPs from direct exposure and enforces edge WAF rules worldwide.', 'BGP Anycast steers users to the closest POP where edge proxies filter and serve requests.', false],
        ['net-dmz-zone', 'DMZ Perimeter Architecture', 'firewall', 'Semi-trusted buffer subnet hosting public-facing proxies isolated from internal databases.', 'Prevents a compromised public web server from directly accessing internal corporate hosts.', 'Dual firewall policies allow internet→DMZ and strictly scoped DMZ→internal API calls only.', false],
        ['net-zero-trust-net', 'Zero Trust Network Architecture', 'firewall', 'Replaces implicit LAN trust with continuous identity, device posture, and mTLS verification.', 'Assumes breach and authenticates every East-West microservice call individually.', 'Policy enforcement points verify short-lived workload certificates on every connection.', false],
        ['net-microsegmentation', 'East-West Microsegmentation', 'firewall', 'Applies workload-level firewall policies between individual VMs, pods, and containers.', 'Stops ransomware and attackers from pivoting laterally inside a single subnet.', 'Host agents or Kubernetes NetworkPolicies enforce L3/L4/L7 allowlists per workload identity.', false],
        ['net-dns-doh-dot', 'DNS-over-HTTPS & DNS-over-TLS', 'crypto-lock', 'Encrypts DNS queries between clients and resolvers to prevent eavesdropping and hijacking.', 'Protects browsing privacy on untrusted public Wi-Fi networks.', 'Wraps standard DNS wire messages inside authenticated TLS 1.3 or HTTPS streams.', false],
        ['net-stp-guard', 'STP & BPDU Guard', 'router-switch', 'Prevents Layer-2 switching loops while blocking rogue switches from hijacking root bridge.', 'BPDU Guard immediately err-disables access ports that receive unauthorized bridge frames.', 'Spanning Tree elects a loop-free root topology; Root Guard and BPDU Guard lock access edges.', false],
        ['net-netflow-ipfix', 'NetFlow / IPFIX Telemetry', 'wireshark-analyzer', 'Summarizes network conversations (src/dst IP, ports, bytes, duration) across routers.', 'Provides lightweight visibility into lateral movement and massive data exfiltration.', 'Routers export flow summary records to collectors for historical baseline anomaly analysis.', false],
        ['net-span-tap', 'Network TAP & SPAN Mirroring', 'wireshark-analyzer', 'Copies live link traffic non-intrusively to IDS sensors and packet capture appliances.', 'Optical TAPs guarantee zero dropped frames and remain completely invisible on the network.', 'Passive optical splitters or switch port mirrors duplicate ingress/egress frames to sensors.', false],
        ['net-snmpv3', 'SNMPv3 Encrypted Monitoring', 'router-switch', 'Secure device health and interface monitoring replacing plaintext SNMPv1/v2c communities.', 'Protects router telemetry from credential sniffing and unauthorized MIB writes.', 'Uses AuthPriv mode combining SHA-256 authentication with AES encryption.', false],
        ['net-ntp-sec', 'NTP & NTS Time Sync', 'packet-viz', 'Synchronizes clocks across servers, firewalls, and SIEMs for accurate forensic timelines.', 'Network Time Security (NTS) prevents time-spoofing attacks against TLS cert checks.', 'Exchanges authenticated timestamp offsets adjusting local system clocks smoothly.', false],
        ['net-syslog-tls', 'Syslog over TLS (RFC 5425)', 'soc-shield', 'Streams device and OS security events reliably into centralized SIEM collectors.', 'Prevents log tampering in transit and preserves evidence if an endpoint is wiped.', 'Wraps RFC 5424 structured log records inside mutually authenticated TLS streams.', false],
        ['net-sfp-fiber', 'Fiber-Optic SFP+ Transceivers', 'router-switch', 'High-bandwidth optical links immune to electromagnetic interference across data centers.', 'Delivers 10G/40G/100G low-latency interconnects between core switches and firewalls.', 'Laser diodes modulate high-speed serial bitstreams across single-mode or multi-mode glass fibers.', false],
        ['net-sd-wan', 'SD-WAN Encrypted Fabric', 'router-switch', 'Software-defined overlay steering branch traffic intelligently across encrypted tunnels.', 'Centralizes security policy distribution and zero-touch branch provisioning.', 'Control plane distributes signed routing/encryption policies to edge appliances.', false],
        ['net-rpki-bgp', 'RPKI BGP Origin Validation', 'crypto-lock', 'Cryptographic infrastructure proving which ASN is authorized to announce an IP prefix.', 'Mitigates global BGP prefix hijacks and traffic redirection attacks.', 'Routers validate received BGP announcements against signed Route Origin Authorizations (ROAs).', false],
        ['net-bcp38-egress', 'BCP38 Anti-Spoofing Filtering', 'firewall', 'Drops outbound packets whose source IP does not belong to the originating subnet.', 'Eliminates source-IP spoofing that enables reflection DDoS attacks.', 'Edge routers apply uRPF (Unicast Reverse Path Forwarding) checks on ingress interfaces.', false],
        ['net-egress-filtering', 'Strict Egress Filtering', 'firewall', 'Restricts outbound connections from production servers to approved update/API destinations.', 'Breaks reverse shells, unauthorized C2 callbacks, and blind data exfiltration.', 'Firewall applies explicit outbound allowlists and blocks direct outbound DNS/SMB.', false],
        ['net-smb-signing', 'SMB3 Encryption & Signing', 'crypto-lock', 'Protects enterprise file-sharing traffic against NTLM relay and eavesdropping.', 'Enforcing SMB signing and disabling SMBv1 closes classic internal lateral movement vectors.', 'Computes AES-CMAC/GMAC integrity tags and optional AES-GCM encryption per SMB message.', false],
        ['net-ldap-ldaps', 'LDAPS & Channel Binding', 'api-auth-vault', 'Encrypts directory queries and binds TLS session hashes to prevent credential relay.', 'Protects Active Directory authentication and user-lookup traffic across LANs.', 'Wraps LDAP directory transactions inside TLS 1.3 with cryptographic channel binding tokens.', false],
        ['net-email-dmarc', 'SPF, DKIM & DMARC Mail Auth', 'firewall', 'Cryptographic email domain controls stopping spoofed phishing and business email compromise.', 'Verifies sending server IP (SPF), message signature (DKIM), and rejection policy (DMARC).', 'Receiving MTAs check DNS TXT records and RSA/Ed25519 header signatures before inbox delivery.', false],
        ['net-mtu-fragmentation', 'MTU & Fragmentation Safety', 'packet-viz', 'Controls maximum frame size while blocking tiny-fragment firewall evasion attacks.', 'Reassembling fragments at perimeter firewalls prevents split-signature IDS bypasses.', 'Negotiates Path MTU via ICMPv6/DF bits and drops anomalous overlapping IP fragments.', false],
        ['net-syn-cookies', 'SYN Cookies & Flood Defense', 'firewall', 'Defends TCP listeners from half-open SYN flood state-table exhaustion.', 'Allows legitimate clients to complete handshakes even under heavy volumetric floods.', 'Encodes connection parameters cryptographically inside the initial TCP sequence number.', false],
        ['net-vrf-isolation', 'VRF Virtual Routing Isolation', 'router-switch', 'Maintains completely separate routing tables on shared physical router hardware.', 'Isolates management planes, guest networks, and multi-tenant customer traffic cleanly.', 'Assigns interfaces to independent routing/forwarding instances preventing cross-route leaks.', false],
        ['net-oob-mgmt', 'Out-of-Band Management Plane', 'router-switch', 'Dedicated physically isolated network for firewall, switch, and server BMC administration.', 'Ensures attackers on production VLANs can never reach infrastructure admin interfaces.', 'Routes SSH/HTTPS admin sessions exclusively through bastion hosts on a separate VRF.', false],
        ['net-k8s-cni', 'Kubernetes CNI & NetworkPolicy', 'firewall', 'Container networking plugins (Cilium/Calico) enforcing pod-to-pod L3/L4/L7 isolation.', 'Prevents compromised frontend pods from directly connecting to backend databases.', 'Programs kernel eBPF maps or iptables rules dynamically from declarative pod labels.', false],
        ['net-service-mesh', 'mTLS Service Mesh (Envoy)', 'crypto-lock', 'Sidecar/ambient proxies automating mutual TLS, retries, and authz between microservices.', 'Rotates short-lived SPIFFE X.509 workload identities automatically every few hours.', 'Intercepts pod traffic via transparent proxies enforcing L7 authorization policies.', false],
        ['net-vpc-peering', 'Cloud VPC & PrivateLink', 'router-switch', 'Isolated cloud virtual networks connecting services privately without traversing public Internet.', 'Eliminates public IP exposure on databases, internal APIs, and KMS endpoints.', 'Software-defined cloud fabric routes traffic across encrypted private virtual interfaces.', false],
        ['net-port-security', 'Switch Port Security', 'router-switch', 'Limits allowed MAC addresses per switch port to stop MAC flooding and rogue hubs.', 'Locks conference room and workstation ports cleanly against physical plug-in attacks.', 'Switch hardware counters enforce maximum learned MACs and drop or shut down violating ports.', false],
        ['net-wpa3-enterprise', 'WPA3-Enterprise Wireless', 'crypto-lock', 'Modern Wi-Fi encryption providing forward secrecy (SAE) and 192-bit enterprise security.', 'Eliminates offline dictionary attacks and protects management frames (PMF).', 'Combines EAP-TLS mutual certificate authentication with per-session GCMP-256 encryption.', false],
        ['net-socket-buffers', 'Kernel Socket Ring Buffers', 'packet-viz', 'High-throughput memory queues decoupling NIC interrupts from application reads.', 'Proper sizing prevents packet drops during DDoS bursts or high-rate PCAP capture.', 'NIC DMA writes descriptors into circular RX/TX rings drained by kernel NAPI polling.', false],
        ['net-proxy-pac', 'Forward Egress Proxy & TLS Audit', 'firewall', 'Centralized outbound web proxy enforcing domain reputation and acceptable-use controls.', 'Blocks known phishing/malware download domains and logs outbound HTTP telemetry.', 'Clients route web egress through authenticated proxy policies with URL category filtering.', false],
      ],
      'https://www.rfc-editor.org/rfc/rfc9293',
      'IETF RFC Standards',
      [
        'Designing segmented zero-trust and DMZ enterprise network topologies',
        'Hardening switches, routers, firewalls, and DNS against spoofing and lateral movement',
        'Capturing and diagnosing protocol telemetry across TCP/IP, HTTP/3, and TLS 1.3',
      ],
    ),
  },

  // 4. CRYPTOGRAPHY (57 objects)
  {
    regionId: 'temporal-cortex',
    categoryId: 'cryptography',
    categoryName: 'Cryptography & PQC',
    accentHex: '#8b5cf6',
    secondaryHex: '#22d3ee',
    deepType: 'crypto-lattice',
    kaliDomainCategory: 'crypto',
    level4Title: 'Cipher Engine, Lattice Polynomial Core & Key Vault',
    level4Components: ['AES-GCM / ChaCha20 Core', 'ML-KEM Lattice Matrix', 'HKDF Key Derivation Unit', 'Hardware Secure Enclave'],
    level5Title: 'Micro-Lattice Node & Constant-Time S-Box Logic',
    level5MicroDetail: 'Visualizing constant-time bit-sliced logic gates, polynomial noise vectors, and authentication tag folding.',
    defaultDocUrl: 'https://csrc.nist.gov/projects/post-quantum-cryptography',
    defaultDocLabel: 'NIST CSRC Standards',
    seeds: buildCategorySeeds(
      [
        ['crypto-aes-gcm', 'AES-256-GCM Authenticated Cipher', 'crypto-lock', 'Symmetric block cipher in Galois/Counter Mode providing both encryption and integrity.', 'Standard for TLS 1.3, database field encryption, and cloud storage protection.', 'Encrypts plaintext via counter-mode keystream and computes a 128-bit GHASH authentication tag.', true],
        ['crypto-rsa-oaep', 'RSA-OAEP Asymmetric Encryption', 'crypto-lock', 'Classical public-key cryptosystem based on integer factorization hardness.', 'Used in legacy PKI certificates and key wrapping while transitioning toward ECC and PQC.', 'Pads plaintext with OAEP randomness before modular exponentiation with the recipient public key.', true],
        ['crypto-ecc-curve25519', 'Elliptic Curve Cryptography (ECC)', 'crypto-lock', 'Compact, high-speed public-key cryptography (X25519 / Ed25519 / P-256).', 'Delivers strong classical security with small keys ideal for TLS, SSH, and mobile hardware.', 'Relies on the Elliptic Curve Discrete Logarithm Problem using constant-time Montgomery ladders.', true],
        ['crypto-hashing-sha', 'Cryptographic Hashing (SHA-2 / SHA-3)', 'microchip-pqc', 'One-way collision-resistant digest functions guaranteeing file and message integrity.', 'Secures forensic evidence chains, software checksums, Merkle trees, and HMAC authentication.', 'Absorbs arbitrary input bytes through Merkle-Damgård (SHA-256) or Keccak sponge (SHA-3) rounds.', true],
        ['crypto-digital-signatures', 'Digital Signatures (Ed25519 / ECDSA)', 'security-key', 'Proves message authenticity, integrity, and non-repudiation via asymmetric key pairs.', 'Signs TLS certificates, software releases, Git commits, JWTs, and audit logs.', 'Hashes message digest and signs with private key; anyone verifies mathematically using public key.', true],
        ['crypto-key-exchange', 'Key Exchange (ECDH / X25519)', 'crypto-lock', 'Establishes a shared secret across an eavesdropped public network with forward secrecy.', 'Powers every modern TLS 1.3, SSH, Signal, and WireGuard session setup.', 'Both parties exchange ephemeral public points and derive an identical shared secret via scalar multiplication.', true],
        ['crypto-ml-kem', 'ML-KEM (FIPS 203 / Kyber)', 'microchip-pqc', 'NIST-standardized post-quantum Key Encapsulation Mechanism based on Module-LWE lattices.', 'Protects long-lived traffic against harvest-now-decrypt-later quantum adversaries.', 'Encapsulates shared entropy inside noisy high-dimensional polynomial lattice equations.', true],
        ['crypto-ml-dsa', 'ML-DSA (FIPS 204 / Dilithium)', 'microchip-pqc', 'NIST-standardized post-quantum lattice digital signature standard.', 'Provides quantum-resistant integrity for code signing, certificates, and audit trails.', 'Uses Fiat-Shamir with Aborts over Module-LWE/SIS lattices for fast signature verification.', true],
        ['crypto-pqc-hybrid', 'Post-Quantum Hybrid Cryptography', 'microchip-pqc', 'Combines classical X25519/Ed25519 with ML-KEM/ML-DSA for defense-in-depth migration.', 'Guarantees security holds if either the classical or lattice assumption remains unbroken.', 'Concatenates classical and PQC shared secrets into HKDF to derive final session keys.', true],
        ['crypto-chacha20', 'ChaCha20-Poly1305 AEAD', 'crypto-lock', 'High-speed constant-time ARX stream cipher paired with Poly1305 authenticator.', 'Excels on mobile ARM CPUs lacking hardware AES-NI instructions and powers WireGuard.', 'Mixes 256-bit key, nonce, and counter via quarter-round add-rotate-XOR operations.', false],
        ['crypto-slh-dsa', 'SLH-DSA (FIPS 205 / SPHINCS+)', 'microchip-pqc', 'Stateless hash-based post-quantum signature relying strictly on hash security assumptions.', 'Conservative PQC backup for long-lived root CAs and firmware verification.', 'Constructs hyper-trees of few-time hash signatures requiring zero lattice assumptions.', false],
        ['crypto-hkdf', 'HKDF Key Derivation (RFC 5869)', 'microchip-pqc', 'Extract-and-expand key derivation function converting raw secrets into scoped subkeys.', 'Separates encryption, MAC, and IV keys cleanly inside TLS 1.3 and envelope encryption.', 'Extracts uniform pseudorandom key via HMAC and expands domain-separated output keys.', false],
        ['crypto-argon2id', 'Argon2id Password Hashing', 'crypto-lock', 'Memory-hard password hashing winner of the Password Hashing Competition.', 'Resists both GPU brute-force and side-channel timing attacks on stored credential hashes.', 'Fills configurable megabytes of RAM with data-dependent and independent passes plus unique salt.', false],
        ['crypto-hmac', 'HMAC Message Authentication', 'crypto-lock', 'Keyed-hash message authentication code proving payload integrity between shared-secret peers.', 'Secures webhook payloads, API request signing, and HKDF derivations.', 'Computes H((K ⊕ opad) || H((K ⊕ ipad) || message)) resistant to length-extension attacks.', false],
        ['crypto-blake3', 'BLAKE3 Cryptographic Hash', 'microchip-pqc', 'Ultra-fast parallelizable tree-based cryptographic hash with keyed and XOF modes.', 'Ideal for high-throughput content addressing, file deduplication, and integrity verification.', 'Processes 1 KB chunks in parallel SIMD lanes combined via a binary Merkle tree.', false],
        ['crypto-pki-x509', 'PKI & X.509 Certificates', 'security-key', 'Hierarchical trust framework binding public keys to verified domain and workload identities.', 'Enables browsers and APIs to authenticate remote servers automatically across the Internet.', 'Signed certificate chains link leaf entities through Intermediate CAs to trusted Root stores.', false],
        ['crypto-cert-transparency', 'Certificate Transparency (CT)', 'security-key', 'Public append-only cryptographic logs exposing every publicly trusted TLS certificate.', 'Allows domain owners to spot misissued or rogue certificates within minutes.', 'CAs submit certificates to Merkle-tree CT logs producing Signed Certificate Timestamps (SCTs).', false],
        ['crypto-hsm', 'Hardware Security Module (HSM)', 'security-key', 'Tamper-resistant FIPS 140-3 physical appliance safeguarding root signing and master keys.', 'Performs cryptographic operations inside hardware boundaries; private keys never export.', 'Zeroizes internal key RAM immediately if physical tamper sensors trigger.', false],
        ['crypto-cloud-kms', 'Cloud KMS & Envelope Encryption', 'security-key', 'Managed key service encrypting per-record Data Encryption Keys under rotatable Master Keys.', 'Combines local high-speed AES-GCM performance with centralized IAM access auditing.', 'KMS wraps/unwraps DEKs via API while data payloads stay local to the application.', false],
        ['crypto-fido2-webauthn', 'FIDO2 / WebAuthn Hardware Keys', 'security-key', 'Phishing-resistant public-key authentication bound strictly to exact browser origins.', 'Stops credential stuffing and real-time adversary-in-the-middle phishing proxies.', 'Hardware token signs server challenge + RP origin hash only after physical user presence touch.', false],
        ['crypto-tpm2', 'TPM 2.0 Platform Trust', 'microchip-pqc', 'Discrete security coprocessor measuring boot integrity and sealing disk encryption keys.', 'Unlocks LUKS/BitLocker keys only if UEFI/kernel PCR measurements match known-good state.', 'Extends SHA-256 measurements into hardware Platform Configuration Registers during boot.', false],
        ['crypto-csprng', 'CSPRNG Cryptographic Entropy', 'microchip-pqc', 'Unpredictable random number generation critical for keys, nonces, salts, and session tokens.', 'Weak randomness collapses even mathematically strong ciphers; always use OS getrandom().', 'Pools hardware entropy (RDRAND, jitter) into ChaCha20/CTR-DRBG kernel generators.', false],
        ['crypto-nonce-safety', 'Nonce Uniqueness & AEAD Safety', 'crypto-lock', 'Prevents catastrophic keystream reuse in AES-GCM and ChaCha20-Poly1305.', 'Use 96-bit CSPRNG nonces with key rotation or XChaCha20 192-bit extended nonces.', 'Ensures every (key, nonce) pair is strictly unique across the lifetime of an encryption key.', false],
        ['crypto-pfs', 'Perfect Forward Secrecy (PFS)', 'crypto-lock', 'Ensures compromise of a server long-term private key never decrypts past recorded sessions.', 'Mandatory in TLS 1.3 via ephemeral X25519/ECDHE key agreements.', 'Destroys ephemeral session key material immediately once the TLS handshake completes.', false],
        ['crypto-merkle-trees', 'Merkle Hash Trees', 'microchip-pqc', 'Binary hash trees allowing logarithmic-size integrity proofs over massive datasets.', 'Powers Certificate Transparency, Git commits, package transparency, and audit logs.', 'Pairs child hashes upward recursively until a single tamper-evident root digest remains.', false],
        ['crypto-constant-time', 'Constant-Time Operations', 'microchip-pqc', 'Prevents remote timing side-channels when comparing MACs, tokens, or secret keys.', 'Always use crypto.timingSafeEqual() instead of === for secrets and digests.', 'Executes identical CPU instruction paths and memory lookups regardless of secret byte values.', false],
        ['crypto-key-rotation', 'Automated Key Rotation & Crypto-Agility', 'security-key', 'Versioned key lifecycles enabling rapid rotation and smooth PQC algorithm upgrades.', 'Stores keyId and algorithm metadata alongside every ciphertext envelope.', 'Encrypts new records with active key version while retaining prior keys strictly for decryption.', false],
        ['crypto-mtls', 'Mutual TLS (mTLS)', 'security-key', 'Authenticates both client and server cryptographically via X.509 certificates.', 'Secures service-to-service APIs, zero-trust gateways, and administrative endpoints.', 'Server requests Certificate + CertificateVerify messages from client during TLS 1.3 handshake.', false],
        ['crypto-tls13-handshake', 'TLS 1.3 1-RTT Handshake', 'crypto-lock', 'Streamlined transport encryption removing obsolete RSA key exchange, SHA-1, and CBC.', 'Encrypts server certificates and completes key agreement in a single round trip.', 'Combines ephemeral key share, HKDF key schedule, and AEAD record protection.', false],
        ['crypto-jws-jwe', 'JWT Signing & Encryption (JWS/JWE)', 'api-auth-vault', 'Standardized JSON token envelopes providing verifiable claims and optional payload confidentiality.', 'Must explicitly pin allowed verification algorithms to block alg:none or RS256/HS256 confusion.', 'Signs Base64URL header.payload with asymmetric key and validates iss, aud, and exp claims.', false],
        ['crypto-aes-siv', 'AES-GCM-SIV Misuse Resistance', 'crypto-lock', 'Deterministic authenticated cipher tolerating accidental nonce reuse gracefully.', 'Valuable in distributed serverless environments where nonce state is hard to coordinate.', 'Derives synthetic IV from plaintext and AAD before counter-mode encryption.', false],
        ['crypto-scrypt-pbkdf2', 'PBKDF2 & scrypt KDFs', 'crypto-lock', 'Iterated and memory-hard key derivation standards stretching passphrases into symmetric keys.', 'Used in FIPS environments (PBKDF2-HMAC-SHA256) and encrypted keystores (scrypt).', 'Applies tens of thousands of pseudorandom iterations plus per-user salt.', false],
        ['crypto-shamir-sss', 'Shamir Secret Sharing', 'security-key', 'Splits a critical master recovery secret into M-of-N cryptographic shares.', 'Eliminates single points of trust for root CA ceremonies and HSM quorum recovery.', 'Encodes secret as constant term of degree M-1 polynomial over a finite field.', false],
        ['crypto-threshold-sig', 'Threshold Signatures (FROST)', 'security-key', 'Allows M-of-N signers to jointly produce one standard signature without reconstructing the key.', 'Protects high-value software signing and treasury infrastructure against single-host theft.', 'Participants exchange commitments and partial shares combining into a valid Schnorr/EdDSA signature.', false],
        ['crypto-zkp', 'Zero-Knowledge Proofs (ZKP)', 'microchip-pqc', 'Proves knowledge of a secret or compliance property without revealing underlying sensitive data.', 'Emerging for privacy-preserving identity verification and verifiable computation.', 'Prover constructs succinct mathematical witness verified in milliseconds without exposing inputs.', false],
        ['crypto-side-channel', 'Side-Channel Mitigation', 'microchip-pqc', 'Protects cryptographic hardware against power analysis, cache timing, and EM leakage.', 'Applies masking, blinding, and hardware AES-NI instructions to keep keys silent.', 'Eliminates secret-dependent branches and secret-indexed memory table lookups.', false],
        ['crypto-padding-oracle', 'Padding Oracle Prevention', 'crypto-lock', 'Eliminates CBC decryption error leaks by migrating exclusively to AEAD ciphers.', 'Modern systems replace unauthenticated AES-CBC with AES-GCM or ChaCha20-Poly1305.', 'Verifies authentication tag before any decryption output or error distinction occurs.', false],
        ['crypto-ocsp-stapling', 'OCSP Stapling & Revocation', 'security-key', 'Delivers signed CA revocation status inline during TLS handshake without leaking client browsing.', 'Prevents slow third-party CA lookups and hardens against revoked-certificate abuse.', 'Server caches short-lived signed OCSP responses from its CA and staples them into TLS handshakes.', false],
        ['crypto-openpgp', 'OpenPGP Message Security', 'security-key', 'End-to-end encryption and detached signing standard for email, Linux packages, and Git.', 'Secures software release verification and encrypted vulnerability disclosure reports.', 'Combines hybrid asymmetric session key wrapping with symmetric AEAD payload encryption.', false],
        ['crypto-cose-cbor', 'COSE Binary Signing (RFC 9052)', 'security-key', 'Compact binary counterpart to JOSE used by FIDO2/WebAuthn and IoT firmware.', 'Minimizes bandwidth and parsing ambiguity on constrained embedded security devices.', 'Encodes headers, signatures, and keys cleanly in deterministic CBOR binary format.', false],
        ['crypto-fips-140-3', 'FIPS 140-3 Validated Modules', 'microchip-pqc', 'Government cryptographic module certification ensuring self-tests and approved primitives.', 'Required in regulated healthcare, defense, and public-sector security deployments.', 'Enforces power-on known-answer tests, zeroization routines, and approved algorithm boundaries.', false],
        ['crypto-shor-threat', 'Shor Quantum Algorithm Threat', 'microchip-pqc', 'Quantum period-finding algorithm capable of breaking RSA and ECC at large fault-tolerant scale.', 'Motivates immediate migration planning for long-retention secrets and PKI roots.', 'Uses Quantum Fourier Transform to factor large integers and solve discrete logs in polynomial time.', false],
        ['crypto-grover-impact', 'Grover Search & AES-256 Margin', 'microchip-pqc', 'Quantum unstructured search providing a quadratic speedup against symmetric keys and hashes.', 'AES-256 and SHA-256/SHA-3-256 retain strong 128-bit+ post-quantum security margins.', 'Amplifies target amplitude in O(√N) queries; doubling key size restores full classical hardness.', false],
        ['crypto-lwe-lattices', 'Module-LWE Lattice Hardness', 'microchip-pqc', 'Mathematical foundation of NIST ML-KEM and ML-DSA resistant to known quantum algorithms.', 'Finds short vectors in high-dimensional noisy lattices where no efficient quantum solver exists.', 'Adds controlled small error polynomials to linear algebraic equations over ring quotients.', false],
        ['crypto-key-wrap', 'AES Key Wrap (RFC 3394)', 'crypto-lock', 'Specialized authenticated cipher for wrapping symmetric keys inside keystores and HSMs.', 'Protects backup keys and KMS ciphertexts without needing external nonces.', 'Iteratively mixes 64-bit key blocks with an integrity check value across six AES rounds.', false],
        ['crypto-secure-enclave', 'Hardware Secure Enclaves', 'microchip-pqc', 'Isolated silicon subsystems (Apple Secure Enclave, Titan, TEEs) running dedicated crypto OS.', 'Protects device passkeys and biometric templates even if the main OS kernel is compromised.', 'Communicates over mailbox channels enforcing hardware-backed rate limits and key isolation.', false],
        ['crypto-audit-chaining', 'Hash-Chained Tamper-Evident Logs', 'microchip-pqc', 'Links each security audit log entry cryptographically to the SHA-256 digest of its predecessor.', 'Immediately detects silent deletion or retroactive editing of database audit trails.', 'Computes entryHash = SHA256(prevHash || canonicalEntry) optionally signed with ML-DSA.', false],
        ['crypto-blind-signatures', 'Blind Signatures & Privacy Pass', 'security-key', 'Allows an issuer to sign an anonymous token without seeing its final serial value.', 'Reduces invasive tracking while proving human or paid access at web gateways.', 'Client blinds message mathematically, receives signature, and unblinds it for unlinkable redemption.', false],
        ['crypto-double-ratchet', 'Double Ratchet Messaging', 'crypto-lock', 'Provides both forward secrecy and post-compromise self-healing for encrypted chat.', 'Combines Diffie-Hellman ratchet steps with symmetric KDF chain ratchets per message.', 'Every message uses a fresh single-use key immediately erased after encryption/decryption.', false],
        ['crypto-noise-framework', 'Noise Protocol Framework', 'crypto-lock', 'Composable handshake patterns powering WireGuard, Lightning, and modern encrypted tunnels.', 'Simplifies formal security verification compared to monolithic legacy negotiation protocols.', 'Mixes ephemeral and static DH keys into a running transcript hash and symmetric cipher state.', false],
        ['crypto-spiffe-svid', 'SPIFFE / SPIRE Workload Identity', 'security-key', 'Eliminates static API keys by issuing short-lived cryptographic SVIDs to verified workloads.', 'Binds cloud workloads to verifiable URIs attested directly by platform/kernel metadata.', 'SPIRE agents attest node/container identity and auto-rotate X.509 or JWT SVIDs.', false],
        ['crypto-sigstore-cosign', 'Sigstore & Keyless Code Signing', 'security-key', 'Signs container images and releases using ephemeral OIDC certs logged in Rekor.', 'Eliminates long-lived private signing keys sitting vulnerable in CI/CD secret variables.', 'Fulcio issues short-lived cert tied to OIDC identity; Rekor timestamps signature publicly.', false],
        ['crypto-hmac-drbg', 'Deterministic Random Generators', 'microchip-pqc', 'NIST SP 800-90A constructions expanding hardware seed entropy into continuous random streams.', 'Provides auditable, backtracking-resistant randomness for cryptographic libraries.', 'Reseeds internal HMAC/AES state periodically from OS hardware entropy sources.', false],
        ['crypto-field-encryption', 'Application-Layer Field Encryption', 'crypto-lock', 'Encrypts PII and sensitive columns inside the app before writing to PostgreSQL/Firestore.', 'Protects sensitive user fields even if a raw database backup snapshot is leaked.', 'Uses authenticated AES-256-GCM with AAD bound to record ID and column name.', false],
        ['crypto-deterministic-index', 'Blind Indexing for Encrypted Data', 'crypto-lock', 'Enables exact-match lookups on encrypted database fields without exposing plaintext.', 'Uses keyed HMAC-SHA256 truncated digests stored alongside encrypted columns.', 'Application computes blind index with separate secret key before executing parameterized lookup.', false],
        ['crypto-ssh-ca', 'SSH Certificate Authorities', 'security-key', 'Replaces sprawling static authorized_keys files with short-lived signed SSH user certificates.', 'Automates instant access expiration and eliminates TOFU host key warnings.', 'Central CA signs ephemeral user public keys valid for hours with explicit principal scopes.', false],
        ['crypto-agility-inventory', 'Cryptographic Bill of Materials', 'microchip-pqc', 'Automated inventory cataloguing every cipher, key length, and TLS library across an estate.', 'First operational step required by NIST and CISA for Post-Quantum Cryptography migration.', 'Scans source repos, binaries, and live TLS endpoints into structured CBOM manifests.', false],
      ],
      'https://csrc.nist.gov/projects/post-quantum-cryptography',
      'NIST CSRC Standards',
      [
        'Securing data in transit (TLS 1.3) and sensitive database fields at rest (AES-256-GCM)',
        'Deploying phishing-resistant FIDO2 hardware keys and HSM/KMS key lifecycles',
        'Preparing long-term secrets for quantum resilience with hybrid ML-KEM and ML-DSA',
      ],
    ),
  },

  // 5. DIGITAL FORENSICS (57 objects)
  {
    regionId: 'occipital-cortex',
    categoryId: 'digital-forensics',
    categoryName: 'Digital Forensics',
    accentHex: '#d946ef',
    secondaryHex: '#22d3ee',
    deepType: 'forensics-platter',
    kaliDomainCategory: 'forensics',
    level4Title: 'Write-Blocker, Disk Platter & RAM Acquisition Matrix',
    level4Components: ['Hardware Write-Blocker', 'Platter Sector Reader', 'Volatile RAM Page Parser', 'SHA-256 Chain Verifier'],
    level5Title: 'Magnetic Sector Bitstream & Hex Signature Laser',
    level5MicroDetail: 'Inspecting microscopic sector clusters, inode pointers, and live hex-signature laser sweeps.',
    defaultDocUrl: 'https://www.sleuthkit.org/autopsy/docs/',
    defaultDocLabel: 'Sleuth Kit / Autopsy Docs',
    seeds: buildCategorySeeds(
      [
        ['for-disk-imaging', 'Forensic Disk Imaging', 'forensics-station', 'Creates bit-for-bit raw or E01 copies of storage drives without altering original media.', 'Preserves deleted files, slack space, and partition tables for repeatable offline examination.', 'Acquires sectors sequentially through hardware write-blockers while computing SHA-256 digests.', true],
        ['for-file-recovery', 'Deleted File Carving & Recovery', 'forensics-station', 'Reconstructs deleted documents, images, and logs from unallocated storage clusters.', 'Recovers evidence even when attackers empty recycle bins or wipe directory entries.', 'Scans raw disk blocks for file-format magic headers/footers and orphaned filesystem metadata.', true],
        ['for-memory-analysis', 'Volatile RAM Memory Analysis', 'forensics-station', 'Examines live RAM captures to uncover fileless malware, injected code, and network sockets.', 'Captures decrypted secrets and hidden processes that vanish forever upon power-off.', 'Volatility parses OS kernel pools, process descriptors, VAD trees, and loaded DLL lists.', true],
        ['for-metadata', 'File & Artifact Metadata Analysis', 'forensics-station', 'Extracts EXIF camera GPS, PDF authors, Office revision history, and MACB timestamps.', 'Correlates document provenance and detects timestamp stomping during investigations.', 'Parses embedded structural headers inside media, archive, and filesystem metadata records.', true],
        ['for-evidence-collection', 'Order of Volatility & Chain of Custody', 'forensics-station', 'Captures most-ephemeral data first (CPU/RAM/network before disk) with strict audit logs.', 'Guarantees courtroom admissibility by proving evidence remained unaltered from collection to report.', 'Documents collector, UTC timestamp, serial numbers, and matching SHA-256 verification hashes.', true],
        ['for-malware-analysis', 'Isolated Malware Analysis Sandbox', 'malware-sandbox', 'Safely dissects suspicious binaries via static disassembly and air-gapped dynamic execution.', 'Extracts C2 domains, mutexes, registry persistence, and YARA rules for rapid enterprise blocking.', 'Instruments API calls and simulated network responses inside snapshot-restorable isolated VMs.', true],
        ['for-filesystems', 'NTFS, ext4 & APFS Internals', 'forensics-station', 'Deep structural examination of Master File Tables, inodes, journals, and snapshots.', 'Exposes exact file creation, rename, deletion, and alternate data stream histories.', 'Parses low-level filesystem tables offline using The Sleuth Kit without mounting live media.', true],
        ['for-write-blocker', 'Hardware Write-Blocker', 'forensics-station', 'Physical SATA/NVMe/USB bridge permitting read commands while blocking all write commands.', 'Prevents the forensic workstation OS from accidentally modifying timestamps on suspect drives.', 'Intercepts storage bus commands in firmware and drops write/flush/format instructions.', false],
        ['for-sha256-chain', 'Cryptographic Evidence Hashing', 'crypto-lock', 'Verifies bit-level identity between original seized media and working forensic copies.', 'Detects storage corruption or tampering across multi-analyst investigations.', 'Computes SHA-256 digests on acquisition and re-validates before every analysis phase.', false],
        ['for-ntfs-mft', 'NTFS $MFT & $UsnJrnl Analysis', 'forensics-station', 'Master File Table and Update Sequence Number journal recording every NTFS file mutation.', 'Reveals timestomping by comparing $STANDARD_INFORMATION against $FILE_NAME attributes.', 'Parses 1024-byte MFT records and sequential USN change records into unified timelines.', false],
        ['for-ext4-journal', 'Linux ext4 Inode & Journal', 'forensics-station', 'Inspects inode timestamps, indirect block pointers, and ext4 journal transaction history.', 'Recovers recently deleted scripts, attacker toolkits, and web-shell drop times on Linux hosts.', 'Reads superblock, group descriptors, and journal blocks directly via debugfs/TSK.', false],
        ['for-apfs-snapshots', 'macOS APFS Snapshots & FSEvents', 'forensics-station', 'Examines read-only APFS Time Machine snapshots and historical filesystem event logs.', 'Allows investigators to view prior filesystem states even after files were deleted.', 'Parses APFS B-tree object maps and compressed /.fseventsd transaction logs.', false],
        ['for-slack-space', 'File & Volume Slack Inspection', 'forensics-station', 'Searches unused bytes between logical file end and allocated cluster boundary.', 'Can contain remnants of previously deleted plaintext files or hidden data.', 'Reads full allocated cluster sizes directly from raw disk images bypassing OS file APIs.', false],
        ['for-ram-acquisition', 'Live Memory Capture (LiME / WinPmem)', 'forensics-station', 'Acquires physical RAM images safely with minimal memory footprint on live hosts.', 'Preserves active encryption keys, injected shellcode, and decrypted command buffers.', 'Signed acquisition driver reads physical memory ranges streaming directly to external media.', false],
        ['for-process-tree', 'Memory Process Tree Reconstruction', 'forensics-station', 'Identifies anomalous parent-child spawns (e.g., web server spawning PowerShell/bash).', 'Exposes unlinked hidden processes via pool-tag scanning even when rootkits hide them.', 'Cross-references active EPROCESS/task_struct linked lists against raw kernel pool scans.', false],
        ['for-dll-injection', 'Code Injection & Hollowing Detection', 'malware-sandbox', 'Detects executable private memory regions (PAGE_EXECUTE_READWRITE) unbacked by disk files.', 'Catches reflective DLL injection, process hollowing, and in-memory beacons.', 'Inspects memory VAD protection flags and compares in-memory PE headers against disk binaries.', false],
        ['for-registry-hives', 'Windows Registry Forensics', 'forensics-station', 'Examines SAM, SYSTEM, SOFTWARE, and NTUSER.DAT hives for persistence and user activity.', 'Uncovers Run keys, USB device serial history, mounted shares, and service installations.', 'Parses binary registry cell structures and key last-write timestamps offline.', false],
        ['for-prefetch', 'Windows Prefetch Execution Proof', 'forensics-station', 'Proves whether and how many times an executable ran, plus referenced files and timestamps.', 'Critical for proving attacker tools actually executed even after binaries are deleted.', 'Decodes compressed .pf files recording run count, last eight execution times, and loaded paths.', false],
        ['for-shimcache-amcache', 'Shimcache & Amcache Artifacts', 'forensics-station', 'Tracks historical executables present on Windows endpoints alongside SHA-1 file hashes.', 'Identifies attacker binaries that were staged and later wiped from disk.', 'Parses AppCompatCache registry blobs and Amcache.hve binary databases.', false],
        ['for-evtx-logs', 'Windows EVTX Security Event Logs', 'forensics-station', 'Structured XML event records tracking logons (4624/4625), service installs (7045), and PowerShell.', 'Forms the chronological backbone of enterprise Windows incident reconstructions.', 'Parses binary EVTX chunks extracting UTC timestamps, Logon IDs, and source IPs.', false],
        ['for-linux-logs', 'Linux /var/log & wtmp/btmp Triage', 'forensics-station', 'Correlates auth.log, secure, audit.log, and binary login records (wtmp/btmp/lastlog).', 'Traces SSH brute force, accepted keys, sudo elevation, and lateral login timelines.', 'Parses text and utmp binary structures into normalized UTC forensic timelines.', false],
        ['for-browser-sqlite', 'Browser SQLite History & Downloads', 'forensics-station', 'Recovers download URLs, referrer chains, extensions, and cached artifacts from SQLite DBs.', 'Identifies initial phishing links or drive-by payloads during workstation triage.', 'Queries SQLite tables, WAL journals, and freelist pages offline on read-only copies.', false],
        ['for-email-headers', 'Email Header & Phishing Forensics', 'forensics-station', 'Traces Received hops, SPF/DKIM/DMARC verdicts, Return-Path mismatches, and MIME payloads.', 'Attributes phishing campaigns and distinguishes spoofed relays from compromised accounts.', 'Parses RFC 5322 headers bottom-to-top verifying cryptographic DKIM and IP reputation.', false],
        ['for-pdf-inspection', 'Malicious PDF Object Analysis', 'malware-sandbox', 'Inspects PDF /JS, /OpenAction, /Launch, and embedded streams without opening in a viewer.', 'Safely extracts weaponized links or obfuscated scripts from phishing attachments.', 'Parses indirect PDF object trees and decompresses FlateDecode streams statically.', false],
        ['for-office-macros', 'Office OpenXML & Macro Triage', 'malware-sandbox', 'Unzips .docx/.xlsx archives to inspect VBA macros, external template links, and OLE streams.', 'Identifies macro downloaders and template-injection lures without executing Office.', 'Extracts vbaProject.bin and XML relationship targets using oletools offline.', false],
        ['for-pe-headers', 'Windows PE Binary Inspection', 'malware-sandbox', 'Analyzes compile timestamps, import tables (IAT), section entropy, and Authenticode certs.', 'High section entropy signals packing/encryption; suspicious imports reveal injection or crypto.', 'Parses DOS, COFF, Optional, and Section headers directly from raw executable bytes.', false],
        ['for-elf-forensics', 'Linux ELF Malware Triage', 'malware-sandbox', 'Examines stripped symbols, dynamic libraries, strings, and embedded scripts in Linux binaries.', 'Identifies cryptominers, SSH backdoors, and container-escape toolkits.', 'Inspects ELF segments, .rodata strings, and syscall stubs statically.', false],
        ['for-entropy-packing', 'Entropy & Packer Detection', 'malware-sandbox', 'Measures byte randomness (0–8 bits) across binary sections to flag UPX or custom crypters.', 'Guides analysts directly to encrypted payload stages hidden inside benign-looking wrappers.', 'Computes sliding-window Shannon entropy curves over executable sections.', false],
        ['for-pcap-carving', 'PCAP Stream & File Carving', 'wireshark-analyzer', 'Reassembles TCP streams and extracts transferred HTTP/SMB/FTP files from packet captures.', 'Recovers malware payloads, exfiltrated archives, and command transcripts directly from wire data.', 'Follows TCP sequence reassembly and parses MIME/HTTP content boundaries.', false],
        ['for-supertimeline', 'Plaso Super-Timeline Correlation', 'forensics-station', 'Merges filesystem, registry, browser, and event logs into one unified chronological timeline.', 'Reveals exact second-by-second attacker actions across disparate host artifacts.', 'Log2timeline runs modular parsers normalizing all timestamps to ISO-8601 UTC.', false],
        ['for-autopsy', 'Autopsy & The Sleuth Kit', 'forensics-station', 'Open-source digital forensics platform automating disk indexing, keyword search, and carving.', 'Streamlines multi-drive investigations with timeline views and NSRL known-file filtering.', 'Executes modular ingest pipelines over raw/E01 disk images storing findings in SQLite/Solr.', false],
        ['for-volatility3', 'Volatility 3 Memory Framework', 'forensics-station', 'Modern Python 3 memory forensics suite supporting Windows, Linux, and macOS RAM dumps.', 'Automates detection of hidden processes, rootkits, shellcode, and network connections.', 'Uses intermediate symbol tables (ISF) to walk OS kernel data structures cleanly.', false],
        ['for-kape-triage', 'Rapid Live Artifact Triage', 'forensics-station', 'Collects targeted high-value forensic files (MFT, EVTX, Registry) in minutes instead of hours.', 'Enables rapid scoping across dozens of endpoints during active breaches.', 'Copies declared artifact targets via raw NTFS reads preserving timestamps and metadata.', false],
        ['for-cloudtrail', 'Cloud Audit Log Forensics', 'forensics-station', 'Investigates IAM key creation, bucket policy changes, and API calls in CloudTrail/GCP Audit.', 'Reconstructs cloud account takeovers and unauthorized snapshot sharing.', 'Correlates caller principal, source IP, user-agent, and request parameters across JSON logs.', false],
        ['for-container-layers', 'Container Filesystem Diff Forensics', 'forensics-station', 'Inspects writable OverlayFS upper layers to spot files modified after container start.', 'Immediately isolates dropped webshells or tampered binaries compared to immutable base image.', 'Diffs container overlay upperdir against signed OCI image layer digests.', false],
        ['for-persistence-hunt', 'Persistence Mechanism Examination', 'forensics-station', 'Audits scheduled tasks, systemd units, WMI subscriptions, SSH keys, and shell profiles.', 'Ensures eradication removes every hidden backdoor before returning systems to production.', 'Enumerates known OS autorun locations and verifies cryptographic binary signatures.', false],
        ['for-rootkit-triage', 'Kernel & Userland Rootkit Analysis', 'malware-sandbox', 'Detects LD_PRELOAD hooks, hidden PIDs, and tampered syscall tables via cross-view checks.', 'Reveals stealthy implants that lie to live OS utilities like ps or ls.', 'Compares live API output against offline disk images and raw RAM kernel tables.', false],
        ['for-anti-forensics', 'Anti-Forensics & Log Clearing Detection', 'forensics-station', 'Flags cleared event logs (Event 1102), zeroed bash history, and impossible MFT timestamps.', 'Even attempts to erase tracks leave unmistakable meta-artifacts in journals and SIEMs.', 'Correlates log sequence gaps and $STANDARD_INFO vs $FILE_NAME timestamp discrepancies.', false],
        ['for-steganography', 'Steganography & Hidden Data Detection', 'forensics-station', 'Inspects LSB pixel distributions, trailing bytes after EOF markers, and anomalous file chunks.', 'Detects covert data hidden inside PNG, JPEG, WAV, or archive files.', 'Applies statistical chi-square analysis and structural chunk validation on media files.', false],
        ['for-nsrl-hashing', 'Known-Good Hash Filtering (NSRL)', 'forensics-station', 'Filters out millions of verified OS and vendor binaries using NIST reference hash sets.', 'Dramatically reduces analyst workload so unknown or modified files stand out instantly.', 'Matches computed file SHA-256 hashes against indexed NIST NSRL databases.', false],
        ['for-usb-history', 'Removable Media & USB Forensics', 'forensics-station', 'Reconstructs exact USB drive make, serial number, first/last insertion, and user account.', 'Essential for insider-threat and air-gap data exfiltration investigations.', 'Correlates USBSTOR registry keys, setupapi.dev.log, and Linux udev/journal logs.', false],
        ['for-bash-zsh-history', 'Shell History & Command Artifacts', 'forensics-station', 'Examines .bash_history, .zsh_history, PowerShell ConsoleHost_history, and viminfo.', 'Reconstructs exact commands executed interactively by an operator or intruder.', 'Parses per-user history files alongside auditd EXECVE logs for tamper resistance.', false],
        ['for-webshell-triage', 'Web Shell Artifact Analysis', 'malware-sandbox', 'Identifies unauthorized server-side PHP/JSP/ASPX scripts hidden inside webroot folders.', 'Correlates HTTP POST access logs with newly created files in upload directories.', 'Scans web directories for obfuscated eval/exec patterns and compares against clean Git commits.', false],
        ['for-network-beacons', 'C2 Beacon Interval Forensics', 'wireshark-analyzer', 'Detects periodic outbound check-ins and jittered heartbeat flows inside proxy/PCAP logs.', 'Exposes compromised hosts even when C2 payloads are encrypted with TLS.', 'Computes inter-arrival time histograms and JA3/JA4 TLS client fingerprints.', false],
        ['for-ja4-fingerprinting', 'JA3 / JA4 TLS Fingerprinting', 'wireshark-analyzer', 'Classifies client applications by TLS ClientHello ciphers, extensions, and ALPN order.', 'Spots malware or unauthorized scripts impersonating standard browser User-Agents.', 'Hashes normalized ClientHello protocol metadata into deterministic lookup fingerprints.', false],
        ['for-mobile-triage', 'Mobile Backup & Log Forensics', 'forensics-station', 'Examines iOS sysdiagnose and Android bugreport/ADB logs for spyware indicators.', 'Detects unauthorized profiles, anomalous background processes, and suspicious network flows.', 'Parses structured diagnostic archives with Mobile Verification Toolkit (MVT) indicators.', false],
        ['for-binary-diffing', 'Patch & Binary Diffing', 'malware-sandbox', 'Compares two versions of a binary to pinpoint exact security fixes or backdoor insertions.', 'Accelerates vulnerability research and supply-chain compromise verification.', 'Matches basic-block control-flow graphs across binaries highlighting changed instructions.', false],
        ['for-deobfuscation', 'Script Deobfuscation (JS / PS1)', 'malware-sandbox', 'Safely unpacks multi-layer Base64, char-code, and string-concatenated dropper scripts.', 'Reveals final download URLs and host commands without executing malicious code.', 'Uses AST parsers and instrumented sandboxes to unwrap obfuscation layers deterministically.', false],
        ['for-memory-strings', 'Memory String & IOC Extraction', 'forensics-station', 'Extracts UTF-8/UTF-16 URLs, IP addresses, and command lines from raw process dumps.', 'Surfaces decrypted configuration blocks that were encrypted on disk.', 'Scans process address spaces with YARA rules and regex IOC matchers.', false],
        ['for-hibernation-pagefile', 'Swap, Pagefile & Hiberfil Analysis', 'forensics-station', 'Recovers historical RAM fragments paged out to disk swap partitions or hibernation files.', 'Captures sensitive artifacts from processes that exited hours before acquisition.', 'Decompresses hibernation headers and parses raw pagefile blocks offline.', false],
        ['for-lnk-jumplists', 'LNK Shortcuts & Jump Lists', 'forensics-station', 'Records target file paths, volume serials, and MAC addresses for accessed files.', 'Proves access to network shares or removable drives even after target files are gone.', 'Parses binary Shell Link (.lnk) and OLE AutomaticDestinations structures.', false],
        ['for-dns-cache-triage', 'DNS Cache & Hosts File Inspection', 'forensics-station', 'Inspects local resolver caches and /etc/hosts tampering for recent C2 lookups or hijacks.', 'Captures domain resolution evidence even if external DNS logging was incomplete.', 'Extracts cached records from live RAM or system resolver dumps.', false],
        ['for-database-wal', 'Database WAL & Transaction Logs', 'forensics-station', 'Inspects PostgreSQL WAL and SQLite journal logs for deleted rows and unauthorized queries.', 'Reconstructs exact database tampering timelines during breach investigations.', 'Parses write-ahead log segments offline to audit committed and rolled-back mutations.', false],
        ['for-cron-at-forensics', 'Scheduled Task XML & Cron Audit', 'forensics-station', 'Inspects creation timestamps, authors, and action commands across OS task schedulers.', 'Identifies stealthy time-triggered persistence mechanisms across endpoints.', 'Parses /var/spool/cron, /etc/systemd/system, and Windows Task XML definitions.', false],
        ['for-e01-container', 'E01 / AFF4 Forensic Containers', 'forensics-station', 'Compressed forensic image formats storing embedded metadata, sector hashes, and notes.', 'Ensures self-verifying evidence storage across long-term archival and legal review.', 'Wraps chunked disk sectors with cryptographic integrity blocks and case headers.', false],
        ['for-ioc-extraction', 'Structured IOC & STIX Packaging', 'malware-sandbox', 'Normalizes discovered hashes, domains, and behavioral patterns into shareable threat intel.', 'Feeds defensive SIEM, EDR, and firewall blocklists immediately after triage.', 'Exports validated artifacts into STIX 2.1 JSON bundles and YARA/Sigma rules.', false],
        ['for-case-reporting', 'Forensic Findings & Executive Report', 'forensics-station', 'Translates technical evidence timelines into clear root-cause and remediation documentation.', 'Guides leadership, legal counsel, and engineering teams through verified incident facts.', 'Cross-links every factual claim to reproducible artifact hashes and UTC log citations.', false],
      ],
      'https://www.sleuthkit.org/autopsy/docs/',
      'Sleuth Kit / Autopsy Docs',
      [
        'Preserving bit-exact disk and volatile RAM evidence with cryptographic chain of custody',
        'Reconstructing breach timelines across NTFS/ext4, logs, and network PCAPs',
        'Safely analyzing suspicious binaries inside air-gapped sandboxes to author YARA rules',
      ],
    ),
  },

  // 6. DEFENSIVE SECURITY & SOC (57 objects)
  {
    regionId: 'cerebellum',
    categoryId: 'cyber-defence',
    categoryName: 'Defensive Security & SOC',
    accentHex: '#f97316',
    secondaryHex: '#22d3ee',
    deepType: 'soc-siem-matrix',
    kaliDomainCategory: 'defensive',
    level4Title: 'SIEM Correlation Bus, IDS Sensor & Containment Grid',
    level4Components: ['Log Normalization Pipeline', 'MITRE ATT&CK Rule Matrix', 'Real-Time IDS/IPS Engine', 'Automated Containment Shield'],
    level5Title: 'Alert Correlation Synapse & Telemetry Signal Mesh',
    level5MicroDetail: 'Inspecting individual telemetry triggers, Sigma rule nodes, and sub-millisecond containment impulses.',
    defaultDocUrl: 'https://attack.mitre.org/',
    defaultDocLabel: 'MITRE ATT&CK',
    seeds: buildCategorySeeds(
      [
        ['def-soc-operations', 'Security Operations Center (SOC)', 'soc-shield', '24/7 monitoring, triage, threat hunting, and incident escalation hub defending the organization.', 'Unifies endpoint, cloud, identity, and network telemetry to cut attacker dwell time.', 'Tiered analysts triage correlated alerts, enrich IOCs, and execute containment playbooks.', true],
        ['def-siem-correlation', 'SIEM Log Correlation Engine', 'ir-command-rack', 'Ingests, normalizes, and correlates security logs across servers, clouds, and firewalls.', 'Detects multi-stage attack chains invisible in isolated single-host logs.', 'Evaluates sliding-window detection rules and statistical baselines over indexed log streams.', true],
        ['def-ids-detection', 'Intrusion Detection System (IDS)', 'soc-shield', 'Passively inspects mirrored network traffic for exploit signatures and protocol anomalies.', 'Alerts defenders immediately on reconnaissance, C2 beacons, and lateral movement.', 'Matches reassembled flows against Suricata/Snort signatures and behavioral heuristics.', true],
        ['def-ips-prevention', 'Intrusion Prevention System (IPS)', 'firewall', 'Inline network defense actively dropping verified malicious packets before reaching targets.', 'Provides virtual patching against newly disclosed network CVEs while systems patch.', 'Sits inline at network boundaries dropping rule-matched flows in microseconds.', true],
        ['def-threat-intel', 'Threat Intelligence (CTI)', 'soc-shield', 'Actionable intelligence on adversary TTPs, active campaigns, and indicators of compromise.', 'Focuses defensive monitoring on real threats targeting the organization’s sector and stack.', 'Correlates STIX/TAXII feeds with internal telemetry mapped to MITRE ATT&CK.', true],
        ['def-incident-response', 'Incident Response Lifecycle', 'ir-command-rack', 'Structured Preparation, Detection, Containment, Eradication, Recovery, and Lessons Learned.', 'Minimizes breach impact through rehearsed containment playbooks and evidence preservation.', 'Coordinates technical isolation, credential rotation, clean backup recovery, and root-cause fixes.', true],
        ['def-vuln-management', 'Vulnerability Detection & Risk Triage', 'ir-command-rack', 'Continuous discovery and risk-based remediation of software and configuration CVEs.', 'Prioritizes actively exploited CVEs (CISA KEV) and internet-exposed assets first.', 'Combines authenticated scanners, SBOMs, and EPSS exploitability scores into patch SLAs.', true],
        ['def-edr-telemetry', 'EDR Endpoint Detection & Response', 'soc-shield', 'Deep endpoint sensor tracking process lineage, registry/file mutations, and memory injections.', 'Enables one-click network isolation of compromised laptops or servers.', 'Streams lightweight kernel telemetry to cloud analytics for behavioral threat scoring.', false],
        ['def-xdr-unified', 'XDR Cross-Layer Telemetry', 'soc-shield', 'Correlates endpoint, email, identity, and cloud alerts into single attack-story incidents.', 'Eliminates alert fatigue by stitching disparate warnings into coherent timelines.', 'Joins entity graphs across users, devices, IPs, and cloud tokens automatically.', false],
        ['def-soar-playbooks', 'SOAR Automated Playbooks', 'ir-command-rack', 'Automates repetitive triage steps like IOC enrichment, ticket creation, and token revocation.', 'Frees human analysts to focus on complex investigations and threat hunting.', 'Triggers audited workflow steps via API integrations upon high-confidence alerts.', false],
        ['def-mitre-attack', 'MITRE ATT&CK Coverage Mapping', 'soc-shield', 'Standardized knowledge base of real adversary tactics and techniques from Recon to Impact.', 'Lets blue teams measure detection coverage gaps objectively and prioritize new rules.', 'Maps SIEM/EDR rules to specific technique IDs (e.g., T1059, T1078) in a heatmap matrix.', false],
        ['def-sigma-rules', 'Sigma Vendor-Agnostic Detections', 'soc-shield', 'Open YAML standard for writing portable log detection rules across any SIEM backend.', 'Allows rapid sharing and version-controlled testing of community threat detections.', 'Compiles declarative YAML logsource/condition rules into native SIEM query languages.', false],
        ['def-threat-hunting', 'Proactive Hypothesis Threat Hunting', 'soc-shield', 'Human-led search for stealthy adversaries who bypassed automated signature alerts.', 'Uncovers novel living-off-the-land abuse and misconfigurations early.', 'Formulates ATT&CK-based hypotheses, queries historical telemetry, and codifies new alerts.', false],
        ['def-ueba-analytics', 'UEBA Behavioral Analytics', 'soc-shield', 'Detects impossible travel, abnormal data downloads, and off-hours privilege abuse.', 'Catches compromised legitimate credentials where no malware binary is ever dropped.', 'Models per-user and per-host rolling baselines scoring statistically anomalous deviations.', false],
        ['def-cisa-kev', 'CISA KEV Exploit Prioritization', 'ir-command-rack', 'Tracks vulnerabilities confirmed to be actively exploited in the wild.', 'Ensures patch teams fix genuinely weaponized CVEs ahead of theoretical low-risk flaws.', 'Cross-references asset vulnerability inventory daily against the CISA KEV feed.', false],
        ['def-patch-mgmt', 'Automated Patch Management', 'ir-command-rack', 'Staged canary testing and timely rollout of OS, kernel, and dependency security fixes.', 'Closes known exploitation windows systematically without causing production outages.', 'Deploys signed updates through dev → staging → production rings with rollback checks.', false],
        ['def-asm-surface', 'External Attack Surface Management', 'nmap-scanner', 'Continuously discovers public domains, cloud buckets, certificates, and exposed ports.', 'Eliminates shadow IT blind spots before external scanners discover them.', 'Maps public DNS, ASN, and cloud inventory continuously alerting on unexpected exposures.', false],
        ['def-asset-inventory', 'Authoritative Asset & CMDB Registry', 'ir-command-rack', 'Accurate inventory of every server, laptop, container, API, and owner across the fleet.', 'You cannot defend or patch systems you do not know exist.', 'Reconciles cloud APIs, MDM, EDR, and network discovery into a single source of truth.', false],
        ['def-cspm-cloud', 'CSPM Cloud Security Posture', 'soc-shield', 'Continuously audits AWS/GCP/Azure IAM, storage buckets, and firewall rules for drift.', 'Catches accidentally public storage buckets or overly permissive service accounts instantly.', 'Evaluates cloud resource configurations against CIS and custom policy-as-code benchmarks.', false],
        ['def-cwpp-workloads', 'Cloud Workload & Container Security', 'soc-shield', 'Protects running VMs, serverless functions, and Kubernetes pods with runtime policies.', 'Detects container escapes, crypto-miners, and unexpected outbound connections.', 'Enforces admission image-signing checks and runtime eBPF syscall rules.', false],
        ['def-honeypots', 'Deception & Honeypot Decoys', 'soc-shield', 'Low-interaction decoy services and credentials generating near-zero-false-positive alerts.', 'Immediately exposes internal reconnaissance since legitimate users never touch decoys.', 'Logs any connection attempt to decoy ports or honey-tokens directly as high-priority alerts.', false],
        ['def-canary-tokens', 'Canary Tokens & Honey Credentials', 'security-key', 'Tripwire files, DNS links, or fake API keys embedded in repositories and shares.', 'Alerts defenders the instant an intruder exfiltrates or tests stolen internal files.', 'Triggers silent callback telemetry when an unauthorized actor opens or queries the token.', false],
        ['def-dlp-protection', 'Data Loss Prevention (DLP)', 'firewall', 'Detects and blocks unauthorized exfiltration of PII, source code, and secrets.', 'Monitors egress channels, cloud drives, and clipboard/USB transfers against data policies.', 'Applies exact-data-match fingerprints and regex classifiers on inspected egress flows.', false],
        ['def-dns-sinkhole', 'Protective DNS & Sinkholing', 'firewall', 'Blocks recursive resolution of known phishing, ransomware, and C2 domains at the resolver.', 'Disrupts malware callbacks network-wide and identifies infected hosts immediately.', 'Redirects blocked domain queries to an internal sinkhole IP logging requesting client IPs.', false],
        ['def-cis-hardening', 'CIS Benchmark Hardening', 'linux-kernel-rack', 'Consensus configuration baselines locking down OS, database, Kubernetes, and browser settings.', 'Eliminates default passwords, unused services, and insecure legacy protocols systematically.', 'Applied via Infrastructure-as-Code (Ansible/Terraform) and verified continuously.', false],
        ['def-pam-vault', 'Privileged Access Management (PAM)', 'security-key', 'Vaults, rotates, and session-records administrative credentials with just-in-time approval.', 'Prevents standing domain-admin compromise and creates full video/command audit trails.', 'Brokers temporary elevated credentials without exposing underlying passwords to operators.', false],
        ['def-jit-access', 'Just-In-Time (JIT) Elevation', 'api-auth-vault', 'Replaces permanent admin roles with time-bound, peer-approved elevation windows.', 'Shrinks the window of exposure for high-privilege cloud and production database roles.', 'Grants scoped role bindings automatically expiring after 1–4 hours.', false],
        ['def-immutable-backups', 'Immutable 3-2-1-1 Backups', 'ir-command-rack', 'Air-gapped, write-once-read-many (WORM) backups immune to ransomware deletion.', 'Guarantees organizations can recover cleanly without ever paying extortion demands.', 'Enforces object-lock retention periods and regular automated restore verification drills.', false],
        ['def-ransomware-containment', 'Ransomware Rapid Containment', 'soc-shield', 'Automated isolation playbooks halting mass encryption, SMB spread, and shadow-copy deletion.', 'Limits impact to a single host rather than an entire enterprise network.', 'EDR detects rapid file-entropy spikes and severs host networking while preserving RAM.', false],
        ['def-purple-team', 'Purple Team Detection Validation', 'soc-shield', 'Collaborative exercises pairing offensive emulation with defensive rule tuning.', 'Verifies that security controls actually alert and block real techniques, not just on paper.', 'Executes atomic ATT&CK tests in staging and measures exact SIEM detection latency.', false],
        ['def-tabletop-drills', 'Incident Response Tabletop Drills', 'ir-command-rack', 'Simulated crisis exercises testing engineering, security, legal, and executive coordination.', 'Uncovers missing escalation contacts and runbook gaps before a real emergency occurs.', 'Walks teams through realistic evolving breach scenarios with timed decision checkpoints.', false],
        ['def-sbom-supply-chain', 'SBOM & Software Supply Chain', 'ir-command-rack', 'CycloneDX/SPDX Software Bill of Materials listing every direct and transitive library.', 'Enables instant impact assessment within minutes when a library CVE like Log4Shell drops.', 'Generated automatically during CI builds and ingested into dependency vulnerability trackers.', false],
        ['def-sast-ci', 'SAST Automated Code Security', 'web-gateway', 'Scans source code on every pull request for injection, crypto misuse, and auth flaws.', 'Shifts security left so bugs are fixed cheaply before ever reaching staging.', 'Analyzes abstract syntax trees and taint-tracking data flows directly in CI runners.', false],
        ['def-dast-ci', 'DAST Dynamic App Testing', 'burp-proxy', 'Tests running staging applications from the outside to uncover runtime config and auth flaws.', 'Complements SAST by verifying headers, cookies, TLS, and live routing behavior.', 'Executes authenticated automated probes against staging URLs after deployment.', false],
        ['def-ddos-mitigation', 'Volumetric & L7 DDoS Mitigation', 'firewall', 'Absorbs SYN/UDP floods and HTTP request storms at Anycast scrubbing centers.', 'Maintains platform availability during targeted denial-of-service campaigns.', 'Combines BGP scrubbing, SYN proxies, adaptive rate limiting, and challenge tokens.', false],
        ['def-rate-limiting', 'Adaptive Rate Limiting', 'firewall', 'Throttles abusive login, OTP, flag-submission, and scraping bursts per IP and account.', 'Prevents brute-force credential stuffing and resource exhaustion cleanly.', 'Enforces sliding-window or token-bucket counters inside reverse proxies and API middleware.', false],
        ['def-log-normalization', 'OCSF / ECS Log Normalization', 'ir-command-rack', 'Maps diverse vendor log formats into a unified schema for cross-tool SIEM rules.', 'Lets one detection rule work identically across AWS, GCP, Linux, and Windows events.', 'Ingest pipelines parse and enrich raw JSON/syslog records into canonical field names.', false],
        ['def-alert-triage', 'High-Fidelity Alert Engineering', 'soc-shield', 'Continuously tunes detection rules to eliminate noisy false positives and alert fatigue.', 'Tracks precision/recall metrics so every analyst page represents actionable risk.', 'Uses allowlists, contextual risk scoring, and automated unit tests for detection rules.', false],
        ['def-dwell-time', 'MTTD & MTTR Metrics', 'ir-command-rack', 'Measures Mean Time to Detect and Mean Time to Respond across simulated and real incidents.', 'Drives continuous operational improvement in SOC tooling and playbook automation.', 'Tracks timestamps from initial event ingestion through alert triage to verified containment.', false],
        ['def-stix-taxii', 'STIX / TAXII Threat Sharing', 'soc-shield', 'Standardized format and transport for exchanging machine-readable threat intelligence.', 'Accelerates sector-wide defense against shared adversaries via ISAC communities.', 'Polls authenticated TAXII collections ingesting STIX 2.1 indicator objects into SIEMs.', false],
        ['def-email-gateway', 'Secure Email Gateway & Sandboxing', 'firewall', 'Inspects inbound mail links, attachments, and sender authentication before inbox delivery.', 'Closes the number-one initial access vector (spear-phishing and malicious attachments).', 'Detonates unknown attachments in cloud sandboxes and rewrites suspicious URLs.', false],
        ['def-browser-isolation', 'Browser Hardening & Extension Control', 'web-gateway', 'Restricts untrusted browser extensions, enforces auto-updates, and isolates risky sites.', 'Stops malicious extensions from stealing session cookies and clipboard credentials.', 'Enterprise policies allowlist verified extensions and enforce Safe Browsing protections.', false],
        ['def-mdm-posture', 'Device Posture & MDM Compliance', 'soc-shield', 'Verifies disk encryption, OS patch level, screen lock, and EDR health before granting access.', 'Blocks unmanaged or unpatched laptops from authenticating to corporate apps.', 'MDM reports signed compliance attestations consumed by Identity Provider conditional access.', false],
        ['def-secrets-vault', 'Centralized Secrets Management', 'security-key', 'Replaces .env plaintext files with dynamic, audited, short-lived secrets from a Vault.', 'Eliminates leaked static database passwords and enables instant emergency revocation.', 'Workloads authenticate via OIDC/IAM to lease scoped credentials directly into memory.', false],
        ['def-least-privilege-iam', 'IAM Least-Privilege Reviews', 'api-auth-vault', 'Audits cloud and app roles regularly to prune unused wildcard permissions.', 'Shrinks blast radius if a service account or developer session is compromised.', 'Compares granted IAM policies against 90-day observed access logs generating scoped replacements.', false],
        ['def-egress-monitoring', 'Outbound Anomaly & Exfil Monitoring', 'wireshark-analyzer', 'Flags unusual large outbound transfers, newly registered domains, and raw IP connections.', 'Catches data theft even if attackers use legitimate cloud storage or encrypted channels.', 'Tracks per-host egress volume ratios and domain age reputation in real time.', false],
        ['def-waf-virtual-patch', 'WAF Managed Rules & Virtual Patching', 'firewall', 'Inspects HTTP payloads at the edge to block SQLi, XSS, and zero-day exploit patterns.', 'Buys critical response time while engineering builds and deploys permanent code fixes.', 'Evaluates normalized HTTP headers, paths, and bodies against scored anomaly rule sets.', false],
        ['def-canary-deployments', 'Security Gateways in CI/CD', 'ir-command-rack', 'Enforces signed commits, SAST/SCA checks, and branch protection before production deploy.', 'Prevents malicious or vulnerable code from shipping silently into production.', 'CI verifies dependency locks, container digests, and policy-as-code checks automatically.', false],
        ['def-insider-controls', 'Separation of Duties & Dual Control', 'api-auth-vault', 'Requires peer review for production code, schema changes, and privileged role grants.', 'Prevents single-actor errors and insider abuse across critical security infrastructure.', 'Enforces mandatory pull-request approvals and multi-party approval workflows.', false],
        ['def-dr-recovery', 'Disaster Recovery & Clean Rebuild', 'ir-command-rack', 'Rebuilds compromised infrastructure from immutable Infrastructure-as-Code templates.', 'Faster and far safer than attempting to manually clean a deeply compromised host.', 'Provisions fresh hardened images via Terraform and restores verified clean data snapshots.', false],
        ['def-post-incident', 'Blameless Post-Incident Reviews', 'ir-command-rack', 'Turns every incident or near-miss into durable engineering controls and new detections.', 'Builds resilient security culture focused on systemic fixes rather than blame.', 'Documents timeline, root cause, detection gaps, and tracked remediation owners.', false],
        ['def-zero-trust-pillars', 'CISA Zero Trust Maturity Model', 'soc-shield', 'Aligns identity, devices, networks, applications, and data under continuous verification.', 'Provides a practical multi-year roadmap modernizing legacy perimeter security.', 'Tracks measurable maturity stages across automation, visibility, and governance.', false],
        ['def-awareness-phish', 'Security Engineering Culture', 'soc-shield', 'Empowers developers and staff to spot social engineering and report anomalies quickly.', 'Turns every employee into a fast early-warning sensor supporting the SOC.', 'Combines concise practical labs, one-click phishing reporting, and secure coding workshops.', false],
        ['def-compliance-audit', 'Continuous Control Monitoring', 'ir-command-rack', 'Automates evidence collection for SOC 2, ISO 27001, and NIST CSF security controls.', 'Replaces annual point-in-time spreadsheets with real-time assurance that controls work.', 'Queries cloud, Git, MDM, and SIEM APIs daily verifying policy adherence.', false],
        ['def-red-blue-telemetry', 'Attack Telemetry Baselines', 'soc-shield', 'Maintains known-good process, cron, and network baselines across critical production tiers.', 'Makes unexpected binary executions or outbound ports stand out sharply.', 'Diffs live fleet osquery snapshots against signed golden-image baselines.', false],
        ['def-threat-modeling', 'STRIDE Threat Modeling', 'ir-command-rack', 'Systematic design-phase analysis of Spoofing, Tampering, Repudiation, Disclosure, DoS, Elevation.', 'Eliminates architectural security flaws before a single line of code is written.', 'Maps trust boundaries and data-flow diagrams to explicit verifiable mitigations.', false],
        ['def-resilience-chaos', 'Security Chaos Engineering', 'soc-shield', 'Safely injects controlled failure tests (e.g., revoked certs, blocked ports) to verify alerts.', 'Proves failover and security monitoring behave reliably under real stress.', 'Runs scoped fault-injection experiments measuring detection and recovery automatically.', false],
      ],
      'https://attack.mitre.org/',
      'MITRE ATT&CK',
      [
        'Operating 24/7 SIEM correlation, IDS/IPS sensors, and ATT&CK-mapped threat hunting',
        'Prioritizing actively exploited CVEs and rehearsing rapid incident containment',
        'Validating real alert fidelity through purple-team exercises and immutable backups',
      ],
    ),
  },

  // 7. WEB SECURITY (56 objects — Total: 58+58+57+57+57+57+56 = EXACTLY 400!)
  {
    regionId: 'brainstem-limbic',
    categoryId: 'web-security',
    categoryName: 'Web & API Security',
    accentHex: '#06b6d4',
    secondaryHex: '#10b981',
    deepType: 'firewall-gate',
    kaliDomainCategory: 'web',
    level4Title: 'HTTP Request Parser, Auth Verifier & Query Gate',
    level4Components: ['Parameterized SQL Binder', 'CSP & DOM Output Encoder', 'Server-Side Token Verifier', 'BOLA Ownership Predicate'],
    level5Title: 'Token Validation Gate & Sanitized Input Pipeline',
    level5MicroDetail: 'Inspecting authorized request packets flowing through policy filters while SQLi/XSS payloads deflect.',
    defaultDocUrl: 'https://owasp.org/www-project-top-ten/',
    defaultDocLabel: 'OWASP Top 10',
    seeds: buildCategorySeeds(
      [
        ['web-sqli', 'SQL Injection (SQLi) Defense', 'web-gateway', 'Prevents untrusted input from altering backend SQL query structure or exfiltrating tables.', 'Closed permanently by using parameterized queries / prepared statements for every DB call.', 'Database driver transmits static SQL template separately from bound parameter values.', true],
        ['web-xss', 'Cross-Site Scripting (XSS) Defense', 'web-gateway', 'Stops attackers from injecting executable JavaScript into user browser sessions.', 'Neutralized via framework contextual auto-escaping, DOMPurify sanitization, and strict CSP.', 'Encodes HTML/attribute/JS contexts so browser parsers render untrusted strings strictly as text.', true],
        ['web-authentication', 'Authentication Security', 'api-auth-vault', 'Cryptographically verifies user identity via server-side token checks, MFA, and Argon2id.', 'Protects accounts against credential stuffing, session hijack, and phishing.', 'Validates signed ID tokens or WebAuthn assertions on the backend before issuing sessions.', true],
        ['web-api-security', 'API Security (OWASP API Top 10)', 'api-auth-vault', 'Hardens REST and GraphQL endpoints against BOLA, mass assignment, and unbounded queries.', 'Enforces strict JSON schema validation, object-level authz, and per-route rate limits.', 'Middleware authenticates caller, validates payload schema, and enforces per-record ownership.', true],
        ['web-session-security', 'Session & Cookie Security', 'api-auth-vault', 'Secures browser sessions with HttpOnly, Secure, SameSite cookies and rotation on login.', 'Prevents JavaScript cookie theft, MITM interception, and session fixation attacks.', 'Generates 128-bit+ CSPRNG session IDs stored server-side with idle and absolute expiry.', true],
        ['web-access-control', 'Authorization & Access Control', 'api-auth-vault', 'Enforces server-side RBAC/ABAC and object ownership checks on every protected endpoint.', 'Never trusts client-supplied role flags, hidden fields, or UI visibility toggles.', 'Backend resolves canonical user roles from DB/verified claims and checks resource predicates.', true],
        ['web-app-testing', 'Web Application Security Testing', 'burp-proxy', 'Systematic verification of input handling, auth flows, business logic, and headers.', 'Follows OWASP ASVS checklists combining automated CI checks with manual proxy testing.', 'Inspects live HTTP requests/responses verifying server-side enforcement of every rule.', true],
        ['web-csp-headers', 'Content-Security-Policy (CSP)', 'web-gateway', 'Browser defense-in-depth header restricting approved script, frame, and fetch origins.', 'Blocks inline injected scripts and unauthorized data exfiltration even if an XSS bug slips in.', 'Browser enforces nonce/hash allowlists declared in the HTTP Content-Security-Policy header.', false],
        ['web-csrf-defense', 'CSRF Protection', 'web-gateway', 'Stops malicious third-party sites from triggering state-changing requests using victim cookies.', 'Combines SameSite=Lax/Strict cookies, Fetch Metadata checks, and unpredictable CSRF tokens.', 'Server rejects state-changing requests lacking a matching cryptographically bound token.', false],
        ['web-cors-hardening', 'CORS Origin Hardening', 'web-gateway', 'Restricts which cross-origin web apps may read authenticated API responses.', 'Never reflects arbitrary Origin headers alongside Access-Control-Allow-Credentials: true.', 'Matches incoming Origin strictly against an exact static allowlist of trusted origins.', false],
        ['web-bola-idor', 'BOLA / IDOR Prevention', 'api-auth-vault', 'Stops authenticated user A from reading or modifying user B’s records by changing an ID.', 'Number-one risk in OWASP API Top 10; requires explicit ownership check in every query.', 'Appends WHERE id = $1 AND owner_id = $2 using the verified server-side caller UID.', false],
        ['web-bfla', 'Broken Function Level Auth Defense', 'api-auth-vault', 'Prevents standard users from calling admin or moderator API routes directly.', 'Requires explicit centralized role middleware on every administrative endpoint.', 'Rejects requests with HTTP 403 unless authoritative DB/token role satisfies route policy.', false],
        ['web-mass-assignment', 'Mass Assignment Prevention', 'web-gateway', 'Stops attackers from injecting extra JSON fields like role:"admin" or xp:99999 into updates.', 'Explicitly allowlists permitted input properties via Zod/Joi schemas before DB writes.', 'Strips unknown request properties and constructs typed update payloads manually.', false],
        ['web-ssrf', 'Server-Side Request Forgery (SSRF)', 'firewall', 'Blocks user-supplied URLs from forcing servers to fetch internal metadata (169.254.169.254).', 'Protects cloud IAM credentials and internal microservice endpoints from pivot attacks.', 'Resolves DNS and strictly blocks loopback, link-local, and RFC1918 IP ranges before fetching.', false],
        ['web-xxe', 'XXE XML External Entity Defense', 'web-gateway', 'Prevents malicious XML documents from reading server files or triggering SSRF.', 'Disables DTDs and external entity resolution in every XML/SVG parser (or prefers JSON).', 'Configures parser flags (disallow-doctype-decl) before ingesting untrusted XML streams.', false],
        ['web-deserialization', 'Safe Deserialization', 'web-gateway', 'Avoids executing arbitrary object gadgets when parsing untrusted client payloads.', 'Uses pure data formats (JSON/Protobuf) with strict schema validation instead of native pickle/Java serialize.', 'Validates structure and primitive types without instantiating untrusted polymorphic classes.', false],
        ['web-path-traversal', 'Path Traversal Prevention', 'web-gateway', 'Stops ../ sequences from escaping upload or static directories to read /etc/passwd.', 'Canonicalizes paths with path.resolve() and verifies prefix containment inside base root.', 'Rejects null bytes, symlinks, and resolved paths outside the approved storage directory.', false],
        ['web-cmd-injection', 'OS Command Injection Prevention', 'kali-terminal', 'Eliminates shell metacharacter injection by never passing user input to sh -c or exec().', 'Uses native language APIs or parameterized execFile() argument arrays without a shell.', 'Passes validated arguments directly to kernel execve() avoiding shell command parsing.', false],
        ['web-ssti', 'Server-Side Template Injection', 'web-gateway', 'Prevents user text from being evaluated as executable template expressions.', 'Never concatenates user input directly into template source strings; pass strictly as data context.', 'Renders static audited templates with sandboxed context-only variable bindings.', false],
        ['web-graphql-sec', 'GraphQL Depth & Complexity Limits', 'api-auth-vault', 'Protects GraphQL APIs from nested query DoS, batching abuse, and introspection leaks.', 'Enforces max query depth, field cost budgets, persisted queries, and per-field authz.', 'AST validator rejects overly deep or expensive GraphQL documents before resolver execution.', false],
        ['web-oauth-pkce', 'OAuth 2.1 & PKCE', 'api-auth-vault', 'Secures delegated authorization flows for SPAs and mobile apps without client secrets.', 'Prevents authorization code interception using cryptographic code_verifier/code_challenge.', 'Token endpoint verifies SHA-256(code_verifier) matches original code_challenge before issuing tokens.', false],
        ['web-oidc-identity', 'OpenID Connect (OIDC) Verification', 'api-auth-vault', 'Standardized identity layer over OAuth providing signed ID tokens and JWKS discovery.', 'Backend must verify signature, iss, aud, exp, and nonce claims on every login.', 'Fetches issuer JWKS keys and validates cryptographic RS256/ES256 token signatures server-side.', false],
        ['web-jwt-validation', 'Strict JWT Signature Verification', 'api-auth-vault', 'Prevents forged bearer tokens by verifying asymmetric signatures and explicit algorithms.', 'Rejects unsigned tokens, expired timestamps, and wrong-audience tokens immediately.', 'Verifies signature via trusted public key/JWKS with pinned algorithms and clock-skew bounds.', false],
        ['web-refresh-rotation', 'Refresh Token Rotation & Reuse Detection', 'api-auth-vault', 'Issues a brand-new refresh token on each use and revokes the entire family if replay occurs.', 'Detects silent token theft immediately and limits stolen access token lifetimes to minutes.', 'Tracks token family IDs server-side invalidating all descendants on duplicate redemption.', false],
        ['web-clickjacking', 'Clickjacking Defense (frame-ancestors)', 'web-gateway', 'Prevents malicious sites from overlaying invisible iframes over sensitive account buttons.', 'Configured via CSP frame-ancestors none/self alongside X-Frame-Options.', 'Browser blocks unauthorized cross-origin framing before rendering the target page.', false],
        ['web-hsts-preload', 'HSTS Strict Transport Security', 'crypto-lock', 'Forces browsers to connect exclusively over HTTPS defeating SSL-stripping attacks.', 'includeSubDomains and preload protect even the very first request to a domain.', 'Browser caches Strict-Transport-Security max-age policy upgrading HTTP links locally.', false],
        ['web-sri-integrity', 'Subresource Integrity (SRI)', 'crypto-lock', 'Verifies cryptographic hashes of third-party CDN scripts and stylesheets before execution.', 'Protects users if an external CDN asset is compromised or tampered with.', 'Browser hashes downloaded bytes and refuses execution if digest mismatches integrity attribute.', false],
        ['web-open-redirect', 'Open Redirect Prevention', 'web-gateway', 'Stops attackers from abusing trusted domain login redirects to send users to phishing sites.', 'Allows relative internal paths only or validates destination URLs against an exact allowlist.', 'Parses URL origin strictly rejecting protocol-relative //evil.com tricks.', false],
        ['web-request-smuggling', 'HTTP Request Smuggling Defense', 'firewall', 'Prevents front-end proxy and backend server disagreement over Content-Length/Transfer-Encoding.', 'Neutralized by using HTTP/2 end-to-end and rejecting ambiguous dual-header requests.', 'Reverse proxies normalize framing strictly before forwarding to upstream pools.', false],
        ['web-race-conditions', 'Race Condition & TOCTOU Defense', 'api-auth-vault', 'Prevents double-spend, duplicate XP farming, or coupon abuse via parallel concurrent requests.', 'Enforced with PostgreSQL UNIQUE constraints, SELECT FOR UPDATE, and serializable transactions.', 'Database atomic constraints guarantee single execution regardless of simultaneous HTTP threads.', false],
        ['web-file-upload', 'Secure File Upload Pipeline', 'web-gateway', 'Validates magic bytes, size caps, randomized filenames, and serves uploads from isolated origins.', 'Prevents stored XSS via uploaded SVG/HTML and blocks path traversal or zip bombs.', 'Re-encodes images, stores outside webroot, and serves with Content-Disposition: attachment.', false],
        ['web-account-enum', 'Account Enumeration & Timing Defense', 'api-auth-vault', 'Returns generic login/reset messages and uniform response timing for valid vs invalid emails.', 'Prevents attackers from harvesting registered user lists for targeted phishing.', 'Performs dummy constant-time hash work when username does not exist.', false],
        ['web-webhook-hmac', 'Webhook HMAC & Replay Protection', 'crypto-lock', 'Verifies signed inbound webhooks from payment or CI providers with timestamp tolerance.', 'Blocks forged payment confirmation callbacks and replay attacks cleanly.', 'Computes HMAC-SHA256 over timestamp.rawBody and verifies via constant-time comparison.', false],
        ['web-error-hygiene', 'Safe Error Handling (Zero Stack Leaks)', 'web-gateway', 'Returns generic sanitized client error messages while logging full diagnostics server-side.', 'Prevents attackers from mapping internal database tables, file paths, and framework versions.', 'Central Express error middleware strips stack traces and SQL errors in production responses.', false],
        ['web-schema-validation', 'Strict Input Schema Validation', 'web-gateway', 'Enforces explicit types, lengths, ranges, and formats at every API ingress boundary.', 'Catches malformed JSON, type confusion, and oversized payloads before business logic runs.', 'Parses req.body, req.params, and req.query through strict Zod/TypeScript schemas.', false],
        ['web-ws-auth', 'WebSocket Authentication & Origin Check', 'api-auth-vault', 'Verifies cryptographic auth tokens and Origin headers during WebSocket upgrade handshakes.', 'Stops Cross-Site WebSocket Hijacking (CSWSH) and unauthorized room subscriptions.', 'Rejects HTTP 101 upgrades lacking valid verified bearer/session credentials and trusted Origin.', false],
        ['web-dom-xss', 'DOM-Based XSS Sink Auditing', 'web-gateway', 'Eliminates unsafe client sinks like innerHTML, document.write, eval, and javascript: URLs.', 'Uses safe React text bindings, Trusted Types, and strict URL protocol validation (https:).', 'Ensures untrusted URL hash/query values never reach HTML or script execution sinks.', false],
        ['web-trusted-types', 'Browser Trusted Types API', 'web-gateway', 'Locks down dangerous browser DOM injection sinks so only policy-sanitized objects are accepted.', 'Structurally eliminates entire classes of client-side DOM XSS across large SPAs.', 'CSP require-trusted-types-for script blocks raw strings passed to innerHTML at browser engine level.', false],
        ['web-cookie-prefixes', 'Secure Cookie Prefixes (__Host-)', 'api-auth-vault', 'Guarantees cookies were set over HTTPS, locked to exact host, and scoped to path /.', 'Prevents subdomain cookie-tossing attacks from overwriting parent-domain session tokens.', 'Browser enforces __Host- naming invariants rejecting non-compliant Set-Cookie headers.', false],
        ['web-cache-poisoning', 'Web Cache Poisoning Defense', 'firewall', 'Prevents unkeyed headers (X-Forwarded-Host) from injecting malicious links into shared CDN caches.', 'Includes security-relevant headers in cache keys or ignores untrusted forwarding headers.', 'Reverse proxies strip untrusted X-Forwarded-* headers from external clients at the edge.', false],
        ['web-host-header', 'Host Header Validation', 'firewall', 'Stops password-reset poisoning where forged Host headers inject attacker links into emails.', 'Generates absolute reset/callback URLs strictly from server-configured canonical APP_URL.', 'Rejects requests whose Host header does not match configured production hostnames.', false],
        ['web-ratelimit-login', 'Auth & Flag Brute-Force Throttling', 'firewall', 'Enforces per-IP and per-account sliding-window rate limits on sensitive endpoints.', 'Protects login, password reset, MFA, and CTF flag verification endpoints from automated guessing.', 'Tracks request counters in memory/Redis returning HTTP 429 with Retry-After headers.', false],
        ['web-asvs-standard', 'OWASP ASVS Verification Standard', 'burp-proxy', 'Comprehensive 3-level engineering checklist covering architecture, auth, crypto, and APIs.', 'Provides concrete testable acceptance criteria for application security audits.', 'Maps every security requirement to verifiable unit, integration, and manual checks.', false],
        ['web-proto-pollution', 'JavaScript Prototype Pollution Defense', 'web-gateway', 'Blocks __proto__, constructor, and prototype keys during recursive object merges.', 'Prevents attackers from injecting global properties into Node.js or browser object prototypes.', 'Uses Object.create(null) maps and rejects reserved prototype property names in parsers.', false],
        ['web-redos-defense', 'ReDoS Regular Expression Safety', 'web-gateway', 'Prevents catastrophic backtracking regexes from freezing single-threaded Node.js event loops.', 'Audits validation patterns for nested quantifiers and enforces strict input length caps.', 'Uses linear-time patterns (RE2) and bounded character classes on all user-facing inputs.', false],
        ['web-npm-supply-chain', 'Dependency & Lockfile Integrity', 'ir-command-rack', 'Pins exact SHA-512 package checksums via lockfiles and audits transitive CVEs in CI.', 'Stops typosquatted packages and compromised transitive libraries from executing in builds.', 'Uses npm ci with verified package-lock.json and automated Dependabot/SCA alerts.', false],
        ['web-security-headers', 'HTTP Security Headers Suite', 'web-gateway', 'Deploys HSTS, CSP, X-Content-Type-Options: nosniff, Referrer-Policy, and Permissions-Policy.', 'Hardens browser behavior with zero user friction across every HTML and API response.', 'Central middleware attaches immutable security response headers to all routes.', false],
        ['web-nosniff-mime', 'MIME Sniffing Protection (nosniff)', 'web-gateway', 'Prevents browsers from executing uploaded text/image files as JavaScript or HTML.', 'Eliminates polyglot file execution vulnerabilities on user-content endpoints.', 'Sends X-Content-Type-Options: nosniff alongside explicit validated Content-Type headers.', false],
        ['web-permissions-policy', 'Browser Permissions-Policy', 'web-gateway', 'Disables unneeded sensitive browser APIs (camera, microphone, geolocation, payment).', 'Limits impact if a third-party widget or script is ever compromised.', 'Browser restricts feature access inside main document and nested iframes per header policy.', false],
        ['web-mfa-recovery', 'MFA & Recovery Flow Hardening', 'api-auth-vault', 'Protects backup codes, email changes, and password resets with step-up re-authentication.', 'Prevents account takeover via weaker secondary recovery paths bypassing primary MFA.', 'Requires fresh cryptographic authentication before modifying MFA devices or email addresses.', false],
        ['web-api-gateway', 'API Gateway Governance', 'firewall', 'Centralizes authentication, schema enforcement, throttling, and structured request logging.', 'Ensures consistent baseline security across every backend microservice endpoint.', 'Evaluates policies at the edge before proxying verified traffic to internal handlers.', false],
        ['web-idempotency', 'Idempotency Keys & Replay Safety', 'api-auth-vault', 'Prevents duplicate mutations when flaky mobile networks or malicious clients replay requests.', 'Protects payments, awards, and stateful transactions from double execution.', 'Stores unique Idempotency-Key hashes with database unique constraints returning cached outcomes.', false],
        ['web-csp-reporting', 'CSP Violation Telemetry', 'soc-shield', 'Collects browser reports whenever blocked inline scripts or unauthorized hosts trigger CSP.', 'Gives AppSec teams real-time early warning of XSS attempts or broken third-party scripts.', 'Browser asynchronously POSTs sanitized violation JSON to configured report-to endpoints.', false],
        ['web-subpath-isolation', 'Origin Isolation for Untrusted Content', 'web-gateway', 'Hosts user-uploaded previews on a separate sandboxed domain with zero shared session cookies.', 'Ensures even worst-case user-file rendering can never access primary application cookies.', 'Separates primary app origin from dedicated static user-content origin completely.', false],
        ['web-jwt-revocation', 'Token Revocation & Logout Hygiene', 'api-auth-vault', 'Ensures logout immediately invalidates server-side sessions and revokes refresh tokens.', 'Closes the gap where stolen stateless tokens stay valid after a user clicks Sign Out.', 'Checks short token TTLs alongside server-side revocation lists or session epoch counters.', false],
        ['web-secure-coding', 'Secure-by-Default Architecture', 'web-gateway', 'Embeds safe abstractions (parameterized ORMs, auto-escaping UI, centralized auth middleware).', 'Makes the secure path the easiest default path for every engineer on the team.', 'Enforces invariants via TypeScript types, ESLint security rules, and automated tests.', false],
      ],
      'https://owasp.org/www-project-top-ten/',
      'OWASP Top 10',
      [
        'Eliminating SQL injection, XSS, CSRF, SSRF, and broken object-level authorization',
        'Enforcing server-side token verification, WebAuthn/OAuth 2.1, and secure cookie policies',
        'Hardening REST/GraphQL APIs with strict schema validation and rate limiting',
      ],
    ),
  },
];

/**
 * Deterministic placement of all 400 discoveries onto their exact anatomical brain region surfaces
 * (left/right hemispheres via sampleHemisphereSurface, cerebellum folia surface, or brainstem surface).
 */
function placeDiscoveryOnRegion(
  regionId: BrainRegionId,
  indexInRegion: number,
  totalInRegion: number,
): { anchor: Vec3Tuple; normal: Vec3Tuple } {
  // Golden-angle Fibonacci distribution inside each anatomical lobe's angular window
  const t = (indexInRegion + 0.5) / totalInRegion;
  const golden = (indexInRegion * 2.399963229728653) % (Math.PI * 2);
  const sideSign: -1 | 1 = indexInRegion % 2 === 0 ? -1 : 1;

  if (regionId === 'cerebellum') {
    // Bi-lobed cerebellum centered at (0, -0.46, -0.60)
    const theta = (t - 0.5) * Math.PI * 0.78; // elevation
    const phi = Math.PI + Math.cos(golden) * 1.15; // posterior sweep
    const ux = Math.sin(phi) * Math.cos(theta);
    const uy = Math.sin(theta);
    const uz = Math.cos(phi) * Math.cos(theta);
    const x = ux * 0.68;
    const y = -0.46 + uy * 0.37;
    const z = -0.60 + uz * 0.43;
    const nLen = Math.hypot(ux, uy, uz) || 1;
    return {
      anchor: { x, y, z },
      normal: { x: ux / nLen, y: uy / nLen, z: uz / nLen },
    };
  }

  if (regionId === 'brainstem-limbic') {
    // Brainstem column centered at (0, -0.66, -0.10) + ventral anterior limbic gateway
    const yLocal = -0.30 + t * 0.62;
    const angle = golden;
    const radius = 0.19 + Math.exp(-Math.pow((t - 0.62) / 0.2, 2)) * 0.08;
    const x = Math.sin(angle) * radius;
    const z = -0.10 + Math.cos(angle) * radius + (t - 0.5) * 0.14;
    const y = -0.66 + yLocal;
    const nLen = Math.hypot(Math.sin(angle), -0.18, Math.cos(angle)) || 1;
    return {
      anchor: { x, y, z },
      normal: { x: Math.sin(angle) / nLen, y: -0.18 / nLen, z: Math.cos(angle) / nLen },
    };
  }

  // Cerebral cortex lobes mapped cleanly onto unit-sphere angular patches
  let uz = 0;
  let uy = 0;
  let uxMag = 0.5;
  const r = Math.sqrt(t);
  const ca = Math.cos(golden);
  const sa = Math.sin(golden);

  if (regionId === 'prefrontal-cortex') {
    // Anterior frontal lobe (+Z)
    uz = 0.56 + (1 - r * 0.45) * 0.42;
    uy = 0.12 + sa * r * 0.58;
    uxMag = 0.16 + Math.abs(ca) * r * 0.62;
  } else if (regionId === 'motor-cortex') {
    // Superior frontal / central strip (+Y, mid +Z)
    uz = 0.16 + ca * r * 0.34;
    uy = 0.54 + (1 - r * 0.35) * 0.42;
    uxMag = 0.22 + Math.abs(sa) * r * 0.66;
  } else if (regionId === 'parietal-cortex') {
    // Superior-posterior crown (+Y, -Z)
    uz = -0.44 + ca * r * 0.36;
    uy = 0.46 + (1 - r * 0.4) * 0.48;
    uxMag = 0.20 + Math.abs(sa) * r * 0.68;
  } else if (regionId === 'temporal-cortex') {
    // Lateral inferior temporal lobes (high |X|, low Y, mid Z)
    uz = 0.02 + ca * r * 0.52;
    uy = -0.26 + sa * r * 0.34;
    uxMag = 0.68 + (1 - r * 0.3) * 0.30;
  } else {
    // Occipital cortex (posterior pole -Z)
    uz = -0.62 - (1 - r * 0.45) * 0.36;
    uy = 0.14 + sa * r * 0.44;
    uxMag = 0.16 + Math.abs(ca) * r * 0.58;
  }

  const sample = sampleHemisphereSurface(sideSign * uxMag, uy, uz, sideSign, true, 0.025);
  return {
    anchor: { x: sample.x, y: sample.y, z: sample.z },
    normal: { x: sample.nx, y: sample.ny, z: sample.nz },
  };
}

function buildAll400Discoveries(): BrainDiscoveryObject[] {
  const list: BrainDiscoveryObject[] = [];
  let globalIdx = 0;

  for (const bp of REGION_BLUEPRINTS) {
    const count = bp.seeds.length;
    for (let i = 0; i < count; i++) {
      const seed = bp.seeds[i];
      const placement = placeDiscoveryOnRegion(bp.regionId, i, count);
      list.push({
        id: seed.slug,
        index: globalIdx,
        name: seed.name,
        shortLabel:
          seed.shortLabel ??
          (seed.name.length > 22 ? `${seed.name.slice(0, 20).trim()}…` : seed.name),
        regionId: bp.regionId,
        categoryId: bp.categoryId,
        categoryName: bp.categoryName,
        accentHex: bp.accentHex,
        secondaryHex: bp.secondaryHex,
        modelType: seed.modelType,
        deepType: bp.deepType,
        featured: Boolean(seed.featured),
        anchor: placement.anchor,
        normal: placement.normal,
        focusDistance: 2.38,
        purpose: seed.purpose,
        technicalExplanation: seed.technical,
        howItWorks: seed.how,
        realWorldApplications: seed.apps,
        officialDocUrl: seed.docUrl || bp.defaultDocUrl,
        officialDocLabel: seed.docLabel || bp.defaultDocLabel,
        learningResources: [
          {
            title: `${seed.docLabel || bp.defaultDocLabel} — Reference`,
            url: seed.docUrl || bp.defaultDocUrl,
            source: bp.categoryName,
          },
          {
            title: 'OWASP Cheat Sheet Series',
            url: 'https://cheatsheetseries.owasp.org/',
            source: 'OWASP',
          },
        ],
        relatedIds: [], // populated cleanly below across same-region + cross-region peers
        kaliDomainCategory: bp.kaliDomainCategory,
        terminalExample: seed.terminal,
        level4Title: bp.level4Title,
        level4Components: bp.level4Components,
        level5Title: bp.level5Title,
        level5MicroDetail: bp.level5MicroDetail,
      });
      globalIdx++;
    }
  }

  // Link every discovery cleanly to 3 meaningful related concepts (2 regional peers + 1 cross-region peer)
  const byRegion = new Map<BrainRegionId, BrainDiscoveryObject[]>();
  for (const item of list) {
    const arr = byRegion.get(item.regionId) ?? [];
    arr.push(item);
    byRegion.set(item.regionId, arr);
  }
  const regionOrder = BRAIN_REGIONS.map((r) => r.id);

  for (const item of list) {
    const peers = byRegion.get(item.regionId) ?? [];
    const localIdx = peers.findIndex((p) => p.id === item.id);
    const nextPeer = peers[(localIdx + 1) % peers.length];
    const prevPeer = peers[(localIdx + peers.length - 1) % peers.length];

    const rIdx = regionOrder.indexOf(item.regionId);
    const crossRegionId = regionOrder[(rIdx + 1) % regionOrder.length];
    const crossPeers = byRegion.get(crossRegionId) ?? [];
    const crossPeer = crossPeers[localIdx % crossPeers.length];

    const rel = new Set<string>();
    if (nextPeer && nextPeer.id !== item.id) rel.add(nextPeer.id);
    if (prevPeer && prevPeer.id !== item.id) rel.add(prevPeer.id);
    if (crossPeer && crossPeer.id !== item.id) rel.add(crossPeer.id);
    item.relatedIds = Array.from(rel);
  }

  return list;
}

export const BRAIN_DISCOVERIES_400: readonly BrainDiscoveryObject[] = buildAll400Discoveries();

const regionMap = new Map<BrainRegionId, BrainRegionDefinition>(
  BRAIN_REGIONS.map((r) => [r.id, r]),
);
const discoveryMap = new Map<string, BrainDiscoveryObject>(
  BRAIN_DISCOVERIES_400.map((d) => [d.id, d]),
);
const discoveriesByRegionMap = new Map<BrainRegionId, BrainDiscoveryObject[]>();
for (const d of BRAIN_DISCOVERIES_400) {
  const arr = discoveriesByRegionMap.get(d.regionId) ?? [];
  arr.push(d);
  discoveriesByRegionMap.set(d.regionId, arr);
}

export function getRegionById(id: BrainRegionId | null | undefined): BrainRegionDefinition | null {
  if (!id) return null;
  return regionMap.get(id) ?? null;
}

export function getDiscoveryById(id: string | null | undefined): BrainDiscoveryObject | null {
  if (!id) return null;
  return discoveryMap.get(id) ?? null;
}

export function getDiscoveriesForRegion(regionId: BrainRegionId): BrainDiscoveryObject[] {
  return discoveriesByRegionMap.get(regionId) ?? [];
}

export function getRelatedDiscoveries(objectId: string): BrainDiscoveryObject[] {
  const target = getDiscoveryById(objectId);
  if (!target) return [];
  return target.relatedIds
    .map((id) => discoveryMap.get(id))
    .filter((item): item is BrainDiscoveryObject => Boolean(item));
}

export function searchDiscoveries(
  query: string,
  regionId?: BrainRegionId | null,
): BrainDiscoveryObject[] {
  const pool = regionId ? getDiscoveriesForRegion(regionId) : BRAIN_DISCOVERIES_400;
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...pool];
  return pool.filter(
    (d) =>
      d.name.toLowerCase().includes(trimmed) ||
      d.purpose.toLowerCase().includes(trimmed) ||
      d.categoryName.toLowerCase().includes(trimmed),
  );
}

/**
 * Maps camera distance to the 5 hierarchical exploration levels:
 * L1 Complete Brain (> 4.55)
 * L2 Anatomical Region (3.25 .. 4.55]
 * L3 Cybersecurity Object (2.18 .. 3.25]
 * L4 Component Exploration (1.50 .. 2.18]
 * L5 Microscopic Exploration (<= 1.50)
 */
export function computeZoomLevel(cameraDistance: number): ZoomLevel {
  if (!Number.isFinite(cameraDistance)) return 1;
  if (cameraDistance > 4.55) return 1;
  if (cameraDistance > 3.25) return 2;
  if (cameraDistance > 2.18) return 3;
  if (cameraDistance > 1.50) return 4;
  return 5;
}

export function getZoomLevelMeta(level: ZoomLevel): ZoomLevelMeta {
  return ZOOM_LEVELS.find((z) => z.level === level) ?? ZOOM_LEVELS[0];
}

/**
 * Progressive label visibility filter — guarantees zero viewport clutter even with 400 interactive nodes.
 * All 400 3D nodes remain clickable on the brain via raycasting, while floating 2D callout labels show only
 * a crisp curated subset matching the current exploration depth and active region.
 */
export function getVisibleCalloutDiscoveries(
  zoomLevel: ZoomLevel,
  activeRegionId: BrainRegionId | null,
  selectedObjectId: string | null,
): BrainDiscoveryObject[] {
  if (zoomLevel === 1) {
    if (selectedObjectId) {
      const sel = getDiscoveryById(selectedObjectId);
      return sel ? [sel] : [];
    }
    return [];
  }

  const selected = getDiscoveryById(selectedObjectId);
  const result: BrainDiscoveryObject[] = [];
  const seen = new Set<string>();

  if (selected) {
    result.push(selected);
    seen.add(selected.id);
  }

  const maxLabels = zoomLevel === 2 ? 8 : zoomLevel === 3 ? 10 : 6;
  const source = activeRegionId ? getDiscoveriesForRegion(activeRegionId) : BRAIN_DISCOVERIES_400;

  // Prefer featured flagship discoveries first, then fill with regional items
  for (const item of source) {
    if (result.length >= maxLabels) break;
    if (item.featured && !seen.has(item.id)) {
      result.push(item);
      seen.add(item.id);
    }
  }
  if (result.length < maxLabels) {
    for (const item of source) {
      if (result.length >= maxLabels) break;
      if (!seen.has(item.id)) {
        result.push(item);
        seen.add(item.id);
      }
    }
  }

  return result;
}

export function computeFocusCameraPose(
  anchor: Vec3Tuple,
  normal: Vec3Tuple,
  distance: number,
  targetPullFactor = 0.88,
): { position: Vec3Tuple; target: Vec3Tuple } {
  const clampedDist = Math.max(MIN_CAMERA_DISTANCE, Math.min(MAX_CAMERA_DISTANCE, distance));
  const len = Math.hypot(normal.x, normal.y, normal.z) || 1;
  const nx = normal.x / len;
  const ny = normal.y / len;
  const nz = normal.z / len;

  const dirX = nx;
  const dirY = ny * 0.88 + 0.14;
  const dirZ = nz;
  const dLen = Math.hypot(dirX, dirY, dirZ) || 1;

  const target: Vec3Tuple = {
    x: anchor.x * targetPullFactor,
    y: anchor.y * targetPullFactor,
    z: anchor.z * targetPullFactor,
  };

  const position: Vec3Tuple = {
    x: target.x + (dirX / dLen) * clampedDist,
    y: target.y + (dirY / dLen) * clampedDist,
    z: target.z + (dirZ / dLen) * clampedDist,
  };

  return { position, target };
}

export function computeDiscoveryProgress(discoveredIds: ReadonlySet<string> | readonly string[]): {
  discoveredCount: number;
  totalCount: number;
  percentage: number;
} {
  const valid = new Set<string>();
  for (const id of discoveredIds) {
    if (discoveryMap.has(id)) valid.add(id);
  }
  const totalCount = BRAIN_DISCOVERIES_400.length;
  const discoveredCount = valid.size;
  return {
    discoveredCount,
    totalCount,
    percentage: totalCount > 0 ? Math.round((discoveredCount / totalCount) * 100) : 0,
  };
}

export function pushNavHistory(
  stack: readonly BrainNavSnapshot[],
  entry: BrainNavSnapshot,
  maxLength = 16,
): BrainNavSnapshot[] {
  const top = stack[stack.length - 1];
  if (
    top &&
    top.zoomLevel === entry.zoomLevel &&
    top.regionId === entry.regionId &&
    top.objectId === entry.objectId
  ) {
    return [...stack];
  }
  const next = [...stack, entry];
  return next.length > maxLength ? next.slice(next.length - maxLength) : next;
}

export function popNavHistory(stack: readonly BrainNavSnapshot[]): {
  previous: BrainNavSnapshot | null;
  remaining: BrainNavSnapshot[];
} {
  if (stack.length === 0) return { previous: null, remaining: [] };
  return {
    previous: stack[stack.length - 1],
    remaining: stack.slice(0, -1),
  };
}

/**
 * Exact target component distribution for the 20,000+ element 3D cybernetic brain architecture.
 * Exported as pure data so both geometry builder and unit tests verify the exact budget.
 */
export const TARGET_ELEMENT_BUDGET = {
  neuralNodes: 6000,
  circuitPathwaySegments: 5000,
  synapseConnectors: 3000,
  microchipComponents: 1800,
  fiberOpticStrands: 1800,
  surfaceMicroDetails: 2000,
  cybersecurityDiscoveryObjects: 400,
} as const;

export function computeExpectedElementTotal(): number {
  return (
    TARGET_ELEMENT_BUDGET.neuralNodes +
    TARGET_ELEMENT_BUDGET.circuitPathwaySegments +
    TARGET_ELEMENT_BUDGET.synapseConnectors +
    TARGET_ELEMENT_BUDGET.microchipComponents +
    TARGET_ELEMENT_BUDGET.fiberOpticStrands +
    TARGET_ELEMENT_BUDGET.surfaceMicroDetails +
    TARGET_ELEMENT_BUDGET.cybersecurityDiscoveryObjects
  );
}
