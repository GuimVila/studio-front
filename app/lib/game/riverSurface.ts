// Look up the uppermost water triangle at a footprint. The land intersects
// the ribbon to form the banks. At a fork both streams can cover a point,
// even where the nearest centreline belongs to the narrower stream.
const cell = (v: number) => Math.floor(v / 8);
const key = (i: number, j: number) => i * 512 + j;

export function indexRiverSurface(positions: number[], indices: number[]) {
  // Match GPU positions in plan, keeping the course elevations in double
  // precision so that the level of a flat confluence is exactly constant.
  const xyz = new Float32Array(positions);
  const cells = new Map<number, number[]>();
  for (let t = 0; t < indices.length; t += 3) {
    const a = 3 * indices[t]!, b = 3 * indices[t + 1]!, c = 3 * indices[t + 2]!;
    const x0 = cell(Math.min(xyz[a]!, xyz[b]!, xyz[c]!));
    const x1 = cell(Math.max(xyz[a]!, xyz[b]!, xyz[c]!));
    const z0 = cell(Math.min(xyz[a+2]!, xyz[b+2]!, xyz[c+2]!));
    const z1 = cell(Math.max(xyz[a+2]!, xyz[b+2]!, xyz[c+2]!));
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = key(i, j);
      let faces = cells.get(k);
      if (!faces) cells.set(k, faces = []);
      faces.push(t);
    }
  }

  return (x: number, z: number) => {
    const faces = cells.get(key(cell(x), cell(z)));
    if (!faces) return null;
    let top = -Infinity;
    for (const t of faces) {
      const a = 3 * indices[t]!, b = 3 * indices[t + 1]!, c = 3 * indices[t + 2]!;
      const ax = xyz[a]!, az = xyz[a+2]!;
      const bx = xyz[b]! - ax, bz = xyz[b+2]! - az;
      const cx = xyz[c]! - ax, cz = xyz[c+2]! - az;
      const det = bx * cz - bz * cx;
      if (Math.abs(det) < 1e-10) continue;
      const u = ((x - ax) * cz - (z - az) * cx) / det;
      const v = ((z - az) * bx - (x - ax) * bz) / det;
      // Include shared edges even when the division rounds outwards.
      if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
      const y = positions[a+1]!;
      top = Math.max(top, y + u * (positions[b+1]! - y) + v * (positions[c+1]! - y));
    }
    return top === -Infinity ? null : top;
  };
}
