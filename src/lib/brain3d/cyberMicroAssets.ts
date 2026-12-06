import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BRAIN_DISCOVERIES_400,
  BRAIN_REGIONS,
  getDiscoveriesForRegion,
  getDiscoveryById,
  type BrainDiscoveryObject,
  type BrainRegionId,
  type DeepArchitectureType,
  type MicroAssetModelType,
  type ZoomLevel,
} from './discoveryCatalog400';

export interface RegionHitProxy {
  regionId: BrainRegionId;
  proxyMesh: THREE.Mesh;
  worldAnchor: THREE.Vector3;
}

export interface BuiltMicroDiscoveryFleet {
  root: THREE.Group;
  discoverySocketsMesh: THREE.InstancedMesh;
  discoveryHitMesh: THREE.InstancedMesh;
  regionProxies: RegionHitProxy[];
  hitMeshes: THREE.Object3D[];
  getLoadedAssetModuleCount: () => number;
  updateExplorationState: (params: {
    elapsedSec: number;
    dt: number;
    zoomLevel: ZoomLevel;
    activeRegionId: BrainRegionId | null;
    selectedObjectId: string | null;
    hoveredId: string | null;
  }) => void;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

// Reusable scratch transforms (zero per-frame GC allocations)
const _pos = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _color = new THREE.Color();

/**
 * Generates crisp procedural screen CanvasTextures for miniature cybersecurity consoles
 * (Kali terminal, Wireshark packet graph, Burp HTTP interceptor, Forensics hex dump, SOC radar).
 */
function createMiniDisplayTexture(
  variant: 'kali' | 'wireshark' | 'burp' | 'metasploit' | 'forensics' | 'web' | 'soc',
  accentHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070c14';
  ctx.fillRect(0, 0, 256, 160);

  ctx.fillStyle = '#111b29';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 21, 256, 2);

  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = '#e2e8f0';

