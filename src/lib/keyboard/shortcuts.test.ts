import test from 'node:test';
import assert from 'node:assert/strict';
import { isGlobalSearchShortcut, isTerminalClearShortcut } from './shortcuts.ts';

test('UX-04: Ctrl+K and Cmd+K match global search without modifier collisions', () => {
  assert.equal(
    isGlobalSearchShortcut({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }),
    true,
  );
  assert.equal(
    isGlobalSearchShortcut({ key: 'K', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false }),
    true,
  );
  assert.equal(
    isGlobalSearchShortcut({ key: 'k', ctrlKey: true, metaKey: false, altKey: true, shiftKey: false }),
    false,
  );
  assert.equal(
    isGlobalSearchShortcut({ key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }),
    false,
  );
});

test('UX-04: Ctrl+L and Cmd+L trigger terminal clear ONLY when terminal scope is active', () => {
  assert.equal(
    isTerminalClearShortcut({ key: 'l', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }, true),
    true,
  );
  assert.equal(
    isTerminalClearShortcut({ key: 'L', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false }, true),
    true,
  );
  // Outside active terminal scope, browser address bar shortcut must not be hijacked
  assert.equal(
    isTerminalClearShortcut({ key: 'l', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }, false),
    false,
  );
});
