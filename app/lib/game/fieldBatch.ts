import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Rows keep separate meshes for the construction animation. Once the last
// row has settled, submit one soil surface and one instance list per crop.
// All positions, normals and UVs come from the already seated rows.
type Batch = {
  group: T.Group;
  soil: T.Mesh;
  plants: T.InstancedMesh[];
  sources: T.InstancedMesh[];
  layout: number[];
};
const finished = new WeakMap<T.Group, Batch>();

export function releaseField(root: T.Group) {
  const batch = finished.get(root);
  if (!batch) return;
  finished.delete(root);
  batch.group.removeFromParent();
  for (const row of root.children) row.visible = true;
  batch.soil.geometry.dispose();
  for (const p of batch.plants) p.dispose(); // Each stage's geometry is shared.
}

export function batchField(root: T.Group) {
  if (root.children.length < 2) return;
  const before = finished.get(root);
  if (before) {
    // A growth stage or wet soil only swaps references. Replanting can
    // change the row partition, so check which rows can still share a draw.
    const heads = before.sources.map((p) =>
      before.sources.findIndex((q) => q.geometry === p.geometry),
    );
    if (heads.every((v, i) => v === before.layout[i])) {
      before.soil.material = root.children[0]!.children[0]!.userData.real;
      for (const p of before.plants)
        p.geometry = before.sources[p.userData.first]!.geometry;
      for (const p of before.plants) {
        p.computeBoundingBox();
        p.computeBoundingSphere();
      }
      return;
    }
    releaseField(root);
  }
  const sources = root.children.map(
    (row) => row.children[1] as T.InstancedMesh,
  );
  const patches = root.children.map((row) =>
    (row.children[0] as T.Mesh).geometry
      .clone()
      .translate(0, 0, row.position.z),
  );
  const soil = new T.Mesh(
    mergeGeometries(patches),
    root.children[0]!.children[0]!.userData.real,
  );
  for (const patch of patches) patch.dispose();
  const group = new T.Group(),
    plants: T.InstancedMesh[] = [],
    matrix = new T.Matrix4();
  group.name = "Finished field";
  group.add(soil);
  const layout = sources.map((p) =>
    sources.findIndex((q) => q.geometry === p.geometry),
  );
  for (const [i, src] of sources.entries()) {
    if (layout[i] !== i) continue;
    const count = src.count * layout.filter((head) => head === i).length;
    const p = new T.InstancedMesh(src.geometry, src.userData.real, count);
    p.userData.first = i;
    p.userData.sharedGeometry = true;
    let to = 0;
    for (const [j, row] of sources.entries()) {
      if (layout[j] !== i) continue;
      for (let k = 0; k < row.count; k++) {
        row.getMatrixAt(k, matrix);
        matrix.elements[14] += root.children[j]!.position.z;
        p.setMatrixAt(to++, matrix);
      }
    }
    group.add(p);
    plants.push(p);
  }
  for (const mesh of [soil, ...plants])
    mesh.castShadow = mesh.receiveShadow = true;
  for (const row of root.children) row.visible = false;
  root.add(group);
  finished.set(root, { group, soil, plants, sources, layout });
}
