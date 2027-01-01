import type { BufferGeometry, Mesh } from "three";

type Drape = {
  source: Float32Array;
  column: Uint32Array;
  unique: number[];
  offset: Float64Array;
  pose?: { x: number; z: number; rotation: number; base: number };
};
const drapes = new WeakMap<BufferGeometry, Drape>();

// A cobble, bevel or nail repeats vertices at seams and sharp edges.
// Keep the original local coordinates and query terrain once per XZ pair.
function columns(geometry: BufferGeometry): Drape {
  const pos = geometry.getAttribute("position");
  const source = Float32Array.from(pos.array);
  const column = new Uint32Array(pos.count),
    unique: number[] = [];
  const byX = new Map<number, Map<number, number>>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    let byZ = byX.get(x);
    if (!byZ) byX.set(x, (byZ = new Map()));
    let index = byZ.get(z);
    if (index === undefined) {
      index = unique.length;
      byZ.set(z, index);
      unique.push(i * 3);
    }
    column[i] = index;
  }
  return { source, column, unique, offset: new Float64Array(unique.length) };
}

export function drapePath(
  mesh: Mesh,
  x: number,
  z: number,
  rotation: number,
  base: number,
  height: (x: number, z: number) => number,
) {
  const geometry = mesh.geometry;
  let cache = drapes.get(geometry);
  if (!cache) drapes.set(geometry, (cache = columns(geometry)));
  const { source, column, unique, offset, pose } = cache;
  if (
    pose &&
    pose.x === x &&
    pose.z === z &&
    pose.rotation === rotation &&
    pose.base === base
  )
    return;
  const c = Math.cos(rotation),
    s = Math.sin(rotation);
  for (let i = 0; i < unique.length; i++) {
    const k = unique[i]!,
      lx = source[k]!,
      lz = source[k + 2]!;
    offset[i] = height(x + lx * c + lz * s, z - lx * s + lz * c) - base;
  }
  const pos = geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, source[i * 3 + 1]! + offset[column[i]!]!);
  pos.needsUpdate = true;
  if (mesh.userData.board) geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  if (geometry.boundingBox) geometry.computeBoundingBox();
  cache.pose = { x, z, rotation, base };
}
