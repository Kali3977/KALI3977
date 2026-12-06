import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useFeatureControls } from '../../context/FeatureControlContext';
import { resolveMotionProfile } from '../../lib/domain/cyber-story';
import {
  BRAIN_DISCOVERIES_400,
  BRAIN_REGIONS,
  computeDiscoveryProgress,
  computeFocusCameraPose,
  computeZoomLevel,
  DEFAULT_CAMERA_POSITION,
  DEFAULT_CAMERA_TARGET,
  getDiscoveryById,
  getRegionById,
  getVisibleCalloutDiscoveries,
  getZoomLevelMeta,
  MAX_CAMERA_DISTANCE,
  MIN_CAMERA_DISTANCE,
  popNavHistory,
  pushNavHistory,
  searchDiscoveries,
  ZOOM_LEVELS,
  type BrainComponentStats,
  type BrainNavSnapshot,
  type BrainRegionId,
  type Vec3Tuple,
  type ZoomLevel,
} from '../../lib/brain3d/discoveryCatalog400';
import { buildCyberNeuralBrain } from '../../lib/brain3d/brainGeometry';
import { buildMicroDiscoveryFleet } from '../../lib/brain3d/cyberMicroAssets';
import { BrainInfoPanel } from './BrainInfoPanel';
import { BrainSvgFallback } from './BrainSvgFallback';

export interface CyberHeroDomainItem {
  id: string;
  label: string;
  category: string;
  count: number;
}

interface CyberHero3DProps {
  domains: CyberHeroDomainItem[];
  onSelectDomain: (category: string) => void;
  className?: string;
}

interface CameraFlightGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

interface SceneController {
  flyTo: (position: Vec3Tuple, target: Vec3Tuple) => void;
  zoomBy: (delta: number) => void;
  orbitBy: (deltaAzimuth: number, deltaPolar: number) => void;
  setZoomDistance: (distance: number) => void;
  resetView: () => void;
  triggerResize: () => void;
  getStats: () => BrainComponentStats;
}

// Reusable scratch math helpers (zero per-frame GC allocations)
const _scratchRayMouse = new THREE.Vector2();
const _scratchVec = new THREE.Vector3();
const _scratchNormal = new THREE.Vector3();
const _scratchCamDir = new THREE.Vector3();

