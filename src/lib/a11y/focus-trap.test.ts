import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNextTrapTarget, shouldDismissDialogOnEscape } from './focus-trap.ts';

test('A11Y-01: computeNextTrapTarget wraps forward Tab and backward Shift+Tab strictly within modal bounds', () => {
  const controls = ['closeBtn', 'searchInput', 'submitBtn'];

  assert.equal(computeNextTrapTarget(controls, 'submitBtn', false), 'closeBtn');
  assert.equal(computeNextTrapTarget(controls, 'closeBtn', true), 'submitBtn');
  assert.equal(computeNextTrapTarget(controls, 'outsideElement', false), 'closeBtn');
  assert.equal(computeNextTrapTarget(controls, 'outsideElement', true), 'submitBtn');
  assert.equal(computeNextTrapTarget(controls, 'closeBtn', false), 'searchInput');
  assert.equal(computeNextTrapTarget(controls, 'submitBtn', true), 'searchInput');
  assert.equal(computeNextTrapTarget(['onlyBtn'], 'onlyBtn', false), 'onlyBtn');
  assert.equal(computeNextTrapTarget([], null, false), null);
});

test('A11Y-02: shouldDismissDialogOnEscape permits Escape only on non-critical dismissible modals', () => {
  assert.equal(
    shouldDismissDialogOnEscape({ key: 'Escape', closeOnEscape: true }),
    true,
  );
  assert.equal(
    shouldDismissDialogOnEscape({ key: 'Escape', closeOnEscape: false }),
    false,
  );
  assert.equal(
    shouldDismissDialogOnEscape({ key: 'Escape', closeOnEscape: true, disabled: true }),
    false,
  );
  assert.equal(
    shouldDismissDialogOnEscape({ key: 'Escape', closeOnEscape: true, defaultPrevented: true }),
    false,
  );
  assert.equal(
    shouldDismissDialogOnEscape({ key: 'Enter', closeOnEscape: true }),
    false,
  );
});
