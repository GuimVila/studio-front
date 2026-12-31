import * as THREE from "three";
import type { FarmOcclusion } from "./farmOcclusion";

// Partition the original random offsets once, in the same two repeating
// squares as the shader. The active prefix of each bin preserves density.
const N = 20;
const spans = [90, 36];
const bins = N * N * spans.length;

export function meadowBatch(geo: THREE.InstancedBufferGeometry) {
  const offset = geo.getAttribute("aOff") as THREE.InstancedBufferAttribute;
  const data = offset.array as Float32Array;
  const starts = new Uint32Array(bins + 1);
  const ids = new Uint16Array(offset.count);
  for (let i = 0; i < offset.count; i++) {
    const k = i * 4;
    const phase = Math.fround(data[k + 2]! * Math.fround(11.83));
    const near = phase % 1 >= Math.fround(0.72);
    const id =
      Math.min(N - 1, Math.floor(data[k]! * (N / 90))) +
      N * Math.min(N - 1, Math.floor(data[k + 1]! * (N / 90))) +
      (near ? N * N : 0);
    ids[i] = id;
    starts[id + 1]!++;
  }
  for (let j = 0; j < bins; j++) starts[j + 1]! += starts[j]!;
  // Keep the entire permutation, including the hidden tail. Swapping the
  // last visible blade into a gap never loses an offset or changes which
  // blades belong to the first k of a bin at a given density.
  const slot = new Uint32Array(offset.count), idAt = new Uint32Array(offset.count);
  const write = starts.slice();
  for (let i = 0; i < offset.count; i++) {
    const id = write[ids[i]!]!++;
    slot[id] = i;
    idAt[i] = id;
  }
  const drawn = new Uint32Array(bins), wanted = new Uint32Array(bins);
  const block = 128; // 2 KiB. Group nearby edits into one WebGL upload.
  const dirty = new Uint8Array(Math.ceil(offset.count / block));
  const gaps = new Uint32Array(11);
  let count = 0;
  const swap = (id: number, dst: number) => {
    const src = slot[id]!, other = idAt[dst]!;
    slot[other] = src;
    slot[id] = dst;
    idAt[src] = other;
    idAt[dst] = id;
    for (let k = 0; k < 4; k++) {
      const value = data[4 * src + k]!;
      data[4 * src + k] = data[4 * dst + k]!;
      data[4 * dst + k] = value;
    }
  };
  offset.setUsage(THREE.DynamicDrawUsage);
  offset.onUpload(() => offset.clearUpdateRanges());
  return (active: Uint8Array, density: number) => {
    for (let j = 0; j < bins; j++) {
      const start = starts[j]!;
      wanted[j] = active[j] ? Math.round((starts[j + 1]! - start) * density) : 0;
      while (drawn[j]! > wanted[j]!) {
        const id = start + --drawn[j]!;
        dirty[Math.floor(slot[id]! / block)] = 1;
        swap(id, --count);
      }
    }
    for (let j = 0; j < bins; j++) {
      while (drawn[j]! < wanted[j]!) {
        const id = starts[j]! + drawn[j]!++;
        dirty[Math.floor(count / block)] = 1;
        swap(id, count++);
      }
    }
    geo.instanceCount = count;
    // Keep edits pending until Three actually draws the mesh. Limit driver
    // calls after a teleport or a change to the graphics preset.
    const end = Math.ceil(count / block);
    // Include pending edits from an earlier cull if no draw followed it.
    for (const range of offset.updateRanges) {
      dirty.fill(1, Math.floor(range.start / (4 * block)), Math.ceil((range.start + range.count) / (4 * block)));
    }
    offset.clearUpdateRanges();
    // Twelve uploads can skip eleven clean gaps. Save the largest ones
    // across the entire prefix, even when the first few blocks are noisy.
    gaps.fill(1);
    let last = -1;
    for (let i = 0; i < end; i++) {
      if (!dirty[i]) continue;
      const gap = i - last - 1;
      if (last >= 0 && gap > gaps[gaps.length - 1]!) {
        let j = gaps.length - 1;
        while (j > 0 && gap > gaps[j - 1]!) {
          gaps[j] = gaps[j - 1]!;
          j--;
        }
        gaps[j] = gap;
      }
      last = i;
    }
    const cutoff = gaps[gaps.length - 1]!;
    let ties = cutoff > 1 ? gaps.length - gaps.indexOf(cutoff) : 0;
    let start = -1, prev = -1;
    for (let i = 0; i <= last; i++) {
      if (!dirty[i]) continue;
      const gap = i - prev - 1;
      if (start < 0) start = i;
      else if (gap > cutoff || (gap === cutoff && ties > 0)) {
        if (gap === cutoff) ties--;
        offset.addUpdateRange(4 * block * start, 4 * block * (prev + 1 - start));
        start = i;
      }
      prev = i;
    }
    if (start >= 0) offset.addUpdateRange(4 * block * start, 4 * (Math.min(count, (last + 1) * block) - start * block));
    dirty.fill(0);
    if (offset.updateRanges.length) offset.needsUpdate = true;
  };
}

