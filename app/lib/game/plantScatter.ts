// A square ring of world cells. Store empty results (null) too. A sample
// outside today's radius stays undefined until it is close enough to test.
// Checking both coordinates keeps early instance caps and teleports safe.
export function cellWindow<T>(side: number, sample: (i: number, j: number, x: number, z: number) => T | undefined) {
  const size = side * side;
  const col = new Int32Array(size), row = new Int32Array(size);
  const values: (T | undefined)[] = new Array(size);
  const wrap = (i: number) => (i % side + side) % side;
  return (i: number, j: number, x: number, z: number) => {
    const id = wrap(i) * side + wrap(j);
    if (values[id] === undefined || col[id] !== i || row[id] !== j) {
      values[id] = sample(i, j, x, z);
      col[id] = i;
      row[id] = j;
    }
    return values[id];
  };
}

type Terrain = {
  builtNear: (x: number, z: number) => boolean;
  waterSurfaceAt: (x: number, z: number) => number | null;
  heightAt: (x: number, z: number) => number;
};
type Root = { x: number; y: number; z: number; size: number; turn: number; pick: number };
type Place = (i: number, root: Root, size: number) => void;

export const hash = (x: number, y: number, k: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

// Each species has its own pitch, radius and seeds. Retain both accepted
// and empty cells in a bounded window. The order and distance fade are
// evaluated anew on each move, including after hitting the instance cap.
export function plantScatter(
  terrain: Terrain, cell: number, radius: number, max: number, keep: number,
  seed: number, where: (x: number, z: number) => number,
) {
  const n = Math.ceil(radius / cell), side = 2 * n + 1;
  const at = cellWindow<Root | null>(side, sample);

  function sample(gx: number, gz: number, x: number, z: number) {
    if (hash(gx, gz, seed) > keep) return null;
    const px = (gx + hash(gx, gz, seed + 1) - 0.5) * cell;
    const pz = (gz + hash(gx, gz, seed + 2) - 0.5) * cell;
    // Leave the corners unevaluated until the player gets close enough.
    if (Math.hypot(px - x, pz - z) > radius) return undefined;
    const weight = where(px, pz);
    if (weight < 0.2 || hash(gx, gz, seed + 3) > weight || terrain.builtNear(px, pz)) return null;
    const water = terrain.waterSurfaceAt(px, pz), py = terrain.heightAt(px, pz);
    if (water !== null && py < water + 0.05) return null;
    return {
      x: px, y: py, z: pz, size: 0.45 + hash(gx, gz, seed + 4) * 0.5,
      turn: hash(gx, gz, seed + 5) * 6.2832, pick: hash(gx, gz, seed + 6),
    };
  }

  // Collect the whole circle before applying an instance budget. Cutting
  // off the scan at "max" used to leave the eastern half of dense woods
  // empty. Reuse storage and only sort distances when the cap is reached.
  const candidates = new Array<Root>(side * side);
  const distances = new Float64Array(side * side);
  const ordered = new Float64Array(side * side);
  return (x: number, z: number, put: Place, blocked?: (x:number,z:number)=>boolean, band?: {z:number}) => {
    const cx = Math.round(x / cell), cz = Math.round(z / cell);
    let nFound = 0;
    for (let gx = cx - n; gx <= cx + n; gx++) {
      for (let gz = cz - n; gz <= cz + n; gz++) {
        const root = at(gx, gz, x, z);
        if (!root || blocked?.(root.x,root.z)) continue;
        const d = Math.hypot(root.x - x, root.z - z);
        if (d >= radius) continue;
        candidates[nFound] = root;
        distances[nFound++] = d;
      }
    }
    let extent = radius;
    if (nFound > max) {
      ordered.set(distances.subarray(0, nFound));
      extent = ordered.subarray(0, nFound).sort()[max]!;
    }
    // With a coverage shader only the edge changes, never the size. Other
    // consumers can still sample the extent-weighted size on the CPU.
    if(band) band.z=extent;
    let count = 0;
    for (let i = 0; i < nFound && count < max; i++) {
      const d = distances[i]!;
      if (d >= extent) continue;
      const root = candidates[i]!;
      if(band) { put(count++,root,root.size); continue; }
      const t = Math.min(1, (extent - d) / Math.min(9, extent * .6));
      put(count++, root, root.size * Math.max(.001, t * t * (3 - 2 * t)));
    }
    return count;
  };
}
