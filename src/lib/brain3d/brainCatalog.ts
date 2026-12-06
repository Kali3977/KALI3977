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

export type ZoomLevel = 1 | 2 | 3 | 4;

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

export interface BrainRegionDefinition {
  id: BrainRegionId;
  name: string;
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
  name: string;
  shortLabel: string;
  regionId: BrainRegionId;
  categoryId: DiscoveryCategoryId;
  categoryName: string;
  accentHex: string;
  modelType: MicroAssetModelType;
  /** Minimum zoom level where this micro-object becomes visible in progressive discovery */
  minZoomLevel: 2 | 3 | 4;
  anchor: Vec3Tuple;
  normal: Vec3Tuple;
  focusDistance: number;
  shortExplanation: string;
  cybersecurityPurpose: string;
  readMore: {
    overview: string;
    mainUseCases: string[];
    howItWorks: string;
    learningResources: LearningResource[];
    officialDocUrl: string;
    officialDocLabel: string;
  };
  relatedIds: string[];
  kaliDomainCategory: string;
}

export interface ZoomLevelMeta {
  level: ZoomLevel;
  label: string;
  shortLabel: string;
  targetDistance: number;
  description: string;
}

export type MicroWorldType =
  | 'linux-kernel-tree'
  | 'recon-radar'
  | 'packet-highway'
  | 'firewall-gate'
  | 'crypto-lattice'
  | 'forensics-platter'
  | 'soc-siem-matrix';

export interface MicroWorldMeta {
  type: MicroWorldType;
  title: string;
  subtitle: string;
}

export interface BrainNavSnapshot {
  zoomLevel: ZoomLevel;
  regionId: BrainRegionId | null;
  objectId: string | null;
}

export const ZOOM_LEVELS: readonly ZoomLevelMeta[] = [
  {
    level: 1,
    label: 'Complete Brain',
    shortLabel: 'L1 Brain',
    targetDistance: 5.15,
    description: 'Full cybernetic brain with metallic circuitry and primary security regions.',
  },
  {
    level: 2,
    label: 'Brain Regions',
    shortLabel: 'L2 Regions',
    targetDistance: 3.85,
    description: 'Focused cortical lobes revealing regional circuit buses and discovery hubs.',
  },
  {
    level: 3,
    label: 'Discovery Objects',
    shortLabel: 'L3 Objects',
    targetDistance: 2.65,
    description: 'Integrated miniature 3D cybersecurity installations and synaptic networks.',
  },
  {
    level: 4,
    label: 'Micro Exploration',
    shortLabel: 'L4 Micro',
    targetDistance: 1.78,
    description: 'Deep micro-level architecture: packets, cipher lattices, kernel trees & inspection gates.',
  },
] as const;

export const DEFAULT_CAMERA_POSITION: Vec3Tuple = { x: -2.15, y: 0.62, z: 4.55 };
export const DEFAULT_CAMERA_TARGET: Vec3Tuple = { x: 0, y: -0.02, z: 0 };
export const MIN_CAMERA_DISTANCE = 1.42;
export const MAX_CAMERA_DISTANCE = 7.4;

export const BRAIN_REGIONS: readonly BrainRegionDefinition[] = [
  {
    id: 'prefrontal-cortex',
    name: 'Prefrontal Cortex',
    anatomicalLabel: 'Frontal Lobe · Executive Command',
    categoryId: 'terminal-os',
    categoryName: 'Terminal & Operating Systems',
    accentHex: '#10b981',
    anchor: { x: 0.0, y: 0.24, z: 1.06 },
    normal: { x: 0.0, y: 0.22, z: 0.97 },
    focusDistance: 3.6,
    summary:
      'Executive command hub governing Kali Linux environments, shell automation, process isolation, and operating system internals.',
    neuralRole: 'Command execution, privilege boundaries, and system orchestration.',
    kaliDomainCategory: 'linux',
  },
  {
    id: 'motor-cortex',
    name: 'Motor & Premotor Cortex',
    anatomicalLabel: 'Superior Frontal · Active Instrumentation',
    categoryId: 'security-tools',
    categoryName: 'Security Tools',
    accentHex: '#22d3ee',
    anchor: { x: -0.64, y: 0.68, z: 0.28 },
    normal: { x: -0.62, y: 0.72, z: 0.31 },
    focusDistance: 3.55,
    summary:
      'Active instrumentation strip housing core security assessment suites: Nmap, Wireshark, Burp Suite, and Metasploit.',
    neuralRole: 'Active reconnaissance, traffic inspection, and authorized security testing.',
    kaliDomainCategory: 'pentest',
  },
  {
    id: 'parietal-cortex',
    name: 'Parietal Cortex',
    anatomicalLabel: 'Superior-Posterior · Spatial Routing',
    categoryId: 'networking',
    categoryName: 'Networking',
    accentHex: '#2563eb',
    anchor: { x: 0.56, y: 0.72, z: -0.42 },
    normal: { x: 0.52, y: 0.75, z: -0.41 },
    focusDistance: 3.6,
    summary:
      'High-throughput connectivity fabric integrating routers, switches, perimeter firewalls, server racks, and packet-level protocols.',
    neuralRole: 'Packet routing, segmentation, stateful inspection, and transport protocols.',
    kaliDomainCategory: 'network',
  },
  {
    id: 'temporal-cortex',
    name: 'Temporal Cortex',
    anatomicalLabel: 'Lateral Lobe · Cipher & Memory Encoding',
    categoryId: 'cryptography',
    categoryName: 'Cryptography',
    accentHex: '#8b5cf6',
    anchor: { x: 0.98, y: -0.05, z: 0.08 },
    normal: { x: 0.98, y: -0.05, z: 0.12 },
    focusDistance: 3.5,
    summary:
      'Cryptographic encoding cortex spanning authenticated encryption, hashing, digital signatures, hardware keys, and post-quantum lattice algorithms.',
    neuralRole: 'Confidentiality, integrity verification, key lifecycle, and quantum resilience.',
    kaliDomainCategory: 'crypto',
  },
  {
    id: 'occipital-cortex',
    name: 'Occipital Cortex',
    anatomicalLabel: 'Posterior Lobe · Deep Inspection & Vision',
    categoryId: 'digital-forensics',
    categoryName: 'Digital Forensics',
    accentHex: '#d946ef',
    anchor: { x: -0.44, y: 0.18, z: -1.12 },
    normal: { x: -0.35, y: 0.16, z: -0.92 },
    focusDistance: 3.55,
    summary:
      'Forensic visualization lobe dedicated to disk imaging, volatile memory reconstruction, artifact timelines, and isolated malware analysis.',
    neuralRole: 'Evidence preservation, binary inspection, and incident reconstruction.',
    kaliDomainCategory: 'forensics',
  },
  {
    id: 'cerebellum',
    name: 'Cerebellum',
    anatomicalLabel: 'Posterior-Inferior · Reflexive Defense',
    categoryId: 'cyber-defence',
    categoryName: 'Cyber Defence',
    accentHex: '#f97316',
    anchor: { x: 0.44, y: -0.56, z: -0.74 },
    normal: { x: 0.46, y: -0.44, z: -0.77 },
    focusDistance: 3.45,
    summary:
      'Continuous monitoring and reflexive coordination center driving SOC telemetry, intrusion detection, vulnerability triage, and incident response.',
    neuralRole: 'Threat detection, defensive containment, and resilience coordination.',
    kaliDomainCategory: 'defensive',
  },
  {
    id: 'brainstem-limbic',
    name: 'Brainstem & Limbic Gateway',
    anatomicalLabel: 'Central Inferior · Application Ingress',
    categoryId: 'web-security',
    categoryName: 'Web Security',
    accentHex: '#06b6d4',
    anchor: { x: 0.0, y: -0.58, z: 0.22 },
    normal: { x: 0.0, y: -0.35, z: 0.94 },
    focusDistance: 3.45,
    summary:
      'Core ingress pathway filtering HTTP/API traffic, enforcing authentication and session boundaries, and mitigating injection and XSS threats.',
    neuralRole: 'Identity verification, input validation, and API access enforcement.',
    kaliDomainCategory: 'web',
  },
] as const;

