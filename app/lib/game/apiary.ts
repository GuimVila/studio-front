import type { Field } from "./field";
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

type Planting = Point & { rot: number; field?: Field };

// Check the actual flowering row, not the centre of a mixed plot. Transform
// the hive into the frame of the field and pick the closest clump in that
// row. The same target drives the preview, the flights and the reward.
export function sunflowerAt(hive: Point, site: Planting) {
  const f = site.field;
  const dx = hive.x - site.x,
    dz = hive.z - site.z;
  if (
    !f ||
    site.owner !== hive.owner ||
    Math.abs(dx) > FORAGE + 3 ||
    Math.abs(dz) > FORAGE + 3
  )
    return;
  const c = Math.cos(site.rot),
    s = Math.sin(site.rot);
  const x = dx * c - dz * s,
    z = dx * s + dz * c;
  const half = (f.width - 1) / 2;
  const u = Math.min(half, Math.max(-half, Math.round(x + half) - half));
  let best = Infinity,
    row = 0;
  for (let i = 0; i < f.rows.length; i++) {
    if (f.rows[i] !== "sunflower") continue;
    const v = i - (f.rows.length - 1) / 2;
    const d2 = (u - x) ** 2 + (v - z) ** 2;
    if (d2 < best) {
      best = d2;
      row = v;
    }
  }
  if (best <= FORAGE * FORAGE)
    return {
      x: site.x + u * c + row * s,
      z: site.z - u * s + row * c,
      distance2: best,
    };
}

export function nearestSunflower(hive: Point, fields: Iterable<Planting>) {
  let target: ReturnType<typeof sunflowerAt>;
  for (const field of fields) {
    const p = sunflowerAt(hive, field);
    if (p && (!target || p.distance2 < target.distance2)) target = p;
  }
  return target;
}
