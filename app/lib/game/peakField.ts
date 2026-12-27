type Peak = readonly [x: number, z: number, height: number, radius: number];

function elevation(peak: Peak, dx: number, dz: number) {
  const d = Math.hypot(dx, dz) / peak[3];
  return 130 + (peak[2] - 130) * Math.exp(-(d ** 1.6));
}

// A hill falls monotonically away from its summit. Within one square
// its nearest point gives an upper bound and its farthest corner gives
// a lower bound. Discard hills that cannot win anywhere in that square.
// Only the shortlist is cached. Heights still use the original curve at
// the exact query point, including fractional positions and tile edges.
export function peakField(peaks: readonly Peak[], width: number, depth: number) {
  const side = 64, cols = Math.ceil(width / side), rows = Math.ceil(depth / side);
  const cells = new Array<Peak[]>(cols * rows);
  const upper = new Float64Array(peaks.length);
  function shortlist(i: number, j: number) {
    const x = (i + .5) * side - width / 2, z = (j + .5) * side - depth / 2;
    let floor = 130;
    for (let k = 0; k < peaks.length; k++) {
      const p = peaks[k]!;
      const dx = Math.abs(p[0] - x), dz = Math.abs(p[1] - z);
      const near = elevation(p, Math.max(0, dx - side/2), Math.max(0, dz - side/2));
      const far = elevation(p, dx + side/2, dz + side/2);
      upper[k] = Math.max(near, far);
      floor = Math.max(floor, Math.min(near, far));
    }
    return peaks.filter((_, k) => upper[k]! >= floor - 1e-8);
  }
  return (x: number, z: number, base: number) => {
    const i = Math.floor((x + width/2) / side), j = Math.floor((z + depth/2) / side);
    const cell = j * cols + i;
    const candidates = i >= 0 && i < cols && j >= 0 && j < rows && base >= 130
      ? (cells[cell] ??= shortlist(i, j)) : peaks;
    let h = base;
    for (const p of candidates) h = Math.max(h, elevation(p, x - p[0], z - p[1]));
    return h;
  };
}
