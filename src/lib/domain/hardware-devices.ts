export type HardwareCategory =
  | 'Multi-Tool'
  | 'SDR & RF'
  | 'RFID & NFC'
  | 'Wireless Auditing'
  | 'USB & HID'
  | 'Network Implant'
  | 'Hardware & Bus'
  | 'Embedded & IoT';

export type HardwareDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type HardwareModelId =
  | 'flipper-zero'
  | 'hackrf-one'
  | 'proxmark3'
  | 'wifi-pineapple'
  | 'usb-rubber-ducky'
  | 'bash-bunny'
  | 'yard-stick-one'
  | 'ubertooth-one'
  | 'lan-turtle'
  | 'omg-cable'
  | 'bus-pirate'
  | 'raspberry-pi-5'
  | 'jtagulator'
  | 'logic-analyzer'
  | 'usb-to-uart-adapter'
  | 'greatfet-one'
  | 'pandwarf'
  | 'esp32-dev-board'
  | 'chameleon-ultra'
  | 'cynthion';

export interface HardwareHotspot {
  id: string;
  label: string;
  componentType: string;
  /** Position in normalized 3D model coordinates (matching the Three.js builder) */
  position: [number, number, number];
  /** Optional preferred camera offset when focusing this hotspot */
  cameraOffset?: [number, number, number];
  summary: string;
  technicalDetail: string;
  protocols?: string[];
}

export interface HardwareFunctionSpec {
  name: string;
  whatItDoes: string;
  howItWorks: string;
  hardwareComponent: string;
  protocols: string[];
  whatYouLearn: string;
  limitations: string;
}

export interface HardwareTechnicalSpecs {
  processorOrChipset: string;
  memory: string;
  storage: string;
  frequencyRange: string;
  supportedProtocols: string[];
  connectivity: string;
  portsAndInterfaces: string[];
  powerRequirements: string;
  osCompatibility: string[];
  softwareCompatibility: string[];
  hardwareRequirements: string;
}

export interface SignalFlowNode {
  stage: string;
  component: string;
  detail: string;
}

export interface RealWorldUseItem {
  domain: string;
  application: string;
  exampleScenario: string;
}

export interface SoftwareToolItem {
  name: string;
  role: string;
  platforms: string;
  licenseOrType: string;
  notes: string;
}

export interface PracticalActivityLevel {
  objective: string;
  steps: string[];
  safeLabTip: string;
}

export interface SafeSimulationScenario {
  title: string;
  environmentLabel: string;
  promptCommand: string;
  simulatedOutput: string[];
  takeaway: string;
}

export interface OfficialResourceLink {
  label: string;
  url: string;
  kind: 'Manufacturer' | 'Documentation' | 'Repository' | 'Guide';
}

export interface HardwareDeviceProfile {
  id: HardwareModelId;
  slug: HardwareModelId;
  name: string;
  manufacturer: string;
  modelVersion: string;
  category: HardwareCategory;
  difficulty: HardwareDifficulty;
  shortDescription: string;
  introduction: string;
  primaryPurpose: string;
  carouselHighlights: string[];
  modelStatus: 'complete';
  hotspots: HardwareHotspot[];
  functions: HardwareFunctionSpec[];
  specs: HardwareTechnicalSpecs;
  howItWorks: {
    summary: string;
    signalFlow: SignalFlowNode[];
    conceptualSteps: string[];
  };
  realWorldUses: RealWorldUseItem[];
  softwareAndTools: {
    overview: string;
    driversAndDependencies: string;
    tools: SoftwareToolItem[];
  };
  practicalLearning: {
    beginner: PracticalActivityLevel;
    intermediate: PracticalActivityLevel;
    advanced: PracticalActivityLevel;
    simulation: SafeSimulationScenario;
  };
  limitationsAndSafety: {
    cannotDo: string[];
    hardwareLimits: string[];
    unsupportedProtocols: string[];
    compatibilityNotes: string[];
    potentialMisuse: string;
    legalAndEthical: string;
  };
  officialResources: OfficialResourceLink[];
}

export const HARDWARE_DISCLAIMER_HEADING = 'EDUCATIONAL & AUTHORIZED USE ONLY';

export const HARDWARE_DISCLAIMER_PARAGRAPHS: readonly string[] = [
  'All hardware devices, demonstrations, simulations and information provided on Kali3977 are intended strictly for educational purposes, cybersecurity awareness, academic research and authorized security testing.',
  'Users must only test devices, systems, networks and environments that they own or have explicit permission to assess.',
  "Unauthorized access, interception, monitoring, data manipulation or interference with another person's devices or networks is not permitted.",
  'Users are responsible for following applicable laws, regulations and responsible security practices.',
] as const;

export const HARDWARE_CATEGORIES: readonly HardwareCategory[] = [
  'Multi-Tool',
  'SDR & RF',
  'RFID & NFC',
  'Wireless Auditing',
  'USB & HID',
  'Network Implant',
  'Hardware & Bus',
  'Embedded & IoT',
] as const;