// A tile crossing the wrap seam may have blades on either edge. Include
// both copies in the visibility test without actually drawing them twice.
// At 48% of the span all blades are invisible. A jittered tuft can
// pull a root across at most .975 cells per axis (largest pull on oats).
export const meadowReach = (span: number) => span * .48 + .975 * 1.7 * .9 * Math.SQRT2 + .005;
const reaches = spans.map(meadowReach);

export function meadowView(
  terrain: Float32Array,
  size: number,
  origin: THREE.Vector2,
  batches: ReturnType<typeof meadowBatch>[],
) {
  const projection = new THREE.Matrix4(),
    frustum = new THREE.Frustum(),
    box = new THREE.Box3();
  const active = new Uint8Array(bins);
  const lastView = new THREE.Matrix4(), lastCenter = new THREE.Vector2(), lastOrigin = new THREE.Vector2();
  let previous = -1, lastVersion = -1, lastRevision = -1, lastFarm: FarmOcclusion | undefined;
  // A bin only changes its terrain samples when it wraps, or when
  // the scrolling height map is replaced. Movement within a bin still
  // updates the distance, frustum and farmhouse tests every frame.
  const cells = Array.from({ length: bins }, () => new THREE.Box3());
  const sample = (box: THREE.Box3, x: number, z: number, width: number) => {
    // Includes tuft displacement, wind and bilinear interpolation between 2 m samples.
    const x0 = Math.max(0, Math.floor((x - 2 - origin.x) / 2));
    const z0 = Math.max(0, Math.floor((z - 2 - origin.y) / 2));
    const x1 = Math.min(size - 1, Math.ceil((x + width + 2 - origin.x) / 2));
    const z1 = Math.min(size - 1, Math.ceil((z + width + 2 - origin.y) / 2));
    let low = Infinity,
      high = -Infinity,
      green = 0;
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const a = 2 * (j * size + i);
        low = Math.min(low, terrain[a]!);
        high = Math.max(high, terrain[a]!);
        green = Math.max(green, terrain[a + 1]!);
      }
    }
    box.min.set(x - 2, green ? low - .1 : Infinity, z - 2);
    box.max.set(x + width + 2, high + 1.6, z + width + 2);
  };
  const visible = (box: THREE.Box3, x: number, z: number, width: number, center: THREE.Vector2, radius: number, cover?: FarmOcclusion) => {
    const dx = Math.max(0, x - center.x, center.x - x - width);
    const dz = Math.max(0, z - center.y, center.y - z - width);
    if (dx * dx + dz * dz > radius * radius) return false;
    if (box.min.x !== x - 2 || box.min.z !== z - 2 || box.max.x !== x + width + 2) sample(box, x, z, width);
    return !box.isEmpty() && frustum.intersectsBox(box) && !cover?.hidesBox(box);
  };
  return (camera: THREE.Camera, center: THREE.Vector2, density: number, cover?: FarmOcclusion, version?: number) => {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // The wind, footprints and time of day still run in the vertex shader.
    // Reuse visibility only when the underlying height map is versioned.
    if (version !== undefined && lastVersion === version && previous === density &&
        lastCenter.equals(center) && lastOrigin.equals(origin) && lastView.equals(projection) &&
        lastFarm === cover && lastRevision === (cover?.revision ?? -1)) return;
    if (version === undefined || lastVersion !== version || !lastOrigin.equals(origin)) {
      for (const cell of cells) cell.makeEmpty();
      box.makeEmpty();
    }
    lastVersion = version ?? -1;
    lastRevision = cover?.revision ?? -1;
    lastFarm = cover;
    lastCenter.copy(center);
    lastOrigin.copy(origin);
    lastView.copy(projection);
    frustum.setFromProjectionMatrix(projection);
    let changed = density !== previous;
    for (let j = 0; j < bins; j++) {
      const group = Math.floor(j / (N * N)), span = spans[group]!, radius = reaches[group]!,
        side = span / N;
      const left = center.x - span / 2,
        bottom = center.y - span / 2;
      const ix = j % N,
        iz = Math.floor(j / N) % N;
      const x = ix * side + Math.floor((left - ix * side) / span + 1) * span;
      const z = iz * side + Math.floor((bottom - iz * side) / span + 1) * span;
      const wrapX = x + side >= left + span,
        wrapZ = z + side >= bottom + span;
      const draw = Number(
        visible(cells[j]!, x, z, side, center, radius, cover) ||
          (wrapX && visible(box, x - span, z, side, center, radius, cover)) ||
          (wrapZ && visible(box, x, z - span, side, center, radius, cover)) ||
          (wrapX && wrapZ && visible(box, x - span, z - span, side, center, radius, cover)),
      );
      if (active[j] !== draw) {
        active[j] = draw;
        changed = true;
      }
    }
    if (!changed) return;
    previous = density;
    for (const upload of batches) upload(active, density);
  };
}