export const BRAIN_DISCOVERIES: readonly BrainDiscoveryObject[] = [
  // A. Terminal & Operating Systems (Prefrontal Cortex)
  {
    id: 'kali-linux-terminal',
    name: 'Kali Linux & Terminal Shell',
    shortLabel: 'Kali Terminal',
    regionId: 'prefrontal-cortex',
    categoryId: 'terminal-os',
    categoryName: 'Terminal & Operating Systems',
    accentHex: '#10b981',
    modelType: 'kali-terminal',
    minZoomLevel: 2,
    anchor: { x: 0.44, y: 0.28, z: 0.94 },
    normal: { x: 0.42, y: 0.28, z: 0.86 },
    focusDistance: 1.9,
    shortExplanation:
      'Debian-based security distribution and interactive command-line shell used for ethical security testing, automation, and diagnostics.',
    cybersecurityPurpose:
      'Provides a reproducible Linux workspace pre-packaged with auditing, forensics, and network analysis utilities accessible through scripted shell pipelines.',
    readMore: {
      overview:
        'Kali Linux combines a hardened Debian foundation with curated security packages and POSIX shell environments (Bash/Zsh). Security engineers rely on pipes, redirection, SSH, permissions, and systemd control to automate repeatable assessments.',
      mainUseCases: [
        'Authorized penetration testing and security auditing workflows',
        'Chaining CLI tools via pipes, grep, awk, and shell scripting',
        'Inspecting sockets, file permissions, users, and running services',
        'Running isolated containerized or VM-based security labs',
      ],
      howItWorks:
        'User commands entered in a terminal emulator are parsed by the shell (Zsh or Bash), resolved via PATH binaries, and executed as Linux processes through kernel syscalls (fork/execve) governed by UID/GID permissions and namespaces.',
      learningResources: [
        {
          title: 'Official Kali Linux Documentation',
          url: 'https://www.kali.org/docs/',
          source: 'Kali Linux',
        },
        {
          title: 'Kali Tools Directory',
          url: 'https://www.kali.org/tools/',
          source: 'Kali Linux',
        },
      ],
      officialDocUrl: 'https://www.kali.org/docs/',
      officialDocLabel: 'Kali Linux Docs',
    },
    relatedIds: ['linux-os-shell', 'tool-nmap', 'tool-metasploit'],
    kaliDomainCategory: 'linux',
  },
  {
    id: 'linux-os-shell',
    name: 'Linux Kernel & OS Internals',
    shortLabel: 'Linux OS',
    regionId: 'prefrontal-cortex',
    categoryId: 'terminal-os',
    categoryName: 'Terminal & Operating Systems',
    accentHex: '#10b981',
    modelType: 'linux-kernel-rack',
    minZoomLevel: 3,
    anchor: { x: -0.46, y: 0.14, z: 0.94 },
    normal: { x: -0.45, y: 0.14, z: 0.88 },
    focusDistance: 1.85,
    shortExplanation:
      'Core operating system concepts including kernel space, process memory, namespaces, cgroups, file permissions, and least-privilege boundaries.',
    cybersecurityPurpose:
      'Understanding OS internals enables defenders to harden servers, detect privilege escalation, and isolate untrusted workloads safely.',
    readMore: {
      overview:
        'Modern security controls live at the operating system boundary. Linux enforces isolation through discretionary and mandatory access controls (DAC, SELinux, AppArmor), capabilities, seccomp syscall filters, and virtual memory protection.',
      mainUseCases: [
        'Hardening Linux servers and container sandboxes using namespaces and seccomp',
        'Auditing SUID binaries, file ACLs, cron jobs, and systemd units',
        'Investigating rogue processes via /proc, ss, lsof, and auditd logs',
      ],
      howItWorks:
        'The kernel mediates every hardware, filesystem, and network request through ring-0 system calls, verifying process credentials and namespace isolation before granting access to memory or descriptors.',
      learningResources: [
        {
          title: 'The Linux Kernel Documentation',
          url: 'https://www.kernel.org/doc/html/latest/',
          source: 'kernel.org',
        },
        {
          title: 'GNU Bash Reference Manual',
          url: 'https://www.gnu.org/software/bash/manual/',
          source: 'GNU',
        },
      ],
      officialDocUrl: 'https://www.kernel.org/doc/html/latest/',
      officialDocLabel: 'Linux Kernel Docs',
    },
    relatedIds: ['kali-linux-terminal', 'forensics-disk-memory', 'defence-soc-ids'],
    kaliDomainCategory: 'linux',
  },

  // B. Security Tools (Motor & Premotor Cortex)
  {
    id: 'tool-nmap',
    name: 'Nmap (Network Mapper)',
    shortLabel: 'Nmap',
    regionId: 'motor-cortex',
    categoryId: 'security-tools',
    categoryName: 'Security Tools',
    accentHex: '#22d3ee',
    modelType: 'nmap-scanner',
    minZoomLevel: 2,
    anchor: { x: -0.58, y: 0.72, z: 0.36 },
    normal: { x: -0.56, y: 0.75, z: 0.36 },
    focusDistance: 1.85,
    shortExplanation:
      'Open-source network discovery and security auditing scanner used to map active hosts, open ports, and running services.',
    cybersecurityPurpose:
      'Reveals network attack surface so administrators and authorized testers can verify firewall rules and eliminate exposed services.',
    readMore: {
      overview:
        'Nmap sends carefully crafted raw IP packets to determine which hosts are reachable, what services and versions listen on TCP/UDP ports, what operating systems are likely running, and how packet filters behave.',
      mainUseCases: [
        'Inventorying active network assets and open TCP/UDP ports',
        'Service banner and version detection for patch verification',
        'Validating firewall segmentation and egress filtering rules',
        'Running NSE (Nmap Scripting Engine) safe discovery checks',
      ],
      howItWorks:
        'Nmap performs host discovery (ARP/ICMP/TCP probes), sends SYN or connect probes to target ports, analyzes RST/SYN-ACK/timeout timing responses, and compares TCP/IP stack nuances against signature databases.',
      learningResources: [
        {
          title: 'Nmap Reference Guide',
          url: 'https://nmap.org/book/man.html',
          source: 'Nmap.org',
        },
        {
          title: 'Nmap Scripting Engine (NSE) Docs',
          url: 'https://nmap.org/book/nse.html',
          source: 'Nmap.org',
        },
      ],
      officialDocUrl: 'https://nmap.org/book/man.html',
      officialDocLabel: 'Nmap Reference Guide',
    },
    relatedIds: ['tool-wireshark', 'network-firewall', 'network-router-switch'],
    kaliDomainCategory: 'network',
  },
  {
    id: 'tool-wireshark',
    name: 'Wireshark',
    shortLabel: 'Wireshark',
    regionId: 'motor-cortex',
    categoryId: 'security-tools',
    categoryName: 'Security Tools',
    accentHex: '#22d3ee',
    modelType: 'wireshark-analyzer',
    minZoomLevel: 3,
    anchor: { x: 0.56, y: 0.70, z: 0.36 },
    normal: { x: 0.55, y: 0.75, z: 0.36 },
    focusDistance: 1.85,
    shortExplanation:
      'Deep packet inspection and network protocol analyzer that captures and dissects live frames or saved PCAP files.',
    cybersecurityPurpose:
      'Enables analysts to diagnose protocol anomalies, verify TLS encryption, trace suspicious traffic flows, and extract forensic network evidence.',
    readMore: {
      overview:
        'Wireshark decodes hundreds of network protocols across Ethernet, IP, TCP/UDP, DNS, HTTP, and TLS layers, allowing interactive filtering, stream reassembly, and statistical anomaly detection.',
      mainUseCases: [
        'Investigating suspicious DNS queries, beacons, or data exfiltration in PCAPs',
        'Troubleshooting TCP handshakes, retransmissions, and TLS negotiations',
        'Verifying sensitive credentials are never transmitted in plaintext',
        'Reconstructing HTTP/TCP sessions during incident response',
      ],
      howItWorks:
        'Using libpcap/Npcap capture engines, Wireshark reads raw link-layer frames from an interface or capture file and passes each byte sequence through layered protocol dissectors and display filter expressions.',
      learningResources: [
        {
          title: 'Wireshark Official Documentation',
          url: 'https://www.wireshark.org/docs/',
          source: 'Wireshark Foundation',
        },
        {
          title: 'Wireshark User Guide',
          url: 'https://www.wireshark.org/docs/wsug_html_chunked/',
          source: 'Wireshark Foundation',
        },
      ],
      officialDocUrl: 'https://www.wireshark.org/docs/',
      officialDocLabel: 'Wireshark Docs',
    },
    relatedIds: ['network-packet-stream', 'tool-nmap', 'forensics-disk-memory'],
    kaliDomainCategory: 'network',
  },
  {
    id: 'tool-burp-suite',
    name: 'Burp Suite',
    shortLabel: 'Burp Suite',
    regionId: 'motor-cortex',
    categoryId: 'security-tools',
    categoryName: 'Security Tools',
    accentHex: '#22d3ee',
    modelType: 'burp-proxy',
    minZoomLevel: 3,
    anchor: { x: -0.78, y: 0.46, z: 0.06 },
    normal: { x: -0.84, y: 0.53, z: 0.06 },
    focusDistance: 1.82,
    shortExplanation:
      'Integrated web application security testing platform centered on an intercepting HTTP/HTTPS proxy and request repeater.',
    cybersecurityPurpose:
      'Helps application security engineers inspect browser-to-API traffic, test access controls, and identify injection or session weaknesses.',
    readMore: {
      overview:
        'Burp Suite sits between a browser and target web application in an authorized test environment, giving security testers visibility into headers, cookies, CSRF tokens, JSON payloads, and server responses.',
      mainUseCases: [
        'Intercepting and analyzing HTTP/HTTPS requests and API responses',
        'Replaying modified requests in Repeater to verify authorization checks',
        'Mapping application endpoints, parameters, and authentication flows',
        'Verifying fixes for SQLi, XSS, IDOR, and broken access control',
      ],
      howItWorks:
        'Burp operates as a local TLS-terminating proxy using a user-trusted testing CA certificate, recording every request/response pair so testers can inspect, compare, and replay transactions deterministically.',
      learningResources: [
        {
          title: 'Burp Suite Official Documentation',
          url: 'https://portswigger.net/burp/documentation',
          source: 'PortSwigger',
        },
        {
          title: 'PortSwigger Web Security Academy',
          url: 'https://portswigger.net/web-security',
          source: 'PortSwigger',
        },
      ],
      officialDocUrl: 'https://portswigger.net/burp/documentation',
      officialDocLabel: 'Burp Suite Docs',
    },
    relatedIds: ['websec-sqli-xss', 'websec-auth-api', 'tool-wireshark'],
    kaliDomainCategory: 'web',
  },
  {
    id: 'tool-metasploit',
    name: 'Metasploit Framework',
    shortLabel: 'Metasploit',
    regionId: 'motor-cortex',
    categoryId: 'security-tools',
    categoryName: 'Security Tools',
    accentHex: '#22d3ee',
    modelType: 'metasploit-console',
    minZoomLevel: 3,
    anchor: { x: 0.78, y: 0.44, z: 0.04 },
    normal: { x: 0.85, y: 0.52, z: 0.04 },
    focusDistance: 1.82,
    shortExplanation:
      'Modular penetration-testing framework used in authorized engagements to validate vulnerabilities and measure defensive controls.',
    cybersecurityPurpose:
      'Allows security teams to confirm whether reported vulnerabilities are genuinely exploitable and test whether detection alerts fire as expected.',
    readMore: {
      overview:
        'Metasploit organizes auxiliary scanners, vulnerability verification modules, and reporting helpers into a unified console (`msfconsole`) for structured, auditable security validation.',
      mainUseCases: [
        'Validating high-severity CVEs in isolated staging or authorized test scopes',
        'Running auxiliary service enumeration and configuration checks',
        'Testing EDR/IDS detection rules through purple-team exercises',
        'Documenting proof-of-impact to prioritize remediation',
      ],
      howItWorks:
        'The framework pairs modular target definitions with configurable options (target host, port, transport) and structured verification routines, logging session telemetry for audit reporting.',
      learningResources: [
        {
          title: 'Metasploit Framework Documentation',
          url: 'https://docs.metasploit.com/',
          source: 'Rapid7 / Metasploit',
        },
      ],
      officialDocUrl: 'https://docs.metasploit.com/',
      officialDocLabel: 'Metasploit Docs',
    },
    relatedIds: ['kali-linux-terminal', 'tool-nmap', 'defence-incident-response'],
    kaliDomainCategory: 'pentest',
  },

  // C. Networking (Parietal Cortex)
  {
    id: 'network-router-switch',
    name: 'Routers, Switches & Servers',
    shortLabel: 'Router & Switch',
    regionId: 'parietal-cortex',
    categoryId: 'networking',
    categoryName: 'Networking',
    accentHex: '#2563eb',
    modelType: 'router-switch',
    minZoomLevel: 2,
    anchor: { x: 0.66, y: 0.56, z: -0.48 },
    normal: { x: 0.64, y: 0.58, z: -0.49 },
    focusDistance: 1.85,
    shortExplanation:
      'Layer-2 switches, Layer-3 routers, and enterprise servers that forward frames, segment VLANs, and interconnect subnets.',
    cybersecurityPurpose:
      'Proper routing, VLAN segmentation, and hardened server infrastructure prevent lateral movement and isolate sensitive workloads.',
    readMore: {
      overview:
        'Switches forward Ethernet frames within local broadcast domains using MAC address tables, while routers direct IP packets across subnets via routing tables (OSPF, BGP, static routes).',
      mainUseCases: [
        'Segmenting corporate, guest, management, and DMZ VLANs',
        'Preventing ARP spoofing with DHCP Snooping and Dynamic ARP Inspection',
        'Enforcing route filtering and access control lists (ACLs) between zones',
      ],
      howItWorks:
        'Incoming frames are inspected at Layer 2 for VLAN tags and destination MACs; inter-subnet packets advance to Layer 3 where longest-prefix route lookups select the next-hop interface.',
      learningResources: [
        {
          title: 'Internet Protocol Specification (RFC 791)',
          url: 'https://www.rfc-editor.org/rfc/rfc791',
          source: 'IETF RFC Editor',
        },
      ],
      officialDocUrl: 'https://www.rfc-editor.org/rfc/rfc791',
      officialDocLabel: 'IETF IPv4 RFC 791',
    },
    relatedIds: ['network-firewall', 'network-packet-stream', 'tool-nmap'],
    kaliDomainCategory: 'network',
  },
  {
    id: 'network-firewall',
    name: 'Network Firewalls',
    shortLabel: 'Firewall',
    regionId: 'parietal-cortex',
    categoryId: 'networking',
    categoryName: 'Networking',
    accentHex: '#2563eb',
    modelType: 'firewall',
    minZoomLevel: 3,
    anchor: { x: -0.64, y: 0.58, z: -0.46 },
    normal: { x: -0.63, y: 0.60, z: -0.48 },
    focusDistance: 1.85,
    shortExplanation:
      'Stateful and application-aware network boundary appliances that enforce allow/deny traffic policies between trust zones.',
    cybersecurityPurpose:
      'Reduces network exposure by blocking unauthorized inbound connections, restricting risky egress paths, and logging boundary violations.',
    readMore: {
      overview:
        'Firewalls evaluate packets and connection states against ordered security policies—combining 5-tuple rules (source/dest IP, ports, protocol) with Layer-7 protocol inspection and intrusion prevention.',
      mainUseCases: [
        'Enforcing default-deny perimeter policies around internal services',
        'Restricting outbound egress to prevent command-and-control callbacks',
        'Logging blocked connection attempts into SIEM dashboards',
      ],
      howItWorks:
        'A stateful firewall tracks TCP/UDP session tables in memory so legitimate return traffic passes seamlessly while unsolicited or policy-violating packets are dropped and logged.',
      learningResources: [
        {
          title: 'NIST SP 800-41: Guidelines on Firewalls and Firewall Policy',
          url: 'https://csrc.nist.gov/publications/detail/sp/800-41/rev-1/final',
          source: 'NIST CSRC',
        },
      ],
      officialDocUrl: 'https://csrc.nist.gov/publications/detail/sp/800-41/rev-1/final',
      officialDocLabel: 'NIST Firewall Guide',
    },
    relatedIds: ['network-router-switch', 'defence-soc-ids', 'tool-nmap'],
    kaliDomainCategory: 'network',
  },
  {
    id: 'network-packet-stream',
    name: 'Packets & Network Protocols',
    shortLabel: 'Packet Stream',
    regionId: 'parietal-cortex',
    categoryId: 'networking',
    categoryName: 'Networking',
    accentHex: '#2563eb',
    modelType: 'packet-viz',
    minZoomLevel: 3,
    anchor: { x: 0.16, y: 0.86, z: -0.34 },
    normal: { x: 0.16, y: 0.92, z: -0.34 },
    focusDistance: 1.8,
    shortExplanation:
      'Encapsulated data units carrying Ethernet, IP, TCP/UDP, DNS, and TLS headers across network links.',
    cybersecurityPurpose:
      'Protocol fluency lets analysts spot malformed headers, spoofed sources, downgrade attempts, and covert tunneling.',
    readMore: {
      overview:
        'Every network message is wrapped in layered headers (OSI / TCP-IP stack): application data inside TLS, segmented by TCP/UDP, addressed by IPv4/IPv6, and framed for physical links.',
      mainUseCases: [
        'Understanding TCP three-way handshakes, sequence numbers, and flags',
        'Auditing DNS, HTTP/2, and TLS 1.3 transport security guarantees',
        'Detecting fragmentation tricks, SYN floods, or anomalous beacons',
      ],
      howItWorks:
        'Sending hosts encapsulate payloads layer by layer with checksums and sequence metadata; receiving stacks validate and unwrap each layer before delivering bytes to the destination socket.',
      learningResources: [
        {
          title: 'Transmission Control Protocol (RFC 9293)',
          url: 'https://www.rfc-editor.org/rfc/rfc9293',
          source: 'IETF RFC Editor',
        },
        {
          title: 'TLS 1.3 Specification (RFC 8446)',
          url: 'https://www.rfc-editor.org/rfc/rfc8446',
          source: 'IETF RFC Editor',
        },
      ],
      officialDocUrl: 'https://www.rfc-editor.org/rfc/rfc9293',
      officialDocLabel: 'IETF TCP RFC 9293',
    },
    relatedIds: ['tool-wireshark', 'network-router-switch', 'crypto-encryption-lock'],
    kaliDomainCategory: 'network',
  },

  // D. Cryptography (Temporal Cortex)
  {
    id: 'crypto-encryption-lock',
    name: 'Encryption, Hashing & Signatures',
    shortLabel: 'Crypto Lock',
    regionId: 'temporal-cortex',
    categoryId: 'cryptography',
    categoryName: 'Cryptography',
    accentHex: '#8b5cf6',
    modelType: 'crypto-lock',
    minZoomLevel: 2,
    anchor: { x: 0.96, y: -0.02, z: 0.24 },
    normal: { x: 0.95, y: -0.02, z: 0.28 },
    focusDistance: 1.85,
    shortExplanation:
      'Mathematical primitives securing confidentiality (AES-GCM), integrity (SHA-256/SHA-3), and authenticity (Ed25519/ECDSA).',
    cybersecurityPurpose:
      'Protects data at rest and in transit against eavesdropping, tampering, and impersonation across hostile networks.',
    readMore: {
      overview:
        'Modern cryptography combines authenticated symmetric encryption (AES-256-GCM / ChaCha20-Poly1305) for fast confidentiality, collision-resistant hashes (SHA-256/SHA-3) for digests, and asymmetric digital signatures for non-repudiation.',
      mainUseCases: [
        'Encrypting sensitive database columns and TLS transport sessions',
        'Verifying software releases and audit logs with digital signatures',
        'Deriving password hashes with memory-hard KDFs (Argon2id, scrypt)',
      ],
      howItWorks:
        'Authenticated ciphers pair a secret key and unique nonce to transform plaintext into ciphertext plus an authentication tag; any bit flip invalidates decryption immediately.',
      learningResources: [
        {
          title: 'NIST Cryptographic Standards and Guidelines',
          url: 'https://csrc.nist.gov/projects/cryptographic-standards-and-guidelines',
          source: 'NIST CSRC',
        },
      ],
      officialDocUrl: 'https://csrc.nist.gov/projects/cryptographic-standards-and-guidelines',
      officialDocLabel: 'NIST Crypto Standards',
    },
    relatedIds: ['crypto-hardware-key', 'crypto-post-quantum', 'websec-auth-api'],
    kaliDomainCategory: 'crypto',
  },
  {
    id: 'crypto-hardware-key',
    name: 'Key Management & Hardware Keys',
    shortLabel: 'Security Key',
    regionId: 'temporal-cortex',
    categoryId: 'cryptography',
    categoryName: 'Cryptography',
    accentHex: '#8b5cf6',
    modelType: 'security-key',
    minZoomLevel: 3,
    anchor: { x: -0.96, y: -0.04, z: 0.22 },
    normal: { x: -0.95, y: -0.04, z: 0.26 },
    focusDistance: 1.85,
    shortExplanation:
      'Hardware-backed FIDO2/WebAuthn tokens, HSMs, and KMS lifecycles that keep private keys non-exportable and phishing-resistant.',
    cybersecurityPurpose:
      'Eliminates credential replay and key leakage by isolating private signing keys inside tamper-resistant secure elements.',
    readMore: {
      overview:
        'Even the strongest cipher fails if keys are poorly stored or never rotated. Hardware security keys (FIDO2/Passkeys) and cloud KMS/HSM modules bind private keys to dedicated silicon with explicit rotation and revocation controls.',
      mainUseCases: [
        'Phishing-resistant multi-factor authentication via FIDO2/WebAuthn',
        'Envelope encryption with KMS-managed master keys and key rotation',
        'Signing SSH sessions, Git commits, and code artifacts from hardware enclaves',
      ],
      howItWorks:
        'During authentication, the hardware token signs a server-issued challenge bound to the exact origin domain inside its secure chip—the private key never leaves the device.',
      learningResources: [
        {
          title: 'FIDO Alliance Specifications (FIDO2 / WebAuthn)',
          url: 'https://fidoalliance.org/specifications/',
          source: 'FIDO Alliance',
        },
        {
          title: 'NIST SP 800-57 Key Management Guidelines',
          url: 'https://csrc.nist.gov/publications/detail/sp/800-57-part-1/rev-5/final',
          source: 'NIST CSRC',
        },
      ],
      officialDocUrl: 'https://fidoalliance.org/specifications/',
      officialDocLabel: 'FIDO2 Specifications',
    },
    relatedIds: ['crypto-encryption-lock', 'websec-auth-api', 'crypto-post-quantum'],
    kaliDomainCategory: 'crypto',
  },
  {
    id: 'crypto-post-quantum',
    name: 'Post-Quantum Cryptography (PQC)',
    shortLabel: 'PQC Microchip',
    regionId: 'temporal-cortex',
    categoryId: 'cryptography',
    categoryName: 'Cryptography',
    accentHex: '#8b5cf6',
    modelType: 'microchip-pqc',
    minZoomLevel: 3,
    anchor: { x: 0.90, y: -0.10, z: -0.32 },
    normal: { x: 0.92, y: -0.08, z: -0.34 },
    focusDistance: 1.82,
    shortExplanation:
      'NIST-standardized lattice-based algorithms (ML-KEM / FIPS 203 and ML-DSA / FIPS 204) engineered to resist future quantum computers.',
    cybersecurityPurpose:
      'Defends long-lived sensitive records against "harvest now, decrypt later" adversaries while maintaining hybrid classical compatibility.',
    readMore: {
      overview:
        'Shor’s algorithm threatens classical RSA and elliptic-curve cryptography at cryptographically relevant quantum scale. Post-quantum lattice schemes like ML-KEM (key encapsulation) and ML-DSA (signatures) rely on Module-LWE problems believed hard for both classical and quantum computers.',
      mainUseCases: [
        'Hybrid key exchange combining X25519 with ML-KEM-768 in TLS and envelope encryption',
        'Quantum-resistant digital signatures (ML-DSA) for audit logs and software provenance',
        'Crypto-agility planning and algorithm inventory across enterprise infrastructure',
      ],
      howItWorks:
        'ML-KEM generates a shared secret by encapsulating random noise over high-dimensional polynomial lattices; hybrid deployments combine both classical ECDH and ML-KEM secrets via HKDF so security holds if either primitive remains unbroken.',
      learningResources: [
        {
          title: 'NIST Post-Quantum Cryptography Project',
          url: 'https://csrc.nist.gov/projects/post-quantum-cryptography',
          source: 'NIST CSRC',
        },
        {
          title: 'FIPS 203: ML-KEM Standard',
          url: 'https://csrc.nist.gov/pubs/fips/203/final',
          source: 'NIST CSRC',
        },
      ],
      officialDocUrl: 'https://csrc.nist.gov/projects/post-quantum-cryptography',
      officialDocLabel: 'NIST PQC Project',
    },
    relatedIds: ['crypto-encryption-lock', 'crypto-hardware-key', 'network-packet-stream'],
    kaliDomainCategory: 'crypto',
  },

  // E. Digital Forensics (Occipital Cortex)
  {
    id: 'forensics-disk-memory',
    name: 'Disk & Memory Forensics',
    shortLabel: 'Forensics Lab',
    regionId: 'occipital-cortex',
    categoryId: 'digital-forensics',
    categoryName: 'Digital Forensics',
    accentHex: '#d946ef',
    modelType: 'forensics-station',
    minZoomLevel: 2,
    anchor: { x: -0.50, y: 0.22, z: -1.04 },
    normal: { x: -0.42, y: 0.20, z: -0.88 },
    focusDistance: 1.85,
    shortExplanation:
      'Forensic acquisition and timeline analysis of storage images, file systems, unallocated space, and volatile RAM dumps.',
    cybersecurityPurpose:
      'Uncovers root cause, attacker persistence, and affected records while preserving cryptographic chain-of-custody integrity.',
    readMore: {
      overview:
        'Digital forensic examiners acquire bit-for-bit disk images through hardware write-blockers and capture live RAM before shutdown so hidden processes, injected DLLs, and decrypted artifacts remain recoverable.',
      mainUseCases: [
        'Recovering deleted artifacts, browser histories, and MFT/inode timelines',
        'Hashing evidence with SHA-256 to guarantee courtroom-grade integrity',
        'Extracting active network sockets and process trees from RAM captures',
      ],
      howItWorks:
        'Analysis tools parse raw filesystem structures (NTFS, ext4, APFS) and OS kernel memory pools offline on read-only copies, correlating timestamps across logs, binaries, and registry hives.',
      learningResources: [
        {
          title: 'Autopsy & The Sleuth Kit Documentation',
          url: 'https://www.sleuthkit.org/autopsy/docs/',
          source: 'The Sleuth Kit',
        },
        {
          title: 'Volatility 3 Memory Forensics Docs',
          url: 'https://volatility3.readthedocs.io/',
          source: 'Volatility Foundation',
        },
      ],
      officialDocUrl: 'https://www.sleuthkit.org/autopsy/docs/',
      officialDocLabel: 'Autopsy / Sleuth Kit Docs',
    },
    relatedIds: ['forensics-malware-sandbox', 'linux-os-shell', 'defence-incident-response'],
    kaliDomainCategory: 'forensics',
  },
  {
    id: 'forensics-malware-sandbox',
    name: 'Malware Analysis Sandbox',
    shortLabel: 'Malware Sandbox',
    regionId: 'occipital-cortex',
    categoryId: 'digital-forensics',
    categoryName: 'Digital Forensics',
    accentHex: '#d946ef',
    modelType: 'malware-sandbox',
    minZoomLevel: 3,
    anchor: { x: 0.50, y: 0.20, z: -1.02 },
    normal: { x: 0.42, y: 0.18, z: -0.89 },
    focusDistance: 1.85,
    shortExplanation:
      'Air-gapped, instrumented containment environment for static disassembly and dynamic behavioral inspection of suspicious binaries.',
    cybersecurityPurpose:
      'Extracts indicators of compromise (IoCs), C2 domains, and persistence mechanisms safely so defenders can write YARA and SIEM rules.',
    readMore: {
      overview:
        'Analysts examine suspicious files in two phases: static analysis (hashes, strings, PE/ELF headers, disassembly) followed by dynamic execution inside isolated, snapshot-restorable virtual machines.',
      mainUseCases: [
        'Extracting file hashes, registry writes, mutexes, and C2 beacons',
        'Authoring YARA signatures for endpoint and mail-gateway detection',
        'Reverse-engineering obfuscated scripts and payload stages safely',
      ],
      howItWorks:
        'A sandbox intercepts API calls, filesystem modifications, and simulated DNS/HTTP traffic inside a strictly isolated VM with no route to production networks, producing a complete behavioral report.',
      learningResources: [
        {
          title: 'YARA Official Documentation',
          url: 'https://yara.readthedocs.io/',
          source: 'YARA',
        },
        {
          title: 'MITRE ATT&CK Malware Catalog',
          url: 'https://attack.mitre.org/software/',
          source: 'MITRE',
        },
      ],
      officialDocUrl: 'https://yara.readthedocs.io/',
      officialDocLabel: 'YARA Documentation',
    },
    relatedIds: ['forensics-disk-memory', 'defence-soc-ids', 'tool-wireshark'],
    kaliDomainCategory: 'forensics',
  },

  // F. Cyber Defence (Cerebellum)
  {
    id: 'defence-soc-ids',
    name: 'SOC, Threat Detection & IDS',
    shortLabel: 'SOC & IDS',
    regionId: 'cerebellum',
    categoryId: 'cyber-defence',
    categoryName: 'Cyber Defence',
    accentHex: '#f97316',
    modelType: 'soc-shield',
    minZoomLevel: 2,
    anchor: { x: 0.50, y: -0.52, z: -0.74 },
    normal: { x: 0.50, y: -0.40, z: -0.76 },
    focusDistance: 1.85,
    shortExplanation:
      'Security Operations Center telemetry pipelines, SIEM correlation, and Intrusion Detection Systems identifying attacker behavior in real time.',
    cybersecurityPurpose:
      'Shortens attacker dwell time by correlating endpoint, identity, cloud, and network alerts mapped to MITRE ATT&CK tactics.',
    readMore: {
      overview:
        'A modern SOC ingests structured logs from firewalls, EDR agents, identity providers, and applications into a SIEM, applying signature rules (Suricata/Sigma) and behavioral analytics to surface high-fidelity alerts.',
      mainUseCases: [
        'Continuous triage of intrusion detection and anomaly alerts',
        'Mapping detections to MITRE ATT&CK techniques to close blind spots',
        'Proactive threat hunting across historical endpoint and DNS telemetry',
      ],
      howItWorks:
        'Network IDS sensors inspect mirrored traffic against signature/protocol rules while SIEM engines normalize log schemas and evaluate sliding-window correlation rules to escalate verified incidents.',
      learningResources: [
        {
          title: 'MITRE ATT&CK Enterprise Matrix',
          url: 'https://attack.mitre.org/',
          source: 'MITRE',
        },
        {
          title: 'Suricata IDS/IPS Documentation',
          url: 'https://docs.suricata.io/',
          source: 'OISF',
        },
      ],
      officialDocUrl: 'https://attack.mitre.org/',
      officialDocLabel: 'MITRE ATT&CK',
    },
    relatedIds: ['defence-incident-response', 'network-firewall', 'forensics-malware-sandbox'],
    kaliDomainCategory: 'defensive',
  },
  {
    id: 'defence-incident-response',
    name: 'Vulnerability Management & Incident Response',
    shortLabel: 'Incident Response',
    regionId: 'cerebellum',
    categoryId: 'cyber-defence',
    categoryName: 'Cyber Defence',
    accentHex: '#f97316',
    modelType: 'ir-command-rack',
    minZoomLevel: 3,
    anchor: { x: -0.50, y: -0.52, z: -0.74 },
    normal: { x: -0.50, y: -0.40, z: -0.76 },
    focusDistance: 1.85,
    shortExplanation:
      'Structured lifecycle for prioritizing CVEs, containing active breaches, eradicating root causes, and recovering resiliently.',
    cybersecurityPurpose:
      'Minimizes business impact by reducing known exposure before compromise and executing rehearsed containment playbooks during incidents.',
    readMore: {
      overview:
        'Vulnerability management continuously discovers assets, scores risk (CVSS + exploitability + asset criticality), and tracks patching; Incident Response follows Preparation, Detection, Containment, Eradication, Recovery, and Post-Incident Lessons.',
      mainUseCases: [
        'Prioritizing actively exploited vulnerabilities (CISA KEV) over raw CVSS',
        'Isolating compromised hosts and rotating exposed credentials rapidly',
        'Conducting blameless post-incident reviews to strengthen controls',
      ],
      howItWorks:
        'Response teams trigger playbooks upon verified alerts—preserving volatile evidence, cutting attacker access paths, validating clean restoration from immutable backups, and codifying new detections.',
      learningResources: [
        {
          title: 'NIST SP 800-61: Computer Security Incident Handling Guide',
          url: 'https://csrc.nist.gov/publications/detail/sp/800-61/rev-2/final',
          source: 'NIST CSRC',
        },
        {
          title: 'CISA Known Exploited Vulnerabilities Catalog',
          url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
          source: 'CISA',
        },
      ],
      officialDocUrl: 'https://csrc.nist.gov/publications/detail/sp/800-61/rev-2/final',
      officialDocLabel: 'NIST SP 800-61 Guide',
    },
    relatedIds: ['defence-soc-ids', 'forensics-disk-memory', 'tool-metasploit'],
    kaliDomainCategory: 'defensive',
  },

  // G. Web Security (Brainstem & Limbic Gateway)
  {
    id: 'websec-sqli-xss',
    name: 'SQL Injection & XSS Defense',
    shortLabel: 'SQLi & XSS',
    regionId: 'brainstem-limbic',
    categoryId: 'web-security',
    categoryName: 'Web Security',
    accentHex: '#06b6d4',
    modelType: 'web-gateway',
    minZoomLevel: 2,
    anchor: { x: 0.24, y: -0.48, z: 0.34 },
    normal: { x: 0.34, y: -0.34, z: 0.88 },
    focusDistance: 1.85,
    shortExplanation:
      'Preventing untrusted input from altering database queries (SQLi) or executing scripts in user browsers (XSS).',
    cybersecurityPurpose:
      'Closes two of the highest-impact web application vulnerability classes by enforcing strict separation between code and data.',
    readMore: {
      overview:
        'SQL Injection occurs when user-controlled strings are concatenated into SQL statements; Cross-Site Scripting (XSS) occurs when untrusted input is rendered into HTML/DOM without context-aware encoding.',
      mainUseCases: [
        'Using parameterized queries / prepared statements for every SQL call',
        'Applying framework auto-escaping and strict Content-Security-Policy (CSP)',
        'Auditing web forms, search parameters, and rich-text renderers',
      ],
      howItWorks:
        'Parameterized queries transmit SQL structure separately from bound data values so the database engine never parses input as syntax; CSP and contextual output encoding ensure browser parsers treat untrusted strings strictly as text.',
      learningResources: [
        {
          title: 'OWASP Top Ten Web Application Security Risks',
          url: 'https://owasp.org/www-project-top-ten/',
          source: 'OWASP',
        },
        {
          title: 'OWASP Cheat Sheet Series',
          url: 'https://cheatsheetseries.owasp.org/',
          source: 'OWASP',
        },
      ],
      officialDocUrl: 'https://owasp.org/www-project-top-ten/',
      officialDocLabel: 'OWASP Top 10',
    },
    relatedIds: ['websec-auth-api', 'tool-burp-suite', 'defence-soc-ids'],
    kaliDomainCategory: 'web',
  },
  {
    id: 'websec-auth-api',
    name: 'Authentication & API Security',
    shortLabel: 'Auth & API',
    regionId: 'brainstem-limbic',
    categoryId: 'web-security',
    categoryName: 'Web Security',
    accentHex: '#06b6d4',
    modelType: 'api-auth-vault',
    minZoomLevel: 3,
    anchor: { x: -0.26, y: -0.54, z: 0.30 },
    normal: { x: -0.36, y: -0.38, z: 0.85 },
    focusDistance: 1.85,
    shortExplanation:
      'Server-side token verification, object-level authorization (BOLA prevention), rate limiting, and schema validation for APIs.',
    cybersecurityPurpose:
      'Ensures every API request proves authentic identity and verified resource ownership before reading or mutating backend state.',
    readMore: {
      overview:
        'Modern web apps expose rich REST/GraphQL endpoints where broken object-level authorization (BOLA), mass assignment, and weak session validation are top risks. Every check must run server-side against authoritative records.',
      mainUseCases: [
        'Cryptographically verifying JWT/ID tokens on every protected route',
        'Enforcing role-based and object-ownership checks in backend handlers',
        'Protecting login and submission endpoints with rate limits and HttpOnly cookies',
      ],
      howItWorks:
        'API middleware validates bearer token signatures and expiration claims, resolves canonical user roles from the database, validates payload schemas, and enforces per-resource ownership predicates before returning data.',
      learningResources: [
        {
          title: 'OWASP API Security Top 10',
          url: 'https://owasp.org/API-Security/',
          source: 'OWASP',
        },
        {
          title: 'OWASP Authentication Cheat Sheet',
          url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html',
          source: 'OWASP',
        },
      ],
      officialDocUrl: 'https://owasp.org/API-Security/',
      officialDocLabel: 'OWASP API Security',
    },
    relatedIds: ['websec-sqli-xss', 'crypto-hardware-key', 'tool-burp-suite'],
    kaliDomainCategory: 'web',
  },
] as const;

