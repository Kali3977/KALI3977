import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { HardwareModelId } from '../domain/hardware-devices';
import {
  buildHardwareModel,
  disposeHardwareModel,
  getCameraPresetPose,
} from './index';

export type PreviewThemeMode = 'dark' | 'light';

interface SharedStudioContext {
  renderer: THREE.WebGLRenderer;
  envRenderTarget: THREE.WebGLRenderTarget;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
}

const THUMB_WIDTH = 560;
const THUMB_HEIGHT = 360;

const previewCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<string | null>>();

let studioCtx: SharedStudioContext | null = null;
let renderQueue: Promise<void> = Promise.resolve();

function getStudioContext(): SharedStudioContext | null {
  if (studioCtx) return studioCtx;
  if (typeof document === 'undefined') return null;

  try {
    const canvas = document.createElement('canvas');
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'default',
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    const scene = new THREE.Scene();
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = 0.72;

    const camera = new THREE.PerspectiveCamera(34, THUMB_WIDTH / THUMB_HEIGHT, 0.1, 60);

    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(4.8, 6.4, 5.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xcfe4ff, 1.05);
    fillLight.position.set(-5.2, 3.2, 3.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xa7f3d0, 0.95);
    rimLight.position.set(-2.2, 4.4, -5.5);
    scene.add(rimLight);

    studioCtx = {
      renderer,
      envRenderTarget,
      scene,
      camera,
      keyLight,
      fillLight,
      rimLight,
      hemiLight,
    };
    return studioCtx;
  } catch {
    return null;
  }
}

function renderSingleModelThumbnail(
  modelId: HardwareModelId,
  theme: PreviewThemeMode,
): string | null {
  const ctx = getStudioContext();
  if (!ctx) return null;

  const built = buildHardwareModel(modelId);
  try {
    // Tune subtle environment intensity for light vs dark studio backdrop
    ctx.scene.environmentIntensity = theme === 'dark' ? 0.78 : 0.68;
    ctx.keyLight.intensity = theme === 'dark' ? 2.35 : 2.15;
    ctx.fillLight.intensity = theme === 'dark' ? 1.15 : 1.0;

    ctx.scene.add(built.root);
    const pose = getCameraPresetPose('three-quarter', built.center, built.boundingRadius, 34);
    ctx.camera.position.copy(pose.position);
    ctx.camera.lookAt(pose.target);
    ctx.camera.updateProjectionMatrix();

    ctx.renderer.setClearColor(0x000000, 0);
    ctx.renderer.clear();
    ctx.renderer.render(ctx.scene, ctx.camera);

    const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
    ctx.scene.remove(built.root);
    return dataUrl;
  } catch {
    ctx.scene.remove(built.root);
    return null;
  } finally {
    disposeHardwareModel(built);
  }
}

export function getCachedHardwareThumbnail(
  modelId: HardwareModelId,
  theme: PreviewThemeMode,
): string | null {
  return previewCache.get(`${modelId}:${theme}`) ?? null;
}

/**
 * Renders an authentic 3D studio snapshot of one of the 20 procedural Three.js hardware models
 * using a single shared offscreen WebGLRenderer so 20 cards never exhaust browser WebGL contexts.
 */
export function renderHardwareThumbnail(
  modelId: HardwareModelId,
  theme: PreviewThemeMode,
): Promise<string | null> {
  const key = `${modelId}:${theme}`;
  const cached = previewCache.get(key);
  if (cached) return Promise.resolve(cached);

  const existing = inFlightCache.get(key);
  if (existing) return existing;

  const promise = new Promise<string | null>((resolve) => {
    renderQueue = renderQueue
      .then(
        () =>
          new Promise<void>((done) => {
            const execute = () => {
              const url = renderSingleModelThumbnail(modelId, theme);
              if (url) previewCache.set(key, url);
              inFlightCache.delete(key);
              resolve(url);
              done();
            };
            if (typeof window !== 'undefined' && 'requestAnimationFrame' in window) {
              window.requestAnimationFrame(execute);
            } else {
              setTimeout(execute, 0);
            }
          }),
      )
      .catch(() => {
        inFlightCache.delete(key);
        resolve(null);
      });
  });

  inFlightCache.set(key, promise);
  return promise;
}
