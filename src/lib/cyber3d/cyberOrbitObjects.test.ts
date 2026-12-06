import test from 'node:test';
import assert from 'node:assert/strict';
import { CYBER_ORBIT_SPECS, getCyberOrbitPalette } from './cyberOrbitObjects';

test('CYBER_ORBIT_SPECS defines 7 distinct custom cybersecurity 3D objects with unique radii and speeds', () => {
  assert.equal(CYBER_ORBIT_SPECS.length, 7);

  const ids = new Set(CYBER_ORBIT_SPECS.map((s) => s.id));
  const radii = new Set(CYBER_ORBIT_SPECS.map((s) => s.orbitRadius));
  const speeds = new Set(CYBER_ORBIT_SPECS.map((s) => s.orbitSpeed));

  assert.equal(ids.size, 7);
  assert.equal(radii.size, 7, 'Each orbiting object must have a unique orbital radius to prevent visual collisions');
  assert.equal(speeds.size, 7, 'Each orbiting object must have a distinct orbital speed');

  for (const spec of CYBER_ORBIT_SPECS) {
    assert.ok(spec.orbitRadius >= 2.0, `${spec.id} must clear the central 3D core & perimeter rings`);
    assert.ok(Math.abs(spec.orbitSpeed) <= 0.25, `${spec.id} orbit speed must stay calm and readable`);
    assert.ok(spec.name.length >= 4);
    assert.ok(spec.subtitle.length >= 4);
  }
});

test('getCyberOrbitPalette returns harmonized dark and light palettes', () => {
  const dark = getCyberOrbitPalette(true);
  const light = getCyberOrbitPalette(false);

  assert.notEqual(dark.mint, light.mint);
  assert.notEqual(dark.chassis, light.chassis);
  assert.ok(dark.cyan > 0 && light.cyan > 0);
  assert.ok(dark.violet > 0 && light.violet > 0);
});
