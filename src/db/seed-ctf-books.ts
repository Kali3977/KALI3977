export interface SeedBookInput {
  slug: string;
  title: string;
  author: string;
  description: string;
  category: string;
  difficulty: string;
  language: string;
  publisher: string;
  publicationYear: number;
  isbnOrId: string;
  licenseType: string;
  isFree: boolean;
  canReadOnline: boolean;
  canDownload: boolean;
  officialUrl: string;
  coverAccent: string;
  readableChaptersJson: Array<{ title: string; summary: string; content: string }>;
}

export const BOOK_CATEGORIES = [
  'Computer Science Fundamentals',
  'Operating Systems',
  'Linux',
  'Windows Administration',
  'Networking',
  'Programming',
  'Cybersecurity Fundamentals',
  'Ethical Hacking and Penetration Testing',
  'Blue Team and SOC',
  'Digital Forensics',
  'Malware Analysis and Reverse Engineering',
  'Cryptography',
  'Cloud and DevSecOps',
  'IoT and Hardware Security',
  'Mobile and Wireless Security',
  'Web and API Security',
  'Binary Exploitation',
  'Career Preparation',
  'Open-Source Documentation',
  'Academic Research',
  'Compliance and Governance',
] as const;

export const SEEDED_BOOKS: SeedBookInput[] = [
  {
    slug: 'ostep-operating-systems',
    title: 'Operating Systems: Three Easy Pieces',
    author: 'Remzi H. Arpaci-Dusseau & Andrea C. Arpaci-Dusseau',
    description: 'Authoritative open textbook covering CPU virtualization, concurrency, locks, virtual memory page tables, and persistent file system internals.',
    category: 'Operating Systems',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'Arpaci-Dusseau Books (University of Wisconsin-Madison)',
    publicationYear: 2023,
    isbnOrId: 'OSTEP-1.10',
    licenseType: 'Open Access (Free Educational PDF)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. Virtualization & Process Abstractions',
        summary: 'How operating systems time-share physical CPUs and enforce process isolation via hardware trap tables.',
        content: 'Every running process sees an illusion of its own private CPU and linear virtual memory space. Limited Direct Execution (LDE) pairs unprivileged user execution with hardware timer interrupts and Ring 0 syscall traps so malicious user programs cannot hijack scheduler control or read another process address space.',
      },
      {
        title: '2. Virtual Memory, Paging & TLB Security',
        summary: 'Translation Lookaside Buffers, page faults, W^X protection, and kernel/user page table separation.',
        content: 'Hardware MMUs enforce Read, Write, and Execute flags on each 4KB page frame. Modern hardened OS kernels mark stack and heap non-executable (NX) and isolate kernel page mappings (KPTI) to defeat Meltdown-class speculative reads.',
      },
    ],
  },
  {
    slug: 'the-linux-command-line',
    title: 'The Linux Command Line (Internet Edition)',
    author: 'William Shotts',
    description: 'Comprehensive Creative Commons guide to the Linux shell, POSIX permissions, regular expressions, process control, networking utilities, and Bash scripting.',
    category: 'Linux',
    difficulty: 'Beginner',
    language: 'English',
    publisher: 'LinuxCommand.org / No Starch Press (CC Edition)',
    publicationYear: 2019,
    isbnOrId: 'CC-BY-NC-ND-TLCL',
    licenseType: 'Creative Commons CC BY-NC-ND 3.0',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://linuxcommand.org/tlcl.php',
    coverAccent: 'emerald',
    readableChaptersJson: [
      {
        title: '1. Navigation, Permissions & Ownership',
        summary: 'Mastering chmod, chown, SUID/SGID modes, umask defaults, and inspecting /etc/passwd safely.',
        content: 'Linux enforces discretionary access control using owner, group, and world permission triads (rwx). Understanding octal modes (0640, 0755, 4755) is mandatory before auditing server misconfigurations or automating defensive hardening scripts.',
      },
      {
        title: '2. Pipes, Redirection & Log Triage',
        summary: 'Chaining stdin/stdout/stderr with grep, awk, sed, sort, and uniq for incident investigation.',
        content: 'Standard streams enable rapid command-line log analysis without loading massive datasets into memory. Redirecting stderr (2>/dev/null) and piping JSON logs through jq isolates suspicious source IPs in seconds.',
      },
    ],
  },
  {
    slug: 'pro-git-open-book',
    title: 'Pro Git (2nd Edition)',
    author: 'Scott Chacon & Ben Straub',
    description: 'Official open-source manual covering Git internals, SHA-1/SHA-256 object graphs, signed commits (GPG/SSH), branching workflows, and secret hygiene.',
    category: 'Programming',
    difficulty: 'Beginner',
    language: 'English',
    publisher: 'Apress / Git-SCM Open Book',
    publicationYear: 2024,
    isbnOrId: '978-1484200773',
    licenseType: 'Creative Commons CC BY-NC-SA 3.0',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://git-scm.com/book/en/v2',
    coverAccent: 'violet',
    readableChaptersJson: [
      {
        title: '1. Signed Commits & Supply-Chain Integrity',
        summary: 'Preventing commit impersonation using SSH/GPG signing keys and verifying history integrity.',
        content: 'Git stores commits as content-addressed SHA hashes linking parent pointers. Signing commits with verified SSH or PGP keys prevents attackers who compromise a mirror from silently spoofing maintainer authorship.',
      },
    ],
  },
  {
    slug: 'owasp-wstg',
    title: 'OWASP Web Security Testing Guide (WSTG v4.2)',
    author: 'OWASP Foundation Contributors',
    description: 'Industry-standard open methodology for auditing web applications, authentication workflows, session management, SSRF, injection, and access control.',
    category: 'Web and API Security',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'OWASP Foundation',
    publicationYear: 2024,
    isbnOrId: 'OWASP-WSTG-4.2',
    licenseType: 'Creative Commons CC BY-SA 4.0',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://owasp.org/www-project-web-security-testing-guide/',
    coverAccent: 'emerald',
    readableChaptersJson: [
      {
        title: '1. Authorization & IDOR Testing Checklist',
        summary: 'Systematic verification of role boundaries, horizontal tenant isolation, and privilege escalation paths.',
        content: 'Authorized testers probe every state-changing endpoint with multiple role contexts (unauthenticated, player, captain, admin) to verify that server middleware enforces strict object ownership rather than trusting client IDs.',
      },
      {
        title: '2. Input Validation & Output Encoding',
        summary: 'Neutralizing stored XSS, SQL injection, and command injection via contextual encoding and parameterized APIs.',
        content: 'Defense-in-depth combines strict server-side schema validation (Zod/type checks) with contextual escaping and strict Content-Security-Policy headers.',
      },
    ],
  },
  {
    slug: 'owasp-api-top10',
    title: 'OWASP API Security Top 10 (2023 Edition)',
    author: 'OWASP API Security Project',
    description: 'Essential specification detailing Broken Object Level Authorization (BOLA), Broken Object Property Level Authorization, SSRF, and API rate-limiting gaps.',
    category: 'Web and API Security',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'OWASP Foundation',
    publicationYear: 2023,
    isbnOrId: 'OWASP-API-2023',
    licenseType: 'Creative Commons CC BY-SA 4.0',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://owasp.org/API-Security/',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. API1:2023 Broken Object Level Authorization (BOLA)',
        summary: 'Why object IDs in REST/GraphQL payloads require server ownership checks on every request.',
        content: 'APIs expose object identifiers in URL paths, query strings, and JSON bodies. Relying on UUID obscurity alone is insufficient—every read, update, and delete handler must verify that the authenticated principal owns or is permitted to access the target resource.',
      },
    ],
  },
  {
    slug: 'nist-sp-800-61-incident-handling',
    title: 'NIST SP 800-61 Rev. 2: Computer Security Incident Handling Guide',
    author: 'Paul Cichonski, Tom Millar, Tim Grance, Karen Scarfone',
    description: 'Foundational US federal public-domain manual defining SOC Preparation, Detection & Analysis, Containment, Eradication, Recovery, and Post-Incident Lessons Learned.',
    category: 'Blue Team and SOC',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'NIST (National Institute of Standards and Technology)',
    publicationYear: 2012,
    isbnOrId: 'NIST-SP-800-61r2',
    licenseType: 'Public Domain (U.S. Government Work)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://csrc.nist.gov/publications/detail/sp/800-61/rev-2/final',
    coverAccent: 'violet',
    readableChaptersJson: [
      {
        title: '1. Incident Response Life Cycle',
        summary: 'Coordinating triage, evidence preservation, network isolation, and root-cause eradication cleanly.',
        content: 'Effective containment separates short-term isolation (revoking tokens, blocking egress C2 IPs, snapshotting volatile RAM) from long-term system rebuilding so forensic attribution is never destroyed.',
      },
    ],
  },
  {
    slug: 'nist-sp-800-86-forensics',
    title: 'NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response',
    author: 'Karen Kent, Suzanne Chevalier, Tim Grance, Hung Dang',
    description: 'Public-domain digital forensics reference covering media acquisition, cryptographic hashing, network artifact triage, and OS artifact correlation.',
    category: 'Digital Forensics',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'NIST',
    publicationYear: 2006,
    isbnOrId: 'NIST-SP-800-86',
    licenseType: 'Public Domain (U.S. Government Work)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://csrc.nist.gov/publications/detail/sp/800-86/final',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. Chain of Custody & Read-Only Evidence Examination',
        summary: 'Ensuring bit-for-bit integrity hashes (SHA-256) before inspecting disk images or logs.',
        content: 'Forensic examiners never alter original evidence media. Hardware write blockers, cryptographic hashes taken at collection time, and documented custody logs establish admissibility and repeatability.',
      },
    ],
  },
  {
    slug: 'wireshark-users-guide',
    title: "Wireshark User's Guide & Display Filter Reference",
    author: 'Ulf Lamping, Richard Sharpe, Ed Warnicke',
    description: 'Official GPLv2 handbook for packet capture, tshark CLI automation, protocol dissectors, TLS keylog inspection, and TCP stream reconstruction.',
    category: 'Networking',
    difficulty: 'Beginner',
    language: 'English',
    publisher: 'Wireshark Foundation',
    publicationYear: 2024,
    isbnOrId: 'GPLv2-WSUG',
    licenseType: 'GNU General Public License v2',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://www.wireshark.org/docs/wsug_html_chunked/',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. Capture vs Display Filters',
        summary: 'Understanding BPF kernel capture syntax vs deep Wireshark dissector expressions.',
        content: 'Capture filters (libpcap BPF syntax such as tcp port 443) discard packets early at the kernel buffer. Display filters (such as dns.qry.type == 16 or tls.handshake.type == 1) isolate specific protocol fields inside captured traces.',
      },
    ],
  },
  {
    slug: 'rust-programming-language',
    title: 'The Rust Programming Language',
    author: 'Steve Klabnik & Carol Nichols',
    description: 'Official open book teaching ownership, borrowing, zero-cost abstractions, and memory-safe systems engineering without garbage collection.',
    category: 'Programming',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'Rust Foundation / No Starch (Open Online Edition)',
    publicationYear: 2024,
    isbnOrId: 'MIT-APACHE-RUSTBOOK',
    licenseType: 'MIT / Apache-2.0',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://doc.rust-lang.org/book/',
    coverAccent: 'amber',
    readableChaptersJson: [
      {
        title: '1. Ownership, Borrowing & Eliminating Use-After-Free',
        summary: 'How compile-time borrow rules prevent entire classes of C/C++ memory corruption bugs.',
        content: 'Rust guarantees a single mutable reference or multiple immutable references at compile time, eliminating data races and dangling pointer dereferences across safe code boundaries.',
      },
    ],
  },
  {
    slug: 'gnu-bash-manual',
    title: 'GNU Bash Reference Manual',
    author: 'Chet Ramey & Brian Fox',
    description: 'Official GNU Free Documentation License reference for shell expansions, quoting safety, job control, coprocesses, and defensive scripting flags (set -euo pipefail).',
    category: 'Open-Source Documentation',
    difficulty: 'Beginner',
    language: 'English',
    publisher: 'Free Software Foundation (GNU Project)',
    publicationYear: 2024,
    isbnOrId: 'GNU-FDL-BASH-5.2',
    licenseType: 'GNU Free Documentation License (GFDL)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://www.gnu.org/software/bash/manual/',
    coverAccent: 'emerald',
    readableChaptersJson: [
      {
        title: '1. Quoting, Word Splitting & Fail-Safe Scripts',
        summary: 'Avoiding word-splitting command injection bugs in automated Linux administration scripts.',
        content: 'Always double-quote variable expansions ("$var"), use arrays for dynamic command arguments, and enable set -euo pipefail in administrative automation scripts.',
      },
    ],
  },
  {
    slug: 'cryptography-boneh-shoup',
    title: 'A Graduate Course in Applied Cryptography',
    author: 'Dan Boneh & Victor Shoup',
    description: 'Free academic textbook providing rigorous treatment of stream ciphers, PRP/PRF block modes, AEAD (GCM/ChaCha20-Poly1305), RSA, ECC, and zero-knowledge proofs.',
    category: 'Cryptography',
    difficulty: 'Advanced',
    language: 'English',
    publisher: 'Stanford University / NYU (Free Academic Edition)',
    publicationYear: 2023,
    isbnOrId: 'CRYPTOBOOK-0.6',
    licenseType: 'Open Access (Author Authorized Online Free Edition)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://toc.cryptobook.us/',
    coverAccent: 'violet',
    readableChaptersJson: [
      {
        title: '1. Authenticated Encryption with Associated Data (AEAD)',
        summary: 'Why unauthenticated CBC/CTR modes fail against chosen-ciphertext padding and bit-flipping attacks.',
        content: 'Encryption without integrity leaves ciphertexts vulnerable to malleability and padding oracles. Modern systems must default to standardized AEAD constructions such as AES-256-GCM or XChaCha20-Poly1305.',
      },
    ],
  },
  {
    slug: 'nist-fips-203-mlkem',
    title: 'NIST FIPS 203: Module-Lattice-Based Key-Encapsulation Mechanism (ML-KEM)',
    author: 'NIST Post-Quantum Cryptography Standardization Team',
    description: 'Official public-domain post-quantum cryptography standard protecting long-term key establishment against future fault-tolerant quantum computers.',
    category: 'Academic Research',
    difficulty: 'Research Level',
    language: 'English',
    publisher: 'NIST',
    publicationYear: 2024,
    isbnOrId: 'NIST-FIPS-203',
    licenseType: 'Public Domain (U.S. Government Work)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://csrc.nist.gov/pubs/fips/203/final',
    coverAccent: 'violet',
    readableChaptersJson: [
      {
        title: '1. ML-KEM Security Levels & Hybrid Deployment',
        summary: 'Overview of ML-KEM-512, ML-KEM-768, and ML-KEM-1024 and pairing with X25519.',
        content: 'ML-KEM security derives from the hardness of Learning With Errors over module lattices (MLWE). Pairing ML-KEM-768 with X25519 provides quantum resistance while maintaining classical ECDH guarantees.',
      },
    ],
  },
  {
    slug: 'kubernetes-security-docs',
    title: 'Kubernetes Official Security & Pod Isolation Documentation',
    author: 'Cloud Native Computing Foundation (CNCF)',
    description: 'Official open-source reference covering Kubernetes RBAC, Pod Security Standards, NetworkPolicies, etcd encryption, and container runtime hardening.',
    category: 'Cloud and DevSecOps',
    difficulty: 'Hard',
    language: 'English',
    publisher: 'CNCF / Kubernetes Project',
    publicationYear: 2025,
    isbnOrId: 'CNCF-CC-BY-4.0',
    licenseType: 'Creative Commons CC BY 4.0',
    isFree: true,
    canReadOnline: true,
    canDownload: false,
    officialUrl: 'https://kubernetes.io/docs/concepts/security/',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. Pod Security Standards (Baseline vs Restricted)',
        summary: 'Disabling privileged containers, host namespaces, and enforcing non-root execution.',
        content: 'The Restricted profile enforces allowPrivilegeEscalation: false, runAsNonRoot: true, dropping ALL Linux capabilities, and applying a RuntimeDefault seccomp profile.',
      },
    ],
  },
  {
    slug: 'owasp-mobile-mastg',
    title: 'OWASP Mobile Application Security Testing Guide (MASTG)',
    author: 'OWASP MAS Project',
    description: 'Open technical handbook on Android/iOS reverse engineering defenses, TLS certificate pinning, Keystore/Secure Enclave usage, and BLE/wireless security.',
    category: 'Mobile and Wireless Security',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'OWASP Foundation',
    publicationYear: 2024,
    isbnOrId: 'OWASP-MASTG',
    licenseType: 'Creative Commons CC BY-SA 4.0',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://mas.owasp.org/MASTG/',
    coverAccent: 'emerald',
    readableChaptersJson: [
      {
        title: '1. Mobile Credential Storage & Transport Hardening',
        summary: 'Why SharedPreferences and SQLite plaintext fail compared to hardware-backed Keystore keys.',
        content: 'Sensitive tokens on mobile devices must be sealed using Android Keystore or Apple Secure Enclave APIs rather than reversible base64 preferences.',
      },
    ],
  },
  {
    slug: 'nist-ir-8259-iot',
    title: 'NISTIR 8259: Foundational Cybersecurity Activities for IoT Device Manufacturers',
    author: 'Michael Fagan, Katerina Megas, Karen Scarfone, Matthew Smith',
    description: 'Public-domain hardware & IoT security specification covering firmware signing, JTAG/UART debug interface lockdown, and telemetry lifecycle security.',
    category: 'IoT and Hardware Security',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'NIST',
    publicationYear: 2020,
    isbnOrId: 'NISTIR-8259',
    licenseType: 'Public Domain (U.S. Government Work)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://csrc.nist.gov/publications/detail/nistir/8259/final',
    coverAccent: 'amber',
    readableChaptersJson: [
      {
        title: '1. Secure Boot & Physical Debug Interface Hardening',
        summary: 'Eliminating hardcoded UART root consoles and enforcing signed OTA firmware updates.',
        content: 'Production IoT hardware should disable active JTAG/SWD and unauthenticated UART shells while validating ECDSA/Ed25519 signatures prior to flashing firmware.',
      },
    ],
  },
  {
    slug: 'nist-csf-2-governance',
    title: 'NIST Cybersecurity Framework (CSF) 2.0',
    author: 'NIST',
    description: 'Global public-domain framework establishing Govern, Identify, Protect, Detect, Respond, and Recover outcomes for institutional cybersecurity programs.',
    category: 'Compliance and Governance',
    difficulty: 'Beginner',
    language: 'English',
    publisher: 'NIST',
    publicationYear: 2024,
    isbnOrId: 'NIST-CSWP-29',
    licenseType: 'Public Domain (U.S. Government Work)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://www.nist.gov/cyberframework',
    coverAccent: 'emerald',
    readableChaptersJson: [
      {
        title: '1. The Six Core CSF 2.0 Functions',
        summary: 'How Govern anchors risk strategy across Identify, Protect, Detect, Respond, and Recover.',
        content: 'CSF 2.0 elevates Governance to a core peer function alongside technical defense, aligning security policy, supply-chain oversight, and incident playbooks.',
      },
    ],
  },
  {
    slug: 'mitre-attack-handbook',
    title: 'MITRE ATT&CK Design & Threat-Informed Defense Philosophy',
    author: 'Blake Strom, Andy Applebaum, Doug Miller, Kathryn Nickels',
    description: 'Open knowledge base documenting adversary Tactics, Techniques, and Procedures (TTPs) and mapping SOC detections across Windows, Linux, and Cloud.',
    category: 'Blue Team and SOC',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'The MITRE Corporation',
    publicationYear: 2024,
    isbnOrId: 'MITRE-ATTACK-V15',
    licenseType: 'Open Access (MITRE License)',
    isFree: true,
    canReadOnline: true,
    canDownload: false,
    officialUrl: 'https://attack.mitre.org/resources/',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. Mapping Telemetry to Techniques',
        summary: 'Moving beyond brittle file hashes to behavioral detections anchored in ATT&CK data sources.',
        content: 'Adversaries mutate binary hashes effortlessly, whereas underlying OS behaviors—credential dumping, WMI persistence, scheduled tasks—leave stable audit telemetry.',
      },
    ],
  },
  {
    slug: 'windows-security-auditing-docs',
    title: 'Microsoft Learn: Windows Security Auditing & Event Monitoring',
    author: 'Microsoft Security Documentation Team',
    description: 'Official vendor documentation on Windows Security Log IDs, Group Policy audit baselines, PowerShell logging, and Active Directory hardening.',
    category: 'Windows Administration',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'Microsoft Corporation',
    publicationYear: 2025,
    isbnOrId: 'MS-DOCS-WINSEC',
    licenseType: 'Official Vendor Documentation (Online Reference)',
    isFree: true,
    canReadOnline: true,
    canDownload: false,
    officialUrl: 'https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/security-auditing-overview',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. Critical Windows Event IDs for Defenders',
        summary: 'Quick reference for 4624, 4625, 4672, 4688, 4720, and 1102 log monitoring.',
        content: 'Enabling Advanced Audit Policy Configuration ensures Process Creation (4688) includes command-line arguments and tracks Audit Log Clear events (1102).',
      },
    ],
  },
  {
    slug: 'ghidra-official-book-ref',
    title: 'Ghidra Software Reverse Engineering Framework Documentation',
    author: 'NSA Research Directorate & Ghidra Open Contributors',
    description: 'Official open-source reverse engineering documentation detailing decompiler usage, ELF/PE loading, scripting, and headless triage.',
    category: 'Malware Analysis and Reverse Engineering',
    difficulty: 'Hard',
    language: 'English',
    publisher: 'Ghidra Open Source Project',
    publicationYear: 2024,
    isbnOrId: 'APACHE-2.0-GHIDRA',
    licenseType: 'Apache-2.0 Open Source Documentation',
    isFree: true,
    canReadOnline: true,
    canDownload: false,
    officialUrl: 'https://ghidra-sre.org/',
    coverAccent: 'amber',
    readableChaptersJson: [
      {
        title: '1. Static Binary Triage Without Execution',
        summary: 'Inspecting imported symbols, cross-references (XREFs), and decompiled control flow safely.',
        content: 'Static disassembly lets analysts understand binary control flow, XOR decryption loops, and network indicators without detonating live malware.',
      },
    ],
  },
  {
    slug: 'hacking-art-of-exploitation-ref',
    title: 'Hacking: The Art of Exploitation (2nd Edition) — Publisher Reference',
    author: 'Jon Erickson',
    description: 'Classic textbook introducing C programming, stack frames, memory corruption mechanics, shellcode fundamentals, and network sniffing from first principles. Copyrighted print/ebook available via official publisher.',
    category: 'Binary Exploitation',
    difficulty: 'Hard',
    language: 'English',
    publisher: 'No Starch Press',
    publicationYear: 2008,
    isbnOrId: '978-1593271442',
    licenseType: 'Copyrighted — External Publisher',
    isFree: false,
    canReadOnline: false,
    canDownload: false,
    officialUrl: 'https://nostarch.com/hacking2.htm',
    coverAccent: 'rose',
    readableChaptersJson: [],
  },
  {
    slug: 'practical-malware-analysis-ref',
    title: 'Practical Malware Analysis — Publisher Reference',
    author: 'Michael Sikorski & Andrew Honig',
    description: 'Authoritative commercial reference on isolated dynamic sandboxing, x86 disassembly, DLL injection defense, and anti-analysis detection. Linked to official publisher.',
    category: 'Malware Analysis and Reverse Engineering',
    difficulty: 'Hard',
    language: 'English',
    publisher: 'No Starch Press',
    publicationYear: 2012,
    isbnOrId: '978-1593272906',
    licenseType: 'Copyrighted — External Publisher',
    isFree: false,
    canReadOnline: false,
    canDownload: false,
    officialUrl: 'https://nostarch.com/malware',
    coverAccent: 'rose',
    readableChaptersJson: [],
  },
  {
    slug: 'web-app-hackers-handbook-ref',
    title: "The Web Application Hacker's Handbook — Publisher Reference",
    author: 'Dafydd Stuttard & Marcus Pinto',
    description: 'Definitive commercial reference on web security assessment paired officially with the free PortSwigger Web Security Academy.',
    category: 'Ethical Hacking and Penetration Testing',
    difficulty: 'Intermediate',
    language: 'English',
    publisher: 'Wiley / PortSwigger',
    publicationYear: 2011,
    isbnOrId: '978-1118026472',
    licenseType: 'Copyrighted — External Publisher',
    isFree: false,
    canReadOnline: false,
    canDownload: false,
    officialUrl: 'https://portswigger.net/web-security',
    coverAccent: 'amber',
    readableChaptersJson: [],
  },
  {
    slug: 'cs-nand2tetris-ref',
    title: 'The Elements of Computing Systems (Nand2Tetris Open Chapters)',
    author: 'Noam Nisan & Shimon Schocken',
    description: 'Constructing a complete computer architecture from NAND logic gates to assembler, VM translator, compiler, and simple OS.',
    category: 'Computer Science Fundamentals',
    difficulty: 'Beginner',
    language: 'English',
    publisher: 'MIT Press / Nand2Tetris.org (Open Chapters)',
    publicationYear: 2021,
    isbnOrId: '978-0262539807',
    licenseType: 'Open Educational Resources (First Half Free)',
    isFree: true,
    canReadOnline: true,
    canDownload: false,
    officialUrl: 'https://www.nand2tetris.org/course',
    coverAccent: 'emerald',
    readableChaptersJson: [
      {
        title: '1. From Logic Gates to Machine Language',
        summary: 'How hardware ALU instructions translate directly into assembly mnemonics and binary opcodes.',
        content: 'Every high-level vulnerability or exploit reduces down to fetch-decode-execute instructions reading registers and memory buses.',
      },
    ],
  },
  {
    slug: 'cyber-career-nice-framework',
    title: 'NIST NICE Workforce Framework for Cybersecurity (SP 800-181 Rev. 1)',
    author: 'Rodney Petersen, Danielle Santos, Matthew Smith, Karen Wetzel',
    description: 'Public-domain reference mapping 52 cybersecurity work roles (SOC Analyst, Pentester, DFIR Examiner, Cloud Sec Architect) to core knowledge, skills, and tasks.',
    category: 'Career Preparation',
    difficulty: 'Beginner',
    language: 'English',
    publisher: 'NIST',
    publicationYear: 2020,
    isbnOrId: 'NIST-SP-800-181r1',
    licenseType: 'Public Domain (U.S. Government Work)',
    isFree: true,
    canReadOnline: true,
    canDownload: true,
    officialUrl: 'https://csrc.nist.gov/publications/detail/sp/800-181/rev-1/final',
    coverAccent: 'cyan',
    readableChaptersJson: [
      {
        title: '1. Mapping Skills to Work Roles',
        summary: 'Building role-specific portfolios aligned with Protect & Defend, Investigate, and Analyze categories.',
        content: 'Focusing on verifiable lab artifacts—custom Sigma detections, Wireshark PCAP writeups, and clean security code patches—demonstrates readiness far beyond rote memorization.',
      },
    ],
  },
];

