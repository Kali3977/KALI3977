import * as THREE from 'three';

export interface HardwareMaterialPalette {
  whitePlastic: THREE.MeshStandardMaterial;
  flipperOrange: THREE.MeshStandardMaterial;
  matteBlackPlastic: THREE.MeshStandardMaterial;
  charcoalPlastic: THREE.MeshStandardMaterial;
  graphitePlastic: THREE.MeshStandardMaterial;
  rubberGrip: THREE.MeshStandardMaterial;
  smokedAcrylic: THREE.MeshPhysicalMaterial;
  clearAcrylic: THREE.MeshPhysicalMaterial;
  irDarkRedAcrylic: THREE.MeshPhysicalMaterial;
  brushedAluminum: THREE.MeshStandardMaterial;
  darkAnodizedAluminum: THREE.MeshStandardMaterial;
  usbMetal: THREE.MeshStandardMaterial;
  goldMetal: THREE.MeshStandardMaterial;
  brassMetal: THREE.MeshStandardMaterial;
  copperCoil: THREE.MeshStandardMaterial;
  silverSolder: THREE.MeshStandardMaterial;
  icEpoxy: THREE.MeshStandardMaterial;
  usbBlueTongue: THREE.MeshStandardMaterial;
  usbWhiteTongue: THREE.MeshStandardMaterial;
  usbBlackTongue: THREE.MeshStandardMaterial;
  pcbBlack: THREE.MeshStandardMaterial;
  pcbGreen: THREE.MeshStandardMaterial;
  pcbCrimson: THREE.MeshStandardMaterial;
  pcbBlue: THREE.MeshStandardMaterial;
  pcbDarkGreen: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

function makePcbTexture(baseColor: string, traceColor: string, padColor: string, seedOffset: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle fiberglass weave
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 512; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Routed PCB copper bus traces (45-degree Manhattan routing)
    ctx.strokeStyle = traceColor;
    ctx.lineWidth = 2.5;
    for (let t = 0; t < 28; t++) {
      const startX = ((t * 37 + seedOffset * 19) % 460) + 26;
      const startY = ((t * 53 + seedOffset * 23) % 440) + 36;
      const len1 = 40 + ((t * 29) % 110);
      const diag = 22 + ((t * 17) % 42);
      const len2 = 30 + ((t * 41) % 90);
      const dir = t % 2 === 0 ? 1 : -1;

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(startX + len1 * dir, startY);
      ctx.lineTo(startX + (len1 + diag) * dir, startY + diag);
      ctx.lineTo(startX + (len1 + diag + len2) * dir, startY + diag);
      ctx.stroke();

      // Via pads at ends
      ctx.fillStyle = padColor;
      ctx.beginPath();
      ctx.arc(startX, startY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d0f12';
      ctx.beginPath();
      ctx.arc(startX, startY, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Perimeter stitching vias
    for (let v = 24; v < 490; v += 28) {
      for (const edge of [16, 496]) {
        ctx.fillStyle = padColor;
        ctx.beginPath();
        ctx.arc(v, edge, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0c0e11';
        ctx.beginPath();
        ctx.arc(v, edge, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createSilkscreenTexture(options: {
  bg: string;
  fg: string;
  accent?: string;
  title: string;
  subtitle?: string;
  badge?: string;
  width?: number;
  height?: number;
}): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = options.width ?? 512;
  canvas.height = options.height ?? 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = options.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle hairline border
    ctx.strokeStyle = options.accent || 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    // Main title
    ctx.fillStyle = options.fg;
    ctx.font = '700 42px "JetBrains Mono", "Inter", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.title, canvas.width / 2, canvas.height * 0.44);

    if (options.subtitle) {
      ctx.fillStyle = options.accent || 'rgba(255,255,255,0.68)';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(options.subtitle, canvas.width / 2, canvas.height * 0.67);
    }

    if (options.badge) {
      ctx.fillStyle = options.accent || options.fg;
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(options.badge, canvas.width - 24, 34);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFlipperLcdTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Iconic Flipper Zero amber-orange transflective monochrome LCD
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#ff981a');
    grad.addColorStop(0.5, '#ff860d');
    grad.addColorStop(1, '#f07405');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Pixel grid overlay
    ctx.fillStyle = 'rgba(25, 14, 0, 0.06)';
    for (let x = 0; x < 512; x += 4) ctx.fillRect(x, 0, 1, 256);
    for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 512, 1);

    const ink = '#1b1106';
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;

    // Top status bar
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 484, 228);
    ctx.fillRect(14, 52, 484, 3);

    // Battery icon top-right
    ctx.strokeRect(436, 23, 44, 20);
    ctx.fillRect(480, 28, 6, 10);
    ctx.fillRect(441, 27, 9, 12);
    ctx.fillRect(453, 27, 9, 12);
    ctx.fillRect(465, 27, 9, 12);

    // Status text
    ctx.font = '700 22px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('Sub-GHz  433.92MHz', 26, 40);

    // Pixelated cyber-dolphin silhouette in center-left
    const px = 8;
    const drawPx = (gx: number, gy: number, w = 1, h = 1) => {
      ctx.fillRect(46 + gx * px, 84 + gy * px, w * px, h * px);
    };
    drawPx(5, 2, 7, 1);
    drawPx(3, 3, 11, 1);
    drawPx(2, 4, 14, 2);
    drawPx(1, 6, 17, 3);
    drawPx(0, 8, 4, 2); // snout
    drawPx(4, 9, 15, 2);
    drawPx(8, 0, 3, 2); // dorsal fin
    drawPx(10, 1, 2, 2);
    drawPx(17, 9, 5, 2); // tail
    drawPx(20, 7, 3, 2);
    drawPx(20, 11, 3, 2);
    // Eye cutout
    ctx.fillStyle = '#ff8a0f';
    ctx.fillRect(46 + 5 * px, 84 + 5 * px, px, px);

    // Right-side signal waveform + menu
    ctx.fillStyle = ink;
    ctx.font = '700 20px monospace';
    ctx.fillText('MOD: AM650', 268, 96);
    ctx.fillText('RSSI: -48dBm', 268, 124);
    ctx.fillText('NFC / RFID READY', 268, 152);

    // Mini RF spectrum bars
    const bars = [14, 28, 44, 62, 38, 22, 50, 30, 18, 34, 24, 14];
    bars.forEach((bh, idx) => {
      ctx.fillRect(268 + idx * 17, 224 - bh, 11, bh);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBusPirateIpsTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#090e14';
    ctx.fillRect(0, 0, 384, 512);

    // Header bar
    ctx.fillStyle = '#152538';
    ctx.fillRect(0, 0, 384, 72);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 28px monospace';
    ctx.fillText('BUS PIRATE 5', 22, 46);
    ctx.fillStyle = '#4ade80';
    ctx.font = '700 22px monospace';
    ctx.fillText('SPI 1MHz', 252, 46);

    // Pin voltage rows
    const pins = [
      { n: 'VOUT', v: '3.30V', c: '#f97316' },
      { n: 'IO0 MOSI', v: '3.29V', c: '#38bdf8' },
      { n: 'IO1 SCLK', v: '0.01V', c: '#a78bfa' },
      { n: 'IO2 MISO', v: '3.28V', c: '#4ade80' },
      { n: 'IO3 CS', v: '3.30V', c: '#facc15' },
      { n: 'IO4 AUX', v: '0.00V', c: '#94a3b8' },
      { n: 'IO5 AUX2', v: '0.00V', c: '#94a3b8' },
      { n: 'GND', v: '0.00V', c: '#cbd5e1' },
    ];
    pins.forEach((p, idx) => {
      const y = 96 + idx * 48;
      ctx.fillStyle = '#111924';
      ctx.fillRect(16, y, 352, 38);
      ctx.fillStyle = p.c;
      ctx.fillRect(16, y, 8, 38);
      ctx.font = '700 21px monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(p.n, 36, y + 26);
      ctx.fillStyle = p.c;
      ctx.textAlign = 'right';
      ctx.fillText(p.v, 354, y + 26);
      ctx.textAlign = 'left';
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createHardwareMaterialPalette(): HardwareMaterialPalette {
  const pcbBlackTex = makePcbTexture('#14181e', '#232b34', '#c9a653', 1);
  const pcbGreenTex = makePcbTexture('#155336', '#21784d', '#d5b25b', 2);
  const pcbCrimsonTex = makePcbTexture('#8e1b24', '#b72d38', '#d8b760', 3);
  const pcbBlueTex = makePcbTexture('#143a6b', '#1f5497', '#d8b760', 4);
  const pcbDarkGreenTex = makePcbTexture('#133a27', '#1e5b3d', '#cfa94d', 5);

  return {
    whitePlastic: new THREE.MeshStandardMaterial({
      color: 0xf1f3f5,
      roughness: 0.42,
      metalness: 0.04,
    }),
    flipperOrange: new THREE.MeshStandardMaterial({
      color: 0xff7a14,
      roughness: 0.38,
      metalness: 0.06,
    }),
    matteBlackPlastic: new THREE.MeshStandardMaterial({
      color: 0x1d2127,
      roughness: 0.56,
      metalness: 0.08,
    }),
    charcoalPlastic: new THREE.MeshStandardMaterial({
      color: 0x2a3038,
      roughness: 0.5,
      metalness: 0.12,
    }),
    graphitePlastic: new THREE.MeshStandardMaterial({
      color: 0x3b424d,
      roughness: 0.46,
      metalness: 0.15,
    }),
    rubberGrip: new THREE.MeshStandardMaterial({
      color: 0x15181c,
      roughness: 0.85,
      metalness: 0.02,
    }),
    smokedAcrylic: new THREE.MeshPhysicalMaterial({
      color: 0x2b333d,
      roughness: 0.16,
      metalness: 0.05,
      transmission: 0.52,
      transparent: true,
      opacity: 0.72,
      thickness: 0.25,
      ior: 1.49,
    }),
    clearAcrylic: new THREE.MeshPhysicalMaterial({
      color: 0xdde7f0,
      roughness: 0.1,
      metalness: 0.02,
      transmission: 0.64,
      transparent: true,
      opacity: 0.52,
      thickness: 0.2,
      ior: 1.49,
    }),
    irDarkRedAcrylic: new THREE.MeshPhysicalMaterial({
      color: 0x3a070b,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
    brushedAluminum: new THREE.MeshStandardMaterial({
      color: 0xc8d0d8,
      roughness: 0.28,
      metalness: 0.86,
    }),
    darkAnodizedAluminum: new THREE.MeshStandardMaterial({
      color: 0x262c34,
      roughness: 0.32,
      metalness: 0.82,
    }),
    usbMetal: new THREE.MeshStandardMaterial({
      color: 0xd4dae0,
      roughness: 0.22,
      metalness: 0.92,
    }),
    goldMetal: new THREE.MeshStandardMaterial({
      color: 0xe0b548,
      roughness: 0.24,
      metalness: 0.92,
    }),
    brassMetal: new THREE.MeshStandardMaterial({
      color: 0xcfa442,
      roughness: 0.28,
      metalness: 0.88,
    }),
    copperCoil: new THREE.MeshStandardMaterial({
      color: 0xc9733d,
      roughness: 0.28,
      metalness: 0.88,
    }),
    silverSolder: new THREE.MeshStandardMaterial({
      color: 0xbfc7cf,
      roughness: 0.25,
      metalness: 0.88,
    }),
    icEpoxy: new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.44,
      metalness: 0.1,
    }),
    usbBlueTongue: new THREE.MeshStandardMaterial({
      color: 0x1e64d6,
      roughness: 0.45,
      metalness: 0.05,
    }),
    usbWhiteTongue: new THREE.MeshStandardMaterial({
      color: 0xe6eaef,
      roughness: 0.45,
      metalness: 0.05,
    }),
    usbBlackTongue: new THREE.MeshStandardMaterial({
      color: 0x1a1e24,
      roughness: 0.45,
      metalness: 0.05,
    }),
    pcbBlack: new THREE.MeshStandardMaterial({
      map: pcbBlackTex,
      roughness: 0.48,
      metalness: 0.16,
    }),
    pcbGreen: new THREE.MeshStandardMaterial({
      map: pcbGreenTex,
      roughness: 0.42,
      metalness: 0.14,
    }),
    pcbCrimson: new THREE.MeshStandardMaterial({
      map: pcbCrimsonTex,
      roughness: 0.42,
      metalness: 0.14,
    }),
    pcbBlue: new THREE.MeshStandardMaterial({
      map: pcbBlueTex,
      roughness: 0.44,
      metalness: 0.14,
    }),
    pcbDarkGreen: new THREE.MeshStandardMaterial({
      map: pcbDarkGreenTex,
      roughness: 0.44,
      metalness: 0.14,
    }),
    textures: [pcbBlackTex, pcbGreenTex, pcbCrimsonTex, pcbBlueTex, pcbDarkGreenTex],
  };
}

/**
 * Extruded rounded rectangular prism centered at origin (width along X, height along Y, depth along Z).
 */
export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevel = 0.02,
): THREE.BufferGeometry {
  const r = Math.min(radius, width * 0.45, depth * 0.45);
  const hw = width / 2;
  const hd = depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const b = Math.min(bevel, height * 0.25, r * 0.6);
  const extrudeDepth = Math.max(0.01, height - b * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 10,
  });

  // Extrude runs along +Z by default; rotate so thickness sits on Y and center all 3 axes
  geom.rotateX(-Math.PI / 2);
  geom.center();
  return geom;
}

/**
 * Attach a named hotspot anchor marker directly onto a component or parent group.
 */
export function addHotspotAnchor(
  parent: THREE.Object3D,
  id: string,
  x: number,
  y: number,
  z: number,
): THREE.Object3D {
  const marker = new THREE.Object3D();
  marker.name = `hotspot:${id}`;
  marker.userData.hotspotId = id;
  marker.position.set(x, y, z);
  parent.add(marker);
  return marker;
}

/**
 * Realistic USB Type-A male plug pointing along +X (origin at plug base).
 */
export function createUsbAPlug(
  mats: HardwareMaterialPalette,
  options?: { length?: number; width?: number; height?: number; tongue?: 'white' | 'blue' | 'black' },
): THREE.Group {
  const g = new THREE.Group();
  const len = options?.length ?? 0.56;
  const w = options?.width ?? 0.46;
  const h = options?.height ?? 0.18;

  const shell = new THREE.Mesh(new THREE.BoxGeometry(len, h, w), mats.usbMetal);
  shell.position.set(len / 2, 0, 0);
  g.add(shell);

  // Dark recess inside tip
  const cavity = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, h * 0.78, w * 0.86),
    mats.matteBlackPlastic,
  );
  cavity.position.set(len - 0.018, 0, 0);
  g.add(cavity);

  // Colored tongue
  const tongueMat =
    options?.tongue === 'blue'
      ? mats.usbBlueTongue
      : options?.tongue === 'black'
        ? mats.usbBlackTongue
        : mats.usbWhiteTongue;
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(len * 0.78, h * 0.34, w * 0.8), tongueMat);
  tongue.position.set(len * 0.56, -h * 0.16, 0);
  g.add(tongue);

  // Two classic USB-A retention holes on top & bottom
  for (const side of [1, -1]) {
    for (const zOff of [-w * 0.24, w * 0.24]) {
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.09), mats.icEpoxy);
      hole.position.set(len * 0.62, side * (h / 2 + 0.002), zOff);
      g.add(hole);
    }
  }

  // Gold contact strips visible near tip
  for (let i = 0; i < 4; i++) {
    const zOff = -w * 0.27 + i * (w * 0.18);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.05), mats.goldMetal);
    pin.position.set(len * 0.72, h * 0.02, zOff);
    g.add(pin);
  }
  return g;
}

/**
 * USB Type-C receptacle (female) or male plug.
 */
export function createUsbCPort(
  mats: HardwareMaterialPalette,
  mode: 'female' | 'male' = 'female',
): THREE.Group {
  const g = new THREE.Group();
  if (mode === 'female') {
    const outer = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.12, 0.34, 0.05, 0.01), mats.usbMetal);
    g.add(outer);
    const slot = new THREE.Mesh(createRoundedBoxGeometry(0.06, 0.075, 0.27, 0.03, 0.005), mats.icEpoxy);
    slot.position.x = 0.07;
    g.add(slot);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.21), mats.usbBlackTongue);
    tongue.position.x = 0.05;
    g.add(tongue);
  } else {
    const shell = new THREE.Mesh(createRoundedBoxGeometry(0.32, 0.1, 0.3, 0.045, 0.01), mats.usbMetal);
    shell.position.x = 0.16;
    g.add(shell);
    const cavity = new THREE.Mesh(createRoundedBoxGeometry(0.05, 0.068, 0.24, 0.03, 0.004), mats.icEpoxy);
    cavity.position.x = 0.305;
    g.add(cavity);
  }
  return g;
}