const regionMap = new Map<BrainRegionId, BrainRegionDefinition>(
  BRAIN_REGIONS.map((region) => [region.id, region]),
);

const discoveryMap = new Map<string, BrainDiscoveryObject>(
  BRAIN_DISCOVERIES.map((obj) => [obj.id, obj]),
);

export function getRegionById(id: BrainRegionId | null | undefined): BrainRegionDefinition | null {
  if (!id) return null;
  return regionMap.get(id) ?? null;
}

export function getDiscoveryById(id: string | null | undefined): BrainDiscoveryObject | null {
  if (!id) return null;
  return discoveryMap.get(id) ?? null;
}

export function getDiscoveriesForRegion(regionId: BrainRegionId): BrainDiscoveryObject[] {
  return BRAIN_DISCOVERIES.filter((obj) => obj.regionId === regionId);
}

export function getRelatedDiscoveries(objectId: string): BrainDiscoveryObject[] {
  const target = getDiscoveryById(objectId);
  if (!target) return [];
  return target.relatedIds
    .map((id) => discoveryMap.get(id))
    .filter((item): item is BrainDiscoveryObject => Boolean(item));
}

/**
 * Maps camera distance from the brain center/target to one of the 4 progressive zoom tiers.
 * Level 1: Complete Brain (> 4.85)
 * Level 2: Brain Regions (3.55 .. 4.85]
 * Level 3: Neural Network (2.30 .. 3.55]
 * Level 4: Micro Discovery (<= 2.30)
 */
