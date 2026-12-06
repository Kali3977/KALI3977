import * as THREE from 'three';

export type CyberOrbitObjectId =
  | 'shield'
  | 'terminal'
  | 'microchip'
  | 'lock'
  | 'network'
  | 'server'
  | 'radar';

export interface CyberOrbitSpec {
  id: CyberOrbitObjectId;
  name: string;
  subtitle: string;
  category: string;
  orbitRadius: number;
  orbitInclinationX: number;
  orbitInclinationZ: number;
  orbitSpeed: number;
  initialPhase: number;
  verticalBobAmp: number;
  scale: number;
}

/**
 * Seven distinct, well-spaced 3D orbital tracks around the preserved central
 * KALI3977 cryptographic core. Radii, inclinations, and phases are mathematically
 * staggered so no two 3D cybersecurity objects collide or obscure the core.
 */
export const CYBER_ORBIT_SPECS: ReadonlyArray<CyberOrbitSpec> = [
  {
    id: 'shield',
    name: 'Defense Shield',
    subtitle: 'Perimeter & Blue Team',
    category: 'Web',
    orbitRadius: 2.02,
    orbitInclinationX: 0.24,
    orbitInclinationZ: -0.14,
    orbitSpeed: 0.22,
    initialPhase: 0.15,
    verticalBobAmp: 0.06,
    scale: 0.92,
  },
  {
    id: 'terminal',
    name: 'Kali Terminal',
    subtitle: 'CLI & Offensive Tooling',
    category: 'Linux',
    orbitRadius: 2.26,
    orbitInclinationX: -0.32,
    orbitInclinationZ: 0.18,
    orbitSpeed: 0.175,
    initialPhase: 1.08,
    verticalBobAmp: 0.07,
    scale: 0.9,
  },
  {
    id: 'microchip',
    name: 'Security Microchip',
    subtitle: 'Hardware & Firmware',
    category: 'Reverse',
    orbitRadius: 2.52,
    orbitInclinationX: 0.38,
    orbitInclinationZ: 0.22,
    orbitSpeed: -0.15,
    initialPhase: 2.05,
    verticalBobAmp: 0.055,
    scale: 0.92,
  },
  {
    id: 'lock',
    name: 'Encryption Lock',
    subtitle: 'Cryptography & Keys',
    category: 'Crypto',
    orbitRadius: 2.14,
    orbitInclinationX: -0.22,
    orbitInclinationZ: -0.34,
    orbitSpeed: 0.205,
    initialPhase: 2.95,
    verticalBobAmp: 0.065,
    scale: 0.9,
  },
  {
    id: 'network',
    name: 'Network Nodes',
    subtitle: 'Packet & Mesh Routing',
    category: 'Networking',
    orbitRadius: 2.42,
    orbitInclinationX: 0.18,
    orbitInclinationZ: 0.36,
    orbitSpeed: -0.185,
    initialPhase: 3.88,
    verticalBobAmp: 0.06,
    scale: 0.92,
  },
  {
    id: 'server',
    name: 'Server Vault',
    subtitle: 'Infrastructure & Storage',
    category: 'Pwn',
    orbitRadius: 2.66,
    orbitInclinationX: -0.36,
    orbitInclinationZ: -0.16,
    orbitSpeed: 0.14,
    initialPhase: 4.82,
    verticalBobAmp: 0.055,
    scale: 0.88,
  },
  {
    id: 'radar',
    name: 'Radar Scanner',
    subtitle: 'Recon & Forensics',
    category: 'Forensics',
    orbitRadius: 2.34,
    orbitInclinationX: 0.44,
    orbitInclinationZ: -0.26,
    orbitSpeed: -0.165,
    initialPhase: 5.72,
    verticalBobAmp: 0.07,
    scale: 0.9,
  },
];

export interface CyberOrbitPalette {
  chassis: number;
  metal: number;
  mint: number;
  emerald: number;
  cyan: number;
  emissive: number;
  violet: number;
}

export function getCyberOrbitPalette(isDark: boolean): CyberOrbitPalette {
  if (isDark) {
    return {
      chassis: 0x263c35,
      metal: 0x628577,
      mint: 0x6dd3a2,
      emerald: 0x46a375,
      cyan: 0x56c7d6,
      emissive: 0x266b4c,
      violet: 0x9b8ee0,
    };
  }
  return {
    chassis: 0x33485e,
    metal: 0x7c90a6,
    mint: 0x10b981,
    emerald: 0x059669,
    cyan: 0x0891b2,
    emissive: 0x047857,
    violet: 0x7c6bc4,
  };
}

export interface CyberOrbitInstance {
  spec: CyberOrbitSpec;
  pivot: THREE.Group;
  modelGroup: THREE.Group;
  accentMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  chassisMat: THREE.MeshStandardMaterial;
  proxyMesh: THREE.Mesh;
  radarSweep?: THREE.Object3D;
}

