// Roots, fallen leaves and undergrowth sample the same two-metre grid.
// Keep only a 128 m window of vertex heights, tagged in world coordinates
// so revisits, negative coordinates and train journeys cannot alias.
export function surfaceGrid(heightAt: (x: number, z: number) => number) {
  const size = 64, mask = size - 1;
  const xs = new Int32Array(size * size).fill(-2147483648);
  const zs = new Int32Array(size * size);
  const heights = new Float64Array(size * size);
  function vertex(x: number, z: number) {
    const i = ((z >> 1) & mask) * size + ((x >> 1) & mask);
    if (xs[i] !== x || zs[i] !== z) {
      heights[i] = heightAt(x, z);
      xs[i] = x;
      zs[i] = z;
    }
    return heights[i]!;
  }
  // Match the exact diagonal and interpolation order of the detailed terrain.
  return (x: number, z: number) => {
    const x0 = Math.floor(x / 2) * 2, z0 = Math.floor(z / 2) * 2;
    const u = (x - x0) * .5, v = (z - z0) * .5;
    const b = vertex(x0 + 2, z0), c = vertex(x0, z0 + 2);
    return u + v <= 1
      ? (1 - u - v) * vertex(x0, z0) + u * b + v * c
      : (u + v - 1) * vertex(x0 + 2, z0 + 2) + (1 - v) * b + (1 - u) * c;
  };
}
