import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  RotateCcw,
  Eye,
  EyeOff,
  Compass,
  Move3d,
  X,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { HardwareDeviceProfile, HardwareHotspot } from '../../lib/domain/hardware-devices';
import {
  buildHardwareModel,
  disposeHardwareModel,
  getCameraPresetPose,
  type BuiltHardwareModel,
  type HardwareCameraPreset,
} from '../../lib/hardware3d';

interface Hardware3DViewerProps {
  device: HardwareDeviceProfile;
  heightClass?: string;
  showHotspotsByDefault?: boolean;
  className?: string;
}

interface ProjectedHotspot {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

const CAMERA_PRESETS: { id: HardwareCameraPreset; label: string }[] = [
  { id: 'three-quarter', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' },
];

const _projVec = new THREE.Vector3();

function detectRendererMode(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof document === 'undefined') return { supported: false, isSoftwareGl: true };
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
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

function readIsDark(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.classList.contains('dark');
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function Hardware3DViewer({
  device,
  heightClass = 'h-[380px] sm:h-[440px]',
  showHotspotsByDefault = true,
  className = '',
}: Hardware3DViewerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => readIsDark());
  const [activePreset, setActivePreset] = useState<HardwareCameraPreset>('three-quarter');
  const [showHotspots, setShowHotspots] = useState<boolean>(showHotspotsByDefault);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [projectedPins, setProjectedPins] = useState<ProjectedHotspot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sceneApiRef = useRef<{
    applyPreset: (preset: HardwareCameraPreset) => void;
    focusHotspot: (hotspot: HardwareHotspot) => void;
    zoomBy: (factor: number) => void;
    setTheme: (dark: boolean) => void;
    requestRender: () => void;
  } | null>(null);

  const selectedHotspot = useMemo(
    () => device.hotspots.find((h) => h.id === selectedHotspotId) ?? null,
    [device.hotspots, selectedHotspotId],
  );

  // Reset selected hotspot when switching devices
  useEffect(() => {
    setSelectedHotspotId(null);
    setActivePreset('three-quarter');
  }, [device.id]);

  // Observe KALI3977 theme class changes
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      const nextDark = readIsDark();
      setIsDark(nextDark);
      sceneApiRef.current?.setTheme(nextDark);
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectRendererMode();
    if (!supported) {
      setLoading(false);
      setErrorMsg('WebGL is unavailable on this browser. Component specs remain accessible below.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let built: BuiltHardwareModel | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    let rafId = 0;
    let pendingRender = false;
    let animStart = 0;
    let animDuration = 0;
    let animFromPos = new THREE.Vector3();
    let animToPos = new THREE.Vector3();
    let animFromTarget = new THREE.Vector3();
    let animToTarget = new THREE.Vector3();
    let isVisible = true;
    let gridHelper: THREE.GridHelper | null = null;

    try {
      const width = Math.max(container.clientWidth, 300);
      const height = Math.max(container.clientHeight, 260);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.className = 'block h-full w-full touch-none cursor-grab active:cursor-grabbing';
      renderer.domElement.setAttribute(
        'aria-label',
        `Interactive 3D model of ${device.name}. Drag to rotate 360 degrees, scroll to zoom, right-drag to pan.`,
      );
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const gl = renderer.getContext();
      const maxWaitTimeout = (() => {
        const gl2 = gl as WebGL2RenderingContext;
        if (typeof gl2.getParameter === 'function' && 'MAX_CLIENT_WAIT_TIMEOUT_WEBGL' in gl2) {
          const val = Number(gl2.getParameter(gl2.MAX_CLIENT_WAIT_TIMEOUT_WEBGL));
          return Number.isFinite(val) && val >= 0 ? Math.min(val, 50_000_000) : 0;
        }
        return 0;
      })();
      const afterDraw = () => {
        if (!isSoftwareGl) return;
        const gl2 = gl as WebGL2RenderingContext;
        if (typeof gl2.fenceSync === 'function') {
          const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) {
            gl2.flush();
            gl2.clientWaitSync(sync, 0, maxWaitTimeout);
            gl2.deleteSync(sync);
          }
        }
      };

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      pmrem.dispose();
      scene.environment = envTarget.texture;
      scene.environmentIntensity = readIsDark() ? 0.8 : 0.7;

      const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 80);

      // Balanced studio 3-point lighting + subtle engineering floor grid
      const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.85);
      const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.25);
      keyLight.position.set(5.2, 6.8, 5.4);
      const fillLight = new THREE.DirectionalLight(0xcfe4ff, 1.05);
      fillLight.position.set(-5.0, 3.4, 3.8);
      const rimLight = new THREE.DirectionalLight(0x6ee7b7, 0.9);
      rimLight.position.set(-2.5, 4.6, -5.6);
      scene.add(hemi, keyLight, fillLight, rimLight);

      const buildGrid = (dark: boolean) => {
        if (gridHelper) {
          scene.remove(gridHelper);
          gridHelper.geometry.dispose();
          if (Array.isArray(gridHelper.material)) {
            gridHelper.material.forEach((m) => m.dispose());
          } else {
            gridHelper.material.dispose();
          }
        }
        gridHelper = new THREE.GridHelper(
          8.5,
          18,
          dark ? 0x2f433a : 0x94a3b8,
          dark ? 0x1b2621 : 0xdbe3ec,
        );
        gridHelper.position.y = -0.002;
        const mat = gridHelper.material as THREE.Material;
        mat.transparent = true;
        mat.opacity = dark ? 0.55 : 0.45;
        scene.add(gridHelper);
      };
      buildGrid(readIsDark());

      // Build the genuine original multi-part procedural 3D hardware model
      built = buildHardwareModel(device.id);
      scene.add(built.root);

      const initialPose = getCameraPresetPose('three-quarter', built.center, built.boundingRadius, 35);
      camera.position.copy(initialPose.position);

      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(initialPose.target);
      controls.enableDamping = !isSoftwareGl && !readReducedMotion();
      controls.dampingFactor = 0.08;
      controls.enablePan = true;
      controls.enableZoom = true;
      controls.autoRotate = false; // Strictly NO forced continuous auto-rotation
      controls.minDistance = built.boundingRadius * 1.15;
      controls.maxDistance = built.boundingRadius * 5.2;
      controls.maxPolarAngle = Math.PI * 0.94;
      controls.update();

      const resolveHotspotWorldPos = (hs: HardwareHotspot): THREE.Vector3 => {
        const anchor = built?.hotspotAnchors[hs.id];
        if (anchor) return anchor;
        return new THREE.Vector3(hs.position[0], hs.position[1], hs.position[2]);
      };

      const projectHotspots = () => {
        if (!renderer || !built) return;
        const w = renderer.domElement.clientWidth || width;
        const h = renderer.domElement.clientHeight || height;
        camera.updateMatrixWorld();

        const next: ProjectedHotspot[] = device.hotspots.map((hs) => {
          _projVec.copy(resolveHotspotWorldPos(hs)).project(camera);
          const x = (_projVec.x * 0.5 + 0.5) * w;
          const y = (-_projVec.y * 0.5 + 0.5) * h;
          const inFront = _projVec.z >= -1 && _projVec.z <= 1;
          const inBounds = x >= 14 && x <= w - 14 && y >= 14 && y <= h - 14;
          return { id: hs.id, x, y, visible: inFront && inBounds };
        });
        setProjectedPins(next);
      };

      const drawOnce = () => {
        if (disposed || !renderer || !controls) return;
        renderer.render(scene, camera);
        afterDraw();
        projectHotspots();
      };

      const stepFrame = (now: number) => {
        rafId = 0;
        pendingRender = false;
        if (disposed || !renderer || !controls || !isVisible) return;

        let needsMore = false;
        if (animDuration > 0) {
          const t = Math.min((now - animStart) / animDuration, 1);
          const eased = 1 - Math.pow(1 - t, 3);
          camera.position.lerpVectors(animFromPos, animToPos, eased);
          controls.target.lerpVectors(animFromTarget, animToTarget, eased);
          if (t >= 1) {
            animDuration = 0;
          } else {
            needsMore = true;
          }
        }

        const damped = controls.update();
        drawOnce();

        if (needsMore || (controls.enableDamping && damped)) {
          requestRender();
        }
      };

      const requestRender = () => {
        if (disposed || pendingRender || !isVisible) return;
        pendingRender = true;
        rafId = window.requestAnimationFrame(stepFrame);
      };

      const animateCameraTo = (targetPos: THREE.Vector3, targetLookAt: THREE.Vector3) => {
        if (!controls) return;
        if (isSoftwareGl || readReducedMotion()) {
          animDuration = 0;
          camera.position.copy(targetPos);
          controls.target.copy(targetLookAt);
          controls.update();
          drawOnce();
          return;
        }
        animFromPos = camera.position.clone();
        animToPos = targetPos.clone();
        animFromTarget = controls.target.clone();
        animToTarget = targetLookAt.clone();
        animStart = performance.now();
        animDuration = 340;
        requestRender();
      };

      const onControlsChange = () => {
        requestRender();
      };
      const onControlsStart = () => {
        animDuration = 0;
      };
      controls.addEventListener('change', onControlsChange);
      controls.addEventListener('start', onControlsStart);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setErrorMsg('Graphics context was temporarily interrupted. Reload or reset to resume 3D.');
      };
      const onContextRestored = () => {
        setErrorMsg(null);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

      const resizeObserver = new ResizeObserver((entries) => {
        if (disposed || !renderer) return;
        for (const entry of entries) {
          const nw = Math.max(Math.floor(entry.contentRect.width), 240);
          const nh = Math.max(Math.floor(entry.contentRect.height), 220);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh, false);
          requestRender();
        }
      });
      resizeObserver.observe(container);