/**
 * Creates a clean, beveled heraldic cybersecurity shield (primary body,
 * inset metallic frame, central emerald crest).
 */
function buildShieldModel(
  chassisMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(0, 0.24);
  shape.lineTo(0.19, 0.17);
  shape.lineTo(0.17, -0.04);
  shape.quadraticCurveTo(0.13, -0.18, 0, -0.26);
  shape.quadraticCurveTo(-0.13, -0.18, -0.17, -0.04);
  shape.lineTo(-0.19, 0.17);
  shape.closePath();

  const outerGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  outerGeo.center();
  const outerMesh = new THREE.Mesh(outerGeo, chassisMat);
  g.add(outerMesh);

  const innerGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  innerGeo.center();
  const innerMesh = new THREE.Mesh(innerGeo, accentMat);
  innerMesh.scale.set(0.68, 0.68, 1);
  innerMesh.position.z = 0.036;
  g.add(innerMesh);

  // Raised central defense core bar
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.24, 0.03), secondaryMat);
  ridge.position.set(0, 0.01, 0.052);
  g.add(ridge);

  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.032, 0.028), secondaryMat);
  crossBar.position.set(0, 0.04, 0.052);
  g.add(crossBar);

  return g;
}

/**
 * Creates a 3D command-line terminal chassis with raised bezel and
 * extruded >_ prompt geometry.
 */
function buildTerminalModel(
  chassisMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.09), chassisMat);
  g.add(body);

  // Top metallic title bar strip
  const headerBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.02), secondaryMat);
  headerBar.position.set(0, 0.11, 0.048);
  g.add(headerBar);

  // Screen recess bezel border
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.022), secondaryMat);
  frameTop.position.set(0, 0.145, 0.052);
  const frameBot = frameTop.clone();
  frameBot.position.y = -0.145;
  g.add(frameTop, frameBot);

  // 3D raised '>' chevron bars
  const chevTop = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.026), accentMat);
  chevTop.position.set(-0.08, 0.015, 0.056);
  chevTop.rotation.z = -0.58;
  const chevBot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.026), accentMat);
  chevBot.position.set(-0.08, -0.035, 0.056);
  chevBot.rotation.z = 0.58;

  // 3D raised '_' cursor bar
  const cursorBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.024, 0.026), accentMat);
  cursorBar.position.set(0.055, -0.055, 0.056);

  // Secondary command line bar
  const cmdBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.02), secondaryMat);
  cmdBar.position.set(0.04, 0.025, 0.052);

  g.add(chevTop, chevBot, cursorBar, cmdBar);
  return g;
}

/**
 * Creates a multi-part 3D security microchip / silicon IC package with
 * substrate, beveled die, and 12 metallic pins on all 4 edges.
 */
function buildMicrochipModel(
  chassisMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  const packageBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.07), chassisMat);
  g.add(packageBody);

  const innerDie = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.032), accentMat);
  innerDie.position.z = 0.042;
  g.add(innerDie);

  const traceRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.009, 6, 16), secondaryMat);
  traceRing.position.z = 0.06;
  g.add(traceRing);

  const pinGeoH = new THREE.BoxGeometry(0.068, 0.02, 0.022);
  const pinGeoV = new THREE.BoxGeometry(0.02, 0.068, 0.022);
  const offsets = [-0.085, 0, 0.085];

  for (const off of offsets) {
    const leftPin = new THREE.Mesh(pinGeoH, secondaryMat);
    leftPin.position.set(-0.172, off, 0);
    const rightPin = new THREE.Mesh(pinGeoH, secondaryMat);
    rightPin.position.set(0.172, off, 0);
    const topPin = new THREE.Mesh(pinGeoV, secondaryMat);
    topPin.position.set(off, 0.172, 0);
    const botPin = new THREE.Mesh(pinGeoV, secondaryMat);
    botPin.position.set(off, -0.172, 0);
    g.add(leftPin, rightPin, topPin, botPin);
  }

  return g;
}

/**
 * Creates a 3D encryption padlock with solid chamfered body, curved
 * tubular steel shackle, and luminous keyhole emblem.
 */
function buildLockModel(
  chassisMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.23, 0.12), chassisMat);
  lockBody.position.y = -0.07;
  g.add(lockBody);

  // Horizontal security band
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.042, 0.132), secondaryMat);
  band.position.y = 0.02;
  g.add(band);

  // Curved steel shackle using Torus arch + 2 vertical legs
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.024, 10, 20, Math.PI), secondaryMat);
  arch.position.y = 0.09;
  g.add(arch);

  const legGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.09, 10);
  const leftLeg = new THREE.Mesh(legGeo, secondaryMat);
  leftLeg.position.set(-0.088, 0.055, 0);
  const rightLeg = new THREE.Mesh(legGeo, secondaryMat);
  rightLeg.position.set(0.088, 0.055, 0);
  g.add(leftLeg, rightLeg);

  // Glowing keyhole cylinder & slot
  const keyTop = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 12), accentMat);
  keyTop.rotation.x = Math.PI / 2;
  keyTop.position.set(0, -0.06, 0.062);
  const keySlot = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.065, 0.025), accentMat);
  keySlot.position.set(0, -0.105, 0.062);
  g.add(keyTop, keySlot);

  return g;
}

