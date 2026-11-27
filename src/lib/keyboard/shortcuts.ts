export interface KeyboardShortcutLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export function isGlobalSearchShortcut(e: KeyboardShortcutLike): boolean {
  if (!(e.ctrlKey || e.metaKey)) return false;
  if (e.altKey || e.shiftKey) return false;
  return e.key.toLowerCase() === 'k';
}

export function isTerminalClearShortcut(
  e: KeyboardShortcutLike,
  isTerminalActive: boolean,
): boolean {
  if (!isTerminalActive) return false;
  if (!(e.ctrlKey || e.metaKey)) return false;
  if (e.altKey || e.shiftKey) return false;
  return e.key.toLowerCase() === 'l';
}

export function isUnrelatedInputTarget(
  target: EventTarget | null,
  terminalContainer: HTMLElement | null,
): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  if (terminalContainer && terminalContainer.contains(target)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }
  return target.isContentEditable;
}
