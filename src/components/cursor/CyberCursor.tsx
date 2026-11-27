import React, { useEffect, useRef, useState } from 'react';

export type CyberCursorState =
  | 'default'
  | 'button'
  | 'link'
  | 'click'
  | 'drag'
  | 'customize'
  | 'disabled'
  | 'text';

interface CyberCursorProps {
  enabled: boolean;
  primaryColor?: string;
  accentColor?: string;
}

const TRAIL_COUNT = 4;

function resolveTargetState(target: EventTarget | null, isDragging: boolean): CyberCursorState {
  if (isDragging) return 'drag';
  if (!(target instanceof Element)) return 'default';

  const disabledEl = target.closest(':disabled, [aria-disabled="true"], [data-cursor-mode="disabled"]');
  if (disabledEl) return 'disabled';

  const textEl = target.closest(
    'input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="range"]), textarea, [contenteditable="true"]',
  );
  if (textEl) return 'text';

  const dragEl = target.closest('[data-cursor-mode="drag"], [draggable="true"]');
  if (dragEl) return 'drag';

  const customEl = target.closest('[data-cursor-mode="customize"], input[type="color"], canvas');
  if (customEl) return 'customize';

  const btnEl = target.closest('button, [role="button"], input[type="submit"], input[type="button"], select');
  if (btnEl) return 'button';

  const linkEl = target.closest('a[href], [role="link"]');
  if (linkEl) return 'link';

  return 'default';
}