export function computeZoomLevel(cameraDistance: number): ZoomLevel {
  if (!Number.isFinite(cameraDistance)) return 1;
  if (cameraDistance > 4.85) return 1;
  if (cameraDistance > 3.55) return 2;
  if (cameraDistance > 2.3) return 3;
  return 4;
}

export function getZoomLevelMeta(level: ZoomLevel): ZoomLevelMeta {
  return ZOOM_LEVELS.find((entry) => entry.level === level) ?? ZOOM_LEVELS[0];
}

/**
 * Progressive discovery visibility filter.
 * Ensures the brain is never cluttered with all markers at once:
 * - Level 1: 0 micro-object markers (only the 7 major brain regions are shown)
 * - Level 2: Primary region nodes (minZoomLevel <= 2) for the active region, or up to 7 primary hubs
 * - Level 3: All objects in the active region + Level 2 hubs across nearby regions
 * - Level 4: Full micro discovery visibility (prioritizing active region & selected object)
 */
export function getVisibleDiscoveries(
  zoomLevel: ZoomLevel,
  activeRegionId: BrainRegionId | null,
  selectedObjectId: string | null,
): BrainDiscoveryObject[] {
  if (zoomLevel === 1) {
    // At overview distance, only show a selected object if user explicitly selected one
    if (selectedObjectId) {
      const selected = getDiscoveryById(selectedObjectId);
      return selected ? [selected] : [];
    }
    return [];
  }

  return BRAIN_DISCOVERIES.filter((obj) => {
    if (obj.id === selectedObjectId) return true;
    if (zoomLevel === 2) {
      if (activeRegionId) {
        return obj.regionId === activeRegionId && obj.minZoomLevel <= 3;
      }
      return obj.minZoomLevel <= 2;
    }
    if (zoomLevel === 3) {
      if (activeRegionId) {
        return obj.regionId === activeRegionId || obj.minZoomLevel <= 2;
      }
      return obj.minZoomLevel <= 3;
    }
    // Level 4: all micro discoveries are eligible
    return true;
  });
}

