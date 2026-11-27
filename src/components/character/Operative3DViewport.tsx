import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  Crosshair,
  Focus,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  applyDragonAppearance,
  buildDragonRig,
  disposeDragonRig,
  updateDragonAnimation,
  type DragonLookTarget,
  type DragonRig,
  type OperativeContextualEventType,
  type OperativeContextualPulse,
} from './dragonModel';
import {
  buildDragonEggRig,
  updateDragonEggAnimation,
  type DragonEggRig,
} from './dragonEggModel';
import type {
  OperativeAnimationKey,
  ResolvedOperativeAppearance,
} from '../../lib/domain/character-evolution';

export interface OperativeThemeScene {
  bg: string;
  bgTop?: string;
  bgBottom?: string;
  islandTop?: string;
  islandStone?: string;
  floor?: string;
  grid?: string;
  rim: string;
}

export interface Operative3DViewportProps {
  appearance: ResolvedOperativeAppearance;
  animationSpeed?: number;
  heightClass?: string;
  compact?: boolean;
  darkBackdrop?: boolean;
  embeddedHud?: boolean;
  themeScene?: OperativeThemeScene;
  contextualTrigger?: { type: OperativeContextualEventType; seq: number } | null;
  showControls?: boolean;
  showStageBadge?: boolean;
  cursorTracking?: boolean;
  /** True when the companion is in its unhatched 0-XP Scaled Dragon Egg state. */
  isEgg?: boolean;
  /** True while playing the one-time first-XP (>0 XP) hatching animation. */
  hatchingActive?: boolean;
  /** Fires once when the hatching sequence finishes revealing the Baby Dragon. */
  onHatchComplete?: () => void;
  /** Optional subtle Web Audio chime on hatch (defaults to false unless enabled by user). */
  soundEnabled?: boolean;
  /** Suspends the render loop (e.g. when a foreground 3D modal covers this viewport). */
  suspended?: boolean;
  testId?: string;
  onWebglStateChange?: (ready: boolean) => void;
  onDragonInteract?: () => void;
}

