import * as THREE from 'three';
import { buildCuteHackerMascot } from './mascotCharacter';
import type { MascotPose } from './mascotState';
import {
  createCodeFragmentTexture,
  createDeskWoodTextures,
  createFloorShadowTexture,
  createHoodieFabricTextures,
  createLaptopScreenTexture,
  createMainMonitorTexture,
  createMascotEyeTexture,
  createSideMonitorTexture,
} from './workstationTextures';

export interface WorkstationSceneHandle {
  group: THREE.Group;
  update: (elapsedSec: number, pose: MascotPose, reducedMotion: boolean) => void;
  setThemeMode: (isDark: boolean) => void;
  setHoverTarget: (kind: 'character' | 'terminal-monitor' | null) => void;
  dispose: () => void;
}

/**
 * Builds the complete Kali3977 3D Hero Stage:
 * - Cute 3D Cartoon Hacker Mascot seated centrally at a curved walnut studio desk
 * - Dual angled slim security monitors (Kali Terminal + Network Topology)
 * - Open sleek laptop with readable Python audit script
 * - Instanced 68-key mechanical keyboard + ergonomic wireless mouse
 * - Warm desk accessories (coffee mug, desk lamp, potted succulent, field notebook, USB key)
 * - Restrained background cybersecurity depth (subtle network lines, drifting particles, faint code chips)
 */