/**
 * Computes a clean, non-clipping 3D camera pose facing a cortical region or micro-object
 * along its outward surface normal with a slight upward cinematic tilt.
 */
export function computeFocusCameraPose(
  anchor: Vec3Tuple,
  normal: Vec3Tuple,
  distance: number,
): { position: Vec3Tuple; target: Vec3Tuple } {
  const clampedDist = Math.max(MIN_CAMERA_DISTANCE, Math.min(MAX_CAMERA_DISTANCE, distance));
  const len = Math.hypot(normal.x, normal.y, normal.z) || 1;
  const nx = normal.x / len;
  const ny = normal.y / len;
  const nz = normal.z / len;

  // Blend outward normal slightly upward so camera approaches from a readable ergonomic angle
  const dirX = nx;
  const dirY = ny * 0.85 + 0.18;
  const dirZ = nz;
  const dLen = Math.hypot(dirX, dirY, dirZ) || 1;

  const target: Vec3Tuple = {
    x: anchor.x * 0.72,
    y: anchor.y * 0.72,
    z: anchor.z * 0.72,
  };

  const position: Vec3Tuple = {
    x: target.x + (dirX / dLen) * clampedDist,
    y: target.y + (dirY / dLen) * clampedDist,
    z: target.z + (dirZ / dLen) * clampedDist,
  };

  return { position, target };
}