      const io = new IntersectionObserver(
        (entries) => {
          isVisible = entries.some((e) => e.isIntersecting);
          if (isVisible) requestRender();
        },
        { threshold: 0.05 },
      );
      io.observe(container);

      sceneApiRef.current = {
        applyPreset: (preset) => {
          if (!built) return;
          const pose = getCameraPresetPose(preset, built.center, built.boundingRadius, 35);
          animateCameraTo(pose.position, pose.target);
        },
        focusHotspot: (hotspot) => {
          if (!built) return;
          const anchor = resolveHotspotWorldPos(hotspot);
          const rel = anchor.clone().sub(built.center);
          // Keep camera in a natural front-elevated hemisphere so device text/LCDs stay right-side-up
          const offsetDir = new THREE.Vector3(
            THREE.MathUtils.clamp(rel.x * 0.45 + 0.35, -0.85, 0.85),
            Math.max(rel.y * 0.45 + 0.72, 0.65),
            Math.max(rel.z * 0.45 + 0.68, 0.42),
          ).normalize();
          const focusDist = Math.max(built.boundingRadius * 2.15, 3.15);
          const lookTarget = built.center.clone().lerp(anchor, 0.55);
          const nextPos = lookTarget.clone().addScaledVector(offsetDir, focusDist);
          animateCameraTo(nextPos, lookTarget);
        },
        zoomBy: (factor) => {
          if (!controls || !built) return;
          const offset = camera.position.clone().sub(controls.target);
          const nextLen = THREE.MathUtils.clamp(
            offset.length() * factor,
            controls.minDistance,
            controls.maxDistance,
          );
          offset.setLength(nextLen);
          animateCameraTo(controls.target.clone().add(offset), controls.target.clone());
        },
        setTheme: (dark) => {
          scene.environmentIntensity = dark ? 0.8 : 0.7;
          buildGrid(dark);
          requestRender();
        },
        requestRender,
      };

