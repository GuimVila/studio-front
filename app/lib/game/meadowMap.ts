import * as THREE from "three";

// 45 m of visible grass + 2 m of tuft pull, one 4.5 m bin, a 2 m
// sampling margin and bilinear neighbours fit inside a 56 m radius.
const N = 80, CELL = 2, HALF = N * CELL / 2;
const snap = (value: number) => Math.round(value / CELL) * CELL - HALF;

type Sample = (x: number, z: number, values: Float32Array, offset: number) => void;

export function meadowMap(sample: Sample) {
  // Height and density are the only channels used by both visibility and
  // the vertex shader. Keep the same world grid and full float precision.
  const data = new Float32Array(2 * N * N), spare = new Float32Array(data.length);
  const texture = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.FloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  const origin = new THREE.Vector2(1e9, 1e9);
  let ox = 0, oz = 0, row = N;

  function fill(immediate: boolean) {
    // All origins lie on the same grid. Reuse complete stretches of the
    // old rows. Neither culling nor drawing sees a partially built map.
    const dx = (ox - origin.x) / CELL, dz = (oz - origin.y) / CELL;
    const left = Math.max(0, -dx), right = Math.min(N, N - dx);
    const start = performance.now();
    do {
      const z = oz + row * CELL, src = row + dz;
      const copy = src >= 0 && src < N && left < right;
      let i = 0;
      if (copy) {
        for (; i < left; i++) sample(ox + i * CELL, z, spare, 2 * (row * N + i));
        const first = 2 * (src * N + left + dx);
        spare.set(data.subarray(first, first + 2 * (right - left)), 2 * (row * N + left));
        i = right;
      }
      for (; i < N; i++) sample(ox + i * CELL, z, spare, 2 * (row * N + i));
      row++;
    } while (row < N && (immediate || performance.now() - start < .6));
    if (row === N) {
      data.set(spare);
      origin.set(ox, oz);
      texture.needsUpdate = true;
    }
  }

  function follow(x: number, z: number) {
    const away = Math.max(Math.abs(x - origin.x - HALF), Math.abs(z - origin.y - HALF));
    const immediate = away > HALF - 58;
    // A turn or train ride can put an unfinished window behind us.
    if (row < N && Math.max(Math.abs(x - ox - HALF), Math.abs(z - oz - HALF)) > HALF - 58) row = N;
    if (row === N && away > 14) {
      ox = snap(x);
      oz = snap(z);
      row = 0;
    }
    if (row < N) fill(immediate);
  }

  return { data, texture, origin, follow, size: N, span: N * CELL };
}