/**
 * Micro-USB or Mini-USB receptacle port facing +X.
 */
export function createMicroUsbPort(mats: HardwareMaterialPalette, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18 * scale, 0.11 * scale, 0.29 * scale), mats.usbMetal);
  g.add(housing);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.05 * scale, 0.068 * scale, 0.23 * scale), mats.icEpoxy);
  slot.position.x = 0.075 * scale;
  g.add(slot);
  return g;
}

/**
 * Brass SMA / RP-SMA coaxial connector oriented along +X, with optional detachable antenna mast.
 */
export function createSmaConnector(
  mats: HardwareMaterialPalette,
  options?: {
    withAntenna?: boolean;
    antennaLength?: number;
    bendAngle?: number;
    scale?: number;
  },
): THREE.Group {
  const g = new THREE.Group();
  const s = options?.scale ?? 1;

  // Flange base
  const flange = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.24 * s, 0.24 * s), mats.brassMetal);
  flange.position.x = 0.05 * s;
  g.add(flange);

  // Hex nut
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 0.12 * s, 6), mats.brassMetal);
  hex.rotation.z = Math.PI / 2;
  hex.position.x = 0.15 * s;
  g.add(hex);

  // Threaded SMA barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * s, 0.1 * s, 0.28 * s, 16), mats.goldMetal);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.x = 0.32 * s;
  g.add(barrel);

  // Center dielectric & pin
  const ptfe = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * s, 0.065 * s, 0.06 * s, 12), mats.whitePlastic);
  ptfe.rotation.z = Math.PI / 2;
  ptfe.position.x = 0.44 * s;
  g.add(ptfe);

  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 0.09 * s, 8), mats.goldMetal);
  pin.rotation.z = Math.PI / 2;
  pin.position.x = 0.46 * s;
  g.add(pin);

  if (options?.withAntenna) {
    const antLen = (options.antennaLength ?? 2.0) * s;
    const knurl = new THREE.Mesh(new THREE.CylinderGeometry(0.135 * s, 0.135 * s, 0.24 * s, 16), mats.charcoalPlastic);
    knurl.rotation.z = Math.PI / 2;
    knurl.position.x = 0.46 * s;
    g.add(knurl);

    const hingePivot = new THREE.Group();
    hingePivot.position.set(0.64 * s, 0, 0);
    hingePivot.rotation.z = options.bendAngle ?? 0;

    const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.11 * s, 0.22 * s, 14), mats.matteBlackPlastic);
    joint.rotation.x = Math.PI / 2;
    hingePivot.add(joint);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072 * s, 0.105 * s, antLen, 16),
      mats.matteBlackPlastic,
    );
    mast.rotation.z = -Math.PI / 2;
    mast.position.x = antLen / 2 + 0.04 * s;
    hingePivot.add(mast);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.072 * s, 12, 10), mats.matteBlackPlastic);
    cap.position.x = antLen + 0.04 * s;
    hingePivot.add(cap);

    g.add(hingePivot);
  }

  return g;
}

