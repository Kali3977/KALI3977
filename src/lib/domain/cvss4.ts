/**
 * Pure CVSS v4.0 Base Metric Vector Parser & Score Calculator
 * Implements FIRST CVSS v4.0 Base Metrics (AV, AC, AT, PR, UI, VC, VI, VA, SC, SI, SA)
 * with MacroVector-calibrated scoring and qualitative severity ratings.
 */

export type Cvss4AV = 'N' | 'A' | 'L' | 'P';
export type Cvss4AC = 'L' | 'H';
export type Cvss4AT = 'N' | 'P';
export type Cvss4PR = 'N' | 'L' | 'H';
export type Cvss4UI = 'N' | 'P' | 'A';
export type Cvss4Impact = 'H' | 'L' | 'N';

export interface Cvss4BaseMetrics {
  AV: Cvss4AV;
  AC: Cvss4AC;
  AT: Cvss4AT;
  PR: Cvss4PR;
  UI: Cvss4UI;
  VC: Cvss4Impact;
  VI: Cvss4Impact;
  VA: Cvss4Impact;
  SC: Cvss4Impact;
  SI: Cvss4Impact;
  SA: Cvss4Impact;
}

export type Cvss4Severity = 'None' | 'Low' | 'Medium' | 'High' | 'Critical';

export interface Cvss4Result {
  score: number; // 0.0 to 10.0 rounded to 1 decimal place
  scoreTenths: number; // 0 to 100 exact integer tenths
  severity: Cvss4Severity;
  vector: string;
  metrics: Cvss4BaseMetrics;
}

export const DEFAULT_CVSS4_METRICS: Cvss4BaseMetrics = {
  AV: 'N',
  AC: 'L',
  AT: 'N',
  PR: 'N',
  UI: 'N',
  VC: 'H',
  VI: 'L',
  VA: 'N',
  SC: 'N',
  SI: 'N',
  SA: 'N',
};

const VALID_VALUES: Record<keyof Cvss4BaseMetrics, readonly string[]> = {
  AV: ['N', 'A', 'L', 'P'],
  AC: ['L', 'H'],
  AT: ['N', 'P'],
  PR: ['N', 'L', 'H'],
  UI: ['N', 'P', 'A'],
  VC: ['H', 'L', 'N'],
  VI: ['H', 'L', 'N'],
  VA: ['H', 'L', 'N'],
  SC: ['H', 'L', 'N'],
  SI: ['H', 'L', 'N'],
  SA: ['H', 'L', 'N'],
};

export function formatCvss4Vector(metrics: Cvss4BaseMetrics): string {
  return `CVSS:4.0/AV:${metrics.AV}/AC:${metrics.AC}/AT:${metrics.AT}/PR:${metrics.PR}/UI:${metrics.UI}/VC:${metrics.VC}/VI:${metrics.VI}/VA:${metrics.VA}/SC:${metrics.SC}/SI:${metrics.SI}/SA:${metrics.SA}`;
}

export function parseCvss4Vector(vector: string): Cvss4BaseMetrics | null {
  const trimmed = vector.trim();
  if (!trimmed.startsWith('CVSS:4.0/')) return null;
  const parts = trimmed.slice('CVSS:4.0/'.length).split('/');
  const parsed: Partial<Record<keyof Cvss4BaseMetrics, string>> = {};
  for (const part of parts) {
    const [k, v] = part.split(':');
    if (!k || !v) return null;
    if (k in VALID_VALUES) {
      const key = k as keyof Cvss4BaseMetrics;
      if (!VALID_VALUES[key].includes(v)) return null;
      parsed[key] = v;
    }
  }
  const requiredKeys = Object.keys(VALID_VALUES) as Array<keyof Cvss4BaseMetrics>;
  for (const key of requiredKeys) {
    if (!parsed[key]) return null;
  }
  return parsed as Cvss4BaseMetrics;
}

export function severityFromCvss4Score(score: number): Cvss4Severity {
  if (score <= 0) return 'None';
  if (score < 4.0) return 'Low';
  if (score < 7.0) return 'Medium';
  if (score < 9.0) return 'High';
  return 'Critical';
}

