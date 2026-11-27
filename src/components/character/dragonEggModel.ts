import * as THREE from 'three';

export interface DragonEggRig {
  root: THREE.Group;
  eggPivot: THREE.Group;
  lowerShellGroup: THREE.Group;
  upperShellGroup: THREE.Group;
  shards: Array<{
    mesh: THREE.Mesh;
    basePos: THREE.Vector3;
    baseRot: THREE.Euler;
    burstDir: THREE.Vector3;
    spinAxis: THREE.Vector3;
  }>;
  innerGlowCore: THREE.Mesh;
  innerGlowMat: THREE.MeshBasicMaterial;
  auraRing: THREE.Mesh;
  auraRingMat: THREE.MeshBasicMaterial;
  motes: Array<{
    mesh: THREE.Mesh;
    radius: number;
    angle: number;
    speed: number;
    baseY: number;
    phase: number;
  }>;
  shellMaterials: THREE.MeshPhysicalMaterial[];
  crackMat: THREE.MeshBasicMaterial;
  eggLight: THREE.PointLight;
  dispose: () => void;
}

interface EggTextureBundle {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  crackMask: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution procedural PBR maps for a Kali Obsidian & Midnight-Blue Scaled Dragon Egg:
 * - Layered overlapping obsidian/midnight-blue dragon scales with subtle forged cobalt-steel catchlights
 * - Deep relief bump map for sculpted scale bevels
 * - Roughness map (satin obsidian scale crowns, matte recessed crevices)
 * - Branching restrained electric-blue fracture crack map revealed during first-XP hatching
 */
function createDragonEggTextures(maxAnisotropy = 4): EggTextureBundle {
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

  // Base deep obsidian-midnight gradient
  const baseGrad = aCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#090e1a');
  baseGrad.addColorStop(0.5, '#111c32');
  baseGrad.addColorStop(1, '#060912');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Overlapping pointed dragon egg scales
  const rows = 14;
  const cols = 12;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let row = -1; row <= rows + 1; row++) {
    const offset = (row % 2) * (cellW * 0.5);
    for (let col = -1; col <= cols + 1; col++) {
      const cx = col * cellW + offset;
      const cy = row * cellH;
      const rx = cellW * 0.54;
      const ry = cellH * 0.68;

      // Deterministic subtle tonal variation per scale
      const hash = Math.abs(Math.sin(row * 19.37 + col * 41.13));
      const isCobaltAccented = hash > 0.87;

      const drawScalePath = (ctx: CanvasRenderingContext2D, sx: number, sy: number) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - sy * 0.88);
        ctx.quadraticCurveTo(cx + sx * 0.96, cy - sy * 0.1, cx + sx * 0.58, cy + sy * 0.62);
        ctx.quadraticCurveTo(cx, cy + sy * 1.02, cx - sx * 0.58, cy + sy * 0.62);
        ctx.quadraticCurveTo(cx - sx * 0.96, cy - sy * 0.1, cx, cy - sy * 0.88);
        ctx.closePath();
      };

      // Albedo scale fill: obsidian charcoal -> midnight blue with forged steel-blue accent scales
      const sGrad = aCtx.createRadialGradient(
        cx - rx * 0.16,
        cy - ry * 0.18,
        rx * 0.08,
        cx,
        cy + ry * 0.1,
        ry * 1.05,
      );
      if (isCobaltAccented) {
        sGrad.addColorStop(0, '#3b5882');
        sGrad.addColorStop(0.42, '#1d3254');
        sGrad.addColorStop(0.82, '#0f1c33');
        sGrad.addColorStop(1, '#050912');
      } else {
        const lightL = 19 + Math.floor(hash * 9);
        const midL = 11 + Math.floor(hash * 6);
        const hue = 216 + Math.floor(hash * 10);
        sGrad.addColorStop(0, `hsl(${hue}, 36%, ${lightL}%)`);
        sGrad.addColorStop(0.58, `hsl(${hue}, 38%, ${midL}%)`);
        sGrad.addColorStop(0.9, '#080e1a');
        sGrad.addColorStop(1, '#04070e');
      }
      drawScalePath(aCtx, rx, ry);
      aCtx.fillStyle = sGrad;
      aCtx.fill();