/**
 * Finds the nearest anatomical brain region to a given 3D point (e.g. camera direction ray).
 */
export function findClosestRegion(point: Vec3Tuple): BrainRegionDefinition {
  let best = BRAIN_REGIONS[0];
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const region of BRAIN_REGIONS) {
    const dx = point.x - region.anchor.x;
    const dy = point.y - region.anchor.y;
    const dz = point.z - region.anchor.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = region;
    }
  }
  return best;
}

export function computeDiscoveryProgress(discoveredIds: ReadonlySet<string> | readonly string[]): {
  discoveredCount: number;
  totalCount: number;
  percentage: number;
} {
  const validSet = new Set<string>();
  for (const id of discoveredIds) {
    if (discoveryMap.has(id)) {
      validSet.add(id);
    }
  }
  const totalCount = BRAIN_DISCOVERIES.length;
  const discoveredCount = validSet.size;
  const percentage = totalCount > 0 ? Math.round((discoveredCount / totalCount) * 100) : 0;
  return { discoveredCount, totalCount, percentage };
}

/**
 * Maps each discovery object to its bespoke Level-4 Micro Exploration 3D installation.
 */
export function getMicroWorldMeta(object: BrainDiscoveryObject): MicroWorldMeta {
  switch (object.modelType) {
    case 'kali-terminal':
    case 'linux-kernel-rack':
      return {
        type: 'linux-kernel-tree',
        title: 'Shell-to-Kernel Execution & Filesystem Tree',
        subtitle: 'Live command pipeline routing across /bin, /etc, /proc and ring-0 namespaces',
      };
    case 'nmap-scanner':
    case 'burp-proxy':
    case 'metasploit-console':
      return {
        type: 'recon-radar',
        title: 'Active Telemetry Probe & Service Matrix',
        subtitle: 'Directional scan beam interrogating ports, HTTP headers and target responses',
      };
    case 'wireshark-analyzer':
    case 'router-switch':
    case 'packet-viz':
      return {
        type: 'packet-highway',
        title: 'Encapsulated Packet Switching Fabric',
        subtitle: 'Multi-layer Ethernet / IP / TCP / TLS frames traversing high-speed circuit lanes',
      };
    case 'firewall':
    case 'web-gateway':
      return {
        type: 'firewall-gate',
        title: 'Stateful Inspection & Payload Filtering Gate',
        subtitle: 'Authorized traffic passing through policy barrier while malicious probes deflect',
      };
    case 'crypto-lock':
    case 'security-key':
    case 'microchip-pqc':
    case 'api-auth-vault':
      return {
        type: 'crypto-lattice',
        title: 'Authenticated Cipher & Post-Quantum Lattice Core',
        subtitle: 'Plaintext blocks transforming into authenticated ciphertext across lattice rings',
      };
    case 'forensics-station':
    case 'malware-sandbox':
      return {
        type: 'forensics-platter',
        title: 'Storage Sector, Memory & Specimen Scanner',
        subtitle: 'Read-only laser inspection sweeping disk platters, RAM frames and sandboxed binaries',
      };
    case 'soc-shield':
    case 'ir-command-rack':
      return {
        type: 'soc-siem-matrix',
        title: 'SOC Correlation Radar & Containment Grid',
        subtitle: 'Real-time SIEM telemetry sweep locking defensive containment shields onto threats',
      };
  }
}

export function pushNavHistory(
  stack: readonly BrainNavSnapshot[],
  entry: BrainNavSnapshot,
  maxLength = 12,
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
  if (stack.length === 0) {
    return { previous: null, remaining: [] };
  }
  return {
    previous: stack[stack.length - 1],
    remaining: stack.slice(0, -1),
  };
}

