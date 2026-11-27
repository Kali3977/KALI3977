export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable="true"]',
].join(', ');

export function isElementVisibleForFocus(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled')) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (typeof el.getClientRects === 'function') {
    const rects = el.getClientRects();
    if (rects.length === 0) return false;
  }
  return true;
}

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const raw = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return raw.filter((el) => {
    const tabIdx = el.getAttribute('tabindex');
    if (tabIdx !== null && Number(tabIdx) < 0) return false;
    return isElementVisibleForFocus(el);
  });
}

export function computeNextTrapTarget<T>(
  focusables: readonly T[],
  activeElement: T | null,
  shiftKey: boolean,
): T | null {
  if (focusables.length === 0) return null;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const currentIdx = activeElement ? focusables.indexOf(activeElement) : -1;

  if (shiftKey) {
    if (currentIdx <= 0) {
      return last;
    }
    return focusables[currentIdx - 1] ?? last;
  }

  if (currentIdx === -1 || currentIdx >= focusables.length - 1) {
    return first;
  }
  return focusables[currentIdx + 1] ?? first;
}

export function shouldDismissDialogOnEscape(opts: {
  key: string;
  closeOnEscape: boolean;
  disabled?: boolean;
  defaultPrevented?: boolean;
}): boolean {
  if (opts.defaultPrevented) return false;
  if (opts.key !== 'Escape') return false;
  if (!opts.closeOnEscape || opts.disabled) return false;
  return true;
}