/**
 * Pin header array (male gold pins or female black sockets, optionally shrouded).
 */
export function createPinHeader(
  rows: number,
  cols: number,
  pitch: number,
  mats: HardwareMaterialPalette,
  options?: { female?: boolean; shrouded?: boolean; pinHeight?: number },
): THREE.Group {
  const g = new THREE.Group();
  const totalX = cols * pitch;
  const totalZ = rows * pitch;
  const isFemale = options?.female ?? false;
  const baseH = isFemale ? 0.28 : 0.1;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(totalX + 0.04, baseH, totalZ + 0.04),
    mats.matteBlackPlastic,
  );
  base.position.y = baseH / 2;
  g.add(base);

  if (options?.shrouded) {
    const wallH = 0.26;
    const t = 0.045;
    const wallFront = new THREE.Mesh(new THREE.BoxGeometry(totalX + 0.14, wallH, t), mats.charcoalPlastic);
    wallFront.position.set(0, wallH / 2, totalZ / 2 + 0.05);
    const wallBack = wallFront.clone();
    wallBack.position.z = -(totalZ / 2 + 0.05);
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(t, wallH, totalZ + 0.14), mats.charcoalPlastic);
    wallL.position.set(-(totalX / 2 + 0.05), wallH / 2, 0);
    const wallR = wallL.clone();
    wallR.position.x = totalX / 2 + 0.05;
    g.add(wallFront, wallBack, wallL, wallR);
  }

  const pinH = options?.pinHeight ?? 0.24;
  const pinGeom = isFemale
    ? new THREE.BoxGeometry(pitch * 0.42, 0.02, pitch * 0.42)
    : new THREE.BoxGeometry(pitch * 0.28, pinH, pitch * 0.28);
  const pinMat = isFemale ? mats.icEpoxy : mats.goldMetal;

  const count = rows * cols;
  const inst = new THREE.InstancedMesh(pinGeom, pinMat, count);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = -((cols - 1) * pitch) / 2 + c * pitch;
      const pz = -((rows - 1) * pitch) / 2 + r * pitch;
      dummy.position.set(px, isFemale ? baseH + 0.005 : baseH + pinH / 2 - 0.02, pz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  g.add(inst);

  return g;
}

