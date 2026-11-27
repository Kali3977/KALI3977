import * as THREE from 'three';
import type {
  OperativeAnimationKey,
  ResolvedOperativeAppearance,
} from '../../lib/domain/character-evolution';

export type OperativeContextualEventType = 'xp_gain' | 'achievement' | 'level_up' | 'playful_tap';

export interface OperativeContextualPulse {
  type: OperativeContextualEventType;
  progress: number; // 0..1
}

export interface DragonLookTarget {
  x: number; // -1 (left) .. +1 (right)
  y: number; // -1 (down) .. +1 (up)
}

export interface DragonRig {
  root: THREE.Group;
  islandGroup: THREE.Group;
  floatingPebbles: THREE.Mesh[];
  dragonRoot: THREE.Group;
  upperBodyGroup: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  leftPupilGroup: THREE.Group;
  rightPupilGroup: THREE.Group;
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftEyeSocket: THREE.Group;
  rightEyeSocket: THREE.Group;
  leftHornGroup: THREE.Group;
  rightHornGroup: THREE.Group;
  crownHornBranches: THREE.Group;
  leftWingGroup: THREE.Group;
  rightWingGroup: THREE.Group;
  leftWingTip: THREE.Group;
  rightWingTip: THREE.Group;
  tailSegments: THREE.Group[];
  dorsalRidgeGroup: THREE.Group;
  energyMarkingsGroup: THREE.Group;
  emberGroup: THREE.Group;
  emberMeshes: THREE.Mesh[];
  stageAnatomy: {
    baby: THREE.Group;
    awakened: THREE.Group;
    battle: THREE.Group;
    ancient: THREE.Group;
    legendary: THREE.Group;
    legendaryHalo: THREE.Group;
    battleTailSpade: THREE.Group;
    legendaryTailHalberd: THREE.Group;
    babyTailTip: THREE.Group;
  };
  equipGroups: {
    armor_harness: THREE.Group;
    armor_plate: THREE.Group;
    head_visor: THREE.Group;
    head_horn_rings: THREE.Group;
    head_crown: THREE.Group;
    neck_medallion: THREE.Group;
    neck_gorget: THREE.Group;
    back_pack: THREE.Group;
    back_wing_fins: THREE.Group;
    tail_charm: THREE.Group;
    claw_cuffs: THREE.Group;
    aura_motes: THREE.Group;
    aura_halo: THREE.Group;
  };
  materials: {
    body: THREE.MeshStandardMaterial;
    face: THREE.MeshStandardMaterial;
    integratedHide: THREE.MeshStandardMaterial;
    scales: THREE.MeshStandardMaterial;
    wings: THREE.MeshStandardMaterial;
    horns: THREE.MeshStandardMaterial;
    iris: THREE.MeshStandardMaterial;
    claws: THREE.MeshStandardMaterial;
    tail: THREE.MeshStandardMaterial;
    belly: THREE.MeshStandardMaterial;
    markings: THREE.MeshStandardMaterial;
    islandTop: THREE.MeshStandardMaterial;
    islandStone: THREE.MeshStandardMaterial;
    equipPrimary: Record<string, THREE.MeshStandardMaterial>;
    equipSecondary: Record<string, THREE.MeshStandardMaterial>;
  };
  lookState: {
    yaw: number;
    pitch: number;
    bodyYaw: number;
    bodyPitch: number;
    eyeX: number;
    eyeY: number;
    blinkTimer: number;
    blinkDuration: number;
  };
  stageMetrics: {
    order: number;
    bodyScale: number;
    headProportion: number;
    wingSpan: number;
    hornLength: number;
    tailLength: number;
    eyeScale: number;
    emissiveIntensity: number;
  };
  ventralGeoms: Array<{
    geometry: THREE.BufferGeometry;
    weights: Float32Array;
  }>;
  disposables: Array<{ dispose: () => void }>;
}

// ===========================================================================
// HIGH-DETAIL NON-REPETITIVE ORGANIC PROCEDURAL PBR TEXTURES
// ===========================================================================

function createScalePbrMaps(options?: { fineFacial?: boolean; highRes?: boolean }): {
  albedo: THREE.CanvasTexture | null;
  bump: THREE.CanvasTexture | null;
  roughness: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') return { albedo: null, bump: null, roughness: null };
  const fineFacial = Boolean(options?.fineFacial);
  const size = options?.highRes ? 1024 : 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (!aCtx || !bCtx || !rCtx) return { albedo: null, bump: null, roughness: null };

  // Deterministic PRNG for non-repetitive organic scale variation, wrinkles, pores & battle scars
  let seed = fineFacial ? 9137 : 3977;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Deep dermal crevice base (neutral cool grey so dark obsidian material.color preserves rich micro-contrast)
  aCtx.fillStyle = '#5c6676';
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);

  // Layer 1: Interstitial micro-pebble scales seated inside dermal skin folds
  const microCount = fineFacial ? 420 : 280;
  for (let m = 0; m < microCount; m++) {
    const mx = rand() * size;
    const my = rand() * size;
    const mr = (fineFacial ? 3.2 : 4.8) * (size / 512) * (0.65 + rand() * 0.85);
    const shade = Math.floor(92 + rand() * 54);
    aCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    aCtx.beginPath();
    aCtx.ellipse(mx, my, mr * 1.1, mr * 0.85, rand() * Math.PI, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = `rgb(${Math.floor(72 + rand() * 48)}, ${Math.floor(72 + rand() * 48)}, ${Math.floor(72 + rand() * 48)})`;
    bCtx.beginPath();
    bCtx.ellipse(mx, my, mr, mr * 0.8, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Layer 2: Organic jittered overlapping reptilian osteoderm scales (varying size, angle & keel sharpness)
  const cols = fineFacial ? 18 : 13;
  const rows = fineFacial ? 20 : 15;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let row = -1; row <= rows + 1; row++) {
    const offsetX = row % 2 === 0 ? 0 : cellW * 0.5;
    // Graduated macro-scale variation across rows (breaks wallpaper tiling cleanly)
    const rowScaleFactor = 0.86 + Math.sin((row / rows) * Math.PI * 2) * 0.14;

    for (let col = -1; col <= cols + 1; col++) {
      const jx = (rand() - 0.5) * cellW * 0.24;
      const jy = (rand() - 0.5) * cellH * 0.2;
      const cx = col * cellW + offsetX + jx;
      const cy = row * cellH + jy;
      const rx = cellW * (0.5 + rand() * 0.16) * rowScaleFactor;
      const ry = cellH * (0.64 + rand() * 0.18) * rowScaleFactor;
      const tilt = (rand() - 0.5) * 0.16;

      const traceScale = (ctx: CanvasRenderingContext2D, shrink = 1) => {
        const sx = rx * shrink;
        const sy = ry * shrink;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.beginPath();
        ctx.moveTo(0, -sy * 0.96);
        ctx.bezierCurveTo(sx * 0.72, -sy * 0.62, sx * 1.02, -sy * 0.04, sx * 0.78, sy * 0.42);
        ctx.quadraticCurveTo(sx * 0.34, sy * 0.94, 0, sy * 1.08);
        ctx.quadraticCurveTo(-sx * 0.34, sy * 0.94, -sx * 0.78, sy * 0.42);
        ctx.bezierCurveTo(-sx * 1.02, -sy * 0.04, -sx * 0.72, -sy * 0.62, 0, -sy * 0.96);
        ctx.closePath();
        ctx.restore();
      };

      // Organic tonal weathering per osteoderm (subtle obsidian/slate variation)
      const hVal = rand();
      const shadeShift = Math.round((hVal - 0.5) * 44);
      const clampB = (v: number) => Math.max(92, Math.min(255, v));
      const hi = clampB(236 + Math.round(shadeShift * 0.45));
      const mid = clampB(188 + shadeShift);
      const low = clampB(124 + shadeShift);

      // Albedo with realistic beveled edge catchlight and dark overlap AO
      const aGrad = aCtx.createLinearGradient(cx - rx * 0.2, cy - ry, cx + rx * 0.2, cy + ry);
      aGrad.addColorStop(0, `rgb(${low}, ${clampB(low + 5)}, ${clampB(low + 12)})`);
      aGrad.addColorStop(0.32, `rgb(${mid}, ${clampB(mid + 6)}, ${clampB(mid + 14)})`);
      aGrad.addColorStop(0.76, `rgb(${hi}, ${clampB(hi + 4)}, ${clampB(hi + 10)})`);
      aGrad.addColorStop(1, `rgb(${clampB(low - 14)}, ${clampB(low - 8)}, ${low})`);

      traceScale(aCtx, 1);
      aCtx.fillStyle = aGrad;
      aCtx.fill();
      aCtx.strokeStyle = 'rgba(10, 14, 22, 0.72)';
      aCtx.lineWidth = (size / 512) * 2.1;
      aCtx.stroke();

      // Subtle mineral specular rim along lower bevel edge + central dorsal keel
      aCtx.save();
      aCtx.translate(cx, cy);
      aCtx.rotate(tilt);
      aCtx.beginPath();
      aCtx.moveTo(0, -ry * 0.68);
      aCtx.lineTo(0, ry * 0.86);
      aCtx.strokeStyle = 'rgba(235, 245, 255, 0.44)';
      aCtx.lineWidth = (size / 512) * 1.45;
      aCtx.stroke();

      // Fine lateral striation creases on each osteoderm plate
      for (let st = -1; st <= 1; st += 2) {
        aCtx.beginPath();
        aCtx.moveTo(st * rx * 0.14, -ry * 0.18);
        aCtx.lineTo(st * rx * 0.56, ry * 0.24);
        aCtx.strokeStyle = 'rgba(16, 22, 34, 0.26)';
        aCtx.lineWidth = (size / 512) * 0.9;
        aCtx.stroke();
      }
      aCtx.restore();

      // High-relief sculpted osteoderm bump map (beveled crown + sharp keel + deep overlap trough)
      const bGrad = bCtx.createRadialGradient(
        cx,
        cy + ry * 0.08,
        Math.max(1.5, rx * 0.08),
        cx,
        cy,
        Math.max(rx, ry) * 1.05,
      );
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.52, '#cccccc');
      bGrad.addColorStop(0.84, '#4e4e4e');
      bGrad.addColorStop(1, '#0c0c0c');
      traceScale(bCtx, 0.96);
      bCtx.fillStyle = bGrad;
      bCtx.fill();
      bCtx.strokeStyle = '#080808';
      bCtx.lineWidth = (size / 512) * 2.5;
      bCtx.stroke();

      // Raised bone keel spine down scale center
      bCtx.save();
      bCtx.translate(cx, cy);
      bCtx.rotate(tilt);
      bCtx.beginPath();
      bCtx.moveTo(0, -ry * 0.72);
      bCtx.lineTo(0, ry * 0.9);
      bCtx.strokeStyle = '#ffffff';
      bCtx.lineWidth = (size / 512) * 2.6;
      bCtx.stroke();
      bCtx.restore();

      // Roughness map: worn semi-gloss obsidian scale crowns (#404040) vs dry matte dermal crevices (#e4e4e4)
      const rGrad = rCtx.createRadialGradient(cx, cy + ry * 0.06, 2, cx, cy, Math.max(rx, ry));
      rGrad.addColorStop(0, hVal > 0.65 ? '#363636' : '#4a4a4a');
      rGrad.addColorStop(0.62, '#7d7d7d');
      rGrad.addColorStop(1, '#ececec');
      traceScale(rCtx, 0.95);
      rCtx.fillStyle = rGrad;
      rCtx.fill();
    }
  }

  // Layer 3: Organic dermal wrinkles, subtle battle scratches & fine reptilian pores
  const scratchCount = fineFacial ? 26 : 36;
  for (let s = 0; s < scratchCount; s++) {
    const x1 = rand() * size;
    const y1 = rand() * size;
    const ang = (rand() - 0.5) * 1.8;
    const len = (18 + rand() * 52) * (size / 512);
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;
    const isScar = s % 5 === 0;

    aCtx.beginPath();
    aCtx.moveTo(x1, y1);
    aCtx.lineTo(x2, y2);
    aCtx.strokeStyle = isScar ? 'rgba(195, 212, 232, 0.24)' : 'rgba(8, 12, 18, 0.28)';
    aCtx.lineWidth = (size / 512) * (isScar ? 1.5 : 1.0);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(x1, y1);
    bCtx.lineTo(x2, y2);
    bCtx.strokeStyle = isScar ? 'rgba(18, 18, 18, 0.72)' : 'rgba(24, 24, 24, 0.42)';
    bCtx.lineWidth = (size / 512) * (isScar ? 2.2 : 1.2);
    bCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(x1, y1);
    rCtx.lineTo(x2, y2);
    rCtx.strokeStyle = 'rgba(230, 230, 230, 0.45)';
    rCtx.lineWidth = (size / 512) * 1.8;
    rCtx.stroke();
  }

  // Fine dermal pore speckles
  const poreCount = fineFacial ? 900 : 650;
  for (let p = 0; p < poreCount; p++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = (0.7 + rand() * 1.1) * (size / 512);
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(14, 18, 28, 0.22)' : 'rgba(220, 234, 255, 0.14)';
    aCtx.fillRect(px, py, pr, pr);
  }

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(fineFacial ? 2.2 : 3.2, fineFacial ? 2.2 : 3.2);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    albedo: wrap(albedoCanvas, true),
    bump: wrap(bumpCanvas, false),
    roughness: wrap(roughCanvas, false),
  };
}

