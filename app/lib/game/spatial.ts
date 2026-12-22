// A grid of cells over points, so "what is near here?" looks at a few cells instead of at everything.
export type SpatialIndex = {
  /** Calls visit with the number of every point whose cell touches the circle (so some are a little outside it). Return true to stop. */
  near: (x: number, z: number, r: number, visit: (i: number) => boolean | void) => void;
  /** Is any point within r of (x, z), measured as a square, as the game's old checks did? */
  any: (x: number, z: number, r: number) => boolean;
};

export function spatialIndex(count: number, xOf: (i: number) => number, zOf: (i: number) => number, cell = 32): SpatialIndex {
  const cells = new Map<number, number[]>();
  const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  for (let i = 0; i < count; i++) {
    const k = key(Math.floor(xOf(i) / cell), Math.floor(zOf(i) / cell));
    const list = cells.get(k);
    if (list) list.push(i); else cells.set(k, [i]);
  }
  function near(x: number, z: number, r: number, visit: (i: number) => boolean | void) {
    const x0 = Math.floor((x - r) / cell), x1 = Math.floor((x + r) / cell), z0 = Math.floor((z - r) / cell), z1 = Math.floor((z + r) / cell);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const list = cells.get(key(cx, cz));
      if (!list) continue;
      for (let k = 0; k < list.length; k++) if (visit(list[k]!)) return;
    }
  }
  function any(x: number, z: number, r: number) {
    let hit = false;
    near(x, z, r, (i) => { if (Math.abs(xOf(i) - x) < r && Math.abs(zOf(i) - z) < r) { hit = true; return true; } });
    return hit;
  }
  return { near, any };
}
