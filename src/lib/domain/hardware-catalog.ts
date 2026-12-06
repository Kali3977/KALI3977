import { HARDWARE_CATALOG_PART1 } from './hardware-catalog-part1';
import { HARDWARE_CATALOG_PART2 } from './hardware-catalog-part2';
import type { HardwareDeviceProfile, HardwareModelId } from './hardware-devices';

export const HARDWARE_DEVICES: readonly HardwareDeviceProfile[] = [
  ...HARDWARE_CATALOG_PART1,
  ...HARDWARE_CATALOG_PART2,
];

const HARDWARE_BY_SLUG = new Map<string, HardwareDeviceProfile>(
  HARDWARE_DEVICES.map((d) => [d.slug, d]),
);

export function getHardwareDeviceBySlug(slug: string | null | undefined): HardwareDeviceProfile | null {
  if (!slug) return null;
  return HARDWARE_BY_SLUG.get(slug.trim().toLowerCase()) ?? null;
}

export function getAdjacentHardwareDevices(slug: HardwareModelId): {
  prev: HardwareDeviceProfile;
  next: HardwareDeviceProfile;
  index: number;
} {
  const idx = HARDWARE_DEVICES.findIndex((d) => d.slug === slug);
  const safeIdx = idx >= 0 ? idx : 0;
  const total = HARDWARE_DEVICES.length;
  return {
    prev: HARDWARE_DEVICES[(safeIdx - 1 + total) % total],
    next: HARDWARE_DEVICES[(safeIdx + 1) % total],
    index: safeIdx,
  };
}
