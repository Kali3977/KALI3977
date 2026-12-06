import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { sampleHemisphereSurface } from './brainSurface';
import {
  BRAIN_REGIONS,
  TARGET_ELEMENT_BUDGET,
  type BrainComponentStats,
  type BrainRegionId,
} from './discoveryCatalog400';

export interface BrainPulseTrack {
  curve: THREE.CatmullRomCurve3;
  speed: number;
  phase: number;
  color: THREE.Color;
  regionId: BrainRegionId;
}

export interface BuiltNeuralBrain {
  root: THREE.Group;
  cortexGroup: THREE.Group;
  circuitryGroup: THREE.Group;
  neuralNetworkGroup: THREE.Group;
  neuralNodesMesh: THREE.InstancedMesh;
  circuitSegmentsMesh: THREE.InstancedMesh;
  synapseConnectorsMesh: THREE.InstancedMesh;
  microchipQfpMesh: THREE.InstancedMesh;
  microchipSmdMesh: THREE.InstancedMesh;
  microchipOpticMesh: THREE.InstancedMesh;
  corticalFiberMesh: THREE.InstancedMesh;
  cerebellarFiberMesh: THREE.InstancedMesh;
  solderViaMesh: THREE.InstancedMesh;
  armorPlateMesh: THREE.InstancedMesh;
  pulseMesh: THREE.InstancedMesh;
  pulseTracks: BrainPulseTrack[];
  regionGlowMaterials: Map<BrainRegionId, THREE.MeshStandardMaterial>;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
  getComponentStats: (interactiveDiscoveryCount: number, loadedAssetModules: number) => BrainComponentStats;
  updatePulses: (elapsedSec: number, zoomDetailFactor: number, activeRegion: BrainRegionId | null) => void;
}

// Reusable scratch objects (zero per-frame GC allocations)
const _pos = new THREE.Vector3();
const _posB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _bitangent = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _rotMat = new THREE.Matrix4();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);

function createSeededRandom(initialSeed: number): () => number {
  let seed = initialSeed % 2147483647;
  if (seed <= 0) seed += 2147483646;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Evaluates a point on the bi-lobed cerebellum in brain-root space.
 */
function sampleCerebellumSurface(
  ux: number,
  uy: number,
  uz: number,
  radialOffset = 0,
): { x: number; y: number; z: number; nx: number; ny: number; nz: number; foliaDepth: number } {
  const uLen = Math.hypot(ux, uy, uz) || 1;
  const dx = ux / uLen;
  const dy = uy / uLen;
  const dz = uz / uLen;

  const midlinePinch = 1.0 - 0.25 * Math.exp(-Math.pow(dx / 0.28, 2));
  let x = dx * 0.68;
  let y = dy * 0.37 * midlinePinch;
  let z = dz * 0.43 * midlinePinch;

  const foliaWave = Math.sin(dy * 34.0 + Math.cos(dx * 4.6) * 1.15);
  const foliaRidge = 1.0 - Math.pow(1.0 - Math.abs(foliaWave), 2.5);
  const disp = (foliaRidge * 2 - 1) * 0.022 + radialOffset;

  const len = Math.hypot(x, y, z) || 1;
  const nx = x / len;
  const ny = y / len;
  const nz = z / len;
  x += nx * disp;
  y += ny * disp;
  z += nz * disp;

  // Apply cerebellum placement transform (rotX = 0.22, pos = (0, -0.46, -0.60))
  const cosR = Math.cos(0.22);
  const sinR = Math.sin(0.22);
  const ry = y * cosR - z * sinR - 0.46;
  const rz = y * sinR + z * cosR - 0.60;
  const rny = ny * cosR - nz * sinR;
  const rnz = ny * sinR + nz * cosR;

  return { x, y: ry, z: rz, nx, ny: rny, nz: rnz, foliaDepth: 1.0 - foliaRidge };
}

/**
 * Evaluates a point on the anatomical brainstem (Midbrain + Pons + Medulla) in brain-root space.
 */
function sampleBrainstemSurface(
  angle: number,
  t: number,
  radialOffset = 0,
): { x: number; y: number; z: number; nx: number; ny: number; nz: number } {
  const yLocal = t * 0.86 - 0.43;
  const radius = THREE.MathUtils.lerp(0.118, 0.178, t);
  let x = Math.sin(angle) * radius;
  let z = Math.cos(angle) * radius;
  z += (t - 0.5) * 0.15;

  const ponsFactor = Math.exp(-Math.pow((t - 0.64) / 0.19, 2));
  const anteriorMask = z > 0 ? Math.min(1, z / 0.15) : 0.25;
  x *= 1.0 + ponsFactor * 0.46;
  z += ponsFactor * anteriorMask * 0.14;

  const tractGroove = Math.abs(Math.sin(angle * 8.0));
  const ridgeDisp = (tractGroove - 0.5) * 0.014 + radialOffset;
  const nxLocal = Math.sin(angle);
  const nzLocal = Math.cos(angle);
  x += nxLocal * ridgeDisp;
  z += nzLocal * ridgeDisp;

  // Apply brainstem placement transform (rotX = -0.24, pos = (0, -0.66, -0.10))
  const cosR = Math.cos(-0.24);
  const sinR = Math.sin(-0.24);
  const ry = yLocal * cosR - z * sinR - 0.66;
  const rz = yLocal * sinR + z * cosR - 0.10;
  const rny = -nzLocal * sinR;
  const rnz = nzLocal * cosR;

  return { x, y: ry, z: rz, nx: nxLocal, ny: rny, nz: rnz };
}

/**
 * Generates high-density cybernetic cortical PBR textures:
 * - Albedo: brushed titanium/silver metallic base, dark graphite micro-plates, etched gold/cyan PCB traces & vias
 * - Bump: crisp etched PCB traces, IC solder masks, and cortical micro-striations
 * - Roughness: sharp contrast between matte graphite substrate and gleaming metallic silver/copper traces
 * - Metalness: authentic metallic circuitry over ceramic/graphite cortex
 */
function createCyberCorticalTextureSet(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  metalness: THREE.CanvasTexture;
} {
  const size = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mCtx = metalCanvas.getContext('2d')!;

  // Base brushed dark-titanium & obsidian-graphite cortical substrate (high contrast against glowing traces)
  aCtx.fillStyle = '#47566b';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, size, size);

  mCtx.fillStyle = '#787878';
  mCtx.fillRect(0, 0, size, size);

  const rand = createSeededRandom(397701);

  // 1. Fine anisotropic brushed-titanium micro-grain
  for (let i = 0; i < 640; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 14 + rand() * 52;
    const bright = rand() > 0.48;
    aCtx.strokeStyle = bright ? 'rgba(170, 188, 210, 0.16)' : 'rgba(10, 16, 26, 0.28)';
    aCtx.lineWidth = 0.8 + rand() * 1.1;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + len, y + (rand() - 0.5) * 4);
    aCtx.stroke();
  }

  // 2. Layered dark graphite & ceramic micro-plates tiled across surface
  for (let i = 0; i < 95; i++) {
    const px = Math.floor(rand() * 32) * 16;
    const py = Math.floor(rand() * 32) * 16;
    const pw = 10 + Math.floor(rand() * 3) * 12;
    const ph = 8 + Math.floor(rand() * 3) * 10;

    aCtx.fillStyle = rand() > 0.45 ? 'rgba(16, 23, 35, 0.68)' : 'rgba(102, 118, 140, 0.36)';
    aCtx.fillRect(px, py, pw, ph);
    aCtx.strokeStyle = 'rgba(168, 188, 214, 0.42)';
    aCtx.lineWidth = 0.8;
    aCtx.strokeRect(px, py, pw, ph);

    bCtx.fillStyle = 'rgba(196, 196, 196, 0.52)';
    bCtx.fillRect(px, py, pw, ph);

    rCtx.fillStyle = rand() > 0.5 ? 'rgba(54, 54, 54, 0.68)' : 'rgba(148, 148, 148, 0.58)';
    rCtx.fillRect(px, py, pw, ph);

    mCtx.fillStyle = rand() > 0.4 ? 'rgba(218, 218, 218, 0.72)' : 'rgba(68, 68, 68, 0.62)';
    mCtx.fillRect(px, py, pw, ph);
  }

  // 3. Ultra-dense 45-degree Manhattan PCB trace networks + glowing cyan/blue/gold bus lines
  const tracePalette = [
    { albedo: 'rgba(186, 204, 224, 0.82)', width: 1.4, glow: false },
    { albedo: 'rgba(14, 165, 233, 0.86)', width: 1.5, glow: true },
    { albedo: 'rgba(59, 130, 246, 0.80)', width: 1.35, glow: true },
    { albedo: 'rgba(202, 158, 46, 0.82)', width: 1.3, glow: false },
    { albedo: 'rgba(139, 92, 246, 0.76)', width: 1.35, glow: true },
  ];

  for (let t = 0; t < 240; t++) {
    let tx = Math.floor(rand() * 64) * 8;
    let ty = Math.floor(rand() * 64) * 8;
    const style = tracePalette[t % tracePalette.length];

    aCtx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    mCtx.beginPath();
    aCtx.moveTo(tx, ty);
    bCtx.moveTo(tx, ty);
    rCtx.moveTo(tx, ty);
    mCtx.moveTo(tx, ty);

    const segs = 3 + Math.floor(rand() * 5);
    for (let s = 0; s < segs; s++) {
      const dir = Math.floor(rand() * 8) * (Math.PI / 4);
      const len = 10 + Math.floor(rand() * 4) * 8;
      tx += Math.cos(dir) * len;
      ty += Math.sin(dir) * len;
      aCtx.lineTo(tx, ty);
      bCtx.lineTo(tx, ty);
      rCtx.lineTo(tx, ty);
      mCtx.lineTo(tx, ty);
    }

    aCtx.strokeStyle = style.albedo;
    aCtx.lineWidth = style.width;
    aCtx.stroke();

    bCtx.strokeStyle = 'rgba(238, 238, 238, 0.88)';
    bCtx.lineWidth = style.width + 0.5;
    bCtx.stroke();

    rCtx.strokeStyle = 'rgba(28, 28, 28, 0.92)';
    rCtx.lineWidth = style.width + 0.4;
    rCtx.stroke();

    mCtx.strokeStyle = 'rgba(244, 244, 244, 0.94)';
    mCtx.lineWidth = style.width + 0.4;
    mCtx.stroke();

    // Terminal via / solder pad at end of trace
    aCtx.fillStyle = style.glow ? '#38bdf8' : '#e2e8f0';
    aCtx.beginPath();
    aCtx.arc(tx, ty, 2.3, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = '#ffffff';
    bCtx.beginPath();
    bCtx.arc(tx, ty, 2.6, 0, Math.PI * 2);
    bCtx.fill();
  }

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4.2, 4.2);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  return {
    albedo: configureTex(albedoCanvas, true),
    bump: configureTex(bumpCanvas, false),
    roughness: configureTex(roughCanvas, false),
    metalness: configureTex(metalCanvas, false),
  };
}

