export interface GlossaryEntry {
  id: string;
  term: string;
  shortDef: string;
  detail: string;
  example?: string;
}

export interface BeginnerStep {
  number: string;
  title: string;
  description: string;
  actionLabel: string;
  targetSection: 'academy' | 'learn-kali' | 'labs' | 'ctf';
  learningTier?: 'beginner' | 'intermediate' | 'advanced';
}

export const CYBER_GLOSSARY: readonly GlossaryEntry[] = [
  {
    id: 'ctf',
    term: 'CTF',
    shortDef: 'Capture The Flag — hands-on security puzzles.',
    detail:
      'In a Capture The Flag challenge, you investigate a system, file, website, or log to uncover a secret verification string called a flag. It is a safe, legal way to practice real security skills.',
    example: 'KALI3977{example_verification_code}',
  },
  {
    id: 'flag',
    term: 'Flag',
    shortDef: 'A unique proof string you submit to verify a solve.',
    detail:
      'Flags are short text tokens (usually shaped like KALI3977{...}) earned only after completing the actual technical investigation. Submitting a valid flag awards XP and marks the challenge solved.',
  },
  {
    id: 'terminal',
    term: 'Terminal',
    shortDef: 'A text interface for running Linux and security commands.',
    detail:
      'Instead of clicking icons, you type commands like ls, cat, or grep to inspect files, analyze networks, and run tools faster and more accurately. Kali3977 includes a safe built-in terminal.',
    example: 'ls -la && grep -i "error" app.log',
  },
  {
    id: 'linux',
    term: 'Linux',
    shortDef: 'The operating system powering most servers and security tools.',
    detail:
      'Understanding basic Linux folders, file permissions, and text utilities is the foundation for both offensive testing and defensive engineering.',
  },
  {
    id: 'vulnerability',
    term: 'Vulnerability',
    shortDef: 'A weakness in software or configuration that can be misused.',
    detail:
      'Examples include missing input checks, overly open permissions, or weak defaults. Learning how vulnerabilities work helps engineers prevent and fix them.',
  },
  {
    id: 'packet',
    term: 'Packet',
    shortDef: 'A small unit of data traveling across a network.',
    detail:
      'Network traffic is broken into packets containing headers (sender, receiver, protocol) and payloads. Analyzing captured packets helps detect suspicious activity.',
  },
  {
    id: 'hash',
    term: 'Hash',
    shortDef: 'A one-way fingerprint computed from data.',
    detail:
      'Algorithms like SHA-256 turn any file or password into a fixed-length string. Unlike encryption, a hash cannot be reversed—it is used to verify integrity and store passwords safely.',
  },
  {
    id: 'dynamic-instance',
    term: 'Dynamic Instance',
    shortDef: 'A personal, isolated target created just for your session.',
    detail:
      'Each player receives unique hostnames, accounts, and logs so challenges test real investigation rather than copying static answers.',
  },
  {
    id: 'remediation',
    term: 'Remediation',
    shortDef: 'The concrete fix that closes a security issue.',
    detail:
      'Finding a flaw is only half the job. Good security work ends by patching the code, tightening permissions, or hardening the policy so the issue cannot happen again.',
  },
] as const;

export const BEGINNER_PROGRESSION_STEPS: readonly BeginnerStep[] = [
  {
    number: '01',
    title: 'Understand the basics',
    description: 'Networking, CIA triad, and how systems communicate.',
    actionLabel: 'Start Foundations',
    targetSection: 'academy',
    learningTier: 'beginner',
  },
  {
    number: '02',
    title: 'Learn essential tools',
    description: 'Navigate Linux commands and inspect files safely.',
    actionLabel: 'Learn Kali CLI',
    targetSection: 'learn-kali',
  },
  {
    number: '03',
    title: 'Try guided exercises',
    description: 'Follow step-by-step defensive and triage labs.',
    actionLabel: 'Open Labs',
    targetSection: 'labs',
  },
  {
    number: '04',
    title: 'Solve beginner CTFs',
    description: 'Earn your first flags with structured hints available.',
    actionLabel: 'Beginner CTFs',
    targetSection: 'ctf',
  },
  {
    number: '05',
    title: 'Intermediate tracks',
    description: 'Web security, reconnaissance, and log analysis.',
    actionLabel: 'View Track',
    targetSection: 'academy',
    learningTier: 'intermediate',
  },
  {
    number: '06',
    title: 'Advanced operations',
    description: 'Exploitation, threat hunting, and cloud hardening.',
    actionLabel: 'View Track',
    targetSection: 'academy',
    learningTier: 'advanced',
  },
] as const;

export function findGlossaryEntry(idOrTerm: string): GlossaryEntry | undefined {
  const key = idOrTerm.trim().toLowerCase();
  return CYBER_GLOSSARY.find(
    (entry) => entry.id === key || entry.term.toLowerCase() === key,
  );
}