  if (variant === 'kali') {
    ctx.fillText('kali@neural:~$', 8, 15);
    ctx.fillStyle = '#10b981';
    ctx.font = '11px monospace';
    ctx.fillText('┌──(kali㉿core)-[~]', 10, 44);
    ctx.fillText('└─$ nmap -sV 10.0.4.0/24', 10, 62);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('22/tcp   open  ssh', 10, 84);
    ctx.fillText('443/tcp  open  https', 10, 102);
    ctx.fillText('8443/tcp open  tls-api', 10, 120);
    ctx.fillStyle = '#22d3ee';
    ctx.fillText('ML-KEM-768 READY _', 10, 144);
  } else if (variant === 'wireshark') {
    ctx.fillText('WIRESHARK · PCAP LIVE', 8, 15);
    const colors = ['#1e3a5f', '#14332a', '#2e1f47', '#1e3a5f'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = colors[i];
      ctx.fillRect(8, 30 + i * 20, 240, 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '10px monospace';
      ctx.fillText(`0.00${i + 1}s  TLSv1.3  SYN/ACK  64B`, 14, 42 + i * 20);
    }
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 10; x < 246; x += 8) {
      const y = 136 - Math.abs(Math.sin(x * 0.14)) * 22;
      if (x === 10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (variant === 'burp') {
    ctx.fillText('BURP PROXY · INTERCEPT', 8, 15);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#f97316';
    ctx.fillText('POST /api/v2/auth HTTP/2', 10, 44);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Host: target.internal', 10, 62);
    ctx.fillText('Auth: Bearer eyJhbG...', 10, 80);
    ctx.fillStyle = '#22d3ee';
    ctx.fillText('{"scope":"read","csrf":1}', 10, 106);
    ctx.fillStyle = '#10b981';
    ctx.fillText('HTTP/2 200 OK · INSPECTED', 10, 138);
  } else if (variant === 'metasploit') {
    ctx.fillText('msf6 > VALIDATION CORE', 8, 15);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('msf6 auxiliary(scanner) >', 10, 44);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('[*] Target 10.10.8.14', 10, 68);
    ctx.fillText('[+] Service verified', 10, 90);
    ctx.fillStyle = '#10b981';
    ctx.fillText('[*] Audit log signed', 10, 114);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Session: sandbox-01', 10, 138);
  } else if (variant === 'forensics') {
    ctx.fillText('HEX · MEMORY EVIDENCE', 8, 15);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#d946ef';
    ctx.fillText('0000: 7F 45 4C 46 02 01 01', 10, 44);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('0010: 00 3E 00 01 00 00 00', 10, 64);
    ctx.fillText('0020: 40 00 00 00 00 00 00', 10, 84);
    ctx.fillStyle = '#22d3ee';
    ctx.fillText('SHA256: 9f4c...e8a1 OK', 10, 114);
    ctx.fillStyle = '#10b981';
    ctx.fillText('WRITE-BLOCKER: ACTIVE', 10, 138);
  } else if (variant === 'web') {
    ctx.fillText('WAF · CSP / SQLI GUARD', 8, 15);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#22d3ee';
    ctx.fillText('PARAM BIND: $1, $2 [SAFE]', 10, 48);
    ctx.fillStyle = '#10b981';
    ctx.fillText('CSP: default-src self', 10, 74);
    ctx.fillStyle = '#f97316';
    ctx.fillText('BLOCKED: <script> probe', 10, 102);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('JWT VERIFY: RS256 PASS', 10, 132);
  } else {
    ctx.fillText('SOC · SIEM TELEMETRY', 8, 15);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
    ctx.lineWidth = 1.5;
    for (const r of [16, 32, 48]) {
      ctx.beginPath();
      ctx.arc(128, 92, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(128, 92);
    ctx.lineTo(166, 62);
    ctx.stroke();
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(142, 74, 5, 5);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(102, 102, 5, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

interface AssetMaterials {
  darkChassis: THREE.MeshStandardMaterial;
  brushedMetal: THREE.MeshStandardMaterial;
  goldPin: THREE.MeshStandardMaterial;
  siliconWafer: THREE.MeshStandardMaterial;
  glassDome: THREE.MeshPhysicalMaterial;
  displayMaterials: Record<'kali' | 'wireshark' | 'burp' | 'metasploit' | 'forensics' | 'web' | 'soc', THREE.MeshBasicMaterial>;
  accentCache: Map<string, THREE.MeshStandardMaterial>;
  registerGeom: <T extends THREE.BufferGeometry>(g: T) => T;
  registerMat: <T extends THREE.Material>(m: T) => T;
}

function getAccentMat(lib: AssetMaterials, hex: string): THREE.MeshStandardMaterial {
  let mat = lib.accentCache.get(hex);
  if (!mat) {
    mat = lib.registerMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        emissive: new THREE.Color(hex),
        emissiveIntensity: 1.05,
        roughness: 0.22,
        metalness: 0.55,
      }),
    );
    lib.accentCache.set(hex, mat);
  }
  return mat;
}

/**
 * Builds a composite 5–12 part procedural 3D hardware model for any of the 18 MicroAssetModelTypes.
 * Marks rotating sub-parts with `userData.spinAxis` for smooth continuous micro-animations.
 */
function buildMicroAssetModel(
  modelType: MicroAssetModelType,
  accentHex: string,
  lib: AssetMaterials,
): THREE.Group {
  const g = new THREE.Group();
  const accentMat = getAccentMat(lib, accentHex);

  // Precision hexagonal PCB socket pedestal (seated flush on cortex surface)
  const baseGeom = lib.registerGeom(new THREE.CylinderGeometry(0.068, 0.082, 0.018, 8));
  const baseMesh = new THREE.Mesh(baseGeom, lib.darkChassis);
  baseMesh.position.y = 0.009;
  g.add(baseMesh);

  const collarGeom = lib.registerGeom(new THREE.TorusGeometry(0.072, 0.006, 6, 20));
  const collarMesh = new THREE.Mesh(collarGeom, accentMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = 0.019;
  g.add(collarMesh);

  switch (modelType) {
    case 'kali-terminal': {
      const deck = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.122, 0.014, 0.086)), lib.darkChassis);
      deck.position.set(0, 0.027, 0.006);
      g.add(deck);

      const kb = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.102, 0.005, 0.054)), lib.brushedMetal);
      kb.position.set(0, 0.035, 0.012);
      g.add(kb);

      const hinge = new THREE.Mesh(lib.registerGeom(new THREE.CylinderGeometry(0.006, 0.006, 0.104, 8)), lib.brushedMetal);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(0, 0.036, -0.036);
      g.add(hinge);

      const lidGroup = new THREE.Group();
      lidGroup.position.set(0, 0.036, -0.036);
      lidGroup.rotation.x = -0.26;
      const lid = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.122, 0.082, 0.009)), lib.darkChassis);
      lid.position.set(0, 0.041, 0);
      lidGroup.add(lid);

      const screen = new THREE.Mesh(
        lib.registerGeom(new THREE.PlaneGeometry(0.110, 0.068)),
        lib.displayMaterials.kali,
      );
      screen.position.set(0, 0.041, 0.0055);
      lidGroup.add(screen);
      g.add(lidGroup);
      break;
    }

    case 'linux-kernel-rack':
    case 'ir-command-rack': {
      const frame = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.092, 0.136, 0.08)), lib.darkChassis);
      frame.position.y = 0.086;
      g.add(frame);

      const bladeGeom = lib.registerGeom(new THREE.BoxGeometry(0.08, 0.016, 0.084));
      const ledGeom = lib.registerGeom(new THREE.BoxGeometry(0.014, 0.005, 0.005));
      for (let i = 0; i < 4; i++) {
        const y = 0.044 + i * 0.028;
        const blade = new THREE.Mesh(bladeGeom, lib.brushedMetal);
        blade.position.set(0, y, 0.002);
        g.add(blade);
        const led = new THREE.Mesh(ledGeom, accentMat);
        led.position.set(0.024, y, 0.045);
        g.add(led);
      }

      const cap = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.098, 0.009, 0.086)), lib.brushedMetal);
      cap.position.y = 0.158;
      g.add(cap);
      break;
    }

    case 'nmap-scanner': {
      const pod = new THREE.Mesh(lib.registerGeom(new THREE.CylinderGeometry(0.04, 0.05, 0.036, 12)), lib.darkChassis);
      pod.position.y = 0.038;
      g.add(pod);

      const mast = new THREE.Mesh(lib.registerGeom(new THREE.CylinderGeometry(0.01, 0.013, 0.046, 10)), lib.brushedMetal);
      mast.position.y = 0.075;
      g.add(mast);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(0, 0.106, 0);
      rotorGroup.userData.spinAxis = 'y';

      const dishGeom = lib.registerGeom(
        new THREE.SphereGeometry(0.058, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
      );
      const dish = new THREE.Mesh(dishGeom, lib.brushedMetal);
      dish.rotation.x = Math.PI * 0.72;
      rotorGroup.add(dish);

      const emitter = new THREE.Mesh(lib.registerGeom(new THREE.OctahedronGeometry(0.015, 0)), accentMat);
      emitter.position.set(0, 0.012, 0.024);
      rotorGroup.add(emitter);

      const scanRing = new THREE.Mesh(lib.registerGeom(new THREE.TorusGeometry(0.054, 0.0045, 6, 20)), accentMat);
      scanRing.position.set(0, 0.008, 0.018);
      scanRing.rotation.x = Math.PI * 0.28;
      rotorGroup.add(scanRing);
      g.add(rotorGroup);
      break;
    }

    case 'wireshark-analyzer':
    case 'burp-proxy':
    case 'metasploit-console':
    case 'web-gateway': {
      const variant =
        modelType === 'wireshark-analyzer'
          ? 'wireshark'
          : modelType === 'burp-proxy'
            ? 'burp'
            : modelType === 'metasploit-console'
              ? 'metasploit'
              : 'web';

      const body = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.118, 0.084, 0.034)), lib.darkChassis);
      body.position.set(0, 0.070, 0);
      body.rotation.x = -0.16;
      g.add(body);

      const screen = new THREE.Mesh(
        lib.registerGeom(new THREE.PlaneGeometry(0.106, 0.068)),
        lib.displayMaterials[variant],
      );
      screen.position.set(0, 0.072, 0.0185);
      screen.rotation.x = -0.16;
      g.add(screen);

      const finGeom = lib.registerGeom(new THREE.BoxGeometry(0.013, 0.076, 0.044));
      const leftFin = new THREE.Mesh(finGeom, lib.brushedMetal);
      leftFin.position.set(-0.064, 0.068, 0);
      const rightFin = new THREE.Mesh(finGeom, lib.brushedMetal);
      rightFin.position.set(0.064, 0.068, 0);
      g.add(leftFin, rightFin);

      const bar = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.096, 0.009, 0.009)), accentMat);
      bar.position.set(0, 0.118, -0.004);
      g.add(bar);
      break;
    }

    case 'router-switch': {
      const chassis = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.132, 0.034, 0.082)), lib.darkChassis);
      chassis.position.y = 0.039;
      g.add(chassis);

      const plate = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.122, 0.019, 0.006)), lib.brushedMetal);
      plate.position.set(0, 0.039, 0.042);
      g.add(plate);

      const portGeom = lib.registerGeom(new THREE.BoxGeometry(0.011, 0.0085, 0.007));
      for (let i = -2; i <= 2; i++) {
        const port = new THREE.Mesh(portGeom, i % 2 === 0 ? accentMat : lib.goldPin);
        port.position.set(i * 0.021, 0.039, 0.046);
        g.add(port);
      }

      const antGeom = lib.registerGeom(new THREE.CylinderGeometry(0.0045, 0.006, 0.09, 8));
      const antL = new THREE.Mesh(antGeom, lib.brushedMetal);
      antL.position.set(-0.048, 0.095, -0.028);
      antL.rotation.z = 0.14;
      const antR = new THREE.Mesh(antGeom, lib.brushedMetal);
      antR.position.set(0.048, 0.095, -0.028);
      antR.rotation.z = -0.14;
      g.add(antL, antR);

      const tipGeom = lib.registerGeom(new THREE.SphereGeometry(0.0075, 8, 8));
      const tipL = new THREE.Mesh(tipGeom, accentMat);
      tipL.position.set(-0.054, 0.140, -0.028);
      const tipR = new THREE.Mesh(tipGeom, accentMat);
      tipR.position.set(0.054, 0.140, -0.028);
      g.add(tipL, tipR);
      break;
    }

    case 'firewall': {
      const core = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.116, 0.098, 0.038)), lib.darkChassis);
      core.position.y = 0.070;
      g.add(core);

      const brickGeom = lib.registerGeom(new THREE.BoxGeometry(0.048, 0.019, 0.013));
      for (let row = 0; row < 3; row++) {
        const offset = row % 2 === 0 ? -0.026 : 0.026;
        const b1 = new THREE.Mesh(brickGeom, lib.brushedMetal);
        b1.position.set(offset, 0.044 + row * 0.026, 0.023);
        const b2 = new THREE.Mesh(brickGeom, lib.brushedMetal);
        b2.position.set(-offset, 0.044 + row * 0.026, 0.023);
        g.add(b1, b2);
      }

      const slitGeom = lib.registerGeom(new THREE.BoxGeometry(0.12, 0.008, 0.042));
      const slit1 = new THREE.Mesh(slitGeom, accentMat);
      slit1.position.y = 0.057;
      const slit2 = new THREE.Mesh(slitGeom, accentMat);
      slit2.position.y = 0.083;
      g.add(slit1, slit2);
      break;
    }

    case 'packet-viz': {
      const stackGroup = new THREE.Group();
      stackGroup.userData.spinAxis = 'y';
      const layerColors = ['#1d4ed8', '#2563eb', '#0ea5e9', '#22d3ee'];
      for (let i = 0; i < 4; i++) {
        const s = 0.098 - i * 0.016;
        const slab = new THREE.Mesh(
          lib.registerGeom(new THREE.BoxGeometry(s, 0.014, s)),
          getAccentMat(lib, layerColors[i]),
        );
        slab.position.y = 0.034 + i * 0.024;
        slab.rotation.y = i * 0.24;
        stackGroup.add(slab);
      }
      const payload = new THREE.Mesh(lib.registerGeom(new THREE.OctahedronGeometry(0.022, 0)), lib.goldPin);
      payload.position.y = 0.136;
      stackGroup.add(payload);
      g.add(stackGroup);
      break;
    }

    case 'crypto-lock':
    case 'api-auth-vault': {
      const lockBody = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.092, 0.076, 0.04)), lib.darkChassis);
      lockBody.position.y = 0.058;
      g.add(lockBody);

      const trim = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.098, 0.015, 0.044)), lib.brushedMetal);
      trim.position.y = 0.088;
      g.add(trim);

      const shackle = new THREE.Mesh(
        lib.registerGeom(new THREE.TorusGeometry(0.029, 0.0085, 8, 20, Math.PI)),
        lib.brushedMetal,
      );
      shackle.position.y = 0.096;
      g.add(shackle);

      const keyHole = new THREE.Mesh(lib.registerGeom(new THREE.CylinderGeometry(0.012, 0.012, 0.046, 12)), accentMat);
      keyHole.rotation.x = Math.PI / 2;
      keyHole.position.y = 0.056;
      g.add(keyHole);

      const cipherRing = new THREE.Mesh(lib.registerGeom(new THREE.TorusGeometry(0.062, 0.0045, 6, 24)), accentMat);
      cipherRing.position.y = 0.070;
      cipherRing.userData.spinAxis = 'y';
      g.add(cipherRing);
      break;
    }

    case 'security-key': {
      const usb = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.034, 0.036, 0.013)), lib.brushedMetal);
      usb.position.y = 0.037;
      g.add(usb);

      const fob = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.058, 0.084, 0.019)), lib.darkChassis);
      fob.position.y = 0.094;
      g.add(fob);

      const touchRing = new THREE.Mesh(lib.registerGeom(new THREE.TorusGeometry(0.018, 0.0045, 8, 20)), lib.goldPin);
      touchRing.position.set(0, 0.096, 0.011);
      g.add(touchRing);

      const coreLed = new THREE.Mesh(lib.registerGeom(new THREE.CylinderGeometry(0.009, 0.009, 0.024, 10)), accentMat);
      coreLed.rotation.x = Math.PI / 2;
      coreLed.position.set(0, 0.096, 0);
      g.add(coreLed);

      const loop = new THREE.Mesh(lib.registerGeom(new THREE.TorusGeometry(0.014, 0.0038, 6, 16)), lib.brushedMetal);
      loop.position.set(0, 0.146, 0);
      g.add(loop);
      break;
    }

    case 'microchip-pqc': {
      const pkg = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.096, 0.024, 0.096)), lib.darkChassis);
      pkg.position.y = 0.044;
      g.add(pkg);

      const die = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.056, 0.013, 0.056)), accentMat);
      die.position.y = 0.062;
      g.add(die);

      const gridGeom = lib.registerGeom(new THREE.BoxGeometry(0.066, 0.004, 0.006));
      const g1 = new THREE.Mesh(gridGeom, lib.goldPin);
      g1.position.y = 0.070;
      const g2 = new THREE.Mesh(gridGeom, lib.goldPin);
      g2.position.y = 0.070;
      g2.rotation.y = Math.PI / 2;
      g.add(g1, g2);

      const pinGeom = lib.registerGeom(new THREE.BoxGeometry(0.007, 0.012, 0.016));
      for (let i = -2; i <= 2; i++) {
        const pinF = new THREE.Mesh(pinGeom, lib.goldPin);
        pinF.position.set(i * 0.018, 0.038, 0.054);
        const pinB = new THREE.Mesh(pinGeom, lib.goldPin);
        pinB.position.set(i * 0.018, 0.038, -0.054);
        g.add(pinF, pinB);
      }
      break;
    }

    case 'forensics-station': {
      const dock = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.122, 0.024, 0.068)), lib.darkChassis);
      dock.position.y = 0.033;
      g.add(dock);

      const drive = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.046, 0.018, 0.056)), lib.brushedMetal);
      drive.position.set(0.029, 0.050, 0.008);
      g.add(drive);

      const mon = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.102, 0.072, 0.011)), lib.darkChassis);
      mon.position.set(-0.012, 0.085, -0.016);
      g.add(mon);

      const scr = new THREE.Mesh(
        lib.registerGeom(new THREE.PlaneGeometry(0.092, 0.060)),
        lib.displayMaterials.forensics,
      );
      scr.position.set(-0.012, 0.085, -0.0095);
      g.add(scr);

      const led = new THREE.Mesh(lib.registerGeom(new THREE.BoxGeometry(0.015, 0.006, 0.006)), accentMat);
      led.position.set(0.029, 0.050, 0.038);
      g.add(led);
      break;
    }

    case 'malware-sandbox': {
      const ringGeom = lib.registerGeom(new THREE.CylinderGeometry(0.058, 0.062, 0.016, 6));
      const botRing = new THREE.Mesh(ringGeom, lib.brushedMetal);
      botRing.position.y = 0.028;
      const topRing = new THREE.Mesh(ringGeom, lib.brushedMetal);
      topRing.position.y = 0.128;
      g.add(botRing, topRing);

      const chamber = new THREE.Mesh(lib.registerGeom(new THREE.CylinderGeometry(0.052, 0.052, 0.088, 6)), lib.glassDome);
      chamber.position.y = 0.078;
      chamber.renderOrder = 3;
      g.add(chamber);

      const specimen = new THREE.Mesh(lib.registerGeom(new THREE.IcosahedronGeometry(0.024, 0)), accentMat);
      specimen.position.y = 0.078;
      specimen.userData.spinAxis = 'xy';
      g.add(specimen);

      const strutGeom = lib.registerGeom(new THREE.CylinderGeometry(0.0045, 0.0045, 0.098, 6));
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        const strut = new THREE.Mesh(strutGeom, lib.darkChassis);
        strut.position.set(Math.cos(a) * 0.056, 0.078, Math.sin(a) * 0.056);
        g.add(strut);
      }
      break;
    }

    case 'soc-shield': {
      const shieldShape = new THREE.Shape();
      shieldShape.moveTo(0, 0.066);
      shieldShape.lineTo(0.052, 0.046);
      shieldShape.lineTo(0.046, -0.016);
      shieldShape.quadraticCurveTo(0.026, -0.056, 0, -0.070);
      shieldShape.quadraticCurveTo(-0.026, -0.056, -0.046, -0.016);
      shieldShape.lineTo(-0.052, 0.046);
      shieldShape.closePath();

      const shieldGeom = lib.registerGeom(
        new THREE.ExtrudeGeometry(shieldShape, {
          depth: 0.015,
          bevelEnabled: true,
          bevelThickness: 0.004,
          bevelSize: 0.004,
          bevelSegments: 2,
        }),
      );
      const shieldMesh = new THREE.Mesh(shieldGeom, lib.darkChassis);
      shieldMesh.position.set(0, 0.090, -0.007);
      g.add(shieldMesh);

      const radar = new THREE.Mesh(
        lib.registerGeom(new THREE.PlaneGeometry(0.060, 0.040)),
        lib.displayMaterials.soc,
      );
      radar.position.set(0, 0.094, 0.0145);
      g.add(radar);

      const halo = new THREE.Mesh(lib.registerGeom(new THREE.TorusGeometry(0.066, 0.0045, 6, 24)), accentMat);
      halo.position.set(0, 0.090, 0);
      halo.userData.spinAxis = 'y';
      g.add(halo);
      break;
    }
  }

  return g;
}

