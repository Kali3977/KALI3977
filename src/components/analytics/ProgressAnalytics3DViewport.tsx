import React, { useEffect, useRef, useState } from 'react';
import type { AnalyticsVizId, ProgressAnalyticsPayload } from '../../lib/domain/progress-analytics';
import type { AnalyticsInspectItem, BuiltAnalyticsScene } from '../../lib/analytics3d/analyticsScenes';
import { getAnalyticsPalette } from '../../lib/analytics3d/analyticsPalette';

interface ProgressAnalytics3DViewportProps {
  vizId: AnalyticsVizId;
  data: ProgressAnalyticsPayload;
  isDark: boolean;
  resetCameraSignal: number;
  selectedId: string | null;
  onSelectItem: (item: AnalyticsInspectItem) => void;
  onWebglUnavailable: () => void;
}

interface HoverTooltipState {
  item: AnalyticsInspectItem;
  x: number;
  y: number;
}

function detectWebglSupport(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probe = document.createElement('canvas');
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return { supported: false, isSoftwareGl: false };
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugExt ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software|angle.*swiftshader/i.test(rendererStr);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

export const ProgressAnalytics3DViewport: React.FC<ProgressAnalytics3DViewportProps> = ({
  vizId,
  data,
  isDark,
  resetCameraSignal,
  selectedId,
  onSelectItem,
  onWebglUnavailable,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [loadingEngine, setLoadingEngine] = useState(true);
  const [tooltip, setTooltip] = useState<HoverTooltipState | null>(null);

  const onSelectRef = useRef(onSelectItem);
  onSelectRef.current = onSelectItem;
  const onUnavailableRef = useRef(onWebglUnavailable);
  onUnavailableRef.current = onWebglUnavailable;

  // Imperative handles kept across scene swaps so WebGLRenderer mounts ONCE
  const runtimeRef = useRef<{
    three: typeof import('three') | null;
    renderer: import('three').WebGLRenderer | null;
    scene: import('three').Scene | null;
    camera: import('three').PerspectiveCamera | null;
    controls: import('three/examples/jsm/controls/OrbitControls.js').OrbitControls | null;
    keyLight: import('three').DirectionalLight | null;
    hemiLight: import('three').HemisphereLight | null;
    builtScene: BuiltAnalyticsScene | null;
    isSoftwareGl: boolean;
    visible: boolean;
    disposed: boolean;
    rafId: number | null;
    transitionStart: number | null;
    requestRender: () => void;
    applyTheme: (dark: boolean) => void;
    swapScene: (nextViz: AnalyticsVizId, nextData: ProgressAnalyticsPayload, dark: boolean) => void;
    resetCamera: () => void;
  }>({
    three: null,
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    keyLight: null,
    hemiLight: null,
    builtScene: null,
    isSoftwareGl: false,
    visible: true,
    disposed: false,
    rafId: null,
    transitionStart: null,
    requestRender: () => {},
    applyTheme: () => {},
    swapScene: () => {},
    resetCamera: () => {},
  });

  // Store latest initial props for first-mount scene creation
  const latestPropsRef = useRef({ vizId, data, isDark });
  latestPropsRef.current = { vizId, data, isDark };

  // Mount WebGLRenderer once
  useEffect(() => {
    const host = canvasHostRef.current;
    const outer = containerRef.current;
    if (!host || !outer) return;

    const support = detectWebglSupport();
    if (!support.supported) {
      onUnavailableRef.current();
      return;
    }

    let cancelled = false;
    const rt = runtimeRef.current;
    rt.disposed = false;
    rt.isSoftwareGl = support.isSoftwareGl;

    let cleanupDomListeners: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let pmremTarget: import('three').WebGLRenderTarget | null = null;

    (async () => {
      try {
        const [THREE, { OrbitControls }, { RoomEnvironment }, scenesMod] = await Promise.all([
          import('three'),
          import('three/examples/jsm/controls/OrbitControls.js'),
          import('three/examples/jsm/environments/RoomEnvironment.js'),
          import('../../lib/analytics3d/analyticsScenes'),
        ]);
        if (cancelled) return;

        const width = Math.max(300, host.clientWidth || 720);
        const height = Math.max(320, host.clientHeight || 460);

        const renderer = new THREE.WebGLRenderer({
          antialias: !support.isSoftwareGl,
          alpha: false,
          powerPreference: support.isSoftwareGl ? 'low-power' : 'high-performance',
        });
        renderer.setPixelRatio(support.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.shadowMap.enabled = !support.isSoftwareGl;
        if (!support.isSoftwareGl) {
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        renderer.domElement.setAttribute('aria-label', 'Interactive 3D cybersecurity progress chart');

        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();

        // Studio PBR environment for crisp material readability
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmremTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
        scene.environment = pmremTarget.texture;
        pmrem.dispose();

        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
        camera.position.set(0.4, 4.4, 8.6);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = !support.isSoftwareGl;
        controls.dampingFactor = 0.08;
        controls.enablePan = true;
        controls.minDistance = 4.2;
        controls.maxDistance = 17.5;
        controls.maxPolarAngle = Math.PI * 0.48;
        controls.minPolarAngle = 0.2;

        // Warm directional key + cool hemisphere fill
        const hemiLight = new THREE.HemisphereLight(0x9ad8c6, 0x162420, 0.85);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.55);
        keyLight.position.set(6.5, 10.5, 6.2);
        if (!support.isSoftwareGl) {
          keyLight.castShadow = true;
          keyLight.shadow.mapSize.set(1024, 1024);
          keyLight.shadow.camera.near = 2;
          keyLight.shadow.camera.far = 26;
          keyLight.shadow.camera.left = -7;
          keyLight.shadow.camera.right = 7;
          keyLight.shadow.camera.top = 7;
          keyLight.shadow.camera.bottom = -7;
          keyLight.shadow.bias = -0.0005;
        }
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
        rimLight.position.set(-6, 5, -6);
        scene.add(rimLight);

        rt.three = THREE;
        rt.renderer = renderer;
        rt.scene = scene;
        rt.camera = camera;
        rt.controls = controls;
        rt.keyLight = keyLight;
        rt.hemiLight = hemiLight;

        const applyTheme = (dark: boolean) => {
          const pal = getAnalyticsPalette(dark);
          scene.background = new THREE.Color(pal.bgHex);
          scene.fog = new THREE.Fog(pal.fogHex, 20, 42);
          renderer.toneMappingExposure = dark ? 1.08 : 0.92;
          keyLight.color.setHex(pal.keyLightColor);
          keyLight.intensity = dark ? 1.55 : 1.15;
          hemiLight.color.setHex(pal.hemiSky);
          hemiLight.groundColor.setHex(pal.hemiGround);
          hemiLight.intensity = dark ? 0.85 : 0.62;
        };
        rt.applyTheme = applyTheme;

        const renderFrame = (nowMs: number) => {
          rt.rafId = null;
          if (rt.disposed || !rt.visible) return;

          let needsMoreFrames = false;

          if (rt.transitionStart !== null && rt.builtScene) {
            const elapsed = nowMs - rt.transitionStart;
            const duration = support.isSoftwareGl ? 1 : 520;
            const t = Math.min(1, elapsed / duration);
            rt.builtScene.updateTransition(t);
            if (t < 1) {
              needsMoreFrames = true;
            } else {
              rt.transitionStart = null;
            }
          }

          if (controls.enableDamping) {
            const moved = controls.update();
            if (moved) needsMoreFrames = true;
          }

          renderer.render(scene, camera);

          if (needsMoreFrames && !rt.disposed && rt.visible) {
            rt.rafId = requestAnimationFrame(renderFrame);
          }
        };

        const requestRender = () => {
          if (rt.disposed || !rt.visible) return;
          if (rt.rafId === null) {
            rt.rafId = requestAnimationFrame(renderFrame);
          }
        };
        rt.requestRender = requestRender;

        const swapScene = (
          nextViz: AnalyticsVizId,
          nextData: ProgressAnalyticsPayload,
          dark: boolean,
        ) => {
          if (rt.disposed) return;
          applyTheme(dark);

          if (rt.builtScene) {
            scene.remove(rt.builtScene.group);
            rt.builtScene.dispose();
            rt.builtScene = null;
          }

          const built = scenesMod.buildAnalyticsScene(nextViz, nextData, dark);
          rt.builtScene = built;
          scene.add(built.group);

          camera.position.set(...built.defaultCamera.position);
          controls.target.set(...built.defaultCamera.target);
          controls.update();

          if (support.isSoftwareGl) {
            built.updateTransition(1);
            rt.transitionStart = null;
          } else {
            built.updateTransition(0.06);
            rt.transitionStart = performance.now();
          }

          if (built.defaultInspectItem) {
            onSelectRef.current(built.defaultInspectItem);
          }
          setTooltip(null);
          requestRender();
        };
        rt.swapScene = swapScene;

        const resetCamera = () => {
          if (!rt.builtScene || rt.disposed) return;
          camera.position.set(...rt.builtScene.defaultCamera.position);
          controls.target.set(...rt.builtScene.defaultCamera.target);
          controls.update();
          requestRender();
        };
        rt.resetCamera = resetCamera;

        controls.addEventListener('change', requestRender);

        // Layer-1 Raycasting (strictly against interactables, throttled)
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        let lastHoverCheck = 0;
        let pointerDownPos: { x: number; y: number } | null = null;

        const raycastAtEvent = (ev: PointerEvent): AnalyticsInspectItem | null => {
          if (!rt.builtScene) return null;
          const rect = renderer.domElement.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return null;
          pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(rt.builtScene.interactables, false);
          if (hits.length === 0) return null;
          const item = hits[0].object.userData?.inspectItem as AnalyticsInspectItem | undefined;
          return item ?? null;
        };

        const handlePointerMove = (ev: PointerEvent) => {
          const now = performance.now();
          if (now - lastHoverCheck < 45) return;
          lastHoverCheck = now;

          const hit = raycastAtEvent(ev);
          const rect = outer.getBoundingClientRect();
          if (hit) {
            renderer.domElement.style.cursor = 'pointer';
            rt.builtScene?.setHighlight(hit.id);
            setTooltip({
              item: hit,
              x: Math.min(rect.width - 220, Math.max(12, ev.clientX - rect.left + 14)),
              y: Math.max(12, ev.clientY - rect.top - 14),
            });
            requestRender();
          } else {
            renderer.domElement.style.cursor = 'grab';
            rt.builtScene?.setHighlight(null);
            setTooltip(null);
            requestRender();
          }
        };

        const handlePointerDown = (ev: PointerEvent) => {
          pointerDownPos = { x: ev.clientX, y: ev.clientY };
        };

        const handlePointerUp = (ev: PointerEvent) => {
          if (!pointerDownPos) return;
          const dx = ev.clientX - pointerDownPos.x;
          const dy = ev.clientY - pointerDownPos.y;
          pointerDownPos = null;
          // Distinguish deliberate click from orbit drag
          if (Math.hypot(dx, dy) > 6) return;
          const hit = raycastAtEvent(ev);
          if (hit) {
            rt.builtScene?.setHighlight(hit.id);
            onSelectRef.current(hit);
            requestRender();
          }
        };

        const handlePointerLeave = () => {
          setTooltip(null);
          rt.builtScene?.setHighlight(null);
          requestRender();
        };

        const handleContextLost = (ev: Event) => {
          ev.preventDefault();
          onUnavailableRef.current();
        };

        renderer.domElement.addEventListener('pointermove', handlePointerMove);
        renderer.domElement.addEventListener('pointerdown', handlePointerDown);
        renderer.domElement.addEventListener('pointerup', handlePointerUp);
        renderer.domElement.addEventListener('pointerleave', handlePointerLeave);
        renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

        cleanupDomListeners = () => {
          controls.removeEventListener('change', requestRender);
          renderer.domElement.removeEventListener('pointermove', handlePointerMove);
          renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
          renderer.domElement.removeEventListener('pointerup', handlePointerUp);
          renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
          renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        };

        resizeObserver = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry || rt.disposed) return;
          const w = Math.max(280, Math.floor(entry.contentRect.width));
          const h = Math.max(300, Math.floor(entry.contentRect.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
          requestRender();
        });
        resizeObserver.observe(host);

        intersectionObserver = new IntersectionObserver(
          (entries) => {
            const visible = Boolean(entries[0]?.isIntersecting);
            rt.visible = visible;
            if (visible) requestRender();
          },
          { threshold: 0.05 },
        );
        intersectionObserver.observe(outer);

        // Initial scene build
        const initial = latestPropsRef.current;
        swapScene(initial.vizId, initial.data, initial.isDark);
        setLoadingEngine(false);
      } catch (err) {
        console.error('[analytics3d] WebGL initialization failed, switching to 2D fallback:', err);
        if (!cancelled) {
          onUnavailableRef.current();
        }
      }
    })();

    return () => {
      cancelled = true;
      rt.disposed = true;
      if (rt.rafId !== null) {
        cancelAnimationFrame(rt.rafId);
        rt.rafId = null;
      }
      cleanupDomListeners?.();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      if (rt.builtScene && rt.scene) {
        rt.scene.remove(rt.builtScene.group);
        rt.builtScene.dispose();
        rt.builtScene = null;
      }
      pmremTarget?.dispose();
      rt.controls?.dispose();
      rt.renderer?.dispose();
      rt.renderer = null;
      rt.scene = null;
      rt.camera = null;
      rt.controls = null;
    };
  }, []);

  // Swap active 3D scene smoothly whenever vizId, data, or theme changes
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt.renderer || rt.disposed) return;
    rt.swapScene(vizId, data, isDark);
  }, [vizId, data, isDark]);

  // Reset camera when user clicks Reset Camera button
  useEffect(() => {
    if (resetCameraSignal === 0) return;
    runtimeRef.current.resetCamera();
  }, [resetCameraSignal]);

  // Sync external selection highlight (e.g., clicking a row in Inspector)
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt.builtScene || rt.disposed) return;
    rt.builtScene.setHighlight(selectedId);
    rt.requestRender();
  }, [selectedId]);

  return (
    <div
      ref={containerRef}
      data-testid="analytics-3d-viewport"
      data-viz-id={vizId}
      className={`relative w-full h-[380px] sm:h-[450px] lg:h-[500px] rounded-xl overflow-hidden border ${
        isDark
          ? 'border-[#1f332c] bg-[#0c1412]'
          : 'border-slate-200 bg-[#f1f5f3]'
      }`}
    >
      {/* Dedicated empty mount host strictly separated from sibling React HUD overlays */}
      <div ref={canvasHostRef} className="w-full h-full" />

      {loadingEngine && (
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none ${
            isDark ? 'bg-[#0c1412] text-emerald-200' : 'bg-[#f1f5f3] text-slate-700'
          }`}
        >
          <div className="w-7 h-7 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
          <span className="text-xs font-medium tracking-wide">Initializing 3D Analytics Scene…</span>
        </div>
      )}

      {/* Exact-value Hover Tooltip (solid opaque fill, zero backdrop-blur over WebGL) */}
      {tooltip && (
        <div
          role="tooltip"
          style={{ left: tooltip.x, top: tooltip.y }}
          className={`absolute z-20 pointer-events-none max-w-[230px] rounded-lg border px-3 py-2 shadow-lg ${
            isDark
              ? 'bg-[#0d1915] border-emerald-500/40 text-emerald-50'
              : 'bg-white border-emerald-600/35 text-slate-900'
          }`}
        >
          <div className="text-xs font-semibold leading-tight">{tooltip.item.label}</div>
          <div className="mt-0.5 text-sm font-bold text-emerald-500">{tooltip.item.primaryValue}</div>
          {tooltip.item.secondaryValue && (
            <div className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {tooltip.item.secondaryValue}
            </div>
          )}
        </div>
      )}

      {/* Minimal non-intrusive bottom interaction hint */}
      <div
        className={`absolute bottom-3 left-3 z-10 pointer-events-none rounded-md border px-2.5 py-1 text-[11px] font-medium ${
          isDark
            ? 'bg-[#0d1915]/95 border-[#1f362e] text-slate-300'
            : 'bg-white/95 border-slate-200 text-slate-600'
        }`}
      >
        Drag to rotate · Scroll to zoom · Right-drag to pan · Click to inspect
      </div>
    </div>
  );
};
