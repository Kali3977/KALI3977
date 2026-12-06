import test from 'node:test';
import assert from 'node:assert/strict';
import { HARDWARE_DEVICES, getAdjacentHardwareDevices, getHardwareDeviceBySlug } from './hardware-catalog';
import {
  ALL_HARDWARE_IDS,
  HARDWARE_DISCLAIMER_HEADING,
  HARDWARE_DISCLAIMER_PARAGRAPHS,
  filterHardwareDevices,
  parseHardwareSlugFromLocation,
} from './hardware-devices';

test('catalog contains all 20 required cybersecurity hardware devices with unique verified profiles', () => {
  assert.equal(HARDWARE_DEVICES.length, 20);
  const slugs = new Set(HARDWARE_DEVICES.map((d) => d.slug));
  assert.equal(slugs.size, 20);
  for (const id of ALL_HARDWARE_IDS) {
    const dev = getHardwareDeviceBySlug(id);
    assert.ok(dev, `Missing required hardware device: ${id}`);
    assert.equal(dev.modelStatus, 'complete');
    assert.ok(dev.manufacturer.length > 2, `Missing manufacturer for ${id}`);
    assert.ok(dev.modelVersion.length > 2, `Missing modelVersion for ${id}`);
    assert.ok(dev.hotspots.length >= 3, `Expected >= 3 3D hotspots for ${id}`);
    assert.ok(dev.functions.length >= 2, `Expected >= 2 detailed functions for ${id}`);
    assert.ok(dev.howItWorks.signalFlow.length >= 3, `Expected >= 3 signal flow nodes for ${id}`);
    assert.ok(dev.realWorldUses.length >= 2, `Expected >= 2 real-world uses for ${id}`);
    assert.ok(dev.officialResources.length >= 2, `Expected >= 2 verified resources for ${id}`);
    for (const res of dev.officialResources) {
      assert.ok(res.url.startsWith('https://'), `Resource URL must use https:// for ${id}: ${res.url}`);
    }
    for (const hs of dev.hotspots) {
      assert.equal(hs.position.length, 3);
      assert.ok(hs.position.every((n) => Number.isFinite(n)), `Invalid hotspot coord on ${id}/${hs.id}`);
    }
  }
});

test('educational disclaimer text matches mandatory heading and four paragraphs', () => {
  assert.equal(HARDWARE_DISCLAIMER_HEADING, 'EDUCATIONAL & AUTHORIZED USE ONLY');
  assert.equal(HARDWARE_DISCLAIMER_PARAGRAPHS.length, 4);
  assert.match(HARDWARE_DISCLAIMER_PARAGRAPHS[0], /strictly for educational purposes/i);
});

test('filterHardwareDevices supports search, category, difficulty, beginner/advanced, saved and recent collections', () => {
  const sdr = filterHardwareDevices(HARDWARE_DEVICES, { category: 'SDR & RF' });
  assert.ok(sdr.some((d) => d.slug === 'hackrf-one'));
  assert.ok(sdr.some((d) => d.slug === 'yard-stick-one'));
  assert.ok(sdr.some((d) => d.slug === 'pandwarf'));

  const search = filterHardwareDevices(HARDWARE_DEVICES, { query: 'cc1101' });
  assert.equal(search.length, 1);
  assert.equal(search[0].slug, 'flipper-zero');

  const beginner = filterHardwareDevices(HARDWARE_DEVICES, { collection: 'beginner' });
  assert.ok(beginner.length >= 4);
  assert.ok(beginner.every((d) => d.difficulty === 'Beginner'));

  const advanced = filterHardwareDevices(HARDWARE_DEVICES, { collection: 'advanced' });
  assert.ok(advanced.length >= 5);
  assert.ok(advanced.every((d) => d.difficulty === 'Advanced'));

  const saved = filterHardwareDevices(HARDWARE_DEVICES, {
    collection: 'saved',
    savedIds: ['cynthion', 'flipper-zero'],
  });
  assert.equal(saved.length, 2);

  const recent = filterHardwareDevices(HARDWARE_DEVICES, {
    collection: 'recent',
    recentIds: ['cynthion', 'bus-pirate'],
  });
  assert.deepEqual(
    recent.map((d) => d.slug),
    ['cynthion', 'bus-pirate'],
  );
});

test('parseHardwareSlugFromLocation resolves valid #hardware/<slug> routes and rejects unknown slugs', () => {
  assert.equal(parseHardwareSlugFromLocation({ hash: '#hardware/flipper-zero' }), 'flipper-zero');
  assert.equal(parseHardwareSlugFromLocation({ hash: '#/hardware/cynthion?tab=specs' }), 'cynthion');
  assert.equal(parseHardwareSlugFromLocation({ pathname: '/hardware/raspberry-pi-5' }), 'raspberry-pi-5');
  assert.equal(parseHardwareSlugFromLocation({ hash: '#hardware' }), null);
  assert.equal(parseHardwareSlugFromLocation({ hash: '#hardware/nonexistent-device' }), null);
});

test('getAdjacentHardwareDevices wraps cleanly at catalog boundaries', () => {
  const first = getAdjacentHardwareDevices('flipper-zero');
  assert.equal(first.index, 0);
  assert.equal(first.prev.slug, 'cynthion');
  assert.equal(first.next.slug, 'hackrf-one');

  const last = getAdjacentHardwareDevices('cynthion');
  assert.equal(last.index, 19);
  assert.equal(last.prev.slug, 'chameleon-ultra');
  assert.equal(last.next.slug, 'flipper-zero');
});