export interface SeedCtfInput {
  slug: string;
  title: string;
  category: string;
  difficulty: 'Beginner' | 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Research Level';
  description: string;
  basePoints: number;
  flag: string;
  hintsJson: string[];
  learningObjectivesJson: string[];
  relatedCourseSlug: string;
  relatedBookTitle: string;
  referenceUrl: string;
  attachmentName: string;
  attachmentContent: string;
  explanationAfterSolve: string;
  unlockAfterSlug?: string | null;
}

export const CTF_CATEGORIES = [
  'Web Exploitation',
  'Cryptography',
  'Digital Forensics',
  'OSINT',
  'Reverse Engineering',
  'Binary Exploitation',
  'Steganography',
  'Linux',
  'Windows',
  'Networking',
  'Malware Analysis',
  'API Security',
  'Cloud Security',
  'Miscellaneous',
] as const;

/**
 * All 79 standard CTF challenges are hardened for zero direct flag extraction:
 * - Zero embedded plaintext flags or reversible encodings (Base64/Hex/XOR/ROT/Binary/JWT/YARA)
 * - Every challenge uses unique per-player dynamic instances and multi-stage server-side verification
 */
export const SEEDED_CTF_CHALLENGES: SeedCtfInput[] = [
  {
    "slug": "web-header-trust",
    "title": "Header Trust Boundary",
    "category": "Web Exploitation",
    "difficulty": "Beginner",
    "description": "Hands-on Web Exploitation investigation: Recognize trusted vs untrusted HTTP proxy headers. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (proxy-trace-01.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 150,
    "flag": "KALI3977{never_trust_proxy_headers_01}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique proxy-trace-01.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Recognize trusted vs untrusted HTTP proxy headers.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Strip client-forged X-Forwarded headers at ingress."
    ],
    "learningObjectivesJson": [
      "Recognize trusted vs untrusted HTTP proxy headers",
      "Strip client-forged X-Forwarded headers at ingress"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://owasp.org/www-project-web-security-testing-guide/",
    "attachmentName": "proxy-trace-01.log",
    "attachmentContent": "# KALI3977 Web Exploitation Investigation Template — Header Trust Boundary\n# File: proxy-trace-01.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Recognize trusted vs untrusted HTTP proxy headers\n#   2. Strip client-forged X-Forwarded headers at ingress\n#\n# Preview Structure:\n#   KALI3977 Web Investigation Trace — Header Trust Boundary (No Flag Embedded)",
    "explanationAfterSolve": "Edge proxies must strip untrusted client headers and validate signed session claims strictly on the server."
  },
  {
    "slug": "web-csp-nonce-bypass",
    "title": "CSP Static Nonce Reuse",
    "category": "Web Exploitation",
    "difficulty": "Medium",
    "description": "Hands-on Web Exploitation investigation: Generate cryptographically random CSP nonces per response. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (csp-audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 250,
    "flag": "KALI3977{rotate_csp_nonce_per_request}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique csp-audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Generate cryptographically random CSP nonces per response.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Prevent CDN caching of nonce-protected HTML."
    ],
    "learningObjectivesJson": [
      "Generate cryptographically random CSP nonces per response",
      "Prevent CDN caching of nonce-protected HTML"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP",
    "attachmentName": "csp-audit.txt",
    "attachmentContent": "# KALI3977 Web Exploitation Investigation Template — CSP Static Nonce Reuse\n# File: csp-audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Generate cryptographically random CSP nonces per response\n#   2. Prevent CDN caching of nonce-protected HTML\n#\n# Preview Structure:\n#   KALI3977 Web Investigation Trace — CSP Static Nonce Reuse (No Flag Embedded)",
    "explanationAfterSolve": "CSP nonces must come from crypto.randomBytes per HTTP response with private/no-store cache headers."
  },
  {
    "slug": "web-cookie-samesite",
    "title": "Cross-Origin Cookie Leak",
    "category": "Web Exploitation",
    "difficulty": "Easy",
    "description": "Hands-on Web Exploitation investigation: Configure Secure, HttpOnly, and SameSite attributes properly. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (session-headers.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 180,
    "flag": "KALI3977{httponly_samesite_strict_cookies}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique session-headers.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Configure Secure, HttpOnly, and SameSite attributes properly.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Configure Secure, HttpOnly, and SameSite attributes properly"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://owasp.org/www-community/controls/SecureCookieAttribute",
    "attachmentName": "session-headers.txt",
    "attachmentContent": "# KALI3977 Web Exploitation Investigation Template — Cross-Origin Cookie Leak\n# File: session-headers.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Configure Secure, HttpOnly, and SameSite attributes properly\n#\n# Preview Structure:\n#   KALI3977 Web Investigation Trace — Cross-Origin Cookie Leak (No Flag Embedded)",
    "explanationAfterSolve": "Session cookies require Secure, HttpOnly, and SameSite protections."
  },
  {
    "slug": "web-ssrf-imds",
    "title": "Server-Side Metadata Shield",
    "category": "Web Exploitation",
    "difficulty": "Hard",
    "description": "Hands-on Web Exploitation investigation: Validate post-DNS resolved IPs against RFC1918 and 169.254.0.0/16. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (webhook-egress.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 350,
    "flag": "KALI3977{block_link_local_ssrf_169_254}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique webhook-egress.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Validate post-DNS resolved IPs against RFC1918 and 169.254.0.0/16.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Validate post-DNS resolved IPs against RFC1918 and 169.254.0.0/16"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html",
    "attachmentName": "webhook-egress.log",
    "attachmentContent": "# KALI3977 Web Exploitation Investigation Template — Server-Side Metadata Shield\n# File: webhook-egress.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Validate post-DNS resolved IPs against RFC1918 and 169.254.0.0/16\n#\n# Preview Structure:\n#   KALI3977 Web Investigation Trace — Server-Side Metadata Shield (No Flag Embedded)",
    "explanationAfterSolve": "SSRF filters must resolve hostnames and reject link-local/private IPv4/IPv6 ranges with redirects disabled."
  },
  {
    "slug": "crypto-xor-beacon",
    "title": "Single-Byte XOR Beacon",
    "category": "Cryptography",
    "difficulty": "Easy",
    "description": "Hands-on Cryptography investigation: Understand why repeating single-byte XOR provides zero secrecy. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (beacon_capture.hex). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 200,
    "flag": "KALI3977{xor_is_not_encryption}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique beacon_capture.hex artifact (decoy baseline rows are mixed in).",
      "Focus on: Understand why repeating single-byte XOR provides zero secrecy.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Understand why repeating single-byte XOR provides zero secrecy"
    ],
    "relatedCourseSlug": "stage-5-cybersecurity-fundamentals",
    "relatedBookTitle": "A Graduate Course in Applied Cryptography",
    "referenceUrl": "https://gchq.github.io/CyberChef/",
    "attachmentName": "beacon_capture.hex",
    "attachmentContent": "# KALI3977 Cryptography Investigation Template — Single-Byte XOR Beacon\n# File: beacon_capture.hex (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Understand why repeating single-byte XOR provides zero secrecy\n#\n# Preview Structure:\n#   KALI3977 Cryptographic Configuration Audit — Single-Byte XOR Beacon (No Flag Embedded)",
    "explanationAfterSolve": "Single-byte XOR has a keyspace of only 256 possibilities and leaks plaintext structure."
  },
  {
    "slug": "crypto-caesar-shift",
    "title": "Rotated Telemetry Token",
    "category": "Cryptography",
    "difficulty": "Beginner",
    "description": "Hands-on Cryptography investigation: Differentiate classical substitution encodings from cryptographic encryption. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (rotated_token.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 120,
    "flag": "KALI3977{classic_cipher_shift_seven}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique rotated_token.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Differentiate classical substitution encodings from cryptographic encryption.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Differentiate classical substitution encodings from cryptographic encryption"
    ],
    "relatedCourseSlug": "stage-5-cybersecurity-fundamentals",
    "relatedBookTitle": "A Graduate Course in Applied Cryptography",
    "referenceUrl": "https://toc.cryptobook.us/",
    "attachmentName": "rotated_token.txt",
    "attachmentContent": "# KALI3977 Cryptography Investigation Template — Rotated Telemetry Token\n# File: rotated_token.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Differentiate classical substitution encodings from cryptographic encryption\n#\n# Preview Structure:\n#   KALI3977 Cryptographic Configuration Audit — Rotated Telemetry Token (No Flag Embedded)",
    "explanationAfterSolve": "Monoalphabetic shifts are trivially reversed by brute-forcing all 25 rotations."
  },
  {
    "slug": "crypto-gcm-nonce-reuse",
    "title": "AES-GCM Forbidden Nonce Attack",
    "category": "Cryptography",
    "difficulty": "Hard",
    "description": "Hands-on Cryptography investigation: Explain catastrophic keystream reuse in stream/CTR modes. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (gcm_reuse.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 380,
    "flag": "KALI3977{never_reuse_aes_gcm_nonce}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique gcm_reuse.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Explain catastrophic keystream reuse in stream/CTR modes.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Explain catastrophic keystream reuse in stream/CTR modes"
    ],
    "relatedCourseSlug": "stage-5-cybersecurity-fundamentals",
    "relatedBookTitle": "A Graduate Course in Applied Cryptography",
    "referenceUrl": "https://csrc.nist.gov/publications/detail/sp/800-38d/final",
    "attachmentName": "gcm_reuse.txt",
    "attachmentContent": "# KALI3977 Cryptography Investigation Template — AES-GCM Forbidden Nonce Attack\n# File: gcm_reuse.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Explain catastrophic keystream reuse in stream/CTR modes\n#\n# Preview Structure:\n#   KALI3977 Cryptographic Configuration Audit — AES-GCM Forbidden Nonce Attack (No Flag Embedded)",
    "explanationAfterSolve": "Never repeat a key/nonce pair in AES-GCM or ChaCha20-Poly1305; use random 96-bit nonces with key rotation."
  },
  {
    "slug": "crypto-rsa-small-e",
    "title": "Small Public Exponent RSA Roots",
    "category": "Cryptography",
    "difficulty": "Medium",
    "description": "Hands-on Cryptography investigation: Why textbook RSA without OAEP padding is insecure. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (rsa_e3.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 280,
    "flag": "KALI3977{use_oaep_padding_for_rsa}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique rsa_e3.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Why textbook RSA without OAEP padding is insecure.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Why textbook RSA without OAEP padding is insecure"
    ],
    "relatedCourseSlug": "stage-5-cybersecurity-fundamentals",
    "relatedBookTitle": "A Graduate Course in Applied Cryptography",
    "referenceUrl": "https://toc.cryptobook.us/",
    "attachmentName": "rsa_e3.txt",
    "attachmentContent": "# KALI3977 Cryptography Investigation Template — Small Public Exponent RSA Roots\n# File: rsa_e3.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Why textbook RSA without OAEP padding is insecure\n#\n# Preview Structure:\n#   KALI3977 RSA Small-Exponent Audit Artifact (No Flag Embedded)",
    "explanationAfterSolve": "Textbook RSA fails immediately; always use RSA-OAEP or prefer modern ECDH/ML-KEM."
  },
  {
    "slug": "crypto-pqc-mlkem-audit",
    "title": "Post-Quantum Hybrid Migration",
    "category": "Cryptography",
    "difficulty": "Research Level",
    "description": "Hands-on Cryptography investigation: Implement NIST FIPS 203 ML-KEM hybrid key exchange. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (pqc_migration.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 500,
    "flag": "KALI3977{hybrid_x25519_mlkem768_fips203}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique pqc_migration.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Implement NIST FIPS 203 ML-KEM hybrid key exchange.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Implement NIST FIPS 203 ML-KEM hybrid key exchange"
    ],
    "relatedCourseSlug": "stage-8-research-kernel-pqc",
    "relatedBookTitle": "NIST FIPS 203: Module-Lattice-Based Key-Encapsulation Mechanism (ML-KEM)",
    "referenceUrl": "https://csrc.nist.gov/pubs/fips/203/final",
    "attachmentName": "pqc_migration.json",
    "attachmentContent": "{\n  \"challenge\": \"crypto-pqc-mlkem-audit\",\n  \"title\": \"Post-Quantum Hybrid Migration\",\n  \"category\": \"Cryptography\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Implement NIST FIPS 203 ML-KEM hybrid key exchange\"\n  ]\n}",
    "explanationAfterSolve": "Combining X25519 with ML-KEM768 mitigates harvest-now decrypt-later quantum collection."
  },
  {
    "slug": "forensics-audit-trail",
    "title": "Tampered Auth Log Sequence",
    "category": "Digital Forensics",
    "difficulty": "Medium",
    "description": "Hands-on Digital Forensics investigation: Preserve immutable WORM audit trails. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (auth_audit_excerpt.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 300,
    "flag": "KALI3977{immutable_audit_trail_3977}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique auth_audit_excerpt.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Preserve immutable WORM audit trails.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Preserve immutable WORM audit trails"
    ],
    "relatedCourseSlug": "stage-7-blue-team-soc-dfir",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://csrc.nist.gov/publications/detail/sp/800-92/final",
    "attachmentName": "auth_audit_excerpt.log",
    "attachmentContent": "# KALI3977 Digital Forensics Investigation Template — Tampered Auth Log Sequence\n# File: auth_audit_excerpt.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Preserve immutable WORM audit trails\n#\n# Preview Structure:\n#   KALI3977 Forensic Evidence Extract — Tampered Auth Log Sequence (No Flag Embedded)",
    "explanationAfterSolve": "Append-only hash-chained audit logs prevent attackers from erasing privilege escalation trails."
  },
  {
    "slug": "forensics-volatility-pslist",
    "title": "Unlinked Process Anomaly",
    "category": "Digital Forensics",
    "difficulty": "Hard",
    "description": "Hands-on Digital Forensics investigation: Detect Direct Kernel Object Manipulation (DKOM) unlinking. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (memory_triage.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 380,
    "flag": "KALI3977{psscan_catches_unlinked_dkom}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique memory_triage.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Detect Direct Kernel Object Manipulation (DKOM) unlinking.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Detect Direct Kernel Object Manipulation (DKOM) unlinking"
    ],
    "relatedCourseSlug": "stage-7-blue-team-soc-dfir",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://volatilityfoundation.org/",
    "attachmentName": "memory_triage.txt",
    "attachmentContent": "# KALI3977 Digital Forensics Investigation Template — Unlinked Process Anomaly\n# File: memory_triage.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Detect Direct Kernel Object Manipulation (DKOM) unlinking\n#\n# Preview Structure:\n#   KALI3977 Forensic Evidence Extract — Unlinked Process Anomaly (No Flag Embedded)",
    "explanationAfterSolve": "psscan scans physical memory pool headers rather than walking linked EPROCESS lists."
  },
  {
    "slug": "forensics-bash-history",
    "title": "Timestomped Persistence Artifact",
    "category": "Digital Forensics",
    "difficulty": "Easy",
    "description": "Hands-on Digital Forensics investigation: Inspect cron drop-ins and shell history for persistence. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (host_triage.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 180,
    "flag": "KALI3977{verify_cron_persistence_paths}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique host_triage.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Inspect cron drop-ins and shell history for persistence.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Inspect cron drop-ins and shell history for persistence"
    ],
    "relatedCourseSlug": "stage-2-os-foundations",
    "relatedBookTitle": "The Linux Command Line (Internet Edition)",
    "referenceUrl": "https://linuxcommand.org/tlcl.php",
    "attachmentName": "host_triage.txt",
    "attachmentContent": "# KALI3977 Digital Forensics Investigation Template — Timestomped Persistence Artifact\n# File: host_triage.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Inspect cron drop-ins and shell history for persistence\n#\n# Preview Structure:\n#   KALI3977 Forensic Evidence Extract — Timestomped Persistence Artifact (No Flag Embedded)",
    "explanationAfterSolve": "Inspecting immutable off-box logs and cron directories defeats `history -c`."
  },
  {
    "slug": "forensics-sha256-custody",
    "title": "Broken Disk Custody Chain",
    "category": "Digital Forensics",
    "difficulty": "Beginner",
    "description": "Hands-on Digital Forensics investigation: Maintain cryptographic hashes at disk acquisition time. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (custody_log.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 140,
    "flag": "KALI3977{chain_of_custody_verified}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique custody_log.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Maintain cryptographic hashes at disk acquisition time.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Maintain cryptographic hashes at disk acquisition time"
    ],
    "relatedCourseSlug": "stage-7-blue-team-soc-dfir",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://csrc.nist.gov/publications/detail/sp/800-86/final",
    "attachmentName": "custody_log.txt",
    "attachmentContent": "# KALI3977 Digital Forensics Investigation Template — Broken Disk Custody Chain\n# File: custody_log.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Maintain cryptographic hashes at disk acquisition time\n#\n# Preview Structure:\n#   KALI3977 Forensic Evidence Extract — Broken Disk Custody Chain (No Flag Embedded)",
    "explanationAfterSolve": "Write-blocked acquisitions with immediate SHA-256 digests protect forensic admissibility."
  },
  {
    "slug": "osint-spf-record",
    "title": "Email Spoofing SPF Audit",
    "category": "OSINT",
    "difficulty": "Easy",
    "description": "Hands-on OSINT investigation: Audit SPF, DKIM, and DMARC anti-spoofing records. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (dns_txt_zone.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 180,
    "flag": "KALI3977{spf_hardfail_required}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique dns_txt_zone.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Audit SPF, DKIM, and DMARC anti-spoofing records.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Audit SPF, DKIM, and DMARC anti-spoofing records"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc7208",
    "attachmentName": "dns_txt_zone.txt",
    "attachmentContent": "# KALI3977 OSINT Investigation Template — Email Spoofing SPF Audit\n# File: dns_txt_zone.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Audit SPF, DKIM, and DMARC anti-spoofing records\n#\n# Preview Structure:\n#   KALI3977 External Exposure / OSINT Audit — Email Spoofing SPF Audit (No Flag Embedded)",
    "explanationAfterSolve": "+all in SPF authorizes any host on Earth to send email for your domain; enforce -all and DMARC p=reject."
  },
  {
    "slug": "osint-ct-log-subdomains",
    "title": "Certificate Transparency Exposure",
    "category": "OSINT",
    "difficulty": "Medium",
    "description": "Hands-on OSINT investigation: Understand public visibility of TLS Certificate Transparency logs. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (ct_record.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 240,
    "flag": "KALI3977{ct_logs_are_public_domain}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique ct_record.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Understand public visibility of TLS Certificate Transparency logs.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Understand public visibility of TLS Certificate Transparency logs"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://certificate.transparency.dev/",
    "attachmentName": "ct_record.json",
    "attachmentContent": "{\n  \"challenge\": \"osint-ct-log-subdomains\",\n  \"title\": \"Certificate Transparency Exposure\",\n  \"category\": \"OSINT\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Understand public visibility of TLS Certificate Transparency logs\"\n  ]\n}",
    "explanationAfterSolve": "Every public TLS certificate is appended to public CT logs; use internal PKI or wildcard names cautiously."
  },
  {
    "slug": "osint-git-commit-leak",
    "title": "Forgotten Dotenv Commit",
    "category": "OSINT",
    "difficulty": "Easy",
    "description": "Hands-on OSINT investigation: Rotate exposed credentials immediately rather than relying on revert commits. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (commit_audit.diff). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 170,
    "flag": "KALI3977{revoke_secrets_after_git_commit}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique commit_audit.diff artifact (decoy baseline rows are mixed in).",
      "Focus on: Rotate exposed credentials immediately rather than relying on revert commits.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Rotate exposed credentials immediately rather than relying on revert commits"
    ],
    "relatedCourseSlug": "stage-4-programming-python-bash",
    "relatedBookTitle": "Pro Git (2nd Edition)",
    "referenceUrl": "https://git-scm.com/book/en/v2",
    "attachmentName": "commit_audit.diff",
    "attachmentContent": "# KALI3977 OSINT Investigation Template — Forgotten Dotenv Commit\n# File: commit_audit.diff (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Rotate exposed credentials immediately rather than relying on revert commits\n#\n# Preview Structure:\n#   KALI3977 External Exposure / OSINT Audit — Forgotten Dotenv Commit (No Flag Embedded)",
    "explanationAfterSolve": "Once pushed to Git, secrets are compromised forever—rotate the key immediately and purge blobs."
  },
  {
    "slug": "osint-robots-sitemap",
    "title": "Unintended Robots Exclusion Path",
    "category": "OSINT",
    "difficulty": "Beginner",
    "description": "Hands-on OSINT investigation: Protect admin endpoints with server-side RBAC, not Disallow directives. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (robots_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 120,
    "flag": "KALI3977{robots_txt_is_not_security}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique robots_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Protect admin endpoints with server-side RBAC, not Disallow directives.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Protect admin endpoints with server-side RBAC, not Disallow directives"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://owasp.org/www-project-web-security-testing-guide/",
    "attachmentName": "robots_audit.txt",
    "attachmentContent": "# KALI3977 OSINT Investigation Template — Unintended Robots Exclusion Path\n# File: robots_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Protect admin endpoints with server-side RBAC, not Disallow directives\n#\n# Preview Structure:\n#   KALI3977 External Exposure / OSINT Audit — Unintended Robots Exclusion Path (No Flag Embedded)",
    "explanationAfterSolve": "Listing sensitive paths in robots.txt advertises them directly to automated scanners."
  },
  {
    "slug": "re-stack-canary",
    "title": "Binary Stack Canary Check",
    "category": "Reverse Engineering",
    "difficulty": "Hard",
    "description": "Hands-on Reverse Engineering investigation: Audit ELF hardening mitigations (Full RELRO, Canary, NX, PIE). Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (checksec_report.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 450,
    "flag": "KALI3977{pie_and_canary_hardened}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique checksec_report.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Audit ELF hardening mitigations (Full RELRO, Canary, NX, PIE).",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Audit ELF hardening mitigations (Full RELRO, Canary, NX, PIE)"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Ghidra Software Reverse Engineering Framework Documentation",
    "referenceUrl": "https://wiki.debian.org/Hardening",
    "attachmentName": "checksec_report.txt",
    "attachmentContent": "# KALI3977 Reverse Engineering Investigation Template — Binary Stack Canary Check\n# File: checksec_report.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Audit ELF hardening mitigations (Full RELRO, Canary, NX, PIE)\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Binary Stack Canary Check (No Flag Embedded)",
    "unlockAfterSlug": "web-header-trust",
    "explanationAfterSolve": "Combining Full RELRO, stack canaries, NX, and PIE defeats baseline memory corruption chains."
  },
  {
    "slug": "re-xor-keycheck",
    "title": "Decompiled License Check Routine",
    "category": "Reverse Engineering",
    "difficulty": "Medium",
    "description": "Hands-on Reverse Engineering investigation: Reverse simple symmetric string obfuscation in binaries. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (license_check.c). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 300,
    "flag": "KALI3977{static_xor_reversed_cleanly}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique license_check.c artifact (decoy baseline rows are mixed in).",
      "Focus on: Reverse simple symmetric string obfuscation in binaries.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Reverse simple symmetric string obfuscation in binaries"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Ghidra Software Reverse Engineering Framework Documentation",
    "referenceUrl": "https://ghidra-sre.org/",
    "attachmentName": "license_check.c",
    "attachmentContent": "# KALI3977 Reverse Engineering Investigation Template — Decompiled License Check Routine\n# File: license_check.c (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Reverse simple symmetric string obfuscation in binaries\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Decompiled License Check Routine (No Flag Embedded)",
    "explanationAfterSolve": "Hardcoded XOR tables inside client binaries are quickly recovered statically."
  },
  {
    "slug": "re-sysv-abi-regs",
    "title": "x86_64 Calling Convention Trace",
    "category": "Reverse Engineering",
    "difficulty": "Easy",
    "description": "Hands-on Reverse Engineering investigation: Recognize System V AMD64 calling convention argument registers. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (call_trace.asm). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 200,
    "flag": "KALI3977{rdi_rsi_rdx_rcx_r8_r9}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique call_trace.asm artifact (decoy baseline rows are mixed in).",
      "Focus on: Recognize System V AMD64 calling convention argument registers.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Recognize System V AMD64 calling convention argument registers"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Ghidra Software Reverse Engineering Framework Documentation",
    "referenceUrl": "https://wiki.osdev.org/System_V_ABI",
    "attachmentName": "call_trace.asm",
    "attachmentContent": "# KALI3977 Reverse Engineering Investigation Template — x86_64 Calling Convention Trace\n# File: call_trace.asm (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Recognize System V AMD64 calling convention argument registers\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — x86_64 Calling Convention Trace (No Flag Embedded)",
    "explanationAfterSolve": "Linux x86_64 passes the first six integer arguments in RDI, RSI, RDX, RCX, R8, R9."
  },
  {
    "slug": "re-stripped-symbols",
    "title": "Stripped ELF Main Locator",
    "category": "Reverse Engineering",
    "difficulty": "Hard",
    "description": "Hands-on Reverse Engineering investigation: Locate main() in stripped Linux ELF binaries. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (entry_stub.asm). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 400,
    "flag": "KALI3977{start_calls_libc_start_main}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique entry_stub.asm artifact (decoy baseline rows are mixed in).",
      "Focus on: Locate main() in stripped Linux ELF binaries.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Locate main() in stripped Linux ELF binaries"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Ghidra Software Reverse Engineering Framework Documentation",
    "referenceUrl": "https://ghidra-sre.org/",
    "attachmentName": "entry_stub.asm",
    "attachmentContent": "# KALI3977 Reverse Engineering Investigation Template — Stripped ELF Main Locator\n# File: entry_stub.asm (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Locate main() in stripped Linux ELF binaries\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Stripped ELF Main Locator (No Flag Embedded)",
    "explanationAfterSolve": "_start always loads the address of main into RDI right before calling __libc_start_main."
  },
  {
    "slug": "pwn-asan-bounds",
    "title": "Stack Buffer Bounds Audit",
    "category": "Binary Exploitation",
    "difficulty": "Easy",
    "description": "Hands-on Binary Exploitation investigation: Eliminate unbounded strcpy/gets calls in C. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (overflow_patch.c). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 190,
    "flag": "KALI3977{replace_strcpy_with_snprintf}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique overflow_patch.c artifact (decoy baseline rows are mixed in).",
      "Focus on: Eliminate unbounded strcpy/gets calls in C.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Eliminate unbounded strcpy/gets calls in C"
    ],
    "relatedCourseSlug": "stage-4-programming-python-bash",
    "relatedBookTitle": "Hacking: The Art of Exploitation (2nd Edition) — Publisher Reference",
    "referenceUrl": "https://owasp.org/www-community/vulnerabilities/Buffer_Overflow",
    "attachmentName": "overflow_patch.c",
    "attachmentContent": "# KALI3977 Binary Exploitation Investigation Template — Stack Buffer Bounds Audit\n# File: overflow_patch.c (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Eliminate unbounded strcpy/gets calls in C\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Stack Buffer Bounds Audit (No Flag Embedded)",
    "explanationAfterSolve": "Always enforce explicit destination buffer sizes with snprintf/memcpy bounds validation."
  },
  {
    "slug": "pwn-canary-alignment",
    "title": "Canary Cookie Guard Layout",
    "category": "Binary Exploitation",
    "difficulty": "Medium",
    "description": "Hands-on Binary Exploitation investigation: Understand compiler stack canary placement. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (stack_frame.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 280,
    "flag": "KALI3977{stack_canary_guards_saved_rip}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique stack_frame.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Understand compiler stack canary placement.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Understand compiler stack canary placement"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Hacking: The Art of Exploitation (2nd Edition) — Publisher Reference",
    "referenceUrl": "https://wiki.debian.org/Hardening",
    "attachmentName": "stack_frame.txt",
    "attachmentContent": "# KALI3977 Binary Exploitation Investigation Template — Canary Cookie Guard Layout\n# File: stack_frame.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Understand compiler stack canary placement\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Canary Cookie Guard Layout (No Flag Embedded)",
    "explanationAfterSolve": "Linear buffer overflows must overwrite the canary before touching Saved RIP, triggering __stack_chk_fail."
  },
  {
    "slug": "pwn-format-string",
    "title": "Format String Pointer Leak",
    "category": "Binary Exploitation",
    "difficulty": "Hard",
    "description": "Hands-on Binary Exploitation investigation: Prevent %x/%n arbitrary reads and writes via constant format strings. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (fmt_audit.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 360,
    "flag": "KALI3977{never_pass_user_input_as_format}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique fmt_audit.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Prevent %x/%n arbitrary reads and writes via constant format strings.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Prevent %x/%n arbitrary reads and writes via constant format strings"
    ],
    "relatedCourseSlug": "stage-4-programming-python-bash",
    "relatedBookTitle": "Hacking: The Art of Exploitation (2nd Edition) — Publisher Reference",
    "referenceUrl": "https://owasp.org/www-community/attacks/Format_string_attack",
    "attachmentName": "fmt_audit.log",
    "attachmentContent": "# KALI3977 Binary Exploitation Investigation Template — Format String Pointer Leak\n# File: fmt_audit.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Prevent %x/%n arbitrary reads and writes via constant format strings\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Format String Pointer Leak (No Flag Embedded)",
    "explanationAfterSolve": "Compile C/C++ projects with -Wformat -Werror=format-security to catch format bugs at build time."
  },
  {
    "slug": "pwn-got-relro",
    "title": "Full RELRO GOT Protection",
    "category": "Binary Exploitation",
    "difficulty": "Research Level",
    "description": "Hands-on Binary Exploitation investigation: Harden GOT/PLT against pointer overwrite attacks. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (relro_map.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 480,
    "flag": "KALI3977{full_relro_makes_got_readonly}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique relro_map.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Harden GOT/PLT against pointer overwrite attacks.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Harden GOT/PLT against pointer overwrite attacks"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "The Rust Programming Language",
    "referenceUrl": "https://www.redhat.com/en/blog/hardening-elf-binaries-using-relocation-read-only-relro",
    "attachmentName": "relro_map.txt",
    "attachmentContent": "# KALI3977 Binary Exploitation Investigation Template — Full RELRO GOT Protection\n# File: relro_map.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Harden GOT/PLT against pointer overwrite attacks\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Full RELRO GOT Protection (No Flag Embedded)",
    "explanationAfterSolve": "Bind-now resolution allows the dynamic linker to mprotect GOT entries read-only before main() runs."
  },
  {
    "slug": "stego-png-trailing-eof",
    "title": "PNG IEND Trailing Metadata",
    "category": "Steganography",
    "difficulty": "Beginner",
    "description": "Hands-on Steganography investigation: Analyze PNG chunk headers (IHDR/IDAT/IEND). Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (png_chunks.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 140,
    "flag": "KALI3977{inspect_chunks_after_iend}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique png_chunks.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Analyze PNG chunk headers (IHDR/IDAT/IEND).",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Analyze PNG chunk headers (IHDR/IDAT/IEND)"
    ],
    "relatedCourseSlug": "stage-1-computer-fundamentals",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://www.w3.org/TR/PNG/",
    "attachmentName": "png_chunks.txt",
    "attachmentContent": "# KALI3977 Steganography Investigation Template — PNG IEND Trailing Metadata\n# File: png_chunks.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Analyze PNG chunk headers (IHDR/IDAT/IEND)\n#\n# Preview Structure:\n#   KALI3977 Media Forensics Report — PNG IEND Trailing Metadata (No Flag Embedded)",
    "explanationAfterSolve": "Image viewers stop parsing at IEND, allowing data appended past EOF to hide stealthily."
  },
  {
    "slug": "stego-whitespace-binary",
    "title": "Zero-Width Space Binary",
    "category": "Steganography",
    "difficulty": "Medium",
    "description": "Hands-on Steganography investigation: Recognize whitespace/LSB covert channel encodings. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (covert_lines.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{binary_lsb_decoded_cleanly}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique covert_lines.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Recognize whitespace/LSB covert channel encodings.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Recognize whitespace/LSB covert channel encodings"
    ],
    "relatedCourseSlug": "stage-1-computer-fundamentals",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://gchq.github.io/CyberChef/",
    "attachmentName": "covert_lines.txt",
    "attachmentContent": "# KALI3977 Steganography Investigation Template — Zero-Width Space Binary\n# File: covert_lines.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Recognize whitespace/LSB covert channel encodings\n#\n# Preview Structure:\n#   KALI3977 Media Forensics Report — Zero-Width Space Binary (No Flag Embedded)",
    "explanationAfterSolve": "8-bit ASCII bitstreams hidden across LSB pixel channels or whitespace are recovered bit-by-bit."
  },
  {
    "slug": "stego-exif-gps-strip",
    "title": "EXIF Privacy Scrubbing",
    "category": "Steganography",
    "difficulty": "Easy",
    "description": "Hands-on Steganography investigation: Strip sensitive EXIF/GPS metadata on user photo uploads. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (exif_report.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 170,
    "flag": "KALI3977{scrub_exif_before_publishing}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique exif_report.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Strip sensitive EXIF/GPS metadata on user photo uploads.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Strip sensitive EXIF/GPS metadata on user photo uploads"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://exiftool.org/",
    "attachmentName": "exif_report.txt",
    "attachmentContent": "# KALI3977 Steganography Investigation Template — EXIF Privacy Scrubbing\n# File: exif_report.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Strip sensitive EXIF/GPS metadata on user photo uploads\n#\n# Preview Structure:\n#   KALI3977 Media Forensics Report — EXIF Privacy Scrubbing (No Flag Embedded)",
    "explanationAfterSolve": "Always re-encode uploaded images server-side to strip hidden EXIF coordinates and comments."
  },
  {
    "slug": "stego-polyglot-zip",
    "title": "Polyglot JPEG+ZIP Signature",
    "category": "Steganography",
    "difficulty": "Hard",
    "description": "Hands-on Steganography investigation: Defeat file-type polyglots by server-side image transcoding. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (polyglot_scan.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 340,
    "flag": "KALI3977{reencode_uploads_to_kill_polyglots}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique polyglot_scan.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Defeat file-type polyglots by server-side image transcoding.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Defeat file-type polyglots by server-side image transcoding"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html",
    "attachmentName": "polyglot_scan.txt",
    "attachmentContent": "# KALI3977 Steganography Investigation Template — Polyglot JPEG+ZIP Signature\n# File: polyglot_scan.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Defeat file-type polyglots by server-side image transcoding\n#\n# Preview Structure:\n#   KALI3977 Media Forensics Report — Polyglot JPEG+ZIP Signature (No Flag Embedded)",
    "explanationAfterSolve": "Checking only magic headers is bypassable; transcode images and isolate uploads on dedicated origins."
  },
  {
    "slug": "linux-suid-enumeration",
    "title": "SUID Permission Audit",
    "category": "Linux",
    "difficulty": "Beginner",
    "description": "Hands-on Linux investigation: Audit SUID/SGID binaries and drop unnecessary elevated bits. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (suid_find.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 150,
    "flag": "KALI3977{drop_unnecessary_suid_bits}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique suid_find.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Audit SUID/SGID binaries and drop unnecessary elevated bits.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Audit SUID/SGID binaries and drop unnecessary elevated bits"
    ],
    "relatedCourseSlug": "stage-2-os-foundations",
    "relatedBookTitle": "The Linux Command Line (Internet Edition)",
    "referenceUrl": "https://linuxcommand.org/tlcl.php",
    "attachmentName": "suid_find.log",
    "attachmentContent": "# KALI3977 Linux Investigation Template — SUID Permission Audit\n# File: suid_find.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Audit SUID/SGID binaries and drop unnecessary elevated bits\n#\n# Preview Structure:\n#   KALI3977 Linux Security Audit — SUID Permission Audit (No Flag Embedded)",
    "explanationAfterSolve": "Custom SUID root scripts or helpers without path sanitization risk privilege escalation."
  },
  {
    "slug": "linux-capabilities-setuid",
    "title": "File Capability Escalation Risk",
    "category": "Linux",
    "difficulty": "Medium",
    "description": "Hands-on Linux investigation: Recognize privilege impact of Linux capabilities. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (getcap_out.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 250,
    "flag": "KALI3977{audit_cap_setuid_on_interpreters}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique getcap_out.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Recognize privilege impact of Linux capabilities.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Recognize privilege impact of Linux capabilities"
    ],
    "relatedCourseSlug": "stage-2-os-foundations",
    "relatedBookTitle": "The Linux Command Line (Internet Edition)",
    "referenceUrl": "https://man7.org/linux/man-pages/man7/capabilities.7.html",
    "attachmentName": "getcap_out.txt",
    "attachmentContent": "# KALI3977 Linux Investigation Template — File Capability Escalation Risk\n# File: getcap_out.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Recognize privilege impact of Linux capabilities\n#\n# Preview Structure:\n#   KALI3977 Linux Security Audit — File Capability Escalation Risk (No Flag Embedded)",
    "explanationAfterSolve": "Never assign cap_setuid or cap_dac_override to Python, Perl, or shell interpreters."
  },
  {
    "slug": "linux-systemd-sandboxing",
    "title": "Hardening Systemd Service Units",
    "category": "Linux",
    "difficulty": "Easy",
    "description": "Hands-on Linux investigation: Apply systemd isolation directives. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (telemetry.service). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 180,
    "flag": "KALI3977{no_new_privileges_protect_system}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique telemetry.service artifact (decoy baseline rows are mixed in).",
      "Focus on: Apply systemd isolation directives.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Apply systemd isolation directives"
    ],
    "relatedCourseSlug": "stage-2-os-foundations",
    "relatedBookTitle": "GNU Bash Reference Manual",
    "referenceUrl": "https://www.freedesktop.org/software/systemd/man/systemd.exec.html",
    "attachmentName": "telemetry.service",
    "attachmentContent": "# KALI3977 Linux Investigation Template — Hardening Systemd Service Units\n# File: telemetry.service (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Apply systemd isolation directives\n#\n# Preview Structure:\n#   KALI3977 Linux Security Audit — Hardening Systemd Service Units (No Flag Embedded)",
    "explanationAfterSolve": "systemd unit sandboxing confines service compromises before they escalate."
  },
  {
    "slug": "linux-cgroup-escape-check",
    "title": "Namespace Isolation Boundary",
    "category": "Linux",
    "difficulty": "Hard",
    "description": "Hands-on Linux investigation: Drop container capabilities and avoid --privileged. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (proc_caps.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 350,
    "flag": "KALI3977{never_run_privileged_containers}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique proc_caps.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Drop container capabilities and avoid --privileged.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Drop container capabilities and avoid --privileged"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "Kubernetes Official Security & Pod Isolation Documentation",
    "referenceUrl": "https://kubernetes.io/docs/concepts/security/pod-security-standards/",
    "attachmentName": "proc_caps.txt",
    "attachmentContent": "# KALI3977 Linux Investigation Template — Namespace Isolation Boundary\n# File: proc_caps.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Drop container capabilities and avoid --privileged\n#\n# Preview Structure:\n#   KALI3977 Linux Security Audit — Namespace Isolation Boundary (No Flag Embedded)",
    "explanationAfterSolve": "Always drop ALL capabilities and avoid --privileged or host PID/IPC namespaces."
  },
  {
    "slug": "win-event-4625-bruteforce",
    "title": "Event 4625 Brute Force Triage",
    "category": "Windows",
    "difficulty": "Beginner",
    "description": "Hands-on Windows investigation: Distinguish Windows logon failure status codes. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (evtx_4625.xml). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 150,
    "flag": "KALI3977{monitor_event_4625_lockouts}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique evtx_4625.xml artifact (decoy baseline rows are mixed in).",
      "Focus on: Distinguish Windows logon failure status codes.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Distinguish Windows logon failure status codes"
    ],
    "relatedCourseSlug": "stage-2-windows-ad-internals",
    "relatedBookTitle": "Microsoft Learn: Windows Security Auditing & Event Monitoring",
    "referenceUrl": "https://learn.microsoft.com/en-us/windows/security/threat-protection/auditing/event-4625",
    "attachmentName": "evtx_4625.xml",
    "attachmentContent": "# KALI3977 Windows Investigation Template — Event 4625 Brute Force Triage\n# File: evtx_4625.xml (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Distinguish Windows logon failure status codes\n#\n# Preview Structure:\n#   KALI3977 Windows/AD Telemetry — Event 4625 Brute Force Triage (No Flag Embedded)",
    "explanationAfterSolve": "High-rate Event 4625 spikes with LogonType 3 indicate network SMB/WinRM password spraying."
  },
  {
    "slug": "win-powershell-4104",
    "title": "Decoded PowerShell ScriptBlock",
    "category": "Windows",
    "difficulty": "Easy",
    "description": "Hands-on Windows investigation: Decode PowerShell -EncodedCommand telemetry safely. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (ps_4104.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 200,
    "flag": "KALI3977{scriptblock_logging_4104_wins}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique ps_4104.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Decode PowerShell -EncodedCommand telemetry safely.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Decode PowerShell -EncodedCommand telemetry safely"
    ],
    "relatedCourseSlug": "stage-2-windows-ad-internals",
    "relatedBookTitle": "Microsoft Learn: Windows Security Auditing & Event Monitoring",
    "referenceUrl": "https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_logging",
    "attachmentName": "ps_4104.log",
    "attachmentContent": "# KALI3977 Windows Investigation Template — Decoded PowerShell ScriptBlock\n# File: ps_4104.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Decode PowerShell -EncodedCommand telemetry safely\n#\n# Preview Structure:\n#   KALI3977 Windows/AD Telemetry — Decoded PowerShell ScriptBlock (No Flag Embedded)",
    "explanationAfterSolve": "Script Block Logging logs de-obfuscated command blocks directly even when -EncodedCommand is passed."
  },
  {
    "slug": "win-unquoted-service-path",
    "title": "Unquoted Service Path Fix",
    "category": "Windows",
    "difficulty": "Medium",
    "description": "Hands-on Windows investigation: Identify and quote Windows service BinaryPathName strings. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (sc_qc_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{always_quote_windows_service_paths}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique sc_qc_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Identify and quote Windows service BinaryPathName strings.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Identify and quote Windows service BinaryPathName strings"
    ],
    "relatedCourseSlug": "stage-2-windows-ad-internals",
    "relatedBookTitle": "Microsoft Learn: Windows Security Auditing & Event Monitoring",
    "referenceUrl": "https://cwe.mitre.org/data/definitions/428.html",
    "attachmentName": "sc_qc_audit.txt",
    "attachmentContent": "# KALI3977 Windows Investigation Template — Unquoted Service Path Fix\n# File: sc_qc_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Identify and quote Windows service BinaryPathName strings\n#\n# Preview Structure:\n#   KALI3977 Windows/AD Telemetry — Unquoted Service Path Fix (No Flag Embedded)",
    "explanationAfterSolve": "Unquoted service paths with spaces search C:\\Program.exe first if permissions allow."
  },
  {
    "slug": "win-kerberoast-rc4",
    "title": "Kerberos RC4 Downgrade Alert",
    "category": "Windows",
    "difficulty": "Hard",
    "description": "Hands-on Windows investigation: Detect Event ID 4769 RC4-HMAC Kerberoasting attempts. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (event_4769.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 360,
    "flag": "KALI3977{enforce_aes256_kerberos_gmsa}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique event_4769.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Detect Event ID 4769 RC4-HMAC Kerberoasting attempts.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Detect Event ID 4769 RC4-HMAC Kerberoasting attempts"
    ],
    "relatedCourseSlug": "stage-2-windows-ad-internals",
    "relatedBookTitle": "MITRE ATT&CK Design & Threat-Informed Defense Philosophy",
    "referenceUrl": "https://attack.mitre.org/techniques/T1558/003/",
    "attachmentName": "event_4769.json",
    "attachmentContent": "{\n  \"challenge\": \"win-kerberoast-rc4\",\n  \"title\": \"Kerberos RC4 Downgrade Alert\",\n  \"category\": \"Windows\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Detect Event ID 4769 RC4-HMAC Kerberoasting attempts\"\n  ]\n}",
    "explanationAfterSolve": "Monitoring Event ID 4769 for 0x17 RC4 tickets catches Kerberoasting while gMSAs rotate 120-char keys automatically."
  },
  {
    "slug": "net-dns-tunnel-txt",
    "title": "DNS TXT Tunnel Exfiltration",
    "category": "Networking",
    "difficulty": "Medium",
    "description": "Hands-on Networking investigation: Spot covert DNS TXT tunneling by query length and label entropy. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (dns_tunnel.csv). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{dns_txt_entropy_detected}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique dns_tunnel.csv artifact (decoy baseline rows are mixed in).",
      "Focus on: Spot covert DNS TXT tunneling by query length and label entropy.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Spot covert DNS TXT tunneling by query length and label entropy"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://www.wireshark.org/docs/wsug_html_chunked/",
    "attachmentName": "dns_tunnel.csv",
    "attachmentContent": "# KALI3977 Networking Investigation Template — DNS TXT Tunnel Exfiltration\n# File: dns_tunnel.csv (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Spot covert DNS TXT tunneling by query length and label entropy\n#\n# Preview Structure:\n#   KALI3977 Network Telemetry — DNS TXT Tunnel Exfiltration (No Flag Embedded)",
    "explanationAfterSolve": "DNS firewalls flag unusually long subdomain labels and anomalous TXT query volumes."
  },
  {
    "slug": "net-tls-sni-audit",
    "title": "TLS ClientHello SNI Inspection",
    "category": "Networking",
    "difficulty": "Easy",
    "description": "Hands-on Networking investigation: Identify TLS versions and cipher suites in handshake captures. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (tls_sni.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 180,
    "flag": "KALI3977{enforce_tls13_pfs_ciphers}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique tls_sni.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Identify TLS versions and cipher suites in handshake captures.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Identify TLS versions and cipher suites in handshake captures"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc8446",
    "attachmentName": "tls_sni.log",
    "attachmentContent": "# KALI3977 Networking Investigation Template — TLS ClientHello SNI Inspection\n# File: tls_sni.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Identify TLS versions and cipher suites in handshake captures\n#\n# Preview Structure:\n#   KALI3977 Network Telemetry — TLS ClientHello SNI Inspection (No Flag Embedded)",
    "explanationAfterSolve": "Disable TLS 1.0/1.1 and RC4; require TLS 1.2+ with AEAD + ECDHE ciphers."
  },
  {
    "slug": "net-arp-spoof-detect",
    "title": "Gratuitous ARP Gateway Conflict",
    "category": "Networking",
    "difficulty": "Medium",
    "description": "Hands-on Networking investigation: Mitigate LAN ARP spoofing with Dynamic ARP Inspection. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (arp_watch.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 240,
    "flag": "KALI3977{enable_dai_dhcp_snooping}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique arp_watch.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Mitigate LAN ARP spoofing with Dynamic ARP Inspection.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Mitigate LAN ARP spoofing with Dynamic ARP Inspection"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc826",
    "attachmentName": "arp_watch.log",
    "attachmentContent": "# KALI3977 Networking Investigation Template — Gratuitous ARP Gateway Conflict\n# File: arp_watch.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Mitigate LAN ARP spoofing with Dynamic ARP Inspection\n#\n# Preview Structure:\n#   KALI3977 Network Telemetry — Gratuitous ARP Gateway Conflict (No Flag Embedded)",
    "explanationAfterSolve": "Switch port security with DHCP Snooping + Dynamic ARP Inspection (DAI) drops forged ARP replies."
  },
  {
    "slug": "net-cidr-acl-boundary",
    "title": "Permissive Firewall CIDR Rule",
    "category": "Networking",
    "difficulty": "Beginner",
    "description": "Hands-on Networking investigation: Verify least-privilege ingress CIDR rules on database ports. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (iptables_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 130,
    "flag": "KALI3977{restrict_db_ports_to_vpc_cidr}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique iptables_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Verify least-privilege ingress CIDR rules on database ports.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Verify least-privilege ingress CIDR rules on database ports"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://netfilter.org/documentation/",
    "attachmentName": "iptables_audit.txt",
    "attachmentContent": "# KALI3977 Networking Investigation Template — Permissive Firewall CIDR Rule\n# File: iptables_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Verify least-privilege ingress CIDR rules on database ports\n#\n# Preview Structure:\n#   KALI3977 Network Telemetry — Permissive Firewall CIDR Rule (No Flag Embedded)",
    "explanationAfterSolve": "Databases must accept connections strictly from private application subnets over TLS."
  },
  {
    "slug": "mal-yara-rule-authoring",
    "title": "YARA Packer Rule Triage",
    "category": "Malware Analysis",
    "difficulty": "Medium",
    "description": "Hands-on Malware Analysis investigation: Read and write hex-pattern YARA detection signatures. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (yara_match.yar). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{yara_detects_custom_loaders}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique yara_match.yar artifact (decoy baseline rows are mixed in).",
      "Focus on: Read and write hex-pattern YARA detection signatures.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Read and write hex-pattern YARA detection signatures"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Practical Malware Analysis — Publisher Reference",
    "referenceUrl": "https://yara.readthedocs.io/",
    "attachmentName": "yara_match.yar",
    "attachmentContent": "# KALI3977 Malware Analysis Investigation Template — YARA Packer Rule Triage\n# File: yara_match.yar (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Read and write hex-pattern YARA detection signatures\n#\n# Preview Structure:\n#   KALI3977 Static & Behavioral Malware Triage — YARA Packer Rule Triage (No Flag Embedded)",
    "explanationAfterSolve": "YARA rules express fast byte-sequence, string, and PE/ELF structural heuristics for SOC scanners."
  },
  {
    "slug": "mal-entropy-section-spike",
    "title": "High-Entropy Packer Detection",
    "category": "Malware Analysis",
    "difficulty": "Hard",
    "description": "Hands-on Malware Analysis investigation: Detect encrypted/packed sections using Shannon entropy. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (pe_entropy.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 360,
    "flag": "KALI3977{entropy_796_indicates_packed}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique pe_entropy.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Detect encrypted/packed sections using Shannon entropy.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Detect encrypted/packed sections using Shannon entropy"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Practical Malware Analysis — Publisher Reference",
    "referenceUrl": "https://yara.readthedocs.io/",
    "attachmentName": "pe_entropy.txt",
    "attachmentContent": "# KALI3977 Malware Analysis Investigation Template — High-Entropy Packer Detection\n# File: pe_entropy.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Detect encrypted/packed sections using Shannon entropy\n#\n# Preview Structure:\n#   KALI3977 Static & Behavioral Malware Triage — High-Entropy Packer Detection (No Flag Embedded)",
    "explanationAfterSolve": "Shannon entropy approaching 8.0 bits/byte signals compressed or encrypted payloads inside binaries."
  },
  {
    "slug": "mal-sandbox-anti-vm",
    "title": "Anti-Analysis Sleep Bypass",
    "category": "Malware Analysis",
    "difficulty": "Expert",
    "description": "Hands-on Malware Analysis investigation: Identify time-stalling sandbox evasion techniques. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (sandbox_trace.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 420,
    "flag": "KALI3977{hook_sleep_timers_in_sandbox}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique sandbox_trace.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Identify time-stalling sandbox evasion techniques.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Identify time-stalling sandbox evasion techniques"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Practical Malware Analysis — Publisher Reference",
    "referenceUrl": "https://attack.mitre.org/techniques/T1497/003/",
    "attachmentName": "sandbox_trace.log",
    "attachmentContent": "# KALI3977 Malware Analysis Investigation Template — Anti-Analysis Sleep Bypass\n# File: sandbox_trace.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Identify time-stalling sandbox evasion techniques\n#\n# Preview Structure:\n#   KALI3977 Static & Behavioral Malware Triage — Anti-Analysis Sleep Bypass (No Flag Embedded)",
    "explanationAfterSolve": "Dynamic sandboxes hook Sleep/WaitForSingleObject timers to neutralize time-based sandbox evasion."
  },
  {
    "slug": "mal-pe-import-iat",
    "title": "Suspicious Import Address Table",
    "category": "Malware Analysis",
    "difficulty": "Easy",
    "description": "Hands-on Malware Analysis investigation: Identify classic process-injection Win32 API import triplets. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (iat_imports.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 190,
    "flag": "KALI3977{triage_process_injection_iat}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique iat_imports.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Identify classic process-injection Win32 API import triplets.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Identify classic process-injection Win32 API import triplets"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Practical Malware Analysis — Publisher Reference",
    "referenceUrl": "https://attack.mitre.org/techniques/T1055/",
    "attachmentName": "iat_imports.txt",
    "attachmentContent": "# KALI3977 Malware Analysis Investigation Template — Suspicious Import Address Table\n# File: iat_imports.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Identify classic process-injection Win32 API import triplets\n#\n# Preview Structure:\n#   KALI3977 Static & Behavioral Malware Triage — Suspicious Import Address Table (No Flag Embedded)",
    "explanationAfterSolve": "Inspecting Import Address Tables flags remote memory allocation and injection capabilities statically."
  },
  {
    "slug": "api-bola-tenant-leak",
    "title": "Multi-Tenant Invoice BOLA",
    "category": "API Security",
    "difficulty": "Easy",
    "description": "Hands-on API Security investigation: Remediate OWASP API1 Broken Object Level Authorization. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (bola_review.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 180,
    "flag": "KALI3977{enforce_object_ownership_on_api}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique bola_review.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Remediate OWASP API1 Broken Object Level Authorization.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Remediate OWASP API1 Broken Object Level Authorization"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/",
    "attachmentName": "bola_review.json",
    "attachmentContent": "{\n  \"challenge\": \"api-bola-tenant-leak\",\n  \"title\": \"Multi-Tenant Invoice BOLA\",\n  \"category\": \"API Security\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Remediate OWASP API1 Broken Object Level Authorization\"\n  ]\n}",
    "explanationAfterSolve": "Always scope database queries by the authenticated principal ID on the server."
  },
  {
    "slug": "api-jwt-alg-none",
    "title": "JWT Algorithm Verification Defect",
    "category": "API Security",
    "difficulty": "Medium",
    "description": "Hands-on API Security investigation: Pin allowed JWT verification algorithms explicitly server-side. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (jwt_sample.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 250,
    "flag": "KALI3977{pin_jwt_algorithms_server_side}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique jwt_sample.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Pin allowed JWT verification algorithms explicitly server-side.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Pin allowed JWT verification algorithms explicitly server-side"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc8725",
    "attachmentName": "jwt_sample.txt",
    "attachmentContent": "# KALI3977 API Security Investigation Template — JWT Algorithm Verification Defect\n# File: jwt_sample.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Pin allowed JWT verification algorithms explicitly server-side\n#\n# Preview Structure:\n#   {",
    "explanationAfterSolve": "Always pass an explicit algorithms allowlist (e.g., [\"RS256\"]) to JWT verifiers and reject alg=none."
  },
  {
    "slug": "api-mass-assignment",
    "title": "Mass Assignment Role Escalation",
    "category": "API Security",
    "difficulty": "Medium",
    "description": "Hands-on API Security investigation: Prevent API3 Broken Object Property Level Authorization. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (profile_patch.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 240,
    "flag": "KALI3977{allowlist_mutable_dto_fields}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique profile_patch.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Prevent API3 Broken Object Property Level Authorization.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Prevent API3 Broken Object Property Level Authorization"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/",
    "attachmentName": "profile_patch.json",
    "attachmentContent": "{\n  \"challenge\": \"api-mass-assignment\",\n  \"title\": \"Mass Assignment Role Escalation\",\n  \"category\": \"API Security\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Prevent API3 Broken Object Property Level Authorization\"\n  ]\n}",
    "explanationAfterSolve": "Explicitly destructure allowed profile fields server-side; never spread req.body into DB updates."
  },
  {
    "slug": "api-rate-limit-bypass",
    "title": "OTP Brute-Force Rate Limit Gap",
    "category": "API Security",
    "difficulty": "Easy",
    "description": "Hands-on API Security investigation: Rate-limit authentication & MFA per account ID as well as IP. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (otp_audit.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 170,
    "flag": "KALI3977{rate_limit_by_account_and_ip}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique otp_audit.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Rate-limit authentication & MFA per account ID as well as IP.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Rate-limit authentication & MFA per account ID as well as IP"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/",
    "attachmentName": "otp_audit.log",
    "attachmentContent": "# KALI3977 API Security Investigation Template — OTP Brute-Force Rate Limit Gap\n# File: otp_audit.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Rate-limit authentication & MFA per account ID as well as IP\n#\n# Preview Structure:\n#   {",
    "explanationAfterSolve": "Account-scoped throttling and exponential backoff defeat distributed or header-spoofed OTP brute force."
  },
  {
    "slug": "cloud-iam-wildcard",
    "title": "IAM Wildcard PassRole Audit",
    "category": "Cloud Security",
    "difficulty": "Medium",
    "description": "Hands-on Cloud Security investigation: Restrict iam:PassRole to explicit ARN conditions. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (iam_policy.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{scope_iam_passrole_resources}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique iam_policy.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Restrict iam:PassRole to explicit ARN conditions.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Restrict iam:PassRole to explicit ARN conditions"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "Kubernetes Official Security & Pod Isolation Documentation",
    "referenceUrl": "https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html",
    "attachmentName": "iam_policy.json",
    "attachmentContent": "{\n  \"challenge\": \"cloud-iam-wildcard\",\n  \"title\": \"IAM Wildcard PassRole Audit\",\n  \"category\": \"Cloud Security\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Restrict iam:PassRole to explicit ARN conditions\"\n  ]\n}",
    "explanationAfterSolve": "Always scope Action and Resource ARNs tightly in cloud IAM policies."
  },
  {
    "slug": "cloud-k8s-rbac-secret",
    "title": "Kubernetes ClusterRole Secret Exposure",
    "category": "Cloud Security",
    "difficulty": "Hard",
    "description": "Hands-on Cloud Security investigation: Prefer namespace Role over ClusterRole for CI runners. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (k8s_rbac.yaml). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 340,
    "flag": "KALI3977{namespace_scope_k8s_roles}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique k8s_rbac.yaml artifact (decoy baseline rows are mixed in).",
      "Focus on: Prefer namespace Role over ClusterRole for CI runners.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Prefer namespace Role over ClusterRole for CI runners"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "Kubernetes Official Security & Pod Isolation Documentation",
    "referenceUrl": "https://kubernetes.io/docs/reference/access-authn-authz/rbac/",
    "attachmentName": "k8s_rbac.yaml",
    "attachmentContent": "# KALI3977 Cloud Security Investigation Template — Kubernetes ClusterRole Secret Exposure\n# File: k8s_rbac.yaml (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Prefer namespace Role over ClusterRole for CI runners\n#\n# Preview Structure:\n#   {",
    "explanationAfterSolve": "Namespace-scoped Roles with resourceNames prevent lateral secret harvesting across clusters."
  },
  {
    "slug": "cloud-s3-public-acl",
    "title": "Cloud Storage Public Bucket Audit",
    "category": "Cloud Security",
    "difficulty": "Beginner",
    "description": "Hands-on Cloud Security investigation: Enforce Block Public Access at cloud account level. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (bucket_audit.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 140,
    "flag": "KALI3977{enable_block_public_access}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique bucket_audit.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Enforce Block Public Access at cloud account level.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Enforce Block Public Access at cloud account level"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "NIST Cybersecurity Framework (CSF) 2.0",
    "referenceUrl": "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final",
    "attachmentName": "bucket_audit.json",
    "attachmentContent": "{\n  \"challenge\": \"cloud-s3-public-acl\",\n  \"title\": \"Cloud Storage Public Bucket Audit\",\n  \"category\": \"Cloud Security\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Enforce Block Public Access at cloud account level\"\n  ]\n}",
    "explanationAfterSolve": "Account-wide Block Public Access overrides accidental public ACLs or bucket policies."
  },
  {
    "slug": "cloud-imdsv1-enforce",
    "title": "Metadata Service IMDSv2 Migration",
    "category": "Cloud Security",
    "difficulty": "Medium",
    "description": "Hands-on Cloud Security investigation: Require IMDSv2 PUT session headers on cloud VMs. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (imds_check.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 280,
    "flag": "KALI3977{require_imdsv2_session_tokens}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique imds_check.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Require IMDSv2 PUT session headers on cloud VMs.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Require IMDSv2 PUT session headers on cloud VMs"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "Kubernetes Official Security & Pod Isolation Documentation",
    "referenceUrl": "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html",
    "attachmentName": "imds_check.txt",
    "attachmentContent": "# KALI3977 Cloud Security Investigation Template — Metadata Service IMDSv2 Migration\n# File: imds_check.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Require IMDSv2 PUT session headers on cloud VMs\n#\n# Preview Structure:\n#   {",
    "explanationAfterSolve": "IMDSv2 requires PUT + custom header X-aws-ec2-metadata-token, mitigating plain GET SSRF."
  },
  {
    "slug": "misc-base32-layer",
    "title": "Nested Encoding Peeler",
    "category": "Miscellaneous",
    "difficulty": "Beginner",
    "description": "Hands-on Miscellaneous investigation: Distinguish layered data encodings cleanly. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (nested_backup.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 130,
    "flag": "KALI3977{peel_base64_then_hex}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique nested_backup.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Distinguish layered data encodings cleanly.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Distinguish layered data encodings cleanly"
    ],
    "relatedCourseSlug": "stage-1-computer-fundamentals",
    "relatedBookTitle": "The Linux Command Line (Internet Edition)",
    "referenceUrl": "https://gchq.github.io/CyberChef/",
    "attachmentName": "nested_backup.txt",
    "attachmentContent": "# KALI3977 Miscellaneous Investigation Template — Nested Encoding Peeler\n# File: nested_backup.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Distinguish layered data encodings cleanly\n#\n# Preview Structure:\n#   KALI3977 Security Engineering Audit — Nested Encoding Peeler (No Flag Embedded)",
    "explanationAfterSolve": "Recognizing Base64 (`=` padding, A-Za-z0-9+/) vs Hex (`0-9a-f`) speeds up triage."
  },
  {
    "slug": "misc-llm-prompt-fence",
    "title": "Prompt Injection Isolation Audit",
    "category": "Miscellaneous",
    "difficulty": "Hard",
    "description": "Hands-on Miscellaneous investigation: Prevent OWASP LLM01 Prompt Injection & LLM08 Excessive Agency. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (llm_gateway_audit.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 340,
    "flag": "KALI3977{never_grant_untrusted_llm_tool_exec}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique llm_gateway_audit.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Prevent OWASP LLM01 Prompt Injection & LLM08 Excessive Agency.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Prevent OWASP LLM01 Prompt Injection & LLM08 Excessive Agency"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://owasp.org/www-project-top-10-for-large-language-model-applications/",
    "attachmentName": "llm_gateway_audit.log",
    "attachmentContent": "# KALI3977 Miscellaneous Investigation Template — Prompt Injection Isolation Audit\n# File: llm_gateway_audit.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Prevent OWASP LLM01 Prompt Injection & LLM08 Excessive Agency\n#\n# Preview Structure:\n#   KALI3977 Security Engineering Audit — Prompt Injection Isolation Audit (No Flag Embedded)",
    "explanationAfterSolve": "Treat untrusted LLM context as adversarial data and gate all sensitive actions via deterministic server RBAC."
  },
  {
    "slug": "misc-research-sidechannel",
    "title": "Constant-Time Timing Lab",
    "category": "Miscellaneous",
    "difficulty": "Research Level",
    "description": "Hands-on Miscellaneous investigation: Eliminate branch-dependent timing side channels in security verifiers. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (timing_bench.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 500,
    "flag": "KALI3977{constant_time_defeats_timing_oracles}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique timing_bench.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Eliminate branch-dependent timing side channels in security verifiers.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Eliminate branch-dependent timing side channels in security verifiers"
    ],
    "relatedCourseSlug": "stage-8-research-kernel-pqc",
    "relatedBookTitle": "A Graduate Course in Applied Cryptography",
    "referenceUrl": "https://toc.cryptobook.us/",
    "attachmentName": "timing_bench.json",
    "attachmentContent": "{\n  \"challenge\": \"misc-research-sidechannel\",\n  \"title\": \"Constant-Time Timing Lab\",\n  \"category\": \"Miscellaneous\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Eliminate branch-dependent timing side channels in security verifiers\"\n  ]\n}",
    "explanationAfterSolve": "Constant-time XOR accumulation evaluates all bytes regardless of where mismatches occur."
  },
  {
    "slug": "web-dom-xss-sink",
    "title": "DOM innerHTML Sink Audit",
    "category": "Web Exploitation",
    "difficulty": "Easy",
    "description": "Hands-on Web Exploitation investigation: Eliminate dangerous DOM XSS sinks in frontend TypeScript. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (dom_audit.js). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 180,
    "flag": "KALI3977{use_textcontent_instead_of_innerhtml}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique dom_audit.js artifact (decoy baseline rows are mixed in).",
      "Focus on: Eliminate dangerous DOM XSS sinks in frontend TypeScript.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Eliminate dangerous DOM XSS sinks in frontend TypeScript"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://owasp.org/www-community/attacks/DOM_Based_XSS",
    "attachmentName": "dom_audit.js",
    "attachmentContent": "# KALI3977 Web Exploitation Investigation Template — DOM innerHTML Sink Audit\n# File: dom_audit.js (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Eliminate dangerous DOM XSS sinks in frontend TypeScript\n#\n# Preview Structure:\n#   KALI3977 Web Investigation Trace — DOM innerHTML Sink Audit (No Flag Embedded)",
    "explanationAfterSolve": "React JSX escaping and textContent prevent untrusted strings from executing HTML or JS."
  },
  {
    "slug": "crypto-hmac-length-ext",
    "title": "HMAC vs Naive Hash-Concat",
    "category": "Cryptography",
    "difficulty": "Hard",
    "description": "Hands-on Cryptography investigation: Understand Merkle-Damgard length extension vs HMAC construction. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (mac_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 360,
    "flag": "KALI3977{prefer_hmac_over_naive_sha_concat}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique mac_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Understand Merkle-Damgard length extension vs HMAC construction.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Understand Merkle-Damgard length extension vs HMAC construction"
    ],
    "relatedCourseSlug": "stage-5-cybersecurity-fundamentals",
    "relatedBookTitle": "A Graduate Course in Applied Cryptography",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc2104",
    "attachmentName": "mac_audit.txt",
    "attachmentContent": "# KALI3977 Cryptography Investigation Template — HMAC vs Naive Hash-Concat\n# File: mac_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Understand Merkle-Damgard length extension vs HMAC construction\n#\n# Preview Structure:\n#   KALI3977 Cryptographic Configuration Audit — HMAC vs Naive Hash-Concat (No Flag Embedded)",
    "explanationAfterSolve": "HMAC inner/outer key padding blocks Merkle-Damgard length-extension forgery."
  },
  {
    "slug": "dfir-sqlite-wal",
    "title": "SQLite WAL Recovery Artifact",
    "category": "Digital Forensics",
    "difficulty": "Medium",
    "description": "Hands-on Digital Forensics investigation: Include -wal and -shm companion files during SQLite forensics. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (wal_strings.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{check_sqlite_wal_for_deleted_rows}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique wal_strings.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Include -wal and -shm companion files during SQLite forensics.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Include -wal and -shm companion files during SQLite forensics"
    ],
    "relatedCourseSlug": "stage-7-blue-team-soc-dfir",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://www.sqlite.org/wal.html",
    "attachmentName": "wal_strings.txt",
    "attachmentContent": "# KALI3977 Digital Forensics Investigation Template — SQLite WAL Recovery Artifact\n# File: wal_strings.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Include -wal and -shm companion files during SQLite forensics\n#\n# Preview Structure:\n#   KALI3977 Forensic Evidence Extract — SQLite WAL Recovery Artifact (No Flag Embedded)",
    "explanationAfterSolve": "Deleting rows or closing apps often leaves prior frames inside the SQLite -wal file until checkpointed."
  },
  {
    "slug": "osint-asn-whois",
    "title": "ASN Prefix Ownership Pivot",
    "category": "OSINT",
    "difficulty": "Medium",
    "description": "Hands-on OSINT investigation: Pivot suspicious IP indicators across BGP/ASN telemetry. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (asn_report.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 240,
    "flag": "KALI3977{correlate_asn_prefixes_in_soc}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique asn_report.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Pivot suspicious IP indicators across BGP/ASN telemetry.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Pivot suspicious IP indicators across BGP/ASN telemetry"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "MITRE ATT&CK Design & Threat-Informed Defense Philosophy",
    "referenceUrl": "https://www.arin.net/resources/registry/whois/",
    "attachmentName": "asn_report.json",
    "attachmentContent": "{\n  \"challenge\": \"osint-asn-whois\",\n  \"title\": \"ASN Prefix Ownership Pivot\",\n  \"category\": \"OSINT\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Pivot suspicious IP indicators across BGP/ASN telemetry\"\n  ]\n}",
    "explanationAfterSolve": "Grouping alerts by ASN and CIDR prefix highlights coordinated infrastructure."
  },
  {
    "slug": "linux-auditd-execve",
    "title": "Auditd Execve Argument Reconstruction",
    "category": "Linux",
    "difficulty": "Hard",
    "description": "Hands-on Linux investigation: Interpret Linux auditd PROCTITLE and EXECVE hex fields. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (auditd_execve.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 340,
    "flag": "KALI3977{auditd_logs_hex_args_when_spaced}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique auditd_execve.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Interpret Linux auditd PROCTITLE and EXECVE hex fields.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Interpret Linux auditd PROCTITLE and EXECVE hex fields"
    ],
    "relatedCourseSlug": "stage-2-os-foundations",
    "relatedBookTitle": "The Linux Command Line (Internet Edition)",
    "referenceUrl": "https://man7.org/linux/man-pages/man8/auditd.8.html",
    "attachmentName": "auditd_execve.log",
    "attachmentContent": "# KALI3977 Linux Investigation Template — Auditd Execve Argument Reconstruction\n# File: auditd_execve.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Interpret Linux auditd PROCTITLE and EXECVE hex fields\n#\n# Preview Structure:\n#   KALI3977 Linux Security Audit — Auditd Execve Argument Reconstruction (No Flag Embedded)",
    "explanationAfterSolve": "auditd automatically hex-encodes argv elements containing spaces, quotes, or control chars."
  },
  {
    "slug": "win-amsi-script-audit",
    "title": "AMSI & Constrained Language Check",
    "category": "Windows",
    "difficulty": "Expert",
    "description": "Hands-on Windows investigation: Restrict PowerShell .NET reflection via Constrained Language Mode. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (clm_policy.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 410,
    "flag": "KALI3977{enforce_wdac_constrained_language}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique clm_policy.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Restrict PowerShell .NET reflection via Constrained Language Mode.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Restrict PowerShell .NET reflection via Constrained Language Mode"
    ],
    "relatedCourseSlug": "stage-2-windows-ad-internals",
    "relatedBookTitle": "Microsoft Learn: Windows Security Auditing & Event Monitoring",
    "referenceUrl": "https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_language_modes",
    "attachmentName": "clm_policy.txt",
    "attachmentContent": "# KALI3977 Windows Investigation Template — AMSI & Constrained Language Check\n# File: clm_policy.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Restrict PowerShell .NET reflection via Constrained Language Mode\n#\n# Preview Structure:\n#   KALI3977 Windows/AD Telemetry — AMSI & Constrained Language Check (No Flag Embedded)",
    "explanationAfterSolve": "WDAC + Constrained Language Mode blocks arbitrary Win32 API calls inside untrusted scripts."
  },
  {
    "slug": "net-bgp-rpki-roa",
    "title": "BGP Route Origin Validation",
    "category": "Networking",
    "difficulty": "Expert",
    "description": "Hands-on Networking investigation: Deploy RPKI ROAs to defeat accidental or malicious BGP hijacks. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (rpki_audit.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 420,
    "flag": "KALI3977{drop_rpki_invalid_bgp_routes}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique rpki_audit.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Deploy RPKI ROAs to defeat accidental or malicious BGP hijacks.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Deploy RPKI ROAs to defeat accidental or malicious BGP hijacks"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc6811",
    "attachmentName": "rpki_audit.json",
    "attachmentContent": "{\n  \"challenge\": \"net-bgp-rpki-roa\",\n  \"title\": \"BGP Route Origin Validation\",\n  \"category\": \"Networking\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Deploy RPKI ROAs to defeat accidental or malicious BGP hijacks\"\n  ]\n}",
    "explanationAfterSolve": "Autonomous networks enforcing RPKI Invalid-Drop block unauthorized prefix announcements."
  },
  {
    "slug": "api-graphql-introspection",
    "title": "GraphQL Production Introspection & Depth Limit",
    "category": "API Security",
    "difficulty": "Hard",
    "description": "Hands-on API Security investigation: Enforce GraphQL depth/complexity limits and disable public schema leaks. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (graphql_hardening.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 340,
    "flag": "KALI3977{cap_graphql_query_depth_complexity}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique graphql_hardening.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Enforce GraphQL depth/complexity limits and disable public schema leaks.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Enforce GraphQL depth/complexity limits and disable public schema leaks"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html",
    "attachmentName": "graphql_hardening.json",
    "attachmentContent": "{\n  \"challenge\": \"api-graphql-introspection\",\n  \"title\": \"GraphQL Production Introspection & Depth Limit\",\n  \"category\": \"API Security\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Enforce GraphQL depth/complexity limits and disable public schema leaks\"\n  ]\n}",
    "explanationAfterSolve": "Deeply nested circular GraphQL queries exhaust backend CPU/DB unless bounded by query cost."
  },
  {
    "slug": "cloud-sbom-supply-chain",
    "title": "Signed Container Image & SBOM Verification",
    "category": "Cloud Security",
    "difficulty": "Hard",
    "description": "Hands-on Cloud Security investigation: Enforce admission signature verification on Kubernetes clusters. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (cosign_verify.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 350,
    "flag": "KALI3977{verify_oci_signatures_before_deploy}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique cosign_verify.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Enforce admission signature verification on Kubernetes clusters.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Enforce admission signature verification on Kubernetes clusters"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "Kubernetes Official Security & Pod Isolation Documentation",
    "referenceUrl": "https://docs.sigstore.dev/",
    "attachmentName": "cosign_verify.txt",
    "attachmentContent": "# KALI3977 Cloud Security Investigation Template — Signed Container Image & SBOM Verification\n# File: cosign_verify.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Enforce admission signature verification on Kubernetes clusters\n#\n# Preview Structure:\n#   {",
    "explanationAfterSolve": "Pinned SHA-256 digests + cryptographic image signatures protect CI/CD supply chains."
  },
  {
    "slug": "re-rust-panic-bounds",
    "title": "Fuzzing Crash Input Triage",
    "category": "Reverse Engineering",
    "difficulty": "Expert",
    "description": "Hands-on Reverse Engineering investigation: Catch integer overflow allocations via libFuzzer + ASan. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (libfuzzer_crash.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 430,
    "flag": "KALI3977{fuzz_parsers_with_asan_ubsan}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique libfuzzer_crash.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Catch integer overflow allocations via libFuzzer + ASan.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Catch integer overflow allocations via libFuzzer + ASan"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "The Rust Programming Language",
    "referenceUrl": "https://llvm.org/docs/LibFuzzer.html",
    "attachmentName": "libfuzzer_crash.txt",
    "attachmentContent": "# KALI3977 Reverse Engineering Investigation Template — Fuzzing Crash Input Triage\n# File: libfuzzer_crash.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Catch integer overflow allocations via libFuzzer + ASan\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Fuzzing Crash Input Triage (No Flag Embedded)",
    "explanationAfterSolve": "Continuous fuzzing paired with ASan/UBSan catches parser overflows before production release."
  },
  {
    "slug": "misc-hardware-uart-lock",
    "title": "IoT Firmware Signature & UART Hardening",
    "category": "Miscellaneous",
    "difficulty": "Medium",
    "description": "Hands-on Miscellaneous investigation: Lock down UART/JTAG headers and verify OTA firmware signatures. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (iot_uart_audit.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 250,
    "flag": "KALI3977{disable_prod_uart_verify_ota_sigs}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique iot_uart_audit.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Lock down UART/JTAG headers and verify OTA firmware signatures.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Lock down UART/JTAG headers and verify OTA firmware signatures"
    ],
    "relatedCourseSlug": "stage-1-computer-fundamentals",
    "relatedBookTitle": "NISTIR 8259: Foundational Cybersecurity Activities for IoT Device Manufacturers",
    "referenceUrl": "https://csrc.nist.gov/publications/detail/nistir/8259/final",
    "attachmentName": "iot_uart_audit.log",
    "attachmentContent": "# KALI3977 Miscellaneous Investigation Template — IoT Firmware Signature & UART Hardening\n# File: iot_uart_audit.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Lock down UART/JTAG headers and verify OTA firmware signatures\n#\n# Preview Structure:\n#   KALI3977 Security Engineering Audit — IoT Firmware Signature & UART Hardening (No Flag Embedded)",
    "explanationAfterSolve": "Production hardware must blow debug fuses and verify signed firmware manifests before boot."
  },
  {
    "slug": "web-csrf-token-check",
    "title": "CSRF Origin & Token Validation",
    "category": "Web Exploitation",
    "difficulty": "Beginner",
    "description": "Hands-on Web Exploitation investigation: Protect cookie-authenticated POST routes against CSRF. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (csrf_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 140,
    "flag": "KALI3977{validate_csrf_origin_and_token}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique csrf_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Protect cookie-authenticated POST routes against CSRF.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Protect cookie-authenticated POST routes against CSRF"
    ],
    "relatedCourseSlug": "stage-6-web-api-ethical-hacking",
    "relatedBookTitle": "OWASP Web Security Testing Guide (WSTG v4.2)",
    "referenceUrl": "https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html",
    "attachmentName": "csrf_audit.txt",
    "attachmentContent": "# KALI3977 Web Exploitation Investigation Template — CSRF Origin & Token Validation\n# File: csrf_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Protect cookie-authenticated POST routes against CSRF\n#\n# Preview Structure:\n#   KALI3977 Web Investigation Trace — CSRF Origin & Token Validation (No Flag Embedded)",
    "explanationAfterSolve": "Combine SameSite cookies with bearer headers or anti-CSRF synchronizer tokens."
  },
  {
    "slug": "crypto-argon2-password",
    "title": "Memory-Hard Password Hashing",
    "category": "Cryptography",
    "difficulty": "Beginner",
    "description": "Hands-on Cryptography investigation: Explain why memory-hard KDFs protect stored credentials. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (kdf_review.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 150,
    "flag": "KALI3977{use_argon2id_for_password_storage}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique kdf_review.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Explain why memory-hard KDFs protect stored credentials.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Explain why memory-hard KDFs protect stored credentials"
    ],
    "relatedCourseSlug": "stage-5-cybersecurity-fundamentals",
    "relatedBookTitle": "NIST SP 800-63B Digital Identity",
    "referenceUrl": "https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html",
    "attachmentName": "kdf_review.json",
    "attachmentContent": "{\n  \"challenge\": \"crypto-argon2-password\",\n  \"title\": \"Memory-Hard Password Hashing\",\n  \"category\": \"Cryptography\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Explain why memory-hard KDFs protect stored credentials\"\n  ]\n}",
    "explanationAfterSolve": "Argon2id pairs per-user random salts with configurable RAM hardness."
  },
  {
    "slug": "dfir-prefetch-exec",
    "title": "Windows Prefetch Execution Timeline",
    "category": "Digital Forensics",
    "difficulty": "Easy",
    "description": "Hands-on Digital Forensics investigation: Use Windows Prefetch files to prove historical program execution. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (prefetch_summary.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 190,
    "flag": "KALI3977{prefetch_tracks_deleted_executables}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique prefetch_summary.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Use Windows Prefetch files to prove historical program execution.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Use Windows Prefetch files to prove historical program execution"
    ],
    "relatedCourseSlug": "stage-7-blue-team-soc-dfir",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://csrc.nist.gov/publications/detail/sp/800-86/final",
    "attachmentName": "prefetch_summary.txt",
    "attachmentContent": "# KALI3977 Digital Forensics Investigation Template — Windows Prefetch Execution Timeline\n# File: prefetch_summary.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Use Windows Prefetch files to prove historical program execution\n#\n# Preview Structure:\n#   KALI3977 Forensic Evidence Extract — Windows Prefetch Execution Timeline (No Flag Embedded)",
    "explanationAfterSolve": "Even if an attacker deletes an executable from Temp, its Prefetch artifact records up to 8 execution timestamps."
  },
  {
    "slug": "osint-dmarc-quarantine",
    "title": "DMARC Alignment Enforcement",
    "category": "OSINT",
    "difficulty": "Beginner",
    "description": "Hands-on OSINT investigation: Configure strict DMARC alignment policies. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (dmarc_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 130,
    "flag": "KALI3977{strict_dmarc_stops_domain_spoof}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique dmarc_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Configure strict DMARC alignment policies.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Configure strict DMARC alignment policies"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc7489",
    "attachmentName": "dmarc_audit.txt",
    "attachmentContent": "# KALI3977 OSINT Investigation Template — DMARC Alignment Enforcement\n# File: dmarc_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Configure strict DMARC alignment policies\n#\n# Preview Structure:\n#   KALI3977 External Exposure / OSINT Audit — DMARC Alignment Enforcement (No Flag Embedded)",
    "explanationAfterSolve": "DMARC alignment guarantees the visible Header-From domain matches authenticated DKIM/SPF."
  },
  {
    "slug": "pwn-aslr-info-leak",
    "title": "Defending Against Pointer Leaks",
    "category": "Binary Exploitation",
    "difficulty": "Medium",
    "description": "Hands-on Binary Exploitation investigation: Recognize how info-disclosure bugs defeat ASLR. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (aslr_policy.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{never_leak_raw_heap_pointers}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique aslr_policy.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Recognize how info-disclosure bugs defeat ASLR.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Recognize how info-disclosure bugs defeat ASLR"
    ],
    "relatedCourseSlug": "stage-8-malware-re-exploitation",
    "relatedBookTitle": "Hacking: The Art of Exploitation (2nd Edition) — Publisher Reference",
    "referenceUrl": "https://wiki.debian.org/Hardening",
    "attachmentName": "aslr_policy.txt",
    "attachmentContent": "# KALI3977 Binary Exploitation Investigation Template — Defending Against Pointer Leaks\n# File: aslr_policy.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Recognize how info-disclosure bugs defeat ASLR\n#\n# Preview Structure:\n#   // KALI3977 Binary & Reverse-Engineering Audit — Defending Against Pointer Leaks (No Flag Embedded)",
    "explanationAfterSolve": "ASLR relies on unpredictable randomized base addresses; format/pointer leaks bypass it instantly."
  },
  {
    "slug": "stego-audio-lsb-spec",
    "title": "Audio Spectrogram Indicator",
    "category": "Steganography",
    "difficulty": "Medium",
    "description": "Hands-on Steganography investigation: Inspect audio files both via headers and FFT spectrograms. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (wav_header_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 250,
    "flag": "KALI3977{check_fft_spectrograms_in_wav}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique wav_header_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Inspect audio files both via headers and FFT spectrograms.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Inspect audio files both via headers and FFT spectrograms"
    ],
    "relatedCourseSlug": "stage-1-computer-fundamentals",
    "relatedBookTitle": "NIST SP 800-86: Guide to Integrating Forensic Techniques into Incident Response",
    "referenceUrl": "https://www.audacityteam.org/",
    "attachmentName": "wav_header_audit.txt",
    "attachmentContent": "# KALI3977 Steganography Investigation Template — Audio Spectrogram Indicator\n# File: wav_header_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Inspect audio files both via headers and FFT spectrograms\n#\n# Preview Structure:\n#   KALI3977 Media Forensics Report — Audio Spectrogram Indicator (No Flag Embedded)",
    "explanationAfterSolve": "High-frequency spectrogram bands can visually encode ASCII messages invisible to playback."
  },
  {
    "slug": "linux-ssh-hardening",
    "title": "OpenSSH Key-Only Hardening",
    "category": "Linux",
    "difficulty": "Beginner",
    "description": "Hands-on Linux investigation: Configure hardened sshd_config baselines. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (sshd_config_audit.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 140,
    "flag": "KALI3977{disable_root_password_ssh_login}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique sshd_config_audit.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Configure hardened sshd_config baselines.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Configure hardened sshd_config baselines"
    ],
    "relatedCourseSlug": "stage-2-os-foundations",
    "relatedBookTitle": "The Linux Command Line (Internet Edition)",
    "referenceUrl": "https://man.openbsd.org/sshd_config",
    "attachmentName": "sshd_config_audit.txt",
    "attachmentContent": "# KALI3977 Linux Investigation Template — OpenSSH Key-Only Hardening\n# File: sshd_config_audit.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Configure hardened sshd_config baselines\n#\n# Preview Structure:\n#   KALI3977 Linux Security Audit — OpenSSH Key-Only Hardening (No Flag Embedded)",
    "explanationAfterSolve": "Hardware-backed Ed25519 keys with disabled root/password SSH eliminate brute-force exposure."
  },
  {
    "slug": "win-lsa-protection",
    "title": "LSA Protection (RunAsPPL)",
    "category": "Windows",
    "difficulty": "Medium",
    "description": "Hands-on Windows investigation: Protect LSASS memory with Windows Protected Process Light. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (lsa_ppl_check.txt). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 260,
    "flag": "KALI3977{enable_lsass_runasppl_guard}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique lsa_ppl_check.txt artifact (decoy baseline rows are mixed in).",
      "Focus on: Protect LSASS memory with Windows Protected Process Light.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Protect LSASS memory with Windows Protected Process Light"
    ],
    "relatedCourseSlug": "stage-2-windows-ad-internals",
    "relatedBookTitle": "Microsoft Learn: Windows Security Auditing & Event Monitoring",
    "referenceUrl": "https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/configuring-additional-lsa-protection",
    "attachmentName": "lsa_ppl_check.txt",
    "attachmentContent": "# KALI3977 Windows Investigation Template — LSA Protection (RunAsPPL)\n# File: lsa_ppl_check.txt (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Protect LSASS memory with Windows Protected Process Light\n#\n# Preview Structure:\n#   KALI3977 Windows/AD Telemetry — LSA Protection (RunAsPPL) (No Flag Embedded)",
    "explanationAfterSolve": "LSA Protection + Credential Guard isolate domain secrets inside virtualization-based security."
  },
  {
    "slug": "net-ssh-host-pin",
    "title": "TCP SYN Scan vs Idle Firewall",
    "category": "Networking",
    "difficulty": "Easy",
    "description": "Hands-on Networking investigation: Analyze stateful TCP packet filtering logs. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (syn_drop.log). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 160,
    "flag": "KALI3977{stateful_firewall_drops_unsolicited_syn}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique syn_drop.log artifact (decoy baseline rows are mixed in).",
      "Focus on: Analyze stateful TCP packet filtering logs.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Analyze stateful TCP packet filtering logs"
    ],
    "relatedCourseSlug": "stage-3-networking-fundamentals",
    "relatedBookTitle": "Wireshark User's Guide & Display Filter Reference",
    "referenceUrl": "https://www.wireshark.org/docs/wsug_html_chunked/",
    "attachmentName": "syn_drop.log",
    "attachmentContent": "# KALI3977 Networking Investigation Template — TCP SYN Scan vs Idle Firewall\n# File: syn_drop.log (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Analyze stateful TCP packet filtering logs\n#\n# Preview Structure:\n#   KALI3977 Network Telemetry — TCP SYN Scan vs Idle Firewall (No Flag Embedded)",
    "explanationAfterSolve": "Stateful firewalls allow established/related return flows while dropping unsolicited inbound SYNs."
  },
  {
    "slug": "mal-sigma-beacon-rule",
    "title": "Sigma HTTP Beacon Detection",
    "category": "Malware Analysis",
    "difficulty": "Medium",
    "description": "Hands-on Malware Analysis investigation: Author portable Sigma network/proxy detection rules. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (sigma_beacon.yml). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 250,
    "flag": "KALI3977{sigma_detects_empty_useragent_beacons}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique sigma_beacon.yml artifact (decoy baseline rows are mixed in).",
      "Focus on: Author portable Sigma network/proxy detection rules.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Author portable Sigma network/proxy detection rules"
    ],
    "relatedCourseSlug": "stage-7-blue-team-soc-dfir",
    "relatedBookTitle": "MITRE ATT&CK Design & Threat-Informed Defense Philosophy",
    "referenceUrl": "https://sigmahq.io/",
    "attachmentName": "sigma_beacon.yml",
    "attachmentContent": "# KALI3977 Malware Analysis Investigation Template — Sigma HTTP Beacon Detection\n# File: sigma_beacon.yml (Public Preview — No Flag Embedded)\n# Launch your personal dynamic instance in the Stages & Mastery tab\n# to download your unique, player-specific investigation artifact.\n#\n# Investigation Objectives:\n#   1. Author portable Sigma network/proxy detection rules\n#\n# Preview Structure:\n#   KALI3977 Static & Behavioral Malware Triage — Sigma HTTP Beacon Detection (No Flag Embedded)",
    "explanationAfterSolve": "Portable Sigma rules translate cleanly into Splunk, Elastic, and Sentinel SIEM queries."
  },
  {
    "slug": "api-oauth-pkce-state",
    "title": "OAuth 2.1 PKCE & State Binding",
    "category": "API Security",
    "difficulty": "Hard",
    "description": "Hands-on API Security investigation: Implement OAuth 2.1 PKCE with S256 challenge verification. Launch your personal dynamic instance in the Stages & Mastery tab to receive unique investigation evidence (oauth_audit.json). No flag or encoded secret is stored in downloadable files — complete all dependent investigation stages to unlock your runtime verification proof.",
    "basePoints": 340,
    "flag": "KALI3977{always_require_pkce_s256_and_state}",
    "hintsJson": [
      "Start your personal dynamic instance in Stages & Mastery to download your unique oauth_audit.json artifact (decoy baseline rows are mixed in).",
      "Focus on: Implement OAuth 2.1 PKCE with S256 challenge verification.",
      "For Stage 2 and Stage 3, diagnose the root-cause flaw and verify the concrete defense: Identify root cause and server-side remediation."
    ],
    "learningObjectivesJson": [
      "Implement OAuth 2.1 PKCE with S256 challenge verification"
    ],
    "relatedCourseSlug": "stage-5-cybersecurity-fundamentals",
    "relatedBookTitle": "OWASP API Security Top 10 (2023 Edition)",
    "referenceUrl": "https://datatracker.ietf.org/doc/html/rfc7636",
    "attachmentName": "oauth_audit.json",
    "attachmentContent": "{\n  \"challenge\": \"api-oauth-pkce-state\",\n  \"title\": \"OAuth 2.1 PKCE & State Binding\",\n  \"category\": \"API Security\",\n  \"mode\": \"dynamic_instance_required\",\n  \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique evidence dataset. No flag, encoded token, or secret is stored in this template.\",\n  \"objectives\": [\n    \"Implement OAuth 2.1 PKCE with S256 challenge verification\"\n  ]\n}",
    "explanationAfterSolve": "PKCE binds the token exchange to the original client that initiated authorization."
  },
  {
    "slug": "cloud-seccomp-default",
    "title": "Container Syscall Seccomp Filtering",
    "category": "Cloud Security",
    "difficulty": "Research Level",
    "description": "Audit a container runtime seccomp-bpf JSON policy (`seccomp_profile.json`) from your personal dynamic instance. Identify the missing compatibility architecture ABI, separate already-denied decoy syscalls from the exposed non-enforcing high-risk syscall, locate the unrestricted conditional syscall lacking an `args` filter, and submit a hardened JSON policy patch that closes every gap while keeping required workload syscalls allowed. No flag is stored inside the downloadable JSON file — the instance-bound runtime flag unlocks only after all 4 stages pass server-side policy verification.",
    "basePoints": 490,
    "flag": "KALI3977{runtime_verified_only_never_static}",
    "hintsJson": [
      "Open the \"Stages & Mastery\" tab and start your personal dynamic instance to receive your unique seccomp_profile.json.",
      "Check architectures[] against the runtime kernel ABIs reported in your instance summary; x86_64 filters alone can miss compat ABIs.",
      "Compare SCMP_ACT_ERRNO rules against SCMP_ACT_LOG and SCMP_ACT_ALLOW rules — SCMP_ACT_LOG does not block execution."
    ],
    "learningObjectivesJson": [
      "Audit Linux seccomp-bpf syscall allowlists and multi-architecture ABI coverage in containers",
      "Distinguish non-enforcing SCMP_ACT_LOG rules from enforcing denials",
      "Apply conditional syscall argument filters without breaking required workload syscalls"
    ],
    "relatedCourseSlug": "stage-7-cloud-devsecops-k8s",
    "relatedBookTitle": "Kubernetes Official Security & Pod Isolation Documentation",
    "referenceUrl": "https://kubernetes.io/docs/tutorials/security/seccomp/",
    "attachmentName": "seccomp_profile.json",
    "attachmentContent": "{\n  \"defaultAction\": \"SCMP_ACT_ERRNO\",\n  \"defaultErrnoRet\": 1,\n  \"architectures\": [\n    \"SCMP_ARCH_X86_64\"\n  ],\n  \"metadata\": {\n    \"profileName\": \"template-preview\",\n    \"note\": \"Launch your personal dynamic instance in the Stages & Mastery tab to obtain your unique container seccomp policy for server-side audit and remediation verification. No flag or encoded secret is stored in this file.\"\n  },\n  \"syscalls\": [\n    {\n      \"names\": [\n        \"kexec_load\",\n        \"init_module\",\n        \"finit_module\",\n        \"reboot\",\n        \"swapon\"\n      ],\n      \"action\": \"SCMP_ACT_ERRNO\"\n    },\n    {\n      \"names\": [\n        \"read\",\n        \"write\",\n        \"close\",\n        \"fstat\",\n        \"mmap\",\n        \"munmap\",\n        \"brk\",\n        \"exit_group\"\n      ],\n      \"action\": \"SCMP_ACT_ALLOW\"\n    }\n  ]\n}",
    "explanationAfterSolve": "Effective container seccomp hardening requires restrictive defaultAction allowlisting, multi-ABI architecture coverage, enforcing denials on high-risk syscalls (never SCMP_ACT_LOG), argument filters on conditional syscalls, and preservation of legitimate workload syscalls."
  }
];