function detectWebGLSupport(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof document === 'undefined') {
    return { supported: false, isSoftwareGl: true };
  }
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const unmasked = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    const basic = String(gl.getParameter(gl.RENDERER) || '');
    const gpu = `${unmasked} ${basic}`;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl =
      /SwiftShader|Subzero|llvmpipe|softpipe|Software|Basic Render|Mesa|ANGLE.*Google/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(6, 18, 36, 0.78)');
  grad.addColorStop(0.42, 'rgba(14, 116, 144, 0.24)');
  grad.addColorStop(0.75, 'rgba(6, 10, 18, 0.08)');
  grad.addColorStop(1, 'rgba(6, 10, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const CyberHero3D: React.FC<CyberHero3DProps> = ({
  onSelectDomain,
  className = '',
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const inlineAnchorRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);
  const [portalHost] = useState<HTMLDivElement | null>(() =>
    typeof document !== 'undefined' ? document.createElement('div') : null,
  );

  // Label DOM element refs updated directly inside the render loop (zero 60Hz setState)
  const regionLabelRefs = useRef<Map<BrainRegionId, HTMLButtonElement | null>>(new Map());
  const discoveryLabelRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());

  const [webglInfo] = useState(() => detectWebGLSupport());
  const [webglFailed, setWebglFailed] = useState(false);

  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>(1);
  const [activeRegionId, setActiveRegionId] = useState<BrainRegionId | null>(null);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [hoveredTargetLabel, setHoveredTargetLabel] = useState<string | null>(null);
  const [discoveredIds, setDiscoveredIds] = useState<Set<string>>(() => new Set());
  const [navHistory, setNavHistory] = useState<BrainNavSnapshot[]>([]);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [componentStats, setComponentStats] = useState<BrainComponentStats | null>(null);
  const [buildDurationMs, setBuildDurationMs] = useState<number>(0);

  // Reactive UI state mirrored in refs so the mounted-once Three.js loop reads fresh values
  const uiStateRef = useRef({
    zoomLevel: 1 as ZoomLevel,
    activeRegionId: null as BrainRegionId | null,
    selectedObjectId: null as string | null,
    hoveredId: null as string | null,
    hoveredRegionId: null as BrainRegionId | null,
    reducedMotion: false,
  });

  useEffect(() => {
    uiStateRef.current.zoomLevel = zoomLevel;
    uiStateRef.current.activeRegionId = activeRegionId;
    uiStateRef.current.selectedObjectId = selectedObjectId;
    uiStateRef.current.reducedMotion = reducedMotion;
  }, [zoomLevel, activeRegionId, selectedObjectId, reducedMotion]);

  const motionProfile = useMemo(() => {
    const hardwareConcurrency =
      typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
    return resolveMotionProfile({
      reducedMotion,
      animationsEnabled: isFeatureEnabled('animationSystem'),
      webglSupported: webglInfo.supported && !webglFailed,
      isLowMemoryDevice: hardwareConcurrency <= 2,
      viewportWidth,
    });
  }, [reducedMotion, webglInfo.supported, webglFailed, isFeatureEnabled]);

  const use3D = motionProfile !== 'reduced-svg' && !webglFailed;

  const selectedObject = useMemo(() => getDiscoveryById(selectedObjectId), [selectedObjectId]);
  const selectedRegion = useMemo(
    () => (selectedObject ? getRegionById(selectedObject.regionId) : getRegionById(activeRegionId)),
    [selectedObject, activeRegionId],
  );
  const visibleCallouts = useMemo(
    () => getVisibleCalloutDiscoveries(zoomLevel, activeRegionId, selectedObjectId),
    [zoomLevel, activeRegionId, selectedObjectId],
  );
  const visibleCalloutsRef = useRef(visibleCallouts);
  useEffect(() => {
    visibleCalloutsRef.current = visibleCallouts;
  }, [visibleCallouts]);

  const searchResults = useMemo(() => {
    if (!searchOpen) return [];
    return searchDiscoveries(searchQuery).slice(0, 32);
  }, [searchOpen, searchQuery]);

  const progress = useMemo(() => computeDiscoveryProgress(discoveredIds), [discoveredIds]);
  const zoomMeta = useMemo(() => getZoomLevelMeta(zoomLevel), [zoomLevel]);

  const markDiscovered = useCallback((objectId: string) => {
    setDiscoveredIds((prev) => {
      if (prev.has(objectId)) return prev;
      const next = new Set(prev);
      next.add(objectId);
      return next;
    });
  }, []);

  const recordHistory = useCallback(() => {
    setNavHistory((prev) =>
      pushNavHistory(prev, {
        zoomLevel: uiStateRef.current.zoomLevel,
        regionId: uiStateRef.current.activeRegionId,
        objectId: uiStateRef.current.selectedObjectId,
      }),
    );
  }, []);

  const flyToDiscoveryAtLevel = useCallback(
    (objectId: string, level: ZoomLevel) => {
      const obj = getDiscoveryById(objectId);
      if (!obj) return;
      const lift = level === 5 ? 0.38 : level === 4 ? 0.26 : 0.10;
      const dist =
        level === 5 ? 1.18 : level === 4 ? 1.72 : level === 3 ? 2.38 : level === 2 ? 3.65 : 5.05;
      const raisedAnchor: Vec3Tuple = {
        x: obj.anchor.x + obj.normal.x * lift,
        y: obj.anchor.y + obj.normal.y * lift,
        z: obj.anchor.z + obj.normal.z * lift,
      };
      const pose = computeFocusCameraPose(raisedAnchor, obj.normal, dist, level >= 4 ? 1.0 : 0.96);
      controllerRef.current?.flyTo(pose.position, pose.target);
    },
    [],
  );

  const handleFocusRegion = useCallback(
    (regionId: BrainRegionId, skipHistory = false) => {
      const region = getRegionById(regionId);
      if (!region) return;
      if (!skipHistory) recordHistory();
      setSelectedObjectId(null);
      setActiveRegionId(regionId);
      setSearchOpen(false);
      const pose = computeFocusCameraPose(region.anchor, region.normal, region.focusDistance);
      controllerRef.current?.flyTo(pose.position, pose.target);
    },
    [recordHistory],
  );

  const handleFocusObject = useCallback(
    (objectId: string, targetZoom: ZoomLevel = 3, skipHistory = false) => {
      const obj = getDiscoveryById(objectId);
      if (!obj) return;
      if (!skipHistory) recordHistory();
      setActiveRegionId(obj.regionId);
      setSelectedObjectId(obj.id);
      setSearchOpen(false);
      markDiscovered(obj.id);
      flyToDiscoveryAtLevel(obj.id, targetZoom);
    },
    [markDiscovered, recordHistory, flyToDiscoveryAtLevel],
  );

  const handleResetView = useCallback(() => {
    setSelectedObjectId(null);
    setActiveRegionId(null);
    setNavHistory([]);
    setSearchOpen(false);
    controllerRef.current?.resetView();
  }, []);

  const handleGoBack = useCallback(() => {
    setNavHistory((prev) => {
      const { previous, remaining } = popNavHistory(prev);
      if (!previous) {
        setSelectedObjectId(null);
        setActiveRegionId(null);
        controllerRef.current?.resetView();
        return [];
      }
      if (previous.objectId) {
        setActiveRegionId(previous.regionId);
        setSelectedObjectId(previous.objectId);
        flyToDiscoveryAtLevel(previous.objectId, previous.zoomLevel);
      } else if (previous.regionId) {
        const reg = getRegionById(previous.regionId);
        setSelectedObjectId(null);
        setActiveRegionId(previous.regionId);
        if (reg) {
          const pose = computeFocusCameraPose(reg.anchor, reg.normal, reg.focusDistance);
          controllerRef.current?.flyTo(pose.position, pose.target);
        }
      } else {
        setSelectedObjectId(null);
        setActiveRegionId(null);
        controllerRef.current?.resetView();
      }
      return remaining;
    });
  }, [flyToDiscoveryAtLevel]);

  const handleJumpZoomLevel = useCallback(
    (level: ZoomLevel) => {
      const meta = getZoomLevelMeta(level);
      // If user clicks L3/L4/L5 without an object selected, automatically focus a featured flagship discovery!
      if (level >= 3) {
        let targetObjId = uiStateRef.current.selectedObjectId;
        if (!targetObjId) {
          const regId = uiStateRef.current.activeRegionId ?? 'prefrontal-cortex';
          const regItems = BRAIN_DISCOVERIES_400.filter((d) => d.regionId === regId);
          const flagship = regItems.find((d) => d.featured) ?? BRAIN_DISCOVERIES_400[0];
          targetObjId = flagship.id;
          setActiveRegionId(flagship.regionId);
          setSelectedObjectId(flagship.id);
          markDiscovered(flagship.id);
        }
        flyToDiscoveryAtLevel(targetObjId, level);
        return;
      }

      if (level === 2 && !uiStateRef.current.activeRegionId) {
        handleFocusRegion('prefrontal-cortex');
        return;
      }

      if (level === 1) {
        handleResetView();
        return;
      }

      controllerRef.current?.setZoomDistance(meta.targetDistance);
    },
    [flyToDiscoveryAtLevel, handleFocusRegion, handleResetView, markDiscovered],
  );

  const handleClosePanel = useCallback(() => {
    setSelectedObjectId(null);
    if (zoomLevel <= 2) {
      setActiveRegionId(null);
    }
  }, [zoomLevel]);

  // Keep latest callbacks in refs for Three.js pointer click handlers
  const callbacksRef = useRef({
    focusRegion: handleFocusRegion,
    focusObject: handleFocusObject,
  });
  useEffect(() => {
    callbacksRef.current.focusRegion = handleFocusRegion;
    callbacksRef.current.focusObject = handleFocusObject;
  }, [handleFocusRegion, handleFocusObject]);

  // Refresh measured component stats whenever inspector opens or zoom/selection loads new modules
  useEffect(() => {
    if (controllerRef.current) {
      setComponentStats(controllerRef.current.getStats());
    }
  }, [inspectorOpen, zoomLevel, selectedObjectId, activeRegionId]);

  // Mount persistent portalHost either inline OR on document.body for Fullscreen without unmounting WebGL
  useEffect(() => {
    if (!portalHost) return;
    const inlineParent = inlineAnchorRef.current;

    if (isFullscreen) {
      portalHost.className = 'fixed inset-0 z-[9999] h-screen w-screen bg-[#060a11]';
      document.body.appendChild(portalHost);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const raf = window.requestAnimationFrame(() => controllerRef.current?.triggerResize());
      const timer = window.setTimeout(() => controllerRef.current?.triggerResize(), 45);
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(timer);
        document.body.style.overflow = prevOverflow;
      };
    }

    portalHost.className = 'h-full w-full';
    if (inlineParent && portalHost.parentElement !== inlineParent) {
      inlineParent.appendChild(portalHost);
    }
    const raf = window.requestAnimationFrame(() => controllerRef.current?.triggerResize());
    const timer = window.setTimeout(() => controllerRef.current?.triggerResize(), 45);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [isFullscreen, portalHost]);

  useEffect(() => {
    return () => {
      if (portalHost && portalHost.parentElement) {
        portalHost.parentElement.removeChild(portalHost);
      }
    };
  }, [portalHost]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
        } else if (inspectorOpen) {
          setInspectorOpen(false);
        } else if (selectedObjectId || activeRegionId) {
          setSelectedObjectId(null);
          setActiveRegionId(null);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
        return;
      }

      const stageEl = stageRef.current;
      const isFocusedInside = Boolean(
        isFullscreen || (stageEl && target && stageEl.contains(target)),
      );
      if (!isFocusedInside) return;

      if (event.key === 'h' || event.key === 'H') {
        event.preventDefault();
        setDockCollapsed((prev) => !prev);
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        handleResetView();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        controllerRef.current?.zoomBy(-0.55);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        controllerRef.current?.zoomBy(0.55);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        controllerRef.current?.orbitBy(-0.18, 0);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        controllerRef.current?.orbitBy(0.18, 0);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        controllerRef.current?.orbitBy(0, -0.14);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        controllerRef.current?.orbitBy(0, 0.14);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, selectedObjectId, activeRegionId, searchOpen, inspectorOpen, handleResetView]);

  // Mount Three.js WebGLRenderer & 20,000+ Element Neural Brain ONCE
  useEffect(() => {
    if (!use3D) return;
    const mount = canvasMountRef.current;
    if (!mount) return;

    const buildStartMs = performance.now();
    const { isSoftwareGl } = webglInfo;
    const tier = motionProfile === 'full-3d' ? 'full' : 'lite';

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const initialW = Math.max(280, mount.clientWidth || 640);
    const initialH = Math.max(280, mount.clientHeight || 480);

    renderer.setSize(initialW, initialH, false);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.className = 'block h-full w-full cursor-grab active:cursor-grabbing outline-none';
    canvas.setAttribute('aria-label', 'Interactive 3D cybersecurity neural brain canvas');
    mount.innerHTML = '';
    mount.appendChild(canvas);

    // Scene & deep obsidian cybernetic backdrop
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#05080f');
    scene.fog = new THREE.FogExp2('#05080f', 0.032);

    // Studio PBR Environment Map on all devices so brushed titanium, silver & gold circuits shine
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, initialW / initialH, 0.06, 48);
    camera.position.set(
      DEFAULT_CAMERA_POSITION.x,
      DEFAULT_CAMERA_POSITION.y,
      DEFAULT_CAMERA_POSITION.z,
    );

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(
      DEFAULT_CAMERA_TARGET.x,
      DEFAULT_CAMERA_TARGET.y,
      DEFAULT_CAMERA_TARGET.z,
    );
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.minDistance = MIN_CAMERA_DISTANCE;
    controls.maxDistance = MAX_CAMERA_DISTANCE;
    controls.minPolarAngle = 0.14;
    controls.maxPolarAngle = Math.PI - 0.14;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.92;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.autoRotate = !isSoftwareGl && !uiStateRef.current.reducedMotion;
    controls.autoRotateSpeed = 0.38;
    controls.update();

    // High-Contrast Sculptural Metallic Studio Lighting (preserves deep obsidian sulci & crisp highlights)
    const hemiLight = new THREE.HemisphereLight(0x8ec5ff, 0x050810, 0.42);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xeef6ff, 1.78);
    keyLight.position.set(-4.2, 5.4, 4.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1.0;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -2.2;
      keyLight.shadow.camera.right = 2.2;
      keyLight.shadow.camera.top = 2.2;
      keyLight.shadow.camera.bottom = -2.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimCyan = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimCyan.position.set(4.8, 2.4, -4.2);
    scene.add(rimCyan);

    const subViolet = new THREE.DirectionalLight(0x8b5cf6, 0.95);
    subViolet.position.set(-2.8, -3.0, -3.2);
    scene.add(subViolet);

    const frontGlowFill = new THREE.PointLight(0x06b6d4, 0.55, 6.8, 2);
    frontGlowFill.position.set(0.2, 0.45, 2.8);
    scene.add(frontGlowFill);

    // Depth-aware ambient floating cybersecurity telemetry dust particles (180 subtle motes)
    const dustCount = 180;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 2.1 + (i % 7) * 0.36;
      const theta = i * 2.39996;
      const y = ((i % 29) / 29 - 0.5) * 3.2;
      dustPositions[i * 3] = Math.cos(theta) * r;
      dustPositions[i * 3 + 1] = y;
      dustPositions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0x38bdf8,
      size: 0.022,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeom, dustMat);
    scene.add(dustPoints);

    // Grounding: soft cyan-dark contact shadow disc directly below the brainstem
    const shadowTex = createContactShadowTexture();
    const shadowPlaneGeom = new THREE.PlaneGeometry(3.6, 3.6);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeom, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, -1.22, -0.08);
    scene.add(shadowPlane);

    // Assemble the 20,000+ Element Cybernetic Brain + 400 Interactive Discovery Fleet
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const brain = buildCyberNeuralBrain({ tier, maxAnisotropy, isSoftwareGl });
    const fleet = buildMicroDiscoveryFleet({ maxAnisotropy, isSoftwareGl });

    const heroAssembly = new THREE.Group();
    heroAssembly.name = 'CyberNeuralBrainAssembly';
    heroAssembly.add(brain.root);
    heroAssembly.add(fleet.root);
    scene.add(heroAssembly);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const measuredBuildMs = Math.round(performance.now() - buildStartMs);
    setBuildDurationMs(measuredBuildMs);
    setComponentStats(
      brain.getComponentStats(fleet.discoverySocketsMesh.count, fleet.getLoadedAssetModuleCount()),
    );

    // Raycasting strictly on Layer 1 hit meshes (400 instanced discovery hit proxies + 7 region proxies)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let flightGoal: CameraFlightGoal | null = null;
    let userInteracted = false;
    let lastReportedZoomLevel: ZoomLevel = 1;
    let lastHoveredKey = '';
    let lastRaycastMs = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const handleControlsStart = () => {
      flightGoal = null;
      userInteracted = true;
      controls.autoRotate = false;
    };
    controls.addEventListener('start', handleControlsStart);

    const setTargetDistance = (targetDistance: number) => {
      const clamped = THREE.MathUtils.clamp(targetDistance, MIN_CAMERA_DISTANCE, MAX_CAMERA_DISTANCE);
      const dir = camera.position.clone().sub(controls.target);
      if (dir.lengthSq() < 0.0001) dir.set(0, 0.3, 1);
      dir.normalize().multiplyScalar(clamped);
      flightGoal = {
        position: controls.target.clone().add(dir),
        target: controls.target.clone(),
      };
      controls.autoRotate = false;
    };

    let isVisible = true;
    let contextLost = false;

    const handleResize = () => {
      const w = Math.max(240, mount.clientWidth || 640);
      const h = Math.max(240, mount.clientHeight || 480);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      // Reparenting into fullscreen body can transiently trigger IntersectionObserver=false; restore & paint immediately
      isVisible = true;
      if (!contextLost) {
        renderer.render(scene, camera);
      }
    };

    controllerRef.current = {
      flyTo: (pos, tgt) => {
        controls.autoRotate = false;
        flightGoal = {
          position: new THREE.Vector3(pos.x, pos.y, pos.z),
          target: new THREE.Vector3(tgt.x, tgt.y, tgt.z),
        };
      },
      zoomBy: (delta) => {
        const currentDist = camera.position.distanceTo(controls.target);
        setTargetDistance(currentDist + delta);
      },
      orbitBy: (deltaAzimuth, deltaPolar) => {
        flightGoal = null;
        controls.autoRotate = false;
        const offset = camera.position.clone().sub(controls.target);
        const spherical = new THREE.Spherical().setFromVector3(offset);
        spherical.theta += deltaAzimuth;
        spherical.phi = THREE.MathUtils.clamp(spherical.phi + deltaPolar, 0.2, Math.PI - 0.2);
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      },
      setZoomDistance: (distance) => {
        setTargetDistance(distance);
      },
      resetView: () => {
        userInteracted = false;
        flightGoal = {
          position: new THREE.Vector3(
            DEFAULT_CAMERA_POSITION.x,
            DEFAULT_CAMERA_POSITION.y,
            DEFAULT_CAMERA_POSITION.z,
          ),
          target: new THREE.Vector3(
            DEFAULT_CAMERA_TARGET.x,
            DEFAULT_CAMERA_TARGET.y,
            DEFAULT_CAMERA_TARGET.z,
          ),
        };
        controls.autoRotate = !isSoftwareGl && !uiStateRef.current.reducedMotion;
      },
      triggerResize: handleResize,
      getStats: () =>
        brain.getComponentStats(fleet.discoverySocketsMesh.count, fleet.getLoadedAssetModuleCount()),
    };

    // O(1) Pointer picking across ALL 400 instanced discovery objects + 7 anatomical regions
    const pickAtClient = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _scratchRayMouse.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(_scratchRayMouse, camera);
      const hits = raycaster.intersectObjects(fleet.hitMeshes, false);
      if (hits.length === 0) return null;

      const currentZoom = uiStateRef.current.zoomLevel;
      // Prefer direct discovery hit when zoomed in (Level 2+) or when clicking directly on an instanced socket
      const instHit = hits.find(
        (h) => h.object.userData?.kind === 'discovery-instanced' && typeof h.instanceId === 'number',
      );
      if (instHit && typeof instHit.instanceId === 'number' && (currentZoom >= 2 || hits[0] === instHit)) {
        const obj = BRAIN_DISCOVERIES_400[instHit.instanceId];
        if (obj) {
          return { kind: 'discovery' as const, id: obj.id, regionId: obj.regionId };
        }
      }

      const regHit = hits.find((h) => h.object.userData?.kind === 'region');
      if (regHit) {
        return regHit.object.userData as { kind: 'region'; regionId: BrainRegionId };
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastMs < 48) return;
      lastRaycastMs = now;

      const hit = pickAtClient(e.clientX, e.clientY);
      if (!hit) {
        if (lastHoveredKey !== '') {
          lastHoveredKey = '';
          uiStateRef.current.hoveredId = null;
          uiStateRef.current.hoveredRegionId = null;
          canvas.style.cursor = 'grab';
          setHoveredTargetLabel(null);
        }
        return;
      }

      if (hit.kind === 'discovery') {
        const key = `d:${hit.id}`;
        if (key !== lastHoveredKey) {
          lastHoveredKey = key;
          uiStateRef.current.hoveredId = hit.id;
          uiStateRef.current.hoveredRegionId = hit.regionId;
          canvas.style.cursor = 'pointer';
          const obj = getDiscoveryById(hit.id);
          setHoveredTargetLabel(obj ? `${obj.name} · ${obj.categoryName}` : null);
        }
      } else {
        const key = `r:${hit.regionId}`;
        if (key !== lastHoveredKey) {
          lastHoveredKey = key;
          uiStateRef.current.hoveredId = null;
          uiStateRef.current.hoveredRegionId = hit.regionId;
          canvas.style.cursor = 'pointer';
          const reg = getRegionById(hit.regionId);
          setHoveredTargetLabel(reg ? `${reg.name} · ${reg.categoryName}` : null);
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;
      const hit = pickAtClient(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.kind === 'discovery') {
        callbacksRef.current.focusObject(hit.id, 3);
      } else {
        callbacksRef.current.focusRegion(hit.regionId);
      }
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        // Keep rendering active while mounted in fullscreen portal even during DOM reparenting
        const rect = mount.getBoundingClientRect();
        isVisible = entry.isIntersecting || (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight);
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(mount);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      handleResize();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    // Direct DOM projection helper (zero 60Hz React renders; keeps viewport crisp and uncluttered)
    const updateProjectedLabels = (width: number, height: number, currentZoom: ZoomLevel) => {
      const marginX = 56;
      const marginY = 48;
      _scratchCamDir.copy(camera.position).normalize();

      if (currentZoom === 1) {
        for (const region of BRAIN_REGIONS) {
          const el = regionLabelRefs.current.get(region.id);
          if (!el) continue;

          _scratchNormal.set(region.normal.x, region.normal.y, region.normal.z).normalize();
          const facing = _scratchNormal.dot(_scratchCamDir);

          // Push subtly outward so L1 region tags frame the silhouette without obscuring cortical folds
          _scratchVec.set(region.anchor.x * 1.24, region.anchor.y * 1.24, region.anchor.z * 1.24);
          _scratchVec.project(camera);

          const inFront = facing > 0.16 && _scratchVec.z < 1;
          const sx = (_scratchVec.x * 0.5 + 0.5) * width;
          const sy = (-_scratchVec.y * 0.5 + 0.5) * height;
          const inBounds = sx > marginX && sx < width - marginX && sy > marginY && sy < height - 80;

          if (inFront && inBounds) {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
          } else {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        }
      }

      if (currentZoom === 2 || currentZoom === 3) {
        const selectedId = uiStateRef.current.selectedObjectId;
        const callouts = visibleCalloutsRef.current;
        for (let i = 0; i < callouts.length; i++) {
          const obj = callouts[i];
          const el = discoveryLabelRefs.current.get(obj.id);
          if (!el) continue;

          // At Level 3, hide the selected object's own floating pill so its 3D model stays 100% unobstructed
          if (currentZoom === 3 && obj.id === selectedId) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            continue;
          }

          _scratchNormal.set(obj.normal.x, obj.normal.y, obj.normal.z).normalize();
          const facing = _scratchNormal.dot(_scratchCamDir);

          _scratchVec.set(
            obj.anchor.x + obj.normal.x * 0.15,
            obj.anchor.y + obj.normal.y * 0.15,
            obj.anchor.z + obj.normal.z * 0.15,
          );
          _scratchVec.project(camera);

          const inFront = facing > 0.12 && _scratchVec.z < 1;
          const sx = (_scratchVec.x * 0.5 + 0.5) * width;
          const sy = (-_scratchVec.y * 0.5 + 0.5) * height;
          const inBounds = sx > 48 && sx < width - 48 && sy > 44 && sy < height - 84;

          if (inFront && inBounds) {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
          } else {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        }
      }
    };

    // Software-WebGL friendly render loop using fenceSync + 80ms pacing
    let disposed = false;
    let frameId = 0;
    let lastTimeMs = performance.now();
    let elapsedSec = 0;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - lastTimeMs) / 1000);
      const dt = Math.min(0.05, rawDt);
      const flightDt = Math.min(0.25, rawDt);
      lastTimeMs = now;

      const mountVisible = mount.isConnected && mount.clientWidth > 0 && mount.clientHeight > 0;
      if ((!isVisible && !mountVisible) || contextLost) {
        frameId = window.setTimeout(tick, 180);
        return;
      }

      elapsedSec += dt;

      // 1. Smooth damped camera flight (converges fast and accurately on both GPU and SwiftShader)
      if (flightGoal) {
        const alpha = isSoftwareGl
          ? Math.min(1, flightDt * 7.5)
          : 1 - Math.exp(-7.5 * flightDt);
        camera.position.lerp(flightGoal.position, alpha);
        controls.target.lerp(flightGoal.target, alpha);

        const posErr = camera.position.distanceTo(flightGoal.position);
        const tgtErr = controls.target.distanceTo(flightGoal.target);
        if (posErr < 0.04 && tgtErr < 0.03) {
          camera.position.copy(flightGoal.position);
          controls.target.copy(flightGoal.target);
          flightGoal = null;
        }
      }

      controls.update();

      // 2. Compute 5-level zoom state & continuous detail factor
      const camDist = camera.position.distanceTo(controls.target);
      const nextZoom = computeZoomLevel(camDist);
      if (nextZoom !== lastReportedZoomLevel) {
        lastReportedZoomLevel = nextZoom;
        uiStateRef.current.zoomLevel = nextZoom;
        setZoomLevel(nextZoom);
      }

      const zoomDetailFactor = THREE.MathUtils.clamp((5.2 - camDist) / (5.2 - 1.15), 0, 1);

      // Gentle ambient motion on brain & dust field
      if (!uiStateRef.current.reducedMotion && !userInteracted && nextZoom === 1) {
        heroAssembly.position.y = Math.sin(elapsedSec * 0.85) * 0.02;
      } else {
        heroAssembly.position.y = THREE.MathUtils.damp(heroAssembly.position.y, 0, 6, dt);
      }
      dustPoints.rotation.y = elapsedSec * 0.035;

      // 3. Update 20,000+ element shader pulses & traveling signal packets
      const activeReg = uiStateRef.current.activeRegionId ?? uiStateRef.current.hoveredRegionId;
      brain.updatePulses(elapsedSec, zoomDetailFactor, activeReg);

      // 4. Update lazy-loaded L2/L3 hardware, L4 exploded internal subsystems & L5 microscopic silicon die
      fleet.updateExplorationState({
        elapsedSec,
        dt,
        zoomLevel: nextZoom,
        activeRegionId: uiStateRef.current.activeRegionId,
        selectedObjectId: uiStateRef.current.selectedObjectId,
        hoveredId: uiStateRef.current.hoveredId,
      });

      // 5. Render frame
      renderer.render(scene, camera);

      // 6. Project curated 2D hotspots directly into DOM transforms
      updateProjectedLabels(mount.clientWidth || initialW, mount.clientHeight || initialH, nextZoom);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controllerRef.current = null;

      // Unload dynamic L4/L5 assemblies cleanly before global disposal
      fleet.updateExplorationState({
        elapsedSec: 0,
        dt: 0,
        zoomLevel: 1,
        activeRegionId: null,
        selectedObjectId: null,
        hoveredId: null,
      });

      controls.removeEventListener('start', handleControlsStart);
      controls.dispose();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      for (const g of brain.disposables.geometries) g.dispose();
      for (const m of brain.disposables.materials) m.dispose();
      for (const t of brain.disposables.textures) t.dispose();
      for (const g of fleet.disposables.geometries) g.dispose();
      for (const m of fleet.disposables.materials) m.dispose();
      for (const t of fleet.disposables.textures) t.dispose();
      dustGeom.dispose();
      dustMat.dispose();
      shadowPlaneGeom.dispose();
      shadowPlaneMat.dispose();
      shadowTex.dispose();
      envRT.dispose();

      renderer.dispose();
      if (canvas.parentElement === mount) {
        mount.removeChild(canvas);
      }
    };
  }, [use3D, webglInfo, motionProfile]);

  const containerClasses = isFullscreen
    ? 'relative h-full w-full overflow-hidden bg-[#060a11]'
    : `relative h-[460px] sm:h-[520px] lg:h-[560px] w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-[#060a11] shadow-2xl ${className}`;

  if (!use3D) {
    return (
      <div ref={stageRef} data-testid="cyber-hero-3d-stage" className={containerClasses}>
        <BrainSvgFallback
          activeRegionId={activeRegionId}
          selectedObject={selectedObject}
          selectedRegion={selectedRegion}
          zoomLevel={zoomLevel}
          discoveredIds={discoveredIds}
          onSelectRegion={(id) => handleFocusRegion(id)}
          onSelectObject={(id, z) => handleFocusObject(id, z)}
          onJumpZoomLevel={handleJumpZoomLevel}
          onOpenDomain={onSelectDomain}
          onClosePanel={handleClosePanel}
        />
      </div>
    );
  }

  const stageElement = (
    <div
      ref={stageRef}
      tabIndex={0}
      role="region"
      aria-label="Interactive 3D Cybersecurity Neural Brain"
      data-testid="cyber-hero-3d-stage"
      data-zoom-level={zoomLevel}
      data-active-region={activeRegionId ?? ''}
      data-selected-object={selectedObjectId ?? ''}
      data-discovered-count={progress.discoveredCount}
      data-element-count={componentStats?.totalGeneratedElements ?? 0}
      data-interactive-count={componentStats?.interactiveDiscoveryCount ?? 0}
      className={`${containerClasses} outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70`}
    >
      {/* Dedicated empty WebGL canvas mount (isolated from React HUD siblings) */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Curated 3D-to-Screen Hotspots (all 400 remain clickable directly on 3D mesh via raycasting) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {zoomLevel === 1 &&
          BRAIN_REGIONS.map((region) => {
            const isSelected = activeRegionId === region.id;
            return (
              <button
                key={region.id}
                ref={(el) => {
                  regionLabelRefs.current.set(region.id, el);
                }}
                type="button"
                onClick={() => handleFocusRegion(region.id)}
                style={{ opacity: 0 }}
                aria-label={`Inspect ${region.name}: ${region.categoryName}`}
                className={`pointer-events-auto absolute left-0 top-0 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] font-medium tracking-tight transition-colors duration-150 ${
                  isSelected
                    ? 'border-cyan-400/90 bg-[#0a1320]/95 text-white'
                    : 'border-slate-700/75 bg-[#070c14]/90 text-slate-200 hover:border-cyan-400/75 hover:text-white'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: region.accentHex }}
                  aria-hidden="true"
                />
                <span>{region.shortLabel}</span>
              </button>
            );
          })}

        {(zoomLevel === 2 || zoomLevel === 3) &&
          visibleCallouts.map((obj) => {
            const isSelected = selectedObjectId === obj.id;
            const isDiscovered = discoveredIds.has(obj.id);
            return (
              <button
                key={obj.id}
                ref={(el) => {
                  discoveryLabelRefs.current.set(obj.id, el);
                }}
                type="button"
                onClick={() => handleFocusObject(obj.id, 3)}
                style={{ opacity: 0 }}
                aria-label={`Inspect ${obj.name} in ${obj.categoryName}`}
                className={`pointer-events-auto absolute left-0 top-0 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors duration-150 ${
                  isSelected
                    ? 'border-cyan-400 bg-[#0b1523]/95 text-white shadow-lg'
                    : 'border-slate-700/80 bg-[#070c14]/90 text-slate-200 hover:border-cyan-400/75 hover:text-white'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: obj.accentHex }}
                  aria-hidden="true"
                />
                <span>{obj.shortLabel}</span>
                {isDiscovered && (
                  <span className="text-[9px] text-emerald-400" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
      </div>

      {/* Top-Left Minimal Breadcrumb & Live Exploration Depth */}
      <div className="pointer-events-none absolute left-3.5 top-3 z-20 flex max-w-[calc(100%-15rem)] flex-col gap-0.5">
        <nav
          aria-label="Brain exploration breadcrumb"
          className="pointer-events-auto flex flex-wrap items-center gap-1 text-xs font-medium text-slate-300"
        >
          <button
            type="button"
            onClick={handleResetView}
            className={`transition-colors hover:text-cyan-300 ${
              !activeRegionId && !selectedObjectId ? 'font-semibold text-white' : 'text-slate-400'
            }`}
          >
            Cyber Brain
          </button>
          {selectedRegion && (
            <>
              <ChevronRight className="h-3 w-3 text-slate-600" aria-hidden="true" />
              <button
                type="button"
                onClick={() => handleFocusRegion(selectedRegion.id)}
                className={`truncate transition-colors hover:text-cyan-300 ${
                  !selectedObject ? 'font-semibold text-white' : 'text-slate-300'
                }`}
              >
                {selectedRegion.name}
              </button>
            </>
          )}
          {selectedObject && (
            <>
              <ChevronRight className="h-3 w-3 text-slate-600" aria-hidden="true" />
              <span className="truncate font-semibold text-cyan-300">
                {selectedObject.shortLabel}
              </span>
            </>
          )}
        </nav>

        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
          <span data-testid="brain-zoom-indicator" className="font-mono text-cyan-300">
            {zoomMeta.shortLabel} · {zoomMeta.label}
          </span>
          <span aria-hidden="true">·</span>
          <span data-testid="brain-region-indicator" className="truncate max-w-[190px]">
            {hoveredTargetLabel ?? (selectedRegion ? selectedRegion.categoryName : '20,000+ Neural Elements')}
          </span>
          <span aria-hidden="true">·</span>
          <span data-testid="brain-discovery-progress" className="tabular-nums">
            {progress.discoveredCount}/{progress.totalCount} discovered
          </span>
        </div>
      </div>

      {/* Top-Right Compact Navigation & Inspection Toolbar */}
      <div className="pointer-events-auto absolute right-3 top-3 z-20 flex items-center gap-1.5">
        {navHistory.length > 0 && (
          <button
            type="button"
            onClick={handleGoBack}
            aria-label="Go back to previous brain view"
            title="Back"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700/85 bg-[#0a1019]/95 px-2 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-cyan-400/70 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Back</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setSearchOpen((v) => !v);
            setInspectorOpen(false);
          }}
          aria-expanded={searchOpen}
          aria-label="Search 400 cybersecurity discoveries"
          title="Search 400 discoveries"
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            searchOpen
              ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-700/85 bg-[#0a1019]/95 text-slate-200 hover:border-cyan-400/70 hover:text-white'
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden md:inline">400 Index</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setInspectorOpen((v) => !v);
            setSearchOpen(false);
          }}
          aria-expanded={inspectorOpen}
          aria-label="Inspect live 3D component count and metrics"
          title="3D Component Inspection"
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            inspectorOpen
              ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-700/85 bg-[#0a1019]/95 text-slate-200 hover:border-cyan-400/70 hover:text-white'
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span className="hidden lg:inline font-mono tabular-nums">
            {componentStats ? `${(componentStats.totalGeneratedElements / 1000).toFixed(0)}k+` : 'Stats'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset camera to full brain overview"
          title="Reset camera (R)"
          className="inline-flex items-center gap-1 rounded-md border border-slate-700/85 bg-[#0a1019]/95 px-2 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-cyan-400/70 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        <button
          type="button"
          onClick={() => setIsFullscreen((prev) => !prev)}
          aria-label={isFullscreen ? 'Exit fullscreen exploration' : 'Open fullscreen exploration'}
          title={isFullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen exploration'}
          className="inline-flex items-center justify-center rounded-md border border-slate-700/85 bg-[#0a1019]/95 p-1.5 text-slate-200 transition-colors hover:border-cyan-400/70 hover:text-white"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Global Search Popover Across All 400 Cybersecurity Discoveries */}
      {searchOpen && (
        <div
          data-testid="brain-search-popover"
          className="pointer-events-auto absolute right-3 top-14 z-40 flex max-h-[340px] w-[min(320px,calc(100%-1.5rem))] flex-col overflow-hidden rounded-xl border border-slate-700/90 bg-[#0a1019]/97 shadow-2xl"
        >
          <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2">
            <Search className="h-3.5 w-3.5 text-cyan-400" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 400 tools, protocols, PQC, Linux..."
              aria-label="Search 400 cybersecurity discoveries"
              className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Close discovery search"
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-y-auto p-1.5 space-y-1">
            {searchResults.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleFocusObject(item.id, 3)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-slate-800/80"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.accentHex }}
                    />
                    <span className="truncate font-semibold text-slate-100">{item.name}</span>
                  </div>
                  <p className="truncate text-[10.5px] text-slate-400">{item.categoryName}</p>
                </div>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              </button>
            ))}
            {searchResults.length === 0 && (
              <p className="py-4 text-center text-xs text-slate-500">No matching discovery found.</p>
            )}
          </div>
        </div>
      )}

      {/* Real-Time 20,000+ Component Inspection Report Popover */}
      {inspectorOpen && componentStats && (
        <div
          data-testid="brain-component-inspector"
          className="pointer-events-auto absolute right-3 top-14 z-40 w-[min(320px,calc(100%-1.5rem))] rounded-xl border border-cyan-500/40 bg-[#0a1019]/97 p-3.5 text-xs text-slate-200 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-400">
                Live Scene Geometry Audit
              </p>
              <h4 className="font-semibold text-white">Component Inspection Report</h4>
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              aria-label="Close component inspection report"
              className="text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[11px] tabular-nums">
            <dt className="text-slate-400">Neural Nodes</dt>
            <dd className="text-right font-semibold text-cyan-300">
              {componentStats.neuralNodes.toLocaleString()}
            </dd>
            <dt className="text-slate-400">Circuit Segments</dt>
            <dd className="text-right font-semibold text-slate-100">
              {componentStats.circuitPathwaySegments.toLocaleString()}
            </dd>
            <dt className="text-slate-400">Synapse Connectors</dt>
            <dd className="text-right font-semibold text-slate-100">
              {componentStats.synapseConnectors.toLocaleString()}
            </dd>
            <dt className="text-slate-400">Microchip Units</dt>
            <dd className="text-right font-semibold text-slate-100">
              {componentStats.microchipComponents.toLocaleString()}
            </dd>
            <dt className="text-slate-400">Fiber-Optic Strands</dt>
            <dd className="text-right font-semibold text-slate-100">
              {componentStats.fiberOpticStrands.toLocaleString()}
            </dd>
            <dt className="text-slate-400">Surface Micro-Details</dt>
            <dd className="text-right font-semibold text-slate-100">
              {componentStats.surfaceMicroDetails.toLocaleString()}
            </dd>
            <dt className="text-slate-400">Discovery Objects</dt>
            <dd className="text-right font-semibold text-emerald-400">
              {componentStats.cybersecurityDiscoveryObjects.toLocaleString()}
            </dd>
          </dl>
          <div className="mt-2.5 space-y-1 border-t border-slate-800 pt-2 font-mono text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-400">Total Elements</span>
              <span className="font-bold text-white">
                {componentStats.totalGeneratedElements.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Rendered Instances</span>
              <span className="text-cyan-300">
                {componentStats.renderedInstances.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Unique Geometry Types</span>
              <span className="text-slate-200">{componentStats.uniqueGeometryTypes}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Loaded Deep Modules</span>
              <span className="text-slate-200">{componentStats.loadedAssetModules}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Active Animations</span>
              <span className="text-slate-200">{componentStats.activeAnimations}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Scene Build Time</span>
              <span className="text-emerald-400">{buildDurationMs} ms</span>
            </div>
          </div>
        </div>
      )}

      {/* Selected Object / Region Inspector Panel */}
      {(selectedObject || selectedRegion) && !searchOpen && !inspectorOpen && (
        <div className="pointer-events-none absolute bottom-16 right-3 top-14 z-30 flex items-start justify-end">
          <BrainInfoPanel
            selectedObject={selectedObject}
            selectedRegion={selectedRegion}
            zoomLevel={zoomLevel}
            discoveredIds={discoveredIds}
            isFullscreen={isFullscreen}
            onSelectObject={(id, z) => handleFocusObject(id, z ?? 3)}
            onSelectRegion={(id) => handleFocusRegion(id)}
            onJumpZoomLevel={handleJumpZoomLevel}
            onOpenDomain={onSelectDomain}
            onClose={handleClosePanel}
          />
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (zero viewport center occlusion) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-20 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show brain navigation controls' : 'Hide brain navigation controls'}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-t-md border border-b-0 border-slate-700/85 bg-[#0a1019]/96 px-2.5 py-0.5 text-[10px] font-medium text-slate-300 transition-colors hover:text-white"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3 w-3" />
              Show Controls
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              Hide Controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            data-testid="brain-control-dock"
            className="pointer-events-auto flex w-full max-w-[780px] flex-col gap-1.5 rounded-xl border border-slate-700/85 bg-[#0a1019]/96 px-2.5 py-2 shadow-2xl"
          >
            {/* Row 1: 5-Level Zoom Progression + Step Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Zoom depth levels">
                {ZOOM_LEVELS.map((zl) => {
                  const active = zoomLevel === zl.level;
                  return (
                    <button
                      key={zl.level}
                      type="button"
                      onClick={() => handleJumpZoomLevel(zl.level)}
                      aria-pressed={active}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/65'
                          : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
                      }`}
                    >
                      {zl.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => controllerRef.current?.zoomBy(-0.62)}
                  aria-label="Zoom in"
                  title="Zoom in (+)"
                  className="rounded-md border border-slate-700/80 bg-[#101824] p-1 text-slate-300 transition-colors hover:border-cyan-400/60 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.zoomBy(0.62)}
                  aria-label="Zoom out"
                  title="Zoom out (-)"
                  className="rounded-md border border-slate-700/80 bg-[#101824] p-1 text-slate-300 transition-colors hover:border-cyan-400/60 hover:text-white"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Row 2: 7 Anatomical Cybersecurity Regions */}
            <div
              className="flex items-center gap-1 overflow-x-auto border-t border-slate-800/90 pt-1.5"
              role="group"
              aria-label="Anatomical cybersecurity brain regions"
            >
              {BRAIN_REGIONS.map((region) => {
                const isSelected = activeRegionId === region.id;
                return (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => handleFocusRegion(region.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-slate-800 text-white ring-1 ring-cyan-400/60'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: region.accentHex }}
                      aria-hidden="true"
                    />
                    {region.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={inlineAnchorRef} className={isFullscreen ? 'h-[460px] sm:h-[520px] lg:h-[560px] w-full' : 'w-full'}>
      {portalHost ? createPortal(stageElement, portalHost) : stageElement}
    </div>
  );
};

export default CyberHero3D;