function detectWebglCapabilities(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

function createStudioBackdropTexture(
  topHex: string,
  bottomHex: string,
  isDark = true,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.58, isDark ? '#0a1222' : topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  if (isDark) {
    // Cinematic Obsidian-Midnight Sanctuary spotlight aura behind the perched dragon
    const radial = ctx.createRadialGradient(128, 108, 12, 128, 118, 148);
    radial.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
    radial.addColorStop(0.42, 'rgba(56, 189, 248, 0.10)');
    radial.addColorStop(0.78, 'rgba(15, 23, 42, 0.05)');
    radial.addColorStop(1, 'rgba(5, 8, 16, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 256, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function computeStageCameraFraming(bodyScale: number, isNarrow: boolean) {
  const scaleDelta = Math.max(0, bodyScale - 0.84);
  return {
    targetY: 0.62 + scaleDelta * 1.15,
    camX: 0.86 + scaleDelta * 0.48,
    camY: 1.24 + scaleDelta * 1.18,
    camZ: (isNarrow ? 4.55 : 3.78) + scaleDelta * 4.45,
  };
}

export const Operative3DViewport: React.FC<Operative3DViewportProps> = ({
  appearance,
  animationSpeed = 1.0,
  heightClass = 'h-[340px] sm:h-[380px]',
  compact = false,
  darkBackdrop = true,
  embeddedHud = false,
  themeScene,
  contextualTrigger = null,
  showControls = true,
  showStageBadge = true,
  cursorTracking = true,
  isEgg = false,
  hatchingActive = false,
  onHatchComplete,
  soundEnabled = false,
  suspended = false,
  testId = 'kali-3d-operative-canvas',
  onWebglStateChange,
  onDragonInteract,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<DragonRig | null>(null);
  const eggRigRef = useRef<DragonEggRig | null>(null);
  const customModelGroupRef = useRef<THREE.Group | null>(null);
  const customMixerRef = useRef<THREE.AnimationMixer | null>(null);
  const loadedAssetSlugRef = useRef<string | null>(null);
  const lastFramedStageRef = useRef<string | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const bgTexRef = useRef<THREE.CanvasTexture | null>(null);
  const renderNowRef = useRef<(() => void) | null>(null);
  const resumeLoopRef = useRef<(() => void) | null>(null);
  const suspendedRef = useRef(suspended);

  const appearanceRef = useRef(appearance);
  const isEggRef = useRef(isEgg);
  const hatchingActiveRef = useRef(hatchingActive);
  const hatchStateRef = useRef<{ startedAt: number | null; completed: boolean }>({
    startedAt: null,
    completed: false,
  });
  const onHatchCompleteRef = useRef(onHatchComplete);
  const speedRef = useRef(animationSpeed);
  const pausedRef = useRef(false);
  const trackingEnabledRef = useRef(cursorTracking);
  const lookTargetRef = useRef<DragonLookTarget>({ x: 0, y: 0 });
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const onReadyRef = useRef(onWebglStateChange);
  const onInteractRef = useRef(onDragonInteract);
  const themeSceneRef = useRef<OperativeThemeScene | undefined>(themeScene);
  const contextualEventRef = useRef<{
    type: OperativeContextualEventType;
    startedAt: number;
    durationMs: number;
  } | null>(null);

  const [webglStatus, setWebglStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [fallbackReason, setFallbackReason] = useState<string>('');
  const [isPaused, setIsPaused] = useState(false);
  const [trackCursor, setTrackCursor] = useState(cursorTracking);
  const [faceCloseup, setFaceCloseup] = useState(false);
  const faceCloseupRef = useRef(false);
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    onReadyRef.current = onWebglStateChange;
  }, [onWebglStateChange]);

  useEffect(() => {
    onInteractRef.current = onDragonInteract;
  }, [onDragonInteract]);

  useEffect(() => {
    onHatchCompleteRef.current = onHatchComplete;
  }, [onHatchComplete]);

  useEffect(() => {
    suspendedRef.current = suspended;
    resumeLoopRef.current?.();
  }, [suspended]);

  useEffect(() => {
    isEggRef.current = isEgg;
    if (eggRigRef.current && rigRef.current && !hatchingActiveRef.current) {
      eggRigRef.current.root.visible = isEgg;
      rigRef.current.dragonRoot.visible = !isEgg && !customModelGroupRef.current;
      if (!isEgg) {
        rigRef.current.dragonRoot.scale.setScalar(1);
        rigRef.current.dragonRoot.position.y = 0;
      }
      renderNowRef.current?.();
    }
  }, [isEgg]);

  useEffect(() => {
    hatchingActiveRef.current = hatchingActive;
    if (hatchingActive) {
      hatchStateRef.current = { startedAt: performance.now(), completed: false };
      if (soundEnabled && typeof window !== 'undefined') {
        try {
          const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (Ctx) {
            const ctx = new Ctx();
            const now = ctx.currentTime;
            [392, 523.25, 659.25, 783.99].forEach((freq, idx) => {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'triangle';
              osc.frequency.setValueAtTime(freq, now + idx * 0.12);
              gain.gain.setValueAtTime(0.001, now + idx * 0.12);
              gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.12 + 0.04);
              gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.45);
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start(now + idx * 0.12);
              osc.stop(now + idx * 0.12 + 0.48);
            });
            window.setTimeout(() => void ctx.close().catch(() => {}), 1400);
          }
        } catch {
          // Optional Web Audio chime ignored if blocked by browser autoplay policy
        }
      }
    } else {
      hatchStateRef.current = { startedAt: null, completed: false };
    }
  }, [hatchingActive, soundEnabled]);

  useEffect(() => {
    trackingEnabledRef.current = trackCursor;
    if (!trackCursor) {
      lookTargetRef.current = { x: 0, y: 0 };
    }
  }, [trackCursor]);

  useEffect(() => {
    appearanceRef.current = appearance;
    if (rigRef.current) {
      applyDragonAppearance(rigRef.current, appearance);
    }
    if (rimLightRef.current && !themeSceneRef.current?.rim) {
      rimLightRef.current.color.set(appearance.colors.wings);
    }

    // Load or clear optional Super Admin uploaded GLB/GLTF asset for this stage
    const desiredSlug = appearance.customAssetSlug || null;
    if (rigRef.current && desiredSlug !== loadedAssetSlugRef.current) {
      loadedAssetSlugRef.current = desiredSlug;
      if (customModelGroupRef.current && rigRef.current.root) {
        rigRef.current.root.remove(customModelGroupRef.current);
        customModelGroupRef.current = null;
        customMixerRef.current = null;
      }
      if (!desiredSlug) {
        rigRef.current.dragonRoot.visible = true;
      } else {
        const loader = new GLTFLoader();
        loader.load(
          `/api/character/assets/${encodeURIComponent(desiredSlug)}`,
          (gltf) => {
            if (loadedAssetSlugRef.current !== desiredSlug || !rigRef.current) return;
            const model = gltf.scene;
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(0.001, size.x, size.y, size.z);
            const scale = (1.75 / maxDim) * appearanceRef.current.stage.bodyScale;
            model.scale.setScalar(scale);
            const scaledBox = new THREE.Box3().setFromObject(model);
            const center = scaledBox.getCenter(new THREE.Vector3());
            model.position.x -= center.x;
            model.position.z -= center.z;
            model.position.y -= scaledBox.min.y - 0.08;

            const wrapper = new THREE.Group();
            wrapper.add(model);
            rigRef.current.dragonRoot.visible = false;
            rigRef.current.root.add(wrapper);
            customModelGroupRef.current = wrapper;

            if (gltf.animations && gltf.animations.length > 0) {
              const mixer = new THREE.AnimationMixer(model);
              mixer.clipAction(gltf.animations[0]).play();
              customMixerRef.current = mixer;
            }
            renderNowRef.current?.();
          },
          undefined,
          () => {
            // Gracefully retain sculpted procedural 3D Dragon on load error
            if (rigRef.current) rigRef.current.dragonRoot.visible = true;
          },
        );
      }
    }

    // Automatically re-frame camera when switching between Baby -> Legendary Dragon stages so head & wings never clip
    if (
      cameraRef.current &&
      controlsRef.current &&
      lastFramedStageRef.current !== appearance.stage.key
    ) {
      const containerW = mountRef.current?.clientWidth || 640;
      const framing = computeStageCameraFraming(appearance.stage.bodyScale, containerW < 420);
      cameraRef.current.position.set(framing.camX, framing.camY, framing.camZ);
      controlsRef.current.target.set(0, framing.targetY, 0);
      controlsRef.current.update();
      lastFramedStageRef.current = appearance.stage.key;
      faceCloseupRef.current = false;
      setFaceCloseup(false);
    }

    renderNowRef.current?.();
  }, [appearance]);

  useEffect(() => {
    speedRef.current = animationSpeed;
  }, [animationSpeed]);

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    if (!contextualTrigger || contextualTrigger.seq <= 0) return;
    contextualEventRef.current = {
      type: contextualTrigger.type,
      startedAt: performance.now(),
      durationMs: contextualTrigger.type === 'level_up' ? 2200 : 1650,
    };
  }, [contextualTrigger]);

  // Synchronize cinematic Obsidian-Midnight Sanctuary backdrop (ZERO GRID LINES)
  useEffect(() => {
    themeSceneRef.current = themeScene;
    const scene = sceneRef.current;
    if (!scene) return;
    const topHex = themeScene?.bgTop || themeScene?.bg || (darkBackdrop ? '#060911' : '#ffffff');
    const bottomHex = themeScene?.bgBottom || themeScene?.bg || (darkBackdrop ? '#0d1526' : '#eef4fa');

    if (bgTexRef.current) {
      bgTexRef.current.dispose();
      bgTexRef.current = null;
    }
    const nextBg = createStudioBackdropTexture(topHex, bottomHex, darkBackdrop);
    if (nextBg) {
      bgTexRef.current = nextBg;
      scene.background = nextBg;
    } else {
      scene.background = new THREE.Color(topHex);
    }

    if (rimLightRef.current) {
      rimLightRef.current.color.set(themeScene?.rim || '#38bdf8');
    }
    renderNowRef.current?.();
  }, [darkBackdrop, themeScene]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const caps = detectWebglCapabilities();
    if (!caps.supported) {
      setFallbackReason('WebGL hardware/software context is unavailable on this device.');
      setWebglStatus('fallback');
      onReadyRef.current?.(false);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)').matches;

    const { isSoftwareGl } = caps;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: true,
      });
    } catch {
      setFallbackReason('Unable to initialize the 3D WebGL renderer on this browser.');
      setWebglStatus('fallback');
      onReadyRef.current?.(false);
      return;
    }

    const width = Math.max(240, container.clientWidth || 480);
    const height = Math.max(220, container.clientHeight || 400);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('data-testid', testId);
    canvas.setAttribute('data-stage', appearanceRef.current.stage.key);
    canvas.setAttribute('data-dragon-stage', appearanceRef.current.stage.key);
    canvas.setAttribute('data-animation', appearanceRef.current.animation);
    canvas.setAttribute('data-auto-spin', 'false');
    canvas.setAttribute('data-has-grid', 'false');
    canvas.setAttribute('data-renderer-ready', 'false');
    canvas.setAttribute('aria-label', 'Interactive 3D Kali3977 Dragon Companion');
    container.innerHTML = '';
    container.appendChild(canvas);

    // Cinematic Obsidian-Midnight Sanctuary Backdrop (STRICTLY ZERO GRID LINES!)
    const scene = new THREE.Scene();
    const topHex = themeSceneRef.current?.bgTop || themeSceneRef.current?.bg || (darkBackdrop ? '#060911' : '#ffffff');
    const bottomHex = themeSceneRef.current?.bgBottom || themeSceneRef.current?.bg || (darkBackdrop ? '#0d1526' : '#eef4fa');
    const bgTex = createStudioBackdropTexture(topHex, bottomHex, darkBackdrop);
    if (bgTex) {
      bgTexRef.current = bgTex;
      scene.background = bgTex;
    } else {
      scene.background = new THREE.Color(topHex);
    }
    sceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera dynamically framed per Dragon stage so full silhouette (horns, wings, pedestal) fills ~70-78% of stage height
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 45);
    const initialFraming = computeStageCameraFraming(
      appearanceRef.current.stage.bodyScale,
      width < 420,
    );
    camera.position.set(initialFraming.camX, initialFraming.camY, initialFraming.camZ);
    cameraRef.current = camera;
    lastFramedStageRef.current = appearanceRef.current.stage.key;

    // Cinematic 4-Point Obsidian Studio Lighting: crisp sculptural scale relief on dark obsidian hide (never flat black!)
    const hemiLight = new THREE.HemisphereLight('#dbeafe', '#0f172a', 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#edf4ff', 3.15);
    keyLight.position.set(3.1, 4.8, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -2.8;
      keyLight.shadow.camera.right = 2.8;
      keyLight.shadow.camera.top = 3.4;
      keyLight.shadow.camera.bottom = -1.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#7ba6de', 1.45);
    fillLight.position.set(-4.0, 2.3, 3.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(
      themeSceneRef.current?.rim || '#38bdf8',
      2.65,
    );
    rimLight.position.set(-1.9, 3.6, -4.0);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // Subtle front-low studio bounce light to carve obsidian jaw, nostrils, fangs, and eye sockets in close-ups
    const faceFillLight = new THREE.DirectionalLight('#93c5fd', 0.58);
    faceFillLight.position.set(0.5, 1.05, 4.6);
    scene.add(faceFillLight);

    // Build Sculpted 3D Fantasy Dragon Companion + Scaled 3D Dragon Egg on Floating Crag Sanctuary
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
    const rig = buildDragonRig({ maxAnisotropy: maxAniso });
    const eggRig = buildDragonEggRig({ maxAnisotropy: maxAniso });
    rig.root.add(eggRig.root);
    eggRig.root.visible = isEggRef.current || hatchingActiveRef.current;
    rig.dragonRoot.visible = !isEggRef.current && !hatchingActiveRef.current;
    eggRigRef.current = eggRig;
    applyDragonAppearance(rig, appearanceRef.current);
    scene.add(rig.root);
    rigRef.current = rig;

    // Optional manual drag rotation & zoom (NEVER auto-rotates!)
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, initialFraming.targetY, 0);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.autoRotate = false;
    controls.minDistance = 1.15;
    controls.maxDistance = 9.5;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.8;
    controls.zoomSpeed = 0.85;
    controls.update();
    controlsRef.current = controls;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Cursor-Aware Global Pointer Tracking (follows desktop cursor naturally across the dashboard)
    const handlePointerMove = (e: PointerEvent) => {
      if (!trackingEnabledRef.current || isCoarsePointer) return;
      const rect = canvas.getBoundingClientRect();
      const centerX = rect.width > 0 ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const centerY = rect.height > 0 ? rect.top + rect.height * 0.42 : window.innerHeight / 2;
      const normX = THREE.MathUtils.clamp((e.clientX - centerX) / Math.max(260, window.innerWidth * 0.45), -1, 1);
      const normY = THREE.MathUtils.clamp(-(e.clientY - centerY) / Math.max(220, window.innerHeight * 0.45), -1, 1);
      lookTargetRef.current = { x: normX, y: normY };
    };

    const resetLookTarget = () => {
      lookTargetRef.current = { x: 0, y: 0 };
    };

    const handleCanvasPointerDown = (e: PointerEvent) => {
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    };

    const handleCanvasPointerUp = (e: PointerEvent) => {
      const start = pointerDownPosRef.current;
      pointerDownPosRef.current = null;
      if (!start) return;
      const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      // Short click/tap (not an orbit drag) -> playful dragon reaction!
      if (dist < 8) {
        contextualEventRef.current = {
          type: 'playful_tap',
          startedAt: performance.now(),
          durationMs: 1200,
        };
        onInteractRef.current?.();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', resetLookTarget);
    window.addEventListener('blur', resetLookTarget);
    canvas.addEventListener('pointerdown', handleCanvasPointerDown);
    canvas.addEventListener('pointerup', handleCanvasPointerUp);

    let disposed = false;
    let frameId = 0;
    let frameCount = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let isInViewport = true;
    let isTabVisible = typeof document === 'undefined' ? true : !document.hidden;
    let loopScheduled = false;

    const isRenderActive = () => !disposed && !suspendedRef.current && isInViewport && isTabVisible;

    const syncCanvasAttrs = () => {
      const dist = camera.position.distanceTo(controls.target);
      const azimuth = Math.atan2(
        camera.position.x - controls.target.x,
        camera.position.z - controls.target.z,
      );
      const equippedCount = Object.values(appearanceRef.current.equippedAssets).filter(Boolean).length;
      const activeForm = hatchingActiveRef.current
        ? 'hatching'
        : isEggRef.current
          ? 'egg'
          : appearanceRef.current.stage.key;
      canvas.setAttribute('data-stage', appearanceRef.current.stage.key);
      canvas.setAttribute('data-dragon-stage', appearanceRef.current.stage.key);
      canvas.setAttribute('data-dragon-form', activeForm);
      canvas.setAttribute('data-hatching', String(hatchingActiveRef.current));
      canvas.setAttribute('data-animation', appearanceRef.current.animation);
      canvas.setAttribute('data-body-color', appearanceRef.current.colors.body);
      canvas.setAttribute('data-wings-color', appearanceRef.current.colors.wings);
      canvas.setAttribute('data-equipped-count', String(equippedCount));
      canvas.setAttribute('data-look-yaw', rig.lookState.yaw.toFixed(3));
      canvas.setAttribute('data-look-pitch', rig.lookState.pitch.toFixed(3));
      canvas.setAttribute('data-auto-spin', 'false');
      canvas.setAttribute('data-has-grid', 'false');
      canvas.setAttribute('data-render-active', String(isRenderActive()));
      canvas.setAttribute('data-camera-distance', dist.toFixed(2));
      canvas.setAttribute('data-camera-mode', faceCloseupRef.current ? 'closeup' : 'full');
      canvas.setAttribute('data-camera-azimuth', (azimuth + rig.root.rotation.y).toFixed(2));
      canvas.setAttribute('data-frame-count', String(frameCount));
      canvas.setAttribute(
        'data-contextual-event',
        contextualEventRef.current ? contextualEventRef.current.type : 'none',
      );
    };

    const renderNow = () => {
      if (disposed) return;
      renderer.render(scene, camera);
      syncCanvasAttrs();
    };
    renderNowRef.current = renderNow;

    controls.addEventListener('change', renderNow);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackReason('3D graphics context was interrupted. Click retry to restore.');
      setWebglStatus('fallback');
      onReadyRef.current?.(false);
    };
    const handleContextRestored = () => {
      setWebglStatus('ready');
      onReadyRef.current?.(true);
      renderNow();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nextW = Math.max(200, container.clientWidth);
      const nextH = Math.max(200, container.clientHeight);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      renderNow();
    });
    resizeObserver.observe(container);

    // Paced Animation Loop (GPU: rAF; Software WebGL: bounded fence-synced afterDraw)
    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        polls += 1;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED && polls < 8) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 75);
        }
      };
      frameId = window.setTimeout(poll, 8);
    };

    const tick = () => {
      loopScheduled = false;
      if (!isRenderActive()) {
        canvas.setAttribute('data-render-active', 'false');
        return;
      }
      const now = performance.now();
      const delta = Math.min(0.1, Math.max(0.016, (now - lastTs) / 1000));
      lastTs = now;

      let activePulse: OperativeContextualPulse | null = null;
      if (contextualEventRef.current) {
        const progress =
          (now - contextualEventRef.current.startedAt) / contextualEventRef.current.durationMs;
        if (progress >= 1) {
          contextualEventRef.current = null;
        } else {
          activePulse = {
            type: contextualEventRef.current.type,
            progress: Math.max(0, progress),
          };
        }
      }

      if (!pausedRef.current) {
        elapsed += delta;
        if (hatchingActiveRef.current) {
          const hatchDurationMs = prefersReducedMotion ? 1600 : 4400;
          if (hatchStateRef.current.startedAt === null) {
            hatchStateRef.current.startedAt = now;
          }
          const hatchP = Math.min(1, (now - hatchStateRef.current.startedAt) / hatchDurationMs);
          eggRig.root.visible = hatchP < 0.98;
          const reveal = updateDragonEggAnimation(eggRig, elapsed, hatchP, prefersReducedMotion);

          if (reveal.dragonRevealScale > 0.01) {
            rig.dragonRoot.visible = !customModelGroupRef.current;
            rig.dragonRoot.scale.setScalar(Math.max(0.05, reveal.dragonRevealScale));
            rig.dragonRoot.position.y = reveal.dragonRevealY;
            updateDragonAnimation(
              rig,
              elapsed,
              delta,
              'victory',
              speedRef.current * 1.15,
              lookTargetRef.current,
              { type: 'level_up', progress: Math.min(1, reveal.dragonRevealScale) },
              prefersReducedMotion,
            );
          } else {
            rig.dragonRoot.visible = false;
          }

          if (hatchP >= 1 && !hatchStateRef.current.completed) {
            hatchStateRef.current.completed = true;
            eggRig.root.visible = false;
            rig.dragonRoot.visible = !customModelGroupRef.current;
            rig.dragonRoot.scale.setScalar(1);
            rig.dragonRoot.position.y = 0;
            onHatchCompleteRef.current?.();
          }
        } else if (isEggRef.current) {
          eggRig.root.visible = true;
          rig.dragonRoot.visible = false;
          updateDragonEggAnimation(eggRig, elapsed, 0, prefersReducedMotion);
        } else {
          eggRig.root.visible = false;
          rig.dragonRoot.visible = !customModelGroupRef.current;
          rig.dragonRoot.scale.setScalar(1);
          rig.dragonRoot.position.y = 0;
          updateDragonAnimation(
            rig,
            elapsed,
            delta,
            appearanceRef.current.animation,
            speedRef.current,
            lookTargetRef.current,
            activePulse,
            prefersReducedMotion,
          );
        }
        if (customModelGroupRef.current) {
          customModelGroupRef.current.rotation.y = THREE.MathUtils.damp(
            customModelGroupRef.current.rotation.y,
            lookTargetRef.current.x * 0.35,
            5,
            delta,
          );
          customMixerRef.current?.update(delta);
        }
      }

      controls.update();
      renderer.render(scene, camera);

      frameCount += 1;
      if (frameCount === 1) {
        canvas.setAttribute('data-renderer-ready', 'true');
        setWebglStatus('ready');
        onReadyRef.current?.(true);
      }
      syncCanvasAttrs();

      if (isRenderActive()) {
        loopScheduled = true;
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }
    };

    const resumeLoopIfActive = () => {
      if (isRenderActive()) {
        canvas.setAttribute('data-render-active', 'true');
        if (!loopScheduled) {
          lastTs = performance.now();
          loopScheduled = true;
          if (isSoftwareGl) {
            frameId = window.setTimeout(tick, 16);
          } else {
            frameId = requestAnimationFrame(tick);
          }
        }
      } else {
        canvas.setAttribute('data-render-active', 'false');
      }
    };
    resumeLoopRef.current = resumeLoopIfActive;

    // Automatically pause rendering when scrolled offscreen or browser tab is backgrounded
    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((entry) => entry.isIntersecting);
              resumeLoopIfActive();
            },
            { threshold: 0.05 },
          )
        : null;
    intersectionObserver?.observe(container);

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
      resumeLoopIfActive();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    tick();

    return () => {
      disposed = true;
      renderNowRef.current = null;
      resumeLoopRef.current = null;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', resetLookTarget);
      window.removeEventListener('blur', resetLookTarget);
      canvas.removeEventListener('pointerdown', handleCanvasPointerDown);
      canvas.removeEventListener('pointerup', handleCanvasPointerUp);
      controls.removeEventListener('change', renderNow);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      eggRig.dispose();
      disposeDragonRig(rig);
      bgTexRef.current?.dispose();
      envTarget.dispose();
      renderer.dispose();
      rigRef.current = null;
      eggRigRef.current = null;
      customModelGroupRef.current = null;
      customMixerRef.current = null;
      loadedAssetSlugRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
      rimLightRef.current = null;
      sceneRef.current = null;
      bgTexRef.current = null;
    };
  }, [retryToken, testId]);

  const handleRotateStep = (direction: -1 | 1) => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.root.rotation.y += direction * 0.5;
    renderNowRef.current?.();
  };

  const handleZoomStep = (factor: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const offset = camera.position.clone().sub(controls.target);
    const nextLength = THREE.MathUtils.clamp(
      offset.length() * factor,
      controls.minDistance,
      controls.maxDistance,
    );
    offset.setLength(nextLength);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    renderNowRef.current?.();
  };

  const handleResetView = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const rig = rigRef.current;
    faceCloseupRef.current = false;
    setFaceCloseup(false);
    if (camera && controls) {
      const containerW = mountRef.current?.clientWidth || 640;
      const framing = computeStageCameraFraming(
        appearanceRef.current.stage.bodyScale,
        containerW < 420,
      );
      camera.position.set(framing.camX, framing.camY, framing.camZ);
      controls.target.set(0, framing.targetY, 0);
      controls.update();
    }
    if (rig) {
      rig.root.rotation.y = 0;
    }
    renderNowRef.current?.();
  };

  const handleToggleFaceCloseup = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const rig = rigRef.current;
    if (!camera || !controls || !rig) return;

    if (faceCloseupRef.current) {
      handleResetView();
      return;
    }

    faceCloseupRef.current = true;
    setFaceCloseup(true);
    rig.root.rotation.y = 0;
    rig.root.updateMatrixWorld(true);

    if (isEggRef.current) {
      controls.target.set(0, 0.92, 0.02);
      camera.position.set(0.55, 1.18, 1.72);
    } else {
      const headWorldPos = new THREE.Vector3();
      rig.headGroup.getWorldPosition(headWorldPos);
      const s = Math.max(0.75, appearanceRef.current.stage.bodyScale);
      controls.target.set(headWorldPos.x, headWorldPos.y - 0.02 * s, headWorldPos.z + 0.14 * s);
      camera.position.set(
        headWorldPos.x + 0.44 * s,
        headWorldPos.y + 0.11 * s,
        headWorldPos.z + 1.38 * s,
      );
    }
    controls.update();
    renderNowRef.current?.();
  };

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden select-none ${
        embeddedHud
          ? 'bg-[#060a12]'
          : darkBackdrop
            ? 'rounded-2xl border border-slate-800 bg-[#060a12] shadow-sm'
            : 'rounded-2xl border border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div
        ref={mountRef}
        className={`h-full w-full ${webglStatus === 'fallback' ? 'hidden' : 'block'}`}
      />

      {webglStatus === 'loading' && (
        <div
          className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 ${
            darkBackdrop ? 'bg-[#060a12] text-slate-200' : 'bg-white/95 text-slate-700'
          }`}
        >
          <RefreshCw className="h-5 w-5 animate-spin text-sky-400" />
          <span className="text-xs font-medium">Awakening 3D Kali Dragon...</span>
        </div>
      )}

      {webglStatus === 'fallback' && (
        <div
          role="status"
          className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 text-center ${
            darkBackdrop ? 'bg-[#070c16] text-slate-100' : 'bg-slate-50 text-slate-900'
          }`}
        >
          <ShieldAlert className="h-8 w-8 text-amber-500" />
          <div className="space-y-1 max-w-sm">
            <p className="font-display text-base font-bold">
              3D Companion Fallback — {appearance.stage.name}
            </p>
            <p className={`text-xs ${darkBackdrop ? 'text-slate-400' : 'text-slate-600'}`}>
              {fallbackReason || 'Your browser or device cannot initialize a 3D WebGL context right now.'}
            </p>
            <p className="text-xs font-semibold text-sky-400 pt-1">
              Stage {appearance.stage.order}/5 · {appearance.stage.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setWebglStatus('loading');
              setRetryToken((n) => n + 1);
            }}
            className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
          >
            Retry 3D Renderer
          </button>
        </div>
      )}

      {showStageBadge && webglStatus === 'ready' && (
        <div
          data-testid="dragon-viewport-stage-badge"
          className={`pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] shadow-xs ${
            darkBackdrop
              ? 'border-sky-500/30 bg-slate-950/90 text-slate-100'
              : 'border-slate-200/90 bg-white/95 text-slate-800'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span className="font-display font-bold">
            {hatchingActive
              ? 'Hatching!'
              : isEgg
                ? 'Dragon Egg'
                : appearance.stage.name}
          </span>
          <span className={darkBackdrop ? 'text-slate-600' : 'text-slate-300'}>·</span>
          <span className={`font-medium ${darkBackdrop ? 'text-sky-300' : 'text-sky-700'}`}>
            {hatchingActive
              ? 'Baby Dragon Emerging'
              : isEgg
                ? 'Unhatched · 0 XP'
                : appearance.stage.title}
          </span>
        </div>
      )}

      {showControls && webglStatus === 'ready' && (
        <div
          role="toolbar"
          aria-label="3D dragon viewport controls"
          className={`absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border px-1.5 py-1 shadow-sm ${
            darkBackdrop
              ? 'border-sky-500/25 bg-slate-950/90 text-slate-200'
              : 'border-slate-200 bg-white/95 text-slate-700'
          } ${compact ? 'max-w-[96%]' : 'max-w-[94%]'}`}
        >
          <button
            type="button"
            onClick={() => handleRotateStep(-1)}
            aria-label="Rotate dragon left"
            title="Turn Left"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              darkBackdrop ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleRotateStep(1)}
            aria-label="Rotate dragon right"
            title="Turn Right"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              darkBackdrop ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <div className={`mx-0.5 h-3.5 w-px ${darkBackdrop ? 'bg-slate-700' : 'bg-slate-200'}`} />
          <button
            type="button"
            onClick={() => handleZoomStep(0.86)}
            aria-label="Zoom in dragon"
            title="Zoom In"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              darkBackdrop ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(1.16)}
            aria-label="Zoom out dragon"
            title="Zoom Out"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              darkBackdrop ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="dragon-face-closeup-btn"
            onClick={handleToggleFaceCloseup}
            aria-label={faceCloseup ? 'Return to full dragon view' : 'Inspect dragon face close-up'}
            title={faceCloseup ? 'Full Body View' : 'Close-Up Face Inspect'}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              faceCloseup
                ? 'bg-sky-600 text-white'
                : darkBackdrop
                  ? 'text-slate-300 hover:bg-slate-800'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Focus className="h-3 w-3" />
            {compact ? (faceCloseup ? 'Full' : 'Face') : faceCloseup ? 'Full View' : 'Face Close-Up'}
          </button>
          <div className={`mx-0.5 h-3.5 w-px ${darkBackdrop ? 'bg-slate-700' : 'bg-slate-200'}`} />
          <button
            type="button"
            onClick={() => setTrackCursor((v) => !v)}
            aria-label={trackCursor ? 'Disable cursor tracking' : 'Enable cursor tracking'}
            title="Cursor-aware gaze tracking"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              trackCursor
                ? 'bg-sky-600 text-white'
                : darkBackdrop
                  ? 'text-slate-300 hover:bg-slate-800'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Crosshair className="h-3 w-3" />
            {compact ? (trackCursor ? 'Gaze' : 'Off') : trackCursor ? 'Gaze On' : 'Gaze Off'}
          </button>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-label={isPaused ? 'Resume dragon animation' : 'Pause dragon animation'}
            title={isPaused ? 'Resume Animation' : 'Pause Animation'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
              darkBackdrop ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          {!compact && (
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Recenter dragon view"
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                darkBackdrop ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Recenter
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export type { OperativeAnimationKey, OperativeContextualEventType };