/**
 * LEVEL 4 — EXPLODED INTERNAL COMPONENT ARCHITECTURE (7 distinct multi-part cutaway assemblies)
 * Mounted dynamically above the selected discovery when zooming into Level 4+.
 */
function buildLevel4InternalAssembly(
  deepType: DeepArchitectureType,
  accentHex: string,
  secondaryHex: string,
  lib: AssetMaterials,
): { group: THREE.Group; disposables: THREE.BufferGeometry[] } {
  const group = new THREE.Group();
  group.name = `Level4Internal_${deepType}`;
  group.scale.setScalar(1.26);
  const localGeoms: THREE.BufferGeometry[] = [];
  const reg = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeoms.push(g);
    return g;
  };

  const accentMat = getAccentMat(lib, accentHex);
  const secMat = getAccentMat(lib, secondaryHex);

  // Exploded floating PCB diagnostic ring frame
  const outerRing = new THREE.Mesh(reg(new THREE.TorusGeometry(0.145, 0.0048, 8, 36)), accentMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.21;
  outerRing.userData.spinAxis = 'z';
  group.add(outerRing);

  const innerRing = new THREE.Mesh(reg(new THREE.TorusGeometry(0.112, 0.0032, 6, 30)), lib.goldPin);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.255;
  innerRing.userData.spinAxis = 'z-rev';
  group.add(innerRing);

  // 4 vertical gold data bus pillars lifting the exploded internal layers cleanly above the L3 chassis
  const busGeom = reg(new THREE.CylinderGeometry(0.0028, 0.0028, 0.14, 6));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const bus = new THREE.Mesh(busGeom, lib.goldPin);
    bus.position.set(Math.cos(a) * 0.088, 0.21, Math.sin(a) * 0.088);
    group.add(bus);
  }

  if (deepType === 'linux-kernel-tree') {
    // Ring-0 Kernel core + hierarchical VFS/namespace branch nodes
    const core = new THREE.Mesh(reg(new THREE.OctahedronGeometry(0.036, 1)), accentMat);
    core.position.y = 0.24;
    core.userData.spinAxis = 'y';
    group.add(core);

    const nodeGeom = reg(new THREE.BoxGeometry(0.024, 0.016, 0.024));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const n = new THREE.Mesh(nodeGeom, i % 2 === 0 ? lib.brushedMetal : secMat);
      n.position.set(Math.cos(a) * 0.095, 0.28 + (i % 2) * 0.025, Math.sin(a) * 0.095);
      group.add(n);
    }
  } else if (deepType === 'packet-highway' || deepType === 'firewall-gate') {
    // Multi-lane switching backplane + packet inspection gates + moving data cubes
    const railGeom = reg(new THREE.BoxGeometry(0.19, 0.006, 0.012));
    for (let lane = -1; lane <= 1; lane++) {
      const rail = new THREE.Mesh(railGeom, lib.brushedMetal);
      rail.position.set(0, 0.225, lane * 0.038);
      group.add(rail);
    }
    const gateGeom = reg(new THREE.TorusGeometry(0.052, 0.006, 8, 20));
    const gate = new THREE.Mesh(gateGeom, accentMat);
    gate.position.set(0, 0.25, 0);
    gate.rotation.y = Math.PI / 2;
    group.add(gate);

    const pktGeom = reg(new THREE.BoxGeometry(0.018, 0.014, 0.014));
    for (let i = 0; i < 6; i++) {
      const pkt = new THREE.Mesh(pktGeom, i % 2 === 0 ? accentMat : secMat);
      pkt.position.set(-0.08 + i * 0.032, 0.244, ((i % 3) - 1) * 0.038);
      pkt.userData.packetLane = ((i % 3) - 1) * 0.038;
      pkt.userData.packetPhase = i * 0.17;
      group.add(pkt);
    }
  } else if (deepType === 'crypto-lattice') {
    // 3D Post-Quantum Module-LWE Lattice Matrix + interlocking cipher rings
    const latticeGroup = new THREE.Group();
    latticeGroup.position.y = 0.255;
    latticeGroup.userData.spinAxis = 'y';

    const ptGeom = reg(new THREE.OctahedronGeometry(0.011, 0));
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (Math.abs(x) + Math.abs(y) + Math.abs(z) === 0) continue;
          const pt = new THREE.Mesh(ptGeom, (x + y + z) % 2 === 0 ? accentMat : lib.goldPin);
          pt.position.set(x * 0.038, y * 0.032, z * 0.038);
          latticeGroup.add(pt);
        }
      }
    }
    const gyro = new THREE.Mesh(reg(new THREE.TorusGeometry(0.085, 0.004, 6, 24)), secMat);
    gyro.rotation.x = Math.PI / 3;
    latticeGroup.add(gyro);
    group.add(latticeGroup);
  } else if (deepType === 'forensics-platter') {
    // Exploded magnetic/NVMe forensic disk platter stack + actuator read head
    const platterGeom = reg(new THREE.CylinderGeometry(0.078, 0.078, 0.005, 28));
    for (let i = 0; i < 3; i++) {
      const platter = new THREE.Mesh(platterGeom, i === 1 ? accentMat : lib.brushedMetal);
      platter.position.y = 0.205 + i * 0.034;
      platter.userData.spinAxis = 'y';
      group.add(platter);
    }
    const arm = new THREE.Mesh(reg(new THREE.BoxGeometry(0.095, 0.007, 0.014)), lib.goldPin);
    arm.position.set(0.048, 0.246, 0.032);
    arm.rotation.y = -0.45;
    group.add(arm);
  } else {
    // Recon Radar / SOC SIEM Telemetry Matrix
    const matrixGroup = new THREE.Group();
    matrixGroup.position.y = 0.245;
    matrixGroup.userData.spinAxis = 'y';

    const ringA = new THREE.Mesh(reg(new THREE.TorusGeometry(0.082, 0.004, 6, 24)), accentMat);
    ringA.rotation.x = Math.PI / 2;
    const ringB = new THREE.Mesh(reg(new THREE.TorusGeometry(0.052, 0.004, 6, 20)), secMat);
    ringB.rotation.x = Math.PI / 2;
    ringB.position.y = 0.025;
    const sweep = new THREE.Mesh(reg(new THREE.BoxGeometry(0.085, 0.005, 0.005)), lib.goldPin);
    sweep.position.set(0.042, 0.012, 0);
    const core = new THREE.Mesh(reg(new THREE.IcosahedronGeometry(0.026, 0)), accentMat);
    core.position.y = 0.032;
    matrixGroup.add(ringA, ringB, sweep, core);
    group.add(matrixGroup);
  }

  return { group, disposables: localGeoms };
}

