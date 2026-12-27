import * as THREE from "three";

// A fine tile spans 200 m. Test smaller patches without splitting the
// material into dozens of draws or changing any vertex or edge. Each patch
// is a contiguous range in the tile's original index, including its skirt.
export function terrainView(geometry: THREE.BufferGeometry, blocks: number[]) {
  geometry.computeBoundingBox();
  const tile = geometry.boundingBox!;
  if (blocks.length === 0) return (view: THREE.Frustum) => view.intersectsBox(tile);
  const index = geometry.getIndex()!;
  const source = index.array.slice();
  index.setUsage(THREE.DynamicDrawUsage);
  const pos = geometry.getAttribute("position");
  const vertex = new THREE.Vector3();
  const visible = new Uint8Array(blocks.length);
  let start = 0;
  const boxes = blocks.map(end => {
    const box = new THREE.Box3();
    for (; start < end; start++) box.expandByPoint(vertex.fromBufferAttribute(pos, source[start]!));
    return box.expandByScalar(.02);
  });
  // The surface and the skirts each have equal-size patches. Retain
  // surviving patches in their slots and fill holes from the end. Changing
  // one edge of the view then costs a few patches, not an entire tile.
  const runs: { first: number; end: number; size: number; base: number }[] = [];
  const packed = new Int32Array(blocks.length).fill(-1);
  for (let i = 0; i < blocks.length; i++) {
    const size = blocks[i]! - (blocks[i - 1] ?? 0);
    const last = runs[runs.length - 1];
    if (last && last.size === size) last.end++;
    else runs.push({ first: i, end: i + 1, size, base: -1 });
  }
  // The frustum object is mutated in place by Three, including for mirrors.
  const previous = new THREE.Frustum();
  let valid = false, drawing = false;
  return (view: THREE.Frustum) => {
    if (!view.intersectsBox(tile)) return false;
    if (valid && view.planes.every((p, i) => p.equals(previous.planes[i]!))) return drawing;
    previous.copy(view);
    valid = true;
    let count = 0, dirty = false;
    for (const run of runs) {
      const { first, end, size } = run;
      let limit = first;
      for (let i = first; i < end; i++) {
        const draw = view.intersectsBox(boxes[i]!);
        visible[i] = +draw;
        if (draw) limit++;
      }
      const moved = count !== run.base;
      run.base = count;
      // Mark retained patches before filling holes, so no patch is repeated.
      if (!moved && limit !== end) {
        for (let slot = first; slot < limit; slot++) {
          const id = packed[slot]!;
          if (visible[id]) visible[id] = 2;
        }
      }
      let next = first;
      for (let slot = first; slot < limit; slot++, count += size) {
        const was = packed[slot]!;
        if (!moved && visible[was] === 2) continue;
        while (visible[next] !== 1) next++;
        const id = next++;
        if (moved || was !== id) {
          packed[slot] = id;
          const stop = blocks[id]!;
          index.array.set(source.subarray(stop - size, stop), count);
          index.addUpdateRange(count, size);
          dirty = true;
        }
      }
      packed.fill(-1, limit, end);
    }
    geometry.setDrawRange(0, count);
    // Keep pending ranges until Three uploads them. A second view can
    // change the prefix again before the first upload actually takes place.
    if (dirty) index.needsUpdate = true;
    drawing = count !== 0;
    return drawing;
  };
}
