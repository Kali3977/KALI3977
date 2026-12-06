import React, { useRef, useState } from 'react';
import { motion, useInView } from 'motion/react';
import { useFeatureControls } from '../../context/FeatureControlContext';
import { computeCardTilt } from '../../lib/domain/cyber-story';

interface KineticMaskHeadingProps {
  as?: 'h1' | 'h2' | 'h3';
  id?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Curtain clip-path kinetic typography reveal inspired by editorial interactive sites.
 * Falls back to immediate crisp rendering when reduced motion or kill-switch is active.
 */
export const KineticMaskHeading: React.FC<KineticMaskHeadingProps> = ({
  as = 'h2',
  id,
  children,
  className = '',
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const disable = reducedMotion || !isFeatureEnabled('animationSystem');
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.25 });

  const Tag = as;

  if (disable) {
    return (
      <Tag id={id} className={className}>
        {children}
      </Tag>
    );
  }

  return (
    <div ref={ref} className="overflow-hidden">
      <motion.div
        initial={{ y: '48%', opacity: 0, clipPath: 'inset(0 0 100% 0)' }}
        animate={
          inView
            ? { y: '0%', opacity: 1, clipPath: 'inset(0 0 0% 0)' }
            : { y: '48%', opacity: 0, clipPath: 'inset(0 0 100% 0)' }
        }
        transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
      >
        <Tag id={id} className={className}>
          {children}
        </Tag>
      </motion.div>
    </div>
  );
};

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
}

/**
 * Tactile pointer-reactive button with subtle spring magnetic pull and press detent.
 */
export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 4.5,
  className = '',
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const disable = reducedMotion || !isFeatureEnabled('animationSystem');
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    if (disable || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setOffset({
      x: Number((nx * 2 * strength).toFixed(2)),
      y: Number((ny * 2 * strength).toFixed(2)),
    });
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    if (offset.x !== 0 || offset.y !== 0) {
      setOffset({ x: 0, y: 0 });
    }
  };

  return (
    <button
      ref={btnRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={
        disable
          ? undefined
          : {
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
              transition:
                offset.x === 0 && offset.y === 0
                  ? 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1), background-color 160ms ease, border-color 160ms ease'
                  : 'transform 80ms linear, background-color 160ms ease, border-color 160ms ease',
            }
      }
      className={`kali-btn-press ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
};

interface CyberTiltCardProps {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  testId?: string;
  maxDeg?: number;
}

/**
 * Interactive card with subtle 3D perspective tilt and calibrated pointer spotlight
 * harmonized with KALI3977's emerald/muted-sage accent.
 */
export const CyberTiltCard: React.FC<CyberTiltCardProps> = ({
  children,
  onClick,
  className = '',
  testId,
  maxDeg = 4.2,
}) => {
  const { isFeatureEnabled, reducedMotion } = useFeatureControls();
  const disable =
    reducedMotion ||
    !isFeatureEnabled('animationSystem') ||
    !isFeatureEnabled('cardHoverEffects');
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50, hovered: false });

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disable || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const next = computeCardTilt(e.clientX, e.clientY, rect, maxDeg);
    setTilt({ ...next, hovered: true });
  };

  const handleLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50, hovered: false });
  };

  return (
    <button
      ref={cardRef}
      type="button"
      data-testid={testId}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={
        disable
          ? undefined
          : {
              transform: tilt.hovered
                ? `perspective(920px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translate3d(0, -2px, 0)`
                : 'perspective(920px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)',
              transition: tilt.hovered
                ? 'transform 90ms ease-out, border-color 180ms ease'
                : 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1), border-color 180ms ease',
              willChange: tilt.hovered ? 'transform' : 'auto',
            }
      }
      className={`group relative overflow-hidden text-left ${className}`.trim()}
    >
      {/* Subtle pointer-tracking specular sheen */}
      {!disable && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: tilt.hovered ? 1 : 0,
            background: `radial-gradient(240px circle at ${tilt.glowX}% ${tilt.glowY}%, rgba(16, 185, 129, 0.11), transparent 72%)`,
          }}
        />
      )}
      <span className="relative z-10 flex h-full w-full flex-col justify-between">{children}</span>
    </button>
  );
};