/**
 * LEVEL 5 — MICROSCOPIC SILICON DIE & NANO-CIRCUITRY EXPLORATION
 * Reveals an ultra-detailed silicon wafer die with 64 logic gate cells, layered gold nano-traces,
 * micro-vias, and 36 live animated signal packets racing across the die!
 */
function buildLevel5MicroscopicSiliconDie(
  accentHex: string,
  secondaryHex: string,
  lib: AssetMaterials,
): {
  group: THREE.Group;
  signalPackets: THREE.InstancedMesh;
  updateSignals: (elapsedSec: number) => void;
  disposables: THREE.BufferGeometry[];
} {
  const group = new THREE.Group();
  group.name = 'Level5MicroscopicSiliconDie';
  group.position.y = 0.37;
  group.scale.setScalar(1.48);
  group.rotation.x = 0.22;
  const localGeoms: THREE.BufferGeometry[] = [];
  const reg = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeoms.push(g);
    return g;
  };

  const accentMat = getAccentMat(lib, accentHex);
  const secMat = getAccentMat(lib, secondaryHex);

  // Dark mirror silicon substrate wafer + beveled gold perimeter bond-wire frame
  const wafer = new THREE.Mesh(reg(new THREE.BoxGeometry(0.18, 0.012, 0.18)), lib.siliconWafer);
  group.add(wafer);

  const frameGeom = reg(new THREE.BoxGeometry(0.194, 0.006, 0.008));
  for (let side = 0; side < 4; side++) {
    const bar = new THREE.Mesh(frameGeom, lib.goldPin);
    if (side < 2) {
      bar.position.set(0, 0.005, side === 0 ? 0.094 : -0.094);
    } else {
      bar.rotation.y = Math.PI / 2;
      bar.position.set(side === 2 ? 0.094 : -0.094, 0.005, 0);
    }
    group.add(bar);
  }

  // 8x8 = 64 Instanced Logic Gate Cells etched onto the silicon die
  const gateGeom = reg(new THREE.BoxGeometry(0.013, 0.007, 0.013));
  const gatesMesh = new THREE.InstancedMesh(gateGeom, accentMat, 64);
  let gi = 0;
  for (let gx = 0; gx < 8; gx++) {
    for (let gz = 0; gz < 8; gz++) {
      _pos.set(-0.07 + gx * 0.02, 0.009, -0.07 + gz * 0.02);
      _quat.identity();
      _scale.set(1, 0.7 + ((gx + gz) % 3) * 0.35, 1);
      _mat4.compose(_pos, _quat, _scale);
      gatesMesh.setMatrixAt(gi, _mat4);
      gi++;
    }
  }
  gatesMesh.instanceMatrix.needsUpdate = true;
  group.add(gatesMesh);

  // 16 Intersecting Gold Nano-Traces (8 X-bus + 8 Z-bus)
  const nanoTraceGeom = reg(new THREE.BoxGeometry(0.168, 0.0028, 0.0028));
  const tracesMesh = new THREE.InstancedMesh(nanoTraceGeom, lib.goldPin, 16);
  for (let i = 0; i < 8; i++) {
    const offset = -0.07 + i * 0.02;
    _pos.set(0, 0.0072, offset);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    tracesMesh.setMatrixAt(i, _mat4);

    _pos.set(offset, 0.0086, 0);
    _quat.setFromAxisAngle(_up, Math.PI / 2);
    _mat4.compose(_pos, _quat, _scale);
    tracesMesh.setMatrixAt(8 + i, _mat4);
  }
  tracesMesh.instanceMatrix.needsUpdate = true;
  group.add(tracesMesh);

  // 36 Live High-Speed Signal Packets racing across the microscopic nano-traces
  const sigCount = 36;
  const sigGeom = reg(new THREE.SphereGeometry(0.0048, 6, 6));
  const signalPackets = new THREE.InstancedMesh(sigGeom, secMat, sigCount);
  group.add(signalPackets);

  const updateSignals = (elapsedSec: number) => {
    for (let i = 0; i < sigCount; i++) {
      const isXBus = i < 18;
      const lane = -0.07 + (i % 8) * 0.02;
      const speed = 0.55 + (i % 5) * 0.14;
      const dir = i % 2 === 0 ? 1 : -1;
      const t = ((elapsedSec * speed * dir + i * 0.13) % 1 + 1) % 1;
      const coord = -0.08 + t * 0.16;
      _pos.set(isXBus ? coord : lane, 0.0145, isXBus ? lane : coord);
      _quat.identity();
      _scale.setScalar(0.8 + 0.45 * Math.sin(elapsedSec * 7 + i));
      _mat4.compose(_pos, _quat, _scale);
      signalPackets.setMatrixAt(i, _mat4);
    }
    signalPackets.instanceMatrix.needsUpdate = true;
  };
  updateSignals(0);

  return { group, signalPackets, updateSignals, disposables: localGeoms };
}