/**
 * Sculpts one high-detail anatomical cerebral hemisphere directly via shared `sampleHemisphereSurface`,
 * guaranteeing zero floating gaps between the cortex and the 20,000+ mounted cybernetic elements.
 */
function buildCerebralHemisphereGeometry(
  sideSign: -1 | 1,
  geodesicDetail: number,
): THREE.BufferGeometry {
  // Weld geodesic icosahedron vertices so computeVertexNormals produces smooth organic gyri folds (zero pole pinch, zero flat faceting)
  const rawIco = new THREE.IcosahedronGeometry(1.0, geodesicDetail);
  rawIco.deleteAttribute('normal');
  rawIco.deleteAttribute('uv');
  const geom = mergeVertices(rawIco, 1e-4);
  rawIco.dispose();

  const pos = geom.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  const deepSulcusDark = new THREE.Color('#02050a');
  const wallGraphite = new THREE.Color('#131c2a');
  const crownTitanium = new THREE.Color('#5a6e86');
  const silverHighlight = new THREE.Color('#8da3bd');
  const sulcusCyanGlow = new THREE.Color('#0284c7');
  const medialCobalt = new THREE.Color('#0a2442');
  const regionAccent = new THREE.Color();
  const working = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    const s = sampleHemisphereSurface(ux, uy, uz, sideSign, true, 0);
    pos.setXYZ(i, s.x, s.y, s.z);

    // Pole-free triplanar-style UV mapping so etched PCB textures wrap cleanly with zero star pinch
    const ax = Math.abs(s.nx);
    const ay = Math.abs(s.ny);
    const az = Math.abs(s.nz);
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = s.x * 0.82 + 0.5;
      uvs[i * 2 + 1] = s.z * 0.82 + 0.5;
    } else if (ax >= ay && ax >= az) {
      uvs[i * 2] = s.z * 0.82 + 0.5;
      uvs[i * 2 + 1] = s.y * 0.82 + 0.5;
    } else {
      uvs[i * 2] = s.x * 0.82 + 0.5;
      uvs[i * 2 + 1] = s.y * 0.82 + 0.5;
    }

    const combinedSulcus = Math.min(1, s.sulcusDepth * 0.96 + s.majorSulcus * 0.82);
    const crownWeight = Math.max(0, 1.0 - combinedSulcus);

    // High-contrast dark anodized titanium gyri crowns against deep obsidian sulci trenches
    working.copy(wallGraphite).lerp(crownTitanium, Math.pow(crownWeight, 0.88) * 0.88);
    if (crownWeight > 0.74) {
      working.lerp(silverHighlight, (crownWeight - 0.74) * 1.25);
    }
    working.lerp(deepSulcusDark, Math.pow(combinedSulcus, 1.05) * 0.96);

    // Subtle glowing neural energy veins nested deep inside sulcal trenches
    let bestRegionWeight = 0;
    let bestHex = '#0ea5e9';
    for (const region of BRAIN_REGIONS) {
      if (region.id === 'cerebellum' || region.id === 'brainstem-limbic') continue;
      const dist = Math.hypot(s.x - region.anchor.x, s.y - region.anchor.y, s.z - region.anchor.z);
      const w = Math.exp(-Math.pow(dist / 0.76, 2));
      if (w > bestRegionWeight) {
        bestRegionWeight = w;
        bestHex = region.accentHex;
      }
    }

    if (combinedSulcus > 0.54 && !s.isMedial) {
      regionAccent.set(bestHex).lerp(sulcusCyanGlow, 0.52);
      const veinIntensity = Math.min(0.56, (combinedSulcus - 0.52) * 1.15 * (0.45 + bestRegionWeight * 0.55));
      working.lerp(regionAccent, veinIntensity);
    }

    // Medial fissure: deep obsidian-cobalt recess (no blown-out white vertical stripe)
    if (s.isMedial) {
      working.copy(deepSulcusDark).lerp(medialCobalt, 0.55);
    }

    colors[i * 3] = working.r;
    colors[i * 3 + 1] = working.g;
    colors[i * 3 + 2] = working.b;
  }

  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds the cybernetic Cerebellum with sharp parallel folia grooves and glowing fiber-optic channels.
 */