      // Crisp dark overlap border & restrained electric-blue/steel keel catchlight
      aCtx.strokeStyle = isCobaltAccented ? 'rgba(56, 189, 248, 0.42)' : 'rgba(2, 6, 16, 0.88)';
      aCtx.lineWidth = isCobaltAccented ? 1.7 : 2.3;
      aCtx.stroke();

      aCtx.beginPath();
      aCtx.moveTo(cx, cy - ry * 0.45);
      aCtx.lineTo(cx, cy + ry * 0.52);
      aCtx.strokeStyle = isCobaltAccented ? 'rgba(125, 211, 252, 0.28)' : 'rgba(148, 163, 184, 0.16)';
      aCtx.lineWidth = 1.25;
      aCtx.stroke();

      // Bump map: bright domed scale center + raised ridge, dark overlap trough
      const bGrad = bCtx.createRadialGradient(cx, cy - ry * 0.12, 2, cx, cy, ry);
      bGrad.addColorStop(0, '#f4f4f4');
      bGrad.addColorStop(0.65, '#9e9e9e');
      bGrad.addColorStop(0.92, '#343434');
      bGrad.addColorStop(1, '#101010');
      drawScalePath(bCtx, rx * 0.94, ry * 0.94);
      bCtx.fillStyle = bGrad;
      bCtx.fill();

      // Roughness map: satin-polished obsidian scale dome, rougher dark crevice
      const rGrad = rCtx.createRadialGradient(cx, cy - ry * 0.1, 2, cx, cy, ry);
      rGrad.addColorStop(0, '#4a4a4a');
      rGrad.addColorStop(0.7, '#7a7a7a');
      rGrad.addColorStop(1, '#dcdcdc');
      drawScalePath(rCtx, rx * 0.94, ry * 0.94);
      rCtx.fillStyle = rGrad;
      rCtx.fill();
    }
  }

  // Subtle forged midnight-blue / steel contour veins across the obsidian egg
  aCtx.strokeStyle = 'rgba(56, 189, 248, 0.20)';
  aCtx.lineWidth = 2.0;
  for (let i = 0; i < 3; i++) {
    const yBase = size * (0.28 + i * 0.22);
    aCtx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const wave = Math.sin((x / size) * Math.PI * 6 + i * 1.4) * 9;
      if (x === 0) aCtx.moveTo(x, yBase + wave);
      else aCtx.lineTo(x, yBase + wave);
    }
    aCtx.stroke();
  }

  // Glowing Hatching Crack Mask (transparent background + jagged electric-blue lightning fissures)
  const crackCanvas = document.createElement('canvas');
  crackCanvas.width = size;
  crackCanvas.height = size;
  const cCtx = crackCanvas.getContext('2d')!;
  cCtx.clearRect(0, 0, size, size);

  const drawFissure = (points: Array<[number, number]>, width: number) => {
    // Outer restrained electric-blue bloom
    cCtx.save();
    cCtx.lineCap = 'round';
    cCtx.lineJoin = 'round';
    cCtx.shadowColor = '#2563eb';
    cCtx.shadowBlur = 14;
    cCtx.strokeStyle = '#38bdf8';
    cCtx.lineWidth = width * 1.8;
    cCtx.beginPath();
    points.forEach(([x, y], idx) => (idx === 0 ? cCtx.moveTo(x, y) : cCtx.lineTo(x, y)));
    cCtx.stroke();

    // Hot ice-white inner core
    cCtx.shadowBlur = 4;
    cCtx.strokeStyle = '#e0f2fe';
    cCtx.lineWidth = width * 0.72;
    cCtx.stroke();
    cCtx.restore();
  };

  // Primary equatorial hatching seam + branching upper/lower cracks
  drawFissure(
    [
      [0, 232],
      [48, 214],
      [96, 246],
      [152, 212],
      [212, 250],
      [270, 216],
      [330, 248],
      [392, 210],
      [454, 244],
      [512, 232],
    ],
    4.5,
  );
  // Upward branches
  drawFissure(
    [
      [96, 246],
      [112, 186],
      [88, 134],
      [110, 88],
    ],
    3.0,
  );
  drawFissure(
    [
      [270, 216],
      [252, 152],
      [284, 102],
      [268, 56],
    ],
    3.2,
  );
  drawFissure(
    [
      [392, 210],
      [414, 158],
      [388, 114],
    ],
    2.6,
  );
  // Downward branches
  drawFissure(
    [
      [152, 212],
      [168, 286],
      [142, 344],
    ],
    2.8,
  );
  drawFissure(
    [
      [330, 248],
      [346, 314],
      [318, 372],
    ],
    2.8,
  );

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    tex.needsUpdate = true;
    return tex;
  };

  const albedo = configureTex(albedoCanvas, true);
  const bump = configureTex(bumpCanvas, false);
  const roughness = configureTex(roughCanvas, false);
  const crackMask = configureTex(crackCanvas, true);

  return {
    albedo,
    bump,
    roughness,
    crackMask,
    dispose: () => {
      albedo.dispose();
      bump.dispose();
      roughness.dispose();
      crackMask.dispose();
    },
  };
}

