// Match the room priority allowance for unfinished furniture. A rotated
// 5 × 4 m field needs its half-diagonal plus 2.2 m of interaction range.
export function workExtent(radius: number, field: boolean, indoorWork = false) {
  if (field) return 5.5;
  return radius + (indoorWork ? 1.2 + 12 : 2.2);
}

// The exact tests (including oriented fields and furniture inside a room)
// stay in updateBuilding. Share the broad phase across both scans and
// retain insertion order so ties and the selected work do not change.
type Location = { x: number; z: number };
export function siteReach<T extends Location>(
  all: T[],
  extent: (site: T) => number,
) {
  let lastX = Infinity,
    lastZ = Infinity,
    version = -1;
  const nearby: T[] = [];
  return (x: number, z: number, revision: number) => {
    if (all.length < 8) {
      version = -1;
      return all;
    }
    // Stay centred on the last survey even if walking on a cell boundary.
    const delta = Math.max(Math.abs(x - lastX), Math.abs(z - lastZ));
    if (revision === version && delta <= 4) return nearby;
    lastX = x;
    lastZ = z;
    version = revision;
    nearby.length = 0;
    for (const item of all) {
      const bound = 4 + extent(item);
      if (Math.abs(x - item.x) <= bound && Math.abs(z - item.z) <= bound)
        nearby.push(item);
    }
    return nearby;
  };
}