function buildCerebellumGeometry(segments: number): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(0.48, segments, Math.round(segments * 0.85));
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  const deepFolia = new THREE.Color('#061121');
  const ridgeMetal = new THREE.Color('#64768d');
  const cyanFiber = new THREE.Color('#22d3ee');
  const amberAccent = new THREE.Color('#f97316');
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const ux = pos.getX(i) / 0.48;
    const uy = pos.getY(i) / 0.48;
    const uz = pos.getZ(i) / 0.48;

    const midlinePinch = 1.0 - 0.25 * Math.exp(-Math.pow(ux / 0.28, 2));
    let x = ux * 0.68;
    let y = uy * 0.37 * midlinePinch;
    let z = uz * 0.43 * midlinePinch;

    const foliaWave = Math.sin(uy * 34.0 + Math.cos(ux * 4.6) * 1.15);
    const foliaRidge = 1.0 - Math.pow(1.0 - Math.abs(foliaWave), 2.5);
    const disp = (foliaRidge * 2 - 1) * 0.022;

    const len = Math.hypot(x, y, z) || 1;
    x += (x / len) * disp;
    y += (y / len) * disp;
    z += (z / len) * disp;

    pos.setXYZ(i, x, y, z);

    const depth = 1.0 - foliaRidge;
    c.copy(ridgeMetal).lerp(deepFolia, depth * 0.85);
    if (depth > 0.5) {
      c.lerp(i % 5 === 0 ? amberAccent : cyanFiber, (depth - 0.5) * 1.35);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds the cybernetic Brainstem with longitudinal illuminated fiber-optic conduits.
 */
function buildBrainstemGeometry(radialSegments: number): THREE.BufferGeometry {
  const heightSegments = 28;
  const geom = new THREE.CylinderGeometry(0.178, 0.118, 0.86, radialSegments, heightSegments, false);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  const baseStem = new THREE.Color('#47586e');
  const grooveStem = new THREE.Color('#091322');
  const cyanFiber = new THREE.Color('#22d3ee');
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const t = (y + 0.43) / 0.86;
    z += (t - 0.5) * 0.15;

    const ponsFactor = Math.exp(-Math.pow((t - 0.64) / 0.19, 2));
    const anteriorMask = z > 0 ? Math.min(1, z / 0.15) : 0.25;
    x *= 1.0 + ponsFactor * 0.46;
    z += ponsFactor * anteriorMask * 0.14;

    const angle = Math.atan2(x, z);
    const tractGroove = Math.abs(Math.sin(angle * 8.0));
    const ridgeDisp = (tractGroove - 0.5) * 0.014;
    x += Math.sin(angle) * ridgeDisp;
    z += Math.cos(angle) * ridgeDisp;

    pos.setXYZ(i, x, y, z);

    c.copy(baseStem).lerp(grooveStem, (1 - tractGroove) * 0.72);
    if (tractGroove < 0.28) {
      c.lerp(cyanFiber, 0.78);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

function safeMergeParts(rawParts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = rawParts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    p.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((p) => p.dispose());
  if (!merged) {
    throw new Error('Failed to merge composite micro-component geometry');
  }
  return merged;
}

/**
 * Helper to create a clean composite merged BufferGeometry for instanced QFP microchips
 * (dark ceramic IC body + metallic heat spreader + perimeter gold lead frames).
 */
function createCompositeQfpChipGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const body = new THREE.BoxGeometry(0.030, 0.008, 0.030);
  body.translate(0, 0.004, 0);
  parts.push(body);

  const lid = new THREE.BoxGeometry(0.020, 0.004, 0.020);
  lid.translate(0, 0.0095, 0);
  parts.push(lid);

  const pinBarX = new THREE.BoxGeometry(0.038, 0.0028, 0.022);
  pinBarX.translate(0, 0.0022, 0);
  parts.push(pinBarX);

  const pinBarZ = new THREE.BoxGeometry(0.022, 0.0028, 0.038);
  pinBarZ.translate(0, 0.0022, 0);
  parts.push(pinBarZ);

  return safeMergeParts(parts);
}

/**
 * Helper to create a composite merged BufferGeometry for instanced SMD ceramic capacitors/resistors
 * (central ceramic block + twin metallic solder end-caps).
 */
function createCompositeSmdGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const core = new THREE.BoxGeometry(0.011, 0.006, 0.020);
  core.translate(0, 0.003, 0);
  parts.push(core);

  const capA = new THREE.BoxGeometry(0.013, 0.007, 0.005);
  capA.translate(0, 0.0035, 0.0095);
  parts.push(capA);

  const capB = new THREE.BoxGeometry(0.013, 0.007, 0.005);
  capB.translate(0, 0.0035, -0.0095);
  parts.push(capB);

  return safeMergeParts(parts);
}

/**
 * Helper to create a composite merged BufferGeometry for optical transceiver modules.
 */
function createCompositeOpticModuleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.CylinderGeometry(0.013, 0.015, 0.007, 6);
  base.translate(0, 0.0035, 0);
  parts.push(base);

  const lens = new THREE.CylinderGeometry(0.007, 0.009, 0.006, 6);
  lens.translate(0, 0.0095, 0);
  parts.push(lens);

  return safeMergeParts(parts);
}

/**
 * Helper to create a subtle pre-curved tubular fiber-optic strand archetype
 * so 1,800 fiber strands render cleanly in 2 InstancedMesh draw calls.
 */
function createCurvedFiberStrandGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.042),
    new THREE.Vector3(0, 0.0055, -0.014),
    new THREE.Vector3(0, 0.0055, 0.014),
    new THREE.Vector3(0, 0, 0.042),
  ]);
  return new THREE.TubeGeometry(curve, 5, 0.0016, 4, false);
}

/**
 * Helper to determine the closest regional accent color for any 3D point on the brain.
 */
function getRegionalAccentHex(x: number, y: number, z: number): string {
  let bestDist = Infinity;
  let bestHex = '#22d3ee';
  for (const r of BRAIN_REGIONS) {
    const d = Math.hypot(x - r.anchor.x, y - r.anchor.y, z - r.anchor.z);
    if (d < bestDist) {
      bestDist = d;
      bestHex = r.accentHex;
    }
  }
  return bestHex;
}

/**
 * Builds an orthonormal surface-aligned transform matrix where local +Y points along `normal`
 * and local +Z points along `tangentHint` projected onto the tangent plane.
 */
function composeSurfaceMatrix(
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
  tangentHint: THREE.Vector3,
  sx: number,
  sy: number,
  sz: number,
  outMatrix: THREE.Matrix4,
): void {
  _normal.set(nx, ny, nz).normalize();
  _tangent.copy(tangentHint).addScaledVector(_normal, -tangentHint.dot(_normal));
  if (_tangent.lengthSq() < 1e-6) {
    _tangent.set(1, 0, 0).cross(_normal);
    if (_tangent.lengthSq() < 1e-6) _tangent.set(0, 0, 1).cross(_normal);
  }
  _tangent.normalize();
  _bitangent.crossVectors(_normal, _tangent).normalize();

  _rotMat.makeBasis(_bitangent, _normal, _tangent);
  _quat.setFromRotationMatrix(_rotMat);
  _pos.set(px, py, pz);
  _scale.set(sx, sy, sz);
  outMatrix.compose(_pos, _quat, _scale);
}

/**
 * Constructs the 20,000+ element Ultra-Detailed Procedural 3D Cybersecurity Brain.
 * Every element budget target (6,000 neural nodes, 5,000 circuit segments, 3,000 synapse connectors,
 * 1,800 microchips, 1,800 fiber-optic strands, 2,000 surface micro-details) is backed by real
 * instanced 3D geometry conforming mathematically to the anatomical brain surface.
 */
