import React, { useEffect, useRef } from 'react';
import { useFeatureControls } from '../../context/FeatureControlContext';

/**
 * Restrained atmospheric dashboard backdrop & desktop-only cursor-reactive ambient lighting.
 * - Uses deep charcoal, dark teal, muted emerald, soft cyan, and restrained violet accents
 *   tuned for both Light and Forest-Charcoal Dark themes.
 * - Tracks fine-pointer (desktop) cursor coordinates via direct CSS custom properties inside
 *   a single requestAnimationFrame loop with zero React re-renders.
 * - Automatically disables pointer lighting on touch/mobile devices and respects
 *   prefers-reduced-motion and Super Admin animation kill-switches.
 */
export const DashboardAtmosphere: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const cursorLayerRef = useRef<HTMLDivElement | null>(null);

  const animationsAllowed = isFeatureEnabled('animationSystem') && !reducedMotion;

  useEffect(() => {
    const root = rootRef.current;
    const cursorLayer = cursorLayerRef.current;
    if (!root || !cursorLayer) return;

    // Strictly disable cursor-following light on touch / coarse-pointer / reduced-motion devices
    const supportsFinePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    if (!supportsFinePointer || !animationsAllowed) {
      cursorLayer.style.opacity = '0';
      return;
    }

    let targetX = window.innerWidth * 0.5;
    let targetY = Math.min(window.innerHeight * 0.35, 360);
    let currentX = targetX;
    let currentY = targetY;
    let active = false;
    let rafId = 0;

    const animateLight = () => {
      rafId = 0;
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.12;
      currentY += dy * 0.12;

      cursorLayer.style.setProperty('--kali-cursor-x', `${currentX.toFixed(1)}px`);
      cursorLayer.style.setProperty('--kali-cursor-y', `${currentY.toFixed(1)}px`);

      if (Math.abs(dx) > 0.6 || Math.abs(dy) > 0.6) {
        rafId = window.requestAnimationFrame(animateLight);
      }
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(animateLight);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!active) {
        active = true;
        cursorLayer.style.opacity = '1';
      }
      schedule();
    };

    const onPointerLeave = () => {
      active = false;
      cursorLayer.style.opacity = '0';
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [animationsAllowed]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-testid="dashboard-atmosphere"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none ${className}`.trim()}
    >
      {/* Layer 1: Slow-moving coordinated atmospheric ambient gradients */}
      <div
        className={`kali-ambient-field absolute inset-0 ${
          animationsAllowed ? 'kali-ambient-drift' : ''
        }`}
      />

      {/* Layer 2: Desktop-only soft cursor-reactive ambient light (zero re-render, low opacity) */}
      <div
        ref={cursorLayerRef}
        data-testid="dashboard-cursor-light"
        className="kali-cursor-ambient-light hidden md:block absolute inset-0 opacity-0 transition-opacity duration-500"
      />
    </div>
  );
};

export default DashboardAtmosphere;
