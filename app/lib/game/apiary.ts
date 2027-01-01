export const FORAGE = 6;
type Point = { x: number; z: number; owner?: number };
export function byFlowers(a: Point, b: Point) {
  return (
    a.owner === b.owner &&
    (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= FORAGE * FORAGE
  );
}
// Only finished works enter this set. A swarm can visit all neighbouring
// beds, but many hives cannot multiply the same berry several times.
export function apiary<T extends Point>() {
  const hives = new Set<T>();
  const beds = new Set<T>();
  function nearest(origin: Point, targets: Set<T>) {
    let best: T | undefined,
      distance = Infinity;
    for (const target of targets) {
      if (!byFlowers(origin, target)) continue;
      const d = (origin.x - target.x) ** 2 + (origin.z - target.z) ** 2;
      if (d < distance) {
        best = target;
        distance = d;
      }
    }
    return best;
  }
  return {
    hives,
    beds,
    bedFor: (hive: Point) => nearest(hive, beds),
    hiveFor: (bed: Point) => nearest(bed, hives),
    remove(site: T) {
      hives.delete(site);
      beds.delete(site);
    },
  };
}

// A source needs to have been built. A jar waits until collected and the
// next cycle starts at collection, even across a reload or a long absence.
export function takeHoney(
  hive: Point & { ripeAt?: number },
  now: number,
  interval: number,
) {
  if (
    hive.owner !== undefined ||
    !Number.isFinite(hive.ripeAt) ||
    hive.ripeAt! <= 0 ||
    hive.ripeAt! > now
  )
    return false;
  hive.ripeAt = now + interval;
  return true;
}
export function approachComb(localX: number, localZ: number, above: number) {
  // Approach through the split in the trunk, never through its back wall.
  return (
    Math.abs(above) < 1.9 &&
    localZ >= -0.6 &&
    localZ < 6.9 &&
    Math.abs(localX) < Math.min(3.6, 1.35 + Math.max(0, localZ - 1.6) * 0.52)
  );
}
