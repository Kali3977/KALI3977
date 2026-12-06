import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAIN_DISCOVERIES,
  BRAIN_REGIONS,
  computeDiscoveryProgress,
  computeFocusCameraPose,
  computeZoomLevel,
  findClosestRegion,
  getDiscoveriesForRegion,
  getDiscoveryById,
  getRegionById,
  getRelatedDiscoveries,
  getVisibleDiscoveries,
  MAX_CAMERA_DISTANCE,
  MIN_CAMERA_DISTANCE,
  type DiscoveryCategoryId,
} from './brainCatalog';

test('brain catalog covers all 7 required cybersecurity discovery categories', () => {
  const expectedCategories: DiscoveryCategoryId[] = [
    'terminal-os',
    'security-tools',
    'networking',
    'cryptography',
    'digital-forensics',
    'cyber-defence',
    'web-security',
  ];

  assert.equal(BRAIN_REGIONS.length, 7);
  const regionCategories = new Set(BRAIN_REGIONS.map((r) => r.categoryId));
  for (const category of expectedCategories) {
    assert.ok(regionCategories.has(category), `Missing brain region for category ${category}`);
  }

  for (const region of BRAIN_REGIONS) {
    const items = getDiscoveriesForRegion(region.id);
    assert.ok(items.length >= 2, `Region ${region.id} should contain at least 2 micro discoveries`);
  }
});

test('all required flagship security tools and domains exist with valid official HTTPS documentation URLs', () => {
  const requiredIds = [
    'kali-linux-terminal',
    'linux-os-shell',
    'tool-nmap',
    'tool-wireshark',
    'tool-burp-suite',
    'tool-metasploit',
    'network-router-switch',
    'network-firewall',
    'network-packet-stream',
    'crypto-encryption-lock',
    'crypto-hardware-key',
    'crypto-post-quantum',
    'forensics-disk-memory',
    'forensics-malware-sandbox',
    'defence-soc-ids',
    'defence-incident-response',
    'websec-sqli-xss',
    'websec-auth-api',
  ];

  const seenIds = new Set<string>();
  for (const obj of BRAIN_DISCOVERIES) {
    assert.ok(!seenIds.has(obj.id), `Duplicate discovery id ${obj.id}`);
    seenIds.add(obj.id);
    assert.ok(getRegionById(obj.regionId), `Unknown regionId ${obj.regionId}`);
    assert.ok(obj.readMore.mainUseCases.length >= 3, `${obj.id} should list at least 3 use cases`);
    assert.ok(
      obj.readMore.officialDocUrl.startsWith('https://'),
      `${obj.id} officialDocUrl must be HTTPS`,
    );
    for (const resource of obj.readMore.learningResources) {
      assert.ok(resource.url.startsWith('https://'), `Resource URL in ${obj.id} must be HTTPS`);
    }
    const related = getRelatedDiscoveries(obj.id);
    assert.equal(
      related.length,
      obj.relatedIds.length,
      `All relatedIds for ${obj.id} must resolve to valid discovery objects`,
    );
  }

  for (const id of requiredIds) {
    assert.ok(getDiscoveryById(id), `Required discovery object missing: ${id}`);
  }
});

test('computeZoomLevel maps camera distances cleanly across Levels 1 to 4', () => {
  assert.equal(computeZoomLevel(6.2), 1);
  assert.equal(computeZoomLevel(5.0), 1);
  assert.equal(computeZoomLevel(4.4), 2);
  assert.equal(computeZoomLevel(3.6), 2);
  assert.equal(computeZoomLevel(3.2), 3);
  assert.equal(computeZoomLevel(2.5), 3);
  assert.equal(computeZoomLevel(2.1), 4);
  assert.equal(computeZoomLevel(1.5), 4);
  assert.equal(computeZoomLevel(Number.NaN), 1);
});

