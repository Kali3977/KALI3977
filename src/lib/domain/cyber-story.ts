export type CyberStoryChapterId = 'recon' | 'labs' | 'mastery';

export interface CyberStoryState {
  /** Clamped overall scroll progress [0..1] */
  progress: number;
  /** Active chapter index: 0 = Recon/Compete, 1 = Scan/Labs, 2 = Defense/Mastery */
  chapterIndex: 0 | 1 | 2;
  chapterId: CyberStoryChapterId;
  /** Progress within the active chapter [0..1] */
  chapterProgress: number;
  /** Continuous network node formation factor [0..1] (ramps up in chapter 0) */
  networkFormation: number;
  /** Continuous horizontal security scan plane position [0..1] (sweeps in chapter 1) */
  scanSweep: number;
  /** Continuous defensive lattice lock factor [0..1] (completes in chapter 2) */
  latticeLock: number;
  /** Normalized data packet flow speed multiplier [0.4..1.4] */
  packetSpeed: number;
}

export interface HeroNodeDescriptor {
  id: string;
  label: string;
  category: string;
  x: number;
  y: number;
  z: number;
  orbitRadius: number;
  phase: number;
}

export interface CardTiltResult {
  rotateX: number;
  rotateY: number;
  glowX: number;
  glowY: number;
}

export type MotionProfileMode = 'full-3d' | 'lite-3d' | 'reduced-svg';

export interface MotionProfileInput {
  reducedMotion: boolean;
  animationsEnabled: boolean;
  webglSupported: boolean;
  isLowMemoryDevice?: boolean;
  viewportWidth?: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Pure deterministic mapping from scroll progress [0..1] to the 3-chapter
 * KALI3977 cybersecurity storytelling state.
 */
export function computeStoryStage(rawProgress: number): CyberStoryState {
  const progress = clamp01(rawProgress);

  let chapterIndex: 0 | 1 | 2;
  let chapterId: CyberStoryChapterId;
  let chapterProgress: number;

  if (progress < 0.34) {
    chapterIndex = 0;
    chapterId = 'recon';
    chapterProgress = clamp01(progress / 0.34);
  } else if (progress < 0.68) {
    chapterIndex = 1;
    chapterId = 'labs';
    chapterProgress = clamp01((progress - 0.34) / 0.34);
  } else {
    chapterIndex = 2;
    chapterId = 'mastery';
    chapterProgress = clamp01((progress - 0.68) / 0.32);
  }

  const networkFormation = smoothstep(0.0, 0.36, progress);
  const scanSweep = smoothstep(0.3, 0.72, progress);
  const latticeLock = smoothstep(0.64, 0.98, progress);
  const packetSpeed = Number((0.45 + 0.55 * networkFormation + 0.4 * Math.sin(scanSweep * Math.PI)).toFixed(3));

  return {
    progress,
    chapterIndex,
    chapterId,
    chapterProgress,
    networkFormation,
    scanSweep,
    latticeLock,
    packetSpeed,
  };
}

/**
 * Deterministically arranges interactive 3D satellite nodes around the central
 * cryptographic kernel core on staggered orbital elevations.
 */
export function computeHeroNodeLayout(
  domains: ReadonlyArray<{ id: string; label: string; category: string }>,
  baseRadius = 2.05,
): HeroNodeDescriptor[] {
  const count = Math.max(1, domains.length);
  return domains.map((domain, index) => {
    const phase = (index / count) * Math.PI * 2 + Math.PI / 6;
    const radiusOffset = index % 2 === 0 ? 0.12 : -0.1;
    const orbitRadius = Number((baseRadius + radiusOffset).toFixed(3));
    const elevation = Math.sin(phase * 1.5) * 0.72;
    return {
      id: domain.id,
      label: domain.label,
      category: domain.category,
      x: Number((Math.cos(phase) * orbitRadius).toFixed(4)),
      y: Number(elevation.toFixed(4)),
      z: Number((Math.sin(phase) * orbitRadius).toFixed(4)),
      orbitRadius,
      phase: Number(phase.toFixed(4)),
    };
  });
}

/**
 * Computes subtle, clamped 3D perspective card tilt angles and specular highlight
 * coordinates (0..100%) from pointer coordinates within a card bounding box.
 */
export function computeCardTilt(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  maxDeg = 5,
): CardTiltResult {
  if (!rect || rect.width <= 0 || rect.height <= 0 || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
    return { rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 };
  }
  const nx = clamp01((clientX - rect.left) / rect.width);
  const ny = clamp01((clientY - rect.top) / rect.height);
  const safeMax = Math.max(0, Math.min(12, Number.isFinite(maxDeg) ? maxDeg : 5));

  const rotateY = Number(((nx - 0.5) * 2 * safeMax).toFixed(2));
  const rotateX = Number(((0.5 - ny) * 2 * safeMax).toFixed(2));

  return {
    rotateX,
    rotateY,
    glowX: Math.round(nx * 100),
    glowY: Math.round(ny * 100),
  };
}

/**
 * Resolves the appropriate rendering/animation tier based on user accessibility
 * preferences, Super Admin kill-switches, WebGL support, and device capability.
 */
export function resolveMotionProfile(input: MotionProfileInput): MotionProfileMode {
  if (input.reducedMotion || !input.animationsEnabled || !input.webglSupported) {
    return 'reduced-svg';
  }
  if (input.isLowMemoryDevice || (typeof input.viewportWidth === 'number' && input.viewportWidth < 640)) {
    return 'lite-3d';
  }
  return 'full-3d';
}
