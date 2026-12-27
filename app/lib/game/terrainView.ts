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
  // Mirrors and the player camera each perform their own frustum test.
  // Three updates the element buffer at draw time even on the second view.
  return (view: THREE.Frustum) => {
    if (!view.intersectsBox(tile)) return false;
    let changed = false, any = false;
    for (let i = 0; i < boxes.length; i++) {
      const draw = view.intersectsBox(boxes[i]!);
      if (draw !== !!visible[i]) {
        visible[i] = +draw;
        changed = true;
      }
      any ||= draw;
    }
    if (!any) return false;
    if (changed) {
      let count = 0, first = 0;
      for (let i = 0; i < blocks.length; i++) {
        const end = blocks[i]!;
        if (visible[i]) {
          index.array.set(source.subarray(first, end), count);
          count += end - first;
        }
        first = end;
      }
      geometry.setDrawRange(0, count);
      index.clearUpdateRanges();
      index.addUpdateRange(0, count);
      index.needsUpdate = true;
    }
    return true;
  };
}