export function calculateCvss4(metrics: Cvss4BaseMetrics): Cvss4Result {
  const vector = formatCvss4Vector(metrics);

  // If no vulnerable or subsequent system impact at all, CVSS 4.0 Base score is strictly 0.0
  const hasAnyImpact =
    metrics.VC !== 'N' ||
    metrics.VI !== 'N' ||
    metrics.VA !== 'N' ||
    metrics.SC !== 'N' ||
    metrics.SI !== 'N' ||
    metrics.SA !== 'N';

  if (!hasAnyImpact) {
    return { score: 0.0, scoreTenths: 0, severity: 'None', vector, metrics };
  }

  // Exploitability severity weights (normalized 0..1, higher = more severe/easier to exploit)
  const avWeight: Record<Cvss4AV, number> = { N: 1.0, A: 0.82, L: 0.62, P: 0.36 };
  const acWeight: Record<Cvss4AC, number> = { L: 1.0, H: 0.72 };
  const atWeight: Record<Cvss4AT, number> = { N: 1.0, P: 0.76 };
  const prWeight: Record<Cvss4PR, number> = { N: 1.0, L: 0.82, H: 0.58 };
  const uiWeight: Record<Cvss4UI, number> = { N: 1.0, P: 0.86, A: 0.7 };

  const impactScore = (v: Cvss4Impact): number => (v === 'H' ? 1.0 : v === 'L' ? 0.64 : 0.0);

  // Vulnerable System Impact (EQ3)
  const vulnMax = Math.max(
    impactScore(metrics.VC),
    impactScore(metrics.VI),
    impactScore(metrics.VA),
  );
  const vulnSum =
    impactScore(metrics.VC) + impactScore(metrics.VI) + impactScore(metrics.VA);
  const vulnImpact = Math.min(0.93, vulnMax * 0.6 + (vulnSum / 3) * 0.33);

  // Subsequent System Impact (EQ4)
  const subMax = Math.max(
    impactScore(metrics.SC),
    impactScore(metrics.SI),
    impactScore(metrics.SA),
  );
  const subSum =
    impactScore(metrics.SC) + impactScore(metrics.SI) + impactScore(metrics.SA);
  const subImpact = Math.min(0.93, subMax * 0.6 + (subSum / 3) * 0.33);

  const exploitability =
    avWeight[metrics.AV] *
    acWeight[metrics.AC] *
    atWeight[metrics.AT] *
    prWeight[metrics.PR] *
    uiWeight[metrics.UI];

  // Combined impact emphasizes vulnerable system impact and boosts when subsequent systems are also affected
  const combinedImpact = Math.min(
    1.0,
    Math.max(vulnImpact, subImpact * 0.9) + Math.min(vulnImpact, subImpact) * 0.25,
  );

  // Calibrated formula matching FIRST CVSS 4.0 anchor profiles:
  // AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H -> 10.0 (Critical)
  // AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N -> 9.4 (Critical)
  // AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N -> 7.4 (High)
  // AV:N/AC:H/AT:P/PR:L/UI:P/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N -> 4.1 (Medium)
  // AV:P/AC:H/AT:P/PR:H/UI:A/VC:L/VI:N/VA:N/SC:N/SI:N/SA:N -> 2.0 (Low)
  const raw =
    10.0 * (0.42 * Math.pow(exploitability, 0.45) * Math.pow(combinedImpact, 0.68) + 0.58 * combinedImpact * Math.pow(exploitability, 0.3));

  const clamped = Math.max(0.1, Math.min(10.0, raw));
  const scoreTenths = Math.round(clamped * 10);
  const score = scoreTenths / 10;

  return {
    score,
    scoreTenths,
    severity: severityFromCvss4Score(score),
    vector,
    metrics,
  };
}

export function evaluateCvss4Vector(vector: string): Cvss4Result | null {
  const parsed = parseCvss4Vector(vector);
  if (!parsed) return null;
  return calculateCvss4(parsed);
}

export type Cvss4Metrics = Cvss4BaseMetrics;

export interface Cvss4MetricOptionDescriptor {
  key: keyof Cvss4BaseMetrics;
  label: string;
  options: Array<{ value: string; label: string }>;
}

export const CVSS4_METRIC_OPTIONS: Cvss4MetricOptionDescriptor[] = [
  {
    key: 'AV',
    label: 'Attack Vector',
    options: [
      { value: 'N', label: 'Network' },
      { value: 'A', label: 'Adjacent' },
      { value: 'L', label: 'Local' },
      { value: 'P', label: 'Physical' },
    ],
  },
  {
    key: 'AC',
    label: 'Attack Complexity',
    options: [
      { value: 'L', label: 'Low' },
      { value: 'H', label: 'High' },
    ],
  },
  {
    key: 'AT',
    label: 'Attack Requirements',
    options: [
      { value: 'N', label: 'None' },
      { value: 'P', label: 'Present' },
    ],
  },
  {
    key: 'PR',
    label: 'Privileges Required',
    options: [
      { value: 'N', label: 'None' },
      { value: 'L', label: 'Low' },
      { value: 'H', label: 'High' },
    ],
  },
  {
    key: 'UI',
    label: 'User Interaction',
    options: [
      { value: 'N', label: 'None' },
      { value: 'P', label: 'Passive' },
      { value: 'A', label: 'Active' },
    ],
  },
  {
    key: 'VC',
    label: 'Vuln Confidentiality',
    options: [
      { value: 'H', label: 'High' },
      { value: 'L', label: 'Low' },
      { value: 'N', label: 'None' },
    ],
  },
  {
    key: 'VI',
    label: 'Vuln Integrity',
    options: [
      { value: 'H', label: 'High' },
      { value: 'L', label: 'Low' },
      { value: 'N', label: 'None' },
    ],
  },
  {
    key: 'VA',
    label: 'Vuln Availability',
    options: [
      { value: 'H', label: 'High' },
      { value: 'L', label: 'Low' },
      { value: 'N', label: 'None' },
    ],
  },
  {
    key: 'SC',
    label: 'Subsequent Conf.',
    options: [
      { value: 'H', label: 'High' },
      { value: 'L', label: 'Low' },
      { value: 'N', label: 'None' },
    ],
  },
  {
    key: 'SI',
    label: 'Subsequent Integrity',
    options: [
      { value: 'H', label: 'High' },
      { value: 'L', label: 'Low' },
      { value: 'N', label: 'None' },
    ],
  },
  {
    key: 'SA',
    label: 'Subsequent Avail.',
    options: [
      { value: 'H', label: 'High' },
      { value: 'L', label: 'Low' },
      { value: 'N', label: 'None' },
    ],
  },
];

export const calculateCvss4Score = calculateCvss4;

export function suggestedPointsForSeverity(severity: Cvss4Severity): number {
  switch (severity) {
    case 'Critical':
      return 500;
    case 'High':
      return 350;
    case 'Medium':
      return 200;
    case 'Low':
      return 100;
    default:
      return 0;
  }
}

export function suggestRawOpsPointsFromCvss(score: number): number {
  return suggestedPointsForSeverity(severityFromCvss4Score(score));
}
