import * as THREE from 'three';
import type { MascotPose } from './mascotState';

export interface MascotCharacterRig {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  updatePose: (pose: MascotPose) => void;
  dispose: () => void;
}

/**
 * Builds a tapered smooth hair lock mesh along a Catmull-Rom curve so natural
 * cartoon hair strands taper gracefully at the root and tip.
 */
function createTaperedHairStrand(
  points: THREE.Vector3[],
  baseRadius: number,
  tipRadius: number,
  material: THREE.Material,
  tubularSegments = 16,
  radialSegments = 8,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    // Swell slightly in the middle, taper nicely toward the tip
    const profile =
      t < 0.25
        ? baseRadius * (0.72 + 0.28 * (t / 0.25))
        : baseRadius * (1 - ((t - 0.25) / 0.75) * (1 - tipRadius / baseRadius));

    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(profile).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the original Kali3977 cute 3D cartoon hacker mascot seated in a studio chair.
 * Proportions: charming slightly oversized stylized head, large expressive glossy eyes,
 * natural layered dark hair, cozy dark charcoal hoodie, hands poised over keyboard.
 */
export function buildCuteHackerMascot(assets: {
  hoodieMap: THREE.Texture;
  hoodieBumpMap: THREE.Texture;
  eyeMap: THREE.Texture;
}): MascotCharacterRig {
  const root = new THREE.Group();
  root.name = 'kali3977-cute-hacker-mascot';

  const disposables: Array<{ dispose: () => void }> = [];
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  // --- Premium Stylized Character Materials ---
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeeb996,
      roughness: 0.62,
      metalness: 0.0,
      sheen: 0.24,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xffdcc7),
    }),
  );

  const cheekBlushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe27d7a,
      roughness: 0.78,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  );

  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x261d1f,
      roughness: 0.58,
      metalness: 0.04,
      sheen: 0.38,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0x5e4d52),
    }),
  );

  const hoodieMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x242e36,
      map: assets.hoodieMap,
      bumpMap: assets.hoodieBumpMap,
      bumpScale: 0.011,
      roughness: 0.88,
      metalness: 0.02,
      sheen: 0.34,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0x4f6372),
    }),
  );

  const hoodieTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b232a,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  const sageAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5cb88a,
      emissive: 0x1e4d37,
      emissiveIntensity: 0.35,
      roughness: 0.42,
      metalness: 0.15,
    }),
  );

  const drawstringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0dce3,
      roughness: 0.75,
      metalness: 0.05,
    }),
  );

  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa8b4,
      roughness: 0.32,
      metalness: 0.78,
    }),
  );

  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a2028,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  const shoeUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x20272f,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );

  const shoeSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeef3f6,
      roughness: 0.55,
      metalness: 0.02,
    }),
  );

  const eyeIrisMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: assets.eyeMap,
      roughness: 0.1,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  );

  const scleraMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfbfaf8,
      roughness: 0.15,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );

  const lashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1416,
      roughness: 0.5,
    }),
  );

  const smileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x944842,
      roughness: 0.52,
    }),
  );

  const chairDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181f24,
      roughness: 0.72,
      metalness: 0.1,
    }),
  );

  const chairFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b343c,
      roughness: 0.38,
      metalness: 0.65,
    }),
  );

  // ============================================================================
  // A. ERGONOMIC STUDIO CHAIR (grounded cleanly at y = 0)
  // ============================================================================
  const chairGroup = new THREE.Group();
  chairGroup.name = 'studio-chair';
  root.add(chairGroup);

  const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 0.06, 16)), chairFrameMat);
  hub.position.set(0, 0.09, -0.02);
  chairGroup.add(hub);

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.3;
    const legArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.032, 0.32)), chairFrameMat);
    legArm.position.set(Math.sin(angle) * 0.16, 0.08, -0.02 + Math.cos(angle) * 0.16);
    legArm.rotation.y = angle;
    chairGroup.add(legArm);

    const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.036, 12)), chairDarkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(angle) * 0.3, 0.033, -0.02 + Math.cos(angle) * 0.3);
    chairGroup.add(wheel);
  }

  const piston = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.042, 0.35, 16)), chairFrameMat);
  piston.position.set(0, 0.27, -0.02);
  chairGroup.add(piston);

  const seatGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.095, 0.52, 4, 2, 4));
  const seat = new THREE.Mesh(seatGeo, chairDarkMat);
  seat.position.set(0, 0.47, 0.02);
  seat.castShadow = true;
  seat.receiveShadow = true;
  chairGroup.add(seat);

  for (const side of [-1, 1]) {
    const bolster = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.042, 0.38, 6, 10)),
      chairDarkMat,
    );
    bolster.rotation.x = Math.PI / 2;
    bolster.position.set(side * 0.26, 0.5, 0.02);
    chairGroup.add(bolster);
  }

  const backSupport = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.42, 0.045)), chairFrameMat);
  backSupport.position.set(0, 0.66, -0.25);
  backSupport.rotation.x = -0.14;
  chairGroup.add(backSupport);

  const backrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.72, 0.09)), chairDarkMat);
  backrest.position.set(0, 0.94, -0.27);
  backrest.rotation.x = -0.1;
  backrest.castShadow = true;
  chairGroup.add(backrest);

  const backAccent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.022, 0.096)), sageAccentMat);
  backAccent.position.set(0, 1.24, -0.3);
  backAccent.rotation.x = -0.1;
  chairGroup.add(backAccent);

  // ============================================================================
  // B. SEATED LOWER BODY & CHUNKY STYLIZED SNEAKERS
  // ============================================================================
  const lowerBody = new THREE.Group();
  root.add(lowerBody);

  const pelvis = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 24, 18)), pantsMat);
  pelvis.scale.set(1.08, 0.72, 0.95);
  pelvis.position.set(0, 0.56, 0.0);
  lowerBody.add(pelvis);

  for (const side of [-1, 1]) {
    const legGroup = new THREE.Group();
    lowerBody.add(legGroup);

    const thigh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.092, 0.24, 8, 14)), pantsMat);
    thigh.rotation.x = Math.PI / 2 + 0.08;
    thigh.rotation.z = -side * 0.1;
    thigh.position.set(side * 0.135, 0.555, 0.17);
    thigh.castShadow = true;
    legGroup.add(thigh);

    const shin = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.074, 0.26, 8, 14)), pantsMat);
    shin.position.set(side * 0.16, 0.34, 0.32);
    shin.rotation.x = 0.08;
    shin.castShadow = true;
    legGroup.add(shin);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(side * 0.165, 0.11, 0.35);
    shoeGroup.rotation.y = side * 0.14;
    legGroup.add(shoeGroup);

    const sole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.135, 0.042, 0.245)), shoeSoleMat);
    sole.position.set(0, -0.055, 0.02);
    shoeGroup.add(sole);

    const upper = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.064, 0.11, 8, 14)), shoeUpperMat);
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(1.04, 1.0, 0.88);
    upper.position.set(0, -0.005, 0.02);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const toeCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.062, 16, 12)), shoeSoleMat);
    toeCap.scale.set(1.02, 0.72, 0.86);
    toeCap.position.set(0, -0.015, 0.1);
    shoeGroup.add(toeCap);

    const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.138, 0.022, 0.05)), sageAccentMat);
    stripe.position.set(0, -0.012, -0.05);
    shoeGroup.add(stripe);
  }

  // ============================================================================
  // C. TORSO & COZY DARK HOODIE (with folds, kangaroo pocket, drawstrings, hood)
  // ============================================================================
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.6, 0.0);
  root.add(torsoPivot);

  const torsoProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.22, 0.02),
    new THREE.Vector2(0.248, 0.08),
    new THREE.Vector2(0.24, 0.22),
    new THREE.Vector2(0.234, 0.36),
    new THREE.Vector2(0.218, 0.48),
    new THREE.Vector2(0.13, 0.54),
    new THREE.Vector2(0.01, 0.55),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 32));
  torsoGeo.scale(1.08, 1.0, 0.84);
  torsoGeo.computeVertexNormals();
  const torsoMesh = new THREE.Mesh(torsoGeo, hoodieMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoPivot.add(torsoMesh);

  // Subtle fabric fold seams across hoodie chest & sides
  const seamCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.48, 0.06),
    new THREE.Vector3(-0.15, 0.32, 0.15),
    new THREE.Vector3(-0.14, 0.14, 0.17),
  ]);
  const seamCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.18, 0.48, 0.06),
    new THREE.Vector3(0.15, 0.32, 0.15),
    new THREE.Vector3(0.14, 0.14, 0.17),
  ]);
  torsoPivot.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(seamCurveL, 12, 0.009, 6, false)), hoodieTrimMat));
  torsoPivot.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(seamCurveR, 12, 0.009, 6, false)), hoodieTrimMat));

  const waistBand = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.215, 0.028, 12, 28)),
    hoodieTrimMat,
  );
  waistBand.rotation.x = Math.PI / 2;
  waistBand.scale.set(1.08, 0.84, 1.0);
  waistBand.position.set(0, 0.035, 0);
  torsoPivot.add(waistBand);

  const pocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.13, 0.045)), hoodieTrimMat);
  pocket.position.set(0, 0.15, 0.185);
  pocket.rotation.x = 0.06;
  torsoPivot.add(pocket);

  const emblem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.028, 0)), sageAccentMat);
  emblem.scale.set(1, 1, 0.32);
  emblem.position.set(0.098, 0.39, 0.196);
  torsoPivot.add(emblem);

  // Cozy draped hood collar & sculpted back hood behind neck/shoulders
  const hoodCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.16, 0.058, 16, 32)),
    hoodieMat,
  );
  hoodCollar.rotation.x = Math.PI / 2 + 0.24;
  hoodCollar.position.set(0, 0.54, -0.015);
  hoodCollar.castShadow = true;
  torsoPivot.add(hoodCollar);

  const backHood = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.23, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    hoodieMat,
  );
  backHood.scale.set(1.12, 0.86, 0.92);
  backHood.rotation.x = -0.95;
  backHood.position.set(0, 0.53, -0.15);
  backHood.castShadow = true;
  torsoPivot.add(backHood);

  for (const side of [-1, 1]) {
    const stringCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.042, 0.51, 0.148),
      new THREE.Vector3(side * 0.052, 0.42, 0.208),
      new THREE.Vector3(side * 0.046, 0.32, 0.21),
    ]);
    const stringMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(stringCurve, 12, 0.0085, 8, false)),
      drawstringMat,
    );
    torsoPivot.add(stringMesh);

    const aglet = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0095, 0.0095, 0.026, 8)), metalMat);
    aglet.position.set(side * 0.046, 0.305, 0.21);
    torsoPivot.add(aglet);
  }

  // Over-ear Studio Headphones resting comfortably around the mascot's neck
  const neckPhones = new THREE.Group();
  neckPhones.position.set(0, 0.535, 0.032);
  torsoPivot.add(neckPhones);

  const phoneBand = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.168, 0.018, 12, 24, Math.PI * 1.15)),
    chairDarkMat,
  );
  phoneBand.rotation.x = Math.PI / 2 + 0.18;
  phoneBand.rotation.z = Math.PI * 0.92;
  neckPhones.add(phoneBand);

  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.046, 20)), chairDarkMat);
    cup.rotation.z = side * 0.35;
    cup.rotation.x = 0.25;
    cup.position.set(side * 0.168, -0.02, 0.128);
    cup.castShadow = true;
    neckPhones.add(cup);

    const cupRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.052, 0.007, 10, 20)),
      sageAccentMat,
    );
    cupRing.rotation.y = Math.PI / 2;
    cupRing.rotation.x = side * 0.35;
    cupRing.position.set(side * 0.185, -0.026, 0.135);
    neckPhones.add(cupRing);
  }

  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.085, 0.14, 18)), skinMat);
  neck.position.set(0, 0.59, 0.01);
  torsoPivot.add(neck);

  // ============================================================================
  // D. ARTICULATED ARMS, HOODIE SLEEVES & HANDS CLEARLY RESTING ON KEYBOARD
  // ============================================================================
  const buildArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.245, 0.45, 0.01);
    torsoPivot.add(shoulderPivot);

    const shoulderCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.088, 16, 14)), hoodieMat);
    shoulderPivot.add(shoulderCap);

    const upperSleeve = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.076, 0.2, 8, 16)),
      hoodieMat,
    );
    upperSleeve.position.set(side * 0.032, -0.11, 0.085);
    upperSleeve.rotation.x = -0.62;
    upperSleeve.rotation.z = side * 0.16;
    upperSleeve.castShadow = true;
    shoulderPivot.add(upperSleeve);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(side * 0.052, -0.2, 0.185);
    shoulderPivot.add(forearmPivot);

    const forearmSleeve = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.062, 0.17, 8, 16)),
      hoodieMat,
    );
    forearmSleeve.rotation.x = Math.PI / 2 - 0.1;
    forearmSleeve.rotation.z = -side * 0.32;
    forearmSleeve.position.set(-side * 0.045, -0.008, 0.115);
    forearmSleeve.castShadow = true;
    forearmPivot.add(forearmSleeve);

    const cuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.05, 0.042, 16)), hoodieTrimMat);
    cuff.rotation.x = Math.PI / 2 - 0.1;
    cuff.rotation.z = -side * 0.32;
    cuff.position.set(-side * 0.088, -0.015, 0.215);
    forearmPivot.add(cuff);

    // Cute Stylized Warm Hand clearly visible poised over the mechanical keys
    const handGroup = new THREE.Group();
    handGroup.position.set(-side * 0.118, -0.008, 0.292);
    forearmPivot.add(handGroup);

    const palm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 16, 12)), skinMat);
    palm.scale.set(1.08, 0.66, 1.16);
    palm.castShadow = true;
    handGroup.add(palm);

    const fingerMeshes: THREE.Mesh[] = [];
    for (let f = 0; f < 4; f++) {
      const fx = (f - 1.5) * 0.023;
      const finger = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.012, 0.036, 6, 8)), skinMat);
      finger.position.set(fx, -0.01, 0.056);
      finger.rotation.x = Math.PI / 2 + 0.36;
      handGroup.add(finger);
      fingerMeshes.push(finger);
    }

    const thumb = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.013, 0.03, 6, 8)), skinMat);
    thumb.position.set(-side * 0.046, -0.006, 0.022);
    thumb.rotation.x = Math.PI / 2 + 0.2;
    thumb.rotation.z = side * 0.45;
    handGroup.add(thumb);

    return { shoulderPivot, forearmPivot, handGroup, fingerMeshes };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ============================================================================
  // E. EXPRESSIVE CUTE CARTOON HEAD, SPARKLING EYES, EYEBROWS & NATURAL HAIR
  // ============================================================================
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.65, 0.015);
  torsoPivot.add(headPivot);

  const headGeo = trackGeo(new THREE.SphereGeometry(0.325, 48, 36));
  const hPos = headGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);

    x *= 1.04;
    z *= 0.96;
    if (y < 0) {
      const lower = Math.min(1, -y / 0.325);
      const cheekSwell = Math.sin(lower * Math.PI) * 0.03;
      x *= 1 + cheekSwell - lower * lower * 0.14;
      z *= 1 + cheekSwell * 0.6 - lower * lower * 0.08;
    }
    if (z > 0.12 && y > 0.05) {
      z += 0.01 * Math.sin((y / 0.325) * Math.PI);
    }
    hPos.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();

  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.set(0, 0.285, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headPivot.add(headMesh);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 16, 14)), skinMat);
    ear.scale.set(0.55, 1.05, 0.85);
    ear.position.set(side * 0.33, 0.255, -0.015);
    ear.rotation.z = side * 0.12;
    headPivot.add(ear);
  }

  // Cute Small Button Nose
  const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.031, 16, 12)), skinMat);
  nose.scale.set(1.06, 0.84, 1.08);
  nose.position.set(0, 0.228, 0.315);
  headPivot.add(nose);

  // Soft Warm Rosy Cheek Blushes
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.058, 20)), cheekBlushMat);
    blush.position.set(side * 0.178, 0.194, 0.272);
    blush.rotation.y = side * 0.52;
    blush.rotation.x = 0.12;
    headPivot.add(blush);
  }

  // Friendly Curved Smile
  const smileGroup = new THREE.Group();
  smileGroup.position.set(0, 0.145, 0.288);
  headPivot.add(smileGroup);

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.072, 0.015, -0.016),
    new THREE.Vector3(-0.032, -0.008, 0.004),
    new THREE.Vector3(0, -0.013, 0.009),
    new THREE.Vector3(0.032, -0.008, 0.004),
    new THREE.Vector3(0.072, 0.015, -0.016),
  ]);
  const smileMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(smileCurve, 18, 0.011, 8, false)),
    smileMat,
  );
  smileGroup.add(smileMesh);

  // Expressive Large Naturally Proportioned Eyes + Eyelids + Clear Eyebrows
  const buildEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.118, 0.292, 0.248);
    eyeSocket.rotation.y = side * 0.2;
    headPivot.add(eyeSocket);

    const eyeball = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.074, 24, 18)), scleraMat);
    eyeball.scale.set(1.0, 1.07, 0.82);
    eyeSocket.add(eyeball);

    const irisGroup = new THREE.Group();
    eyeSocket.add(irisGroup);
    const irisMesh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.058, 24)), eyeIrisMat);
    irisMesh.position.set(0, 0.002, 0.062);
    irisGroup.add(irisMesh);

    // Soft expressive upper lash arc
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.07, 0.025, 0.036),
      new THREE.Vector3(0, 0.07, 0.056),
      new THREE.Vector3(0.07, 0.03, 0.036),
    ]);
    const lash = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(lashCurve, 14, 0.012, 8, false)), lashMat);
    eyeSocket.add(lash);

    // Articulated Skin-Tone Upper Eyelid Dome (rotates cleanly down on blink)
    const eyelidPivot = new THREE.Group();
    eyeSocket.add(eyelidPivot);

    const eyelidGeo = trackGeo(
      new THREE.SphereGeometry(0.079, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    );
    const eyelidMesh = new THREE.Mesh(eyelidGeo, skinMat);
    eyelidMesh.scale.set(1.02, 1.08, 0.88);
    eyelidPivot.add(eyelidMesh);
    eyelidPivot.rotation.x = -1.24;

    // Clean Warm Curved Eyebrow clearly visible on open forehead above eye
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.056, -0.004, 0),
      new THREE.Vector3(0, 0.016, 0.01),
      new THREE.Vector3(0.056, -0.002, -0.004),
    ]);
    const eyebrow = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(browCurve, 12, 0.013, 8, false)),
      hairMat,
    );
    eyebrow.position.set(0, 0.114, 0.052);
    eyebrow.rotation.z = -side * 0.06;
    eyeSocket.add(eyebrow);

    return { irisGroup, eyelidPivot, eyebrow };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  // ============================================================================
  // F. NATURAL LAYERED HAIRSTYLE (clean hairline lifted well above eyebrows!)
  // ============================================================================
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 0.285, 0);
  headPivot.add(hairGroup);

  // Sculpted crown cap tilted BACKWARD (-0.52 rad) so the forehead & brows stay 100% open & bright!
  const crownGeo = trackGeo(
    new THREE.SphereGeometry(0.342, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.48),
  );
  crownGeo.scale(1.05, 1.02, 1.02);
  const crown = new THREE.Mesh(crownGeo, hairMat);
  crown.rotation.x = -0.52;
  crown.position.set(0, 0.042, -0.045);
  crown.castShadow = true;
  hairGroup.add(crown);

  // Full back-of-head hair volume tucked neatly above hoodie collar
  const backHair = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.335, 24, 18)), hairMat);
  backHair.scale.set(1.03, 0.94, 0.8);
  backHair.position.set(0, -0.02, -0.115);
  hairGroup.add(backHair);

  // Natural tousled bangs (resting gently on UPPER forehead above eyebrows — never blocking eyes!)
  const strandDefs: Array<{ pts: [number, number, number][]; r0: number; r1: number }> = [
    // Swept upper-forehead bangs framing top of brows cleanly
    {
      pts: [
        [-0.08, 0.34, 0.02],
        [-0.14, 0.3, 0.22],
        [-0.2, 0.21, 0.295],
        [-0.24, 0.135, 0.255],
      ],
      r0: 0.056,
      r1: 0.011,
    },
    {
      pts: [
        [-0.02, 0.35, 0.04],
        [-0.07, 0.3, 0.255],
        [-0.1, 0.225, 0.32],
        [-0.125, 0.175, 0.315],
      ],
      r0: 0.054,
      r1: 0.01,
    },
    {
      pts: [
        [0.04, 0.35, 0.05],
        [0.02, 0.295, 0.265],
        [0.0, 0.22, 0.325],
        [-0.03, 0.175, 0.325],
      ],
      r0: 0.052,
      r1: 0.01,
    },
    {
      pts: [
        [0.1, 0.34, 0.04],
        [0.125, 0.285, 0.245],
        [0.135, 0.215, 0.31],
        [0.105, 0.17, 0.305],
      ],
      r0: 0.054,
      r1: 0.011,
    },
    {
      pts: [
        [0.16, 0.32, 0.02],
        [0.215, 0.26, 0.2],
        [0.25, 0.17, 0.26],
        [0.255, 0.1, 0.225],
      ],
      r0: 0.054,
      r1: 0.011,
    },
    // Playful soft top crown volume locks
    {
      pts: [
        [0.0, 0.34, -0.02],
        [-0.06, 0.4, 0.04],
        [-0.16, 0.38, 0.12],
      ],
      r0: 0.048,
      r1: 0.01,
    },
    {
      pts: [
        [0.03, 0.35, -0.03],
        [0.11, 0.41, 0.02],
        [0.21, 0.36, 0.09],
      ],
      r0: 0.05,
      r1: 0.01,
    },
    {
      pts: [
        [0.0, 0.35, -0.08],
        [0.04, 0.41, -0.14],
        [0.12, 0.36, -0.22],
      ],
      r0: 0.052,
      r1: 0.012,
    },
    // Left temple & side-framing locks (cleanly behind cheeks)
    {
      pts: [
        [-0.22, 0.27, 0.02],
        [-0.315, 0.17, 0.11],
        [-0.345, 0.05, 0.11],
        [-0.31, -0.07, 0.09],
      ],
      r0: 0.052,
      r1: 0.012,
    },
    {
      pts: [
        [-0.26, 0.22, -0.08],
        [-0.345, 0.1, -0.02],
        [-0.355, -0.04, -0.04],
        [-0.32, -0.14, -0.06],
      ],
      r0: 0.056,
      r1: 0.014,
    },
    // Right temple & side-framing locks
    {
      pts: [
        [0.22, 0.27, 0.02],
        [0.315, 0.17, 0.11],
        [0.345, 0.05, 0.11],
        [0.31, -0.07, 0.09],
      ],
      r0: 0.052,
      r1: 0.012,
    },
    {
      pts: [
        [0.26, 0.22, -0.08],
        [0.345, 0.1, -0.02],
        [0.355, -0.04, -0.04],
        [0.32, -0.14, -0.06],
      ],
      r0: 0.056,
      r1: 0.014,
    },
  ];

  for (const def of strandDefs) {
    const strand = createTaperedHairStrand(
      def.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      def.r0,
      def.r1,
      hairMat,
    );
    disposables.push(strand.geometry);
    hairGroup.add(strand);
  }

  // ============================================================================
  // G. DEDICATED LAYER-1 HIT PROXY (for smooth clicking on the mascot)
  // ============================================================================
  const hitProxyMat = trackMat(
    new THREE.MeshBasicMaterial({
      visible: false,
    }),
  );
  const hitProxy = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.42, 0.92, 6, 10)), hitProxyMat);
  hitProxy.position.set(0, 1.16, 0.02);
  hitProxy.layers.set(1);
  hitProxy.userData = { kind: 'character' };
  root.add(hitProxy);

  // ============================================================================
  // H. POSE UPDATE FUNCTION (ZERO ALLOCATIONS)
  // ============================================================================
  const updatePose = (pose: MascotPose) => {
    // Idle breathing + subtle sway + lean
    torsoPivot.position.y = 0.6 + (pose.breathPhase - 0.5) * 0.014 + pose.reactionStrength * 0.025;
    torsoPivot.rotation.z = pose.bodySwayZ;
    torsoPivot.rotation.x = pose.bodyLeanX;

    // Expressive head rotation & slight reaction bounce
    headPivot.rotation.y = pose.headYaw;
    headPivot.rotation.x = pose.headPitch;
    headPivot.rotation.z = pose.headRoll;

    // Eye pupil tracking
    leftEye.irisGroup.position.x = pose.eyeOffsetX;
    leftEye.irisGroup.position.y = pose.eyeOffsetY;
    rightEye.irisGroup.position.x = pose.eyeOffsetX;
    rightEye.irisGroup.position.y = pose.eyeOffsetY;

    // Natural blinking (eyelid rotates from -1.18 open to +0.24 closed)
    const lidAngle = -1.18 + pose.blinkAmount * 1.42;
    leftEye.eyelidPivot.rotation.x = lidAngle;
    rightEye.eyelidPivot.rotation.x = lidAngle;

    // Subtle eyebrow lift during cheerful reaction
    const browLift = 0.118 + pose.reactionStrength * 0.016 - pose.blinkAmount * 0.008;
    leftEye.eyebrow.position.y = browLift;
    rightEye.eyebrow.position.y = browLift;

    // Smile warmth boost during friendly reaction
    smileGroup.scale.set(1 + pose.smileBoost * 0.16, 1 + pose.smileBoost * 0.22, 1);

    // Natural left hand typing lift & finger wiggle
    leftArm.forearmPivot.rotation.x = -pose.leftHandLift * 1.4;
    leftArm.handGroup.position.y = -0.03 + pose.leftHandLift;
    for (let i = 0; i < leftArm.fingerMeshes.length; i++) {
      leftArm.fingerMeshes[i].rotation.x =
        Math.PI / 2 + 0.38 + Math.sin(pose.leftFingerPhase + i * 1.25) * 0.22 * pose.typingIntensity;
    }

    // Right hand: typing normally, or cheerful friendly wave during reaction!
    if (pose.reactionStrength > 0.01) {
      rightArm.shoulderPivot.rotation.z = pose.reactionStrength * 0.72 + pose.waveAngle * 0.35;
      rightArm.shoulderPivot.rotation.x = -pose.reactionStrength * 0.55;
      rightArm.forearmPivot.rotation.x = -pose.reactionStrength * 0.75;
      rightArm.forearmPivot.rotation.z = pose.waveAngle;
      rightArm.handGroup.position.y = -0.03;
    } else {
      rightArm.shoulderPivot.rotation.z = 0;
      rightArm.shoulderPivot.rotation.x = 0;
      rightArm.forearmPivot.rotation.z = 0;
      rightArm.forearmPivot.rotation.x = -pose.rightHandLift * 1.4;
      rightArm.handGroup.position.y = -0.03 + pose.rightHandLift;
      for (let i = 0; i < rightArm.fingerMeshes.length; i++) {
        rightArm.fingerMeshes[i].rotation.x =
          Math.PI / 2 + 0.38 + Math.sin(pose.rightFingerPhase + i * 1.35) * 0.22 * pose.typingIntensity;
      }
    }
  };

  return {
    root,
    hitProxy,
    updatePose,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
