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

  return (x: number, z: number, put: Place) => {
    const cx = Math.round(x / cell), cz = Math.round(z / cell);
    let count = 0;
    for (let gx = cx - n; gx <= cx + n && count < max; gx++) {
      for (let gz = cz - n; gz <= cz + n && count < max; gz++) {
        const root = at(gx, gz, x, z);
        if (!root) continue;
        const d = Math.hypot(root.x - x, root.z - z);
        if (d > radius) continue;
        const edge = Math.min(1, (radius - d) / 9);
        put(count++, root, root.size * (0.35 + 0.65 * edge));
      }
    }
    return count;
  };
}