export function buildHackerWorkstationScene(scene: THREE.Scene): WorkstationSceneHandle {
  const group = new THREE.Group();
  group.name = 'kali3977-hacker-workstation-stage';
  scene.add(group);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Procedural Textures ---
  const mainMonitorTex = track(createMainMonitorTexture());
  const sideMonitorTex = track(createSideMonitorTexture());
  const laptopScreenTex = track(createLaptopScreenTexture());
  const hoodieTex = createHoodieFabricTextures();
  track(hoodieTex.map);
  track(hoodieTex.bumpMap);
  const deskWoodTex = createDeskWoodTextures();
  track(deskWoodTex.map);
  track(deskWoodTex.bumpMap);
  const eyeTex = track(createMascotEyeTexture());
  const floorShadowTex = track(createFloorShadowTexture());

  // --- Shared Workstation Materials ---
  const deskWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: deskWoodTex.map,
      bumpMap: deskWoodTex.bumpMap,
      bumpScale: 0.006,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );

  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c2329,
      roughness: 0.36,
      metalness: 0.72,
    }),
  );

  const brushedAlumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa7b2,
      roughness: 0.3,
      metalness: 0.82,
    }),
  );

  const deskMatSurface = track(
    new THREE.MeshStandardMaterial({
      color: 0x161e23,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  const bezelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x12181d,
      roughness: 0.34,
      metalness: 0.45,
    }),
  );

  const mainScreenMat = track(
    new THREE.MeshStandardMaterial({
      map: mainMonitorTex,
      emissiveMap: mainMonitorTex,
      emissive: new THREE.Color(0xdcfce7),
      emissiveIntensity: 0.88,
      roughness: 0.22,
      metalness: 0.05,
    }),
  );

  const sideScreenMat = track(
    new THREE.MeshStandardMaterial({
      map: sideMonitorTex,
      emissiveMap: sideMonitorTex,
      emissive: new THREE.Color(0xe0f2fe),
      emissiveIntensity: 0.82,
      roughness: 0.22,
      metalness: 0.05,
    }),
  );

  const laptopScreenMat = track(
    new THREE.MeshStandardMaterial({
      map: laptopScreenTex,
      emissiveMap: laptopScreenTex,
      emissive: new THREE.Color(0xdcfce7),
      emissiveIntensity: 0.78,
      roughness: 0.22,
      metalness: 0.05,
    }),
  );

  const sageGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5cb88a,
      emissive: 0x5cb88a,
      emissiveIntensity: 1.25,
      roughness: 0.3,
    }),
  );

  const ceramicMugMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6ebe7,
      roughness: 0.32,
      metalness: 0.04,
    }),
  );

  const warmLampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffefc8,
      emissive: 0xffd79a,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
  );

  // ============================================================================
  // 1. STUDIO FLOOR PEDESTAL & SOFT CONTACT SHADOW
  // ============================================================================
  const floorDiscMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x121b17,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );
  const floorDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.35, 0.04, 48)), floorDiscMat);
  floorDisc.position.set(0, -0.02, 0.05);
  floorDisc.receiveShadow = true;
  group.add(floorDisc);

  const floorRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x5cb88a,
      transparent: true,
      opacity: 0.16,
    }),
  );
  const floorRing = new THREE.Mesh(track(new THREE.RingGeometry(2.65, 2.68, 64)), floorRingMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(0, 0.004, 0.05);
  group.add(floorRing);

  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: floorShadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  const shadowPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(4.4, 3.1)), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.006, 0.08);
  group.add(shadowPlane);

  // ============================================================================
  // 2. CUTE 3D HACKER MASCOT (seated behind center of desk, facing viewer +Z)
  // ============================================================================
  const mascot = buildCuteHackerMascot({
    hoodieMap: hoodieTex.map,
    hoodieBumpMap: hoodieTex.bumpMap,
    eyeMap: eyeTex,
  });
  mascot.root.position.set(0, 0, -0.42);
  group.add(mascot.root);

  // ============================================================================
  // 3. CURVED STUDIO DESK (open cockpit layout so character + screens both shine!)
  // ============================================================================
  const deskGroup = new THREE.Group();
  group.add(deskGroup);

  const deskY = 0.77;
  // Center slab in front of mascot
  const centerTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.74, 0.056, 0.76)), deskWoodMat);
  centerTop.position.set(0, deskY, 0.28);
  centerTop.castShadow = true;
  centerTop.receiveShadow = true;
  deskGroup.add(centerTop);

  // Left angled wing supporting the Kali Terminal Monitor & warm desk lamp
  const leftWing = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 0.056, 0.72)), deskWoodMat);
  leftWing.position.set(-1.12, deskY, 0.04);
  leftWing.rotation.y = 0.42;
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  deskGroup.add(leftWing);

  // Right angled wing supporting the Network Monitor & open laptop
  const rightWing = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 0.056, 0.72)), deskWoodMat);
  rightWing.position.set(1.12, deskY, 0.04);
  rightWing.rotation.y = -0.42;
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  deskGroup.add(rightWing);

  // Matte charcoal desk mat right under keyboard & mouse
  const deskMat = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.01, 0.56)), deskMatSurface);
  deskMat.position.set(0.02, deskY + 0.032, 0.25);
  deskMat.receiveShadow = true;
  deskGroup.add(deskMat);

  // Subtle recessed teal LED accent strip along desk front underside
  const deskAccentStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.5, 0.008, 0.008)),
    sageGlowMat,
  );
  deskAccentStrip.position.set(0, deskY - 0.024, 0.655);
  deskGroup.add(deskAccentStrip);

  // Sturdy matte steel A-frame desk legs grounded cleanly at y = 0
  const legPositions: Array<[number, number, number]> = [
    [-1.42, 0.375, -0.14],
    [-1.24, 0.375, 0.38],
    [1.42, 0.375, -0.14],
    [1.24, 0.375, 0.38],
  ];
  for (const [lx, ly, lz] of legPositions) {
    const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.056, 0.75, 0.056)), darkMetalMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    deskGroup.add(leg);
  }
  // Crossbar braces connecting left/right leg pairs
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.04, 0.56)), darkMetalMat);
    rail.position.set(side * 1.33, 0.14, 0.12);
    rail.rotation.y = -side * 0.32;
    deskGroup.add(rail);
  }

  // ============================================================================
  // 4. DUAL SLIM CYBERSECURITY MONITORS (angled inward toward viewer + mascot)
  // ============================================================================
  const buildMonitor = (
    width: number,
    height: number,
    screenMat: THREE.Material,
    pos: [number, number, number],
    rotY: number,
    clickableTerminal: boolean,
  ) => {
    const monGroup = new THREE.Group();
    monGroup.position.set(pos[0], pos[1], pos[2]);
    monGroup.rotation.y = rotY;
    deskGroup.add(monGroup);

    // Base stand + sleek riser column
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.018, 0.2)), darkMetalMat);
    base.position.set(0, 0.01, -0.02);
    monGroup.add(base);

    const neckStand = new THREE.Mesh(track(new THREE.BoxGeometry(0.052, 0.28, 0.036)), darkMetalMat);
    neckStand.position.set(0, 0.15, -0.06);
    neckStand.rotation.x = 0.08;
    monGroup.add(neckStand);

    // Slim anodized monitor chassis
    const displayY = 0.42;
    const housing = new THREE.Mesh(
      track(new THREE.BoxGeometry(width + 0.044, height + 0.048, 0.032)),
      bezelMat,
    );
    housing.position.set(0, displayY, 0);
    housing.castShadow = true;
    monGroup.add(housing);

    // Crisp glowing screen panel
    const screen = new THREE.Mesh(track(new THREE.PlaneGeometry(width, height)), screenMat);
    screen.position.set(0, displayY + 0.004, 0.018);
    monGroup.add(screen);

    // Tiny emerald power LED on bottom chin
    const led = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.006, 0.006)), sageGlowMat);
    led.position.set(width * 0.36, displayY - height / 2 - 0.014, 0.017);
    monGroup.add(led);

    // Layer-1 clickable hit proxy for opening Kali Terminal
    if (clickableTerminal) {
      const proxy = new THREE.Mesh(
        track(new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.12)),
        track(new THREE.MeshBasicMaterial({ visible: false })),
      );
      proxy.position.set(0, displayY, 0.01);
      proxy.layers.set(1);
      proxy.userData = { kind: 'terminal-monitor' };
      monGroup.add(proxy);
    }

    return monGroup;
  };

  // Left Primary Monitor — Kali Terminal (clickable!)
  const leftMonitor = buildMonitor(0.96, 0.56, mainScreenMat, [-1.04, deskY + 0.028, -0.08], 0.52, true);
  // Right Secondary Monitor — Network Topology & Packet Inspector (also opens terminal/tools)
  const rightMonitor = buildMonitor(0.84, 0.5, sideScreenMat, [1.06, deskY + 0.028, -0.1], -0.54, true);

  // ============================================================================
  // 5. SLEEK OPEN LAPTOP (positioned cleanly on front-right desk wing)
  // ============================================================================
  const laptopGroup = new THREE.Group();
  laptopGroup.position.set(0.82, deskY + 0.03, 0.34);
  laptopGroup.rotation.y = -0.68;
  deskGroup.add(laptopGroup);

  const laptopBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.018, 0.31)), brushedAlumMat);
  laptopBase.position.set(0, 0.009, 0);
  laptopBase.castShadow = true;
  laptopGroup.add(laptopBase);

  const laptopKeysDeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.41, 0.006, 0.17)), darkMetalMat);
  laptopKeysDeck.position.set(0, 0.019, -0.03);
  laptopGroup.add(laptopKeysDeck);

  const trackpad = new THREE.Mesh(track(new THREE.BoxGeometry(0.13, 0.004, 0.078)), bezelMat);
  trackpad.position.set(0, 0.019, 0.095);
  laptopGroup.add(trackpad);

  const laptopLidPivot = new THREE.Group();
  laptopLidPivot.position.set(0, 0.018, -0.15);
  laptopLidPivot.rotation.x = -0.26;
  laptopGroup.add(laptopLidPivot);

  const laptopLid = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.29, 0.012)), brushedAlumMat);
  laptopLid.position.set(0, 0.145, 0);
  laptopLid.castShadow = true;
  laptopLidPivot.add(laptopLid);

  const laptopScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.425, 0.26)), laptopScreenMat);
  laptopScreen.position.set(0, 0.148, 0.008);
  laptopLidPivot.add(laptopScreen);

  // ============================================================================
  // 6. INSTANCED 68-KEY MECHANICAL KEYBOARD + WIRELESS MOUSE
  // ============================================================================
  const kbGroup = new THREE.Group();
  kbGroup.position.set(0.0, deskY + 0.038, 0.13);
  kbGroup.rotation.x = 0.05;
  deskGroup.add(kbGroup);

  // Low-profile anodized slate chassis
  const kbChassis = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.024, 0.205)), darkMetalMat);
  kbChassis.position.set(0, 0.012, 0);
  kbChassis.castShadow = true;
  kbGroup.add(kbChassis);

  // Subtle sage-emerald underglow bar along front edge of keyboard
  const kbGlowPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.004, 0.175)), sageGlowMat);
  kbGlowPlate.position.set(0, 0.024, 0);
  kbGroup.add(kbGlowPlate);

  // 68 Instanced Keycaps (5 rows, single draw call!)
  const keyGeo = track(new THREE.BoxGeometry(0.029, 0.015, 0.028));
  const keyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.08,
    }),
  );

  const keySpecs: Array<{ x: number; z: number; sx: number; color: number }> = [];
  const rowZ = [-0.068, -0.034, 0.0, 0.034, 0.068];
  const darkKey = 0x26313a;
  const modKey = 0x1b2329;
  const accentKey = 0x4ca67a;

  // Row 0..3: 15 keys each
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 15; c++) {
      const x = -0.25 + c * 0.0357;
      let color = darkKey;
      if (r === 0 && c === 0) color = accentKey; // Esc key
      else if (r === 2 && c === 14) color = accentKey; // Enter key
      else if (c === 0 || c === 14) color = modKey;
      keySpecs.push({ x, z: rowZ[r], sx: 1, color });
    }
  }
  // Row 4: modifiers + spacebar + arrows (8 keys = 68 total)
  keySpecs.push(
    { x: -0.24, z: rowZ[4], sx: 1.4, color: modKey },
    { x: -0.185, z: rowZ[4], sx: 1.2, color: modKey },
    { x: -0.135, z: rowZ[4], sx: 1.2, color: modKey },
    { x: -0.005, z: rowZ[4], sx: 5.8, color: accentKey }, // Spacebar
    { x: 0.125, z: rowZ[4], sx: 1.1, color: modKey },
    { x: 0.17, z: rowZ[4], sx: 1.0, color: darkKey },
    { x: 0.208, z: rowZ[4], sx: 1.0, color: darkKey },
    { x: 0.246, z: rowZ[4], sx: 1.0, color: darkKey },
  );

  const keyInstanced = new THREE.InstancedMesh(keyGeo, keyMat, keySpecs.length);
  const dummy = new THREE.Object3D();
  const tempColor = new THREE.Color();
  keySpecs.forEach((k, idx) => {
    dummy.position.set(k.x, 0.031, k.z);
    dummy.scale.set(k.sx, 1, 1);
    dummy.updateMatrix();
    keyInstanced.setMatrixAt(idx, dummy.matrix);
    tempColor.setHex(k.color);
    keyInstanced.setColorAt(idx, tempColor);
  });
  keyInstanced.instanceMatrix.needsUpdate = true;
  if (keyInstanced.instanceColor) keyInstanced.instanceColor.needsUpdate = true;
  kbGroup.add(keyInstanced);

  // Sculpted Wireless Ergonomic Mouse
  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.45, deskY + 0.042, 0.16);
  mouseGroup.rotation.y = -0.12;
  deskGroup.add(mouseGroup);

  const mouseBody = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 18, 14)), darkMetalMat);
  mouseBody.scale.set(0.76, 0.52, 1.32);
  mouseBody.position.set(0, 0.015, 0);
  mouseBody.castShadow = true;
  mouseGroup.add(mouseBody);

  const scrollWheel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 12)),
    sageGlowMat,
  );
  scrollWheel.rotation.z = Math.PI / 2;
  scrollWheel.position.set(0, 0.038, -0.025);
  mouseGroup.add(scrollWheel);

  // ============================================================================
  // 7. WARM DESK ACCESSORIES (Coffee Mug, Desk Lamp, Potted Succulent, Notebook + USB)
  // ============================================================================
  // Ceramic Coffee Mug on front-left of desk mat
  const mugGroup = new THREE.Group();
  mugGroup.position.set(-0.56, deskY + 0.038, 0.34);
  mugGroup.rotation.y = 0.6;
  deskGroup.add(mugGroup);

  const mugCup = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.043, 0.105, 20)), ceramicMugMat);
  mugCup.position.set(0, 0.052, 0);
  mugCup.castShadow = true;
  mugGroup.add(mugCup);

  const mugHandle = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.028, 0.008, 10, 18, Math.PI)),
    ceramicMugMat,
  );
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(0.046, 0.054, 0);
  mugGroup.add(mugHandle);

  const coffeeTop = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.042, 18)),
    track(new THREE.MeshStandardMaterial({ color: 0x2f1d14, roughness: 0.18 })),
  );
  coffeeTop.rotation.x = -Math.PI / 2;
  coffeeTop.position.set(0, 0.098, 0);
  mugGroup.add(coffeeTop);

  // Cozy Articulated Desk Lamp on far left wing
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-1.46, deskY + 0.028, 0.24);
  lampGroup.rotation.y = 0.45;
  deskGroup.add(lampGroup);

  const lampBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.098, 0.022, 20)), darkMetalMat);
  lampBase.position.set(0, 0.011, 0);
  lampGroup.add(lampBase);

  const lampStem1 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.014, 0.34, 12)), darkMetalMat);
  lampStem1.position.set(-0.02, 0.17, -0.02);
  lampStem1.rotation.z = 0.16;
  lampGroup.add(lampStem1);

  const lampStem2 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01, 0.012, 0.28, 12)), darkMetalMat);
  lampStem2.position.set(0.05, 0.39, 0.01);
  lampStem2.rotation.z = -0.62;
  lampGroup.add(lampStem2);

  const lampShade = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.088, 0.11, 20, 1, true)),
    darkMetalMat,
  );
  lampShade.position.set(0.155, 0.43, 0.02);
  lampShade.rotation.z = -0.45;
  lampGroup.add(lampShade);

  const lampBulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.036, 14, 10)), warmLampBulbMat);
  lampBulb.position.set(0.165, 0.405, 0.02);
  lampGroup.add(lampBulb);

  // Small Potted Succulent (organic warmth!)
  const plantGroup = new THREE.Group();
  plantGroup.position.set(-0.78, deskY + 0.028, 0.44);
  deskGroup.add(plantGroup);

  const potMat = track(new THREE.MeshStandardMaterial({ color: 0xb66c52, roughness: 0.78 }));
  const pot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.048, 0.092, 18)), potMat);
  pot.position.set(0, 0.046, 0);
  pot.castShadow = true;
  plantGroup.add(pot);

  const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x4b936d, roughness: 0.62 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const leaf = new THREE.Mesh(track(new THREE.SphereGeometry(0.026, 10, 8)), leafMat);
    leaf.scale.set(0.7, 1.5, 0.55);
    leaf.position.set(Math.cos(a) * 0.028, 0.105 + (i % 2) * 0.015, Math.sin(a) * 0.028);
    leaf.rotation.z = -Math.cos(a) * 0.48;
    leaf.rotation.x = Math.sin(a) * 0.48;
    plantGroup.add(leaf);
  }

  // Security Field Notebook & Metallic Hardware USB Key (front-center-left)
  const notebook = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.22, 0.022, 0.16)),
    track(new THREE.MeshStandardMaterial({ color: 0x22322c, roughness: 0.72 })),
  );
  notebook.position.set(-0.32, deskY + 0.042, 0.46);
  notebook.rotation.y = 0.24;
  deskGroup.add(notebook);

  const usbBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.064, 0.012, 0.024)), brushedAlumMat);
  usbBody.position.set(-0.14, deskY + 0.039, 0.48);
  usbBody.rotation.y = -0.35;
  deskGroup.add(usbBody);

  // ============================================================================
  // 8. RESTRAINED BACKGROUND CYBERSECURITY ATMOSPHERE (depth without neon clutter)
  // ============================================================================
  const bgGroup = new THREE.Group();
  bgGroup.position.set(0, 0.2, -1.65);
  group.add(bgGroup);

  // Subtle sparse network nodes + thin connecting lines
  const netNodes: THREE.Vector3[] = [
    new THREE.Vector3(-2.4, 2.0, -0.5),
    new THREE.Vector3(-1.5, 1.4, -0.8),
    new THREE.Vector3(-0.7, 2.3, -1.1),
    new THREE.Vector3(0.4, 2.5, -0.9),
    new THREE.Vector3(1.5, 1.9, -0.6),
    new THREE.Vector3(2.3, 1.2, -0.7),
    new THREE.Vector3(-2.1, 0.8, -0.6),
    new THREE.Vector3(1.8, 0.6, -0.8),
  ];

  const netLinePositions: number[] = [];
  const netPairs: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [0, 6],
    [1, 6],
    [4, 7],
    [5, 7],
  ];
  for (const [a, b] of netPairs) {
    netLinePositions.push(
      netNodes[a].x,
      netNodes[a].y,
      netNodes[a].z,
      netNodes[b].x,
      netNodes[b].y,
      netNodes[b].z,
    );
  }
  const netLinesGeo = track(new THREE.BufferGeometry());
  netLinesGeo.setAttribute('position', new THREE.Float32BufferAttribute(netLinePositions, 3));
  const netLinesMat = track(
    new THREE.LineBasicMaterial({
      color: 0x5cb88a,
      transparent: true,
      opacity: 0.16,
    }),
  );
  const netLines = new THREE.LineSegments(netLinesGeo, netLinesMat);
  bgGroup.add(netLines);

  const nodeDotGeo = track(new THREE.SphereGeometry(0.036, 10, 8));
  const nodeDotMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x5cb88a,
      transparent: true,
      opacity: 0.42,
    }),
  );
  for (const pt of netNodes) {
    const dot = new THREE.Mesh(nodeDotGeo, nodeDotMat);
    dot.position.copy(pt);
    bgGroup.add(dot);
  }

  // Slow drifting low-opacity background particles (42 particles)
  const particleCount = 42;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleBaseY = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    const x = ((i * 73) % 100) / 100 * 6.4 - 3.2;
    const y = ((i * 41) % 100) / 100 * 2.8 + 0.2;
    const z = -((i * 29) % 100) / 100 * 1.8 - 0.15;
    particlePositions[i * 3] = x;
    particlePositions[i * 3 + 1] = y;
    particlePositions[i * 3 + 2] = z;
    particleBaseY[i] = y;
  }
  const particlesGeo = track(new THREE.BufferGeometry());
  particlesGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particlesMat = track(
    new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.045,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const particles = new THREE.Points(particlesGeo, particlesMat);
  bgGroup.add(particles);

  // Subtle floating code snippet chips far behind workstation
  const snippetSpecs = [
    { text: 'TLS 1.3 · ML-KEM', pos: [-2.15, 2.05, -0.45] as const },
    { text: 'ssh -i id_ed25519', pos: [2.12, 2.15, -0.55] as const },
    { text: 'SYN -> SYN/ACK', pos: [-1.85, 1.08, -0.7] as const },
    { text: 'sha256:9f4a8c', pos: [1.95, 1.05, -0.65] as const },
  ];
  const codePlanes: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; mat: THREE.MeshBasicMaterial }> = [];
  snippetSpecs.forEach((spec, idx) => {
    const tex = track(createCodeFragmentTexture(spec.text));
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    const plane = new THREE.Mesh(track(new THREE.PlaneGeometry(0.95, 0.24)), mat);
    plane.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    bgGroup.add(plane);
    codePlanes.push({ mesh: plane, baseY: spec.pos[1], phase: idx * 1.6, mat });
  });

  // Subtle highlight state for hover feedback
  let hoverTarget: 'character' | 'terminal-monitor' | null = null;

  const setThemeMode = (isDark: boolean) => {
    floorDiscMat.color.setHex(isDark ? 0x111916 : 0xe2eae7);
    floorRingMat.color.setHex(isDark ? 0x5cb88a : 0x059669);
    floorRingMat.opacity = isDark ? 0.18 : 0.2;
    shadowMat.opacity = isDark ? 0.78 : 0.32;
    netLinesMat.color.setHex(isDark ? 0x5cb88a : 0x0d9488);
    netLinesMat.opacity = isDark ? 0.16 : 0.18;
    nodeDotMat.color.setHex(isDark ? 0x5cb88a : 0x059669);
    nodeDotMat.opacity = isDark ? 0.42 : 0.34;
    particlesMat.color.setHex(isDark ? 0x7dd3fc : 0x0891b2);
    particlesMat.opacity = isDark ? 0.34 : 0.26;
    for (const cp of codePlanes) {
      cp.mat.opacity = isDark ? 0.28 : 0.16;
    }
  };

  const setHoverTarget = (kind: 'character' | 'terminal-monitor' | null) => {
    hoverTarget = kind;
    mainScreenMat.emissiveIntensity = kind === 'terminal-monitor' ? 1.12 : 0.88;
    sideScreenMat.emissiveIntensity = kind === 'terminal-monitor' ? 1.0 : 0.82;
  };

  const update = (elapsedSec: number, pose: MascotPose, reducedMotion: boolean) => {
    mascot.updatePose(pose);

    // Subtle desk monitor breathing pulse & hover responsiveness
    const screenBreath = reducedMotion ? 0 : Math.sin(elapsedSec * 1.4) * 0.04;
    const baseMain = hoverTarget === 'terminal-monitor' ? 1.12 : 0.88;
    mainScreenMat.emissiveIntensity = baseMain + screenBreath;

    // Gentle floating drift on background code fragments & particles
    if (!reducedMotion) {
      for (const cp of codePlanes) {
        cp.mesh.position.y = cp.baseY + Math.sin(elapsedSec * 0.65 + cp.phase) * 0.06;
      }
      const posAttr = particlesGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        posAttr.setY(i, particleBaseY[i] + Math.sin(elapsedSec * 0.55 + i * 0.9) * 0.06);
      }
      posAttr.needsUpdate = true;

      // Subtle micro-settle on monitors so stage feels alive
      leftMonitor.position.y = deskY + 0.028;
      rightMonitor.position.y = deskY + 0.028;
    }
  };

  return {
    group,
    update,
    setThemeMode,
    setHoverTarget,
    dispose: () => {
      mascot.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
