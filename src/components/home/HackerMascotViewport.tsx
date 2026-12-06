import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Eye, RotateCcw, Smile, Terminal } from 'lucide-react';
import { computeMascotPose } from '../../lib/mascot3d/mascotState';
import { buildHackerWorkstationScene } from '../../lib/mascot3d/workstationScene';
import { MascotSvgFallback } from './MascotSvgFallback';

export interface HackerMascotViewportProps {
  onCharacterClick: () => void;
  onTerminalClick: () => void;
  celebrationSignal?: number;
}

declare global {
  interface Window {
    __KALI_MASCOT_VIEW__?: {
      setView: (mode: 'hero' | 'closeup') => void;
      triggerWave: () => void;
    };
  }
}

const HERO_CAM_POS = new THREE.Vector3(0.08, 1.78, 3.68);
const HERO_CAM_TARGET = new THREE.Vector3(0.0, 0.98, -0.02);

const CLOSEUP_CAM_POS = new THREE.Vector3(0.12, 1.56, 1.48);
const CLOSEUP_CAM_TARGET = new THREE.Vector3(0.0, 1.32, -0.34);

function isWebGLSupported(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

function readIsDarkTheme(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.classList.contains('dark');
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (document.documentElement.dataset.animations === 'off') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export const HackerMascotViewport: React.FC<HackerMascotViewportProps> = ({
  onCharacterClick,
  onTerminalClick,
  celebrationSignal = 0,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState<boolean>(() => isWebGLSupported());
  const [hoverKind, setHoverKind] = useState<'character' | 'terminal-monitor' | null>(null);
  const [viewMode, setViewMode] = useState<'hero' | 'closeup'>('hero');

  // Keep latest callbacks in refs so WebGL mounts exactly once
  const callbacksRef = useRef({ onCharacterClick, onTerminalClick });
  callbacksRef.current = { onCharacterClick, onTerminalClick };

  const reactionTimerRef = useRef<number>(0);
  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: HERO_CAM_POS.clone(),
    target: HERO_CAM_TARGET.clone(),
  });

  // Trigger a friendly wave/nod whenever celebrationSignal increments
  useEffect(() => {
    if (celebrationSignal > 0) {
      reactionTimerRef.current = 2.4;
    }
  }, [celebrationSignal]);

  const applyCameraPreset = useCallback((mode: 'hero' | 'closeup') => {
    setViewMode(mode);
    cameraGoalRef.current = {
      active: true,
      pos: (mode === 'closeup' ? CLOSEUP_CAM_POS : HERO_CAM_POS).clone(),
      target: (mode === 'closeup' ? CLOSEUP_CAM_TARGET : HERO_CAM_TARGET).clone(),
    };
  }, []);

  const triggerWave = useCallback(() => {
    reactionTimerRef.current = 2.4;
  }, []);

  useEffect(() => {
    if (!webglReady) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    // Detect software WebGL (SwiftShader / llvmpipe) to pace rendering cleanly
    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
      isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen/i.test(rendererStr);
    } catch {
      isSoftwareGl = false;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 320);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio IBL via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const initAspect = initW / initH;
    const initialFov = initAspect < 1.05 ? 48 : 35;
    const camera = new THREE.PerspectiveCamera(initialFov, initAspect, 0.1, 40);
    camera.position.copy(HERO_CAM_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(HERO_CAM_TARGET);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.35;
    controls.maxDistance = 4.9;
    controls.minPolarAngle = 0.56;
    controls.maxPolarAngle = 1.48;
    controls.minAzimuthAngle = -0.85;
    controls.maxAzimuthAngle = 0.85;
    controls.update();

    // Cancel camera tween if user manually orbits
    const onControlStart = () => {
      cameraGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // --- Balanced Warm + Cool Studio Lighting (tuned for soft Pixar-style facial modeling) ---
    const hemiLight = new THREE.HemisphereLight(0xdff5ec, 0x1a2621, 0.84);
    scene.add(hemiLight);

    // Warm sculpted 3/4 key light (avoid flat front overexposure on face)
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.24);
    keyLight.position.set(2.8, 3.8, 2.9);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -3.2;
      keyLight.shadow.camera.right = 3.2;
      keyLight.shadow.camera.top = 3.2;
      keyLight.shadow.camera.bottom = -2.2;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    // Cool sage-cyan rim light from back-right for crisp hoodie & hair separation
    const rimLight = new THREE.DirectionalLight(0x88dfc8, 0.88);
    rimLight.position.set(-2.6, 2.8, -2.5);
    scene.add(rimLight);

    // Soft warm glow from desk lamp
    const deskLampLight = new THREE.PointLight(0xffdfb3, 0.85, 3.4, 1.8);
    deskLampLight.position.set(-1.26, 1.18, 0.28);
    scene.add(deskLampLight);

    // Subtle screen bounce illumination onto mascot's face & hands
    const screenBounce = new THREE.PointLight(0x7be0c0, 0.42, 2.6, 1.8);
    screenBounce.position.set(0.0, 1.05, 0.25);
    scene.add(screenBounce);

    // Build workstation + cute hacker mascot
    const workstation = buildHackerWorkstationScene(scene);

    // Sync scene backdrop & lighting with active Light/Dark theme + immediate redraw
    const syncTheme = (renderNow = false) => {
      const isDark = readIsDarkTheme();
      const bgHex = isDark ? 0x0d1411 : 0xf1f5f4;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.FogExp2(bgHex, isDark ? 0.05 : 0.036);
      hemiLight.intensity = isDark ? 0.82 : 1.04;
      hemiLight.color.setHex(isDark ? 0xdff5ec : 0xffffff);
      hemiLight.groundColor.setHex(isDark ? 0x1a2621 : 0xcbd5d0);
      keyLight.intensity = isDark ? 1.24 : 1.34;
      rimLight.intensity = isDark ? 0.92 : 0.6;
      renderer.toneMappingExposure = isDark ? 1.02 : 0.96;
      workstation.setThemeMode(isDark);
      if (renderNow) {
        renderer.render(scene, camera);
      }
    };
    syncTheme(false);

    const themeObserver = new MutationObserver(() => {
      syncTheme(true);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-animations'],
    });

    // Expose deterministic QA camera helper
    window.__KALI_MASCOT_VIEW__ = {
      setView: (mode) => applyCameraPreset(mode),
      triggerWave: () => {
        reactionTimerRef.current = 2.4;
      },
    };

    // --- Layer 1 Raycasting (character & terminal-monitor) ---
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHover: 'character' | 'terminal-monitor' | null = null;

    const hitTest = (clientX: number, clientY: number): 'character' | 'terminal-monitor' | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(workstation.group.children, true);
      if (hits.length === 0) return null;
      const kind = hits[0].object.userData?.kind;
      if (kind === 'character' || kind === 'terminal-monitor') return kind;
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const kind = hitTest(e.clientX, e.clientY);
      if (kind !== lastHover) {
        lastHover = kind;
        workstation.setHoverTarget(kind);
        renderer.domElement.style.cursor = kind ? 'pointer' : 'grab';
        setHoverKind(kind);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // orbit drag, not a click
      const kind = hitTest(e.clientX, e.clientY);
      if (kind === 'character') {
        reactionTimerRef.current = 2.4;
        callbacksRef.current.onCharacterClick();
      } else if (kind === 'terminal-monitor') {
        callbacksRef.current.onTerminalClick();
      }
    };

    const handlePointerLeave = () => {
      if (lastHover !== null) {
        lastHover = null;
        workstation.setHoverTarget(null);
        setHoverKind(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // Responsive ResizeObserver — widen FOV gently on narrow portrait mobile & redraw immediately
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.round(entry.contentRect.width));
      const h = Math.max(1, Math.round(entry.contentRect.height));
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 1.05 ? 48 : 35;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    });
    resizeObserver.observe(container);

    // WebGL context loss guard
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglReady(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // --- Frame Loop with Software-WebGL afterDraw() Pacing ---
    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let elapsedSec = 0;

    const afterDraw = (next: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(next);
        return;
      }
      // On SwiftShader, wait for GL fenceSync + yield so browser UI & screenshots stay responsive
      const gl2 = gl as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const status = sync ? gl2.clientWaitSync(sync, 0, 0) : gl2.ALREADY_SIGNALED;
          if (status === gl2.TIMEOUT_EXPIRED) {
            timerId = window.setTimeout(poll, 16);
          } else {
            if (sync) gl2.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!disposed) rafId = window.requestAnimationFrame(next);
            }, 64);
          }
        };
        timerId = window.setTimeout(poll, 16);
      } else {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = window.requestAnimationFrame(next);
        }, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const reducedMotion = readReducedMotion();
      if (!reducedMotion) {
        elapsedSec += dt;
        if (reactionTimerRef.current > 0) {
          reactionTimerRef.current = Math.max(0, reactionTimerRef.current - dt);
        }
      } else if (reactionTimerRef.current > 0) {
        reactionTimerRef.current = Math.max(0, reactionTimerRef.current - dt);
      }

      // Smoothly interpolate camera presets when Reset or Close-Up clicked
      if (cameraGoalRef.current.active) {
        const alpha = reducedMotion ? 1 : Math.min(1, dt * 6.5);
        camera.position.lerp(cameraGoalRef.current.pos, alpha);
        controls.target.lerp(cameraGoalRef.current.target, alpha);
        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.015 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.015
        ) {
          camera.position.copy(cameraGoalRef.current.pos);
          controls.target.copy(cameraGoalRef.current.target);
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();

      const pose = computeMascotPose(elapsedSec, reactionTimerRef.current, reducedMotion);
      workstation.update(elapsedSec, pose, reducedMotion);

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    // Draw first frame immediately
    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      workstation.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      delete window.__KALI_MASCOT_VIEW__;
    };
  }, [webglReady, applyCameraPreset]);

  return (
    <div
      data-testid="hacker-mascot-viewport"
      className="relative h-full w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-[#0d1411]"
    >
      {webglReady ? (
        <div ref={mountRef} className="h-full w-full" aria-label="Interactive 3D Kali3977 hacker mascot workstation" />
      ) : (
        <MascotSvgFallback
          onCharacterClick={onCharacterClick}
          onTerminalClick={onTerminalClick}
        />
      )}

      {/* Subtle hover context cue (solid translucent surface, zero backdrop-filter over WebGL) */}
      {hoverKind && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border bg-white/95 dark:bg-[#131b18]/95 px-3 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 shadow-sm">
          {hoverKind === 'terminal-monitor' ? (
            <>
              <Terminal className="h-3.5 w-3.5 text-emerald-600 dark:text-kali-accent" />
              <span>Click monitor to open Kali Terminal</span>
            </>
          ) : (
            <>
              <Smile className="h-3.5 w-3.5 text-emerald-600 dark:text-kali-accent" />
              <span>Click mascot for your progress summary</span>
            </>
          )}
        </div>
      )}

      {/* Minimal, non-intrusive bottom camera controls */}
      {webglReady && (
        <div
          data-testid="mascot-camera-controls"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#24332c] bg-white/95 dark:bg-[#121a17]/95 p-1 shadow-sm"
        >
          <button
            type="button"
            onClick={() => applyCameraPreset(viewMode === 'closeup' ? 'hero' : 'closeup')}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1d2a24] transition-colors whitespace-nowrap"
            title={viewMode === 'closeup' ? 'Return to full desk view' : 'Inspect mascot close up'}
          >
            <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-kali-accent" />
            {viewMode === 'closeup' ? 'Desk View' : 'Close-Up'}
          </button>
          <span className="h-3.5 w-px bg-slate-200 dark:bg-[#24332c]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => applyCameraPreset('hero')}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1d2a24] transition-colors whitespace-nowrap"
            title="Reset camera angle"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <span className="h-3.5 w-px bg-slate-200 dark:bg-[#24332c]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              triggerWave();
              onCharacterClick();
            }}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-kali-accent hover:bg-emerald-50 dark:hover:bg-[#192820] transition-colors whitespace-nowrap"
            title="Wave & view progress"
          >
            <Smile className="h-3.5 w-3.5" />
            Say Hi
          </button>
        </div>
      )}
    </div>
  );
};
