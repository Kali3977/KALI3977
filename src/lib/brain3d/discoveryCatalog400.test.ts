import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAIN_DISCOVERIES_400,
  BRAIN_REGIONS,
  computeDiscoveryProgress,
  computeExpectedElementTotal,
  computeFocusCameraPose,
  computeZoomLevel,
  getDiscoveriesForRegion,
  getDiscoveryById,
  getRelatedDiscoveries,
  getVisibleCalloutDiscoveries,
  MAX_CAMERA_DISTANCE,
  MIN_CAMERA_DISTANCE,
  popNavHistory,
  pushNavHistory,
  searchDiscoveries,
  TARGET_ELEMENT_BUDGET,
} from './discoveryCatalog400';

test('catalog delivers exactly 400 unique cybersecurity discovery objects across all 7 anatomical regions', () => {
  assert.equal(BRAIN_REGIONS.length, 7);
  assert.equal(BRAIN_DISCOVERIES_400.length, 400);

  const ids = new Set<string>();
  const names = new Set<string>();
  for (const item of BRAIN_DISCOVERIES_400) {
    assert.ok(!ids.has(item.id), `Duplicate discovery id: ${item.id}`);
    assert.ok(!names.has(item.name), `Duplicate discovery name: ${item.name}`);
    ids.add(item.id);
    names.add(item.name);
    assert.ok(item.purpose.length > 20, `Purpose too short for ${item.id}`);
    assert.ok(item.technicalExplanation.length > 20, `Technical explanation too short for ${item.id}`);
    assert.ok(item.howItWorks.length > 20, `How it works too short for ${item.id}`);
    assert.ok(item.officialDocUrl.startsWith('https://'), `Invalid doc URL for ${item.id}`);
    assert.ok(item.level4Components.length >= 4, `Level 4 components missing for ${item.id}`);
    assert.ok(getRelatedDiscoveries(item.id).length >= 2, `Related concepts missing for ${item.id}`);
  }

  for (const region of BRAIN_REGIONS) {
    const items = getDiscoveriesForRegion(region.id);
    assert.ok(items.length >= 55, `Region ${region.id} should have >= 55 discoveries, got ${items.length}`);
  }
});

test('all flagship tools, crypto primitives, forensics, defense, web security, and Linux items exist', () => {
  const mustHave = [
    'kali-linux-terminal',
    'zsh-bash-shell',
    'linux-filesystem-hierarchy',
    'tool-nmap',
    'tool-wireshark',
    'tool-burp-suite',
    'tool-metasploit',
    'tool-hashcat',
    'tool-john-the-ripper',
    'net-routers',
    'net-switches',
    'net-firewalls',
    'net-dns',
    'net-tcp-ip',
    'crypto-aes-gcm',
    'crypto-rsa-oaep',
    'crypto-ecc-curve25519',
    'crypto-ml-kem',
    'crypto-ml-dsa',
    'for-disk-imaging',
    'for-memory-analysis',
    'for-malware-analysis',
    'def-soc-operations',
    'def-siem-correlation',
    'def-ids-detection',
    'def-incident-response',
    'web-sqli',
    'web-xss',
    'web-authentication',
    'web-api-security',
  ];

  for (const id of mustHave) {
    const obj = getDiscoveryById(id);
    assert.ok(obj, `Missing required flagship discovery: ${id}`);
  }

  const kali = getDiscoveryById('kali-linux-terminal');
  assert.ok(kali?.terminalExample, 'Terminal discovery must include an illustrative read-only terminal snippet');
});

test('element budget matches 20,000+ specification exactly', () => {
  assert.equal(TARGET_ELEMENT_BUDGET.neuralNodes, 6000);
  assert.equal(TARGET_ELEMENT_BUDGET.circuitPathwaySegments, 5000);
  assert.equal(TARGET_ELEMENT_BUDGET.synapseConnectors, 3000);
  assert.equal(TARGET_ELEMENT_BUDGET.microchipComponents, 1800);
  assert.equal(TARGET_ELEMENT_BUDGET.fiberOpticStrands, 1800);
  assert.equal(TARGET_ELEMENT_BUDGET.surfaceMicroDetails, 2000);
  assert.equal(TARGET_ELEMENT_BUDGET.cybersecurityDiscoveryObjects, 400);
  assert.equal(computeExpectedElementTotal(), 20000);
});

test('5-level zoom thresholds, callout clutter caps, search, progress, and Back history work cleanly', () => {
  assert.equal(computeZoomLevel(5.1), 1);
  assert.equal(computeZoomLevel(3.8), 2);
  assert.equal(computeZoomLevel(2.6), 3);
  assert.equal(computeZoomLevel(1.8), 4);
  assert.equal(computeZoomLevel(1.2), 5);

  assert.equal(getVisibleCalloutDiscoveries(1, null, null).length, 0);
  assert.ok(getVisibleCalloutDiscoveries(2, 'motor-cortex', null).length <= 8);
  assert.ok(getVisibleCalloutDiscoveries(3, 'motor-cortex', 'tool-nmap').some((d) => d.id === 'tool-nmap'));

  const nmapHits = searchDiscoveries('nmap');
  assert.ok(nmapHits.some((d) => d.id === 'tool-nmap'));

  const pose = computeFocusCameraPose({ x: 0.5, y: 0.5, z: 0.5 }, { x: 0.5, y: 0.5, z: 0.5 }, 1.24);
  const d = Math.hypot(
    pose.position.x - pose.target.x,
    pose.position.y - pose.target.y,
    pose.position.z - pose.target.z,
  );
  assert.ok(d >= MIN_CAMERA_DISTANCE - 0.01 && d <= MAX_CAMERA_DISTANCE + 0.01);

  const prog = computeDiscoveryProgress(['tool-nmap', 'kali-linux-terminal']);
  assert.equal(prog.discoveredCount, 2);
  assert.equal(prog.totalCount, 400);

  let stack = pushNavHistory([], { zoomLevel: 1, regionId: null, objectId: null });
  stack = pushNavHistory(stack, { zoomLevel: 3, regionId: 'motor-cortex', objectId: 'tool-nmap' });
  const pop = popNavHistory(stack);
  assert.equal(pop.previous?.objectId, 'tool-nmap');
  assert.equal(pop.remaining.length, 1);
});
