import * as THREE from "three";
import type { TerrainCover } from "./terrainView";

// Each set of up to four neighbouring coarse tiles has only 16 possible
// selections. The grid and skirts have identical topology everywhere.
// Share their immutable index buffer across the whole valley, and switch
// range when a fine tile arrives or the river sees a different selection.
function selections(first: THREE.BufferGeometry, size: number) {
  const count = first.getAttribute("position").count, surface = first.userData.surface as number;
  const source = first.index!.array;
  const ranges = [{ start: 0, count: 0 }];
  const indices = new Uint16Array(source.length * size * (1 << (size - 1)));
  let cursor = 0;
  for (let mask = 1; mask < (1 << size); mask++) {
    const start = cursor;
    for (let i = 0; i < size; i++) {
      if (!(mask & (1 << i))) continue;
      for (const id of source) {
        indices[cursor++] = id < surface
          ? i * surface + id
          : size * surface + i * (count - surface) + id - surface;
      }
    }
    ranges.push({ start, count: cursor - start });
  }
  return { ranges, index: new THREE.BufferAttribute(indices, 1) };
}

// All terrain tiles in this world use the same grid spacing and layout.
// Keep their surface vertices first so the relief map can read them as
// before. Only the original 12 floats per PBR vertex are stored.
export function coarseTerrain(cover: TerrainCover) {
  const layouts = new Map<number, ReturnType<typeof selections>>();
  return (parts: THREE.BufferGeometry[], detailed: (i: number) => boolean) => {
    const size = parts.length, first = parts[0]!;
    if (size < 1 || size > 4) throw new RangeError("Expected one to four terrain tiles");
    const count = first.getAttribute("position").count, surface = first.userData.surface as number;
    let layout = layouts.get(size);
    if (!layout) {
      layout = selections(first, size);
      layouts.set(size, layout);
    }
    const { ranges, index } = layout;
    const geometry = new THREE.BufferGeometry();
    const data = new THREE.InterleavedBuffer(new Float32Array(size * count * 12), 12);
    const color = new THREE.BufferAttribute(new Float32Array(size * count * 3), 3);
    const boxes = parts.map((part, i) => {
      const buf = (part.getAttribute("position") as THREE.InterleavedBufferAttribute).data.array;
      const col = part.getAttribute("color").array;
      const skirt = size * surface + i * (count - surface);
      data.array.set(buf.subarray(0, surface * 12), i * surface * 12);
      data.array.set(buf.subarray(surface * 12), skirt * 12);
      color.array.set(col.subarray(0, surface * 3), i * surface * 3);
      color.array.set(col.subarray(surface * 3), skirt * 3);
      part.computeBoundingBox();
      return part.boundingBox!;
    });
    for (const name of ["position", "normal", "weights", "weightsB"]) {
      const attr = first.getAttribute(name) as THREE.InterleavedBufferAttribute;
      geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(data, attr.itemSize, attr.offset));
    }
    geometry.setAttribute("color", color);
    geometry.userData.surface = size * surface;
    geometry.userData.blocks = [];
    geometry.setIndex(index);
    const full = ranges[ranges.length - 1]!;
    geometry.setDrawRange(full.start, full.count);
    geometry.computeBoundingSphere();
    const intersects = (view: THREE.Frustum) => {
      const visible = cover.river?.apply(view) ?? view;
      const primary = cover.matches(view);
      let mask = 0;
      for (let i = 0; i < size; i++) {
        const box = boxes[i]!;
        if (!detailed(i) && visible.intersectsBox(box) && !(primary && cover.hides(box))) mask |= 1 << i;
      }
      const range = ranges[mask]!;
      geometry.setDrawRange(range.start, range.count);
      return mask !== 0;
    };
    return { geometry, intersects };
  };
}