export const EXTERNAL_CTF_PLATFORMS = [
  {
    name: 'picoCTF (Carnegie Mellon University)',
    focus: 'Beginner-to-Intermediate Educational CTF',
    description: 'Free structured year-round cybersecurity competition and gym created by CMU CyLab.',
    url: 'https://picoctf.org/',
  },
  {
    name: 'OverTheWire Wargames',
    focus: 'Linux CLI, Cryptography & Binary Basics',
    description: 'Classic SSH wargames (Bandit, Natas, Leviathan) building hands-on command-line security mastery.',
    url: 'https://overthewire.org/wargames/',
  },
  {
    name: 'PortSwigger Web Security Academy',
    focus: 'Web & API Vulnerability Labs',
    description: 'Free interactive browser labs covering SQLi, XSS, SSRF, BOLA, OAuth, and request smuggling.',
    url: 'https://portswigger.net/web-security',
  },
  {
    name: 'CryptoHack',
    focus: 'Modern Cryptography Challenges',
    description: 'Interactive Python-first cryptography puzzles covering RSA, AES, ECC, and lattice math.',
    url: 'https://cryptohack.org/',
  },
  {
    name: 'CTFtime Worldwide Calendar',
    focus: 'Global Team Rankings & Competition Directory',
    description: 'Official worldwide index of upcoming campus and international Jeopardy & Attack-Defense CTFs.',
    url: 'https://ctftime.org/',
  },
  {
    name: 'TryHackMe',
    focus: 'Guided Browser Labs & Defensive SOC Rooms',
    description: 'Cloud-hosted guided cybersecurity training paths from fundamentals to red/blue ops.',
    url: 'https://tryhackme.com/',
  },
  {
    name: 'Hack The Box',
    focus: 'Penetration Testing & Sherlocks DFIR',
    description: 'Realistic multi-machine labs, Sherlock DFIR investigations, and enterprise tracks.',
    url: 'https://www.hackthebox.com/',
  },
  {
    name: 'pwnable.kr',
    focus: 'Binary Exploitation & Systems Pwn',
    description: 'Classic Linux memory corruption, format string, and ELF reverse engineering wargame series.',
    url: 'https://pwnable.kr/',
  },
];