/**
 * Creates a 3D interconnected network node cluster (4 spatial nodes
 * linked by cylindrical optical conduits).
 */
function buildNetworkNodesModel(
  chassisMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  const positions = [
    new THREE.Vector3(0, 0.17, 0),
    new THREE.Vector3(-0.16, -0.1, 0.12),
    new THREE.Vector3(0.16, -0.1, 0.12),
    new THREE.Vector3(0, -0.08, -0.17),
  ];

  const coreNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), chassisMat);
  g.add(coreNode);

  const satGeo = new THREE.SphereGeometry(0.048, 12, 10);
  for (let i = 0; i < positions.length; i++) {
    const node = new THREE.Mesh(satGeo, i === 0 ? accentMat : secondaryMat);
    node.position.copy(positions[i]);
    g.add(node);
  }

  const pairs: ReadonlyArray<[number, number]> = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 2],
    [2, 3],
    [3, 1],
  ];
  const upVec = new THREE.Vector3(0, 1, 0);
  for (const [a, b] of pairs) {
    const start = positions[a];
    const end = positions[b];
    const diff = new THREE.Vector3().subVectors(end, start);
    const len = diff.length();
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, len, 6), accentMat);
    strut.position.copy(start).add(end).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(upVec, diff.normalize());
    g.add(strut);
  }

  return g;
}

/**
 * Creates a 3-tier 3D database / secure server stack with metallic
 * chassis blades, separator spacers, and luminous status indicator bars.
 */
function buildServerVaultModel(
  chassisMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();

  const bladeGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.075, 18);
  const ringGeo = new THREE.TorusGeometry(0.172, 0.011, 8, 22);
  const ledGeo = new THREE.BoxGeometry(0.085, 0.02, 0.025);

  const tiers = [-0.12, 0, 0.12];
  for (const y of tiers) {
    const blade = new THREE.Mesh(bladeGeo, chassisMat);
    blade.position.y = y;
    g.add(blade);

    const trim = new THREE.Mesh(ringGeo, secondaryMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = y + 0.036;
    g.add(trim);

    const led = new THREE.Mesh(ledGeo, accentMat);
    led.position.set(0, y, 0.165);
    g.add(led);
  }

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 12), secondaryMat);
  g.add(spine);

  return g;
}

/**
 * Creates a 3D radar scanner assembly with concentric range rings,
 * metallic housing, and an animated sweeping telemetry wedge.
 */
function buildRadarScannerModel(
  chassisMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  secondaryMat: THREE.MeshStandardMaterial,
): { group: THREE.Group; sweepArm: THREE.Object3D } {
  const g = new THREE.Group();

  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.045, 22), chassisMat);
  baseDisc.rotation.x = Math.PI / 2;
  g.add(baseDisc);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 8, 24), secondaryMat);
  outerRing.position.z = 0.024;
  g.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.011, 8, 20), accentMat);
  innerRing.position.z = 0.026;
  g.add(innerRing);

  const centerPin = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), accentMat);
  centerPin.position.z = 0.036;
  g.add(centerPin);

  const sweepArm = new THREE.Group();
  sweepArm.position.z = 0.034;

  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.018, 0.016), accentMat);
  needle.position.x = 0.085;
  sweepArm.add(needle);

  const blip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), secondaryMat);
  blip.position.set(0.11, 0.055, 0.008);
  sweepArm.add(blip);

  g.add(sweepArm);

  return { group: g, sweepArm };
}

/**
 * Builds all 7 custom 3D cybersecurity orbital artifacts with independent
 * orbital pivot groups, hover raycasting proxies (layer 1), and theme-syncable
 * PBR materials.
 */
