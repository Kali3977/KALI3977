/**
 * Pure mathematical anatomical human brain surface & cortical fold evaluator.
 * Shared across hemisphere mesh sculpting, 3D surface-hugging metallic circuit traces,
 * instanced SMD microchips, illuminated neural nodes, and flush micro-installation anchors.
 */

export interface BrainSurfaceSample {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  sulcusDepth: number;
  majorSulcus: number;
  isMedial: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic smooth 3D trigonometric warp field (zero external noise dependencies).
 */
export function smoothField3D(x: number, y: number, z: number): number {
  const a = Math.sin(x * 2.41 + Math.cos(y * 2.13 - z * 1.97));
  const b = Math.cos(y * 2.71 + Math.sin(z * 2.33 + x * 1.83));
  const c = Math.sin(z * 2.53 - Math.cos(x * 2.09 + y * 2.27));
  return (a + b + c) / 3;
}

/**
 * Evaluates densely packed, deeply carved serpentine cerebral gyri (rounded meandering ribbons)
 * separated by sharp dark sulcal crevices.
 */
export function evaluateGyriSulci(
  x: number,
  y: number,
  z: number,
  sideSign: -1 | 1,
): { height: number; sulcusDepth: number } {
  const asym = sideSign > 0 ? 0.59 : -0.67;

  const w1x = smoothField3D(x * 2.5 + asym, y * 2.5, z * 2.5);
  const w1y = smoothField3D(y * 2.6, z * 2.4 + asym, x * 2.5);
  const w1z = smoothField3D(z * 2.55, x * 2.45, y * 2.6 - asym);

  // Higher-frequency serpentine folds for intricate realistic anatomical texture
  const wx = x * 5.2 + asym + 0.72 * w1x;
  const wy = y * 5.2 + 0.72 * w1y;
  const wz = z * 4.9 + 0.72 * w1z;

  const wave1 = Math.sin(wx * 2.45 + Math.cos(wy * 2.35 + wz * 2.05) * 1.72);
  const wave2 = Math.sin(wz * 2.4 - Math.sin(wx * 2.15 - wy * 2.4) * 1.62);
  const primaryAbs = Math.abs(wave1 * 0.56 + wave2 * 0.44);

  const wave3 = Math.sin(wy * 5.1 + Math.cos(wz * 4.7 + wx * 4.3) * 1.35);
  const secondaryAbs = Math.abs(wave3);

  // Plump rounded gyral plateaus + deep, narrow V-creased sulcal trenches
  const primaryRidge = 1.0 - Math.pow(1.0 - Math.min(1, primaryAbs * 1.32), 3.1);
  const secondaryRidge = 1.0 - Math.pow(1.0 - Math.min(1, secondaryAbs * 1.24), 2.4);
  const combined = primaryRidge * 0.76 + secondaryRidge * 0.24;

  const crown = Math.pow(Math.max(0, combined), 0.42);
  const sulcusDepth = Math.pow(Math.max(0, 1.0 - combined), 1.55);

  return {
    height: crown * 2.0 - 1.0,
    sulcusDepth: Math.min(1, sulcusDepth),
  };
}

/**
 * Evaluates a point on the left (-1) or right (+1) cerebral hemisphere given a unit-sphere
 * direction (ux, uy, uz). Set includeFolds=false to get the clean macro anatomical envelope
 * (ideal for smoothly curving 3D PCB circuit highways hovering cleanly across cortical crowns).
 */
export function sampleHemisphereSurface(
  ux: number,
  uy: number,
  uz: number,
  sideSign: -1 | 1,
  includeFolds = true,
  radialOffset = 0,
): BrainSurfaceSample {
  const uLen = Math.hypot(ux, uy, uz) || 1;
  const dx = ux / uLen;
  const dy = uy / uLen;
  const dz = uz / uLen;

  const signedX = dx * sideSign;
  const isMedial = signedX < 0;

  let x: number;
  if (!isMedial) {
    // Tight longitudinal fissure (~0.07 gap) with full rounded lateral hemisphere convexity
    x = sideSign * (0.07 + Math.pow(signedX, 0.86) * 0.86);
  } else {
    const medialT = 1 + signedX;
    x = sideSign * (0.032 + medialT * 0.038);
  }

  let y = dy * 0.78;
  let z = dz * 1.20;

  // Frontal pole (+Z): tapered gently anteriorly with sculpted orbital floor
  const frontalFactor = clamp((dz - 0.14) / 0.86, 0, 1);
  if (!isMedial) {
    x *= 1.0 - frontalFactor * 0.16;
  }
  y -= frontalFactor * frontalFactor * 0.08;

  if (dy < -0.14 && dz > 0.05) {
    const orb = clamp((-dy - 0.14) / 0.86, 0, 1) * clamp((dz - 0.05) / 0.95, 0, 1);
    y += orb * 0.19;
  }

  // Parietal crown fullness (superior mid-posterior)
  const parietalFactor =
    Math.exp(-Math.pow((dz + 0.18) / 0.54, 2)) * clamp((dy + 0.1) / 1.1, 0, 1);
  if (!isMedial) {
    x += sideSign * parietalFactor * 0.11;
  }
  y += parietalFactor * 0.095;

  // Temporal lobe lateral-inferior bulge
  const lateralWeight = isMedial ? 0 : clamp((signedX - 0.14) / 0.86, 0, 1);
  const temporalZ = Math.exp(-Math.pow((dz - 0.05) / 0.45, 2));
  const temporalY = Math.exp(-Math.pow((dy + 0.35) / 0.32, 2));
  const temporalBulge = lateralWeight * temporalZ * temporalY;
  x += sideSign * temporalBulge * 0.165;
  y -= temporalBulge * 0.175;
  z += temporalBulge * 0.09;

  // Occipital pole (-Z) and tentorial concavity above cerebellum
  const occipitalFactor = clamp((-dz - 0.24) / 0.76, 0, 1);
  if (!isMedial) {
    x *= 1.0 - occipitalFactor * 0.19;
  }
  if (dy < -0.05 && dz < -0.12) {
    const tentorial = clamp((-dy - 0.05) / 0.78, 0, 1) * clamp((-dz - 0.12) / 0.78, 0, 1);
    y += tentorial * 0.34;
  }

  // Major anatomical fissures (Sylvian + Central Sulcus)
  let majorSulcus = 0;
  if (!isMedial) {
    const sylvianLineY = -0.14 + (0.28 - dz) * 0.30;
    const distSylvian = Math.abs(dy - sylvianLineY);
    const sylvianMask = smoothstep(-0.42, -0.04, dz) * (1 - smoothstep(0.36, 0.64, dz));
    const sylvianGroove = Math.exp(-Math.pow(distSylvian / 0.07, 2)) * sylvianMask * lateralWeight;
    majorSulcus = Math.max(majorSulcus, sylvianGroove);

    const centralLineZ = 0.06 - (dy - 0.36) * 0.44;
    const distCentral = Math.abs(dz - centralLineZ);
    const centralMask = smoothstep(0.06, 0.44, dy);
    const centralGroove = Math.exp(-Math.pow(distCentral / 0.054, 2)) * centralMask * 0.82;
    majorSulcus = Math.max(majorSulcus, centralGroove);
  }

  // Approximate outward normal relative to hemisphere core center
  const coreX = sideSign * 0.44;
  const cx = x - coreX;
  const cy = y;
  const cz = z;
  const cLen = Math.hypot(cx, cy, cz) || 1;
  const nx = isMedial ? -sideSign : cx / cLen;
  const ny = isMedial ? 0 : cy / cLen;
  const nz = isMedial ? 0 : cz / cLen;

  let sulcusDepth = 0;
  if (includeFolds) {
    const fold = evaluateGyriSulci(x, y, z, sideSign);
    sulcusDepth = fold.sulcusDepth;
    const foldAmp = isMedial ? 0.022 : 0.082;
    const totalDisp = fold.height * foldAmp - majorSulcus * 0.09 + radialOffset;
    if (!isMedial) {
      x += (cx / cLen) * totalDisp;
    }
    y += (cy / cLen) * totalDisp;
    z += (cz / cLen) * totalDisp;
  } else if (radialOffset !== 0) {
    if (!isMedial) {
      x += (cx / cLen) * radialOffset;
    }
    y += (cy / cLen) * radialOffset;
    z += (cz / cLen) * radialOffset;
  }

  y += 0.16;

  return {
    x,
    y,
    z,
    nx,
    ny,
    nz,
    sulcusDepth,
    majorSulcus,
    isMedial,
  };
}