      // Initial crisp render
      drawOnce();
      setLoading(false);

      return () => {
        disposed = true;
        sceneApiRef.current = null;
        if (rafId) window.cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        io.disconnect();
        controls?.removeEventListener('change', onControlsChange);
        controls?.removeEventListener('start', onControlsStart);
        controls?.dispose();
        if (renderer) {
          renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
          renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        }
        if (gridHelper) {
          gridHelper.geometry.dispose();
          if (Array.isArray(gridHelper.material)) {
            gridHelper.material.forEach((m) => m.dispose());
          } else {
            gridHelper.material.dispose();
          }
        }
        if (built) disposeHardwareModel(built);
        envTarget?.dispose();
        renderer?.dispose();
        container.innerHTML = '';
      };
    } catch {
      setLoading(false);
      setErrorMsg('Unable to initialize the 3D viewport on this device.');
      return undefined;
    }
  }, [device.id, device.name, device.hotspots]);

  const handleSelectPreset = useCallback((preset: HardwareCameraPreset) => {
    setActivePreset(preset);
    sceneApiRef.current?.applyPreset(preset);
  }, []);

  const handleResetView = useCallback(() => {
    setSelectedHotspotId(null);
    setActivePreset('three-quarter');
    sceneApiRef.current?.applyPreset('three-quarter');
  }, []);

  const handleSelectHotspot = useCallback((hotspot: HardwareHotspot) => {
    setSelectedHotspotId((prev) => {
      if (prev === hotspot.id) return null;
      sceneApiRef.current?.focusHotspot(hotspot);
      return hotspot.id;
    });
  }, []);

  const pinById = useMemo(() => new Map(projectedPins.map((p) => [p.id, p])), [projectedPins]);

  return (
    <div
      data-testid={`hardware-3d-viewer-${device.id}`}
      className={`flex flex-col overflow-hidden rounded-2xl border border-kali-border bg-kali-surface ${className}`}
    >
      {/* Top interactive camera angle & hotspot controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-kali-border bg-kali-elevated/60 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1.5 inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-kali-muted">
            <Compass className="h-3.5 w-3.5 text-kali-accent" aria-hidden="true" />
            View
          </span>
          {CAMERA_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-kali-accent text-kali-accent-ink'
                    : 'bg-kali-surface text-kali-muted hover:text-kali-text border border-kali-border'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => sceneApiRef.current?.zoomBy(0.8)}
            aria-label="Zoom in 3D model"
            title="Zoom in"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-kali-border bg-kali-surface text-kali-muted transition-colors hover:text-kali-text"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => sceneApiRef.current?.zoomBy(1.25)}
            aria-label="Zoom out 3D model"
            title="Zoom out"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-kali-border bg-kali-surface text-kali-muted transition-colors hover:text-kali-text"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
              showHotspots
                ? 'border-kali-accent/50 bg-kali-accent/15 text-kali-accent'
                : 'border-kali-border bg-kali-surface text-kali-muted hover:text-kali-text'
            }`}
          >
            {showHotspots ? (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Hotspots ({device.hotspots.length})
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex items-center gap-1 rounded-md border border-kali-border bg-kali-surface px-2.5 py-1 font-mono text-[11px] font-medium text-kali-muted transition-colors hover:text-kali-text"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Main 3D WebGL stage (no backdrop-blur over canvas) */}
      <div
        className={`relative w-full overflow-hidden ${heightClass} ${
          isDark
            ? 'bg-gradient-to-b from-[#0b100e] via-[#111916] to-[#0a0f0d]'
            : 'bg-gradient-to-b from-[#eef3f8] via-[#f7fafc] to-[#e7eef5]'
        }`}
      >
        <div ref={stageRef} className="h-full w-full" />

        {/* Loading indicator */}
        {loading && !errorMsg && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-kali-inset/80">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-kali-border-strong border-t-kali-accent" />
            <span className="font-mono text-xs text-kali-muted">
              Loading 3D model ({device.name})…
            </span>
          </div>
        )}

        {/* Graceful error fallback */}
        {errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-500" aria-hidden="true" />
            <p className="max-w-md text-sm text-kali-muted">{errorMsg}</p>
          </div>
        )}

        {/* Projected 3D interactive component hotspot pins */}
        {showHotspots && !loading && !errorMsg && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {device.hotspots.map((hotspot, idx) => {
              const pin = pinById.get(hotspot.id);
              if (!pin || !pin.visible) return null;
              const isSelected = selectedHotspotId === hotspot.id;
              return (
                <button
                  key={hotspot.id}
                  type="button"
                  data-testid={`hotspot-pin-${hotspot.id}`}
                  onClick={() => handleSelectHotspot(hotspot)}
                  style={{
                    transform: `translate3d(${Math.round(pin.x)}px, ${Math.round(pin.y)}px, 0) translate(-50%, -50%)`,
                  }}
                  aria-label={`Inspect hardware component ${idx + 1}: ${hotspot.label}`}
                  aria-pressed={isSelected}
                  className={`pointer-events-auto absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[11px] font-bold shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-accent ${
                    isSelected
                      ? 'z-30 scale-110 border-white bg-kali-accent text-kali-accent-ink'
                      : 'z-20 border-kali-accent bg-kali-surface text-kali-text hover:bg-kali-accent hover:text-kali-accent-ink'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        )}

        {/* Subtle interaction hint in bottom-left */}
        <div className="pointer-events-none absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-md border border-kali-border bg-kali-surface/95 px-2.5 py-1 font-mono text-[10px] text-kali-muted">
          <Move3d className="h-3.5 w-3.5 shrink-0 text-kali-accent" aria-hidden="true" />
          <span className="truncate">Drag to rotate 360° · Scroll to zoom · Right-drag to pan</span>
        </div>

        {/* Selected Hotspot Technical Callout Panel (compact, bottom-right, non-occluding) */}
        {selectedHotspot && (
          <div
            data-testid="hotspot-info-panel"
            role="region"
            aria-label={`Component details: ${selectedHotspot.label}`}
            className="absolute bottom-3 right-3 z-30 w-[calc(100%-1.5rem)] max-w-sm rounded-xl border border-kali-accent/50 bg-kali-surface p-3.5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-kali-accent">
                  {selectedHotspot.componentType}
                </p>
                <h4 className="text-sm font-bold text-kali-text">{selectedHotspot.label}</h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHotspotId(null)}
                aria-label="Close component details"
                className="rounded-md p-1 text-kali-muted hover:bg-kali-elevated hover:text-kali-text"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-kali-text">
              {selectedHotspot.summary}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-kali-muted">
              {selectedHotspot.technicalDetail}
            </p>
            {selectedHotspot.protocols && selectedHotspot.protocols.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {selectedHotspot.protocols.map((proto) => (
                  <span
                    key={proto}
                    className="rounded border border-kali-border bg-kali-elevated px-1.5 py-0.5 font-mono text-[10px] text-kali-text"
                  >
                    {proto}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Component Legend Strip directly below 3D stage */}
      <div className="border-t border-kali-border bg-kali-elevated/40 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-kali-muted">
            Inspect Components:
          </span>
          {device.hotspots.map((hotspot, idx) => {
            const active = selectedHotspotId === hotspot.id;
            return (
              <button
                key={hotspot.id}
                type="button"
                data-testid={`hotspot-chip-${hotspot.id}`}
                onClick={() => handleSelectHotspot(hotspot)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors ${
                  active
                    ? 'border-kali-accent bg-kali-accent/15 font-semibold text-kali-accent'
                    : 'border-kali-border bg-kali-surface text-kali-muted hover:border-kali-border-strong hover:text-kali-text'
                }`}
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-kali-elevated font-mono text-[10px] font-bold text-kali-text">
                  {idx + 1}
                </span>
                <span className="truncate max-w-[180px]">{hotspot.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