export function buildCyberOrbitFleet(
  isDark: boolean,
  specs: ReadonlyArray<CyberOrbitSpec> = CYBER_ORBIT_SPECS,
): {
  root: THREE.Group;
  orbitPathsGroup: THREE.Group;
  instances: CyberOrbitInstance[];
  raycastProxies: THREE.Object3D[];
  applyTheme: (dark: boolean) => void;
} {
  const root = new THREE.Group();
  const orbitPathsGroup = new THREE.Group();
  root.add(orbitPathsGroup);

  const pal = getCyberOrbitPalette(isDark);
  const proxyGeo = new THREE.SphereGeometry(0.36, 10, 10);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

  const trackLineMat = new THREE.LineBasicMaterial({
    color: pal.metal,
    transparent: true,
    opacity: isDark ? 0.2 : 0.24,
  });

  const instances: CyberOrbitInstance[] = [];
  const raycastProxies: THREE.Object3D[] = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const pivot = new THREE.Group();
    pivot.rotation.set(spec.orbitInclinationX, 0, spec.orbitInclinationZ);
    root.add(pivot);

    // Subtle thin orbital guide ring for select tracks so depth reads clearly without clutter
    if (i % 2 === 0) {
      const segs = 64;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * spec.orbitRadius, 0, Math.sin(a) * spec.orbitRadius));
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const orbitLine = new THREE.Line(orbitGeo, trackLineMat);
      orbitLine.rotation.set(spec.orbitInclinationX, 0, spec.orbitInclinationZ);
      orbitPathsGroup.add(orbitLine);
    }

    const useCyan = i % 3 === 1;
    const useVioletAccent = spec.id === 'lock';

    const chassisMat = new THREE.MeshStandardMaterial({
      color: pal.chassis,
      emissive: pal.chassis,
      emissiveIntensity: 0.22,
      metalness: 0.36,
      roughness: 0.42,
    });

    const accentColor = useCyan ? pal.cyan : useVioletAccent ? pal.violet : pal.mint;
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: useCyan ? pal.cyan : useVioletAccent ? pal.violet : pal.emissive,
      emissiveIntensity: 0.55,
      metalness: 0.22,
      roughness: 0.24,
    });

    const secondaryMat = new THREE.MeshStandardMaterial({
      color: pal.metal,
      emissive: pal.metal,
      emissiveIntensity: 0.12,
      metalness: 0.46,
      roughness: 0.3,
    });

    let modelGroup: THREE.Group;
    let radarSweep: THREE.Object3D | undefined;

    switch (spec.id) {
      case 'shield':
        modelGroup = buildShieldModel(chassisMat, accentMat, secondaryMat);
        break;
      case 'terminal':
        modelGroup = buildTerminalModel(chassisMat, accentMat, secondaryMat);
        break;
      case 'microchip':
        modelGroup = buildMicrochipModel(chassisMat, accentMat, secondaryMat);
        break;
      case 'lock':
        modelGroup = buildLockModel(chassisMat, accentMat, secondaryMat);
        break;
      case 'network':
        modelGroup = buildNetworkNodesModel(chassisMat, accentMat, secondaryMat);
        break;
      case 'server':
        modelGroup = buildServerVaultModel(chassisMat, accentMat, secondaryMat);
        break;
      case 'radar': {
        const built = buildRadarScannerModel(chassisMat, accentMat, secondaryMat);
        modelGroup = built.group;
        radarSweep = built.sweepArm;
        break;
      }
    }

    modelGroup.scale.setScalar(spec.scale);
    modelGroup.position.set(
      Math.cos(spec.initialPhase) * spec.orbitRadius,
      0,
      Math.sin(spec.initialPhase) * spec.orbitRadius,
    );

    const proxyMesh = new THREE.Mesh(proxyGeo, proxyMat);
    proxyMesh.layers.set(1);
    proxyMesh.userData.orbitId = spec.id;
    proxyMesh.userData.orbitName = spec.name;
    proxyMesh.userData.orbitSubtitle = spec.subtitle;
    proxyMesh.userData.category = spec.category;
    modelGroup.add(proxyMesh);
    raycastProxies.push(proxyMesh);

    pivot.add(modelGroup);

    instances.push({
      spec,
      pivot,
      modelGroup,
      accentMat,
      secondaryMat,
      chassisMat,
      proxyMesh,
      radarSweep,
    });
  }

  const applyTheme = (dark: boolean) => {
    const next = getCyberOrbitPalette(dark);
    trackLineMat.color.setHex(next.metal);
    trackLineMat.opacity = dark ? 0.2 : 0.24;
    for (let i = 0; i < instances.length; i++) {
      const inst = instances[i];
      const useCyan = i % 3 === 1;
      const useVioletAccent = inst.spec.id === 'lock';
      inst.chassisMat.color.setHex(next.chassis);
      inst.chassisMat.emissive.setHex(next.chassis);
      inst.secondaryMat.color.setHex(next.metal);
      inst.secondaryMat.emissive.setHex(next.metal);
      inst.accentMat.color.setHex(useCyan ? next.cyan : useVioletAccent ? next.violet : next.mint);
      inst.accentMat.emissive.setHex(useCyan ? next.cyan : useVioletAccent ? next.violet : next.emissive);
    }
  };

  return {
    root,
    orbitPathsGroup,
    instances,
    raycastProxies,
    applyTheme,
  };
}