/** Smooth natural avian/draconic ovoid profile: fuller base, gently tapered apex. */
function sampleEggProfile(t: number, height = 1.62, maxRadius = 0.62): { r: number; y: number } {
  const clamped = Math.max(0.001, Math.min(0.999, t));
  const theta = clamped * Math.PI;
  // Asymmetric taper: slightly broader bottom (t ~ 0.36), refined pointed crown
  const taper = 1.0 - 0.25 * (clamped - 0.32);
  const r = Math.max(0.003, Math.sin(theta) * maxRadius * taper);
  const y = clamped * height;
  return { r, y };
}

export function buildDragonEggRig(options?: { maxAnisotropy?: number }): DragonEggRig {
  const root = new THREE.Group();
  root.name = 'kali3977_scaled_dragon_egg';

  const textures = createDragonEggTextures(options?.maxAnisotropy ?? 4);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Sculpted dark volcanic obsidian & midnight-mineral nest cradle seated on the crag base
  const nestGroup = new THREE.Group();
  nestGroup.position.set(0, 0.04, 0);
  root.add(nestGroup);

  const nestStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.88,
      metalness: 0.12,
    }),
  );
  const nestMineralMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#17253e',
      roughness: 0.72,
      metalness: 0.18,
      emissive: '#1e3a8a',
      emissiveIntensity: 0.18,
    }),
  );

  const nestBaseGeo = trackGeo(new THREE.TorusGeometry(0.62, 0.14, 12, 28));
  const nestBase = new THREE.Mesh(nestBaseGeo, nestStoneMat);
  nestBase.rotation.x = Math.PI / 2;
  nestBase.scale.set(1.06, 1.02, 0.68);
  nestBase.position.y = 0.08;
  nestBase.castShadow = true;
  nestBase.receiveShadow = true;
  nestGroup.add(nestBase);

  const stoneChipGeo = trackGeo(new THREE.DodecahedronGeometry(0.14, 0));
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const chip = new THREE.Mesh(stoneChipGeo, i % 3 === 0 ? nestMineralMat : nestStoneMat);
    const rad = 0.62 + (i % 2) * 0.08;
    chip.position.set(Math.cos(angle) * rad, 0.08 + (i % 3) * 0.03, Math.sin(angle) * rad);
    chip.scale.set(1.1, 0.62, 0.9);
    chip.rotation.set(i * 0.4, angle, i * 0.2);
    chip.castShadow = true;
    chip.receiveShadow = true;
    nestGroup.add(chip);
  }

  // Restrained electric-blue ground halo ring around obsidian nest
  const auraRingGeo = trackGeo(new THREE.RingGeometry(0.74, 0.94, 40));
  const auraRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const auraRing = new THREE.Mesh(auraRingGeo, auraRingMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.03;
  root.add(auraRing);

  // Egg Pivot (wobbles and shakes from its seated base!)
  const eggPivot = new THREE.Group();
  eggPivot.position.set(0, 0.12, 0);
  root.add(eggPivot);

  const eggShellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.albedo,
      bumpMap: textures.bump,
      bumpScale: 0.065,
      roughnessMap: textures.roughness,
      roughness: 0.58,
      metalness: 0.14,
      clearcoat: 0.2,
      clearcoatRoughness: 0.44,
      emissive: new THREE.Color('#0c1b36'),
      emissiveIntensity: 0.14,
      side: THREE.DoubleSide,
    }),
  );

  const cobaltFiligreeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#3c557c',
      roughness: 0.34,
      metalness: 0.76,
      emissive: new THREE.Color('#1d4ed8'),
      emissiveIntensity: 0.2,
    }),
  );

  const raisedScaleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#131f33',
      bumpMap: textures.bump,
      bumpScale: 0.038,
      roughness: 0.52,
      metalness: 0.18,
      clearcoat: 0.22,
      clearcoatRoughness: 0.4,
      emissive: new THREE.Color('#0b1830'),
      emissiveIntensity: 0.16,
    }),
  );

  const shellMaterials: THREE.MeshPhysicalMaterial[] = [eggShellMat, raisedScaleMat];

  // Lower Egg Shell Half (t: 0.0 -> 0.56)
  const lowerShellGroup = new THREE.Group();
  eggPivot.add(lowerShellGroup);

  const lowerPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 22; i++) {
    const t = (i / 22) * 0.56;
    const { r, y } = sampleEggProfile(t);
    lowerPts.push(new THREE.Vector2(r, y));
  }
  const lowerGeo = trackGeo(new THREE.LatheGeometry(lowerPts, 40));
  lowerGeo.computeVertexNormals();
  const lowerShellMesh = new THREE.Mesh(lowerGeo, eggShellMat);
  lowerShellMesh.castShadow = true;
  lowerShellMesh.receiveShadow = true;
  lowerShellGroup.add(lowerShellMesh);

  // Upper Egg Shell Crown (t: 0.54 -> 1.0) — splits open during hatching!
  const upperShellGroup = new THREE.Group();
  eggPivot.add(upperShellGroup);

  const upperPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 22; i++) {
    const t = 0.54 + (i / 22) * 0.46;
    const { r, y } = sampleEggProfile(t);
    upperPts.push(new THREE.Vector2(r, y));
  }
  const upperGeo = trackGeo(new THREE.LatheGeometry(upperPts, 40));
  upperGeo.computeVertexNormals();
  const upperShellMesh = new THREE.Mesh(upperGeo, eggShellMat);
  upperShellMesh.castShadow = true;
  upperShellMesh.receiveShadow = true;
  upperShellGroup.add(upperShellMesh);

  // Sculpted 3D Overlapping Dragon Scales around both shell halves (authentic dragon-egg silhouette!)
  const scalePlateShape = new THREE.Shape();
  scalePlateShape.moveTo(0, 0.12);
  scalePlateShape.quadraticCurveTo(0.095, 0.03, 0.068, -0.07);
  scalePlateShape.quadraticCurveTo(0, -0.13, -0.068, -0.07);
  scalePlateShape.quadraticCurveTo(-0.095, 0.03, 0, 0.12);

  const scalePlateGeo = trackGeo(
    new THREE.ExtrudeGeometry(scalePlateShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    }),
  );
  scalePlateGeo.center();

  const scaleTiers: Array<{ t: number; count: number; scaleSize: number; target: THREE.Group }> = [
    { t: 0.22, count: 10, scaleSize: 0.92, target: lowerShellGroup },
    { t: 0.37, count: 12, scaleSize: 1.02, target: lowerShellGroup },
    { t: 0.50, count: 12, scaleSize: 0.98, target: lowerShellGroup },
    { t: 0.65, count: 10, scaleSize: 0.92, target: upperShellGroup },
    { t: 0.80, count: 8, scaleSize: 0.78, target: upperShellGroup },
  ];

  scaleTiers.forEach((tier, tierIdx) => {
    const { r, y } = sampleEggProfile(tier.t);
    const { r: rUp, y: yUp } = sampleEggProfile(Math.min(0.98, tier.t + 0.05));
    const slopeTilt = Math.atan2(r - rUp, yUp - y);
    for (let i = 0; i < tier.count; i++) {
      const angle = ((i + (tierIdx % 2) * 0.5) / tier.count) * Math.PI * 2;
      const isCobaltAccent = (i + tierIdx) % 5 === 0;
      const plate = new THREE.Mesh(
        scalePlateGeo,
        isCobaltAccent ? cobaltFiligreeMat : raisedScaleMat,
      );
      const rad = r + 0.012;
      plate.position.set(Math.cos(angle) * rad, y, Math.sin(angle) * rad);
      plate.lookAt(Math.cos(angle) * (rad + 1), y + Math.sin(slopeTilt) * 0.35, Math.sin(angle) * (rad + 1));
      plate.rotateX(-slopeTilt * 0.55 - 0.12);
      plate.scale.setScalar(tier.scaleSize * (isCobaltAccent ? 0.78 : 1.0));
      plate.castShadow = true;
      tier.target.add(plate);
    }
  });

  // Subtle forged cobalt crown crest ring on the upper apex
  const crownCurveGeo = trackGeo(new THREE.TorusGeometry(0.16, 0.018, 8, 24));
  const crownAccent = new THREE.Mesh(crownCurveGeo, cobaltFiligreeMat);
  crownAccent.rotation.x = Math.PI / 2;
  crownAccent.position.y = 1.48;
  upperShellGroup.add(crownAccent);

  // Glowing Hatching Crack Overlay Shell (slightly inflated outer layer, invisible at rest, flares during hatching)
  const fullEggPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const { r, y } = sampleEggProfile(t, 1.62, 0.632);
    fullEggPts.push(new THREE.Vector2(r, y));
  }
  const crackShellGeo = trackGeo(new THREE.LatheGeometry(fullEggPts, 36));
  const crackMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.crackMask,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const crackShell = new THREE.Mesh(crackShellGeo, crackMat);
  eggPivot.add(crackShell);

  // 4 Fracture Shell Shards positioned near the equatorial seam (fly outward cleanly on hatch burst)
  const shardGeo = trackGeo(new THREE.ConeGeometry(0.16, 0.28, 4));
  const shards: DragonEggRig['shards'] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const shard = new THREE.Mesh(shardGeo, raisedScaleMat);
    const { r, y } = sampleEggProfile(0.56);
    const basePos = new THREE.Vector3(Math.cos(angle) * (r * 0.96), y, Math.sin(angle) * (r * 0.96));
    shard.position.copy(basePos);
    shard.rotation.set(0.35, -angle, 0.45);
    shard.scale.set(1.1, 0.85, 0.32);
    shard.visible = false;
    eggPivot.add(shard);
    shards.push({
      mesh: shard,
      basePos: basePos.clone(),
      baseRot: shard.rotation.clone(),
      burstDir: new THREE.Vector3(Math.cos(angle) * 1.15, 0.78 + (i % 2) * 0.25, Math.sin(angle) * 1.15),
      spinAxis: new THREE.Vector3(Math.sin(angle), 0.6, Math.cos(angle)).normalize(),
    });
  }

  // Inner Hatching Core Sphere + Restrained Electric-Blue Point Light
  const coreGeo = trackGeo(new THREE.SphereGeometry(0.34, 20, 20));
  const innerGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const innerGlowCore = new THREE.Mesh(coreGeo, innerGlowMat);
  innerGlowCore.position.set(0, 0.82, 0);
  eggPivot.add(innerGlowCore);

  const eggLight = new THREE.PointLight('#38bdf8', 1.35, 5.5, 2);
  eggLight.position.set(0, 0.95, 0.45);
  eggPivot.add(eggLight);

  // Orbiting Restrained Electric-Blue & Ice-Silver Energy Motes (subtle in idle, energetic vortex during hatching)
  const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.028, 0));
  const moteMatBlue = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const moteMatSilver = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const motes: DragonEggRig['motes'] = [];
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(moteGeo, i % 3 === 0 ? moteMatSilver : moteMatBlue);
    const radius = 0.78 + (i % 4) * 0.14;
    const angle = (i / 14) * Math.PI * 2;
    const baseY = 0.28 + (i % 5) * 0.28;
    const speed = 0.34 + (i % 3) * 0.12;
    mesh.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    root.add(mesh);
    motes.push({ mesh, radius, angle, speed, baseY, phase: i * 0.7 });
  }

  return {
    root,
    eggPivot,
    lowerShellGroup,
    upperShellGroup,
    shards,
    innerGlowCore,
    innerGlowMat,
    auraRing,
    auraRingMat,
    motes,
    shellMaterials,
    crackMat,
    eggLight,
    dispose: () => {
      textures.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Updates living idle animation and cinematic first-XP hatching animation (`hatchProgress` 0..1).
 * Phases during hatching:
 *  0.00 - 0.22: Magical glow intensifies, energy motes accelerate upward
 *  0.22 - 0.52: Glowing cracks spread brightly across shell, rhythmic shaking builds
 *  0.52 - 0.78: Upper shell & fracture shards burst open with bright emerald-gold flash
 *  0.78 - 1.00: Shell fragments recede smoothly as Baby Dragon emerges
 */
export function updateDragonEggAnimation(
  egg: DragonEggRig,
  elapsed: number,
  hatchProgress: number,
  prefersReducedMotion = false,
): { dragonRevealScale: number; dragonRevealY: number } {
  const p = Math.max(0, Math.min(1, hatchProgress));

  if (p <= 0.001) {
    // Living idle egg state
    const heartbeat = prefersReducedMotion ? 0 : Math.pow(Math.max(0, Math.sin(elapsed * 2.1)), 6);
    const sway = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.025 + heartbeat * 0.045;
    egg.eggPivot.rotation.set(Math.sin(elapsed * 0.8) * 0.015, 0, sway);
    egg.eggPivot.position.set(0, 0.12 + heartbeat * 0.018, 0);
    egg.eggPivot.scale.setScalar(1 + heartbeat * 0.014);

    egg.upperShellGroup.position.set(0, 0, 0);
    egg.upperShellGroup.rotation.set(0, 0, 0);
    egg.upperShellGroup.scale.setScalar(1);
    egg.lowerShellGroup.scale.setScalar(1);

    egg.crackMat.opacity = 0;
    egg.innerGlowMat.opacity = 0;
    egg.eggLight.intensity = 1.25 + heartbeat * 0.55;
    egg.auraRingMat.opacity = 0.2 + heartbeat * 0.12;
    egg.auraRing.scale.setScalar(1 + heartbeat * 0.04);

    egg.shellMaterials.forEach((m) => {
      m.emissiveIntensity = 0.16 + heartbeat * 0.14;
      m.opacity = 1;
      m.transparent = false;
    });
    egg.shards.forEach((s) => {
      s.mesh.visible = false;
    });

    egg.motes.forEach((mote) => {
      const a = mote.angle + (prefersReducedMotion ? 0 : elapsed * mote.speed);
      const bob = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.6 + mote.phase) * 0.1;
      mote.mesh.position.set(Math.cos(a) * mote.radius, mote.baseY + bob, Math.sin(a) * mote.radius);
      mote.mesh.scale.setScalar(0.85 + Math.sin(elapsed * 2.4 + mote.phase) * 0.25);
    });

    return { dragonRevealScale: 0, dragonRevealY: -0.3 };
  }

  // Active Hatching Sequence (0 < p <= 1)
  const glowPhase = Math.min(1, p / 0.35);
  const crackPhase = Math.max(0, Math.min(1, (p - 0.16) / 0.36));
  const burstPhase = Math.max(0, Math.min(1, (p - 0.50) / 0.28));
  const settlePhase = Math.max(0, Math.min(1, (p - 0.76) / 0.24));

  // Tremble peaks just before shell fractures at p = 0.50
  const shakeEnv = p < 0.54 ? Math.sin(Math.min(1, p / 0.54) * Math.PI) : 0;
  const shakeAmp = prefersReducedMotion ? 0.015 : 0.14 * shakeEnv;
  egg.eggPivot.rotation.set(
    Math.sin(elapsed * 34) * shakeAmp * 0.6,
    0,
    Math.cos(elapsed * 41) * shakeAmp,
  );
  egg.eggPivot.position.set(0, 0.12 + shakeEnv * 0.04, 0);

  // Luminous cracks intensify and then fade once the upper shell bursts off
  egg.crackMat.opacity = crackPhase * (1 - burstPhase * 0.9);
  egg.eggLight.intensity = 1.4 + glowPhase * 3.8 + burstPhase * 4.2 * (1 - settlePhase);

  // Inner hatching burst sphere
  const flashPeak = Math.sin(Math.min(1, Math.max(0, (p - 0.44) / 0.36)) * Math.PI);
  egg.innerGlowMat.opacity = flashPeak * 0.85;
  egg.innerGlowCore.scale.setScalar(0.5 + flashPeak * 2.1);

  egg.auraRingMat.opacity = 0.25 + glowPhase * 0.55 * (1 - settlePhase * 0.7);
  egg.auraRing.scale.setScalar(1 + burstPhase * 0.85);

  // Shell fracture opening
  const easedBurst = 1 - Math.pow(1 - burstPhase, 3);
  egg.upperShellGroup.position.set(easedBurst * 0.36, easedBurst * 1.15, -easedBurst * 0.24);
  egg.upperShellGroup.rotation.set(-easedBurst * 1.1, easedBurst * 0.7, easedBurst * 0.9);
  const shellFade = Math.max(0, 1 - settlePhase * 1.15);
  egg.upperShellGroup.scale.setScalar(Math.max(0.01, 1 - settlePhase * 0.85));
  egg.lowerShellGroup.scale.setScalar(Math.max(0.01, 1 - settlePhase * 0.75));

  egg.shellMaterials.forEach((m) => {
    m.emissiveIntensity = 0.2 + glowPhase * 0.75 * (1 - settlePhase);
    m.transparent = settlePhase > 0.02;
    m.opacity = shellFade;
  });

  // Bursting equatorial shell shards
  egg.shards.forEach((s) => {
    s.mesh.visible = burstPhase > 0.02 && settlePhase < 0.92;
    s.mesh.position.copy(s.basePos).addScaledVector(s.burstDir, easedBurst * 1.15);
    s.mesh.rotation.set(
      s.baseRot.x + easedBurst * 2.4 * s.spinAxis.x,
      s.baseRot.y + easedBurst * 2.1 * s.spinAxis.y,
      s.baseRot.z + easedBurst * 2.6 * s.spinAxis.z,
    );
    s.mesh.scale.setScalar(Math.max(0.01, (1 - settlePhase) * 0.9));
  });

  // Energy motes spiral rapidly upward around the emerging Baby Dragon
  egg.motes.forEach((mote, i) => {
    const vortexSpeed = mote.speed * (1 + glowPhase * 5.2);
    const a = mote.angle + elapsed * vortexSpeed;
    const rad = mote.radius * (1 - glowPhase * 0.2 + burstPhase * 0.65);
    const rise = (p * 1.9 + (i % 5) * 0.14) % 2.4;
    mote.mesh.position.set(Math.cos(a) * rad, 0.2 + rise, Math.sin(a) * rad);
    mote.mesh.scale.setScalar(Math.max(0.05, (1.2 + flashPeak * 0.8) * (1 - settlePhase * 0.8)));
  });

  // Baby Dragon rises smoothly out of the fractured egg starting at p = 0.52
  const revealT = Math.max(0, Math.min(1, (p - 0.50) / 0.42));
  const revealEase = 1 - Math.pow(1 - revealT, 3);
  return {
    dragonRevealScale: revealEase,
    dragonRevealY: (1 - revealEase) * -0.45,
  };
}
