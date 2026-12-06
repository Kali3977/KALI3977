import * as THREE from 'three';
import type { HardwareModelId } from '../domain/hardware-devices';
import {
  HardwareMaterialPalette,
  createHardwareMaterialPalette,
} from './materials';
import {
  buildBashBunny,
  buildFlipperZero,
  buildHackrfOne,
  buildLanTurtle,
  buildOmgCable,
  buildProxmark3,
  buildUbertoothOne,
  buildUsbRubberDucky,
  buildWifiPineapple,
  buildYardStickOne,
} from './builders-part1';
import {
  buildBusPirate,
  buildChameleonUltra,
  buildCynthion,
  buildEsp32DevBoard,
  buildGreatfetOne,
  buildJtagulator,
  buildLogicAnalyzer,
  buildPandwarf,
  buildRaspberryPi5,
  buildUsbToUartAdapter,
} from './builders-part2';

export type HardwareCameraPreset = 'three-quarter' | 'front' | 'back' | 'left' | 'right' | 'top';

export interface BuiltHardwareModel {
  root: THREE.Group;
  modelGroup: THREE.Group;
  palette: HardwareMaterialPalette;
  hotspotAnchors: Record<string, THREE.Vector3>;
  center: THREE.Vector3;
  size: THREE.Vector3;
  boundingRadius: number;
}

const BUILDER_MAP: Record<HardwareModelId, (mats: HardwareMaterialPalette) => THREE.Group> = {
  'flipper-zero': buildFlipperZero,
  'hackrf-one': buildHackrfOne,
  proxmark3: buildProxmark3,
  'wifi-pineapple': buildWifiPineapple,
  'usb-rubber-ducky': buildUsbRubberDucky,
  'bash-bunny': buildBashBunny,
  'yard-stick-one': buildYardStickOne,
  'ubertooth-one': buildUbertoothOne,
  'lan-turtle': buildLanTurtle,
  'omg-cable': buildOmgCable,
  'bus-pirate': buildBusPirate,
  'raspberry-pi-5': buildRaspberryPi5,
  jtagulator: buildJtagulator,
  'logic-analyzer': buildLogicAnalyzer,
  'usb-to-uart-adapter': buildUsbToUartAdapter,
  'greatfet-one': buildGreatfetOne,
  pandwarf: buildPandwarf,
  'esp32-dev-board': buildEsp32DevBoard,
  'chameleon-ultra': buildChameleonUltra,
  cynthion: buildCynthion,
};

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0,0,0,0.34)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build, normalize, and ground one of the 20 cybersecurity hardware 3D models.
 * The returned root sits cleanly on y = 0, centered on X/Z, scaled to a consistent studio span.
 */
export function buildHardwareModel(modelId: HardwareModelId): BuiltHardwareModel {
  const palette = createHardwareMaterialPalette();
  const builder = BUILDER_MAP[modelId];
  const raw = builder(palette);

  // Measure raw geometry bounds
  raw.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(raw);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const maxSpan = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
  const targetSpan = 3.25;
  const scale = targetSpan / maxSpan;

  const modelGroup = new THREE.Group();
  raw.scale.setScalar(scale);
  raw.position.set(
    -rawCenter.x * scale,
    -rawBox.min.y * scale + 0.04,
    -rawCenter.z * scale,
  );
  modelGroup.add(raw);

  // Root container holds the normalized device + subtle grounded studio contact shadow
  const root = new THREE.Group();
  root.add(modelGroup);

  root.updateMatrixWorld(true);
  const normBox = new THREE.Box3().setFromObject(modelGroup);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  normBox.getSize(size);
  normBox.getCenter(center);

  // Extract exact normalized world coordinates for every hotspot anchor inside the device
  const hotspotAnchors: Record<string, THREE.Vector3> = {};
  modelGroup.traverse((obj) => {
    const hsId = obj.userData?.hotspotId;
    if (typeof hsId === 'string') {
      const worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);
      hotspotAnchors[hsId] = worldPos;
    }
  });

  // Soft grounded contact shadow plane underneath the hardware device
  const shadowTex = createContactShadowTexture();
  palette.textures.push(shadowTex);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(size.x * 1.48, 2.2), Math.max(size.z * 1.48, 1.8)),
    shadowMat,
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(center.x, 0.004, center.z);
  root.add(shadowPlane);

  const boundingSphere = new THREE.Sphere();
  normBox.getBoundingSphere(boundingSphere);

  return {
    root,
    modelGroup,
    palette,
    hotspotAnchors,
    center,
    size,
    boundingRadius: Math.max(boundingSphere.radius, 1.2),
  };
}

/**
 * Computes the ideal camera position and look-at target for a given angle preset.
 */
export function getCameraPresetPose(
  preset: HardwareCameraPreset,
  center: THREE.Vector3,
  boundingRadius: number,
  fovDeg = 36,
): { position: THREE.Vector3; target: THREE.Vector3 } {
  const fovRad = THREE.MathUtils.degToRad(fovDeg);
  const dist = (boundingRadius / Math.sin(fovRad / 2)) * 0.92;
  const target = center.clone();

  const dir = new THREE.Vector3();
  switch (preset) {
    case 'front':
      dir.set(0, 0.28, 1);
      break;
    case 'back':
      dir.set(0, 0.28, -1);
      break;
    case 'left':
      dir.set(-1, 0.26, 0.06);
      break;
    case 'right':
      dir.set(1, 0.26, 0.06);
      break;
    case 'top':
      dir.set(0, 1, 0.14);
      break;
    case 'three-quarter':
    default:
      dir.set(0.68, 0.62, 0.86);
      break;
  }
  dir.normalize();
  return {
    position: target.clone().addScaledVector(dir, dist),
    target,
  };
}

/**
 * Dispose all geometries, materials, and CanvasTextures owned by a built hardware model.
 */
export function disposeHardwareModel(built: BuiltHardwareModel): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  built.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      if (obj.geometry) geometries.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m) materials.add(m);
      });
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  built.palette.textures.forEach((t) => t.dispose());
}