function createWingMembraneMaps(): {
  albedo: THREE.CanvasTexture | null;
  bump: THREE.CanvasTexture | null;
} {
  if (typeof document === 'undefined') return { albedo: null, bump: null };
  const size = 512;

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');

  if (!aCtx || !bCtx) return { albedo: null, bump: null };

  // Cool midnight-indigo leathery translucency gradient (lighter stretched inner web, darker thick edges)
  const aGrad = aCtx.createRadialGradient(size * 0.46, size * 0.48, 20, size * 0.5, size * 0.5, size * 0.68);
  aGrad.addColorStop(0, '#eef4ff');
  aGrad.addColorStop(0.55, '#b8c8e0');
  aGrad.addColorStop(0.86, '#7184a6');
  aGrad.addColorStop(1, '#4b5975');
  aCtx.fillStyle = aGrad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Fine stretched wing leather tension folds & fibrous grain
  for (let i = 0; i < 56; i++) {
    const y = (i / 56) * size;
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.bezierCurveTo(size * 0.34, y + Math.sin(i * 0.85) * 14, size * 0.68, y - Math.cos(i * 0.72) * 12, size, y + 6);
    aCtx.strokeStyle = 'rgba(18, 28, 48, 0.16)';
    aCtx.lineWidth = 1.4;
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.bezierCurveTo(size * 0.34, y + Math.sin(i * 0.85) * 14, size * 0.68, y - Math.cos(i * 0.72) * 12, size, y + 6);
    bCtx.strokeStyle = 'rgba(190, 190, 190, 0.34)';
    bCtx.lineWidth = 1.9;
    bCtx.stroke();
  }

  // Organic branching subcutaneous wing veins
  const drawBranch = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    len: number,
    width: number,
    depth: number,
    stroke: string,
  ) => {
    if (depth <= 0 || len < 14) return;
    const x2 = x + Math.cos(angle) * len;
    const y2 = y + Math.sin(angle) * len;
    const mx = (x + x2) * 0.5 + Math.sin(angle * 3) * 10;
    const my = (y + y2) * 0.5 + Math.cos(angle * 2) * 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();

    drawBranch(ctx, x2, y2, angle - 0.35, len * 0.69, width * 0.68, depth - 1, stroke);
    drawBranch(ctx, x2, y2, angle + 0.33, len * 0.65, width * 0.66, depth - 1, stroke);
  };

  for (let v = 0; v < 6; v++) {
    const startX = size * (0.06 + v * 0.18);
    drawBranch(aCtx, startX, 0, Math.PI * 0.48 + (v - 2.5) * 0.08, 134, 3.4, 4, 'rgba(16, 30, 58, 0.34)');
    drawBranch(bCtx, startX, 0, Math.PI * 0.48 + (v - 2.5) * 0.08, 134, 4.2, 4, 'rgba(240, 240, 240, 0.56)');
  }

  const aTex = new THREE.CanvasTexture(aCanvas);
  aTex.colorSpace = THREE.SRGBColorSpace;
  aTex.needsUpdate = true;

  const bTex = new THREE.CanvasTexture(bCanvas);
  bTex.needsUpdate = true;

  return { albedo: aTex, bump: bTex };
}

function createHornKeratinBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#6c6c6c';
  ctx.fillRect(0, 0, size, size);

  // Irregular organic transverse keratin growth rings
  let y = 0;
  let ringIdx = 0;
  while (y < size) {
    const step = 7 + (ringIdx % 3) * 3;
    const grad = ctx.createLinearGradient(0, y, 0, y + step);
    grad.addColorStop(0, '#222222');
    grad.addColorStop(0.32, '#f0f0f0');
    grad.addColorStop(0.72, '#9e9e9e');
    grad.addColorStop(1, '#262626');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, size, step);
    y += step;
    ringIdx += 1;
  }

  // Longitudinal keratin bone ridges & fissures
  for (let x = 0; x < size; x += 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x, 0, 2.5, size);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x + 3, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  tex.needsUpdate = true;
  return tex;
}

function createReptileIrisTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;

  // Predatory neutral-luminance iris base (tinted cleanly by material.color — electric blue by default, NO cartoon white sclera!)
  const bg = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.5);
  bg.addColorStop(0, '#f0f9ff');
  bg.addColorStop(0.24, '#e0f2fe');
  bg.addColorStop(0.5, '#cbd5e1');
  bg.addColorStop(0.72, '#475569');
  bg.addColorStop(0.86, '#0f172a');
  bg.addColorStop(1, '#02040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Dense radial reptilian iris stroma fibers & dark predatory crypts
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    const innerR = 22 + (i % 5) * 6;
    const outerR = 200 + (i % 4) * 9;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
    ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
    ctx.strokeStyle =
      i % 4 === 0
        ? 'rgba(240, 249, 255, 0.58)'
        : i % 2 === 0
          ? 'rgba(148, 163, 184, 0.34)'
          : 'rgba(8, 14, 28, 0.52)';
    ctx.lineWidth = i % 5 === 0 ? 3.2 : 1.5;
    ctx.stroke();
  }

  // Concentric iris muscle contraction rings for predatory close-up depth
  for (const r of [88, 138, 186]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(4, 10, 22, 0.28)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  // Razor-sharp vertical predator slit pupil with crisp cold specular inner margin
  ctx.save();
  ctx.shadowColor = 'rgba(224, 242, 254, 0.55)';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 192);
  ctx.bezierCurveTo(cx + 34, cy - 68, cx + 34, cy + 68, cx, cy + 192);
  ctx.bezierCurveTo(cx - 34, cy + 68, cx - 34, cy - 68, cx, cy - 192);
  ctx.closePath();
  ctx.fillStyle = '#010205';
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.restore();

  // Sharp corneal studio catchlights (makes eyes feel alive & wet in close-up)
  ctx.beginPath();
  ctx.ellipse(cx - 56, cy - 78, 26, 15, -0.45, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx + 42, cy + 62, 10, 6, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(224,242,254,0.48)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCragRockBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);

  let seed = 3977;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 260; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 12 + rand() * 42;
    const h = 4 + rand() * 14;
    const shade = Math.floor(40 + rand() * 168);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.46)`;
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 32; i++) {
    ctx.beginPath();
    const sx = rand() * size;
    const sy = rand() * size;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * 90, sy + (rand() - 0.5) * 50);
    ctx.strokeStyle = 'rgba(14,14,14,0.6)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(4, 8, 18, 0.62)');
  grad.addColorStop(0.55, 'rgba(4, 8, 18, 0.28)');
  grad.addColorStop(1, 'rgba(4, 8, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ===========================================================================
// PARAMETRIC ORGANIC CREATURE GEOMETRY HELPERS
// ===========================================================================

interface LoftSection {
  center: THREE.Vector3;
  rx: number;
  ry: number;
  dorsalRidge?: number; // extra pointed ridge height on top (+Y)
  bellyFlatten?: number; // 0..0.45 flattens bottom (-Y) for sculpted sternum/belly
  cheekFlare?: number; // widens lower-lateral jaw/zygomatic plane (for angular skull)
  orbitalTuck?: number; // hollows upper-lateral eye sockets (for deep-set predatory eyes)
  snoutSquare?: number; // sharpens snout bridge into fierce predatory wedge planes
  tiltX?: number; // forward/back ring tilt in radians
}

function updateVentralVertexColors(
  geometry: THREE.BufferGeometry,
  weights: Float32Array,
  bodyHex: string,
  bellyHex: string,
): void {
  const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr) return;
  const bodyCol = new THREE.Color(bodyHex);
  const bellyCol = new THREE.Color(bellyHex);
  const naturalBelly = bellyCol.clone().lerp(bodyCol, 0.22);
  const temp = new THREE.Color();

  for (let i = 0; i < weights.length; i++) {
    const w = weights[i];
    if (w <= 0.001) {
      colorAttr.setXYZ(i, bodyCol.r, bodyCol.g, bodyCol.b);
    } else {
      temp.copy(bodyCol).lerp(naturalBelly, w);
      colorAttr.setXYZ(i, temp.r, temp.g, temp.b);
    }
  }
  colorAttr.needsUpdate = true;
}

function createLoftedBodyGeometry(
  sections: LoftSection[],
  radialSegments = 26,
  capEnds = true,
  options?: { ventralBlend?: boolean; ribContour?: number },
): { geometry: THREE.BufferGeometry; ventralWeights: Float32Array } {
  const ringCount = sections.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const ventralWeightsArr: number[] = [];
  const indices: number[] = [];

  const worldUp = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, -1);
  const enableVentral = options?.ventralBlend ?? false;
  const ribContour = options?.ribContour ?? 0;

  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < ringCount; i++) {
    const prev = sections[Math.max(0, i - 1)].center;
    const next = sections[Math.min(ringCount - 1, i + 1)].center;
    const t = new THREE.Vector3().subVectors(next, prev);
    if (t.lengthSq() < 1e-6) t.set(0, 0, 1);
    else t.normalize();
    tangents.push(t);
  }

  for (let i = 0; i < ringCount; i++) {
    const s = sections[i];
    const T = tangents[i];
    const refUp = Math.abs(T.dot(worldUp)) > 0.92 ? altUp : worldUp;
    const R = new THREE.Vector3().crossVectors(refUp, T).normalize();
    const U = new THREE.Vector3().crossVectors(T, R).normalize();

    const vCoord = i / Math.max(1, ringCount - 1);

    for (let j = 0; j <= radialSegments; j++) {
      const uCoord = j / radialSegments;
      const theta = uCoord * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let lx = cosT * s.rx;
      let ly = sinT * s.ry;

      // Angular cranial / snout sculpting planes (for close-up skull realism!)
      if (s.snoutSquare && s.snoutSquare > 0) {
        const absC = Math.abs(cosT);
        const absS = Math.abs(sinT);
        const sqBoost = 1 + s.snoutSquare * Math.pow(absC * absS, 0.85) * 0.55;
        lx *= sqBoost;
        ly *= 1 + s.snoutSquare * Math.pow(absC * absS, 1.1) * 0.22;
      }
      if (s.orbitalTuck && sinT > 0.05 && sinT < 0.78 && Math.abs(cosT) > 0.55) {
        const tuck = Math.sin(((sinT - 0.05) / 0.73) * Math.PI) * ((Math.abs(cosT) - 0.55) / 0.45);
        lx *= 1 - s.orbitalTuck * tuck;
      }
      if (s.cheekFlare && sinT < 0.12 && sinT > -0.68 && Math.abs(cosT) > 0.52) {
        const flare = Math.sin(((sinT + 0.68) / 0.8) * Math.PI) * ((Math.abs(cosT) - 0.52) / 0.48);
        lx *= 1 + s.cheekFlare * flare;
      }

      if (s.dorsalRidge && sinT > 0.48) {
        const ridgeFactor = Math.pow((sinT - 0.48) / 0.52, 2.0);
        ly += s.dorsalRidge * ridgeFactor;
        lx *= 1 - 0.14 * ridgeFactor;
      }

      // Sculpted organic underside (integrated sternum/belly contour — zero floating plates)
      let vWeight = 0;
      if (sinT < -0.05) {
        const ventNorm = Math.min(1, (-sinT - 0.05) / 0.95);
        if (s.bellyFlatten) {
          ly *= 1 - s.bellyFlatten * ventNorm * 0.72;
        }
        if (ribContour > 0 && ventNorm > 0.25) {
          const wave = Math.sin(vCoord * Math.PI * 12) * ribContour * (ventNorm - 0.25);
          ly -= wave;
        }
        if (enableVentral) {
          // Smooth S-curve transition from dorsal flanks into integrated ventral hide
          const smoothStep = ventNorm * ventNorm * (3 - 2 * ventNorm);
          // Fade softly near extreme tail/snout tips
          const endFade = Math.sin(Math.min(1, Math.max(0, vCoord)) * Math.PI * 0.92 + 0.08);
          vWeight = Math.min(0.88, smoothStep * (0.45 + 0.55 * endFade));
        }
      }

      const vx = s.center.x + R.x * lx + U.x * ly;
      const vy = s.center.y + R.y * lx + U.y * ly;
      const vz = s.center.z + R.z * lx + U.z * ly;

      positions.push(vx, vy, vz);
      uvs.push(uCoord, vCoord);
      colors.push(1, 1, 1);
      ventralWeightsArr.push(vWeight);
    }
  }

  // CRITICAL: With (R, U, T) right-handed, (d - a) is along +U and (b - a) is along +T,
  // so (d - a) x (b - a) = U x T = +R (OUTWARD!). Therefore outward CCW winding is (a, d, b) & (b, d, c)!
  const stride = radialSegments + 1;
  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  if (capEnds && ringCount >= 2) {
    // Rear cap facing -T
    const startIdx = positions.length / 3;
    const first = sections[0];
    positions.push(first.center.x, first.center.y, first.center.z);
    uvs.push(0.5, 0);
    colors.push(1, 1, 1);
    ventralWeightsArr.push(0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startIdx, j + 1, j);
    }

    // Front cap facing +T
    const endIdx = positions.length / 3;
    const last = sections[ringCount - 1];
    positions.push(last.center.x, last.center.y, last.center.z);
    uvs.push(0.5, 1);
    colors.push(1, 1, 1);
    ventralWeightsArr.push(0);
    const lastRingOffset = (ringCount - 1) * stride;
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endIdx, lastRingOffset + j, lastRingOffset + j + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (enableVentral) {
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return { geometry: geom, ventralWeights: new Float32Array(ventralWeightsArr) };
}

function createTaperedCurveTube(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegments = 18,
  radialSegments = 10,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Smooth organic taper curve
    const radius = rStart + (rEnd - rStart) * Math.pow(t, 0.85);

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const angle = u * Math.PI * 2;
      const sin = Math.sin(angle);
      const cos = -Math.cos(angle);
      const vx = pt.x + radius * (cos * N.x + sin * B.x);
      const vy = pt.y + radius * (cos * N.y + sin * B.y);
      const vz = pt.z + radius * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(u, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a gracefully cambered, scalloped bat-wing leathery membrane panel between two curved spars.
 */
function createCurvedWingPanel(
  sparA: THREE.Vector3[],
  sparB: THREE.Vector3[],
  camberDir: THREE.Vector3,
  camberAmount = 0.08,
  scallopPull = 0.14,
  subdivU = 6,
  subdivV = 6,
): THREE.BufferGeometry {
  const curveA = new THREE.CatmullRomCurve3(sparA);
  const curveB = new THREE.CatmullRomCurve3(sparB);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= subdivV; iv++) {
    const v = iv / subdivV; // 0 = root/wrist, 1 = trailing scalloped edge
    const pA = curveA.getPointAt(v);
    const pB = curveB.getPointAt(v);

    for (let iu = 0; iu <= subdivU; iu++) {
      const u = iu / subdivU; // 0 = sparA, 1 = sparB
      const p = new THREE.Vector3().lerpVectors(pA, pB, u);

      // Scalloped inward arch along trailing edge (strongest at v=1, u=0.5)
      const arch = Math.sin(u * Math.PI);
      const edgeWeight = Math.pow(v, 1.8);
      const rootMid = new THREE.Vector3().lerpVectors(sparA[0], sparB[0], u);
      const pullVec = new THREE.Vector3().subVectors(rootMid, p).normalize();
      p.addScaledVector(pullVec, scallopPull * arch * edgeWeight);

      // Aerodynamic camber billow in center of panel
      const billow = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9);
      p.addScaledVector(camberDir, camberAmount * billow);

      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = subdivU + 1;
  for (let iv = 0; iv < subdivV; iv++) {
    for (let iu = 0; iu < subdivU; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = (iv + 1) * stride + (iu + 1);
      const d = iv * stride + (iu + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a sculpted curved dragon claw/fang cone along a curve.
 */
function createCurvedBlade(
  length: number,
  baseRadius: number,
  curveBack: number,
  curveDown = 0,
): THREE.BufferGeometry {
  return createTaperedCurveTube(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, length * 0.45 - curveDown * 0.25, curveBack * 0.35),
      new THREE.Vector3(0, length * 0.8 - curveDown * 0.65, curveBack * 0.78),
      new THREE.Vector3(0, length - curveDown, curveBack),
    ],
    baseRadius,
    0.004,
    10,
    8,
  );
}

// ===========================================================================
// BUILD THE SCULPTED 3D FANTASY DRAGON RIG
// ===========================================================================

export function buildDragonRig(options?: {
  islandTopHex?: string;
  islandStoneHex?: string;
  maxAnisotropy?: number;
}): DragonRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const aniso = Math.min(8, Math.max(1, options?.maxAnisotropy ?? 4));
  const tuneTex = (tex: THREE.CanvasTexture | null) => {
    if (!tex) return null;
    tex.anisotropy = aniso;
    return track(tex);
  };

  // High-Detail Non-Repetitive Organic PBR Maps (body + dedicated fine facial osteoderm maps)
  const useHighRes = aniso >= 4;
  const scaleMaps = createScalePbrMaps({ fineFacial: false, highRes: useHighRes });
  tuneTex(scaleMaps.albedo);
  tuneTex(scaleMaps.bump);
  tuneTex(scaleMaps.roughness);

  const facialMaps = createScalePbrMaps({ fineFacial: true, highRes: useHighRes });
  tuneTex(facialMaps.albedo);
  tuneTex(facialMaps.bump);
  tuneTex(facialMaps.roughness);

  const wingMaps = createWingMembraneMaps();
  tuneTex(wingMaps.albedo);
  tuneTex(wingMaps.bump);

  const hornBump = tuneTex(createHornKeratinBumpTexture());
  const irisTex = tuneTex(createReptileIrisTexture());
  const rockBump = tuneTex(createCragRockBumpTexture());
  const contactShadowTex = tuneTex(createContactShadowTexture());

  // Core PBR Creature Materials — Kali Obsidian Black + Midnight Blue + Restrained Electric Blue
  const bodyMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#141a26'),
      map: scaleMaps.albedo,
      bumpMap: scaleMaps.bump,
      bumpScale: 0.045,
      roughnessMap: scaleMaps.roughness,
      roughness: 0.42,
      metalness: 0.28,
    }),
  );

  // Finer close-up facial skull material synchronized dynamically with body color & stage roughness
  const faceMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#141a26'),
      map: facialMaps.albedo,
      bumpMap: facialMaps.bump,
      bumpScale: 0.048,
      roughnessMap: facialMaps.roughness,
      roughness: 0.4,
      metalness: 0.3,
    }),
  );

  const integratedHideMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      vertexColors: true,
      map: scaleMaps.albedo,
      bumpMap: scaleMaps.bump,
      bumpScale: 0.045,
      roughnessMap: scaleMaps.roughness,
      roughness: 0.42,
      metalness: 0.28,
    }),
  );
  const ventralGeoms: Array<{ geometry: THREE.BufferGeometry; weights: Float32Array }> = [];

  const scalesMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0a0e17'),
      map: facialMaps.albedo,
      bumpMap: facialMaps.bump,
      bumpScale: 0.052,
      roughnessMap: facialMaps.roughness,
      roughness: 0.3,
      metalness: 0.42,
    }),
  );

  const wingsMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#10203b'),
      map: wingMaps.albedo,
      bumpMap: wingMaps.bump,
      bumpScale: 0.032,
      roughness: 0.54,
      metalness: 0.14,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    }),
  );

  const hornsMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2d3748'),
      bumpMap: hornBump,
      bumpScale: 0.038,
      roughness: 0.34,
      metalness: 0.32,
    }),
  );

  const irisMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#38bdf8'),
      map: irisTex,
      emissive: new THREE.Color('#38bdf8'),
      emissiveMap: irisTex,
      emissiveIntensity: 0.42,
      roughness: 0.12,
      metalness: 0.08,
    }),
  );

  const clawsMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#18202e'),
      roughness: 0.2,
      metalness: 0.56,
    }),
  );

  const tailMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0e131e'),
      map: scaleMaps.albedo,
      bumpMap: scaleMaps.bump,
      bumpScale: 0.044,
      roughnessMap: scaleMaps.roughness,
      roughness: 0.36,
      metalness: 0.34,
    }),
  );

  const bellyMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1e2b42'),
      bumpMap: hornBump,
      bumpScale: 0.02,
      roughness: 0.46,
      metalness: 0.22,
    }),
  );

  const markingsMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2563eb'),
      emissive: new THREE.Color('#2563eb'),
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.38,
    }),
  );

  const fangMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#dfe6f0'),
      roughness: 0.22,
      metalness: 0.14,
    }),
  );

  const mouthInnerMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2d0e17'),
      roughness: 0.4,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );

  const gumMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#471523'),
      roughness: 0.34,
      metalness: 0.06,
    }),
  );

  const tongueMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#6b1d30'),
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.62,
      clearcoatRoughness: 0.18,
    }),
  );

  const eyeRimMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#05080f'),
      roughness: 0.44,
      metalness: 0.16,
    }),
  );

  const corneaMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e0f2fe'),
      roughness: 0.02,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.26,
    }),
  );

  const islandTopMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(options?.islandTopHex || '#1c2433'),
      bumpMap: rockBump,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.12,
      flatShading: true,
    }),
  );

  const islandStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(options?.islandStoneHex || '#131926'),
      bumpMap: rockBump,
      bumpScale: 0.072,
      roughness: 0.9,
      metalness: 0.12,
      flatShading: true,
    }),
  );

  const islandDarkStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0b0f18'),
      bumpMap: rockBump,
      bumpScale: 0.078,
      roughness: 0.94,
      metalness: 0.08,
      flatShading: true,
    }),
  );

  // Forged dark cobalt-titanium sovereign trim (restrained Kali high-stage accent, replaces bright gold)
  const goldTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#475c7a'),
      emissive: new THREE.Color('#1d4ed8'),
      emissiveIntensity: 0.14,
      roughness: 0.24,
      metalness: 0.82,
    }),
  );

  const root = new THREE.Group();
  root.name = 'kali3977_obsidian_dragon_sanctuary';

  // =========================================================================
  // 1. SCULPTED FLOATING CRAG SANCTUARY (ZERO GRID LINES, NATURAL BASALT CLIFF)
  // =========================================================================
  const islandGroup = new THREE.Group();
  islandGroup.name = 'floating_crag_sanctuary';
  root.add(islandGroup);

  // Chiseled upper cliff plateau (organic 12-sided faceted crag)
  const plateauGeom = track(new THREE.CylinderGeometry(1.22, 1.32, 0.24, 12, 1));
  const pPos = plateauGeom.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const y = pPos.getY(i);
    const z = pPos.getZ(i);
    const angle = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    if (rad > 0.2) {
      const jitter = 1 + Math.sin(angle * 3.0) * 0.08 + Math.cos(angle * 5.0) * 0.05;
      pPos.setX(i, x * jitter);
      pPos.setZ(i, z * jitter);
      if (y < 0) {
        pPos.setY(i, y - Math.abs(Math.sin(angle * 4)) * 0.05);
      }
    }
  }
  plateauGeom.computeVertexNormals();
  const plateauMesh = new THREE.Mesh(plateauGeom, islandTopMat);
  plateauMesh.position.y = -0.06;
  plateauMesh.receiveShadow = true;
  plateauMesh.castShadow = true;
  islandGroup.add(plateauMesh);

  // Mid rocky stratum ledge
  const midCragGeom = track(new THREE.CylinderGeometry(1.28, 0.92, 0.34, 11, 2));
  const mPos = midCragGeom.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const x = mPos.getX(i);
    const z = mPos.getZ(i);
    const angle = Math.atan2(z, x);
    const jitter = 1 + Math.cos(angle * 4.0 + 0.5) * 0.1 + Math.sin(angle * 7.0) * 0.04;
    mPos.setX(i, x * jitter);
    mPos.setZ(i, z * jitter);
  }
  midCragGeom.computeVertexNormals();
  const midCragMesh = new THREE.Mesh(midCragGeom, islandStoneMat);
  midCragMesh.position.y = -0.32;
  midCragMesh.castShadow = true;
  midCragMesh.receiveShadow = true;
  islandGroup.add(midCragMesh);

  // Tapered stalactite cliff underside
  const underCragGeom = track(new THREE.ConeGeometry(0.92, 0.72, 9));
  underCragGeom.rotateX(Math.PI);
  const underCragMesh = new THREE.Mesh(underCragGeom, islandDarkStoneMat);
  underCragMesh.position.y = -0.82;
  islandGroup.add(underCragMesh);

  // Perched rocky outcrop stones on left & back edge for heroic depth
  const rockClusterSpecs = [
    { pos: [-0.88, 0.1, -0.34], scale: [0.34, 0.2, 0.28], rot: [0.1, 0.4, -0.15] },
    { pos: [0.82, 0.08, -0.48], scale: [0.3, 0.16, 0.26], rot: [-0.1, -0.5, 0.12] },
    { pos: [0.12, 0.07, -0.84], scale: [0.46, 0.18, 0.32], rot: [0.08, 0.2, 0.04] },
  ];
  const outcropBaseGeom = track(new THREE.DodecahedronGeometry(1, 0));
  for (const spec of rockClusterSpecs) {
    const rock = new THREE.Mesh(outcropBaseGeom, islandStoneMat);
    rock.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    rock.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
    rock.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    rock.castShadow = true;
    rock.receiveShadow = true;
    islandGroup.add(rock);
  }

  // Soft contact AO shadow directly under the perched dragon
  if (contactShadowTex) {
    const contactMat = track(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const contactDisc = new THREE.Mesh(track(new THREE.PlaneGeometry(1.72, 1.72)), contactMat);
    contactDisc.rotation.x = -Math.PI / 2;
    contactDisc.position.set(0, 0.068, 0.06);
    islandGroup.add(contactDisc);
  }

  // Orbiting floating basalt shards
  const floatingPebbles: THREE.Mesh[] = [];
  const shardGeom = track(new THREE.OctahedronGeometry(0.11, 0));
  const shardSpecs = [
    { x: -1.42, y: -0.18, z: 0.35, s: 0.92 },
    { x: 1.46, y: -0.08, z: -0.22, s: 0.78 },
    { x: -1.06, y: -0.55, z: -0.88, s: 0.68 },
    { x: 1.08, y: -0.5, z: 0.76, s: 0.62 },
  ];
  for (const s of shardSpecs) {
    const shard = new THREE.Mesh(shardGeom, islandStoneMat);
    shard.position.set(s.x, s.y, s.z);
    shard.scale.set(s.s, s.s * 1.45, s.s * 0.85);
    shard.userData = { baseY: s.y, phase: s.x * 2.1 + s.z };
    islandGroup.add(shard);
    floatingPebbles.push(shard);
  }

  // =========================================================================
  // 2. HEROIC QUADRUPED / RAMPANT FANTASY DRAGON ROOT
  // =========================================================================
  const dragonRoot = new THREE.Group();
  dragonRoot.name = 'dragon_root';
  dragonRoot.position.set(0, 0.06, 0.06);
  // Subtle heroic 3/4 stance so viewer sees skull profile, chest armor, wings, and coiled tail immediately
  dragonRoot.rotation.y = 0.24;
  root.add(dragonRoot);

  // Stage-specific anatomical groups (toggled cleanly by stage order 1..5)
  const stageAnatomy = {
    baby: new THREE.Group(),
    awakened: new THREE.Group(),
    battle: new THREE.Group(),
    ancient: new THREE.Group(),
    legendary: new THREE.Group(),
    legendaryHalo: new THREE.Group(),
    battleTailSpade: new THREE.Group(),
    legendaryTailHalberd: new THREE.Group(),
    babyTailTip: new THREE.Group(),
  };

  // Upper body breathing/posture group (elevated muscular quadruped chest)
  const upperBodyGroup = new THREE.Group();
  upperBodyGroup.name = 'dragon_upper_body';
  upperBodyGroup.position.set(0, 0.56, 0.02);
  dragonRoot.add(upperBodyGroup);

  // Attach stage anatomy overlay groups to upperBodyGroup
  upperBodyGroup.add(stageAnatomy.baby);
  upperBodyGroup.add(stageAnatomy.awakened);
  upperBodyGroup.add(stageAnatomy.battle);
  upperBodyGroup.add(stageAnatomy.ancient);
  upperBodyGroup.add(stageAnatomy.legendary);
  upperBodyGroup.add(stageAnatomy.legendaryHalo);

  // --- SCULPTED SOLID MUSCULAR TORSO WITH INTEGRATED VENTRAL BELLY HIDE (ZERO FLOATING CYLINDERS) ---
  const torsoSections: LoftSection[] = [
    { center: new THREE.Vector3(0, -0.23, -0.62), rx: 0.19, ry: 0.18, dorsalRidge: 0.03, bellyFlatten: 0.16 },
    { center: new THREE.Vector3(0, -0.19, -0.44), rx: 0.3, ry: 0.28, dorsalRidge: 0.045, bellyFlatten: 0.22 },
    { center: new THREE.Vector3(0, -0.14, -0.22), rx: 0.27, ry: 0.26, dorsalRidge: 0.048, bellyFlatten: 0.24 },
    { center: new THREE.Vector3(0, -0.05, 0.0), rx: 0.33, ry: 0.33, dorsalRidge: 0.055, bellyFlatten: 0.26 },
    { center: new THREE.Vector3(0, 0.08, 0.22), rx: 0.39, ry: 0.38, dorsalRidge: 0.065, bellyFlatten: 0.26 },
    { center: new THREE.Vector3(0, 0.21, 0.35), rx: 0.34, ry: 0.33, dorsalRidge: 0.055, bellyFlatten: 0.22 },
    { center: new THREE.Vector3(0, 0.33, 0.4), rx: 0.24, ry: 0.23, dorsalRidge: 0.035, bellyFlatten: 0.14 },
  ];
  const torsoBuilt = createLoftedBodyGeometry(torsoSections, 28, true, {
    ventralBlend: true,
    ribContour: 0.014,
  });
  const torsoGeom = track(torsoBuilt.geometry);
  ventralGeoms.push({ geometry: torsoGeom, weights: torsoBuilt.ventralWeights });
  const torsoMesh = new THREE.Mesh(torsoGeom, integratedHideMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  upperBodyGroup.add(torsoMesh);

  // Sculpted pectoral & scapular muscle contours seamlessly blending forelimbs & wings into torso
  const muscleCapGeom = track(new THREE.SphereGeometry(1, 18, 14));
  for (const side of [-1, 1]) {
    const deltoid = new THREE.Mesh(muscleCapGeom, bodyMat);
    deltoid.position.set(side * 0.29, 0.12, 0.26);
    deltoid.scale.set(0.19, 0.22, 0.22);
    deltoid.castShadow = true;
    upperBodyGroup.add(deltoid);

    const scapula = new THREE.Mesh(muscleCapGeom, bodyMat);
    scapula.position.set(side * 0.22, 0.24, 0.06);
    scapula.scale.set(0.15, 0.16, 0.21);
    upperBodyGroup.add(scapula);

    const haunch = new THREE.Mesh(muscleCapGeom, bodyMat);
    haunch.position.set(side * 0.24, -0.14, -0.38);
    haunch.scale.set(0.18, 0.21, 0.24);
    haunch.castShadow = true;
    upperBodyGroup.add(haunch);
  }

  // Sculpted Dorsal Spine Ridge Plates along back
  const dorsalRidgeGroup = new THREE.Group();
  dorsalRidgeGroup.name = 'dorsal_ridge_group';
  upperBodyGroup.add(dorsalRidgeGroup);

  const spineFinGeom = track(createCurvedBlade(0.18, 0.036, -0.09, 0.01));
  const backSpinePositions = [
    { y: 0.39, z: 0.22, s: 0.95, rx: -0.35 },
    { y: 0.34, z: 0.08, s: 1.15, rx: -0.42 },
    { y: 0.25, z: -0.07, s: 1.08, rx: -0.48 },
    { y: 0.16, z: -0.22, s: 0.96, rx: -0.52 },
    { y: 0.09, z: -0.37, s: 0.88, rx: -0.55 },
    { y: 0.03, z: -0.51, s: 0.78, rx: -0.58 },
  ];
  for (const sp of backSpinePositions) {
    const fin = new THREE.Mesh(spineFinGeom, scalesMat);
    fin.position.set(0, sp.y, sp.z);
    fin.scale.setScalar(sp.s);
    fin.rotation.x = sp.rx;
    fin.castShadow = true;
    dorsalRidgeGroup.add(fin);
  }

  // =========================================================================
  // 3. SINUOUS SOLID S-CURVED MUSCULAR NECK (SEAMLESSLY ROOTED INSIDE CHEST)
  // =========================================================================
  const neckGroup = new THREE.Group();
  neckGroup.name = 'dragon_neck';
  neckGroup.position.set(0, 0.32, 0.36);
  upperBodyGroup.add(neckGroup);

  const neckSections: LoftSection[] = [
    { center: new THREE.Vector3(0, -0.1, -0.04), rx: 0.27, ry: 0.26, dorsalRidge: 0.03, bellyFlatten: 0.14 },
    { center: new THREE.Vector3(0, 0.04, 0.02), rx: 0.225, ry: 0.22, dorsalRidge: 0.032, bellyFlatten: 0.15 },
    { center: new THREE.Vector3(0, 0.19, 0.055), rx: 0.19, ry: 0.185, dorsalRidge: 0.032, bellyFlatten: 0.15 },
    { center: new THREE.Vector3(0, 0.35, 0.04), rx: 0.168, ry: 0.165, dorsalRidge: 0.03, bellyFlatten: 0.14 },
    { center: new THREE.Vector3(0, 0.49, 0.075), rx: 0.156, ry: 0.152, dorsalRidge: 0.026, bellyFlatten: 0.12 },
    { center: new THREE.Vector3(0, 0.61, 0.15), rx: 0.155, ry: 0.148, dorsalRidge: 0.02, bellyFlatten: 0.1 },
  ];
  const neckBuilt = createLoftedBodyGeometry(neckSections, 24, true, {
    ventralBlend: true,
    ribContour: 0.01,
  });
  const neckGeom = track(neckBuilt.geometry);
  ventralGeoms.push({ geometry: neckGeom, weights: neckBuilt.ventralWeights });
  const neckMesh = new THREE.Mesh(neckGeom, integratedHideMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  neckGroup.add(neckMesh);

  // Swept dorsal neck spikes
  const neckSpikeGeom = track(createCurvedBlade(0.14, 0.028, -0.08, 0.01));
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const sp = new THREE.Mesh(neckSpikeGeom, scalesMat);
    sp.position.set(0, 0.08 + t * 0.45, -0.155 + t * 0.1);
    sp.rotation.x = -0.68 + t * 0.15;
    sp.scale.setScalar(0.85 + Math.sin(t * Math.PI) * 0.28);
    neckGroup.add(sp);
  }

  // =========================================================================
  // 4. RECONSTRUCTED CLOSE-UP PREDATORY DRAGON SKULL & FACIAL ANATOMY
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.name = 'dragon_head';
  headGroup.position.set(0, 0.59, 0.16);
  neckGroup.add(headGroup);

  // 4A. Anatomically Sculpted Angular Cranium, Recessed Eye Hollows & Wedge Predatory Snout
  const skullSections: LoftSection[] = [
    { center: new THREE.Vector3(0, 0.022, -0.24), rx: 0.172, ry: 0.148, dorsalRidge: 0.036, bellyFlatten: 0.22, cheekFlare: 0.1 },
    { center: new THREE.Vector3(0, 0.044, -0.10), rx: 0.226, ry: 0.176, dorsalRidge: 0.046, bellyFlatten: 0.26, cheekFlare: 0.22 },
    { center: new THREE.Vector3(0, 0.048, 0.03), rx: 0.214, ry: 0.166, dorsalRidge: 0.044, bellyFlatten: 0.28, cheekFlare: 0.18, orbitalTuck: 0.14 },
    { center: new THREE.Vector3(0, 0.038, 0.145), rx: 0.188, ry: 0.142, dorsalRidge: 0.04, bellyFlatten: 0.3, cheekFlare: 0.16, orbitalTuck: 0.22 },
    { center: new THREE.Vector3(0, 0.022, 0.265), rx: 0.152, ry: 0.114, dorsalRidge: 0.036, bellyFlatten: 0.34, snoutSquare: 0.26 },
    { center: new THREE.Vector3(0, 0.004, 0.385), rx: 0.122, ry: 0.088, dorsalRidge: 0.03, bellyFlatten: 0.36, snoutSquare: 0.32 },
    { center: new THREE.Vector3(0, -0.008, 0.495), rx: 0.096, ry: 0.072, dorsalRidge: 0.024, bellyFlatten: 0.36, snoutSquare: 0.28 },
    { center: new THREE.Vector3(0, -0.018, 0.575), rx: 0.068, ry: 0.052, dorsalRidge: 0.016, bellyFlatten: 0.32, snoutSquare: 0.2 },
    { center: new THREE.Vector3(0, -0.024, 0.625), rx: 0.036, ry: 0.032, dorsalRidge: 0.008, bellyFlatten: 0.26 },
  ];
  const skullBuilt = createLoftedBodyGeometry(skullSections, 32, true, { ventralBlend: false });
  const skullGeom = track(skullBuilt.geometry);
  const skullMesh = new THREE.Mesh(skullGeom, faceMat);
  skullMesh.castShadow = true;
  skullMesh.receiveShadow = true;
  headGroup.add(skullMesh);

  // 4B. Sculpted Overlapping Frontal & Nasal Bridge Osteoderm Scale Plates (close-up armor hierarchy)
  const dorsalPlateShape = new THREE.Shape();
  dorsalPlateShape.moveTo(0, 0.065);
  dorsalPlateShape.quadraticCurveTo(0.052, 0.015, 0.042, -0.045);
  dorsalPlateShape.lineTo(0, -0.075);
  dorsalPlateShape.lineTo(-0.042, -0.045);
  dorsalPlateShape.quadraticCurveTo(-0.052, 0.015, 0, 0.065);
  const dorsalPlateGeom = track(
    new THREE.ExtrudeGeometry(dorsalPlateShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2,
    }),
  );
  dorsalPlateGeom.center();

  const nasalPlatesSpec = [
    { y: 0.212, z: -0.09, sx: 1.42, sy: 1.25, sz: 1.1, rx: -1.42 },
    { y: 0.204, z: 0.02, sx: 1.28, sy: 1.18, sz: 1.05, rx: -1.36 },
    { y: 0.178, z: 0.135, sx: 1.06, sy: 1.05, sz: 1.0, rx: -1.32 },
    { y: 0.142, z: 0.245, sx: 0.9, sy: 0.96, sz: 0.95, rx: -1.32 },
    { y: 0.106, z: 0.35, sx: 0.78, sy: 0.88, sz: 0.9, rx: -1.36 },
    { y: 0.074, z: 0.445, sx: 0.66, sy: 0.78, sz: 0.85, rx: -1.42 },
    { y: 0.046, z: 0.528, sx: 0.52, sy: 0.65, sz: 0.8, rx: -1.48 },
  ];
  for (const np of nasalPlatesSpec) {
    const plate = new THREE.Mesh(dorsalPlateGeom, scalesMat);
    plate.position.set(0, np.y, np.z);
    plate.scale.set(np.sx, np.sy, np.sz);
    plate.rotation.x = np.rx;
    plate.castShadow = true;
    headGroup.add(plate);
  }

  // Sharp swept Rostral Nasal Horn Spur at snout tip
  const snoutHornGeom = track(createCurvedBlade(0.095, 0.022, -0.045, 0));
  const snoutHorn = new THREE.Mesh(snoutHornGeom, hornsMat);
  snoutHorn.position.set(0, 0.036, 0.535);
  snoutHorn.rotation.x = 0.28;
  snoutHorn.castShadow = true;
  headGroup.add(snoutHorn);

  // 4C. Flared Sculpted Nostril Arches, Deep Nasal Slits & Scalloped Maxillary Upper Lip Scales
  const nostrilHoodGeom = track(
    createTaperedCurveTube(
      [
        new THREE.Vector3(0, 0, -0.045),
        new THREE.Vector3(0.012, 0.016, 0.005),
        new THREE.Vector3(0.008, 0.006, 0.052),
      ],
      0.016,
      0.01,
      10,
      8,
    ),
  );
  const nostrilSlitGeom = track(new THREE.SphereGeometry(0.014, 10, 8));
  const lipScaleGeom = track(new THREE.BoxGeometry(0.024, 0.026, 0.068));

  for (const side of [-1, 1]) {
    // Raised lateral nostril hood ridge
    const hood = new THREE.Mesh(nostrilHoodGeom, scalesMat);
    hood.position.set(side * 0.062, 0.014, 0.505);
    hood.scale.x = side;
    hood.rotation.y = side * -0.18;
    hood.castShadow = true;
    headGroup.add(hood);

    // Recessed angled predatory slit nostril cavity
    const slit = new THREE.Mesh(nostrilSlitGeom, eyeRimMat);
    slit.position.set(side * 0.072, 0.011, 0.525);
    slit.scale.set(0.42, 0.58, 1.55);
    slit.rotation.y = side * -0.35;
    slit.rotation.z = side * 0.22;
    headGroup.add(slit);

    // Sculpted upper lip armor rim & interlocking maxillary scale plates
    const upperLipGeom = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(side * 0.172, -0.046, 0.04),
          new THREE.Vector3(side * 0.146, -0.05, 0.22),
          new THREE.Vector3(side * 0.108, -0.048, 0.41),
          new THREE.Vector3(side * 0.056, -0.042, 0.56),
          new THREE.Vector3(side * 0.018, -0.04, 0.61),
        ],
        0.024,
        0.014,
        14,
        9,
      ),
    );
    const upperLip = new THREE.Mesh(upperLipGeom, scalesMat);
    headGroup.add(upperLip);

    // Individual sculpted maxillary edge plates along upper snout (crisp silhouette in close-up)
    const lipPlatePositions = [
      { x: 0.138, y: -0.036, z: 0.22, ry: -0.22, s: 1.05 },
      { x: 0.118, y: -0.036, z: 0.33, ry: -0.26, s: 0.95 },
      { x: 0.095, y: -0.036, z: 0.43, ry: -0.3, s: 0.85 },
      { x: 0.068, y: -0.035, z: 0.52, ry: -0.36, s: 0.72 },
    ];
    for (const lp of lipPlatePositions) {
      const lPlate = new THREE.Mesh(lipScaleGeom, scalesMat);
      lPlate.position.set(side * lp.x, lp.y, lp.z);
      lPlate.rotation.set(0.08, side * lp.ry, side * -0.18);
      lPlate.scale.setScalar(lp.s);
      headGroup.add(lPlate);
    }

    // Muscular Masseter / Cheek-Hinge Tendon Wall (closes mouth corner cleanly when jaw opens)
    const masseter = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 12, 10)), mouthInnerMat);
    masseter.position.set(side * 0.128, -0.055, 0.03);
    masseter.scale.set(0.55, 0.92, 1.35);
    headGroup.add(masseter);
  }

  // 4D. Fierce Cantilevered Supraorbital Brow Ridges, Zygomatic Cheekbones & Swept Kali Jaw Spurs
  const browSpineGeom = track(createCurvedBlade(0.082, 0.02, -0.032, 0));
  for (const side of [-1, 1]) {
    // Heavy angular overhanging brow arch (creates intense predatory scowl over recessed eye)
    const browGeom = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(side * 0.052, 0.102, 0.32),
          new THREE.Vector3(side * 0.154, 0.136, 0.18),
          new THREE.Vector3(side * 0.204, 0.156, 0.04),
          new THREE.Vector3(side * 0.21, 0.146, -0.10),
          new THREE.Vector3(side * 0.182, 0.122, -0.22),
        ],
        0.022,
        0.044,
        16,
        10,
      ),
    );
    const brow = new THREE.Mesh(browGeom, scalesMat);
    brow.castShadow = true;
    headGroup.add(brow);

    // 3 Layered Supraorbital Brow Osteoderm Spines sweeping rearward
    const browSpinesSpec = [
      { x: 0.172, y: 0.146, z: 0.12, rx: -0.78, ry: 0.28, rz: -0.52, s: 0.72 },
      { x: 0.202, y: 0.16, z: 0.01, rx: -0.72, ry: 0.24, rz: -0.48, s: 1.05 },
      { x: 0.205, y: 0.15, z: -0.11, rx: -0.82, ry: 0.2, rz: -0.54, s: 0.92 },
    ];
    for (const bs of browSpinesSpec) {
      const spur = new THREE.Mesh(browSpineGeom, hornsMat);
      spur.position.set(side * bs.x, bs.y, bs.z);
      spur.rotation.set(bs.rx, side * bs.ry, side * bs.rz);
      spur.scale.setScalar(bs.s);
      spur.castShadow = true;
      headGroup.add(spur);
    }

    // Prominent Zygomatic Cheekbone Armor Ridge beneath eye socket
    const cheekGeom = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(side * 0.115, -0.012, 0.28),
          new THREE.Vector3(side * 0.188, -0.008, 0.11),
          new THREE.Vector3(side * 0.236, -0.022, -0.08),
          new THREE.Vector3(side * 0.22, -0.04, -0.21),
        ],
        0.022,
        0.04,
        14,
        9,
      ),
    );
    const cheek = new THREE.Mesh(cheekGeom, scalesMat);
    cheek.castShadow = true;
    headGroup.add(cheek);

    // 3 Sharp Swept Temporal & Jaw-Angle Kali Horns fanning rearward
    const frill1 = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.195, 0.056, -0.08),
            new THREE.Vector3(side * 0.275, 0.068, -0.24),
            new THREE.Vector3(side * 0.328, 0.054, -0.42),
          ],
          0.032,
          0.004,
          12,
          8,
        ),
      ),
      hornsMat,
    );
    frill1.castShadow = true;
    headGroup.add(frill1);

    const frill2 = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.198, -0.015, -0.09),
            new THREE.Vector3(side * 0.272, -0.03, -0.24),
            new THREE.Vector3(side * 0.312, -0.052, -0.39),
          ],
          0.028,
          0.004,
          12,
          8,
        ),
      ),
      hornsMat,
    );
    frill2.castShadow = true;
    headGroup.add(frill2);

    const frill3 = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.175, -0.068, -0.09),
            new THREE.Vector3(side * 0.238, -0.095, -0.22),
            new THREE.Vector3(side * 0.268, -0.128, -0.34),
          ],
          0.022,
          0.004,
          10,
          7,
        ),
      ),
      hornsMat,
    );
    headGroup.add(frill3);
  }

  // 4E. Deep-Set Predatory Reptilian Eye Sockets (sculpted scaly lids, dark rim, slit-pupil iris, wet cornea)
  const buildEyeSocket = (side: -1 | 1) => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.146, 0.064, 0.148);
    socket.rotation.y = side * 0.44;
    socket.rotation.z = side * -0.11;
    headGroup.add(socket);

    // Deep dark recessed orbital cavity
    const orbit = new THREE.Mesh(track(new THREE.SphereGeometry(0.058, 16, 14)), eyeRimMat);
    orbit.scale.set(0.92, 0.82, 0.72);
    orbit.position.z = -0.018;
    socket.add(orbit);

    // Sculpted dark scaly orbital rim frame (creates realistic lid crease & depth)
    const eyeRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.049, 0.009, 10, 24)), scalesMat);
    eyeRim.position.z = 0.012;
    eyeRim.scale.set(1.12, 0.84, 0.85);
    socket.add(eyeRim);

    // Inner dark tear-line rim
    const innerRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.044, 0.005, 8, 20)), eyeRimMat);
    innerRim.position.z = 0.016;
    innerRim.scale.set(1.06, 0.82, 0.8);
    socket.add(innerRim);

    // Cursor-tracking reptilian eyeball + clearcoated glossy cornea
    const pupilGroup = new THREE.Group();
    socket.add(pupilGroup);

    const eyeball = new THREE.Mesh(track(new THREE.SphereGeometry(0.047, 22, 18)), irisMat);
    eyeball.rotation.y = -Math.PI / 2;
    pupilGroup.add(eyeball);

    const cornea = new THREE.Mesh(track(new THREE.SphereGeometry(0.0505, 20, 16)), corneaMat);
    pupilGroup.add(cornea);

    // Sculpted overhanging scaly upper & lower blinking eyelids (narrow predatory aperture)
    const upperLidGeom = track(
      new THREE.SphereGeometry(0.054, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    );
    const upperLid = new THREE.Mesh(upperLidGeom, faceMat);
    upperLid.rotation.x = -0.48;
    socket.add(upperLid);

    const lowerLidGeom = track(
      new THREE.SphereGeometry(0.054, 18, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
    );
    const lowerLid = new THREE.Mesh(lowerLidGeom, faceMat);
    lowerLid.rotation.x = 0.46;
    socket.add(lowerLid);

    return { socket, pupilGroup, upperLid, lowerLid };
  };

  const leftEye = buildEyeSocket(-1);
  const rightEye = buildEyeSocket(1);

  // 4F. Sculpted Upper Palate Roof, Raised Gum Arch & Properly Rooted Predator Dentition
  const upperPalateSections: LoftSection[] = [
    { center: new THREE.Vector3(0, -0.044, 0.02), rx: 0.136, ry: 0.025 },
    { center: new THREE.Vector3(0, -0.048, 0.22), rx: 0.112, ry: 0.021 },
    { center: new THREE.Vector3(0, -0.048, 0.44), rx: 0.074, ry: 0.015 },
    { center: new THREE.Vector3(0, -0.044, 0.56), rx: 0.036, ry: 0.01 },
  ];
  const upperPalateGeom = track(
    createLoftedBodyGeometry(upperPalateSections, 18, true, { ventralBlend: false }).geometry,
  );
  const upperPalateMesh = new THREE.Mesh(upperPalateGeom, gumMat);
  headGroup.add(upperPalateMesh);

  // Sharp recurved fangs rooted directly inside upper gum arch (zero floating teeth!)
  const fangGeom = track(createCurvedBlade(0.064, 0.011, -0.016, 0));
  const upperTeethLayout: Array<{ x: number; y: number; z: number; scale: number; pitch: number }> = [
    { x: 0.036, y: -0.044, z: 0.555, scale: 0.68, pitch: Math.PI + 0.08 }, // front premaxillary incisor
    { x: 0.068, y: -0.046, z: 0.475, scale: 1.24, pitch: Math.PI + 0.04 }, // primary long curved fang
    { x: 0.09, y: -0.047, z: 0.39, scale: 0.88, pitch: Math.PI },
    { x: 0.106, y: -0.046, z: 0.305, scale: 0.96, pitch: Math.PI - 0.02 }, // secondary canine
    { x: 0.12, y: -0.045, z: 0.22, scale: 0.72, pitch: Math.PI - 0.05 },
    { x: 0.132, y: -0.043, z: 0.135, scale: 0.56, pitch: Math.PI - 0.08 },
  ];
  for (const side of [-1, 1]) {
    for (const t of upperTeethLayout) {
      const tooth = new THREE.Mesh(fangGeom, fangMat);
      tooth.position.set(side * t.x, t.y, t.z);
      tooth.rotation.x = t.pitch;
      tooth.rotation.z = side * 0.05;
      tooth.scale.setScalar(t.scale);
      headGroup.add(tooth);
    }
  }

  // 4G. Articulated Muscular Lower Jaw (sculpted mandible, chin armor keel, gums, curved tongue & rooted lower fangs)
  const jawGroup = new THREE.Group();
  jawGroup.name = 'dragon_jaw';
  jawGroup.position.set(0, -0.068, 0.02);
  headGroup.add(jawGroup);

  const jawSections: LoftSection[] = [
    { center: new THREE.Vector3(0, -0.01, -0.09), rx: 0.172, ry: 0.072, bellyFlatten: 0.24, cheekFlare: 0.14 },
    { center: new THREE.Vector3(0, -0.022, 0.11), rx: 0.138, ry: 0.06, bellyFlatten: 0.3, snoutSquare: 0.18 },
    { center: new THREE.Vector3(0, -0.02, 0.32), rx: 0.098, ry: 0.048, bellyFlatten: 0.34, snoutSquare: 0.22 },
    { center: new THREE.Vector3(0, -0.01, 0.48), rx: 0.064, ry: 0.036, bellyFlatten: 0.3, snoutSquare: 0.16 },
    { center: new THREE.Vector3(0, -0.004, 0.555), rx: 0.034, ry: 0.024, bellyFlatten: 0.26 },
  ];
  const jawBuilt = createLoftedBodyGeometry(jawSections, 24, true, { ventralBlend: true });
  const jawGeom = track(jawBuilt.geometry);
  ventralGeoms.push({ geometry: jawGeom, weights: jawBuilt.ventralWeights });
  const jawMesh = new THREE.Mesh(jawGeom, integratedHideMat);
  jawMesh.castShadow = true;
  jawGroup.add(jawMesh);

  // Lower mandibular lip trim ridges
  for (const side of [-1, 1]) {
    const lowerLipGeom = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(side * 0.142, 0.016, 0.04),
          new THREE.Vector3(side * 0.114, 0.012, 0.26),
          new THREE.Vector3(side * 0.072, 0.012, 0.45),
          new THREE.Vector3(side * 0.026, 0.012, 0.545),
        ],
        0.018,
        0.011,
        12,
        8,
      ),
    );
    const lowerLip = new THREE.Mesh(lowerLipGeom, scalesMat);
    jawGroup.add(lowerLip);
  }

  // Sculpted Dark Inner Mouth Floor & Gum Arch
  const lowerGumSections: LoftSection[] = [
    { center: new THREE.Vector3(0, 0.014, 0.0), rx: 0.124, ry: 0.018 },
    { center: new THREE.Vector3(0, 0.012, 0.22), rx: 0.098, ry: 0.016 },
    { center: new THREE.Vector3(0, 0.012, 0.41), rx: 0.064, ry: 0.012 },
    { center: new THREE.Vector3(0, 0.012, 0.51), rx: 0.032, ry: 0.008 },
  ];
  const lowerGumGeom = track(
    createLoftedBodyGeometry(lowerGumSections, 18, true, { ventralBlend: false }).geometry,
  );
  const lowerGumMesh = new THREE.Mesh(lowerGumGeom, mouthInnerMat);
  jawGroup.add(lowerGumMesh);

  // Sculpted Multi-Section Organic Muscular Dragon Tongue (clearcoated wet finish)
  const tongueSections: LoftSection[] = [
    { center: new THREE.Vector3(0, 0.02, 0.02), rx: 0.07, ry: 0.022, bellyFlatten: 0.35 },
    { center: new THREE.Vector3(0, 0.03, 0.18), rx: 0.056, ry: 0.019, bellyFlatten: 0.3 },
    { center: new THREE.Vector3(0, 0.025, 0.33), rx: 0.04, ry: 0.014, bellyFlatten: 0.25 },
    { center: new THREE.Vector3(0, 0.018, 0.43), rx: 0.022, ry: 0.009, bellyFlatten: 0.2 },
    { center: new THREE.Vector3(0, 0.015, 0.49), rx: 0.006, ry: 0.004, bellyFlatten: 0.15 },
  ];
  const tongueGeom = track(
    createLoftedBodyGeometry(tongueSections, 18, true, { ventralBlend: false }).geometry,
  );
  const tongueMesh = new THREE.Mesh(tongueGeom, tongueMat);
  jawGroup.add(tongueMesh);

  // Armored Chin Osteoderm Keel & Swept Under-Jaw Spurs
  for (let i = 0; i < 4; i++) {
    const chinSpike = new THREE.Mesh(fangGeom, hornsMat);
    chinSpike.position.set(0, -0.054 + i * 0.004, 0.38 - i * 0.105);
    chinSpike.rotation.x = Math.PI + 0.52;
    chinSpike.scale.setScalar(0.76 + i * 0.22);
    jawGroup.add(chinSpike);
  }

  // Rooted Lower Jaw Curved Predator Canines & Serrated Cheek Teeth (5 per side)
  const lowerTeethLayout: Array<{ x: number; y: number; z: number; scale: number }> = [
    { x: 0.042, y: 0.006, z: 0.49, scale: 0.94 }, // interlocking front lower canine
    { x: 0.068, y: 0.006, z: 0.41, scale: 0.72 },
    { x: 0.088, y: 0.006, z: 0.32, scale: 0.78 },
    { x: 0.102, y: 0.005, z: 0.23, scale: 0.62 },
    { x: 0.114, y: 0.004, z: 0.14, scale: 0.48 },
  ];
  for (const side of [-1, 1]) {
    for (const t of lowerTeethLayout) {
      const lTooth = new THREE.Mesh(fangGeom, fangMat);
      lTooth.position.set(side * t.x, t.y, t.z);
      lTooth.rotation.z = side * -0.07;
      lTooth.scale.setScalar(t.scale);
      jawGroup.add(lTooth);
    }
  }

  // 4H. Swept S-Curved Primary Obsidian-Keratin Horns with Ribbed Root Collars
  const hornCollarGeom = track(new THREE.TorusGeometry(0.054, 0.017, 10, 18));
  const buildPrimaryHorn = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.136, 0.148, -0.065);
    headGroup.add(g);

    // Double-tiered sculpted cranial horn base collar (seats horn organically into skull)
    const collar = new THREE.Mesh(hornCollarGeom, scalesMat);
    collar.rotation.x = Math.PI / 2 - 0.55;
    collar.rotation.y = side * 0.22;
    g.add(collar);

    const collarInner = new THREE.Mesh(hornCollarGeom, hornsMat);
    collarInner.position.set(side * 0.016, 0.024, -0.036);
    collarInner.scale.setScalar(0.84);
    collarInner.rotation.x = Math.PI / 2 - 0.58;
    collarInner.rotation.y = side * 0.24;
    g.add(collarInner);

    const hornGeom = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.062, 0.095, -0.15),
          new THREE.Vector3(side * 0.148, 0.168, -0.36),
          new THREE.Vector3(side * 0.182, 0.275, -0.57),
          new THREE.Vector3(side * 0.156, 0.405, -0.72),
        ],
        0.051,
        0.005,
        24,
        12,
      ),
    );
    const hornMesh = new THREE.Mesh(hornGeom, hornsMat);
    hornMesh.castShadow = true;
    g.add(hornMesh);
    return g;
  };
  const leftHornGroup = buildPrimaryHorn(-1);
  const rightHornGroup = buildPrimaryHorn(1);

  // Branching Crown & Elder/Legendary Horns (Stages 4–5)
  const crownHornBranches = new THREE.Group();
  crownHornBranches.name = 'crown_horn_branches';
  headGroup.add(crownHornBranches);

  for (const side of [-1, 1]) {
    const lowerBranch = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.145, 0.084, -0.12),
            new THREE.Vector3(side * 0.285, 0.146, -0.29),
            new THREE.Vector3(side * 0.405, 0.23, -0.48),
          ],
          0.033,
          0.004,
          16,
          10,
        ),
      ),
      hornsMat,
    );
    lowerBranch.castShadow = true;
    crownHornBranches.add(lowerBranch);

    const upperTine = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.195, 0.228, -0.33),
            new THREE.Vector3(side * 0.268, 0.395, -0.4),
            new THREE.Vector3(side * 0.244, 0.565, -0.48),
          ],
          0.025,
          0.004,
          14,
          9,
        ),
      ),
      hornsMat,
    );
    upperTine.castShadow = true;
    crownHornBranches.add(upperTine);
  }

  // =========================================================================
  // 5. ANATOMICAL BAT-LIKE LEATHERY DRAGON WINGS (CURVED MEMBRANES + PHALANGES)
  // =========================================================================
  const buildDragonWing = (side: -1 | 1) => {
    const wingGroup = new THREE.Group();
    wingGroup.name = side === -1 ? 'left_wing' : 'right_wing';
    wingGroup.position.set(side * 0.28, 0.26, 0.08);
    upperBodyGroup.add(wingGroup);

    // Wing Humerus -> Forearm -> Wrist Apex
    const shoulder = new THREE.Vector3(0, 0, 0);
    const elbow = new THREE.Vector3(side * 0.38, 0.26, -0.22);
    const wrist = new THREE.Vector3(side * 0.78, 0.72, -0.06);

    const armGeom = track(
      createTaperedCurveTube([shoulder, elbow, wrist], 0.068, 0.044, 14, 9),
    );
    const armMesh = new THREE.Mesh(armGeom, bodyMat);
    armMesh.castShadow = true;
    wingGroup.add(armMesh);

    // Sculpted anatomical joint nodules at shoulder, elbow, and wrist apex
    const jointGeo = track(new THREE.SphereGeometry(0.058, 10, 8));
    const shoulderJoint = new THREE.Mesh(jointGeo, scalesMat);
    shoulderJoint.scale.set(1.18, 0.95, 1.15);
    wingGroup.add(shoulderJoint);

    const elbowJoint = new THREE.Mesh(jointGeo, scalesMat);
    elbowJoint.position.copy(elbow);
    elbowJoint.scale.set(0.95, 0.85, 0.95);
    wingGroup.add(elbowJoint);

    const wristJoint = new THREE.Mesh(jointGeo, scalesMat);
    wristJoint.position.copy(wrist);
    wristJoint.scale.set(0.88, 0.88, 0.88);
    wingGroup.add(wristJoint);

    // Sharp curved Wing-Thumb Claw Spur at wrist apex
    const wingClaw = new THREE.Mesh(track(createCurvedBlade(0.17, 0.024, 0.07, -0.02)), clawsMat);
    wingClaw.position.copy(wrist);
    wingClaw.rotation.z = side * -0.42;
    wingClaw.rotation.x = 0.25;
    wingGroup.add(wingClaw);

    // Outer Wing Tip Assembly (radiating phalanges + curved leathery panels)
    const wingTip = new THREE.Group();
    wingTip.position.copy(wrist);
    wingGroup.add(wingTip);

    // 4 curved radiating bony wing finger spars (relative to wrist)
    const f1: THREE.Vector3[] = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.58, 0.22, -0.14),
      new THREE.Vector3(side * 1.18, 0.18, -0.34),
      new THREE.Vector3(side * 1.54, -0.06, -0.46),
    ];
    const f2: THREE.Vector3[] = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.44, -0.12, -0.18),
      new THREE.Vector3(side * 0.92, -0.36, -0.34),
      new THREE.Vector3(side * 1.18, -0.68, -0.42),
    ];
    const f3: THREE.Vector3[] = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.2, -0.26, -0.18),
      new THREE.Vector3(side * 0.44, -0.58, -0.3),
      new THREE.Vector3(side * 0.62, -0.88, -0.36),
    ];
    const f4: THREE.Vector3[] = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * -0.06, -0.32, -0.14),
      new THREE.Vector3(side * -0.14, -0.64, -0.22),
      new THREE.Vector3(side * -0.2, -0.9, -0.24),
    ];

    const fingerList = [f1, f2, f3, f4];
    for (let idx = 0; idx < fingerList.length; idx++) {
      const sparGeom = track(
        createTaperedCurveTube(fingerList[idx], 0.03 - idx * 0.003, 0.007, 14, 7),
      );
      const sparMesh = new THREE.Mesh(sparGeom, scalesMat);
      sparMesh.castShadow = true;
      wingTip.add(sparMesh);
    }

    // 3 Curved Scalloped Outer Membrane Panels between fingers
    const camberDir = new THREE.Vector3(0, 0.35, 0.92).normalize();
    const panelPairs: Array<[THREE.Vector3[], THREE.Vector3[], number]> = [
      [f1, f2, 0.14],
      [f2, f3, 0.13],
      [f3, f4, 0.12],
    ];
    for (const [sA, sB, scallop] of panelPairs) {
      const pGeom = track(createCurvedWingPanel(sA, sB, camberDir, 0.075, scallop, 6, 6));
      const pMesh = new THREE.Mesh(pGeom, wingsMat);
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      wingTip.add(pMesh);
    }

    // Inner Flank Membrane Panel connecting innermost finger back to dragon torso/elbow
    const flankEdge: THREE.Vector3[] = [
      new THREE.Vector3(-wrist.x, -wrist.y, -wrist.z),
      new THREE.Vector3(-wrist.x * 0.85, -wrist.y - 0.18, -wrist.z - 0.16),
      new THREE.Vector3(-wrist.x * 0.72, -wrist.y - 0.44, -wrist.z - 0.34),
      new THREE.Vector3(-wrist.x * 0.65, -wrist.y - 0.62, -wrist.z - 0.48),
    ];
    const innerPanelGeom = track(createCurvedWingPanel(f4, flankEdge, camberDir, 0.06, 0.12, 6, 6));
    const innerPanelMesh = new THREE.Mesh(innerPanelGeom, wingsMat);
    innerPanelMesh.castShadow = true;
    wingTip.add(innerPanelMesh);

    return { wingGroup, wingTip };
  };

  const leftWing = buildDragonWing(-1);
  const rightWing = buildDragonWing(1);

  // =========================================================================
  // 6. MUSCULAR ARTICULATED FORE-LEGS, HIND-LEGS & GRIPPING OBSIDIAN TALONS
  // =========================================================================
  const buildPawClaws = (parent: THREE.Group, scale = 1.0) => {
    const clawGeom = track(createCurvedBlade(0.15 * scale, 0.022 * scale, 0.06 * scale, 0.08 * scale));
    const spreadAngles = [-0.42, 0, 0.42];
    for (const ang of spreadAngles) {
      const toeHolder = new THREE.Group();
      toeHolder.rotation.y = ang;
      parent.add(toeHolder);

      // Muscular knuckle toe
      const toe = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.032 * scale, 0.08 * scale, 6, 8)),
        bodyMat,
      );
      toe.rotation.x = Math.PI / 2 - 0.15;
      toe.position.set(0, 0.028 * scale, 0.065 * scale);
      toeHolder.add(toe);

      // Razor-sharp curved obsidian talon
      const talon = new THREE.Mesh(clawGeom, clawsMat);
      talon.position.set(0, 0.042 * scale, 0.12 * scale);
      talon.rotation.x = Math.PI * 0.62;
      talon.castShadow = true;
      toeHolder.add(talon);
    }
    // Rear dewclaw spur
    const dew = new THREE.Mesh(clawGeom, clawsMat);
    dew.position.set(0, 0.06 * scale, -0.06 * scale);
    dew.rotation.y = Math.PI;
    dew.rotation.x = Math.PI * 0.55;
    dew.scale.setScalar(0.75);
    parent.add(dew);
  };

  for (const side of [-1, 1]) {
    // --- FORELEG (broad muscular shoulder gripping front crag ledge) ---
    const foreLeg = new THREE.Group();
    foreLeg.position.set(side * 0.34, 0.64, 0.34);
    dragonRoot.add(foreLeg);

    const foreTube = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.12, -0.22, -0.06),
          new THREE.Vector3(side * 0.1, -0.44, 0.08),
          new THREE.Vector3(side * 0.08, -0.6, 0.16),
        ],
        0.135,
        0.072,
        14,
        10,
      ),
    );
    const foreMesh = new THREE.Mesh(foreTube, bodyMat);
    foreMesh.castShadow = true;
    foreMesh.receiveShadow = true;
    foreLeg.add(foreMesh);

    // Armored elbow spur
    const elbowSpur = new THREE.Mesh(track(createCurvedBlade(0.11, 0.024, -0.05, 0)), scalesMat);
    elbowSpur.position.set(side * 0.12, -0.22, -0.1);
    elbowSpur.rotation.x = -0.8;
    foreLeg.add(elbowSpur);

    const forePaw = new THREE.Group();
    forePaw.position.set(side * 0.08, -0.62, 0.18);
    forePaw.rotation.y = side * -0.18;
    foreLeg.add(forePaw);
    buildPawClaws(forePaw, 1.0);

    // --- HINDLEG (powerful digitigrade haunch planted solidly on cliff) ---
    const hindLeg = new THREE.Group();
    hindLeg.position.set(side * 0.3, 0.42, -0.34);
    dragonRoot.add(hindLeg);

    const hindTube = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(0, 0.06, 0.02),
          new THREE.Vector3(side * 0.16, -0.08, 0.14),
          new THREE.Vector3(side * 0.14, -0.26, -0.08),
          new THREE.Vector3(side * 0.13, -0.39, 0.08),
        ],
        0.165,
        0.076,
        16,
        10,
      ),
    );
    const hindMesh = new THREE.Mesh(hindTube, bodyMat);
    hindMesh.castShadow = true;
    hindMesh.receiveShadow = true;
    hindLeg.add(hindMesh);

    const hindPaw = new THREE.Group();
    hindPaw.position.set(side * 0.13, -0.4, 0.12);
    hindPaw.rotation.y = side * 0.22;
    hindLeg.add(hindPaw);
    buildPawClaws(hindPaw, 1.08);
  }

  // =========================================================================
  // 7. SINUOUS 7-SEGMENT COILING MUSCULAR TAIL + STAGE-DISTINCT TIPS
  // =========================================================================
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Group = upperBodyGroup;
  const segCount = 7;

  for (let i = 0; i < segCount; i++) {
    const t = i / (segCount - 1);
    const segGroup = new THREE.Group();
    if (i === 0) {
      segGroup.position.set(0, -0.22, -0.56);
    } else {
      segGroup.position.set(0, -0.012, -0.245);
    }
    tailParent.add(segGroup);
    tailSegments.push(segGroup);

    const rStart = 0.165 * (1 - t * 0.68);
    const rEnd = 0.165 * (1 - Math.min(0.9, (t + 0.14) * 0.68));
    const segGeom = track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.008, -0.13),
          new THREE.Vector3(0, -0.012, -0.26),
        ],
        rStart,
        rEnd,
        8,
        10,
      ),
    );
    const segMesh = new THREE.Mesh(segGeom, tailMat);
    segMesh.castShadow = true;
    segGroup.add(segMesh);

    // Dorsal tail blade spine
    const tailSpine = new THREE.Mesh(
      track(createCurvedBlade(0.11 * (1 - t * 0.45), 0.024 * (1 - t * 0.45), -0.06, 0)),
      scalesMat,
    );
    tailSpine.position.set(0, rStart * 0.85, -0.12);
    tailSpine.rotation.x = -0.62;
    segGroup.add(tailSpine);

    tailParent = segGroup;
  }

  // Stage-distinct Tail Tips mounted on last segment
  const tailTipAnchor = tailSegments[tailSegments.length - 1];

  // Stage 1: Sleek rounded baby hatchling tail tip
  stageAnatomy.babyTailTip.position.set(0, -0.01, -0.25);
  const babyTipCone = new THREE.Mesh(track(new THREE.ConeGeometry(0.045, 0.18, 10)), tailMat);
  babyTipCone.rotation.x = -Math.PI / 2;
  babyTipCone.position.z = -0.08;
  stageAnatomy.babyTailTip.add(babyTipCone);
  tailTipAnchor.add(stageAnatomy.babyTailTip);

  // Stage 2–3: Armored Serrated Battle Tail Spade
  stageAnatomy.battleTailSpade.position.set(0, -0.01, -0.25);
  const spadeShape = new THREE.Shape();
  spadeShape.moveTo(0, 0);
  spadeShape.quadraticCurveTo(0.14, 0.09, 0.11, 0.22);
  spadeShape.lineTo(0, 0.38);
  spadeShape.lineTo(-0.11, 0.22);
  spadeShape.quadraticCurveTo(-0.14, 0.09, 0, 0);
  const spadeGeom = track(
    new THREE.ExtrudeGeometry(spadeShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    }),
  );
  spadeGeom.center();
  const spadeMesh = new THREE.Mesh(spadeGeom, scalesMat);
  spadeMesh.rotation.x = Math.PI / 2;
  spadeMesh.position.z = -0.18;
  spadeMesh.castShadow = true;
  stageAnatomy.battleTailSpade.add(spadeMesh);
  tailTipAnchor.add(stageAnatomy.battleTailSpade);

  // Stage 4–5: Gilded Sovereign Halberd Tail Crest
  stageAnatomy.legendaryTailHalberd.position.set(0, -0.01, -0.25);
  const halberdMesh = new THREE.Mesh(spadeGeom, goldTrimMat);
  halberdMesh.rotation.x = Math.PI / 2;
  halberdMesh.scale.set(1.38, 1.42, 1.1);
  halberdMesh.position.z = -0.22;
  stageAnatomy.legendaryTailHalberd.add(halberdMesh);
  const halberdCore = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.055, 0)), markingsMat);
  halberdCore.position.set(0, 0.01, -0.2);
  stageAnatomy.legendaryTailHalberd.add(halberdCore);
  tailTipAnchor.add(stageAnatomy.legendaryTailHalberd);

  // =========================================================================
  // 8. DRAMATIC 5-STAGE ANATOMICAL PROGRESSION OVERLAYS
  // =========================================================================

  // Stage 2 (Awakened): Sleek dorsal ridge fins & flank osteoderms
  for (const side of [-1, 1]) {
    const flankRidge = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.26, 0.14, 0.24),
            new THREE.Vector3(side * 0.34, 0.08, 0.02),
            new THREE.Vector3(side * 0.28, -0.04, -0.26),
          ],
          0.032,
          0.012,
          10,
          7,
        ),
      ),
      scalesMat,
    );
    stageAnatomy.awakened.add(flankRidge);
  }

  // Stage 3 (Battle): Swept Angular Osteoderm Shoulder Ridge Blades + Contoured Sternum Ridge
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const crestBlade = new THREE.Mesh(
        track(createCurvedBlade(0.24 - k * 0.035, 0.036 - k * 0.005, -0.11, 0)),
        scalesMat,
      );
      crestBlade.position.set(side * (0.35 + k * 0.03), 0.25 - k * 0.055, 0.28 - k * 0.09);
      crestBlade.rotation.z = side * (-0.52 - k * 0.12);
      crestBlade.rotation.x = -0.45 - k * 0.08;
      crestBlade.castShadow = true;
      stageAnatomy.battle.add(crestBlade);
    }

    const warSpur = new THREE.Mesh(track(createCurvedBlade(0.22, 0.032, -0.1, 0)), hornsMat);
    warSpur.position.set(side * 0.38, 0.31, 0.22);
    warSpur.rotation.z = side * -0.58;
    warSpur.rotation.x = -0.38;
    stageAnatomy.battle.add(warSpur);
  }
  const sternumRidge = new THREE.Mesh(
    track(
      createTaperedCurveTube(
        [
          new THREE.Vector3(0, 0.26, 0.52),
          new THREE.Vector3(0, 0.11, 0.51),
          new THREE.Vector3(0, -0.05, 0.43),
        ],
        0.034,
        0.012,
        10,
        8,
      ),
    ),
    scalesMat,
  );
  stageAnatomy.battle.add(sternumRidge);

  // Stage 4 (Ancient): Tall Sweeping Elder Dorsal Fin Crown & Shoulder Spires
  for (let i = 0; i < 6; i++) {
    const spire = new THREE.Mesh(track(createCurvedBlade(0.28 - i * 0.02, 0.038, -0.14, 0)), hornsMat);
    spire.position.set(0, 0.41 - i * 0.065, 0.2 - i * 0.14);
    spire.rotation.x = -0.45 - i * 0.04;
    stageAnatomy.ancient.add(spire);
  }

  // Stage 5 (Legendary): Gilded Swept Sovereign Shoulder Crests & Floating Runic Halo
  for (const side of [-1, 1]) {
    const gildedCrest = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.28, 0.31, 0.32),
            new THREE.Vector3(side * 0.43, 0.35, 0.18),
            new THREE.Vector3(side * 0.47, 0.28, -0.04),
          ],
          0.038,
          0.012,
          12,
          8,
        ),
      ),
      goldTrimMat,
    );
    stageAnatomy.legendary.add(gildedCrest);

    const apexWingHorn = new THREE.Mesh(track(createCurvedBlade(0.32, 0.038, -0.15, 0)), goldTrimMat);
    apexWingHorn.position.set(side * 0.42, 0.38, 0.16);
    apexWingHorn.rotation.z = side * -0.52;
    apexWingHorn.rotation.x = -0.42;
    stageAnatomy.legendary.add(apexWingHorn);
  }

  // Sovereign Floating Gilded Rune Halo behind the Legendary Dragon's shoulders
  const haloRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.68, 0.018, 10, 48)), goldTrimMat);
  haloRing.position.set(0, 0.72, -0.26);
  stageAnatomy.legendaryHalo.add(haloRing);
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2;
    const runeShard = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.048, 0)), markingsMat);
    runeShard.position.set(Math.cos(ang) * 0.74, 0.72 + Math.sin(ang) * 0.74, -0.26);
    stageAnatomy.legendaryHalo.add(runeShard);
  }

  // Energy Rune Seam Markings (shown on stages 2..5)
  const energyMarkingsGroup = new THREE.Group();
  energyMarkingsGroup.name = 'energy_markings';
  upperBodyGroup.add(energyMarkingsGroup);
  for (const side of [-1, 1]) {
    const runeSeam = new THREE.Mesh(
      track(
        createTaperedCurveTube(
          [
            new THREE.Vector3(side * 0.24, 0.16, 0.34),
            new THREE.Vector3(side * 0.34, 0.05, 0.08),
            new THREE.Vector3(side * 0.26, -0.09, -0.22),
          ],
          0.014,
          0.008,
          12,
          6,
        ),
      ),
      markingsMat,
    );
    energyMarkingsGroup.add(runeSeam);
  }
  const chestGem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.068, 0)), markingsMat);
  chestGem.position.set(0, 0.18, 0.57);
  chestGem.scale.set(0.85, 1.3, 0.55);
  energyMarkingsGroup.add(chestGem);

  // Floating Embers (Ancient & Legendary stages)
  const emberGroup = new THREE.Group();
  emberGroup.name = 'dragon_embers';
  dragonRoot.add(emberGroup);
  const emberMeshes: THREE.Mesh[] = [];
  const emberGeom = track(new THREE.OctahedronGeometry(0.028, 0));
  for (let e = 0; e < 14; e++) {
    const m = new THREE.Mesh(emberGeom, markingsMat);
    const ang = (e / 14) * Math.PI * 2;
    const rad = 0.82 + (e % 3) * 0.24;
    m.position.set(Math.cos(ang) * rad, 0.35 + (e % 5) * 0.34, Math.sin(ang) * rad);
    m.userData = { angle: ang, radius: rad, baseY: m.position.y, speed: 0.45 + (e % 4) * 0.18 };
    emberGroup.add(m);
    emberMeshes.push(m);
  }

  // =========================================================================
  // 9. ALL 13 OPTIONAL PLAYER-EQUIPPED COSMETIC GROUPS (ACCURATELY FITTED)
  // =========================================================================
  const equipPrimary: Record<string, THREE.MeshStandardMaterial> = {};
  const equipSecondary: Record<string, THREE.MeshStandardMaterial> = {};
  const makeEquipMats = (slot: string) => {
    const p = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#334155'),
        roughness: 0.32,
        metalness: 0.65,
      }),
    );
    const s = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f59e0b'),
        emissive: new THREE.Color('#f59e0b'),
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.5,
      }),
    );
    equipPrimary[slot] = p;
    equipSecondary[slot] = s;
    return { p, s };
  };

  const armorM = makeEquipMats('armor');
  const headM = makeEquipMats('headgear');
  const neckM = makeEquipMats('neck');
  const backM = makeEquipMats('back');
  const clawsTailM = makeEquipMats('claws_tail');
  const auraM = makeEquipMats('aura_effect');

  // Armor Harness
  const armor_harness = new THREE.Group();
  const harnessRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.36, 0.028, 8, 24)), armorM.p);
  harnessRing.position.set(0, 0.14, 0.24);
  harnessRing.rotation.x = Math.PI * 0.34;
  armor_harness.add(harnessRing);
  const harnessClasp = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.06, 0)), armorM.s);
  harnessClasp.position.set(0, 0.24, 0.58);
  armor_harness.add(harnessClasp);
  upperBodyGroup.add(armor_harness);

  // Armor Plate
  const armor_plate = new THREE.Group();
  const breastplate = new THREE.Mesh(track(new THREE.SphereGeometry(0.36, 16, 12)), armorM.p);
  breastplate.position.set(0, 0.12, 0.28);
  breastplate.scale.set(1.06, 0.85, 0.92);
  armor_plate.add(breastplate);
  const plateCrest = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.14, 0.05)), armorM.s);
  plateCrest.position.set(0, 0.16, 0.61);
  plateCrest.rotation.z = Math.PI / 4;
  armor_plate.add(plateCrest);
  upperBodyGroup.add(armor_plate);

  // Head Visor
  const head_visor = new THREE.Group();
  const visorArc = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.175, 0.022, 8, 22, Math.PI * 0.85)),
    headM.s,
  );
  visorArc.position.set(0, 0.065, 0.11);
  visorArc.rotation.x = Math.PI / 2;
  visorArc.rotation.z = -Math.PI * 0.425;
  head_visor.add(visorArc);
  headGroup.add(head_visor);

  // Head Horn Rings
  const head_horn_rings = new THREE.Group();
  for (const side of [-1, 1]) {
    const ring1 = new THREE.Mesh(track(new THREE.TorusGeometry(0.048, 0.011, 8, 16)), headM.s);
    ring1.position.set(side * 0.19, 0.23, -0.22);
    ring1.rotation.y = side * 0.5;
    head_horn_rings.add(ring1);
  }
  headGroup.add(head_horn_rings);

  // Head Crown
  const head_crown = new THREE.Group();
  const crownBand = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.018, 8, 20)), headM.p);
  crownBand.position.set(0, 0.185, 0.03);
  crownBand.rotation.x = Math.PI / 2 - 0.12;
  head_crown.add(crownBand);
  for (let i = -1; i <= 1; i++) {
    const spike = new THREE.Mesh(track(new THREE.ConeGeometry(0.024, 0.11, 6)), headM.s);
    spike.position.set(i * 0.08, 0.25, 0.14 - Math.abs(i) * 0.05);
    head_crown.add(spike);
  }
  headGroup.add(head_crown);

  // Neck Medallion
  const neck_medallion = new THREE.Group();
  const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.19, 0.02, 8, 20)), neckM.p);
  collar.position.set(0, 0.14, 0.04);
  collar.rotation.x = Math.PI / 2 + 0.15;
  neck_medallion.add(collar);
  const gem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.06, 0)), neckM.s);
  gem.position.set(0, 0.08, 0.24);
  neck_medallion.add(gem);
  neckGroup.add(neck_medallion);

  // Neck Gorget
  const neck_gorget = new THREE.Group();
  const gorget = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.25, 0.14, 14)), neckM.p);
  gorget.position.set(0, 0.08, 0.03);
  neck_gorget.add(gorget);
  neckGroup.add(neck_gorget);

  // Back Pack
  const back_pack = new THREE.Group();
  const packBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.22, 0.18)), backM.p);
  packBody.position.set(0, 0.36, -0.02);
  packBody.rotation.x = -0.3;
  back_pack.add(packBody);
  const packCore = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12)), backM.s);
  packCore.position.set(0, 0.44, -0.06);
  back_pack.add(packCore);
  upperBodyGroup.add(back_pack);

  // Back Wing Fins
  const back_wing_fins = new THREE.Group();
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(track(new THREE.ConeGeometry(0.04, 0.28, 6)), backM.s);
    fin.position.set(side * 0.28, 0.44, -0.08);
    fin.rotation.z = side * -0.45;
    fin.rotation.x = -0.4;
    back_wing_fins.add(fin);
  }
  upperBodyGroup.add(back_wing_fins);

  // Tail Charm
  const tail_charm = new THREE.Group();
  const charmRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.065, 0.014, 8, 16)), clawsTailM.p);
  charmRing.position.set(0, 0, -0.14);
  tail_charm.add(charmRing);
  const charmGem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.052, 0)), clawsTailM.s);
  charmGem.position.set(0, -0.08, -0.14);
  tail_charm.add(charmGem);
  tailSegments[tailSegments.length - 2].add(tail_charm);

  // Claw Cuffs
  const claw_cuffs = new THREE.Group();
  for (const side of [-1, 1]) {
    const cuff = new THREE.Mesh(track(new THREE.TorusGeometry(0.086, 0.018, 8, 16)), clawsTailM.s);
    cuff.position.set(side * 0.42, 0.14, 0.48);
    cuff.rotation.x = Math.PI / 2;
    claw_cuffs.add(cuff);
  }
  dragonRoot.add(claw_cuffs);

  // Aura Motes
  const aura_motes = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mote = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.042, 0)), auraM.s);
    mote.position.set(Math.cos(a) * 0.96, 0.82 + (i % 3) * 0.22, Math.sin(a) * 0.96);
    aura_motes.add(mote);
  }
  dragonRoot.add(aura_motes);

  // Aura Halo
  const aura_halo = new THREE.Group();
  const aRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.95, 0.018, 10, 48)), auraM.s);
  aRing.rotation.x = Math.PI / 2;
  aRing.position.set(0, 0.14, 0);
  aura_halo.add(aRing);
  dragonRoot.add(aura_halo);

  const equipGroups = {
    armor_harness,
    armor_plate,
    head_visor,
    head_horn_rings,
    head_crown,
    neck_medallion,
    neck_gorget,
    back_pack,
    back_wing_fins,
    tail_charm,
    claw_cuffs,
    aura_motes,
    aura_halo,
  };
  for (const g of Object.values(equipGroups)) {
    g.visible = false;
  }

  return {
    root,
    islandGroup,
    floatingPebbles,
    dragonRoot,
    upperBodyGroup,
    neckGroup,
    headGroup,
    jawGroup,
    leftPupilGroup: leftEye.pupilGroup,
    rightPupilGroup: rightEye.pupilGroup,
    leftUpperLid: leftEye.upperLid,
    rightUpperLid: rightEye.upperLid,
    leftLowerLid: leftEye.lowerLid,
    rightLowerLid: rightEye.lowerLid,
    leftEyeSocket: leftEye.socket,
    rightEyeSocket: rightEye.socket,
    leftHornGroup,
    rightHornGroup,
    crownHornBranches,
    leftWingGroup: leftWing.wingGroup,
    rightWingGroup: rightWing.wingGroup,
    leftWingTip: leftWing.wingTip,
    rightWingTip: rightWing.wingTip,
    tailSegments,
    dorsalRidgeGroup,
    energyMarkingsGroup,
    emberGroup,
    emberMeshes,
    stageAnatomy,
    equipGroups,
    materials: {
      body: bodyMat,
      face: faceMat,
      integratedHide: integratedHideMat,
      scales: scalesMat,
      wings: wingsMat,
      horns: hornsMat,
      iris: irisMat,
      claws: clawsMat,
      tail: tailMat,
      belly: bellyMat,
      markings: markingsMat,
      islandTop: islandTopMat,
      islandStone: islandStoneMat,
      equipPrimary,
      equipSecondary,
    },
    lookState: {
      yaw: 0,
      pitch: 0,
      bodyYaw: 0,
      bodyPitch: 0,
      eyeX: 0,
      eyeY: 0,
      blinkTimer: 3.1,
      blinkDuration: 0,
    },
    stageMetrics: {
      order: 1,
      bodyScale: 0.84,
      headProportion: 1.04,
      wingSpan: 0.56,
      hornLength: 0.44,
      tailLength: 0.82,
      eyeScale: 1.02,
      emissiveIntensity: 0.28,
    },
    ventralGeoms,
    disposables,
  };
}

// ===========================================================================
// APPLY STAGE EVOLUTION, 9-REGION COLORS, AND OPTIONAL COSMETICS
// ===========================================================================

export function applyDragonAppearance(
  rig: DragonRig,
  appearance: ResolvedOperativeAppearance,
  islandColors?: { top?: string; stone?: string },
): void {
  const { stage, colors, equippedAssets } = appearance;
  const order = Math.max(1, Math.min(5, stage.order));

  // 1. Live 9-Region Material Colors & Restrained Realistic PBR Finish
  rig.materials.body.color.set(colors.body);
  rig.materials.body.metalness = Math.min(0.5, stage.metalness);
  rig.materials.body.roughness = Math.max(0.26, stage.roughness);

  rig.materials.face.color.set(colors.body);
  rig.materials.face.metalness = Math.min(0.52, stage.metalness + 0.02);
  rig.materials.face.roughness = Math.max(0.24, stage.roughness - 0.02);

  rig.materials.integratedHide.metalness = Math.min(0.5, stage.metalness);
  rig.materials.integratedHide.roughness = Math.max(0.26, stage.roughness);

  rig.materials.scales.color.set(colors.scales);
  rig.materials.scales.metalness = Math.min(0.6, stage.metalness + 0.12);
  rig.materials.scales.roughness = Math.max(0.22, stage.roughness - 0.08);

  rig.materials.wings.color.set(colors.wings);
  rig.materials.horns.color.set(colors.horns);
  rig.materials.iris.color.set(colors.eyes);
  rig.materials.iris.emissive.set(colors.eyes);
  rig.materials.iris.emissiveIntensity = 0.34 + order * 0.06;
  rig.materials.claws.color.set(colors.claws);
  rig.materials.tail.color.set(colors.tail);
  rig.materials.belly.color.set(colors.belly);

  // Update seamless integrated ventral skin blend across torso, neck, and jaw
  for (const vg of rig.ventralGeoms) {
    updateVentralVertexColors(vg.geometry, vg.weights, colors.body, colors.belly);
  }

  rig.materials.markings.color.set(colors.markings);
  rig.materials.markings.emissive.set(colors.markings);
  rig.materials.markings.emissiveIntensity = Math.min(0.78, Math.max(0.26, stage.emissiveIntensity * 0.72));

  if (islandColors?.top) rig.materials.islandTop.color.set(islandColors.top);
  if (islandColors?.stone) rig.materials.islandStone.color.set(islandColors.stone);

  // 2. Heroic Anatomical Scaling Across Stages 1..5
  rig.stageMetrics = {
    order,
    bodyScale: stage.bodyScale,
    headProportion: stage.headProportion,
    wingSpan: stage.wingSpan,
    hornLength: stage.hornLength,
    tailLength: stage.tailLength,
    eyeScale: stage.eyeScale,
    emissiveIntensity: stage.emissiveIntensity,
  };

  rig.dragonRoot.scale.setScalar(stage.bodyScale);
  rig.headGroup.scale.setScalar(stage.headProportion);
  rig.leftEyeSocket.scale.setScalar(stage.eyeScale);
  rig.rightEyeSocket.scale.setScalar(stage.eyeScale);

  // Horn growth & majestic curvature
  const hScale = Math.max(0.28, stage.hornLength);
  rig.leftHornGroup.scale.set(0.75 + hScale * 0.28, hScale, hScale);
  rig.rightHornGroup.scale.set(0.75 + hScale * 0.28, hScale, hScale);
  rig.crownHornBranches.visible = order >= 4 || stage.hasCrownedHorns;
  rig.crownHornBranches.scale.setScalar(order >= 5 ? 1.18 : 0.92);

  // Dramatic wing growth from tucked hatchling buds -> sweeping cathedral wings
  const wSpan = Math.max(0.42, stage.wingSpan);
  rig.leftWingGroup.scale.set(wSpan, 0.72 + wSpan * 0.34, 0.78 + wSpan * 0.25);
  rig.rightWingGroup.scale.set(wSpan, 0.72 + wSpan * 0.34, 0.78 + wSpan * 0.25);

  // Dorsal spine stature
  rig.dorsalRidgeGroup.scale.set(1, 0.65 + order * 0.2, 1);

  // 3. Toggle Dedicated 5-Stage Anatomical Groups
  rig.stageAnatomy.baby.visible = order === 1;
  rig.stageAnatomy.awakened.visible = order >= 2;
  rig.stageAnatomy.battle.visible = order >= 3;
  rig.stageAnatomy.ancient.visible = order >= 4;
  rig.stageAnatomy.legendary.visible = order >= 5;
  rig.stageAnatomy.legendaryHalo.visible = order >= 5;

  rig.stageAnatomy.babyTailTip.visible = order === 1;
  rig.stageAnatomy.battleTailSpade.visible = order === 2 || order === 3;
  rig.stageAnatomy.legendaryTailHalberd.visible = order >= 4;

  rig.energyMarkingsGroup.visible = order >= 2 || stage.hasEnergyMarkings;
  rig.emberGroup.visible = order >= 4 || stage.hasFloatingEmbers;

  // 4. Optional Player-Equipped Cosmetics
  for (const g of Object.values(rig.equipGroups)) {
    g.visible = false;
  }
  const applySlotMat = (slot: string, primaryHex?: string, secondaryHex?: string) => {
    if (primaryHex && rig.materials.equipPrimary[slot]) {
      rig.materials.equipPrimary[slot].color.set(primaryHex);
    }
    if (secondaryHex && rig.materials.equipSecondary[slot]) {
      rig.materials.equipSecondary[slot].color.set(secondaryHex);
      rig.materials.equipSecondary[slot].emissive.set(secondaryHex);
    }
  };

  const armorAsset = equippedAssets.armor;
  if (armorAsset) {
    applySlotMat('armor', armorAsset.primaryColor, armorAsset.secondaryColor);
    if (armorAsset.styleVariant === 'plate') rig.equipGroups.armor_plate.visible = true;
    else rig.equipGroups.armor_harness.visible = true;
  }

  const headAsset = equippedAssets.headgear;
  if (headAsset) {
    applySlotMat('headgear', headAsset.primaryColor, headAsset.secondaryColor);
    if (headAsset.styleVariant === 'crown') rig.equipGroups.head_crown.visible = true;
    else if (headAsset.styleVariant === 'horn_rings') rig.equipGroups.head_horn_rings.visible = true;
    else rig.equipGroups.head_visor.visible = true;
  }

  const neckAsset = equippedAssets.neck;
  if (neckAsset) {
    applySlotMat('neck', neckAsset.primaryColor, neckAsset.secondaryColor);
    if (neckAsset.styleVariant === 'gorget') rig.equipGroups.neck_gorget.visible = true;
    else rig.equipGroups.neck_medallion.visible = true;
  }

  const backAsset = equippedAssets.back;
  if (backAsset) {
    applySlotMat('back', backAsset.primaryColor, backAsset.secondaryColor);
    if (backAsset.styleVariant === 'wing_fins') rig.equipGroups.back_wing_fins.visible = true;
    else rig.equipGroups.back_pack.visible = true;
  }

  const clawTailAsset = equippedAssets.claws_tail;
  if (clawTailAsset) {
    applySlotMat('claws_tail', clawTailAsset.primaryColor, clawTailAsset.secondaryColor);
    if (clawTailAsset.styleVariant === 'claw_cuffs') rig.equipGroups.claw_cuffs.visible = true;
    else rig.equipGroups.tail_charm.visible = true;
  }

  const auraAsset = equippedAssets.aura_effect;
  if (auraAsset) {
    applySlotMat('aura_effect', auraAsset.primaryColor, auraAsset.secondaryColor);
    if (auraAsset.styleVariant === 'halo') rig.equipGroups.aura_halo.visible = true;
    else rig.equipGroups.aura_motes.visible = true;
  }
}

// ===========================================================================
// ALIVE IDLE, CURSOR-TRACKING & CONTEXTUAL ANIMATIONS (NO CONTINUOUS AUTO-SPIN)
// ===========================================================================

export function updateDragonAnimation(
  rig: DragonRig,
  elapsedSec: number,
  deltaSec: number,
  animation: OperativeAnimationKey,
  speedMultiplier: number,
  lookTarget: DragonLookTarget,
  contextualPulse: OperativeContextualPulse | null,
  prefersReducedMotion = false,
): void {
  const dt = Math.min(0.08, Math.max(0.001, deltaSec));
  const motionScale = prefersReducedMotion ? 0.28 : 1.0;
  const t = elapsedSec * Math.max(0.35, Math.min(2.2, speedMultiplier)) * (prefersReducedMotion ? 0.65 : 1.0);

  // 1. Subtle Floating Crag Sanctuary Levitation (zero spin!)
  rig.islandGroup.position.y = Math.sin(t * 1.15) * 0.022 * motionScale;
  for (const shard of rig.floatingPebbles) {
    const { baseY, phase } = shard.userData as { baseY: number; phase: number };
    shard.position.y = baseY + Math.sin(t * 1.45 + phase) * 0.045 * motionScale;
    shard.rotation.y += dt * 0.28 * motionScale;
  }

  // 2. Smooth Damped Cursor Tracking (eyes + head + upper neck/chest, NEVER spinning body!)
  const clampedX = Math.max(-1, Math.min(1, lookTarget.x));
  const clampedY = Math.max(-1, Math.min(1, lookTarget.y));
  const smooth = 1 - Math.exp(-dt * 6.5);
  rig.lookState.yaw += (clampedX * 0.36 - rig.lookState.yaw) * smooth;
  rig.lookState.pitch += (-clampedY * 0.22 - rig.lookState.pitch) * smooth;
  rig.lookState.bodyYaw += (clampedX * 0.1 - rig.lookState.bodyYaw) * smooth;
  rig.lookState.bodyPitch += (-clampedY * 0.05 - rig.lookState.bodyPitch) * smooth;
  rig.lookState.eyeX += (clampedX * 0.2 - rig.lookState.eyeX) * smooth;
  rig.lookState.eyeY += (-clampedY * 0.14 - rig.lookState.eyeY) * smooth;

  // 3. Natural Reptilian Eyelid Blinking
  rig.lookState.blinkTimer -= dt;
  if (rig.lookState.blinkTimer <= 0) {
    rig.lookState.blinkDuration = 0.18;
    rig.lookState.blinkTimer = 3.2 + (Math.sin(t * 1.7) * 0.5 + 0.5) * 2.8;
  }
  let blinkClose = 0;
  if (rig.lookState.blinkDuration > 0) {
    rig.lookState.blinkDuration = Math.max(0, rig.lookState.blinkDuration - dt);
    blinkClose = Math.sin((1 - rig.lookState.blinkDuration / 0.18) * Math.PI);
  }
  rig.leftUpperLid.rotation.x = -0.48 + blinkClose * 0.46;
  rig.rightUpperLid.rotation.x = -0.48 + blinkClose * 0.46;
  rig.leftLowerLid.rotation.x = 0.46 - blinkClose * 0.38;
  rig.rightLowerLid.rotation.x = 0.46 - blinkClose * 0.38;

  // Eye socket gaze follow
  rig.leftPupilGroup.rotation.y = rig.lookState.eyeX;
  rig.leftPupilGroup.rotation.x = rig.lookState.eyeY;
  rig.rightPupilGroup.rotation.y = rig.lookState.eyeX;
  rig.rightPupilGroup.rotation.x = rig.lookState.eyeY;

  // 4. Contextual Reaction Pulse (XP gain, Achievement, Level Up, Playful Tap)
  let pulseHop = 0;
  let pulseWingSpread = 0;
  let pulseJaw = 0;
  let pulseHeadPitch = 0;
  if (contextualPulse && contextualPulse.progress >= 0 && contextualPulse.progress <= 1) {
    const p = contextualPulse.progress;
    const bell = Math.sin(p * Math.PI);
    if (contextualPulse.type === 'xp_gain') {
      pulseWingSpread = bell * 0.24;
      pulseHeadPitch = -bell * 0.16;
      pulseJaw = bell * 0.14;
    } else if (contextualPulse.type === 'achievement') {
      pulseHop = Math.sin(p * Math.PI * 2) * (1 - p) * 0.08;
      pulseWingSpread = bell * 0.36;
      pulseJaw = bell * 0.26;
      pulseHeadPitch = -bell * 0.22;
    } else if (contextualPulse.type === 'level_up') {
      pulseHop = bell * 0.12;
      pulseWingSpread = bell * 0.46;
      pulseJaw = bell * 0.34;
      pulseHeadPitch = -bell * 0.3;
    } else if (contextualPulse.type === 'playful_tap') {
      pulseHop = Math.abs(Math.sin(p * Math.PI * 2)) * 0.06;
      pulseWingSpread = bell * 0.2;
      pulseJaw = bell * 0.12;
    }
  }

  // 5. Breathing, Sinuous Neck & Heroic Posture (grounded on cliff — NO spin)
  const breath = Math.sin(t * 2.05);
  rig.dragonRoot.position.y = 0.06 + Math.sin(t * 1.15) * 0.022 + Math.max(0, pulseHop);
  rig.dragonRoot.rotation.y = 0.24 + rig.lookState.bodyYaw;

  rig.upperBodyGroup.position.y = 0.56 + breath * 0.016;
  rig.upperBodyGroup.scale.set(1 + breath * 0.014, 1 + breath * 0.016, 1 + breath * 0.012);
  rig.upperBodyGroup.rotation.x = rig.lookState.bodyPitch + breath * 0.018;

  const animRoar = animation === 'roar' ? 0.5 + 0.5 * Math.sin(t * 3.0) : 0;
  const animHappy = animation === 'happy' || animation === 'victory' ? Math.sin(t * 4.2) : 0;
  const animScan = animation === 'cyber_scan' || animation === 'inspect' ? Math.sin(t * 1.6) * 0.28 : 0;

  rig.neckGroup.rotation.y = rig.lookState.yaw * 0.48 + animScan * 0.45;
  rig.neckGroup.rotation.x =
    rig.lookState.pitch * 0.45 + breath * 0.03 + pulseHeadPitch * 0.55 - animRoar * 0.18;

  rig.headGroup.rotation.y = rig.lookState.yaw * 0.58 + animScan * 0.55;
  rig.headGroup.rotation.x =
    0.04 + rig.lookState.pitch * 0.55 - breath * 0.02 + pulseHeadPitch * 0.45 - animRoar * 0.14;
  rig.headGroup.rotation.z = animHappy * 0.05;

  // Articulated Jaw Opening
  rig.jawGroup.rotation.x = 0.04 + Math.max(0, breath * 0.035) + pulseJaw + animRoar * 0.34;

  // 6. Majestic Wing Breathing & Subtle Settle
  const stageSpreadBase = 0.14 + rig.stageMetrics.order * 0.04;
  const wingFlap = Math.sin(t * 1.85) * 0.055 + pulseWingSpread + animRoar * 0.22;
  rig.leftWingGroup.rotation.y = 0.38 - stageSpreadBase - wingFlap * 0.65;
  rig.rightWingGroup.rotation.y = -0.38 + stageSpreadBase + wingFlap * 0.65;
  rig.leftWingGroup.rotation.z = -0.06 + wingFlap * 0.42;
  rig.rightWingGroup.rotation.z = 0.06 - wingFlap * 0.42;
  rig.leftWingTip.rotation.y = -0.18 - wingFlap * 0.32;
  rig.rightWingTip.rotation.y = 0.18 + wingFlap * 0.32;

  // 7. Sinuous Coiling Tail Sway around cliff back-right
  for (let i = 0; i < rig.tailSegments.length; i++) {
    const seg = rig.tailSegments[i];
    // Natural base heroic curl around the right cliff edge + living wave
    const curlBase = i === 0 ? 0.36 : 0.22;
    const wave = Math.sin(t * 1.9 - i * 0.55) * (0.04 + i * 0.014);
    seg.rotation.y = curlBase + wave;
    seg.rotation.x = (i < 2 ? -0.1 : 0.06) + Math.cos(t * 1.4 - i * 0.45) * 0.024;
  }

  // 8. Legendary Sovereign Halo & Floating Embers
  if (rig.stageAnatomy.legendaryHalo.visible) {
    rig.stageAnatomy.legendaryHalo.rotation.z = Math.sin(t * 0.55) * 0.14;
  }
  if (rig.emberGroup.visible) {
    for (const ember of rig.emberMeshes) {
      const { angle, radius, baseY, speed } = ember.userData as {
        angle: number;
        radius: number;
        baseY: number;
        speed: number;
      };
      const a = angle + t * speed * 0.35;
      ember.position.x = Math.cos(a) * radius;
      ember.position.z = Math.sin(a) * radius;
      ember.position.y = baseY + ((t * speed * 0.38) % 0.72) - 0.25;
      ember.rotation.y += dt * 1.4;
    }
  }
  if (rig.equipGroups.aura_motes.visible) {
    rig.equipGroups.aura_motes.rotation.y = t * 0.45;
  }
  if (rig.equipGroups.aura_halo.visible) {
    rig.equipGroups.aura_halo.rotation.z = Math.sin(t * 1.2) * 0.08;
  }
}

export function disposeDragonRig(rig: DragonRig): void {
  for (const item of rig.disposables) {
    try {
      item.dispose();
    } catch {
      // Ignore double-dispose
    }
  }
}