export function buildCyberNeuralBrain(options: {
  tier: 'full' | 'lite';
  maxAnisotropy: number;
  isSoftwareGl: boolean;
}): BuiltNeuralBrain {
  const { maxAnisotropy, isSoftwareGl } = options;
  const root = new THREE.Group();
  root.name = 'CyberNeuralBrainRoot';

  const cortexGroup = new THREE.Group();
  cortexGroup.name = 'AnatomicalCortexGroup';
  root.add(cortexGroup);

  const circuitryGroup = new THREE.Group();
  circuitryGroup.name = 'EmbeddedCyberCircuitryGroup';
  root.add(circuitryGroup);

  const neuralNetworkGroup = new THREE.Group();
  neuralNetworkGroup.name = 'NeuralNetworkGroup';
  root.add(neuralNetworkGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const regionGlowMaterials = new Map<BrainRegionId, THREE.MeshStandardMaterial>();
  const pulseUniforms: Array<{ uTime: { value: number }; uBoost: { value: number } }> = [];

  const texSet = createCyberCorticalTextureSet(maxAnisotropy);
  textures.push(texSet.albedo, texSet.bump, texSet.roughness, texSet.metalness);

  // -------------------------------------------------------------------------
  // 1. ANATOMICAL CYBERNETIC CORTEX, PHOTONIC CORE, CEREBELLUM & BRAINSTEM
  // -------------------------------------------------------------------------
  const cortexMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: texSet.albedo,
    bumpMap: texSet.bump,
    bumpScale: 0.044,
    roughnessMap: texSet.roughness,
    roughness: 0.48,
    metalnessMap: texSet.metalness,
    metalness: 0.62,
    envMapIntensity: 0.84,
  });
  materials.push(cortexMat);

  // High-definition welded geodesic anatomical folds (smooth organic gyri, zero pole pinching)
  const geodesicDetail = 22;
  const leftGeom = buildCerebralHemisphereGeometry(-1, geodesicDetail);
  const rightGeom = buildCerebralHemisphereGeometry(1, geodesicDetail);
  geometries.push(leftGeom, rightGeom);

  const leftHemi = new THREE.Mesh(leftGeom, cortexMat);
  leftHemi.name = 'LeftCerebralHemisphere';
  leftHemi.castShadow = !isSoftwareGl;
  leftHemi.receiveShadow = !isSoftwareGl;

  const rightHemi = new THREE.Mesh(rightGeom, cortexMat);
  rightHemi.name = 'RightCerebralHemisphere';
  rightHemi.castShadow = !isSoftwareGl;
  rightHemi.receiveShadow = !isSoftwareGl;
  cortexGroup.add(leftHemi, rightHemi);

  // Recessed photonic Corpus Callosum glowing cleanly inside the deep longitudinal fissure
  const callosumCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0.50),
    new THREE.Vector3(0, 0.32, 0.20),
    new THREE.Vector3(0, 0.34, -0.20),
    new THREE.Vector3(0, 0.14, -0.48),
  ]);
  const callosumGeom = new THREE.TubeGeometry(callosumCurve, 24, 0.105, 12, false);
  geometries.push(callosumGeom);
  const callosumMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.78,
    roughness: 0.28,
    metalness: 0.45,
  });
  materials.push(callosumMat);
  const callosumMesh = new THREE.Mesh(callosumGeom, callosumMat);
  callosumMesh.scale.set(0.68, 0.80, 1.0);
  cortexGroup.add(callosumMesh);

  // Subtle recessed central luminous spine core
  const spineCoreGeom = new THREE.SphereGeometry(0.38, 18, 14);
  geometries.push(spineCoreGeom);
  const spineCoreMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.11,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materials.push(spineCoreMat);
  const spineCore = new THREE.Mesh(spineCoreGeom, spineCoreMat);
  spineCore.scale.set(0.24, 0.56, 1.35);
  spineCore.position.set(0, 0.16, 0);
  cortexGroup.add(spineCore);

  // Cybernetic Cerebellum
  const cerebellumGeom = buildCerebellumGeometry(44);
  geometries.push(cerebellumGeom);
  const cerebellumMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    bumpMap: texSet.bump,
    bumpScale: 0.026,
    roughness: 0.42,
    metalness: 0.52,
    envMapIntensity: 1.1,
  });
  materials.push(cerebellumMat);
  const cerebellumMesh = new THREE.Mesh(cerebellumGeom, cerebellumMat);
  cerebellumMesh.name = 'Cerebellum';
  cerebellumMesh.position.set(0, -0.46, -0.60);
  cerebellumMesh.rotation.x = 0.22;
  cerebellumMesh.castShadow = !isSoftwareGl;
  cerebellumMesh.receiveShadow = !isSoftwareGl;
  cortexGroup.add(cerebellumMesh);

  // Cybernetic Brainstem + glowing collar bus rings
  const brainstemGeom = buildBrainstemGeometry(28);
  geometries.push(brainstemGeom);
  const brainstemMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.48,
    envMapIntensity: 1.05,
  });
  materials.push(brainstemMat);
  const brainstemMesh = new THREE.Mesh(brainstemGeom, brainstemMat);
  brainstemMesh.name = 'Brainstem';
  brainstemMesh.position.set(0, -0.66, -0.10);
  brainstemMesh.rotation.x = -0.24;
  cortexGroup.add(brainstemMesh);

  const collarRingGeom = new THREE.TorusGeometry(0.165, 0.0085, 8, 28);
  geometries.push(collarRingGeom);
  const collarRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.85,
  });
  materials.push(collarRingMat);
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(collarRingGeom, collarRingMat);
    const t = 0.18 + i * 0.22;
    ring.position.set(0, -0.96 + t * 0.66, -0.14 + t * 0.14);
    ring.rotation.x = Math.PI / 2 - 0.24;
    ring.scale.setScalar(0.84 + i * 0.11);
    cortexGroup.add(ring);
  }

  // -------------------------------------------------------------------------
  // 2. 6,000 ILLUMINATED NEURAL NODES (InstancedMesh + GPU Shader Pulse Wave)
  // -------------------------------------------------------------------------
  const rand = createSeededRandom(200077);
  const nodeCount = TARGET_ELEMENT_BUDGET.neuralNodes; // 6,000
  const nodeGeom = new THREE.OctahedronGeometry(0.0056, 0);
  geometries.push(nodeGeom);

  const nodePulseUniform = { uTime: { value: 0 }, uBoost: { value: 1.0 } };
  pulseUniforms.push(nodePulseUniform);

  // NormalBlending jewel-like micro-LEDs (prevents additive white-out haze over dark titanium cortex)
  const nodeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: true,
  });
  nodeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = nodePulseUniform.uTime;
    shader.uniforms.uBoost = nodePulseUniform.uBoost;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vPulse;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float wave = 0.5 + 0.5 * sin(uTime * 2.6 + instPos.z * 5.2 + instPos.x * 4.1 - instPos.y * 3.3);
        vPulse = 0.68 + 0.44 * pow(wave, 2.2);
        transformed *= (0.82 + 0.34 * wave);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBoost;
        varying float vPulse;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= vPulse * min(1.15, uBoost);`,
      );
  };
  materials.push(nodeMat);

  const neuralNodesMesh = new THREE.InstancedMesh(nodeGeom, nodeMat, nodeCount);
  neuralNodesMesh.name = 'NeuralNodes_6000';
  neuralNodesMesh.frustumCulled = false;

  // Store sample node positions & hemisphere tags for tight surface-hugging synapse connectors
  const nodePositions = new Float32Array(nodeCount * 3);
  const nodeColors = new Float32Array(nodeCount * 3);
  const nodeZones = new Int8Array(nodeCount);

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const cortexNodeCount = 5000;
  const cerebellumNodeCount = 650;
  const brainstemNodeCount = nodeCount - cortexNodeCount - cerebellumNodeCount; // 350

  for (let i = 0; i < nodeCount; i++) {
    let px = 0;
    let py = 0;
    let pz = 0;
    let accentHex = '#22d3ee';
    let zone = 0;

    if (i < cortexNodeCount) {
      const sideSign: -1 | 1 = i % 2 === 0 ? -1 : 1;
      zone = sideSign;
      const idx = Math.floor(i / 2);
      const halfCount = cortexNodeCount / 2;
      const yUnit = 1 - ((idx + 0.5) / halfCount) * 2;
      const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const theta = idx * goldenAngle + (sideSign > 0 ? 0.4 : -0.4);
      // Fold onto visible lateral/dorsal/frontal/occipital cortex (never piling on flat medial fissure wall)
      const uxRaw = Math.cos(theta) * rUnit;
      const ux = (Math.abs(uxRaw) * 0.94 + 0.06) * sideSign;
      const uy = yUnit;
      const uz = Math.sin(theta) * rUnit;

      const s = sampleHemisphereSurface(ux, uy, uz, sideSign, true, 0.005 + rand() * 0.005);
      px = s.x;
      py = s.y;
      pz = s.z;
      accentHex = getRegionalAccentHex(px, py, pz);
    } else if (i < cortexNodeCount + cerebellumNodeCount) {
      zone = 2;
      const idx = i - cortexNodeCount;
      const yUnit = 1 - ((idx + 0.5) / cerebellumNodeCount) * 2;
      const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const theta = idx * goldenAngle;
      const s = sampleCerebellumSurface(
        Math.cos(theta) * rUnit,
        yUnit,
        Math.sin(theta) * rUnit,
        0.006 + rand() * 0.005,
      );
      px = s.x;
      py = s.y;
      pz = s.z;
      accentHex = idx % 5 === 0 ? '#f97316' : '#22d3ee';
    } else {
      zone = 3;
      const idx = i - cortexNodeCount - cerebellumNodeCount;
      const t = (idx + 0.5) / brainstemNodeCount;
      const angle = idx * goldenAngle * 2.1;
      const s = sampleBrainstemSurface(angle, t, 0.006 + rand() * 0.005);
      px = s.x;
      py = s.y;
      pz = s.z;
      accentHex = idx % 3 === 0 ? '#38bdf8' : '#06b6d4';
    }

    nodePositions[i * 3] = px;
    nodePositions[i * 3 + 1] = py;
    nodePositions[i * 3 + 2] = pz;
    nodeZones[i] = zone;

    const sc = 0.55 + rand() * 0.72;
    _pos.set(px, py, pz);
    _quat.identity();
    _scale.setScalar(sc);
    _mat4.compose(_pos, _quat, _scale);
    neuralNodesMesh.setMatrixAt(i, _mat4);

    _color.set(accentHex);
    if (rand() > 0.72) _color.lerp(new THREE.Color('#38bdf8'), 0.32);
    else if (rand() > 0.88) _color.lerp(new THREE.Color('#e2e8f0'), 0.22);
    neuralNodesMesh.setColorAt(i, _color);
    nodeColors[i * 3] = _color.r;
    nodeColors[i * 3 + 1] = _color.g;
    nodeColors[i * 3 + 2] = _color.b;
  }
  neuralNodesMesh.instanceMatrix.needsUpdate = true;
  if (neuralNodesMesh.instanceColor) neuralNodesMesh.instanceColor.needsUpdate = true;
  neuralNetworkGroup.add(neuralNodesMesh);

  // -------------------------------------------------------------------------
  // 3. 5,000 CIRCUIT PATHWAY SEGMENTS (500 continuous surface-conforming PCB highways)
  // -------------------------------------------------------------------------
  const circuitCount = TARGET_ELEMENT_BUDGET.circuitPathwaySegments; // 5,000
  const circuitGeom = new THREE.BoxGeometry(0.0052, 0.0024, 1.0);
  geometries.push(circuitGeom);

  const circuitPulseUniform = { uTime: { value: 0 }, uBoost: { value: 1.0 } };
  pulseUniforms.push(circuitPulseUniform);

  const circuitMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.26,
    metalness: 0.88,
    envMapIntensity: 1.05,
  });
  circuitMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = circuitPulseUniform.uTime;
    shader.uniforms.uBoost = circuitPulseUniform.uBoost;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vCircuitPulse;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 cPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float p = sin(uTime * 3.4 - (cPos.x * 6.5 + cPos.y * 5.2 + cPos.z * 7.1));
        vCircuitPulse = smoothstep(0.72, 1.0, p);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBoost;
        varying float vCircuitPulse;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (0.08 + vCircuitPulse * 0.58 * uBoost);`,
      );
  };
  materials.push(circuitMat);

  const circuitSegmentsMesh = new THREE.InstancedMesh(circuitGeom, circuitMat, circuitCount);
  circuitSegmentsMesh.name = 'CircuitPathways_5000';
  circuitSegmentsMesh.frustumCulled = false;

  const numHighways = 500;
  const segsPerHighway = 10; // 500 * 10 = 5,000 segments
  const traceMetals = [
    new THREE.Color('#cbd5e1'), // brushed titanium silver
    new THREE.Color('#38bdf8'), // cyan photonic bus
    new THREE.Color('#d4af37'), // gold PCB trace
    new THREE.Color('#60a5fa'), // electric blue trace
    new THREE.Color('#94a3b8'), // polished aluminum
    new THREE.Color('#a78bfa'), // violet cipher trace
    new THREE.Color('#34d399'), // emerald command trace
  ];

  // Also record junction anchors for placing microchips & solder vias right onto real circuit traces!
  const traceJunctions: Array<{
    x: number;
    y: number;
    z: number;
    nx: number;
    ny: number;
    nz: number;
    tx: number;
    ty: number;
    tz: number;
  }> = [];

  let cIdx = 0;
  for (let h = 0; h < numHighways; h++) {
    const sideSign: -1 | 1 = h % 2 === 0 ? -1 : 1;
    // Keep PCB highways strictly across the exterior lateral/dorsal/frontal/occipital cortex
    let phi = (rand() - 0.5) * Math.PI * 0.82;
    let theta = (rand() - 0.5) * Math.PI * 0.86; // stays on +X side before sideSign flip
    let heading = (Math.floor(rand() * 8) * Math.PI) / 4; // 45-degree PCB routing angles
    const stepAngular = 0.056 + rand() * 0.032;
    const radialLift = 0.0038 + (h % 3) * 0.0014;

    const highwayColor = traceMetals[h % traceMetals.length];
    const sampleExterior = (p: number, t: number) => {
      const clampedT = THREE.MathUtils.clamp(t, -1.42, 1.42);
      const ux = Math.max(0.08, Math.cos(p) * Math.cos(clampedT)) * sideSign;
      const uy = Math.sin(p);
      const uz = Math.cos(p) * Math.sin(clampedT);
      return sampleHemisphereSurface(ux, uy, uz, sideSign, true, radialLift);
    };

    let prevSample = sampleExterior(phi, theta);

    for (let s = 0; s < segsPerHighway; s++) {
      // Periodic crisp 45-degree PCB dog-leg turns
      if (s > 0 && s % 3 === 0) {
        heading += (rand() > 0.5 ? 1 : -1) * (Math.PI / 4);
      }
      phi = THREE.MathUtils.clamp(phi + Math.sin(heading) * stepAngular * 0.72, -1.24, 1.24);
      theta = THREE.MathUtils.clamp(theta + Math.cos(heading) * stepAngular, -1.42, 1.42);

      const nextSample = sampleExterior(phi, theta);

      _pos.set(prevSample.x, prevSample.y, prevSample.z);
      _posB.set(nextSample.x, nextSample.y, nextSample.z);
      _mid.copy(_pos).add(_posB).multiplyScalar(0.5);
      _tangent.copy(_posB).sub(_pos);
      const segLen = Math.min(0.11, Math.max(0.012, _tangent.length()));
      _tangent.normalize();

      const avgNx = (prevSample.nx + nextSample.nx) * 0.5;
      const avgNy = (prevSample.ny + nextSample.ny) * 0.5;
      const avgNz = (prevSample.nz + nextSample.nz) * 0.5;

      const widthScale = h % 5 === 0 ? 1.32 : 0.8 + (s % 2) * 0.22;
      composeSurfaceMatrix(
        _mid.x,
        _mid.y,
        _mid.z,
        avgNx,
        avgNy,
        avgNz,
        _tangent,
        widthScale,
        1.0,
        segLen * 1.04,
        _mat4,
      );
      circuitSegmentsMesh.setMatrixAt(cIdx, _mat4);

      _color.copy(highwayColor);
      if (s % 4 === 0) _color.lerp(new THREE.Color(getRegionalAccentHex(_mid.x, _mid.y, _mid.z)), 0.35);
      circuitSegmentsMesh.setColorAt(cIdx, _color);

      if (s % 2 === 1 && !nextSample.isMedial) {
        traceJunctions.push({
          x: nextSample.x,
          y: nextSample.y,
          z: nextSample.z,
          nx: nextSample.nx,
          ny: nextSample.ny,
          nz: nextSample.nz,
          tx: _tangent.x,
          ty: _tangent.y,
          tz: _tangent.z,
        });
      }

      prevSample = nextSample;
      cIdx++;
    }
  }
  circuitSegmentsMesh.instanceMatrix.needsUpdate = true;
  if (circuitSegmentsMesh.instanceColor) circuitSegmentsMesh.instanceColor.needsUpdate = true;
  circuitryGroup.add(circuitSegmentsMesh);

  // -------------------------------------------------------------------------
  // 4. 3,000 SYNAPSE CONNECTORS (Tight surface-hugging micro-bridges, ZERO silhouette spikes)
  // -------------------------------------------------------------------------
  const synapseCount = TARGET_ELEMENT_BUDGET.synapseConnectors; // 3,000
  const synapseGeom = new THREE.CylinderGeometry(0.0014, 0.0014, 1.0, 4, 1);
  geometries.push(synapseGeom);

  const synapseMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  materials.push(synapseMat);

  const synapseConnectorsMesh = new THREE.InstancedMesh(synapseGeom, synapseMat, synapseCount);
  synapseConnectorsMesh.name = 'SynapseConnectors_3000';
  synapseConnectorsMesh.frustumCulled = false;

  for (let i = 0; i < synapseCount; i++) {
    const idxA = (i * 2) % nodeCount;
    const ax = nodePositions[idxA * 3];
    const ay = nodePositions[idxA * 3 + 1];
    const az = nodePositions[idxA * 3 + 2];
    const zoneA = nodeZones[idxA];

    let bestB = idxA;
    let bestD = Infinity;
    for (let k = 1; k <= 36; k++) {
      const cand = (idxA + k * 2) % nodeCount;
      if (nodeZones[cand] !== zoneA) continue;
      const dx = nodePositions[cand * 3] - ax;
      const dy = nodePositions[cand * 3 + 1] - ay;
      const dz = nodePositions[cand * 3 + 2] - az;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 0.00025 && d2 < bestD) {
        bestD = d2;
        bestB = cand;
      }
    }

    _pos.set(ax, ay, az);
    _posB.set(nodePositions[bestB * 3], nodePositions[bestB * 3 + 1], nodePositions[bestB * 3 + 2]);
    _tangent.copy(_posB).sub(_pos);
    const rawLen = _tangent.length();
    const len = rawLen > 0.004 ? Math.min(0.072, rawLen) : 0.018;
    if (rawLen > 0.0001) {
      _tangent.divideScalar(rawLen);
    } else {
      _tangent.set(0, 1, 0);
    }
    _mid.copy(_pos).addScaledVector(_tangent, len * 0.5);

    _quat.setFromUnitVectors(_up, _tangent);
    _scale.set(1, len, 1);
    _mat4.compose(_mid, _quat, _scale);
    synapseConnectorsMesh.setMatrixAt(i, _mat4);

    _color.setRGB(nodeColors[idxA * 3], nodeColors[idxA * 3 + 1], nodeColors[idxA * 3 + 2]);
    synapseConnectorsMesh.setColorAt(i, _color);
  }
  synapseConnectorsMesh.instanceMatrix.needsUpdate = true;
  if (synapseConnectorsMesh.instanceColor) synapseConnectorsMesh.instanceColor.needsUpdate = true;
  neuralNetworkGroup.add(synapseConnectorsMesh);

  // -------------------------------------------------------------------------
  // 5. 1,800 EMBEDDED MICROCHIP COMPONENTS (650 QFP + 650 SMD + 500 Optical Modules)
  // -------------------------------------------------------------------------
  const qfpCount = 650;
  const smdCount = 650;
  const opticCount = TARGET_ELEMENT_BUDGET.microchipComponents - qfpCount - smdCount; // 500 -> Total 1,800

  const qfpGeom = createCompositeQfpChipGeometry();
  const smdGeom = createCompositeSmdGeometry();
  const opticGeom = createCompositeOpticModuleGeometry();
  geometries.push(qfpGeom, smdGeom, opticGeom);

  const qfpMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.72,
    envMapIntensity: 1.3,
  });
  const smdMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.26,
    metalness: 0.84,
    envMapIntensity: 1.4,
  });
  const opticMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.65,
    roughness: 0.18,
    metalness: 0.78,
    envMapIntensity: 1.4,
  });
  materials.push(qfpMat, smdMat, opticMat);

  const microchipQfpMesh = new THREE.InstancedMesh(qfpGeom, qfpMat, qfpCount);
  microchipQfpMesh.name = 'Microchips_QFP_650';
  microchipQfpMesh.frustumCulled = false;

  const microchipSmdMesh = new THREE.InstancedMesh(smdGeom, smdMat, smdCount);
  microchipSmdMesh.name = 'Microchips_SMD_650';
  microchipSmdMesh.frustumCulled = false;

  const microchipOpticMesh = new THREE.InstancedMesh(opticGeom, opticMat, opticCount);
  microchipOpticMesh.name = 'Microchips_Optic_500';
  microchipOpticMesh.frustumCulled = false;

  const chipPalette = [
    new THREE.Color('#182230'), // dark ceramic IC package
    new THREE.Color('#273447'), // anodized graphite
    new THREE.Color('#3b4a60'), // titanium package
    new THREE.Color('#1e293b'), // matte silicon
  ];
  const smdPalette = [
    new THREE.Color('#d4af37'), // gold-capped ceramic
    new THREE.Color('#cbd5e1'), // silver titanium
    new THREE.Color('#92623a'), // copper-ceramic capacitor
    new THREE.Color('#94a3b8'), // brushed alloy
  ];

  const getSurfaceAnchor = (idx: number, total: number, offset: number) => {
    if (idx < traceJunctions.length) {
      const j = traceJunctions[(idx * 3) % traceJunctions.length];
      return {
        x: j.x + j.nx * offset,
        y: j.y + j.ny * offset,
        z: j.z + j.nz * offset,
        nx: j.nx,
        ny: j.ny,
        nz: j.nz,
        tx: j.tx,
        ty: j.ty,
        tz: j.tz,
      };
    }
    const sideSign: -1 | 1 = idx % 2 === 0 ? -1 : 1;
    const yUnit = 1 - ((idx + 0.5) / total) * 2;
    const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
    const theta = idx * goldenAngle * 1.3;
    const s = sampleHemisphereSurface(
      Math.cos(theta) * rUnit,
      yUnit,
      Math.sin(theta) * rUnit,
      sideSign,
      true,
      0.008 + offset,
    );
    return { x: s.x, y: s.y, z: s.z, nx: s.nx, ny: s.ny, nz: s.nz, tx: -s.nz, ty: 0.2, tz: s.nx };
  };

  for (let i = 0; i < qfpCount; i++) {
    const a = getSurfaceAnchor(i, qfpCount, 0.0012);
    const sc = 0.58 + rand() * 0.52;
    _tangent.set(a.tx, a.ty, a.tz);
    composeSurfaceMatrix(a.x, a.y, a.z, a.nx, a.ny, a.nz, _tangent, sc, sc, sc, _mat4);
    microchipQfpMesh.setMatrixAt(i, _mat4);
    microchipQfpMesh.setColorAt(i, chipPalette[i % chipPalette.length]);
  }
  microchipQfpMesh.instanceMatrix.needsUpdate = true;
  if (microchipQfpMesh.instanceColor) microchipQfpMesh.instanceColor.needsUpdate = true;

  for (let i = 0; i < smdCount; i++) {
    const a = getSurfaceAnchor(i + qfpCount, smdCount, 0.001);
    const sc = 0.62 + rand() * 0.55;
    _tangent.set(a.tx, a.ty, a.tz);
    composeSurfaceMatrix(a.x, a.y, a.z, a.nx, a.ny, a.nz, _tangent, sc, sc, sc, _mat4);
    microchipSmdMesh.setMatrixAt(i, _mat4);
    microchipSmdMesh.setColorAt(i, smdPalette[i % smdPalette.length]);
  }
  microchipSmdMesh.instanceMatrix.needsUpdate = true;
  if (microchipSmdMesh.instanceColor) microchipSmdMesh.instanceColor.needsUpdate = true;

  for (let i = 0; i < opticCount; i++) {
    const a = getSurfaceAnchor(i + qfpCount + smdCount, opticCount, 0.0012);
    const sc = 0.60 + rand() * 0.52;
    _tangent.set(a.tx, a.ty, a.tz);
    composeSurfaceMatrix(a.x, a.y, a.z, a.nx, a.ny, a.nz, _tangent, sc, sc, sc, _mat4);
    microchipOpticMesh.setMatrixAt(i, _mat4);
    _color.set(getRegionalAccentHex(a.x, a.y, a.z)).lerp(new THREE.Color('#94a3b8'), 0.35);
    microchipOpticMesh.setColorAt(i, _color);
  }
  microchipOpticMesh.instanceMatrix.needsUpdate = true;
  if (microchipOpticMesh.instanceColor) microchipOpticMesh.instanceColor.needsUpdate = true;

  circuitryGroup.add(microchipQfpMesh, microchipSmdMesh, microchipOpticMesh);

  // -------------------------------------------------------------------------
  // 6. 1,800 FIBER-OPTIC STRANDS (1,200 Cortical + 600 Cerebellar/Brainstem)
  // -------------------------------------------------------------------------
  const corticalFiberCount = 1200;
  const cerebellarFiberCount = TARGET_ELEMENT_BUDGET.fiberOpticStrands - corticalFiberCount; // 600 -> Total 1,800

  const fiberStrandGeom = createCurvedFiberStrandGeometry();
  geometries.push(fiberStrandGeom);

  const fiberPulseUniform = { uTime: { value: 0 }, uBoost: { value: 1.0 } };
  pulseUniforms.push(fiberPulseUniform);

  // Crisp NormalBlending cortical strands so overlapping veins stay vivid without turning into white haze
  const corticalFiberMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  corticalFiberMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = fiberPulseUniform.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying float vFiberGlow;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 fPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        vFiberGlow = 0.65 + 0.45 * pow(0.5 + 0.5 * sin(uTime * 3.1 + fPos.y * 6.0 - fPos.z * 5.0), 2.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vFiberGlow;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= vFiberGlow;`,
      );
  };
  materials.push(corticalFiberMat);

  const corticalFiberMesh = new THREE.InstancedMesh(fiberStrandGeom, corticalFiberMat, corticalFiberCount);
  corticalFiberMesh.name = 'FiberOptics_Cortical_1200';
  corticalFiberMesh.frustumCulled = false;

  for (let i = 0; i < corticalFiberCount; i++) {
    const sideSign: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const idx = Math.floor(i / 2);
    const half = corticalFiberCount / 2;
    const yUnit = 1 - ((idx + 0.5) / half) * 2;
    const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
    const theta = idx * goldenAngle;

    // Keep cortical strands hugging exterior folds, never piling inside medial cleft
    const ux = (Math.abs(Math.cos(theta) * rUnit) * 0.92 + 0.08) * sideSign;
    const s = sampleHemisphereSurface(ux, yUnit, Math.sin(theta) * rUnit, sideSign, true, 0.005);
    _tangent.set(-Math.sin(theta), (rand() - 0.5) * 0.5, Math.cos(theta)).normalize();
    const lenScale = 0.72 + rand() * 0.78;
    composeSurfaceMatrix(s.x, s.y, s.z, s.nx, s.ny, s.nz, _tangent, 1.0, 0.85, lenScale, _mat4);
    corticalFiberMesh.setMatrixAt(i, _mat4);

    _color.set(getRegionalAccentHex(s.x, s.y, s.z)).lerp(new THREE.Color('#0ea5e9'), 0.35);
    corticalFiberMesh.setColorAt(i, _color);
  }
  corticalFiberMesh.instanceMatrix.needsUpdate = true;
  if (corticalFiberMesh.instanceColor) corticalFiberMesh.instanceColor.needsUpdate = true;

  // 600 Luminous Electric-Cyan/Blue Cerebellum & Brainstem Fiber-Optic Filaments
  const cerebellarFiberMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  materials.push(cerebellarFiberMat);

  const cerebellarFiberMesh = new THREE.InstancedMesh(
    fiberStrandGeom,
    cerebellarFiberMat,
    cerebellarFiberCount,
  );
  cerebellarFiberMesh.name = 'FiberOptics_CerebellumBrainstem_600';
  cerebellarFiberMesh.frustumCulled = false;

  for (let i = 0; i < cerebellarFiberCount; i++) {
    if (i < 380) {
      const yUnit = 1 - ((i + 0.5) / 380) * 2;
      const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const theta = i * goldenAngle;
      const s = sampleCerebellumSurface(
        Math.cos(theta) * rUnit,
        yUnit,
        Math.sin(theta) * rUnit,
        0.006,
      );
      _tangent.set(Math.cos(theta + 1.4), -0.15, Math.sin(theta + 1.4)).normalize();
      composeSurfaceMatrix(s.x, s.y, s.z, s.nx, s.ny, s.nz, _tangent, 1.0, 0.9, 0.88 + rand() * 0.65, _mat4);
      cerebellarFiberMesh.setMatrixAt(i, _mat4);
      _color.set(i % 7 === 0 ? '#f97316' : i % 2 === 0 ? '#22d3ee' : '#0ea5e9');
      cerebellarFiberMesh.setColorAt(i, _color);
    } else {
      const idx = i - 380;
      const t = (idx + 0.5) / 220;
      const angle = idx * goldenAngle * 2.5;
      const s = sampleBrainstemSurface(angle, t, 0.008);
      _tangent.set(0, 1, -0.22).normalize();
      composeSurfaceMatrix(s.x, s.y, s.z, s.nx, s.ny, s.nz, _tangent, 1.05, 0.95, 1.0 + rand() * 0.55, _mat4);
      cerebellarFiberMesh.setMatrixAt(i, _mat4);
      _color.set(idx % 3 === 0 ? '#38bdf8' : '#06b6d4');
      cerebellarFiberMesh.setColorAt(i, _color);
    }
  }
  cerebellarFiberMesh.instanceMatrix.needsUpdate = true;
  if (cerebellarFiberMesh.instanceColor) cerebellarFiberMesh.instanceColor.needsUpdate = true;

  neuralNetworkGroup.add(corticalFiberMesh, cerebellarFiberMesh);

  // -------------------------------------------------------------------------
  // 7. 2,000 SURFACE MICRO-DETAILS (1,100 Gold/Silver Solder Vias + 900 Titanium Micro-Plates)
  // -------------------------------------------------------------------------
  const viaCount = 1100;
  const plateCount = TARGET_ELEMENT_BUDGET.surfaceMicroDetails - viaCount; // 900 -> Total 2,000

  const viaGeom = new THREE.CylinderGeometry(0.0056, 0.0072, 0.0028, 6);
  const plateGeom = new THREE.BoxGeometry(0.020, 0.0024, 0.013);
  geometries.push(viaGeom, plateGeom);

  const viaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.22,
    metalness: 0.94,
    envMapIntensity: 1.15,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.82,
    envMapIntensity: 1.0,
  });
  materials.push(viaMat, plateMat);

  const solderViaMesh = new THREE.InstancedMesh(viaGeom, viaMat, viaCount);
  solderViaMesh.name = 'SurfaceDetails_Vias_1100';
  solderViaMesh.frustumCulled = false;

  const armorPlateMesh = new THREE.InstancedMesh(plateGeom, plateMat, plateCount);
  armorPlateMesh.name = 'SurfaceDetails_MicroPlates_900';
  armorPlateMesh.frustumCulled = false;

  const viaColors = [new THREE.Color('#eab308'), new THREE.Color('#cbd5e1'), new THREE.Color('#38bdf8')];
  const plateColors = [new THREE.Color('#475569'), new THREE.Color('#64748b'), new THREE.Color('#1e293b')];

  for (let i = 0; i < viaCount; i++) {
    const a = getSurfaceAnchor(i, viaCount, 0.0008);
    _tangent.set(a.tx, a.ty, a.tz);
    const sc = 0.68 + rand() * 0.54;
    composeSurfaceMatrix(a.x, a.y, a.z, a.nx, a.ny, a.nz, _tangent, sc, 1.0, sc, _mat4);
    solderViaMesh.setMatrixAt(i, _mat4);
    solderViaMesh.setColorAt(i, viaColors[i % viaColors.length]);
  }
  solderViaMesh.instanceMatrix.needsUpdate = true;
  if (solderViaMesh.instanceColor) solderViaMesh.instanceColor.needsUpdate = true;

  for (let i = 0; i < plateCount; i++) {
    const sideSign: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const idx = Math.floor(i / 2);
    const half = plateCount / 2;
    const yUnit = 1 - ((idx + 0.5) / half) * 2;
    const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
    const theta = idx * goldenAngle * 1.15;
    const ux = (Math.abs(Math.cos(theta) * rUnit) * 0.92 + 0.08) * sideSign;
    const s = sampleHemisphereSurface(ux, yUnit, Math.sin(theta) * rUnit, sideSign, true, 0.0038);
    _tangent.set(-Math.sin(theta), 0.15, Math.cos(theta)).normalize();
    const sc = 0.68 + rand() * 0.68;
    composeSurfaceMatrix(s.x, s.y, s.z, s.nx, s.ny, s.nz, _tangent, sc, 1.0, sc, _mat4);
    armorPlateMesh.setMatrixAt(i, _mat4);
    armorPlateMesh.setColorAt(i, plateColors[i % plateColors.length]);
  }
  armorPlateMesh.instanceMatrix.needsUpdate = true;
  if (armorPlateMesh.instanceColor) armorPlateMesh.instanceColor.needsUpdate = true;

  circuitryGroup.add(solderViaMesh, armorPlateMesh);

  // -------------------------------------------------------------------------
  // 8. REGION OPTICAL HUB RINGS & ANIMATED TRAVELLING SIGNAL PACKETS
  // -------------------------------------------------------------------------
  const pulseTracks: BrainPulseTrack[] = [];
  const regionById = new Map(BRAIN_REGIONS.map((r) => [r.id, r]));

  const regionPairs: Array<[BrainRegionId, BrainRegionId]> = [
    ['prefrontal-cortex', 'motor-cortex'],
    ['motor-cortex', 'parietal-cortex'],
    ['parietal-cortex', 'occipital-cortex'],
    ['prefrontal-cortex', 'temporal-cortex'],
    ['temporal-cortex', 'occipital-cortex'],
    ['occipital-cortex', 'cerebellum'],
    ['cerebellum', 'brainstem-limbic'],
    ['brainstem-limbic', 'prefrontal-cortex'],
    ['motor-cortex', 'temporal-cortex'],
    ['parietal-cortex', 'cerebellum'],
    ['temporal-cortex', 'brainstem-limbic'],
    ['prefrontal-cortex', 'parietal-cortex'],
  ];

  regionPairs.forEach(([fromId, toId], idx) => {
    const a = regionById.get(fromId);
    const b = regionById.get(toId);
    if (!a || !b) return;

    const p0 = new THREE.Vector3(a.anchor.x, a.anchor.y, a.anchor.z);
    const p3 = new THREE.Vector3(b.anchor.x, b.anchor.y, b.anchor.z);
    const mid = p0.clone().add(p3).multiplyScalar(0.5);
    const outward = mid.clone().normalize();
    mid.addScaledVector(outward, 0.15 + (idx % 3) * 0.03);
    const p1 = p0.clone().lerp(mid, 0.52).addScaledVector(outward, 0.04);
    const p2 = p3.clone().lerp(mid, 0.52).addScaledVector(outward, 0.04);

    const curve = new THREE.CatmullRomCurve3([p0, p1, mid, p2, p3]);
    const color = new THREE.Color(a.accentHex).lerp(new THREE.Color(b.accentHex), 0.45);

    // 4 bi-directional traveling signal packets per major trunk = 48 animated pulses
    for (let p = 0; p < 4; p++) {
      pulseTracks.push({
        curve,
        speed: (p % 2 === 0 ? 1 : -1) * (0.14 + ((idx + p) % 5) * 0.032),
        phase: (idx * 0.17 + p * 0.25) % 1,
        color: p % 2 === 0 ? color.clone() : new THREE.Color(b.accentHex),
        regionId: p % 2 === 0 ? fromId : toId,
      });
    }
  });

  // Subtle cortical region socket rings seated on each of the 7 anatomical regions
  const regionSocketGeom = new THREE.TorusGeometry(0.064, 0.008, 8, 24);
  geometries.push(regionSocketGeom);

  for (const region of BRAIN_REGIONS) {
    const glowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(region.accentHex),
      emissive: new THREE.Color(region.accentHex),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.8,
    });
    materials.push(glowMat);
    regionGlowMaterials.set(region.id, glowMat);

    const ring = new THREE.Mesh(regionSocketGeom, glowMat);
    ring.position.set(region.anchor.x, region.anchor.y, region.anchor.z);
    const n = new THREE.Vector3(region.normal.x, region.normal.y, region.normal.z).normalize();
    ring.quaternion.setFromUnitVectors(_zAxis, n);
    neuralNetworkGroup.add(ring);
  }

  // Travelling Signal Packets InstancedMesh
  const pulseGeom = new THREE.SphereGeometry(0.017, 6, 6);
  geometries.push(pulseGeom);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materials.push(pulseMat);

  const pulseMesh = new THREE.InstancedMesh(pulseGeom, pulseMat, pulseTracks.length);
  pulseMesh.name = 'TravellingSignalPackets';
  pulseMesh.frustumCulled = false;
  for (let i = 0; i < pulseTracks.length; i++) {
    pulseMesh.setColorAt(i, pulseTracks[i].color);
  }
  if (pulseMesh.instanceColor) pulseMesh.instanceColor.needsUpdate = true;
  neuralNetworkGroup.add(pulseMesh);

  // -------------------------------------------------------------------------
  // 9. REAL-TIME COMPONENT INSPECTION STATS & ANIMATION LOOP
  // -------------------------------------------------------------------------
  const getComponentStats = (
    interactiveDiscoveryCount: number,
    loadedAssetModules: number,
  ): BrainComponentStats => {
    const neuralNodes = neuralNodesMesh.count;
    const circuitPathwaySegments = circuitSegmentsMesh.count;
    const synapseConnectors = synapseConnectorsMesh.count;
    const microchipComponents =
      microchipQfpMesh.count + microchipSmdMesh.count + microchipOpticMesh.count;
    const fiberOpticStrands = corticalFiberMesh.count + cerebellarFiberMesh.count;
    const surfaceMicroDetails = solderViaMesh.count + armorPlateMesh.count;
    const cybersecurityDiscoveryObjects = interactiveDiscoveryCount;

    const totalGeneratedElements =
      neuralNodes +
      circuitPathwaySegments +
      synapseConnectors +
      microchipComponents +
      fiberOpticStrands +
      surfaceMicroDetails +
      cybersecurityDiscoveryObjects;

    const renderedInstances = totalGeneratedElements + pulseMesh.count;

    return {
      neuralNodes,
      circuitPathwaySegments,
      synapseConnectors,
      microchipComponents,
      fiberOpticStrands,
      surfaceMicroDetails,
      cybersecurityDiscoveryObjects,
      totalGeneratedElements,
      renderedInstances,
      uniqueGeometryTypes: geometries.length + 18, // Base anatomical + instanced archetypes + 18 discovery hardware models
      interactiveDiscoveryCount,
      loadedAssetModules,
      activeAnimations: 8, // shader node pulses, circuit waves, fiber ripples, signal packets, camera damping, discovery beacons, L3 rotors, L4/L5 micro-packets
    };
  };

  const updatePulses = (
    elapsedSec: number,
    zoomDetailFactor: number,
    activeRegion: BrainRegionId | null,
  ) => {
    for (let i = 0; i < pulseUniforms.length; i++) {
      pulseUniforms[i].uTime.value = elapsedSec;
      pulseUniforms[i].uBoost.value = 0.92 + zoomDetailFactor * 0.42;
    }

    synapseMat.opacity = THREE.MathUtils.lerp(0.24, 0.46, zoomDetailFactor);
    corticalFiberMat.opacity = THREE.MathUtils.lerp(0.32, 0.56, zoomDetailFactor);

    for (const [regionId, mat] of regionGlowMaterials) {
      const isActive = activeRegion === regionId;
      mat.emissiveIntensity = isActive ? 1.85 : 0.75 + zoomDetailFactor * 0.35;
    }

    for (let i = 0; i < pulseTracks.length; i++) {
      const track = pulseTracks[i];
      let t = (elapsedSec * track.speed + track.phase) % 1;
      if (t < 0) t += 1;
      track.curve.getPointAt(t, _pos);
      const edgeFade = Math.sin(t * Math.PI);
      const regionBoost = activeRegion && track.regionId === activeRegion ? 1.38 : 1.0;
      const s = (0.48 + edgeFade * 0.92) * regionBoost;
      _scale.setScalar(s);
      _quat.identity();
      _mat4.compose(_pos, _quat, _scale);
      pulseMesh.setMatrixAt(i, _mat4);
    }
    pulseMesh.instanceMatrix.needsUpdate = true;
  };

  updatePulses(0, 0, null);

  return {
    root,
    cortexGroup,
    circuitryGroup,
    neuralNetworkGroup,
    neuralNodesMesh,
    circuitSegmentsMesh,
    synapseConnectorsMesh,
    microchipQfpMesh,
    microchipSmdMesh,
    microchipOpticMesh,
    corticalFiberMesh,
    cerebellarFiberMesh,
    solderViaMesh,
    armorPlateMesh,
    pulseMesh,
    pulseTracks,
    regionGlowMaterials,
    disposables: {
      geometries,
      materials,
      textures,
    },
    getComponentStats,
    updatePulses,
  };
}