/**
 * Creates a composite merged BufferGeometry for the 400 instanced discovery PCB sockets
 * so all 400 interactive discovery points look rich, crisp, and distinct right on the brain surface.
 */
function createDiscoverySocketGeometry(): THREE.BufferGeometry {
  const rawParts: THREE.BufferGeometry[] = [];
  const socketBase = new THREE.CylinderGeometry(0.024, 0.030, 0.009, 6);
  socketBase.translate(0, 0.0045, 0);
  rawParts.push(socketBase);

  const jewel = new THREE.OctahedronGeometry(0.015, 0);
  jewel.translate(0, 0.018, 0);
  rawParts.push(jewel);

  const normalized = rawParts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    p.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((p) => p.dispose());
  if (!merged) {
    throw new Error('Failed to merge discovery socket geometry');
  }
  return merged;
}

/**
 * Assembles ALL 400 interactive cybersecurity discovery points (instanced sockets + O(1) instanced
 * raycast hit-proxies), 7 region hit proxies, and a dynamic lazy-loading stage that mounts rich
 * Level 3 composite hardware models, Level 4 exploded internal subsystems, and Level 5 microscopic
 * silicon dies on demand and cleanly unloads them when zooming away.
 */
export function buildMicroDiscoveryFleet(options: {
  maxAnisotropy: number;
  isSoftwareGl: boolean;
}): BuiltMicroDiscoveryFleet {
  const { maxAnisotropy, isSoftwareGl } = options;
  const root = new THREE.Group();
  root.name = 'CyberDiscoveryFleet400Root';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const registerTex = (tex: THREE.CanvasTexture) => {
    textures.push(tex);
    return tex;
  };
  const displayMaterials = {
    kali: new THREE.MeshBasicMaterial({ map: registerTex(createMiniDisplayTexture('kali', '#10b981', maxAnisotropy)) }),
    wireshark: new THREE.MeshBasicMaterial({ map: registerTex(createMiniDisplayTexture('wireshark', '#22d3ee', maxAnisotropy)) }),
    burp: new THREE.MeshBasicMaterial({ map: registerTex(createMiniDisplayTexture('burp', '#f97316', maxAnisotropy)) }),
    metasploit: new THREE.MeshBasicMaterial({ map: registerTex(createMiniDisplayTexture('metasploit', '#38bdf8', maxAnisotropy)) }),
    forensics: new THREE.MeshBasicMaterial({ map: registerTex(createMiniDisplayTexture('forensics', '#d946ef', maxAnisotropy)) }),
    web: new THREE.MeshBasicMaterial({ map: registerTex(createMiniDisplayTexture('web', '#06b6d4', maxAnisotropy)) }),
    soc: new THREE.MeshBasicMaterial({ map: registerTex(createMiniDisplayTexture('soc', '#f97316', maxAnisotropy)) }),
  };
  Object.values(displayMaterials).forEach((m) => materials.push(m));

  const lib: AssetMaterials = {
    darkChassis: new THREE.MeshStandardMaterial({
      color: 0x15202e,
      roughness: 0.46,
      metalness: 0.56,
    }),
    brushedMetal: new THREE.MeshStandardMaterial({
      color: 0xb6c4d6,
      roughness: 0.22,
      metalness: 0.9,
    }),
    goldPin: new THREE.MeshStandardMaterial({
      color: 0xe5be4a,
      roughness: 0.22,
      metalness: 0.94,
    }),
    siliconWafer: new THREE.MeshStandardMaterial({
      color: 0x0d1522,
      roughness: 0.16,
      metalness: 0.85,
      envMapIntensity: 1.4,
    }),
    glassDome: new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.36 : 0.44,
      depthWrite: false,
      clearcoat: 1.0,
    }),
    displayMaterials,
    accentCache: new Map(),
    registerGeom: (g) => {
      geometries.push(g);
      return g;
    },
    registerMat: (m) => {
      materials.push(m);
      return m;
    },
  };
  materials.push(lib.darkChassis, lib.brushedMetal, lib.goldPin, lib.siliconWafer, lib.glassDome);

  // -------------------------------------------------------------------------
  // 1. ALL 400 INSTANCED DISCOVERY SOCKETS + O(1) INSTANCED RAYCAST HIT PROXIES
  // -------------------------------------------------------------------------
  const total400 = BRAIN_DISCOVERIES_400.length; // 400
  const socketGeom = lib.registerGeom(createDiscoverySocketGeometry());
  const socketMat = lib.registerMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.38,
      roughness: 0.26,
      metalness: 0.8,
      envMapIntensity: 1.05,
    }),
  );

  const discoverySocketsMesh = new THREE.InstancedMesh(socketGeom, socketMat, total400);
  discoverySocketsMesh.name = 'DiscoverySockets_400';
  discoverySocketsMesh.frustumCulled = false;

  const hitSphereGeom = lib.registerGeom(new THREE.SphereGeometry(0.068, 8, 8));
  const invisibleHitMat = lib.registerMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  const discoveryHitMesh = new THREE.InstancedMesh(hitSphereGeom, invisibleHitMat, total400);
  discoveryHitMesh.name = 'DiscoveryHitProxies_400';
  discoveryHitMesh.layers.set(1);
  discoveryHitMesh.userData = { kind: 'discovery-instanced' };
  discoveryHitMesh.frustumCulled = false;

  for (let i = 0; i < total400; i++) {
    const spec = BRAIN_DISCOVERIES_400[i];
    _pos.set(spec.anchor.x, spec.anchor.y, spec.anchor.z);
    _normal.set(spec.normal.x, spec.normal.y, spec.normal.z).normalize();
    _quat.setFromUnitVectors(_up, _normal);

    const baseScale = spec.featured ? 0.96 : 0.66;
    _scale.setScalar(baseScale);
    _mat4.compose(_pos, _quat, _scale);
    discoverySocketsMesh.setMatrixAt(i, _mat4);

    _color.set(spec.accentHex);
    if (spec.featured) _color.lerp(new THREE.Color('#cbd5e1'), 0.16);
    discoverySocketsMesh.setColorAt(i, _color);

    _pos.addScaledVector(_normal, 0.032);
    _scale.setScalar(spec.featured ? 1.3 : 1.0);
    _mat4.compose(_pos, _quat, _scale);
    discoveryHitMesh.setMatrixAt(i, _mat4);
  }
  discoverySocketsMesh.instanceMatrix.needsUpdate = true;
  if (discoverySocketsMesh.instanceColor) discoverySocketsMesh.instanceColor.needsUpdate = true;
  discoveryHitMesh.instanceMatrix.needsUpdate = true;
  discoveryHitMesh.computeBoundingSphere();

  root.add(discoverySocketsMesh, discoveryHitMesh);

  // 7 Region-level invisible raycast targets on Layer 1
  const regionProxyGeom = lib.registerGeom(new THREE.SphereGeometry(0.24, 10, 10));
  const regionProxies: RegionHitProxy[] = [];
  const hitMeshes: THREE.Object3D[] = [discoveryHitMesh];

  for (const region of BRAIN_REGIONS) {
    const proxyMesh = new THREE.Mesh(regionProxyGeom, invisibleHitMat);
    proxyMesh.position.set(region.anchor.x, region.anchor.y, region.anchor.z);
    proxyMesh.layers.set(1);
    proxyMesh.userData = { kind: 'region', regionId: region.id };
    root.add(proxyMesh);
    hitMeshes.push(proxyMesh);
    regionProxies.push({
      regionId: region.id,
      proxyMesh,
      worldAnchor: new THREE.Vector3(region.anchor.x, region.anchor.y, region.anchor.z),
    });
  }

  // Hover & Selection illuminated orbital focus ring
  const focusRingGeom = lib.registerGeom(new THREE.RingGeometry(0.068, 0.092, 28));
  const focusRingMat = lib.registerMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const focusRing = new THREE.Mesh(focusRingGeom, focusRingMat);
  focusRing.visible = false;
  root.add(focusRing);

  // -------------------------------------------------------------------------
  // 2. LAZY-LOADED PROGRESSIVE L2/L3 COMPOSITE HARDWARE MODELS + L4 & L5 ASSEMBLIES
  // -------------------------------------------------------------------------
  const dynamicStageGroup = new THREE.Group();
  dynamicStageGroup.name = 'DynamicDetailedDiscoveryStage';
  root.add(dynamicStageGroup);

  // Pre-build a cache of 18 reusable prototype model rigs per (modelType + accentHex) OR lazy-instantiate
  const mountedRegionModels = new Map<string, THREE.Group>();
  let mountedRegionKey: BrainRegionId | null = null;

  // Active selected hero rig (L3 hardware + L4 internal exploded assembly + L5 microscopic silicon die)
  let heroObjectId: string | null = null;
  let heroRoot: THREE.Group | null = null;
  let heroL3Model: THREE.Group | null = null;
  let heroL4Assembly: { group: THREE.Group; disposables: THREE.BufferGeometry[] } | null = null;
  let heroL5Die: {
    group: THREE.Group;
    signalPackets: THREE.InstancedMesh;
    updateSignals: (t: number) => void;
    disposables: THREE.BufferGeometry[];
  } | null = null;

  const clearHeroDeepAssemblies = () => {
    if (heroL4Assembly) {
      heroRoot?.remove(heroL4Assembly.group);
      heroL4Assembly.disposables.forEach((g) => g.dispose());
      heroL4Assembly = null;
    }
    if (heroL5Die) {
      heroRoot?.remove(heroL5Die.group);
      heroL5Die.disposables.forEach((g) => g.dispose());
      heroL5Die = null;
    }
  };

  const mountHeroDiscovery = (spec: BrainDiscoveryObject | null) => {
    const nextId = spec?.id ?? null;
    if (nextId === heroObjectId) return;

    clearHeroDeepAssemblies();
    if (heroRoot) {
      dynamicStageGroup.remove(heroRoot);
      heroRoot = null;
      heroL3Model = null;
    }
    heroObjectId = nextId;
    if (!spec) return;

    const container = new THREE.Group();
    container.name = `HeroDiscovery_${spec.id}`;
    container.position.set(spec.anchor.x, spec.anchor.y, spec.anchor.z);
    _normal.set(spec.normal.x, spec.normal.y, spec.normal.z).normalize();
    container.quaternion.setFromUnitVectors(_up, _normal);

    const model = buildMicroAssetModel(spec.modelType, spec.accentHex, lib);
    model.scale.setScalar(1.68);
    container.add(model);

    dynamicStageGroup.add(container);
    heroRoot = container;
    heroL3Model = model;
  };

  const syncRegionFlagships = (regionId: BrainRegionId | null, zoomLevel: ZoomLevel) => {
    const targetRegion = zoomLevel >= 2 ? regionId : null;
    if (targetRegion === mountedRegionKey) return;

    // Detach previous regional showcase models cleanly
    for (const grp of mountedRegionModels.values()) {
      dynamicStageGroup.remove(grp);
    }
    mountedRegionModels.clear();
    mountedRegionKey = targetRegion;

    if (!targetRegion) return;
    const regionItems = getDiscoveriesForRegion(targetRegion);
    const featured = regionItems.filter((d) => d.featured).slice(0, 6);
    const showcase = featured.length > 0 ? featured : regionItems.slice(0, 6);

    for (const item of showcase) {
      const container = new THREE.Group();
      container.position.set(item.anchor.x, item.anchor.y, item.anchor.z);
      _normal.set(item.normal.x, item.normal.y, item.normal.z).normalize();
      container.quaternion.setFromUnitVectors(_up, _normal);

      const m = buildMicroAssetModel(item.modelType, item.accentHex, lib);
      m.scale.setScalar(1.08);
      container.add(m);
      dynamicStageGroup.add(container);
      mountedRegionModels.set(item.id, container);
    }
  };

  const animateSpinningChildren = (obj: THREE.Object3D, elapsedSec: number) => {
    obj.traverse((child) => {
      const axis = child.userData?.spinAxis as string | undefined;
      if (axis === 'y') child.rotation.y = elapsedSec * 1.1;
      else if (axis === 'z') child.rotation.z = elapsedSec * 0.7;
      else if (axis === 'z-rev') child.rotation.z = -elapsedSec * 0.9;
      else if (axis === 'xy') {
        child.rotation.x = elapsedSec * 0.85;
        child.rotation.y = elapsedSec * 1.15;
      }

      if (typeof child.userData?.packetPhase === 'number') {
        const phase = child.userData.packetPhase as number;
        const t = ((elapsedSec * 0.65 + phase) % 1 + 1) % 1;
        child.position.x = -0.088 + t * 0.176;
      }
    });
  };

  const updateExplorationState: BuiltMicroDiscoveryFleet['updateExplorationState'] = ({
    elapsedSec,
    zoomLevel,
    activeRegionId,
    selectedObjectId,
    hoveredId,
  }) => {
    // 1. Lazy-mount regional Level 2 flagship 3D hardware models
    syncRegionFlagships(activeRegionId, zoomLevel);

    // 2. Lazy-mount selected Level 3 hero hardware model
    const selectedSpec = getDiscoveryById(selectedObjectId);
    mountHeroDiscovery(selectedSpec);

    // Avoid double-rendering if hero is also in regional showcase
    for (const [id, grp] of mountedRegionModels) {
      grp.visible = id !== selectedObjectId;
      if (grp.visible) animateSpinningChildren(grp, elapsedSec);
    }

    // 3. Progressive Level 4 & Level 5 lazy loading & unloading
    if (heroRoot && selectedSpec) {
      if (heroL3Model) {
        animateSpinningChildren(heroL3Model, elapsedSec);
      }

      // Mount Level 4 exploded internal architecture at Zoom Level 4 & 5
      if (zoomLevel >= 4) {
        if (!heroL4Assembly) {
          heroL4Assembly = buildLevel4InternalAssembly(
            selectedSpec.deepType,
            selectedSpec.accentHex,
            selectedSpec.secondaryHex,
            lib,
          );
          heroRoot.add(heroL4Assembly.group);
        }
        heroL4Assembly.group.visible = true;
        animateSpinningChildren(heroL4Assembly.group, elapsedSec);
      } else if (heroL4Assembly) {
        // Unload Level 4 geometry when zooming away to keep memory optimal
        heroRoot.remove(heroL4Assembly.group);
        heroL4Assembly.disposables.forEach((g) => g.dispose());
        heroL4Assembly = null;
      }

      // Mount Level 5 Microscopic Silicon Die & live nano-signal packets strictly at Zoom Level 5
      if (zoomLevel >= 5) {
        if (!heroL5Die) {
          heroL5Die = buildLevel5MicroscopicSiliconDie(
            selectedSpec.accentHex,
            selectedSpec.secondaryHex,
            lib,
          );
          heroRoot.add(heroL5Die.group);
        }
        heroL5Die.group.visible = true;
        heroL5Die.updateSignals(elapsedSec);
      } else if (heroL5Die) {
        heroRoot.remove(heroL5Die.group);
        heroL5Die.disposables.forEach((g) => g.dispose());
        heroL5Die = null;
      }
    }

    // 4. Update glowing selection/hover ring on active discovery socket
    const highlightSpec = selectedSpec ?? getDiscoveryById(hoveredId);
    if (highlightSpec) {
      focusRing.visible = true;
      _pos.set(highlightSpec.anchor.x, highlightSpec.anchor.y, highlightSpec.anchor.z);
      _normal.set(highlightSpec.normal.x, highlightSpec.normal.y, highlightSpec.normal.z).normalize();
      focusRing.position.copy(_pos).addScaledVector(_normal, 0.025);
      focusRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _normal);
      const pulse = 1.0 + Math.sin(elapsedSec * 4.2) * 0.12;
      focusRing.scale.setScalar(selectedSpec ? 1.55 * pulse : 1.15 * pulse);
      focusRingMat.color.set(highlightSpec.accentHex);
    } else {
      focusRing.visible = false;
    }
  };

  const getLoadedAssetModuleCount = () => {
    let count = mountedRegionModels.size;
    if (heroL3Model) count += 1;
    if (heroL4Assembly) count += 1;
    if (heroL5Die) count += 1;
    return count;
  };

  return {
    root,
    discoverySocketsMesh,
    discoveryHitMesh,
    regionProxies,
    hitMeshes,
    getLoadedAssetModuleCount,
    updateExplorationState,
    disposables: {
      geometries,
      materials,
      textures,
    },
  };
}