export const HARDWARE_DIFFICULTIES: readonly HardwareDifficulty[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
] as const;

export type HardwareCollectionFilter =
  | 'all'
  | 'beginner'
  | 'advanced'
  | 'recent'
  | 'saved';

const SAVED_DEVICES_KEY = 'kali3977_hardware_saved_v1';
const RECENT_DEVICES_KEY = 'kali3977_hardware_recent_v1';
const DISCLAIMER_ACK_KEY = 'kali3977_hardware_disclaimer_ack_v1';

export function filterHardwareDevices(
  devices: readonly HardwareDeviceProfile[],
  params: {
    query?: string;
    category?: HardwareCategory | 'All';
    difficulty?: HardwareDifficulty | 'All';
    collection?: HardwareCollectionFilter;
    savedIds?: readonly string[];
    recentIds?: readonly string[];
  },
): HardwareDeviceProfile[] {
  const q = (params.query || '').trim().toLowerCase();
  const category = params.category || 'All';
  const difficulty = params.difficulty || 'All';
  const collection = params.collection || 'all';
  const savedSet = new Set(params.savedIds || []);
  const recentList = params.recentIds || [];

  let list = devices.filter((device) => {
    if (category !== 'All' && device.category !== category) return false;
    if (difficulty !== 'All' && device.difficulty !== difficulty) return false;
    if (collection === 'beginner' && device.difficulty !== 'Beginner') return false;
    if (collection === 'advanced' && device.difficulty !== 'Advanced') return false;
    if (collection === 'saved' && !savedSet.has(device.slug)) return false;
    if (collection === 'recent' && !recentList.includes(device.slug)) return false;

    if (!q) return true;
    const haystack = [
      device.name,
      device.manufacturer,
      device.modelVersion,
      device.category,
      device.difficulty,
      device.shortDescription,
      device.primaryPurpose,
      ...device.carouselHighlights,
      ...device.specs.supportedProtocols,
      ...device.functions.map((f) => f.name),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  if (collection === 'recent') {
    const order = new Map(recentList.map((slug, idx) => [slug, idx]));
    list = [...list].sort((a, b) => (order.get(a.slug) ?? 999) - (order.get(b.slug) ?? 999));
  }

  return list;
}

export function parseHardwareSlugFromLocation(locationLike: {
  hash?: string | null;
  pathname?: string | null;
}): HardwareModelId | null {
  const tryExtract = (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[#/]+/, '').split('?')[0].trim().toLowerCase();
    if (!cleaned.startsWith('hardware/')) return null;
    const slug = cleaned.slice('hardware/'.length).split('/')[0]?.trim() || '';
    return slug || null;
  };

  const candidate = tryExtract(locationLike.hash) ?? tryExtract(locationLike.pathname);
  if (!candidate) return null;
  return isHardwareModelId(candidate) ? candidate : null;
}

export const ALL_HARDWARE_IDS: readonly HardwareModelId[] = [
  'flipper-zero',
  'hackrf-one',
  'proxmark3',
  'wifi-pineapple',
  'usb-rubber-ducky',
  'bash-bunny',
  'yard-stick-one',
  'ubertooth-one',
  'lan-turtle',
  'omg-cable',
  'bus-pirate',
  'raspberry-pi-5',
  'jtagulator',
  'logic-analyzer',
  'usb-to-uart-adapter',
  'greatfet-one',
  'pandwarf',
  'esp32-dev-board',
  'chameleon-ultra',
  'cynthion',
] as const;

const HARDWARE_ID_SET = new Set<string>(ALL_HARDWARE_IDS);

export function isHardwareModelId(value: string | null | undefined): value is HardwareModelId {
  return typeof value === 'string' && HARDWARE_ID_SET.has(value);
}

export function readSavedHardwareIds(): HardwareModelId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_DEVICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is HardwareModelId => isHardwareModelId(String(v)));
  } catch {
    return [];
  }
}

export function writeSavedHardwareIds(ids: readonly HardwareModelId[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_DEVICES_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // Ignore storage quota errors
  }
}

export function readRecentHardwareIds(): HardwareModelId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_DEVICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is HardwareModelId => isHardwareModelId(String(v)));
  } catch {
    return [];
  }
}

export function recordRecentHardwareId(id: HardwareModelId): HardwareModelId[] {
  const existing = readRecentHardwareIds().filter((item) => item !== id);
  const next = [id, ...existing].slice(0, 8);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_DEVICES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function readHardwareDisclaimerAck(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DISCLAIMER_ACK_KEY) === 'acknowledged';
  } catch {
    return false;
  }
}

export function writeHardwareDisclaimerAck(acknowledged: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (acknowledged) {
      window.localStorage.setItem(DISCLAIMER_ACK_KEY, 'acknowledged');
    } else {
      window.localStorage.removeItem(DISCLAIMER_ACK_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
