import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp01,
  computeCardTilt,
  computeHeroNodeLayout,
  computeStoryStage,
  resolveMotionProfile,
  smoothstep,
} from './cyber-story';

test('clamp01 clamps out-of-range and non-finite values safely', () => {
  assert.equal(clamp01(-0.5), 0);
  assert.equal(clamp01(0.42), 0.42);
  assert.equal(clamp01(3.14), 1);
  assert.equal(clamp01(Number.NaN), 0);
  assert.equal(clamp01(Number.POSITIVE_INFINITY), 0);
});

test('smoothstep is monotonic between edge0 and edge1', () => {
  assert.equal(smoothstep(0.2, 0.8, 0.1), 0);
  assert.ok(Math.abs(smoothstep(0.2, 0.8, 0.5) - 0.5) < 1e-12);
  assert.equal(smoothstep(0.2, 0.8, 0.9), 1);
});

test('computeStoryStage transitions cleanly across all 3 cybersecurity chapters', () => {
  const start = computeStoryStage(0);
  assert.equal(start.chapterIndex, 0);
  assert.equal(start.chapterId, 'recon');
  assert.equal(start.networkFormation, 0);
  assert.equal(start.scanSweep, 0);
  assert.equal(start.latticeLock, 0);

  const mid = computeStoryStage(0.5);
  assert.equal(mid.chapterIndex, 1);
  assert.equal(mid.chapterId, 'labs');
  assert.equal(mid.networkFormation, 1);
  assert.ok(mid.scanSweep > 0.3 && mid.scanSweep < 0.7);
  assert.equal(mid.latticeLock, 0);

  const end = computeStoryStage(1);
  assert.equal(end.chapterIndex, 2);
  assert.equal(end.chapterId, 'mastery');
  assert.equal(end.networkFormation, 1);
  assert.equal(end.scanSweep, 1);
  assert.equal(end.latticeLock, 1);
});

test('computeHeroNodeLayout places distinct orbital nodes at balanced radii', () => {
  const domains = [
    { id: 'web', label: 'Web Security', category: 'Web' },
    { id: 'crypto', label: 'Cryptography', category: 'Cryptography' },
    { id: 'forensics', label: 'Forensics', category: 'Forensics' },
    { id: 'reverse', label: 'Reverse Eng', category: 'Reverse Engineering' },
    { id: 'pwn', label: 'Binary Pwn', category: 'Pwn' },
    { id: 'linux', label: 'Kali Linux', category: 'Linux' },
  ];
  const nodes = computeHeroNodeLayout(domains, 2.0);
  assert.equal(nodes.length, 6);
  for (const node of nodes) {
    const radialDist = Math.hypot(node.x, node.z);
    assert.ok(radialDist >= 1.85 && radialDist <= 2.2, `radialDist ${radialDist} out of expected range`);
  }
  // Ensure no two nodes occupy the same 3D coordinate
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dist = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y, nodes[i].z - nodes[j].z);
      assert.ok(dist > 0.8, `nodes ${i} and ${j} too close: ${dist}`);
    }
  }
});

test('computeCardTilt clamps angles and centers neutral pointer', () => {
  const rect = { left: 100, top: 200, width: 300, height: 200 };
  const center = computeCardTilt(250, 300, rect, 6);
  assert.deepEqual(center, { rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 });

  const topLeft = computeCardTilt(100, 200, rect, 6);
  assert.equal(topLeft.rotateX, 6);
  assert.equal(topLeft.rotateY, -6);
  assert.equal(topLeft.glowX, 0);
  assert.equal(topLeft.glowY, 0);

  const invalid = computeCardTilt(Number.NaN, 0, { left: 0, top: 0, width: 0, height: 0 });
  assert.deepEqual(invalid, { rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 });
});

test('resolveMotionProfile respects reduced motion, kill-switch, and device tiers', () => {
  assert.equal(
    resolveMotionProfile({ reducedMotion: true, animationsEnabled: true, webglSupported: true, viewportWidth: 1440 }),
    'reduced-svg',
  );
  assert.equal(
    resolveMotionProfile({ reducedMotion: false, animationsEnabled: false, webglSupported: true, viewportWidth: 1440 }),
    'reduced-svg',
  );
  assert.equal(
    resolveMotionProfile({ reducedMotion: false, animationsEnabled: true, webglSupported: false, viewportWidth: 1440 }),
    'reduced-svg',
  );
  assert.equal(
    resolveMotionProfile({ reducedMotion: false, animationsEnabled: true, webglSupported: true, viewportWidth: 390 }),
    'lite-3d',
  );
  assert.equal(
    resolveMotionProfile({ reducedMotion: false, animationsEnabled: true, webglSupported: true, viewportWidth: 1440 }),
    'full-3d',
  );
});