export const CyberCursor: React.FC<CyberCursorProps> = ({
  enabled,
  primaryColor = '#15803d',
  accentColor = '#ea580c',
}) => {
  const [eligible, setEligible] = useState(false);
  const [visible, setVisible] = useState(false);
  const [cursorState, setCursorState] = useState<CyberCursorState>('default');
  const [isPressed, setIsPressed] = useState(false);

  const headRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const trailRefs = useRef<Array<HTMLDivElement | null>>([]);
  const posRef = useRef({ x: -100, y: -100 });
  const ringPosRef = useRef({ x: -100, y: -100 });
  const trailPosRef = useRef(Array.from({ length: TRAIL_COUNT }, () => ({ x: -100, y: -100 })));
  const isDraggingRef = useRef(false);

  // Automatically disable on touch/coarse devices or prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarseMq = window.matchMedia('(pointer: coarse)');
    const noHoverMq = window.matchMedia('(hover: none)');
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');

    const evaluate = () => {
      const ok = !coarseMq.matches && !noHoverMq.matches && !reducedMq.matches;
      setEligible(ok);
    };
    evaluate();

    coarseMq.addEventListener?.('change', evaluate);
    noHoverMq.addEventListener?.('change', evaluate);
    reducedMq.addEventListener?.('change', evaluate);
    return () => {
      coarseMq.removeEventListener?.('change', evaluate);
      noHoverMq.removeEventListener?.('change', evaluate);
      reducedMq.removeEventListener?.('change', evaluate);
    };
  }, []);

  const isActive = enabled && eligible;

  // Manage subtle cursor hiding class only when active and not over text input
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isActive && visible && cursorState !== 'text') {
      document.documentElement.setAttribute('data-kali-cyber-cursor', 'active');
    } else {
      document.documentElement.removeAttribute('data-kali-cyber-cursor');
    }
    return () => {
      document.documentElement.removeAttribute('data-kali-cyber-cursor');
    };
  }, [isActive, visible, cursorState]);

  useEffect(() => {
    if (!isActive) {
      setVisible(false);
      return;
    }

    let rafId = 0;
    let disposed = false;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      setVisible(true);
      const nextState = resolveTargetState(e.target, isDraggingRef.current);
      setCursorState((prev) => (prev === nextState ? prev : nextState));
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      posRef.current.x = e.clientX;
      posRef.current.y = e.clientY;
      setVisible(true);
      setIsPressed(true);
    };

    const onPointerUp = () => {
      setIsPressed(false);
      isDraggingRef.current = false;
    };

    const onDragStart = () => {
      isDraggingRef.current = true;
      setCursorState('drag');
    };

    const onDragEnd = () => {
      isDraggingRef.current = false;
      setCursorState('default');
    };

    const onLeave = () => {
      setVisible(false);
      setIsPressed(false);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('dragstart', onDragStart, { passive: true });
    window.addEventListener('dragend', onDragEnd, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);

    const animate = () => {
      if (disposed) return;
      const { x, y } = posRef.current;

      // Exact crisp core reticle tracks pointer immediately with zero lag
      if (headRef.current) {
        headRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }

      // Outer geometric ring eases smoothly toward pointer
      ringPosRef.current.x += (x - ringPosRef.current.x) * 0.28;
      ringPosRef.current.y += (y - ringPosRef.current.y) * 0.28;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringPosRef.current.x}px, ${ringPosRef.current.y}px, 0)`;
      }

      // Restrained 4-point smooth motion trail
      let leaderX = ringPosRef.current.x;
      let leaderY = ringPosRef.current.y;
      for (let i = 0; i < TRAIL_COUNT; i++) {
        const pt = trailPosRef.current[i];
        pt.x += (leaderX - pt.x) * 0.42;
        pt.y += (leaderY - pt.y) * 0.42;
        leaderX = pt.x;
        leaderY = pt.y;
        const el = trailRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0)`;
        }
      }

      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('dragend', onDragEnd);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
    };
  }, [isActive]);

  if (!isActive) return null;

  const effectiveState: CyberCursorState = isPressed && cursorState !== 'disabled' ? 'click' : cursorState;
  const hiddenForText = !visible || cursorState === 'text';

  const ringColor =
    effectiveState === 'disabled'
      ? '#94a3b8'
      : effectiveState === 'button' || effectiveState === 'click' || effectiveState === 'drag'
        ? accentColor
        : primaryColor;

  const ringScale =
    effectiveState === 'click'
      ? 0.78
      : effectiveState === 'button'
        ? 1.18
        : effectiveState === 'customize'
          ? 1.28
          : effectiveState === 'drag'
            ? 1.24
            : 1;

  return (
    <div
      data-testid="kali-cyber-cursor"
      data-cursor-state={effectiveState}
      data-cursor-visible={hiddenForText ? 'false' : 'true'}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
      style={{ opacity: hiddenForText ? 0 : 1, transition: 'opacity 120ms ease' }}
    >
      {/* Subtle geometric motion trail */}
      {Array.from({ length: TRAIL_COUNT }).map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            trailRefs.current[i] = el;
          }}
          className="pointer-events-none fixed top-0 left-0 -ml-1 -mt-1 h-2 w-2 rounded-xs will-change-transform"
          style={{
            backgroundColor: i % 2 === 0 ? primaryColor : accentColor,
            opacity: (TRAIL_COUNT - i) * 0.085,
            scale: String(0.85 - i * 0.14),
          }}
        />
      ))}

      {/* Outer Hexagonal Cyber Targeting Reticle */}
      <div
        ref={ringRef}
        className="pointer-events-none fixed top-0 left-0 -ml-5 -mt-5 h-10 w-10 will-change-transform"
      >
        <svg
          viewBox="0 0 40 40"
          className="h-10 w-10 overflow-visible"
          style={{
            transform: `scale(${ringScale}) rotate(${
              effectiveState === 'button' ? '30deg' : effectiveState === 'drag' ? '45deg' : '0deg'
            })`,
            transition: 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Segmented Hexagonal Frame */}
          <polygon
            points="20,3 35,11.5 35,28.5 20,37 5,28.5 5,11.5"
            fill="none"
            stroke={ringColor}
            strokeWidth={effectiveState === 'button' || effectiveState === 'click' ? 1.8 : 1.35}
            strokeDasharray={
              effectiveState === 'disabled'
                ? '4 4'
                : effectiveState === 'customize'
                  ? '8 3'
                  : '14 4'
            }
            opacity={0.9}
          />
          {/* Corner Targeting Ticks */}
          <line x1="20" y1="0.5" x2="20" y2="5.5" stroke={accentColor} strokeWidth="1.5" />
          <line x1="20" y1="34.5" x2="20" y2="39.5" stroke={accentColor} strokeWidth="1.5" />
          <line x1="0.5" y1="20" x2="5.5" y2="20" stroke={primaryColor} strokeWidth="1.5" />
          <line x1="34.5" y1="20" x2="39.5" y2="20" stroke={primaryColor} strokeWidth="1.5" />
          {effectiveState === 'disabled' && (
            <line x1="11" y1="11" x2="29" y2="29" stroke="#dc2626" strokeWidth="1.6" />
          )}
        </svg>
      </div>

      {/* Central Precision Pointer Core (Zero Lag) */}
      <div
        ref={headRef}
        className="pointer-events-none fixed top-0 left-0 -ml-2 -mt-2 h-4 w-4 will-change-transform"
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4">
          <polygon
            points="8,2 14,8 8,14 2,8"
            fill={effectiveState === 'click' ? accentColor : '#ffffff'}
            stroke={ringColor}
            strokeWidth="1.8"
          />
          <circle cx="8" cy="8" r="1.7" fill={ringColor} />
        </svg>
      </div>
    </div>
  );
};