test('progressive discovery avoids marker clutter at Level 1 and expands by zoom depth', () => {
  const level1 = getVisibleDiscoveries(1, null, null);
  assert.equal(level1.length, 0, 'Level 1 overview should display only major regions, not all micro-objects');

  const level2Overview = getVisibleDiscoveries(2, null, null);
  assert.ok(level2Overview.length > 0 && level2Overview.length <= 7);

  const level2Motor = getVisibleDiscoveries(2, 'motor-cortex', null);
  assert.ok(level2Motor.every((item) => item.regionId === 'motor-cortex'));

  const level3Motor = getVisibleDiscoveries(3, 'motor-cortex', null);
  assert.ok(level3Motor.length >= level2Motor.length);

  const level4All = getVisibleDiscoveries(4, null, null);
  assert.equal(level4All.length, BRAIN_DISCOVERIES.length);
});

test('computeFocusCameraPose returns finite non-clipping camera coordinates', () => {
  const nmap = getDiscoveryById('tool-nmap');
  assert.ok(nmap);
  const pose = computeFocusCameraPose(nmap.anchor, nmap.normal, nmap.focusDistance);
  const dist = Math.hypot(
    pose.position.x - pose.target.x,
    pose.position.y - pose.target.y,
    pose.position.z - pose.target.z,
  );
  assert.ok(dist >= MIN_CAMERA_DISTANCE - 0.01 && dist <= MAX_CAMERA_DISTANCE + 0.01);
  assert.ok(Number.isFinite(pose.position.x) && Number.isFinite(pose.position.y) && Number.isFinite(pose.position.z));
});

test('findClosestRegion and computeDiscoveryProgress behave deterministically', () => {
  const frontalRegion = findClosestRegion({ x: 0.1, y: 0.2, z: 1.5 });
  assert.equal(frontalRegion.id, 'prefrontal-cortex');

  const occipitalRegion = findClosestRegion({ x: -0.3, y: 0.2, z: -1.6 });
  assert.equal(occipitalRegion.id, 'occipital-cortex');

  const progress = computeDiscoveryProgress(['tool-nmap', 'tool-wireshark', 'non-existent-id']);
  assert.equal(progress.discoveredCount, 2);
  assert.equal(progress.totalCount, BRAIN_DISCOVERIES.length);
  assert.equal(progress.percentage, Math.round((2 / BRAIN_DISCOVERIES.length) * 100));
});

test('every discovery maps to a valid Level 4 micro-world and nav history stack pops cleanly', async () => {
  const { getMicroWorldMeta, pushNavHistory, popNavHistory } = await import('./brainCatalog');
  const { sampleHemisphereSurface } = await import('./brainSurface');

  const seenMicroTypes = new Set<string>();
  for (const obj of BRAIN_DISCOVERIES) {
    const meta = getMicroWorldMeta(obj);
    assert.ok(meta.title.length > 5);
    assert.ok(meta.subtitle.length > 10);
    seenMicroTypes.add(meta.type);
  }
  assert.equal(seenMicroTypes.size, 7, 'All 7 bespoke Level-4 micro-world types should be utilized');

  let stack = pushNavHistory([], { zoomLevel: 1, regionId: null, objectId: null });
  stack = pushNavHistory(stack, { zoomLevel: 1, regionId: null, objectId: null }); // dedupe
  assert.equal(stack.length, 1);
  stack = pushNavHistory(stack, { zoomLevel: 2, regionId: 'motor-cortex', objectId: null });
  assert.equal(stack.length, 2);
  const popped = popNavHistory(stack);
  assert.equal(popped.previous?.regionId, 'motor-cortex');
  assert.equal(popped.remaining.length, 1);

  // Verify anatomical hemisphere symmetry & tight fissure separation
  const leftMedial = sampleHemisphereSurface(1, 0, 0, -1, true, 0);
  const rightMedial = sampleHemisphereSurface(-1, 0, 0, 1, true, 0);
  assert.ok(leftMedial.x < -0.02 && rightMedial.x > 0.02, 'Hemispheres should maintain narrow interhemispheric fissure');
});
