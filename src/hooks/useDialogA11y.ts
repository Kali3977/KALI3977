import { useEffect, useRef, type RefObject } from 'react';
import {
  computeNextTrapTarget,
  getFocusableElements,
  shouldDismissDialogOnEscape,
} from '../lib/a11y/focus-trap';

export interface UseDialogA11yOptions {
  open: boolean;
  onClose?: () => void;
  closeOnEscape?: boolean;
  disabled?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

export function useDialogA11y(
  containerRef: RefObject<HTMLElement | null>,
  {
    open,
    onClose,
    closeOnEscape = true,
    disabled = false,
    initialFocusRef,
  }: UseDialogA11yOptions,
): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const renderOpenRef = useRef(false);
  const effectOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  if (open && !renderOpenRef.current && typeof document !== 'undefined') {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      previousFocusRef.current = active;
    }
  }
  renderOpenRef.current = open;

  useEffect(() => {
    const wasEffectOpen = effectOpenRef.current;
    effectOpenRef.current = open;

    if (!open) {
      if (wasEffectOpen) {
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        if (prev && prev.isConnected) {
          prev.focus({ preventScroll: true });
        }
      }
      return;
    }

    if (typeof document === 'undefined') return;

    const rafId = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;

      const preferred = initialFocusRef?.current;
      if (preferred && container.contains(preferred)) {
        preferred.focus({ preventScroll: true });
        return;
      }

      const active = document.activeElement;
      if (active instanceof HTMLElement && container.contains(active)) {
        return;
      }

      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        if (!container.hasAttribute('tabindex')) {
          container.setAttribute('tabindex', '-1');
        }
        container.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) return;

      if (
        shouldDismissDialogOnEscape({
          key: e.key,
          closeOnEscape,
          disabled,
          defaultPrevented: e.defaultPrevented,
        })
      ) {
        if (onCloseRef.current) {
          e.preventDefault();
          e.stopPropagation();
          onCloseRef.current();
        }
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus({ preventScroll: true });
          return;
        }

        const activeEl =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const nextTarget = computeNextTrapTarget(focusables, activeEl, e.shiftKey);
        if (nextTarget) {
          e.preventDefault();
          nextTarget.focus({ preventScroll: true });
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, closeOnEscape, disabled, containerRef, initialFocusRef]);
}
