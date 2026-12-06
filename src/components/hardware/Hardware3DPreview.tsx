import React, { useEffect, useRef, useState } from 'react';
import { Cpu } from 'lucide-react';
import type { HardwareModelId } from '../../lib/domain/hardware-devices';
import {
  getCachedHardwareThumbnail,
  renderHardwareThumbnail,
  type PreviewThemeMode,
} from '../../lib/hardware3d/thumbnailRenderer';

interface Hardware3DPreviewProps {
  modelId: HardwareModelId;
  deviceName: string;
  className?: string;
}

function readDocumentTheme(): PreviewThemeMode {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function Hardware3DPreview({
  modelId,
  deviceName,
  className = '',
}: Hardware3DPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [theme, setTheme] = useState<PreviewThemeMode>(() => readDocumentTheme());
  const [visible, setVisible] = useState(false);
  const [src, setSrc] = useState<string | null>(() => getCachedHardwareThumbnail(modelId, readDocumentTheme()));
  const [failed, setFailed] = useState(false);

  // Sync with KALI3977 theme switcher (.dark class on <html>)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setTheme(readDocumentTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  // Only kick off offscreen 3D rendering when card approaches viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '480px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const cached = getCachedHardwareThumbnail(modelId, theme);
    if (cached) {
      setSrc(cached);
      setFailed(false);
      return;
    }
    if (!visible) return;

    let cancelled = false;
    renderHardwareThumbnail(modelId, theme).then((url) => {
      if (cancelled) return;
      if (url) {
        setSrc(url);
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [modelId, theme, visible]);

  return (
    <div
      ref={containerRef}
      data-testid={`hardware-preview-${modelId}`}
      className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-kali-border bg-gradient-to-b from-kali-inset via-kali-elevated/60 to-kali-inset ${className}`}
    >
      {/* Subtle engineering studio grid floor accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07] dark:opacity-[0.1]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 62%, var(--kali-accent) 0%, transparent 62%), linear-gradient(to right, var(--kali-border-strong) 1px, transparent 1px), linear-gradient(to bottom, var(--kali-border-strong) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 24px 24px, 24px 24px',
        }}
      />

      {src ? (
        <img
          src={src}
          alt={`Interactive 3D hardware model preview of ${deviceName}`}
          loading="lazy"
          decoding="async"
          className="relative z-10 h-full w-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : failed ? (
        <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center text-kali-muted">
          <Cpu className="h-8 w-8 text-kali-accent opacity-80" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase tracking-wider">3D Hardware Model</span>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col items-center gap-2 text-kali-muted">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-kali-border-strong border-t-kali-accent" />
          <span className="font-mono text-[10px] uppercase tracking-widest">Rendering 3D…</span>
        </div>
      )}
    </div>
  );
}