/**
 * SMD Integrated Circuit chip (QFP/SOIC/BGA) with perimeter leads and crisp silkscreen top.
 */
export function createChipIC(
  width: number,
  height: number,
  depth: number,
  mats: HardwareMaterialPalette,
  options?: {
    leadsPerSide?: number;
    twoSided?: boolean;
    label?: string;
    metallicLid?: boolean;
  },
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = options?.metallicLid ? mats.brushedAluminum : mats.icEpoxy;
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), bodyMat);
  body.position.y = height / 2;
  g.add(body);

  // Pin-1 laser dot
  const dot = new THREE.Mesh(
    new THREE.CylinderGeometry(Math.min(width, depth) * 0.06, Math.min(width, depth) * 0.06, 0.008, 12),
    mats.silverSolder,
  );
  dot.position.set(-width * 0.34, height + 0.004, -depth * 0.34);
  g.add(dot);

  if (options?.label) {
    const tex = createSilkscreenTexture({
      bg: options.metallicLid ? '#b8c1ca' : '#181c22',
      fg: options.metallicLid ? '#1d242c' : '#cfd6de',
      title: options.label,
      width: 256,
      height: 128,
    });
    mats.textures.push(tex);
    const labelMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: options.metallicLid ? 0.32 : 0.48,
      metalness: options.metallicLid ? 0.7 : 0.08,
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.88, depth * 0.88), labelMat);
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = height + 0.005;
    g.add(plate);
  }

  const leads = options?.leadsPerSide ?? 0;
  if (leads > 0) {
    const leadW = (width * 0.82) / Math.max(leads, 1) * 0.45;
    const leadGeomX = new THREE.BoxGeometry(leadW, 0.025, 0.075);
    const leadGeomZ = new THREE.BoxGeometry(0.075, 0.025, leadW);
    for (let i = 0; i < leads; i++) {
      const t = leads === 1 ? 0 : -0.4 + (0.8 * i) / (leads - 1);
      const lx = t * width;
      const lz = t * depth;
      const l1 = new THREE.Mesh(leadGeomX, mats.silverSolder);
      l1.position.set(lx, 0.015, depth / 2 + 0.03);
      const l2 = new THREE.Mesh(leadGeomX, mats.silverSolder);
      l2.position.set(lx, 0.015, -depth / 2 - 0.03);
      g.add(l1, l2);
      if (!options?.twoSided) {
        const l3 = new THREE.Mesh(leadGeomZ, mats.silverSolder);
        l3.position.set(width / 2 + 0.03, 0.015, lz);
        const l4 = new THREE.Mesh(leadGeomZ, mats.silverSolder);
        l4.position.set(-width / 2 - 0.03, 0.015, lz);
        g.add(l3, l4);
      }
    }
  }
  return g;
}

/**
 * Shielded RJ45 Ethernet jack facing +X.
 */
export function createRj45Jack(mats: HardwareMaterialPalette, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.62 * scale, 0.46 * scale, 0.56 * scale), mats.usbMetal);
  housing.position.y = 0.23 * scale;
  g.add(housing);

  const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.3 * scale, 0.42 * scale), mats.icEpoxy);
  cavity.position.set(0.25 * scale, 0.21 * scale, 0);
  g.add(cavity);

  // 8 gold spring pins inside RJ45
  for (let i = 0; i < 8; i++) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.12 * scale, 0.02 * scale, 0.022 * scale), mats.goldMetal);
    pin.position.set(0.24 * scale, 0.31 * scale, (-0.15 + i * 0.043) * scale);
    g.add(pin);
  }

  // Link/activity LEDs on top corners
  const greenLed = createLed(0x22c55e, 0.055 * scale);
  greenLed.position.set(0.305 * scale, 0.41 * scale, -0.2 * scale);
  const amberLed = createLed(0xf59e0b, 0.055 * scale);
  amberLed.position.set(0.305 * scale, 0.41 * scale, 0.2 * scale);
  g.add(greenLed, amberLed);
  return g;
}

export function createTactileButton(
  mats: HardwareMaterialPalette,
  options?: { radius?: number; height?: number; capMaterial?: THREE.Material },
): THREE.Group {
  const g = new THREE.Group();
  const r = options?.radius ?? 0.075;
  const h = options?.height ?? 0.06;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(r * 2.5, h * 0.65, r * 2.5), mats.silverSolder);
  frame.position.y = h * 0.325;
  g.add(frame);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r * 1.05, h, 16),
    options?.capMaterial ?? mats.matteBlackPlastic,
  );
  cap.position.y = h * 0.78;
  g.add(cap);
  return g;
}

export function createLed(colorHex: number, size = 0.06, intensity = 0.75): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: intensity,
    roughness: 0.25,
    metalness: 0.1,
  });
  return new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.55, size * 0.72), mat);
}

export function createMicroSdSlot(mats: HardwareMaterialPalette, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.46 * scale, 0.075 * scale, 0.44 * scale), mats.usbMetal);
  cage.position.y = 0.038 * scale;
  g.add(cage);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.06 * scale, 0.042 * scale, 0.38 * scale), mats.icEpoxy);
  slot.position.set(0.21 * scale, 0.038 * scale, 0);
  g.add(slot);
  return g;
}

export function createSilkscreenDecal(
  width: number,
  depth: number,
  tex: THREE.CanvasTexture,
  mats: HardwareMaterialPalette,
  roughness = 0.42,
): THREE.Mesh {
  mats.textures.push(tex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
